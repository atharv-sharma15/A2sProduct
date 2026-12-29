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
  await authReady();
  const { user } = await FirebaseAuthentication.getCurrentUser();
  return fromFirebase(user);
}

/**
 * On a fresh page load (a refresh, or coming back from Google's Gmail screen) the browser SDK
 * restores the saved login a moment later. Without waiting, the app sees "no user" and shows the
 * login page. The Android app keeps its login natively, so only the browser needs this.
 */
async function authReady(): Promise<void> {
  initFirebase();
  if (!Capacitor.isNativePlatform()) await getAuth().authStateReady();
}

/** The token the backend checks on every request. */
export async function idToken(): Promise<string | null> {
  if (devAuth) {
    const u = await currentUser();
    return u ? `dev:${u.uid}` : null;
  }
  if (!firebaseConfigured) return null;
  try {
    await authReady();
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
let recaptchaContainer = "";

/**
 * Load and render the invisible reCAPTCHA ahead of time (browser only). Without this, clicking
 * "Send OTP" first downloads Google's reCAPTCHA script and renders it, then runs the check, then
 * asks Firebase for the SMS: all one after another. Call it when the login screen opens.
 */
export function prepareOtp(recaptchaContainerId: string): void {
  if (devAuth || !firebaseConfigured || Capacitor.isNativePlatform() || recaptcha) return;
  initFirebase();
  recaptchaContainer = recaptchaContainerId;
  const verifier = new RecaptchaVerifier(getAuth(), recaptchaContainerId, { size: "invisible" });
  recaptcha = verifier;
  verifier.render().catch(() => {
    // e.g. offline: drop it, and sendOtp makes a fresh one on click
    if (recaptcha === verifier) resetRecaptcha();
  });
}

/** The login screen is closing: remove the reCAPTCHA so a later visit starts clean. */
export function releaseOtp(): void {
  recaptchaContainer = "";
  resetRecaptcha();
}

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
  if (!Capacitor.isNativePlatform()) prepareOtp(recaptchaContainerId); // no-op if already loaded (the usual case)
  const used = recaptcha;

  return new Promise(async (resolve, reject) => {
    await FirebaseAuthentication.addListener("phoneCodeSent", (e) => resolve({ verificationId: e.verificationId }));
    await FirebaseAuthentication.addListener("phoneVerificationCompleted", (e) => resolve({ user: fromFirebase(e.user) }));
    await FirebaseAuthentication.addListener("phoneVerificationFailed", (e) => {
      renewRecaptcha(used);
      reject(new Error(otpError(`${e.code ?? ""} ${e.message}`)));
    });
    try {
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: phoneE164, resendCode: resend });
      } else {
        await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: phoneE164, recaptchaVerifier: used! });
        renewRecaptcha(used); // a used reCAPTCHA can't be reused: get the next one ready for "Resend"
      }
    } catch (e) {
      renewRecaptcha(used);
      reject(new Error(otpError(errText(e))));
    }
  });
}

/**
 * Replace a used or failed reCAPTCHA with a fresh, preloaded one. Only once per attempt: on the web a
 * failed send both fires "phoneVerificationFailed" and returns normally.
 */
function renewRecaptcha(used: RecaptchaVerifier | null) {
  if (Capacitor.isNativePlatform() || recaptcha !== used) return;
  resetRecaptcha();
  if (recaptchaContainer) prepareOtp(recaptchaContainer);
}

/** A used or failed reCAPTCHA can't be reused: the next attempt gets a fresh one. */
function resetRecaptcha() {
  try {
    recaptcha?.clear();
  } catch {
    /* already gone */
  }
  recaptcha = null;
}

function errText(e: unknown): string {
  if (e && typeof e === "object" && "code" in e) return `${String((e as { code: unknown }).code)} ${String(e)}`;
  return e instanceof Error ? e.message : String(e);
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
    throw new Error(otpError(errText(e)));
  }
}

function otpError(msg: string): string {
  console.warn("Phone login error:", msg); // the real Firebase code, for debugging
  if (/invalid-verification-code|invalid code/i.test(msg)) return "That code isn't right. Check the SMS and try again.";
  if (/code-expired|session-expired|expired/i.test(msg)) return "That code has expired. Tap resend.";
  if (/too-many-requests|quota/i.test(msg)) return "Too many attempts. Please wait a bit and try again.";
  if (/invalid-phone-number|missing-phone-number/i.test(msg)) return "That phone number doesn't look right.";
  if (/network-request-failed/i.test(msg)) return "No internet connection. Check it and try again.";
  if (/captcha|app-credential|app-not-authorized/i.test(msg))
    return "The security check didn't pass. Refresh the page and try again (open it in Chrome if it's inside another app).";
  if (/error-code:-39|sms|operation-not-allowed|billing/i.test(msg))
    return "We couldn't send an SMS to this number right now. Try again in a minute, or continue with Google.";
  const code = msg.match(/auth\/[\w-]+/)?.[0];
  return `Couldn't verify your number. Please try again.${code ? ` (${code})` : ""}`;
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
