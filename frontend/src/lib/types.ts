export type Platform = "YouTube" | "Instagram" | "Facebook" | "Other";

export type PaymentStatus = "pending" | "paid";

export interface Collab {
  id: string;
  brandName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  platform: Platform;
  deliverable: string; // e.g. "1 Reel + 2 Stories"
  amount: number; // in INR
  dueDate: string | null; // YYYY-MM-DD, when payment is due
  status: PaymentStatus;
  notes: string;
  remindersPaused: boolean; // brand replied: no due-date reminders
  createdAt: string; // ISO
  paidAt: string | null; // ISO
  lastEmailedAt: string | null; // ISO
}

export interface Profile {
  name: string;
  email: string; // creator's own Gmail, used to open compose in the right account
  handle: string; // e.g. @atharv on Instagram
}

export type EmailIntent = "payment_reminder" | "follow_up" | "thank_you" | "custom";

export type EmailTone = "friendly" | "professional" | "firm";

export type CollabInput = Omit<Collab, "id" | "createdAt" | "paidAt" | "lastEmailedAt">;

export interface DraftRequest {
  collabId: string;
  intent: EmailIntent;
  tone: EmailTone;
  instruction: string;
  today: string;
}

export interface Draft {
  subject: string;
  body: string;
  source: "ai" | "template";
  note?: string | null;
}

export interface GmailStatus {
  connected: boolean;
  email: string | null;
  configured: boolean;
}
