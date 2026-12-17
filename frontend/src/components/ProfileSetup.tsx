"use client";

import { useState } from "react";
import type { Profile } from "@/lib/types";
import { Label, LightWave, PrimaryButton } from "./ui";

export default function ProfileSetup({
  initial,
  prefill,
  onSave,
  onBack,
}: {
  initial: Profile | null;
  /** Suggestions from the login (e.g. Google name and email) for a new profile. */
  prefill?: Profile;
  onSave: (p: Profile) => Promise<void>;
  onBack?: () => void;
}) {
  const start = initial ?? prefill;
  const [name, setName] = useState(start?.name ?? "");
  const [email, setEmail] = useState(start?.email ?? "");
  const [handle, setHandle] = useState(start?.handle ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const valid = name.trim().length > 0 && /^\S+@\S+\.\S+$/.test(email.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setErr("");
    try {
      await onSave({ name: name.trim(), email: email.trim(), handle: handle.trim() });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
      setSaving(false);
    }
  }

  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-black px-6 pb-8">
      <LightWave top="-22%" spark={false} dim />
      <div className="relative flex items-center gap-3 pt-6">
        {onBack && (
          <button onClick={onBack} className="glass grid h-11 w-11 place-items-center rounded-full text-xl transition hover:bg-white/15">
            ←
          </button>
        )}
        <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/60">{initial ? "Your profile" : "Set up"}</span>
      </div>
      <h1 className="animate-rise relative display mt-16 text-[48px]">
        First, tell us
        <br />
        <em>who you are.</em>
      </h1>
      <form onSubmit={submit} className="animate-rise relative mt-6 flex flex-1 flex-col">
        <Label>Your name</Label>
        <input className="field" placeholder="e.g. Atharv Sharma" value={name} onChange={(e) => setName(e.target.value)} />
        <Label>Your Gmail</Label>
        <input
          className="field"
          type="email"
          inputMode="email"
          placeholder="you@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="mt-2 text-xs text-muted">Emails open in this Gmail account, ready to send. We never send for you.</p>
        <Label>Channel handle (optional)</Label>
        <input className="field" placeholder="@yourhandle" value={handle} onChange={(e) => setHandle(e.target.value)} />
        {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        <div className="flex-1" />
        <PrimaryButton type="submit" disabled={!valid || saving} className="mt-8">
          {saving ? "Saving…" : "Continue"}
        </PrimaryButton>
      </form>
    </main>
  );
}
