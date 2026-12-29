"use client";

import { useEffect, useRef, useState } from "react";
import { authAvailable, prepareOtp, releaseOtp, sendOtp, signInWithGoogle, verifyOtp, type AuthUser } from "@/lib/auth";
import { devAuth } from "@/lib/firebase";
import { LightWave, PrimaryButton, Sheet } from "./ui";

const TERMS_URL = process.env.NEXT_PUBLIC_TERMS_URL || "/terms";
const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy";
const RESEND_SECONDS = 30;
// Phone OTP needs Firebase's paid (Blaze) plan for real SMS. Off until NEXT_PUBLIC_PHONE_LOGIN=true;
// dev mode always shows it (no SMS is sent there).
const PHONE_LOGIN = process.env.NEXT_PUBLIC_PHONE_LOGIN === "true" || devAuth;

export default function Login({ onSignedIn, onBack }: { onSignedIn: (u: AuthUser) => void; onBack?: () => void }) {
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [codeErr, setCodeErr] = useState("");
  const [left, setLeft] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);

  const digits = phone.replace(/\D/g, "");
  const validPhone = /^[6-9]\d{9}$/.test(digits);

  // Load reCAPTCHA while the user is still typing their number, so "Send OTP" doesn't wait for it
  useEffect(() => {
    if (!PHONE_LOGIN) return;
    prepareOtp("recaptcha");
    return releaseOtp;
  }, []);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  async function send(resend = false) {
    setSending(true);
    setErr("");
    setCodeErr("");
    try {
      const r = await sendOtp("+91" + digits, "recaptcha", resend);
      if (r.user) return onSignedIn(r.user); // Android read the SMS by itself
      setVerificationId(r.verificationId ?? null);
      setCode("");
      setLeft(RESEND_SECONDS);
      setTimeout(() => codeInput.current?.focus(), 350);
    } catch (e) {
      (verificationId ? setCodeErr : setErr)(e instanceof Error ? e.message : "Couldn't send the OTP");
    } finally {
      setSending(false);
    }
  }

  async function verify(value = code) {
    if (!verificationId || value.length !== 6 || verifying) return;
    setVerifying(true);
    setCodeErr("");
    try {
      const u = await verifyOtp(verificationId, value);
      if (u) onSignedIn(u);
    } catch (e) {
      setCodeErr(e instanceof Error ? e.message : "Couldn't verify");
      setVerifying(false);
    }
  }

  async function google() {
    setErr("");
    try {
      const u = await signInWithGoogle();
      if (u) onSignedIn(u);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (!/cancel|closed|popup-closed/i.test(msg)) setErr("Google sign-in didn't work. Please try again.");
    }
  }

  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-black px-6 pb-8">
      <LightWave top="-6%" dim />
      <div className="relative flex items-center gap-3 pt-6">
        {onBack && (
          <button onClick={onBack} className="glass grid h-11 w-11 place-items-center rounded-full text-xl transition hover:bg-white/15" aria-label="Back">
            ←
          </button>
        )}
        <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/60">Login / Sign up</span>
      </div>

      {PHONE_LOGIN ? (
        <h1 className="animate-rise relative mt-auto pt-24 display text-[48px]">
          First, let&apos;s verify your
          <br />
          <em>phone number.</em>
        </h1>
      ) : (
        <h1 className="animate-rise relative mt-auto pt-24 display text-[52px]">
          Track every deal.
          <br />
          <em>Get paid on time.</em>
        </h1>
      )}

      {!authAvailable() && (
        <p className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Login isn&apos;t configured. Add the Firebase settings to frontend/.env.local (see README).
        </p>
      )}
      {devAuth && (
        <p className="mt-4 rounded-xl bg-[#5b3cff]/10 px-3 py-2 text-xs text-[#cfc2ff]">
          Dev mode: no SMS is sent. Use any number and the code 123456.
        </p>
      )}

      {PHONE_LOGIN && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (validPhone && !sending) send();
          }}
          className="animate-rise relative mt-6"
        >
          <div className="flex items-center gap-3 rounded-full border border-[#2a2a30] bg-[#111113]/90 px-5 backdrop-blur transition focus-within:border-[#8f6bff] focus-within:shadow-[0_0_0_4px_rgba(124,76,255,0.15)]">
            <span className="font-bold">+91</span>
            <span className="h-6 w-px bg-white/15" />
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={11}
              placeholder="Enter Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, ""))}
              className="min-w-0 flex-1 bg-transparent py-4 text-white outline-none placeholder:text-[#5c5c66]"
            />
          </div>
          {err && <p className="mt-3 text-sm text-red-400">{err}</p>}

          <p className="mt-10 text-[15px] leading-relaxed text-white/90">
            By continuing, you agree to our{" "}
            <a href={TERMS_URL} target="_blank" rel="noreferrer" className="font-bold underline">
              Terms of Service
            </a>{" "}
            and{" "}
            <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="font-bold underline">
              Privacy Policy
            </a>
            .
          </p>
          <PrimaryButton type="submit" disabled={!validPhone || sending} className="mt-4">
            {sending ? "Sending…" : "Send OTP 💬"}
          </PrimaryButton>
        </form>
      )}

      {PHONE_LOGIN ? (
        <div className="my-6 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
        </div>
      ) : (
        <>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">
            Sign in with the Google account you use for brand deals. You can send reminders from its Gmail later.
          </p>
          {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
          <div className="flex-1" />
        </>
      )}
      <button
        onClick={google}
        className="flex w-full items-center justify-center gap-3 rounded-2xl border border-line bg-panel py-4 font-semibold transition active:scale-[0.98]"
      >
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continue with Google
      </button>
      {!PHONE_LOGIN && (
        <p className="mt-5 text-center text-sm leading-relaxed text-white/70">
          By continuing, you agree to our{" "}
          <a href={TERMS_URL} target="_blank" rel="noreferrer" className="font-bold underline">
            Terms of Service
          </a>{" "}
          and{" "}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="font-bold underline">
            Privacy Policy
          </a>
          .
        </p>
      )}

      <div id="recaptcha" />

      <Sheet open={verificationId !== null} onClose={() => setVerificationId(null)} title="">
        <div className="text-center">
          <h2 className="text-2xl font-bold leading-tight">
            We&apos;ve sent an OTP to
            <br />
            verify your phone.
          </h2>
          <p className="mt-3 text-sm text-muted">
            We&apos;ve sent a 6-digit code to +91 {digits}.
            <br />
            It&apos;ll auto verify once entered
          </p>
        </div>
        <input
          ref={codeInput}
          className="field mt-6 text-center text-lg tracking-[0.4em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="Enter your 6 Digit OTP"
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6) verify(v);
          }}
        />
        {codeErr && <p className="mt-3 text-center text-sm text-red-400">{codeErr}</p>}
        <p className="mt-4 text-center text-sm">
          Didn&apos;t get it?{" "}
          {left > 0 ? (
            <>Resend in {left}s</>
          ) : (
            <button onClick={() => send(true)} disabled={sending} className="font-bold text-[#b9a6ff]">
              Resend OTP
            </button>
          )}
        </p>
        <PrimaryButton className="mt-5" disabled={code.length !== 6 || verifying} onClick={() => verify()}>
          {verifying ? "Verifying…" : "Verify"}
        </PrimaryButton>
      </Sheet>
    </main>
  );
}
