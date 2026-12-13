"use client";

import { useState } from "react";
import type { Collab, CollabInput, Platform } from "@/lib/types";
import { toInput } from "@/lib/store";
import { Chip, Label, PrimaryButton } from "./ui";

const PLATFORMS: Platform[] = ["Instagram", "YouTube", "Facebook", "Other"];

const EMPTY: CollabInput = {
  brandName: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  platform: "Instagram",
  deliverable: "",
  amount: 0,
  dueDate: null,
  status: "pending",
  notes: "",
  remindersPaused: false,
};

export default function CollabForm({
  collab,
  onSave,
}: {
  collab: Collab | null;
  onSave: (input: CollabInput, id?: string) => Promise<unknown>;
}) {
  const [f, setF] = useState<CollabInput>(collab ? toInput(collab) : EMPTY);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof CollabInput>(k: K, v: CollabInput[K]) => setF((x) => ({ ...x, [k]: v }));

  const emailOk = !f.contactEmail || /^\S+@\S+\.\S+$/.test(f.contactEmail);
  const valid = f.brandName.trim() && (f.contactEmail.trim() || f.contactPhone.trim()) && emailOk;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setErr("");
    try {
      await onSave({ ...f, brandName: f.brandName.trim(), dueDate: f.dueDate || null }, collab?.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Label>Brand name *</Label>
      <input className="field" placeholder="e.g. Nike" value={f.brandName} onChange={(e) => set("brandName", e.target.value)} />

      <Label>Contact person</Label>
      <input className="field" placeholder="e.g. Riya Mehta" value={f.contactName} onChange={(e) => set("contactName", e.target.value)} />

      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <div>
          <Label>Email</Label>
          <input
            className="field"
            type="email"
            inputMode="email"
            placeholder="riya@brand.com"
            value={f.contactEmail}
            onChange={(e) => set("contactEmail", e.target.value)}
          />
        </div>
        <div>
          <Label>Phone</Label>
          <input
            className="field"
            type="tel"
            inputMode="tel"
            placeholder="+91 98765 43210"
            value={f.contactPhone}
            onChange={(e) => set("contactPhone", e.target.value)}
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">Add an email, a phone number, or both.</p>
      {!emailOk && <p className="mt-1 text-xs text-red-400">That email doesn&apos;t look right.</p>}

      <Label>Platform</Label>
      <div className="flex flex-wrap gap-2">
        {PLATFORMS.map((p) => (
          <Chip key={p} active={f.platform === p} onClick={() => set("platform", p)}>
            {p}
          </Chip>
        ))}
      </div>

      <Label>Deliverable</Label>
      <input
        className="field"
        placeholder="e.g. 1 Reel + 2 Stories"
        value={f.deliverable}
        onChange={(e) => set("deliverable", e.target.value)}
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Amount (₹)</Label>
          <input
            className="field"
            inputMode="numeric"
            placeholder="25000"
            value={f.amount ? String(f.amount) : ""}
            onChange={(e) => set("amount", Number(e.target.value.replace(/[^\d.]/g, "")) || 0)}
          />
        </div>
        <div>
          <Label>Payment due</Label>
          <input
            className="field [color-scheme:dark]"
            type="date"
            value={f.dueDate ?? ""}
            onChange={(e) => set("dueDate", e.target.value || null)}
          />
        </div>
      </div>

      <Label>Payment status</Label>
      <div className="flex gap-2">
        <Chip active={f.status === "pending"} onClick={() => set("status", "pending")}>
          Pending
        </Chip>
        <Chip active={f.status === "paid"} onClick={() => set("status", "paid")}>
          Paid
        </Chip>
      </div>

      <Label>Notes</Label>
      <textarea
        className="field min-h-20 resize-none"
        placeholder="Invoice sent on 2 Dec, usage rights 3 months…"
        value={f.notes}
        onChange={(e) => set("notes", e.target.value)}
      />

      {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
      <PrimaryButton type="submit" disabled={!valid || saving} className="mt-6">
        {saving ? "Saving…" : collab ? "Save changes" : "Add collab"}
      </PrimaryButton>
    </form>
  );
}
