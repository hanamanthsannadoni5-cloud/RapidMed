import { firebaseConfig } from "./config.js";

let initializeApp;
let getAuth;
let onAuthStateChanged;
let signInAnonymously;
let addDoc;
let collection;
let doc;
let getDoc;
let getFirestore;
let onSnapshot;
let query;
let serverTimestamp;
let updateDoc;
let where;

const byId = (id) => document.getElementById(id);
const form = byId("sos-form");
const setupMessage = byId("setup-message");
const patientRequests = byId("patient-requests");
const responderRequests = byId("responder-requests");
const responderStatus = byId("responder-status");
const confirmDialog = byId("confirm-dialog");
const confirmSendButton = byId("confirm-send");
const formError = byId("form-error");

let auth;
let db;
let currentUser;
let capturedLocation = null;
let patientUnsubscribe;
let responderUnsubscribe;
let initialResponderSnapshot = true;
let pendingSubmission = null;

const isConfigured = firebaseConfig.apiKey
  && firebaseConfig.projectId
  && !firebaseConfig.apiKey.startsWith("YOUR_")
  && !firebaseConfig.projectId.startsWith("YOUR_");

document.querySelectorAll("[data-view]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view-panel").forEach((panel) => {
      panel.hidden = panel.id !== `${tab.dataset.view}-panel`;
    });
  });
});

byId("details").addEventListener("input", (event) => {
  byId("char-count").textContent = `${event.target.value.length} / 1000`;
});

byId("location-button").addEventListener("click", captureLocation);
byId("copy-uid").addEventListener("click", copyResponderUid);
byId("enable-notifications").addEventListener("click", enableNotifications);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  formError.hidden = true;
  if (!currentUser || !db) {
    showFormError("Firebase is not connected. Your request was NOT SENT.");
    return;
  }
  if (byId("location-consent").checked && !capturedLocation) {
    showFormError("You consented to share your location, but it has not been captured. Add your location or uncheck consent.");
    return;
  }

  const formData = new FormData(form);
  pendingSubmission = {
    category: formData.get("category"),
    details: String(formData.get("details") || "").trim(),
    location: byId("location-consent").checked ? capturedLocation : null,
  };
  byId("confirm-summary").textContent = `${pendingSubmission.category}${pendingSubmission.details ? ` — ${pendingSubmission.details}` : ""}${pendingSubmission.location ? " — your location will be shared" : ""}.`;
  confirmDialog.showModal();
});

confirmSendButton.addEventListener("click", async (event) => {
  event.preventDefault();
  if (!pendingSubmission || !currentUser || !db) {
    confirmDialog.close();
    showFormError("Your request was NOT SENT. Firebase is not connected.");
    return;
  }

  confirmSendButton.disabled = true;
  confirmSendButton.textContent = "Sending…";
  try {
    await addDoc(collection(db, "requests"), {
      patientUid: currentUser.uid,
      category: pendingSubmission.category,
      details: pendingSubmission.details,
      location: pendingSubmission.location,
      status: "open",
      createdAt: serverTimestamp(),
    });
    confirmDialog.close();
    form.reset();
    byId("char-count").textContent = "0 / 1000";
    clearLocation();
    showFormError("");
  } catch (error) {
    console.error("Could not save SOS request:", error);
    confirmDialog.close();
    showFormError("NOT SENT — we couldn't save your request. Check your connection or call your local emergency number.");
  } finally {
    confirmSendButton.disabled = false;
    confirmSendButton.textContent = "Confirm SOS";
    pendingSubmission = null;
  }
});

confirmDialog.addEventListener("close", () => {
  if (confirmDialog.returnValue !== "default") pendingSubmission = null;
});

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = !message;
}

function captureLocation() {
  if (!byId("location-consent").checked) {
    byId("location-status").textContent = "Check the consent box first. Location is optional.";
    byId("location-consent").focus();
    return;
  }
  if (!("geolocation" in navigator)) {
    byId("location-status").textContent = "Geolocation is not available in this browser.";
    return;
  }

  const button = byId("location-button");
  button.disabled = true;
  button.textContent = "Finding…";
  byId("location-status").textContent = "Waiting for location permission…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      capturedLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      };
      byId("location-status").textContent = `Location ready (about ${Math.round(coords.accuracy)} m accuracy).`;
      button.textContent = "Update";
      button.disabled = false;
    },
    (error) => {
      console.warn("Could not get device location:", error.message);
      byId("location-status").textContent = "Location unavailable. You can send without it.";
      button.textContent = "Try again";
      button.disabled = false;
      capturedLocation = null;
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
}

