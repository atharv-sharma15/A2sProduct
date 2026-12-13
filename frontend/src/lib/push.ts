"use client";

import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { api } from "./api";

/**
 * Due-date notifications.
 * - Android app: Firebase Cloud Messaging through @capacitor/push-notifications.
 * - Browser: Web Push through the service worker in /public/sw.js.
 * Tapping a notification calls the handler given to listenForNotificationTaps with the collab id.
 */

export type PushState = "unsupported" | "denied" | "off" | "on";

const native = () => Capacitor.isNativePlatform();

function webSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function setupPush(): Promise<void> {
  if (native()) {
    await PushNotifications.createChannel({
      id: "reminders",
      name: "Payment reminders",
      description: "When a brand payment is due",
      importance: 4,
    }).catch(() => {});
    return;
  }
  if (webSupported()) await navigator.serviceWorker.register("/sw.js");
}

export async function getPushState(): Promise<PushState> {
  if (native()) {
    const p = await PushNotifications.checkPermissions();
    if (p.receive === "denied") return "denied";
    if (p.receive !== "granted") return "off";
    // Permission granted: register again so the backend always has this device's current token
    await registerNative();
    return "on";
  }
  if (!webSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") {
    await api.pushSubscribe(sub.toJSON()).catch(() => {}); // re-link in case another account used this browser
    return "on";
  }
  return "off";
}

let nativeListenersAdded = false;

async function registerNative(): Promise<void> {
  if (!nativeListenersAdded) {
    nativeListenersAdded = true;
    await PushNotifications.addListener("registration", (t) => void api.pushRegisterFcm(t.value).catch(() => {}));
    await PushNotifications.addListener("registrationError", (e) => console.warn("Push registration failed", e));
  }
  await PushNotifications.register();
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Ask permission, subscribe this device, and register it with the backend. */
export async function enablePush(): Promise<PushState> {
  if (native()) {
    const p = await PushNotifications.requestPermissions();
    if (p.receive !== "granted") return p.receive === "denied" ? "denied" : "off";
    await registerNative();
    return "on";
  }
  if (!webSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const { publicKey } = await api.pushPublicKey();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  await api.pushSubscribe(sub.toJSON());
  return "on";
}

/** Calls onTap(collabId) when the user taps a due-date notification. Returns an unsubscribe function. */
export function listenForNotificationTaps(onTap: (collabId: string) => void): () => void {
  if (native()) {
    const handle = PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
      const id = a.notification.data?.collabId;
      if (id) onTap(String(id));
    });
    return () => void handle.then((h) => h.remove());
  }
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const onMessage = (e: MessageEvent) => {
    if (e.data?.type === "compose" && e.data.collabId) onTap(e.data.collabId);
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => navigator.serviceWorker.removeEventListener("message", onMessage);
}
