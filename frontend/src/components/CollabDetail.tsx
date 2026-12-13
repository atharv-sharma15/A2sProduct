"use client";

import { useState } from "react";
import type { Collab } from "@/lib/types";
import { displayStatus, dueLabel, inr, prettyDate, whatsappUrl } from "@/lib/format";
import { toInput } from "@/lib/store";
import { BrandAvatar, GhostButton, PrimaryButton, StatusPill } from "./ui";

function Row({ k, v }: { k: string; v: string }) {
  if (!v) return null;
  return (
    <div className="flex justify-between gap-4 border-b border-line py-3 text-sm last:border-0">
      <span className="text-muted">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}

export default function CollabDetail({
  collab: c,
  onEdit,
  onDraft,
  onSave,
  onDelete,
}: {
  collab: Collab;
  onEdit: () => void;
  onDraft: () => void;
  onSave: (input: ReturnType<typeof toInput>, id: string) => Promise<unknown>;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const st = displayStatus(c);

  async function toggleReplied() {
    setBusy(true);
    try {
      await onSave({ ...toInput(c), remindersPaused: !c.remindersPaused }, c.id);
    } finally {
      setBusy(false);
    }
  }

  async function togglePaid() {
    setBusy(true);
    try {
      await onSave({ ...toInput(c), status: c.status === "paid" ? "pending" : "paid" }, c.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        <BrandAvatar name={c.brandName} size={56} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-bold">{c.brandName}</div>
          <div className="text-sm text-muted">
            {c.platform}
            {c.deliverable ? ` · ${c.deliverable}` : ""}
          </div>
        </div>
      </div>

      <div className="glass mt-5 rounded-3xl p-5">
        <div className="text-sm text-white/70">Amount</div>
        <div className="mt-1 flex items-end justify-between">
          <div className="text-4xl font-extrabold tracking-tight">{inr(c.amount)}</div>
          <StatusPill status={st} label={dueLabel(c)} />
        </div>
      </div>

      {c.status === "pending" && (
        <button
          onClick={toggleReplied}
          disabled={busy}
          className={`mt-4 flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm ${
            c.remindersPaused ? "border-emerald-500/30 bg-emerald-500/10" : "border-line bg-panel"
          }`}
        >
          <span>
            <span className="font-semibold">{c.remindersPaused ? "💬 Brand replied" : "Did the brand reply?"}</span>
            <br />
            <span className="text-xs text-white/60">
              {c.remindersPaused ? "Reminders are paused for this collab" : "Tap to pause due-date reminders"}
            </span>
          </span>
          <span className="text-xs font-semibold text-blue-300">{c.remindersPaused ? "Resume" : "Brand replied"}</span>
        </button>
      )}

      <div className="mt-4 rounded-2xl bg-panel px-4">
        <Row k="Contact" v={c.contactName} />
        <Row k="Email" v={c.contactEmail} />
        <Row k="Phone" v={c.contactPhone} />
        <Row k="Payment due" v={prettyDate(c.dueDate)} />
        <Row k="Paid on" v={c.paidAt ? prettyDate(c.paidAt) : ""} />
        <Row k="Last emailed" v={c.lastEmailedAt ? prettyDate(c.lastEmailedAt) : ""} />
        <Row k="Notes" v={c.notes} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {c.contactEmail && <GhostButton href={`mailto:${c.contactEmail}`}>✉️ Mail</GhostButton>}
        {c.contactPhone && <GhostButton href={`tel:${c.contactPhone}`}>📞 Call</GhostButton>}
        {c.contactPhone && <GhostButton href={whatsappUrl(c.contactPhone, "")}>💬 WhatsApp</GhostButton>}
      </div>

      <PrimaryButton className="mt-5" onClick={onDraft}>
        ✨ Draft email with AI
      </PrimaryButton>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <GhostButton onClick={togglePaid}>{busy ? "…" : c.status === "paid" ? "Mark as pending" : "✓ Mark as paid"}</GhostButton>
        <GhostButton onClick={onEdit}>Edit</GhostButton>
      </div>

      <button
        onClick={async () => {
          if (!confirmDelete) return setConfirmDelete(true);
          setBusy(true);
          await onDelete();
        }}
        className="mt-5 w-full py-2 text-sm font-semibold text-red-400"
      >
        {confirmDelete ? "Tap again to delete this collab" : "Delete collab"}
      </button>
    </div>
  );
}
