"use client";

import { useState } from "react";
import CollabDetail from "@/components/CollabDetail";
import CollabForm from "@/components/CollabForm";
import EmailAgent from "@/components/EmailAgent";
import Home from "@/components/Home";
import Onboarding from "@/components/Onboarding";
import ProfileSetup from "@/components/ProfileSetup";
import { Logo, Sheet } from "@/components/ui";
import { useAppStore } from "@/lib/store";

type SheetState =
  | { kind: "none" }
  | { kind: "form"; id: string | null }
  | { kind: "detail"; id: string }
  | { kind: "agent"; id?: string; instruction?: string };

export default function Page() {
  const s = useAppStore();
  const [sheet, setSheet] = useState<SheetState>({ kind: "none" });
  const [editingProfile, setEditingProfile] = useState(false);
  const close = () => setSheet({ kind: "none" });

  if (s.error)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-8 text-center">
        <Logo size={90} />
        <p className="text-white/80">{s.error}</p>
        <button onClick={s.retry} className="rounded-2xl bg-white px-6 py-3 font-bold text-black">
          Try again
        </button>
      </main>
    );

  if (!s.ready)
    return (
      <main className="grid min-h-dvh place-items-center">
        <div className="animate-pulse">
          <Logo size={90} />
        </div>
      </main>
    );

  if (!s.onboarded && !s.profile) return <Onboarding onDone={s.setOnboarded} />;

  if (!s.profile || editingProfile)
    return (
      <ProfileSetup
        initial={s.profile}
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
        onProfile={() => setEditingProfile(true)}
      />

      <Sheet open={sheet.kind === "form"} onClose={close} title={editing ? "Edit collab" : "New brand collab"}>
        {sheet.kind === "form" && (
          <CollabForm
            collab={editing}
            onSave={async (input, id) => {
              const saved = await s.saveCollab(input, id);
              setSheet({ kind: "detail", id: saved.id });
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
            onSent={(id) => void s.markEmailed(id)}
          />
        )}
      </Sheet>
    </>
  );
}
