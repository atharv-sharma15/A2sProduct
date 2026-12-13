"use client";

import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { api } from "./api";

/**
 * Connecting Gmail goes through Google's consent screen. Google doesn't allow it inside an app's
 * WebView, so the Android app opens it in a Chrome Custom Tab and the backend sends the user back
 * with a deep link: app.a2s.creator://gmail?status=connected. In the browser it's a normal redirect
 * back to /?gmail=connected.
 */

export type GmailReturnStatus = "connected" | "cancelled" | "missing_scope" | "expired" | "error";

export async function connectGmail(): Promise<void> {
  const native = Capacitor.isNativePlatform();
  const { url } = await api.gmailAuthUrl(native ? "android" : "web");
  if (native) await Browser.open({ url });
  else window.location.href = url;
}

/** Calls onReturn when the user comes back from Google. Returns an unsubscribe function. */
export function listenForGmailReturn(onReturn: (status: GmailReturnStatus) => void): () => void {
  if (Capacitor.isNativePlatform()) {
    const handle = App.addListener("appUrlOpen", ({ url }) => {
      const u = new URL(url);
      if (u.host !== "gmail" && !u.pathname.includes("gmail")) return;
      Browser.close().catch(() => {});
      onReturn((u.searchParams.get("status") as GmailReturnStatus) || "error");
    });
    return () => void handle.then((h) => h.remove());
  }
  const params = new URLSearchParams(window.location.search);
  const status = params.get("gmail");
  if (status) {
    window.history.replaceState(null, "", "/");
    onReturn(status as GmailReturnStatus);
  }
  return () => {};
}

export const GMAIL_MESSAGES: Record<GmailReturnStatus, string> = {
  connected: "✓ Gmail connected. You can now send emails in one tap.",
  cancelled: "Gmail wasn't connected.",
  missing_scope: "Please tick \"Send email on your behalf\" so we can send for you.",
  expired: "That took too long. Please try connecting again.",
  error: "Couldn't connect Gmail. Please try again.",
};
