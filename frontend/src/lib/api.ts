import { idToken } from "./auth";
import type { Collab, CollabInput, Draft, DraftRequest, GmailStatus, Profile } from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await idToken();
  const res = await fetch(API_URL + path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") msg = body.detail;
    } catch {}
    throw new ApiError(msg, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const post = (body?: unknown): RequestInit => ({ method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  getProfile: () => call<Profile | null>("/api/profile"),
  saveProfile: (p: Profile) => call<Profile>("/api/profile", { method: "PUT", body: JSON.stringify(p) }),
  deleteAccount: () => call<void>("/api/me", { method: "DELETE" }),

  listCollabs: () => call<Collab[]>("/api/collabs"),
  createCollab: (c: CollabInput) => call<Collab>("/api/collabs", post(c)),
  updateCollab: (id: string, c: CollabInput) =>
    call<Collab>(`/api/collabs/${id}`, { method: "PUT", body: JSON.stringify(c) }),
  deleteCollab: (id: string) => call<void>(`/api/collabs/${id}`, { method: "DELETE" }),
  markEmailed: (id: string) => call<Collab>(`/api/collabs/${id}/emailed`, post()),

  draft: (r: DraftRequest) => call<Draft>("/api/draft", post(r)),

  gmailStatus: () => call<GmailStatus>("/api/gmail/status"),
  gmailAuthUrl: (platform: "web" | "android") => call<{ url: string }>("/api/gmail/auth-url", post({ platform })),
  gmailDisconnect: () => call<void>("/api/gmail/disconnect", post()),
  gmailSend: (collabId: string, subject: string, body: string) =>
    call<Collab>("/api/gmail/send", post({ collabId, subject, body })),

  pushPublicKey: () => call<{ publicKey: string }>("/api/push/public-key"),
  pushSubscribe: (sub: PushSubscriptionJSON) => call<{ ok: boolean; sent: number }>("/api/push/subscribe", post(sub)),
  pushRegisterFcm: (token: string) => call<{ ok: boolean; sent: number }>("/api/push/fcm", post({ token })),
  pushTest: () => call<{ sent: number }>("/api/push/test", post()),
};
