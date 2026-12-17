"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { displayStatus, gmailComposeUrl, inr, mailtoUrl, todayISO, whatsappUrl } from "@/lib/format";
import type { Collab, Draft, EmailIntent, EmailTone, GmailStatus, Profile } from "@/lib/types";
import { Chip, GhostButton, Label, PrimaryButton } from "./ui";

const INTENTS: { id: EmailIntent; label: string }[] = [
  { id: "payment_reminder", label: "💸 Payment reminder" },
  { id: "follow_up", label: "🔁 Follow up" },
  { id: "thank_you", label: "🙏 Thank you" },
  { id: "custom", label: "✍️ Custom" },
];

const TONES: EmailTone[] = ["friendly", "professional", "firm"];

export default function EmailAgent({
  collabs,
  profile,
  initialCollabId,
  initialInstruction = "",
  gmail,
  onSent,
  onSentViaGmail,
  onConnectGmail,
}: {
  collabs: Collab[];
  profile: Profile;
  initialCollabId?: string;
  initialInstruction?: string;
  gmail: GmailStatus;
  /** Opened in another app (Gmail compose, mail app, WhatsApp): we just record it. */
  onSent: (collabId: string) => void;
  /** Sent by our backend from the creator's Gmail. */
  onSentViaGmail: (updated: Collab) => void;
  onConnectGmail: () => Promise<void>;
}) {
  const first = collabs.find((c) => c.id === initialCollabId) ?? collabs[0];
  const [collabId, setCollabId] = useState(first?.id ?? "");
  const collab = collabs.find((c) => c.id === collabId);
  const [intent, setIntent] = useState<EmailIntent>(
    initialInstruction ? "custom" : collab && collab.status === "paid" ? "thank_you" : "payment_reminder",
  );
  const [tone, setTone] = useState<EmailTone>(collab && displayStatus(collab) === "overdue" ? "professional" : "friendly");
  const [instruction, setInstruction] = useState(initialInstruction);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (!collab) {
    return <p className="py-6 text-center text-muted">Add a brand collab first, then I can draft emails for it.</p>;
  }

  async function generate() {
    setLoading(true);
    setErr("");
    try {
      const d = await api.draft({ collabId, intent, tone, instruction, today: todayISO() });
      setDraft(d);
      setSubject(d.subject);
      setBody(d.body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't draft the email");
    } finally {
      setLoading(false);
    }
  }

  async function sendViaGmail() {
    if (!collab || sending) return;
    setSending(true);
    setErr("");
    try {
      const updated = await api.gmailSend(collab.id, subject, body);
      setSentTo(collab.contactEmail);
      onSentViaGmail(updated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send the email");
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <div className="py-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 text-3xl text-emerald-400">✓</div>
        <div className="display mt-4 text-4xl">
          Sent<em>!</em>
        </div>
        <p className="mt-2 text-sm text-muted">
          Your email to {sentTo} went out from {gmail.email}.
          <br />
          Replies will land in your Gmail inbox.
        </p>
        <p className="mt-4 text-xs text-muted">If they reply, tap “Brand replied” on the collab to stop reminders.</p>
      </div>
    );
  }

  if (draft) {
    const canSendDirect = Boolean(collab.contactEmail && gmail.connected);
    return (
      <div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">
            To: <span className="text-white">{collab.contactEmail || collab.contactPhone}</span>
          </span>
          <span className={`text-xs font-semibold ${draft.source === "ai" ? "text-[#b9a6ff]" : "text-amber-300"}`}>
            {draft.source === "ai" ? "✨ AI draft" : "Template"}
          </span>
        </div>
        {draft.note && <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">{draft.note}</p>}

        <Label>Subject</Label>
        <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Label>Message</Label>
        <textarea className="field min-h-64 resize-y text-[15px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} />

        {err && <p className="mt-3 text-sm text-red-400">{err}</p>}

        {canSendDirect ? (
          <>
            <PrimaryButton className="mt-5" onClick={sendViaGmail} disabled={sending || !subject.trim() || !body.trim()}>
              {sending ? "Sending…" : "Send email ✉️"}
            </PrimaryButton>
            <p className="mt-2 text-center text-xs text-muted">Sends right away from {gmail.email}</p>
          </>
        ) : collab.contactEmail ? (
          <a
            href={gmailComposeUrl({ from: profile.email, to: collab.contactEmail, subject, body })}
            target="_blank"
            rel="noreferrer"
            onClick={() => onSent(collab.id)}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-sm font-bold uppercase tracking-wider text-black transition hover:-translate-y-0.5 hover:shadow-[0_10px_40px_rgba(143,107,255,0.45)] active:scale-[0.98]"
          >
            Open in Gmail →
          </a>
        ) : (
          <p className="mt-4 text-sm text-amber-200">No email saved for this brand. Send it on WhatsApp or copy it.</p>
        )}
        {!canSendDirect && collab.contactEmail && (
          <p className="mt-2 text-center text-xs text-muted">Opens a ready-to-send draft in {profile.email}</p>
        )}
        {!gmail.connected && gmail.configured && collab.contactEmail && (
          <button
            onClick={() => onConnectGmail().catch((e) => setErr(e instanceof Error ? e.message : "Couldn't open Google"))}
            className="mt-4 flex w-full items-center justify-between rounded-2xl border border-[#8f6bff]/35 bg-[#5b3cff]/10 px-4 py-3 text-left text-sm"
          >
            <span>
              <span className="font-semibold">Send in one tap</span>
              <br />
              <span className="text-xs text-white/70">Connect your Gmail and we&apos;ll send it for you</span>
            </span>
            <span className="text-[#b9a6ff]">Connect ›</span>
          </button>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2">
          {canSendDirect && (
            <GhostButton
              href={gmailComposeUrl({ from: gmail.email ?? profile.email, to: collab.contactEmail, subject, body })}
              onClick={() => onSent(collab.id)}
            >
              Gmail draft
            </GhostButton>
          )}
          {collab.contactEmail && !canSendDirect && (
            <GhostButton href={mailtoUrl(collab.contactEmail, subject, body)} onClick={() => onSent(collab.id)}>
              Mail app
            </GhostButton>
          )}
          {collab.contactPhone && (
            <GhostButton href={whatsappUrl(collab.contactPhone, body)} onClick={() => onSent(collab.id)}>
              WhatsApp
            </GhostButton>
          )}
          <GhostButton
            onClick={async () => {
              await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied ✓" : "Copy"}
          </GhostButton>
        </div>
        <button onClick={() => setDraft(null)} className="mt-5 w-full py-2 text-sm font-semibold text-[#b9a6ff]">
          ↺ Change options & redraft
        </button>
      </div>
    );
  }

  return (
    <div>
      <Label>Brand</Label>
      <select className="field appearance-none" value={collabId} onChange={(e) => setCollabId(e.target.value)}>
        {collabs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.brandName} · {inr(c.amount)} · {c.status}
          </option>
        ))}
      </select>

      <Label>What should I write?</Label>
      <div className="flex flex-wrap gap-2">
        {INTENTS.map((i) => (
          <Chip key={i.id} active={intent === i.id} onClick={() => setIntent(i.id)}>
            {i.label}
          </Chip>
        ))}
      </div>

      <Label>Tone</Label>
      <div className="flex gap-2">
        {TONES.map((t) => (
          <Chip key={t} active={tone === t} onClick={() => setTone(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </Chip>
        ))}
      </div>

      <Label>Anything to add? {intent === "custom" ? "*" : "(optional)"}</Label>
      <textarea
        className="field min-h-24 resize-none"
        placeholder={
          intent === "custom"
            ? "e.g. Ask if they want to extend the campaign to YouTube Shorts"
            : "e.g. Mention the invoice was sent on 2 Dec"
        }
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
      />

      {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
      <PrimaryButton className="mt-6" onClick={generate} disabled={loading || (intent === "custom" && !instruction.trim())}>
        {loading ? "Drafting your email…" : "✨ Draft email"}
      </PrimaryButton>
    </div>
  );
}
