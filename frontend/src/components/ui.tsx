"use client";

import { useEffect, type ReactNode } from "react";
import type { DisplayStatus } from "@/lib/format";

export function Logo({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" aria-label="A2S logo">
      <defs>
        <linearGradient id="lg-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9d80ff" />
          <stop offset="0.55" stopColor="#5b3cff" />
          <stop offset="1" stopColor="#3418c4" />
        </linearGradient>
        <linearGradient id="lg-edge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ddd2ff" />
          <stop offset="1" stopColor="#6a4bff" />
        </linearGradient>
        <filter id="lg-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* rounded card with a folded corner: a "deal sheet" */}
      <g filter="url(#lg-glow)">
        <path
          d="M40 18h58l38 38v66a20 20 0 0 1-20 20H40a20 20 0 0 1-20-20V38a20 20 0 0 1 20-20z"
          fill="url(#lg-body)"
          stroke="url(#lg-edge)"
          strokeWidth="2.5"
        />
        <path d="M98 18v26a12 12 0 0 0 12 12h26" fill="#c8b8ff" opacity="0.55" />
      </g>
      {/* rupee-ish check mark: paid */}
      <path
        d="M50 88l18 18 40-42"
        fill="none"
        stroke="#fff"
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  type = "button",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-full bg-white py-4 text-sm font-bold uppercase tracking-wider text-black transition hover:-translate-y-0.5 hover:shadow-[0_10px_40px_rgba(143,107,255,0.45)] active:scale-[0.98] disabled:translate-y-0 disabled:bg-[#232326] disabled:text-[#6e6e78] disabled:shadow-none ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  className = "",
  href,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  href?: string;
}) {
  const cls = `flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-4 py-3 text-sm font-semibold text-white transition hover:border-white/40 active:scale-[0.98] ${className}`;
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" onClick={onClick} className={cls}>
        {children}
      </a>
    );
  return (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="animate-fade-in absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-slide-up relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-[#8f6bff]/30 bg-[#0c0c0e]">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full bg-[#5b3cff]/25 blur-3xl" />
        <div className="flex items-center justify-between px-5 pt-3">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" />
        </div>
        <div className="relative flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-xl font-light tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/5 text-lg transition hover:bg-white/10"
          >
            ×
          </button>
        </div>
        <div className="relative overflow-y-auto px-5 pb-8 pt-2">{children}</div>
      </div>
    </div>
  );
}

const STATUS_STYLE: Record<DisplayStatus, string> = {
  paid: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  overdue: "bg-red-500/15 text-red-400 border-red-500/30",
  due_soon: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  pending: "bg-[#5b3cff]/15 text-[#b9a6ff] border-[#5b3cff]/40",
};

export function StatusPill({ status, label }: { status: DisplayStatus; label: string }) {
  return (
    <span className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>
      {label}
    </span>
  );
}

const AVATAR_COLORS = ["#e23744", "#7b2ff7", "#ff6a00", "#00704a", "#5b3cff", "#d4145a", "#0f9d58", "#f5a623"];

export function BrandAvatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const color = AVATAR_COLORS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <div
      className="grid shrink-0 place-items-center rounded-2xl font-bold text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.36 }}
    >
      {initials || "?"}
    </div>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-muted">{children}</div>;
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold transition ${
        active ? "border-[#5b3cff] bg-[#5b3cff] text-white shadow-[0_6px_24px_rgba(91,60,255,0.45)]" : "border-white/10 bg-white/[0.03] text-white/70 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

// ---- the violet light wave (thin sine lines that fan out), used behind headers ----

function wavePath(i: number, total: number): string {
  const t = i / total;
  const amp = 40 + t * 110;
  const base = 330 - t * 120;
  const phase = t * 2.4;
  let d = "";
  for (let x = -100; x <= 1300; x += 25) {
    const y = base + amp * Math.sin(x / 210 + phase) + 30 * Math.sin(x / 90 + t * 5);
    d += `${x === -100 ? "M" : "L"}${x} ${y.toFixed(1)} `;
  }
  return d;
}

const WAVE_LINES = Array.from({ length: 34 }, (_, i) => wavePath(i, 34));

/** Decorative background: put it inside a `relative overflow-hidden` box. */
export function LightWave({ top = "18%", spark = true, dim = false }: { top?: string; spark?: boolean; dim?: boolean }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${dim ? "opacity-60" : ""}`}>
      <div className="lp-glow absolute left-1/2 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ top: `calc(${top} + 120px)` }} />
      <svg className="lp-wave absolute left-1/2 w-[1100px] max-w-none -translate-x-1/2" style={{ top }} viewBox="0 0 1200 600" fill="none">
        <defs>
          <linearGradient id="lp-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7c5cff" stopOpacity="0" />
            <stop offset="0.35" stopColor="#8f6bff" stopOpacity="0.9" />
            <stop offset="0.7" stopColor="#6a8bff" stopOpacity="0.8" />
            <stop offset="1" stopColor="#6a8bff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="lp-wave-a">
          {WAVE_LINES.map((d, i) => (
            <path key={i} d={d} stroke="url(#lp-line)" strokeWidth={0.8} opacity={0.25 + (i / WAVE_LINES.length) * 0.5} />
          ))}
        </g>
      </svg>
      {spark && <div className="lp-spark absolute left-[62%] h-2.5 w-2.5 rounded-full bg-white" style={{ top: `calc(${top} + 150px)` }} />}
    </div>
  );
}
