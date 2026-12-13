"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api";
import { currentUser, signOut as authSignOut, type AuthUser } from "./auth";
import type { Collab, CollabInput, GmailStatus, Profile } from "./types";

// Only the "seen the intro" flag stays on the device; everything else lives in the backend.
const ONBOARDED_KEY = "a2s.onboarded.v1";

export function useAppStore() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collabs, setCollabs] = useState<Collab[]>([]);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [onboarded, setOnboardedState] = useState(false);
  const [gmail, setGmail] = useState<GmailStatus>({ connected: false, email: null, configured: false });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, cs, g] = await Promise.all([api.getProfile(), api.listCollabs(), api.gmailStatus()]);
      setProfileState(p);
      setCollabs(cs);
      setGmail(g);
      setReady(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await authSignOut();
        setUser(null);
        return;
      }
      setError(e instanceof ApiError ? e.message : "Can't reach the server. Check your internet connection.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOnboardedState(localStorage.getItem(ONBOARDED_KEY) === "true");
    currentUser()
      .then((u) => {
        setUser(u);
        if (u) load();
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, [load]);

  const onSignedIn = useCallback(
    (u: AuthUser) => {
      setUser(u);
      setReady(false);
      load();
    },
    [load],
  );

  const resetState = useCallback(() => {
    setUser(null);
    setReady(false);
    setProfileState(null);
    setCollabs([]);
  }, []);

  const signOut = useCallback(async () => {
    await authSignOut();
    resetState();
  }, [resetState]);

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount();
    await authSignOut().catch(() => {});
    localStorage.removeItem(ONBOARDED_KEY);
    resetState();
  }, [resetState]);

  const refreshGmail = useCallback(async () => {
    setGmail(await api.gmailStatus());
  }, []);

  const replaceCollab = useCallback((saved: Collab) => {
    setCollabs((cs) => cs.map((c) => (c.id === saved.id ? saved : c)));
  }, []);

  const saveCollab = useCallback(async (input: CollabInput, id?: string) => {
    const saved = id ? await api.updateCollab(id, input) : await api.createCollab(input);
    setCollabs((cs) => (id ? cs.map((c) => (c.id === id ? saved : c)) : [saved, ...cs]));
    return saved;
  }, []);

  const deleteCollab = useCallback(async (id: string) => {
    await api.deleteCollab(id);
    setCollabs((cs) => cs.filter((c) => c.id !== id));
  }, []);

  const markEmailed = useCallback(
    async (id: string) => replaceCollab(await api.markEmailed(id)),
    [replaceCollab],
  );

  const setProfile = useCallback(async (p: Profile) => {
    setProfileState(await api.saveProfile(p));
  }, []);

  const setOnboarded = useCallback(() => {
    setOnboardedState(true);
    localStorage.setItem(ONBOARDED_KEY, "true");
  }, []);

  return {
    authChecked, user, onSignedIn, signOut, deleteAccount,
    ready, error, retry: load, collabs, profile, onboarded, gmail, refreshGmail,
    saveCollab, deleteCollab, markEmailed, replaceCollab, setProfile, setOnboarded,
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
    remindersPaused: c.remindersPaused,
  };
}
