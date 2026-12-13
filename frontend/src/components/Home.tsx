"use client";

import { useMemo, useState } from "react";
import type { Collab, Profile } from "@/lib/types";
import { displayStatus, dueLabel, inr, todayISO, type DisplayStatus } from "@/lib/format";
import type { PushState } from "@/lib/push";
import { BrandAvatar, Chip, StatusPill } from "./ui";

type Filter = "all" | "pending" | "overdue" | "paid";

const SUGGESTIONS = [
  "💸 Remind every overdue brand politely",
  "🙏 Thank Nike for a smooth campaign",
  "🔁 Follow up on my pending invoice",
  "📅 Ask for a payment date this week",
  "🎬 Pitch a YouTube Shorts add-on",
];

export default function Home({
  profile,
  collabs,
  onAdd,
  onOpen,
  onAsk,
  onProfile,
  pushState,
  onEnablePush,
}: {
  profile: Profile;
  collabs: Collab[];
  onAdd: () => void;
  onOpen: (c: Collab) => void;
  onAsk: (instruction: string) => void;
  onProfile: () => void;
  pushState: PushState;
  onEnablePush: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [ask, setAsk] = useState("");
  const today = todayISO();

  const withStatus = useMemo(
    () => collabs.map((c) => ({ c, st: displayStatus(c, today) as DisplayStatus })),
    [collabs, today],
  );

  const stats = useMemo(() => {
    let pending = 0, overdue = 0, received = 0, pendingCount = 0, overdueCount = 0;
    for (const { c, st } of withStatus) {
      if (st === "paid") received += c.amount;
      else {
        pending += c.amount;
        pendingCount++;
        if (st === "overdue") {
          overdue += c.amount;
          overdueCount++;
        }
      }
    }
    return { pending, overdue, received, pendingCount, overdueCount };
  }, [withStatus]);

  const visible = withStatus
    .filter(({ st }) =>
      filter === "all" ? true : filter === "paid" ? st === "paid" : filter === "overdue" ? st === "overdue" : st !== "paid",
    )
    .sort((a, b) => {
      // unpaid first, then earliest due date
      if ((a.st === "paid") !== (b.st === "paid")) return a.st === "paid" ? 1 : -1;
      return (a.c.dueDate ?? "9999").localeCompare(b.c.dueDate ?? "9999");
    });

  const first = profile.name.split(" ")[0];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-black">
      {/* Top: blue gradient with summary cards */}
      <section className="glow-top px-5 pb-10 pt-5">
        <div className="flex items-center justify-between">
          <button
            onClick={onProfile}
            className="glass grid h-12 w-12 place-items-center rounded-full text-lg font-bold"
            aria-label="Profile"
          >
            {first[0]?.toUpperCase()}
          </button>
          <div className="text-center">
            <div className="text-xs text-white/70">Welcome back</div>
            <div className="font-bold">{first} 👋</div>
          </div>
          <button
            onClick={onAdd}
            className="glass grid h-12 w-12 place-items-center rounded-full text-2xl"
            aria-label="Add collab"
          >
            +
          </button>
        </div>

        {(pushState === "off" || pushState === "denied") && (
          <button
            onClick={onEnablePush}
            className="mx-auto mt-5 flex items-center gap-3 rounded-full border border-[#ff4d6d] bg-gradient-to-r from-[#5b1a8a] to-[#3a1670] py-2.5 pl-4 pr-3 text-left text-[13px] leading-tight"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#ff4d6d]" />
            <span>
              {pushState === "denied" ? (
                <>Notifications are blocked.<br />Allow them in browser settings</>
              ) : (
                <>Turn on reminders for<br />payment due dates</>
              )}
            </span>
            <span className="text-[#ff4d6d]">›</span>
          </button>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="glass row-span-2 flex flex-col rounded-3xl p-4">
            <div className="text-[15px] text-white/85">Payments pending</div>
            <div className="display mt-1 text-[44px] italic">{inr(stats.pending)}</div>
            <div className="text-xs text-white/70">
              from {stats.pendingCount} brand{stats.pendingCount === 1 ? "" : "s"}
            </div>
            <div className="flex-1" />
            <div className="mt-4 flex -space-x-2">
              {withStatus
                .filter(({ st }) => st !== "paid")
                .slice(0, 4)
                .map(({ c }) => (
                  <div key={c.id} className="rounded-2xl ring-2 ring-[#0d2a8a]">
                    <BrandAvatar name={c.brandName} size={36} />
                  </div>
                ))}
            </div>
          </div>
          <button onClick={() => setFilter("overdue")} className="glass rounded-3xl p-4 text-left">
            <div className="text-[13px] text-white/85">Overdue</div>
            <div className="display mt-1 text-3xl italic text-red-300">{inr(stats.overdue)}</div>
            <div className="mt-1 inline-block rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-200">
              {stats.overdueCount} to chase
            </div>
          </button>
          <button onClick={() => setFilter("paid")} className="glass rounded-3xl p-4 text-left">
            <div className="text-[13px] text-white/85">Received</div>
            <div className="display mt-1 text-3xl italic text-emerald-300">{inr(stats.received)}</div>
            <div className="mt-1 text-[11px] text-white/60">all time</div>
          </button>
        </div>
      </section>

      {/* Bottom panel */}
      <section className="relative -mt-6 flex flex-1 flex-col rounded-t-[32px] bg-black pb-36">
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-[#2a2d35]" />
        <div className="flex gap-2 overflow-x-auto px-5 pt-4">
          {(["all", "pending", "overdue", "paid"] as Filter[]).map((f) => (
            <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>
              {f[0].toUpperCase() + f.slice(1)}
            </Chip>
          ))}
        </div>

        {collabs.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center">
            <div className="text-lg text-white/90">Track your brand deals</div>
            <div className="display mt-1 text-4xl">
              <em>like a</em> pro
            </div>
            <p className="mt-3 text-sm text-muted">
              Add a brand you&apos;ve worked with: contact, amount and due date. We&apos;ll tell you who to chase.
            </p>
            <button onClick={onAdd} className="mt-6 rounded-2xl bg-white px-6 py-3 font-bold text-black">
              + Add your first collab
            </button>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col px-3">
            {visible.length === 0 && <li className="py-10 text-center text-sm text-muted">Nothing here.</li>}
            {visible.map(({ c, st }) => (
              <li key={c.id}>
                <button
                  onClick={() => onOpen(c)}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left transition active:bg-white/5"
                >
                  <BrandAvatar name={c.brandName} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{c.brandName}</div>
                    <div className="truncate text-xs text-muted">
                      {c.contactName || c.contactEmail || c.contactPhone} · {c.platform}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="font-bold">{inr(c.amount)}</div>
                    <StatusPill status={st} label={c.remindersPaused && st !== "paid" ? "Replied" : dueLabel(c, today)} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Suggestion marquee */}
        {collabs.length > 0 && (
          <div className="mt-6 overflow-hidden">
            <div className="animate-marquee flex w-max gap-2">
              {[...SUGGESTIONS, ...SUGGESTIONS].map((s, i) => (
                <button
                  key={i}
                  onClick={() => onAsk(s.replace(/^\S+\s/, ""))}
                  className="whitespace-nowrap rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-white/85"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Ask the email agent */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md">
        <div className="h-24 bg-gradient-to-t from-[#06123f] via-black/80 to-transparent" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAsk(ask.trim());
            setAsk("");
          }}
          className="pointer-events-auto -mt-14 bg-[#06123f] px-4 pb-6"
        >
          <div className="flex items-center gap-3 rounded-3xl border border-white/15 bg-[#0b0f1c]/90 py-2.5 pl-5 pr-2.5">
            <input
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              placeholder="Hi, I'm your email agent…"
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/50"
            />
            <button type="submit" aria-label="Ask agent" className="orb h-11 w-11 shrink-0 rounded-full" />
          </div>
        </form>
      </div>
    </main>
  );
}
