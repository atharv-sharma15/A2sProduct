"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Collab, CollabInput, Profile } from "./types";

// Only the "seen the intro" flag stays in the browser; everything else lives in the FastAPI backend.
const ONBOARDED_KEY = "a2s.onboarded.v1";

export function useAppStore() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collabs, setCollabs] = useState<Collab[]>([]);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [onboarded, setOnboardedState] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, cs] = await Promise.all([api.getProfile(), api.listCollabs()]);
      setProfileState(p);
      setCollabs(cs);
      setReady(true);
    } catch {
      setError("Can't reach the server. Is the backend running on port 8000?");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOnboardedState(localStorage.getItem(ONBOARDED_KEY) === "true");
    load();
  }, [load]);

  const saveCollab = useCallback(async (input: CollabInput, id?: string) => {
    const saved = id ? await api.updateCollab(id, input) : await api.createCollab(input);
    setCollabs((cs) => (id ? cs.map((c) => (c.id === id ? saved : c)) : [saved, ...cs]));
    return saved;
  }, []);

  const deleteCollab = useCallback(async (id: string) => {
    await api.deleteCollab(id);
    setCollabs((cs) => cs.filter((c) => c.id !== id));
  }, []);

  const markEmailed = useCallback(async (id: string) => {
    const saved = await api.markEmailed(id);
    setCollabs((cs) => cs.map((c) => (c.id === id ? saved : c)));
  }, []);

  const setProfile = useCallback(async (p: Profile) => {
    setProfileState(await api.saveProfile(p));
  }, []);

  const setOnboarded = useCallback(() => {
    setOnboardedState(true);
    localStorage.setItem(ONBOARDED_KEY, "true");
  }, []);

  return {
    ready, error, retry: load, collabs, profile, onboarded,
    saveCollab, deleteCollab, markEmailed, setProfile, setOnboarded,
  };
}

export function toInput(c: Collab): CollabInput {
  return {
    brandName: c.brandName,
    contactName: c.contactName,
    contactEmail: c.contactEmail,
    contactPhone: c.contactPhone,
    platform: c.platform,
    deliverable: c.deliverable,
    amount: c.amount,
    dueDate: c.dueDate,
    status: c.status,
    notes: c.notes,
  };
}
