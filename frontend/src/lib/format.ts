import type { Collab } from "./types";

export function todayISO(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function inr(amount: number): string {
  return "₹" + Math.round(amount || 0).toLocaleString("en-IN");
}

/** Whole days from today to the due date: negative means overdue. */
export function daysUntil(dueDate: string, today = todayISO()): number {
  const a = Date.parse(today + "T00:00:00Z");
  const b = Date.parse(dueDate + "T00:00:00Z");
  return Math.round((b - a) / 86400000);
}

export type DisplayStatus = "paid" | "overdue" | "due_soon" | "pending";

export function displayStatus(c: Collab, today = todayISO()): DisplayStatus {
  if (c.status === "paid") return "paid";
  if (!c.dueDate) return "pending";
  const d = daysUntil(c.dueDate, today);
  if (d < 0) return "overdue";
  if (d <= 3) return "due_soon";
  return "pending";
}

export function dueLabel(c: Collab, today = todayISO()): string {
  if (c.status === "paid") return "Paid";
  if (!c.dueDate) return "No due date";
  const d = daysUntil(c.dueDate, today);
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d > 1) return `Due in ${d} days`;
  if (d === -1) return "1 day overdue";
  return `${-d} days overdue`;
}

export function prettyDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function gmailComposeUrl(opts: {
  from?: string;
  to: string;
  subject: string;
  body: string;
}): string {
  const p = new URLSearchParams({ view: "cm", fs: "1", to: opts.to, su: opts.subject, body: opts.body });
  if (opts.from) p.set("authuser", opts.from);
  return "https://mail.google.com/mail/?" + p.toString();
}

export function mailtoUrl(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function whatsappUrl(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits; // default to India
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
