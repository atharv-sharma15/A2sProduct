"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LightWave, Logo } from "./ui";

/**
 * The public home page for visitors who aren't logged in (web only; the Android app keeps its intro).
 * Black, thin type, a violet light wave, and small scroll animations. Phone-width, like the rest of the app.
 */

const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy";
const TERMS_URL = process.env.NEXT_PUBLIC_TERMS_URL || "/terms";
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

// ---- scroll reveal: elements with data-reveal fade in when they enter the screen ----

function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!els?.length) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [root]);
}

function Reveal({
  children,
  from = "up",
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  from?: "up" | "right";
  delay?: number;
  className?: string;
}) {
  return (
    <div data-reveal={from} style={{ "--d": `${delay}ms` } as React.CSSProperties} className={className}>
      {children}
    </div>
  );
}

function Arrow() {
  return (
    <svg className="lp-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---- content ----

const FEATURES = [
  { title: "Track every deal", text: "Brand, contact, amount and due date in one place." },
  { title: "Due-date alerts", text: "A notification the morning a payment is due." },
  { title: "AI email agent", text: "A polite reminder written for you in seconds." },
  { title: "One-tap send", text: "From your own Gmail, your mail app or WhatsApp." },
  { title: "Pause when they reply", text: "Brand answered? Stop reminders for that deal." },
  { title: "Private by design", text: "Only you see your deals. Gmail is send-only." },
];

const STEPS = [
  { n: "01", title: "Add the deal", text: "Save the brand, the amount and when they promised to pay. Takes ten seconds." },
  { n: "02", title: "Get reminded", text: "On the due date, A2S notifies you. No more digging through chats and notes." },
  { n: "03", title: "Send the follow-up", text: "The agent drafts a friendly or firm email. Check it, tap send, get paid." },
];

const MARQUEE = ["YouTube", "Instagram", "Facebook", "Payment reminders", "₹ tracked", "AI drafts", "WhatsApp", "Gmail"];

export default function Landing({ onStart }: { onStart: () => void }) {
  const root = useRef<HTMLElement>(null);
  useReveal(root);

  // The top bar gets a blurred background once the page scrolls, so text never runs under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const headline = ["Get", "paid", "on", "time."];

  return (
    <main ref={root} className="lp relative mx-auto min-h-dvh w-full max-w-md overflow-x-clip bg-black text-white">
      {/* nav */}
      <header className={`fixed inset-x-0 top-0 z-40 mx-auto max-w-md transition-colors duration-300 ${scrolled ? "border-b border-white/10 bg-black/70 backdrop-blur-xl" : "border-b border-transparent"}`}>
        <div className="flex items-center justify-between px-5 py-4">
          <a href="#top" className="flex items-center gap-2">
            <Logo size={30} />
            <span className="text-lg font-light tracking-wide">A2S</span>
          </a>
          <button
            onClick={onStart}
            className="lp-pill flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5z" />
            </svg>
            Log in
          </button>
        </div>
      </header>

      {/* hero */}
      <section id="top" className="relative isolate flex min-h-dvh flex-col justify-center overflow-hidden px-5 pb-16 pt-28">
        <LightWave top="14%" />
        <div className="relative w-full">
          <p className="lp-word mb-6 text-xs font-semibold uppercase tracking-[0.3em] text-white/50" style={{ "--d": "0ms" } as React.CSSProperties}>
            For creators with brand deals
          </p>
          <h1 className="text-[64px] font-extralight leading-[0.95] tracking-tight">
            {headline.map((w, i) => (
              <span key={w} className="lp-word inline-block pr-[0.25em]" style={{ "--d": `${120 + i * 110}ms` } as React.CSSProperties}>
                {w}
                {i === 1 && <br />}
              </span>
            ))}
          </h1>
          <p className="lp-word mt-8 max-w-md text-lg font-light text-white/70" style={{ "--d": "620ms" } as React.CSSProperties}>
            Track your collabs. When a payment is late, an AI agent writes the reminder and you send it in one tap.
          </p>
          <div className="lp-word mt-10 flex flex-wrap gap-3" style={{ "--d": "760ms" } as React.CSSProperties}>
            <button onClick={onStart} className="lp-cta flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-bold uppercase tracking-wider text-black">
              Get started <Arrow />
            </button>
            <a href="#how" className="rounded-full border border-white/25 px-6 py-3.5 text-sm font-bold uppercase tracking-wider text-white/85 transition hover:border-white/60">
              How it works
            </a>
          </div>
        </div>
        <div aria-hidden className="lp-scroll absolute bottom-6 left-1/2 h-10 w-6 -translate-x-1/2 rounded-full border border-white/25">
          <span className="absolute left-1/2 top-2 h-2 w-0.5 -translate-x-1/2 rounded-full bg-white/70" />
        </div>
      </section>

      {/* marquee */}
      <div className="border-y border-white/10 py-5">
        <div className="overflow-hidden">
          <div className="animate-marquee flex w-max gap-10 whitespace-nowrap text-sm font-light uppercase tracking-[0.25em] text-white/45">
            {[...MARQUEE, ...MARQUEE].map((m, i) => (
              <span key={i} className="flex items-center gap-10">
                {m} <span className="text-[#8f6bff]">✦</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* about + product preview */}
      <section className="grid gap-10 px-5 py-24">
        <Reveal>
          <h2 className="text-4xl font-extralight leading-tight tracking-tight">
            Built for creators,
            <br />
            not accountants
          </h2>
          <p className="mt-6 max-w-md font-light leading-relaxed text-white/65">
            Brands pay late, and chasing money feels awkward. A2S keeps every deal in one list, tells you the moment a
            payment is due, and writes the follow-up for you, so you stay polite, professional and paid.
          </p>
        </Reveal>
        <Reveal delay={150}>
          <div className="lp-card relative overflow-hidden rounded-3xl p-6">
            <div className="lp-card-glow absolute -right-20 -top-20 h-64 w-64 rounded-full" />
            <div className="lp-notif relative rounded-2xl border border-white/10 bg-black/60 p-4 backdrop-blur">
              <p className="text-xs text-white/50">A2S · now</p>
              <p className="mt-1 font-semibold">Nike payment is due today</p>
              <p className="text-sm text-white/60">₹25,000 · tap to send a reminder</p>
            </div>
            <div className="relative mt-4 rounded-2xl border border-white/10 bg-black/60 p-4 backdrop-blur">
              <p className="text-xs uppercase tracking-widest text-[#a08bff]">✨ Draft</p>
              <p className="mt-2 text-sm leading-relaxed text-white/80">
                Hi Rahul, hope you&apos;re well! A quick note that the ₹25,000 for our Reel was due today. Could you share
                when it will be processed?
                <span className="caret text-[#a08bff]">|</span>
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* features: a staircase of cards */}
      <section id="features" className="px-5 pb-24">
        <Reveal>
          <h2 className="text-4xl font-extralight tracking-tight">What it does</h2>
          <p className="mt-4 max-w-sm font-light text-white/60">Six small things that add up to getting paid without the stress.</p>
        </Reveal>
        <div className="mt-10 flex flex-col gap-4">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} from="right" delay={i * 70} className="lp-step">
              <div
                className={`overflow-hidden rounded-2xl ${i % 2 === 0 ? "lp-violet" : "bg-[#262629]"}`}
                style={{ marginLeft: `${[14, 14, 14, 9, 4, 0][i]}%` }}
              >
                <p className="bg-black/25 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-white/60">
                  Feature {i + 1}
                </p>
                <div className="px-5 py-5">
                  <p className="text-2xl font-light uppercase tracking-wider">{f.title}</p>
                  <p className="mt-1 text-sm text-white/65">{f.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* how it works: cards that stack as you scroll */}
      <section id="how" className="px-5 pb-24">
        <Reveal>
          <h2 className="mb-10 text-4xl font-extralight tracking-tight">How it works</h2>
        </Reveal>
        {STEPS.map((s, i) => (
          <div key={s.n} className="sticky pb-6" style={{ top: `${96 + i * 22}px` }}>
            <div className="lp-stack rounded-3xl border border-white/10 bg-[#141416] p-7 shadow-[0_-20px_60px_rgba(0,0,0,0.6)]">
              <p className="text-7xl font-extralight text-white/90">{s.n}</p>
              <p className="mt-10 text-sm font-bold uppercase tracking-[0.2em]">{s.title}</p>
              <p className="mt-3 max-w-md font-light leading-relaxed text-white/60">{s.text}</p>
              <span className="mt-6 inline-block h-1.5 w-12 rounded-full bg-[#5b3cff]" />
            </div>
          </div>
        ))}
      </section>

      {/* final call to action */}
      <section className="relative overflow-hidden border-t border-white/10 px-5 py-28 text-center">
        <div aria-hidden className="lp-glow absolute left-1/2 top-full h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full" />
        <Reveal className="relative">
          <h2 className="text-5xl font-extralight tracking-tight">Stop chasing. Start getting paid.</h2>
          <p className="mx-auto mt-5 max-w-sm font-light text-white/60">Free to start. Sign in and add your first deal in under a minute.</p>
          <button onClick={onStart} className="lp-cta mx-auto mt-10 flex items-center gap-2 rounded-full bg-white px-7 py-4 text-sm font-bold uppercase tracking-wider text-black">
            Get started <Arrow />
          </button>
        </Reveal>
      </section>

      {/* footer */}
      <footer className="border-t border-white/10">
        <div className="grid gap-10 px-5 py-14">
          <div className="flex items-center gap-2">
            <Logo size={30} />
            <span className="text-xl font-light">A2S</span>
          </div>
          <div className="grid grid-cols-2 gap-8">
            <div className="flex flex-col gap-3 text-white/60">
              <p className="text-white">Product</p>
              <a href="#features" className="hover:text-white">Features</a>
              <a href="#how" className="hover:text-white">How it works</a>
            </div>
            <div className="flex flex-col gap-3 text-white/60">
              <p className="text-white">Company</p>
              <a href={TERMS_URL} className="hover:text-white">Terms &amp; Conditions</a>
              <a href={PRIVACY_URL} className="hover:text-white">Privacy Policy</a>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-6 text-xs font-semibold uppercase tracking-widest text-white/45">
          {CONTACT_EMAIL ? (
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white">{CONTACT_EMAIL}</a>
          ) : (
            <span>Made for creators in India</span>
          )}
          <span>© {new Date().getFullYear()} A2S</span>
        </div>
      </footer>
    </main>
  );
}
