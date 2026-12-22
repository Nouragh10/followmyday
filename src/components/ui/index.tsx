"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Globe, Loader2, Lock, UserCheck, Users, X } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { VISIBILITY_OPTIONS } from "@/lib/constants";
import type { Visibility } from "@/lib/types";

/* ----------------------------------------------------------------- Button */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
export function Button({
  variant = "primary", size = "md", loading, className, children, disabled, ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all select-none",
        "disabled:cursor-not-allowed disabled:opacity-50 active:scale-[.98]",
        size === "sm" && "h-8 px-3 text-sm",
        size === "md" && "h-10 px-4 text-[15px]",
        size === "lg" && "h-12 px-6 text-base",
        variant === "primary" && "bg-terracotta text-white shadow-[0_1px_0_rgb(0_0_0/0.05)] hover:bg-terracotta-dark",
        variant === "secondary" && "border border-terracotta/60 bg-white/60 text-terracotta hover:bg-peach-soft",
        variant === "soft" && "bg-peach text-terracotta-dark hover:bg-[#F0D2C0]",
        variant === "ghost" && "text-ink-soft hover:bg-cream-2 hover:text-ink",
        variant === "danger" && "bg-danger text-white hover:bg-[#9B3B31]",
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cn("inline-grid size-9 place-items-center rounded-full text-ink-soft transition hover:bg-cream-2 hover:text-ink disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- Card */
export function Card({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cn("rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)]", className)} />;
}

export function CardHeader({ title, action, icon }: { title: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
      <h2 className="flex items-center gap-2 font-sans text-[15px] font-semibold text-ink">{icon}{title}</h2>
      {action}
    </div>
  );
}

/* ----------------------------------------------------------------- Avatar */
export function Avatar({ src, name, size = 36, className }: { src?: string | null; name?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={cn("inline-grid shrink-0 place-items-center rounded-full bg-peach font-semibold text-terracotta-dark ring-2 ring-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  );
}

/* ------------------------------------------------------------------- Chip */
export function Chip({ active, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button type="button" aria-pressed={active} {...rest}
      className={cn("rounded-full border px-3.5 py-1.5 text-sm transition",
        active ? "border-terracotta/40 bg-peach text-terracotta-dark" : "border-line bg-white/60 text-ink-soft hover:border-line-strong hover:text-ink",
        className)} />
  );
}

export function Pill({ className, ...rest }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span {...rest} className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", className)} />;
}

/* ------------------------------------------------------------------- Tabs */
export function Tabs<T extends string>({ tabs, value, onChange, className, size = "md" }: {
  tabs: { id: T; label: React.ReactNode }[]; value: T; onChange: (v: T) => void; className?: string; size?: "sm" | "md";
}) {
  return (
    <div role="tablist" className={cn("scrollbar-none inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-cream-2/80 p-1", className)}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn("shrink-0 rounded-xl font-medium whitespace-nowrap transition", size === "sm" ? "px-3 py-1 text-sm" : "px-4 py-1.5 text-[15px]",
            value === t.id ? "bg-peach text-terracotta-dark shadow-sm" : "text-ink-soft hover:text-ink")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ Form fields */
export function Field({ label, error, hint, children, className, htmlFor }: {
  label?: React.ReactNode; error?: string | null; hint?: React.ReactNode; children: React.ReactNode; className?: string; htmlFor?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">{label}</label>}
      {children}
      {error ? <p role="alert" className="flex items-center gap-1 text-xs text-danger"><AlertCircle className="size-3.5" />{error}</p>
        : hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}

const inputBase = "w-full rounded-xl border border-line bg-white/80 px-3.5 text-[15px] text-ink placeholder:text-ink-muted/70 transition focus:border-terracotta/60 focus:bg-white focus:outline-none focus:ring-4 focus:ring-peach/70 disabled:opacity-60 aria-[invalid=true]:border-danger/60";
export function Input({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(inputBase, "h-11", className)} />;
}
export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(inputBase, "min-h-24 py-2.5", className)} />;
}
export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={cn(inputBase, "h-11 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235C4D44%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_12px_center] bg-no-repeat pr-9", className)}>{children}</select>;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", checked ? "bg-terracotta" : "bg-line-strong")}>
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/* ------------------------------------------------------- VisibilityPicker */
const visIcon: Record<Visibility, React.ElementType> = { only_me: Lock, selected_friends: UserCheck, all_friends: Users, public: Globe };
export function VisibilityPicker({ value, onChange, compact }: { value: Visibility; onChange: (v: Visibility) => void; compact?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Visibility" className={cn("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4")}>
      {VISIBILITY_OPTIONS.map((o) => {
        const Icon = visIcon[o.id];
        const active = value === o.id;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.id)}
            className={cn("flex items-start gap-2 rounded-xl border p-2.5 text-left transition",
              active ? "border-terracotta/40 bg-peach" : "border-line bg-white/60 hover:border-line-strong")}>
            <Icon className={cn("mt-0.5 size-4 shrink-0", active ? "text-terracotta-dark" : "text-ink-soft")} />
            <span>
              <span className="block text-sm font-medium text-ink">{o.label}</span>
              {!compact && <span className="block text-xs text-ink-muted">{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
export function VisibilityBadge({ value }: { value: Visibility }) {
  const Icon = visIcon[value];
  const o = VISIBILITY_OPTIONS.find((x) => x.id === value)!;
  return <span className="inline-flex items-center gap-1 text-xs text-ink-muted" title={o.hint}><Icon className="size-3" />{o.label}</span>;
}

/* ------------------------------------------------------------------ Modal */
export function Modal({ open, onClose, title, children, footer, size = "md", description }: {
  open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode;
  size?: "sm" | "md" | "lg"; description?: React.ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.querySelector<HTMLElement>("input,textarea,select,button[data-autofocus]")?.focus(), 30);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2B211C]/30 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
        className={cn("animate-pop flex max-h-[92vh] w-full flex-col rounded-t-3xl border border-line bg-cream shadow-[var(--shadow-lift)] sm:rounded-3xl",
          size === "sm" && "sm:max-w-md", size === "md" && "sm:max-w-xl", size === "lg" && "sm:max-w-3xl")}>
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-3">
          <div>
            <h2 id={id} className="text-2xl font-semibold">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}><X className="size-5" /></IconButton>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-6 pb-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------- ConfirmDialog */
export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = "Confirm", danger, loading }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body?: React.ReactNode;
  confirmLabel?: string; danger?: boolean; loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={loading}>Cancel</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading} data-autofocus>{confirmLabel}</Button>
      </>}>
      {body && <div className="text-[15px] text-ink-soft">{body}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------- Menu */
export function Menu({ trigger, items, align = "right", side = "bottom" }: {
  trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "menu" }) => React.ReactNode;
  items: ({ label: string; icon?: React.ElementType; onSelect: () => void; danger?: boolean; disabled?: boolean } | "divider")[];
  align?: "left" | "right" | "center"; side?: "bottom" | "top";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "menu" })}
      {open && (
        <div role="menu" className={cn("animate-pop absolute z-40 min-w-48 rounded-2xl border border-line bg-white p-1.5 shadow-[var(--shadow-lift)]",
          side === "top" ? "bottom-full mb-3" : "mt-1", align === "right" ? "right-0" : align === "center" ? "left-1/2 -translate-x-1/2" : "left-0")}>
          {items.map((it, i) => it === "divider" ? <div key={i} className="my-1 h-px bg-line" /> : (
            <button key={it.label} role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onSelect(); }}
              className={cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition disabled:opacity-40",
                it.danger ? "text-danger hover:bg-[#FBEAE7]" : "text-ink hover:bg-cream-2")}>
              {it.icon && <it.icon className="size-4" />}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Toast */
type Toast = { id: number; kind: "success" | "error" | "info"; message: string; action?: { label: string; onClick: () => void } };
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});
export const useToast = () => {
  const push = useContext(ToastCtx);
  return useMemo(() => ({
    success: (message: string, action?: Toast["action"]) => push({ kind: "success", message, action }),
    error: (message: string) => push({ kind: "error", message }),
    info: (message: string) => push({ kind: "info", message }),
  }), [push]);
};
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.kind === "error" ? 6000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} role={t.kind === "error" ? "alert" : "status"}
            className="animate-fade-up pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-ink px-4 py-3 text-sm text-cream shadow-[var(--shadow-lift)]">
            {t.kind === "error" ? <AlertCircle className="size-4 shrink-0 text-[#F3A99E]" /> : <CheckCircle2 className="size-4 shrink-0 text-[#B9D5AE]" />}
            <span>{t.message}</span>
            {t.action && <button className="ml-1 font-semibold text-peach underline-offset-2 hover:underline" onClick={() => { t.action!.onClick(); setToasts((ts) => ts.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* --------------------------------------------------- Empty / error states */
export function EmptyState({ icon: Icon, title, body, action, className }: {
  icon: React.ElementType; title: string; body?: React.ReactNode; action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-peach-soft text-terracotta"><Icon className="size-6" /></span>
      <p className="font-serif text-lg text-ink">{title}</p>
      {body && <p className="max-w-sm text-sm text-ink-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 rounded-2xl border border-[#F0CFC9] bg-[#FDF2F0] px-6 py-8 text-center">
      <AlertCircle className="size-6 text-danger" />
      <p className="text-sm text-ink">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

/* --------------------------------------------------------------- Progress */
export function ProgressRing({ value, size = 72, stroke = 7, label }: { value: number; size?: number; stroke?: number; label?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(v * 100)}% complete`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-peach)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-terracotta)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset .5s ease" }} />
      </svg>
      <span className="absolute text-center">{label ?? <span className="font-serif text-lg">{Math.round(v * 100)}%</span>}</span>
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-peach/70", className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-terracotta-light transition-all" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}
