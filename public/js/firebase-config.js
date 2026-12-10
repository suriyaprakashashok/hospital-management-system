import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Will be populated from `npx -y firebase-tools@latest apps:sdkconfig web`
export const firebaseConfig = {
  apiKey: "REPLACE_WITH_API_KEY",
  authDomain: "REPLACE_WITH_AUTH_DOMAIN",
  projectId: "REPLACE_WITH_PROJECT_ID",
  storageBucket: "REPLACE_WITH_STORAGE_BUCKET",
  messagingSenderId: "REPLACE_WITH_SENDER_ID",
  appId: "REPLACE_WITH_APP_ID"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

/**
 * Create a temporary secondary Auth instance so an admin can register
 * a walk-in patient account without signing out of the admin session.
 */
export async function withSecondaryAuth(fn) {
  const existing = getApps().find((a) => a.name === "secondary");
  if (existing) {
    await deleteApp(existing);
  }
  const secApp = initializeApp(firebaseConfig, "secondary");
  const secAuth = getAuth(secApp);
  const secDb = getFirestore(secApp);
  try {
    return await fn(secAuth, secDb);
  } finally {
    try {
      await signOut(secAuth);
    } catch (_) {}
    await deleteApp(secApp);
  }
}
