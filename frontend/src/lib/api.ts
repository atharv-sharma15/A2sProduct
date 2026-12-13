import type { Collab, CollabInput, Draft, DraftRequest, Profile } from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API_URL + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") msg = body.detail;
    } catch {}
    throw new Error(msg);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  getProfile: () => call<Profile | null>("/api/profile"),
  saveProfile: (p: Profile) => call<Profile>("/api/profile", { method: "PUT", body: JSON.stringify(p) }),
  listCollabs: () => call<Collab[]>("/api/collabs"),
  createCollab: (c: CollabInput) => call<Collab>("/api/collabs", { method: "POST", body: JSON.stringify(c) }),
  updateCollab: (id: string, c: CollabInput) =>
    call<Collab>(`/api/collabs/${id}`, { method: "PUT", body: JSON.stringify(c) }),
  deleteCollab: (id: string) => call<void>(`/api/collabs/${id}`, { method: "DELETE" }),
  markEmailed: (id: string) => call<Collab>(`/api/collabs/${id}/emailed`, { method: "POST" }),
  draft: (r: DraftRequest) => call<Draft>("/api/draft", { method: "POST", body: JSON.stringify(r) }),
};
