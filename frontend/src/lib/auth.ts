"use client";

import { FirebaseAuthentication, type User as FbUser } from "@capacitor-firebase/authentication";
import { Capacitor } from "@capacitor/core";
import { getAuth, RecaptchaVerifier } from "firebase/auth";
import { devAuth, firebaseConfigured, initFirebase } from "./firebase";

/**
 * Login with Firebase Authentication: phone OTP or Google.
 * The same plugin calls work in the Android app (native sign-in, SMS auto-read) and in the browser.
 */

export interface AuthUser {
  uid: string;
  phone: string;
  email: string;
  name: string;
}

const DEV_KEY = "a2s.devUser";

function fromFirebase(u: FbUser | null): AuthUser | null {
  if (!u) return null;
  return { uid: u.uid, phone: u.phoneNumber ?? "", email: u.email ?? "", name: u.displayName ?? "" };
}

export function authAvailable(): boolean {
  return firebaseConfigured || devAuth;
}

export async function currentUser(): Promise<AuthUser | null> {
  if (devAuth) {
    const raw = localStorage.getItem(DEV_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  }
  if (!firebaseConfigured) return null;
  initFirebase();
  const { user } = await FirebaseAuthentication.getCurrentUser();
  return fromFirebase(user);
}

/** The token the backend checks on every request. */
export async function idToken(): Promise<string | null> {
  if (devAuth) {
    const u = await currentUser();
    return u ? `dev:${u.uid}` : null;
  }
  if (!firebaseConfigured) return null;
  try {
    const { token } = await FirebaseAuthentication.getIdToken();
    return token || null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<AuthUser | null> {
  if (devAuth) return devSignIn("google-user", "", "dev@example.com");
  initFirebase();
  const result = await FirebaseAuthentication.signInWithGoogle();
  return fromFirebase(result.user);
}

// ---- phone OTP ----

let recaptcha: RecaptchaVerifier | null = null;

/**
 * Send the OTP. Resolves with a verificationId once the SMS is sent, or with a signed-in user if
 * Android verified the number automatically (auto-read SMS).
 * `recaptchaContainerId` is an empty div on the page; only used in the browser.
 */
export async function sendOtp(
  phoneE164: string,
  recaptchaContainerId: string,
  resend = false,
): Promise<{ verificationId?: string; user?: AuthUser | null }> {
  if (devAuth) return { verificationId: "dev:" + phoneE164 };
  initFirebase();
  await FirebaseAuthentication.removeAllListeners();

  return new Promise(async (resolve, reject) => {
    await FirebaseAuthentication.addListener("phoneCodeSent", (e) => resolve({ verificationId: e.verificationId }));
    await FirebaseAuthentication.addListener("phoneVerificationCompleted", (e) => resolve({ user: fromFirebase(e.user) }));
    await FirebaseAuthentication.addListener("phoneVerificationFailed", (e) => reject(new Error(otpError(e.message))));
    try {
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: phoneE164, resendCode: resend });
      } else {
        recaptcha?.clear();
        recaptcha = new RecaptchaVerifier(getAuth(), recaptchaContainerId, { size: "invisible" });
        await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: phoneE164, recaptchaVerifier: recaptcha });
      }
    } catch (e) {
      reject(new Error(otpError(e instanceof Error ? e.message : String(e))));
    }
  });
}

export async function verifyOtp(verificationId: string, code: string): Promise<AuthUser | null> {
  if (devAuth) {
    if (code !== "123456") throw new Error("Wrong code. In dev mode the code is 123456.");
    const phone = verificationId.slice(4);
    return devSignIn(phone.replace(/\D/g, ""), phone, "");
  }
  try {
    const result = await FirebaseAuthentication.confirmVerificationCode({ verificationId, verificationCode: code });
    return fromFirebase(result.user);
  } catch (e) {
    throw new Error(otpError(e instanceof Error ? e.message : String(e)));
  }
}

function otpError(msg: string): string {
  if (/invalid-verification-code|invalid code/i.test(msg)) return "That code isn't right. Check the SMS and try again.";
  if (/code-expired|expired/i.test(msg)) return "That code has expired. Tap resend.";
  if (/too-many-requests|quota/i.test(msg)) return "Too many attempts. Please wait a bit and try again.";
  if (/invalid-phone-number/i.test(msg)) return "That phone number doesn't look right.";
  return "Couldn't verify your number. Please try again.";
}

export async function signOut(): Promise<void> {
  if (devAuth) {
    localStorage.removeItem(DEV_KEY);
    return;
  }
  await FirebaseAuthentication.signOut();
}

function devSignIn(uid: string, phone: string, email: string): AuthUser {
  const u = { uid, phone, email, name: "" };
  localStorage.setItem(DEV_KEY, JSON.stringify(u));
  return u;
}
