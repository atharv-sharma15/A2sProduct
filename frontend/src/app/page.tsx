"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CollabDetail from "@/components/CollabDetail";
import CollabForm from "@/components/CollabForm";
import EmailAgent from "@/components/EmailAgent";
import Home from "@/components/Home";
import Landing from "@/components/Landing";
import Login from "@/components/Login";
import Onboarding from "@/components/Onboarding";
import ProfileSetup from "@/components/ProfileSetup";
import Settings from "@/components/Settings";
import { Logo, Sheet } from "@/components/ui";
import { Capacitor } from "@capacitor/core";
import { api } from "@/lib/api";
import { daysUntil, prettyDate } from "@/lib/format";
import { connectGmail, GMAIL_MESSAGES, listenForGmailReturn } from "@/lib/gmailConnect";
import { enablePush, getPushState, listenForNotificationTaps, setupPush, type PushState } from "@/lib/push";
import { useAppStore } from "@/lib/store";
import type { Collab } from "@/lib/types";

type SheetState =
  | { kind: "none" }
  | { kind: "form"; id: string | null }
  | { kind: "detail"; id: string }
  | { kind: "agent"; id?: string; instruction?: string }
  | { kind: "settings" };

function Splash() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <div className="animate-pulse">
        <Logo size={90} />
      </div>
    </main>
  );
}

