"use client";

import { useState } from "react";
import type { AuthUser } from "@/lib/auth";
import type { PushState } from "@/lib/push";
import type { GmailStatus, Profile } from "@/lib/types";
import { GhostButton, Label } from "./ui";

const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy";

export default function Settings({
  user,
  profile,
  gmail,
  pushState,
  onEditProfile,
  onConnectGmail,
  onDisconnectGmail,
  onEnablePush,
  onSignOut,
  onDeleteAccount,
}: {
  user: AuthUser | null;
  profile: Profile;
  gmail: GmailStatus;
  pushState: PushState;
  onEditProfile: () => void;
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => Promise<void>;
  onEnablePush: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [err, setErr] = useState("");

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="glass flex items-center gap-4 rounded-3xl p-4">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-[#8f6bff] to-[#4527e8] text-xl font-light shadow-[0_8px_30px_rgba(91,60,255,0.5)]">
          {profile.name[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{profile.name}</div>
          <div className="truncate text-sm text-muted">{user?.phone || user?.email || profile.email}</div>
        </div>
        <button onClick={onEditProfile} className="text-sm font-semibold text-[#b9a6ff]">
          Edit
        </button>
      </div>

      <Label>Gmail</Label>
      <div className="rounded-2xl bg-panel p-4">
        {gmail.connected ? (
          <>
            <div className="text-sm">
              ✓ Connected as <span className="font-bold">{gmail.email}</span>
            </div>
            <p className="mt-1 text-xs text-muted">The email agent sends from this address. We can only send, never read your inbox.</p>
            <GhostButton className="mt-3 w-full" onClick={() => run("gmail", onDisconnectGmail)}>
              {busy === "gmail" ? "…" : "Disconnect Gmail"}
            </GhostButton>
          </>
        ) : (
          <>
            <div className="text-sm font-semibold">Send emails in one tap</div>
            <p className="mt-1 text-xs text-muted">
              Connect Gmail so the agent sends reminders from your own address. We only ask for permission to send.
            </p>
            {gmail.configured ? (
              <button
                onClick={() => run("gmail", onConnectGmail)}
                className="mt-3 w-full rounded-full bg-white py-3 text-sm font-bold uppercase tracking-wider text-black transition hover:shadow-[0_10px_40px_rgba(143,107,255,0.45)] active:scale-[0.98]"
              >
                {busy === "gmail" ? "Opening Google…" : "Connect Gmail"}
              </button>
            ) : (
              <p className="mt-2 text-xs text-amber-200">Gmail sending isn&apos;t set up on the server yet.</p>
            )}
          </>
        )}
      </div>

      <Label>Notifications</Label>
      <div className="flex items-center justify-between rounded-2xl bg-panel p-4 text-sm">
        <span>Payment due reminders</span>
        {pushState === "on" ? (
          <span className="font-semibold text-emerald-400">On</span>
        ) : pushState === "denied" ? (
          <span className="text-xs text-amber-200">Blocked in settings</span>
        ) : pushState === "unsupported" ? (
          <span className="text-xs text-muted">Not supported here</span>
        ) : (
          <button onClick={onEnablePush} className="font-semibold text-[#b9a6ff]">
            Turn on
          </button>
        )}
      </div>

      {err && <p className="mt-3 text-sm text-red-400">{err}</p>}

      <div className="mt-6 grid gap-2">
        <GhostButton onClick={onSignOut}>Log out</GhostButton>
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="py-2 text-center text-sm text-muted underline">
          Privacy Policy
        </a>
        <button
          onClick={() => (confirmDelete ? run("delete", onDeleteAccount) : setConfirmDelete(true))}
          className="py-2 text-sm font-semibold text-red-400"
        >
          {busy === "delete"
            ? "Deleting…"
            : confirmDelete
              ? "Tap again to permanently delete your account and all data"
              : "Delete account"}
        </button>
      </div>
    </div>
  );
}