function clearLocation() {
  capturedLocation = null;
  byId("location-status").textContent = "Optional. Your location is only included with your consent.";
  byId("location-button").textContent = "Add location";
}

async function copyResponderUid() {
  if (!currentUser) return;
  try {
    await navigator.clipboard.writeText(currentUser.uid);
    byId("copy-uid").textContent = "Copied";
    window.setTimeout(() => { byId("copy-uid").textContent = "Copy ID"; }, 1600);
  } catch (error) {
    console.error("Could not copy responder ID:", error);
    responderStatus.textContent = `Copy failed. Select and copy the ID manually: ${currentUser.uid}`;
  }
}

async function enableNotifications() {
  if (!("Notification" in window)) {
    responderStatus.textContent = "This browser does not support notifications. Keep the responder page open to see requests.";
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    byId("enable-notifications").textContent = permission === "granted" ? "Enabled" : "Unavailable";
    if (permission !== "granted") {
      responderStatus.textContent = "Notifications were not enabled. Keep the responder page open and check the dashboard.";
    }
  } catch (error) {
    console.error("Could not request notification permission:", error);
    responderStatus.textContent = "Could not enable notifications. Keep the responder page open and check the dashboard.";
  }
}

function readableTime(timestamp) {
  if (!timestamp?.toDate) return "Just now";
  return timestamp.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function statusLabel(status) {
  return status === "open" ? "Waiting" : status;
}

function makeRequestCard(requestId, data, audience) {
  const card = document.createElement("article");
  card.className = "request-card";

  const top = document.createElement("div");
  top.className = "request-card-top";
  const title = document.createElement("h4");
  title.textContent = data.category;
  const status = document.createElement("span");
  status.className = `status-chip ${data.status}`;
  status.textContent = statusLabel(data.status);
  top.append(title, status);
  card.append(top);

  if (data.details) {
    const details = document.createElement("p");
    details.textContent = data.details;
    card.append(details);
  }

  const meta = document.createElement("div");
  meta.className = "request-meta";
  meta.textContent = readableTime(data.createdAt);
  card.append(meta);

  if (data.location) {
    const map = document.createElement("a");
    map.className = "map-link";
    map.href = `https://www.google.com/maps?q=${encodeURIComponent(`${data.location.latitude},${data.location.longitude}`)}`;
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    map.textContent = "Open location in Google Maps ↗";
    card.append(map);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";
  if (audience === "patient" && ["open", "accepted"].includes(data.status)) {
    const cancel = createActionButton("Cancel request", "button-outline", () => updateRequest(requestId, {
      status: "cancelled",
      updatedAt: serverTimestamp(),
    }));
    actions.append(cancel);
  }
  if (audience === "responder" && data.status === "open") {
    actions.append(createActionButton("Accept request", "button-success", () => updateRequest(requestId, {
      status: "accepted",
      acceptedBy: currentUser.uid,
      acceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })));
  }
  if (audience === "responder" && data.status === "accepted" && data.acceptedBy === currentUser.uid) {
    actions.append(createActionButton("Mark complete", "button-success", () => updateRequest(requestId, {
      status: "completed",
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })));
  }
  if (audience === "patient") {
    actions.append(createActionButton("Share message", "button-outline", () => shareRequest(data)));
  }
  if (actions.childElementCount) card.append(actions);
  return card;
}

function createActionButton(label, className, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button ${className}`;
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

async function updateRequest(requestId, updates) {
  try {
    await updateDoc(doc(db, "requests", requestId), updates);
  } catch (error) {
    console.error("Could not update request:", error);
    responderStatus.textContent = "The request could not be updated. It may have changed already; refresh and try again.";
    responderStatus.classList.add("is-error");
  }
}

async function shareRequest(data) {
  const locationLine = data.location
    ? `\nLocation: https://www.google.com/maps?q=${data.location.latitude},${data.location.longitude}`
    : "";
  const message = `RapidMed request: ${data.category}${data.details ? `\nDetails: ${data.details}` : ""}${locationLine}\nStatus: ${statusLabel(data.status)}`;
  try {
    if (navigator.share) await navigator.share({ title: "RapidMed emergency request", text: message });
    else await navigator.clipboard.writeText(message);
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("Could not share request:", error);
      showFormError("Could not share this request. Check browser permissions and try again.");
    }
  }
}

function renderRequests(container, entries, audience) {
  container.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = audience === "patient"
      ? "Your requests will appear here after you send one."
      : "No requests need help right now.";
    container.append(empty);
    return;
  }
  entries.forEach(([id, data]) => container.append(makeRequestCard(id, data, audience)));
}

