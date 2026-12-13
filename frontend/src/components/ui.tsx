"use client";

import { useEffect, type ReactNode } from "react";
import type { DisplayStatus } from "@/lib/format";

export function Logo({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" aria-label="A2S logo">
      <defs>
        <linearGradient id="lg-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4d8bff" />
          <stop offset="0.55" stopColor="#1f5cff" />
          <stop offset="1" stopColor="#0a2fb0" />
        </linearGradient>
        <linearGradient id="lg-edge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bcd3ff" />
          <stop offset="1" stopColor="#2a62ff" />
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
        <path d="M98 18v26a12 12 0 0 0 12 12h26" fill="#9fbfff" opacity="0.55" />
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
      className={`w-full rounded-2xl bg-white py-4 text-[17px] font-bold text-black transition active:scale-[0.98] disabled:bg-[#2b2d33] disabled:text-[#7a7f8c] ${className}`}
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
  const cls = `flex items-center justify-center gap-2 rounded-2xl border border-line bg-panel px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98] ${className}`;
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
      <div className="animate-fade-in absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="animate-slide-up relative flex max-h-[92vh] w-full max-w-md flex-col rounded-t-[28px] border-t border-line bg-[#111318]">
        <div className="flex items-center justify-between px-5 pt-3">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-[#3a3f4b]" />
        </div>
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full bg-[#1d2028] text-lg"
          >
            ×
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-8 pt-2">{children}</div>
      </div>
    </div>
  );
}

const STATUS_STYLE: Record<DisplayStatus, string> = {
  paid: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  overdue: "bg-red-500/15 text-red-400 border-red-500/30",
  due_soon: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  pending: "bg-blue-500/15 text-blue-300 border-blue-500/30",
};

export function StatusPill({ status, label }: { status: DisplayStatus; label: string }) {
  return (
    <span className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>
      {label}
    </span>
  );
}

const AVATAR_COLORS = ["#e23744", "#7b2ff7", "#ff6a00", "#00704a", "#1f5cff", "#d4145a", "#0f9d58", "#f5a623"];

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
        active ? "border-white bg-white text-black" : "border-line bg-panel text-white/80"
      }`}
    >
      {children}
    </button>
  );
}
