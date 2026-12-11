# Neon Browser

A lightweight browser-style website that can be deployed to Firebase Hosting.

## Important limitations

This is an embedded browsing interface, **not a network proxy**. Many websites intentionally send headers that prevent iframe embedding. For those sites, use **Open in new tab**. Browser security rules prevent a hosted web page from becoming a universal browser or proxy. This project does not bypass school filters, firewalls, or access controls.

## Deploy to Firebase

1. Create a Firebase project at https://console.firebase.google.com/.
2. Install Node.js and the Firebase CLI: `npm install -g firebase-tools`.
3. Sign in: `firebase login`.
4. Copy `.firebaserc.example` to `.firebaserc` and replace the project ID with yours.
5. From this folder run: `firebase deploy --only hosting`.

You can also upload these files to a GitHub repository. Do not commit private credentials or service-account keys.

## Local preview

Run `firebase emulators:start --only hosting` after installing the Firebase CLI and selecting your project, or use any simple static-file server.

## Notes

- The app only accepts `http` and `https` URLs.
- Sites can refuse iframe embedding, require sign-in, or behave differently in an embedded context.
- The app's sandbox intentionally limits some powerful browser capabilities.