function toSortedEntries(snapshot) {
  return snapshot.docs
    .map((item) => [item.id, item.data()])
    .sort((a, b) => (b[1].createdAt?.seconds || 0) - (a[1].createdAt?.seconds || 0));
}

function observePatientRequests(uid) {
  if (patientUnsubscribe) patientUnsubscribe();
  const ownRequests = query(collection(db, "requests"), where("patientUid", "==", uid));
  patientUnsubscribe = onSnapshot(ownRequests, (snapshot) => {
    renderRequests(patientRequests, toSortedEntries(snapshot), "patient");
  }, (error) => {
    console.error("Could not load patient requests:", error);
    patientRequests.textContent = "Could not load request history. Check your connection and reload.";
  });
}

async function checkResponder(uid) {
  byId("responder-uid").textContent = uid;
  byId("copy-uid").disabled = false;
  byId("enable-notifications").disabled = false;
  try {
    const approval = await getDoc(doc(db, "responders", uid));
    if (!approval.exists() || approval.data().verified !== true) {
      responderStatus.className = "responder-status";
      responderStatus.textContent = "Not yet approved. Share your ID with the project administrator. They must verify your identity and create responders/{UID} with verified: true.";
      return;
    }
    responderStatus.className = "responder-status is-approved";
    responderStatus.textContent = "You're approved. Keep this page open to receive requests.";
    observeResponderRequests();
  } catch (error) {
    console.error("Could not check responder approval:", error);
    responderStatus.className = "responder-status is-error";
    responderStatus.textContent = "Could not check approval. Make sure Firestore is configured and reload this page.";
  }
}

function observeResponderRequests() {
  if (responderUnsubscribe) responderUnsubscribe();
  initialResponderSnapshot = true;
  responderUnsubscribe = onSnapshot(collection(db, "requests"), (snapshot) => {
    const entries = toSortedEntries(snapshot).filter(([, data]) =>
      data.status === "open" || (data.status === "accepted" && data.acceptedBy === currentUser.uid));
    renderRequests(responderRequests, entries, "responder");

    if (initialResponderSnapshot) {
      initialResponderSnapshot = false;
      return;
    }
    if ("Notification" in window && Notification.permission === "granted") {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added" && change.doc.data().status === "open") {
          const data = change.doc.data();
          new Notification("New RapidMed request", {
            body: `${data.category}${data.details ? ` — ${data.details}` : ""}`,
            tag: change.doc.id,
          });
        }
      });
    }
  }, (error) => {
    console.error("Could not load responder requests:", error);
    responderStatus.className = "responder-status is-error";
    responderStatus.textContent = "Could not load requests. Check your connection and Firestore rules.";
  });
}

async function startFirebase() {
  if (!isConfigured) {
    setupMessage.hidden = false;
    byId("responder-uid").textContent = "Firebase not configured";
    responderStatus.textContent = "Add your Web app configuration to config.js to connect.";
    return;
  }

  try {
    const [appSdk, authSdk, firestoreSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"),
    ]);
    ({ initializeApp } = appSdk);
    ({ getAuth, onAuthStateChanged, signInAnonymously } = authSdk);
    ({
      addDoc,
      collection,
      doc,
      getDoc,
      getFirestore,
      onSnapshot,
      query,
      serverTimestamp,
      updateDoc,
      where,
    } = firestoreSdk);
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          await signInAnonymously(auth);
        } catch (error) {
          console.error("Anonymous sign-in failed:", error);
          responderStatus.className = "responder-status is-error";
          responderStatus.textContent = "Could not sign in. Check that Anonymous Authentication is enabled in Firebase.";
          showFormError("Could not connect to Firebase. Your request was NOT SENT.");
        }
        return;
      }
      currentUser = user;
      observePatientRequests(user.uid);
      await checkResponder(user.uid);
    });
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    setupMessage.hidden = false;
    setupMessage.textContent = "Firebase could not be initialized. Check config.js and reload.";
    responderStatus.className = "responder-status is-error";
    responderStatus.textContent = "Firebase initialization failed. Check config.js and reload.";
  }
}

startFirebase();
