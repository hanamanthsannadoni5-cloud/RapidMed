# RapidMed Emergency

A mobile-friendly emergency request prototype using Firebase Authentication and Cloud Firestore.

## Set up Firebase

1. Create a Firebase project and register a **Web app** in the Firebase Console.
2. In **Authentication → Sign-in method**, enable **Anonymous**.
3. Create a Cloud Firestore database.
4. Paste the Firebase Web app configuration into `config.js`. Use only the Web app config; never put service-account credentials in this project.
5. Deploy `firestore.rules` in **Firestore → Rules**.
6. Serve this folder over HTTP or HTTPS. For local development, run `python -m http.server 8000` here and open <http://localhost:8000>. HTTPS is generally required for geolocation; localhost is allowed by browsers.

Open the page on separate patient and responder devices/browsers. On the responder device, open the **Responder** view and copy the displayed UID. A project administrator must independently verify the responder's identity and authorization, then create `responders/{UID}` in Firestore with a boolean field `verified` set to `true`. Reload the responder page after approval.

Patients must grant geolocation permission and separately consent to storing their location before capturing it. Sending an SOS requires an explicit confirmation. Test with non-emergency examples only.

## Included

- Mobile-friendly emergency form for category and medicine/assistance details.
- Optional, consent-based geolocation, Google Maps link, and copy/share emergency message.
- Firestore SOS requests and real-time patient status updates.
- Administrator-approved responder dashboard with open-tab browser notifications and accept/complete actions.
- Patient cancellation and Firestore access rules.
- Independent phone link to India's emergency number, 112.

## Prototype limitations and production checklist

This is a prototype, not an emergency-dispatch system. It does **not** contact 112, an ambulance, hospital, pharmacy, SMS gateway, or push-notification service. Browser notifications only work while a verified responder has the webpage open and are not guaranteed alerts.

There is no continuous GPS tracking, ETA, embedded map, pharmacy search, automatic medicine delivery, or responder proximity filtering. These require additional services, integrations, location updates, and explicit consent. All verified responders can read all requests; production systems should restrict distribution by service region and use stronger responder identity verification.

Anonymous patient authentication may lose access if device data is cleared. Before launch, add durable user accounts, audit logging, rate limits, abuse prevention, monitoring, retention/deletion policies, and appropriate legal/privacy review. Firebase API configuration is not a secret; Firestore security rules are essential. Test authorization rules with the Firebase Emulator Suite before launch.

A failed Firestore save is labelled **NOT SENT**. The phone button works independently of Firebase. The default emergency call link is 112 for India; adapt it for other regions.

## Sources

- <https://www.112.gov.in/>
- <https://developer.mozilla.org/docs/Web/API/Geolocation_API>
- <https://firebase.google.com/docs/firestore/security/get-started>