export default function Page() {
  const s = useAppStore();
  const [sheet, setSheet] = useState<SheetState>({ kind: "none" });
  const [editingProfile, setEditingProfile] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const close = () => setSheet({ kind: "none" });
  const [pushState, setPushState] = useState<PushState>("unsupported");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const { ready, collabs, refreshGmail } = s;

  // Notifications: set up once logged in (links this device to the account) and handle taps
  useEffect(() => {
    if (!ready) return;
    setupPush()
      .then(() => getPushState())
      .then(setPushState)
      .catch(() => setPushState("unsupported"));
    return listenForNotificationTaps((id) => setSheet({ kind: "agent", id }));
  }, [ready]);

  // Tapping a web notification while the app was closed opens /?compose=<collabId>
  useEffect(() => {
    if (!ready) return;
    const id = new URLSearchParams(window.location.search).get("compose");
    if (!id) return;
    window.history.replaceState(null, "", "/");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (collabs.some((c) => c.id === id)) setSheet({ kind: "agent", id });
  }, [ready, collabs]);

  // Coming back from Google's Gmail consent screen
  useEffect(() => {
    if (!ready) return;
    return listenForGmailReturn((status) => {
      showToast(GMAIL_MESSAGES[status] ?? GMAIL_MESSAGES.error);
      refreshGmail().catch(() => {});
    });
  }, [ready, refreshGmail, showToast]);

  async function turnOnReminders() {
    try {
      const state = await enablePush();
      setPushState(state);
      if (state === "on") showToast("🔔 Reminders on. We'll notify you when a payment is due.");
      else if (state === "denied") showToast("Notifications are blocked. Allow them in your settings.");
    } catch {
      showToast("Couldn't turn on reminders. Please try again.");
    }
  }

  /** After saving: act now if payment is already due, otherwise just save and close. */
  function afterSave(saved: Collab) {
    const days = saved.dueDate ? daysUntil(saved.dueDate) : null;
    if (saved.status === "pending" && days !== null && days <= 0 && !saved.remindersPaused) {
      setSheet({ kind: "detail", id: saved.id });
      return;
    }
    close();
    if (saved.status === "paid") showToast(`✓ ${saved.brandName} saved as paid`);
    else if (days === null) showToast(`✓ ${saved.brandName} saved`);
    else if (pushState === "on") showToast(`✓ Saved. We'll remind you on ${prettyDate(saved.dueDate)}.`);
    else showToast(`✓ Saved. Turn on reminders to get notified on ${prettyDate(saved.dueDate)}.`);
  }

  // ---- screens before the home screen ----

  if (!s.authChecked) return <Splash />;

  if (!s.user) {
    // The website opens on the landing page; the Android app keeps its short intro.
    if (!Capacitor.isNativePlatform()) {
      if (!showLogin)
        return (
          <Landing
            onStart={() => {
              setShowLogin(true);
              window.scrollTo(0, 0);
            }}
          />
        );
      return <Login onSignedIn={s.onSignedIn} onBack={() => setShowLogin(false)} />;
    }
    if (!s.onboarded) return <Onboarding onDone={s.setOnboarded} />;
    return <Login onSignedIn={s.onSignedIn} />;
  }

  if (s.error)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-8 text-center">
        <Logo size={90} />
        <p className="text-white/80">{s.error}</p>
        <button onClick={s.retry} className="rounded-full bg-white px-6 py-3 text-sm font-bold uppercase tracking-wider text-black">
          Try again
        </button>
        <button onClick={s.signOut} className="text-sm text-muted underline">
          Log out
        </button>
      </main>
    );

  if (!s.ready) return <Splash />;

  if (!s.profile || editingProfile)
    return (
      <ProfileSetup
        initial={s.profile}
        prefill={{ name: s.user.name, email: s.user.email, handle: "" }}
        onBack={s.profile ? () => setEditingProfile(false) : undefined}
        onSave={async (p) => {
          await s.setProfile(p);
          s.setOnboarded();
          setEditingProfile(false);
        }}
      />
    );

  const detail = sheet.kind === "detail" ? s.collabs.find((c) => c.id === sheet.id) : undefined;
  const editing = sheet.kind === "form" && sheet.id ? s.collabs.find((c) => c.id === sheet.id) ?? null : null;

  return (
    <>
      <Home
        profile={s.profile}
        collabs={s.collabs}
        onAdd={() => setSheet({ kind: "form", id: null })}
        onOpen={(c) => setSheet({ kind: "detail", id: c.id })}
        onAsk={(instruction) => setSheet({ kind: "agent", instruction })}
        onProfile={() => setSheet({ kind: "settings" })}
        pushState={pushState}
        onEnablePush={turnOnReminders}
      />

      <Sheet open={sheet.kind === "form"} onClose={close} title={editing ? "Edit collab" : "New brand collab"}>
        {sheet.kind === "form" && (
          <CollabForm
            collab={editing}
            onSave={async (input, id) => {
              afterSave(await s.saveCollab(input, id));
            }}
          />
        )}
      </Sheet>

      <Sheet open={!!detail} onClose={close} title="Collab details">
        {detail && (
          <CollabDetail
            collab={detail}
            onEdit={() => setSheet({ kind: "form", id: detail.id })}
            onDraft={() => setSheet({ kind: "agent", id: detail.id })}
            onSave={s.saveCollab}
            onDelete={async () => {
              await s.deleteCollab(detail.id);
              close();
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet.kind === "agent"} onClose={close} title="✨ Email agent">
        {sheet.kind === "agent" && (
          <EmailAgent
            collabs={s.collabs}
            profile={s.profile}
            initialCollabId={sheet.id}
            initialInstruction={sheet.instruction}
            gmail={s.gmail}
            onSent={(id) => void s.markEmailed(id)}
            onSentViaGmail={s.replaceCollab}
            onConnectGmail={connectGmail}
          />
        )}
      </Sheet>

      <Sheet open={sheet.kind === "settings"} onClose={close} title="Account">
        {sheet.kind === "settings" && (
          <Settings
            user={s.user}
            profile={s.profile}
            gmail={s.gmail}
            pushState={pushState}
            onEditProfile={() => {
              close();
              setEditingProfile(true);
            }}
            onConnectGmail={connectGmail}
            onDisconnectGmail={async () => {
              await api.gmailDisconnect();
              await s.refreshGmail();
              showToast("Gmail disconnected");
            }}
            onEnablePush={turnOnReminders}
            onSignOut={() => {
              close();
              s.signOut();
            }}
            onDeleteAccount={async () => {
              await s.deleteAccount();
              close();
              showToast("Your account and data have been deleted.");
            }}
          />
        )}
      </Sheet>

      {toast && (
        <div className="animate-fade-in fixed inset-x-0 top-4 z-[60] mx-auto w-fit max-w-[90%] rounded-2xl border border-white/15 bg-[#111318]/95 px-4 py-3 text-center text-sm font-semibold shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </>
  );
}
