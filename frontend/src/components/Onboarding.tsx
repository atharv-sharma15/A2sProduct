"use client";

import { useEffect, useState } from "react";
import { LightWave, Logo, PrimaryButton } from "./ui";

const TYPED = "Hi Riya, a quick reminder about the payment for our Reel…";

function TypingPill() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= TYPED.length + 20 ? 0 : x + 1)), 55);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex w-full items-center gap-3 rounded-full border border-[#8f6bff]/30 bg-[#111113] py-3 pl-5 pr-3 shadow-[0_0_60px_rgba(124,76,255,0.3)]">
      <span className="flex-1 truncate text-[15px] text-white/70">
        {TYPED.slice(0, Math.min(n, TYPED.length))}
        <span className="caret">|</span>
      </span>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-black">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M3 11.5 20 4l-7.5 17-2.2-7.3L3 11.5z" />
        </svg>
      </span>
    </div>
  );
}

function DealStack() {
  const cards = [
    { brand: "Nike", amt: "₹25,000", tag: "Overdue 4d", bg: "#e23744", r: "-6deg" },
    { brand: "boAt", amt: "₹18,000", tag: "Due in 2 days", bg: "#7b2ff7", r: "4deg" },
    { brand: "Mamaearth", amt: "₹40,000", tag: "Paid ✓", bg: "#00704a", r: "-3deg" },
  ];
  return (
    <div className="relative flex flex-col items-center gap-[-20px]">
      {cards.map((c, i) => (
        <div
          key={c.brand}
          className="animate-float -mt-6 w-64 rounded-3xl p-5 shadow-2xl first:mt-0"
          style={{ background: c.bg, ["--r" as string]: c.r, animationDelay: `${i * 0.6}s`, zIndex: i }}
        >
          <div className="inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-black">{c.brand}</div>
          <div className="mt-2 text-4xl font-extrabold tracking-tight">{c.amt}</div>
          <div className="mt-2 inline-block rounded-full bg-black/25 px-3 py-1 text-xs font-semibold">{c.tag}</div>
        </div>
      ))}
    </div>
  );
}

const SLIDES = [
  {
    art: <Logo size={190} />,
    title: (
      <>
        Meet your personal
        <br />
        <em>brand deal</em>
        <br />
        <em>assistant.</em>
      </>
    ),
    sub: "",
    cta: "Get Started",
  },
  {
    art: <DealStack />,
    title: (
      <>
        Every brand collab,
        <br />
        in <em>one place.</em>
      </>
    ),
    sub: "Brand, contact, amount, due date. Never lose track of a payment again.",
    cta: "Next",
  },
  {
    art: <TypingPill />,
    title: (
      <>
        Chase payments
        <br />
        in <em>one tap.</em>
      </>
    ),
    sub: "Your AI agent drafts the email. You send it from your own Gmail.",
    cta: "Continue",
  },
];

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  return (
    <main className="glow-bottom relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden px-6 pb-8">
      <LightWave top="4%" dim />
      <div className="relative flex justify-center gap-1.5 pt-6">
        {SLIDES.map((_, k) => (
          <span key={k} className={`h-1 rounded-full transition-all duration-500 ${k === i ? "w-8 bg-[#8f6bff]" : "w-3 bg-white/25"}`} />
        ))}
      </div>
      <div key={i} className="animate-rise relative flex flex-1 flex-col">
        <div className="flex flex-1 items-center justify-center px-2">{s.art}</div>
        <h1 className="display text-center text-[50px]">{s.title}</h1>
        {s.sub && <p className="mx-auto mt-4 max-w-xs text-center text-[15px] text-white/85">{s.sub}</p>}
      </div>
      <PrimaryButton className="relative mt-8" onClick={() => (i < SLIDES.length - 1 ? setI(i + 1) : onDone())}>
        {s.cta}
      </PrimaryButton>
    </main>
  );
}
