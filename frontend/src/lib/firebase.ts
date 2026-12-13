import { getApps, initializeApp } from "firebase/app";

// From Firebase console → Project settings → Your apps → Web app. These values are public by design.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/** Local testing without Firebase: the backend must also run with AUTH_DEV_MODE=true. */
export const devAuth = !firebaseConfigured && process.env.NEXT_PUBLIC_AUTH_DEV_MODE === "true";

export function initFirebase() {
  if (firebaseConfigured && typeof window !== "undefined" && getApps().length === 0) {
    initializeApp(config);
  }
}
