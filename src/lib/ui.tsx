import { createPortal } from "react-dom";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/utils/cn";

/* ------------------------------------------------------------------ Logo */

export function Logo({
  className,
  invert = false,
}: {
  className?: string;
  invert?: boolean;
}) {
  const ink = invert ? "#F2F9F5" : "currentColor";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 40 40" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="10"
          fill={invert ? "#F2F9F5" : "#04231A"}
        />
        {/* open book + rising tick: study → progress */}
        <path
          d="M11.5 13.2c3.1-1.5 6-1.5 8.5.4 2.5-1.9 5.4-1.9 8.5-.4v12.2c-3.1-1.4-6-1.4-8.5.5-2.5-1.9-5.4-1.9-8.5-.5V13.2Z"
          fill="none"
          stroke={invert ? "#04231A" : "#F2F9F5"}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path
          d="M20 13.6v12.3"
          stroke={invert ? "#04231A" : "#F2F9F5"}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M14.6 18.1c1.2-.35 2.3-.3 3.3.2M14.6 21.2c1.2-.35 2.3-.3 3.3.2"
          stroke="#34C98A"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M25.4 18.1c-1.2-.35-2.3-.3-3.3.2M25.4 21.2c-1.2-.35-2.3-.3-3.3.2"
          stroke="#34C98A"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      <span
        className="text-[15px] font-semibold tracking-[0.14em] leading-none"
        style={{ color: ink }}
      >
        ACQUIRED
        <span className={invert ? "text-lume" : "text-electric"}> PREP</span>
      </span>
    </span>
  );
}

/* ---------------------------------------------------------------- Button */

type Variant = "primary" | "accent" | "outline" | "ghost" | "danger" | "quiet";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-navy text-[#F2F9F5] hover:bg-band-2 active:translate-y-px shadow-[0_1px_2px_rgba(11,27,51,0.18)]",
  accent:
    "bg-electric text-white hover:bg-royal active:translate-y-px shadow-[0_1px_2px_rgba(37,99,235,0.25)]",
  outline:
    "bg-surface text-text border border-line-strong hover:border-navy/40 hover:bg-surface-2 active:translate-y-px",
  ghost: "text-muted hover:text-text hover:bg-bg-deep",
  danger: "bg-wrong text-white hover:brightness-110 active:translate-y-px",
  quiet:
    "bg-band text-band-fg border border-white/15 hover:bg-white/10 active:translate-y-px",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-[14px] gap-2",
  lg: "h-12 px-6 text-[15px] gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  loading = false,
  href,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  href?: string;
}) {
  const cls = cn(
    "inline-flex items-center justify-center rounded-[7px] font-medium transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap",
    variants[variant],
    sizes[size],
    className
  );
  const content = loading ? (
    <>
      <span
        className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent"
        aria-hidden="true"
      />
      <span>Please wait…</span>
    </>
  ) : (
    children
  );
  if (href) {
    return (
      <a href={href} className={cls} {...(rest as object)}>
        {content}
      </a>
    );
  }
  return (
    <button className={cls} {...rest}>
      {content}
    </button>
  );
}

/* ------------------------------------------------------------------ Card */

export function Card({
  className,
  children,
  hover = false,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-[10px] bg-surface border border-line",
        hover &&
          "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-line-strong hover:-translate-y-0.5 hover:shadow-[0_10px_30px_-18px_rgba(11,27,51,0.35)]",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------------------------------- Label */

export function SectionIndex({
  index,
  label,
  className,
}: {
  index: string;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="num text-[11px] font-medium text-electric">{index}</span>
      <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
      <span className="label text-muted-warm">{label}</span>
    </div>
  );
}

export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "blue" | "green" | "amber" | "red" | "dark" | "onband";
  className?: string;
}) {
  const tones = {
    neutral: "bg-bg-deep text-muted border-line",
    blue: "bg-electric/10 text-electric border-electric/25",
    green: "bg-correct/10 text-correct border-correct/25",
    amber: "bg-flag/10 text-flag border-flag/25",
    red: "bg-wrong/10 text-wrong border-wrong/25",
    dark: "bg-navy text-[#F2F9F5] border-navy",
    onband: "bg-white/10 text-white border-white/25",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------- Forms */

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="label text-muted-warm">
          {label}
        </label>
        {hint && <span className="text-[11.5px] text-muted">{hint}</span>}
      </div>
      {children}
      {error && (
        <p className="flex items-center gap-1.5 text-[12.5px] text-wrong" role="alert">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

const controlBase =
  "w-full rounded-[7px] bg-surface border border-line px-3.5 text-[14.5px] text-text placeholder:text-muted/70 transition-all duration-200 outline-none focus:border-electric focus:ring-[3px] focus:ring-electric/15 disabled:opacity-60";

export function Input({
  className,
  invalid,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      className={cn(controlBase, "h-11", invalid && "border-wrong focus:border-wrong focus:ring-wrong/15", className)}
      {...rest}
    />
  );
}

export function Textarea({
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlBase, "py-2.5 leading-relaxed", className)} {...rest} />;
}

export function Select({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(controlBase, "h-11 appearance-none pr-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function Checkbox({
  label,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cn("group flex cursor-pointer items-start gap-2.5 text-[13.5px] text-muted", className)}>
      <input type="checkbox" className="peer sr-only" {...rest} />
      <span
        aria-hidden="true"
        className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border border-line-strong bg-surface transition-all duration-200 peer-checked:border-electric peer-checked:bg-electric peer-focus-visible:ring-[3px] peer-focus-visible:ring-electric/25"
      >
        <Check className="h-3 w-3 text-white opacity-0 transition-opacity peer-checked:opacity-100" />
      </span>
      <span className="leading-snug">{label}</span>
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-text">{label}</p>
        {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors duration-300",
          checked ? "border-electric bg-electric" : "border-line-strong bg-bg-deep"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- Progress */

export function Progress({
  value,
  tone = "electric",
  className,
  height = 6,
}: {
  value: number;
  tone?: "electric" | "correct" | "flag" | "wrong" | "navy";
  className?: string;
  height?: number;
}) {
  const colors = {
    electric: "bg-electric",
    correct: "bg-correct",
    flag: "bg-flag",
    wrong: "bg-wrong",
    navy: "bg-navy",
  };
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-bg-deep", className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={cn("h-full rounded-full", colors[tone])}
        initial={{ width: 0 }}
        animate={{ width: `${v}%` }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

/* ------------------------------------------------------------- OMR Bubble */

export function Bubble({
  filled,
  letter,
  state = "idle",
  size = 26,
}: {
  filled: boolean;
  letter?: string;
  state?: "idle" | "correct" | "wrong" | "flag";
  size?: number;
}) {
  const ring = {
    idle: "border-line-strong",
    correct: "border-correct",
    wrong: "border-wrong",
    flag: "border-flag",
  }[state];
  const fill = {
    idle: "bg-electric",
    correct: "bg-correct",
    wrong: "bg-wrong",
    flag: "bg-flag",
  }[state];
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center rounded-full border transition-all duration-300",
        ring,
        filled && fill
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {filled && letter && (
        <span className="num text-[10px] font-bold text-white">{letter}</span>
      )}
      {!filled && letter && (
        <span className="num text-[10px] text-muted">{letter}</span>
      )}
    </span>
  );
}

/* ----------------------------------------------------------------- Tabs */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  layoutId = "tabs",
  className,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex gap-1 overflow-x-auto border-b border-line thin-scroll",
        className
      )}
      role="tablist"
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              "relative shrink-0 px-3.5 py-2.5 text-[13.5px] font-medium transition-colors duration-200",
              active ? "text-text" : "text-muted hover:text-text"
            )}
          >
            <span className="flex items-center gap-1.5">
              {t.label}
              {typeof t.count === "number" && (
                <span className="num text-[11px] text-muted">{t.count}</span>
              )}
            </span>
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-x-2 -bottom-px h-[2px] bg-electric"
                transition={{ type: "spring", stiffness: 500, damping: 42 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- Modal */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            className="absolute inset-0 bg-navy/45 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "relative w-full rounded-t-2xl sm:rounded-[12px] border border-line bg-surface shadow-[0_40px_80px_-30px_rgba(11,27,51,0.45)]",
              width
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
                {description && (
                  <p className="mt-1 text-[13px] text-muted">{description}</p>
                )}
              </div>
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="-mr-1 rounded-md p-1.5 text-muted transition-colors hover:bg-bg-deep hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-5 sm:px-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* --------------------------------------------------------------- Toast */

type ToastTone = "success" | "error" | "info";
type Toast = { id: number; message: string; tone: ToastTone };
const ToastCtx = createContext<{ push: (m: string, t?: ToastTone) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const push = useCallback((message: string, tone: ToastTone = "info") => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, message, tone }]);
    window.setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  const icons = {
    success: <Check className="h-4 w-4 text-correct" />,
    error: <TriangleAlert className="h-4 w-4 text-wrong" />,
    info: <Info className="h-4 w-4 text-electric" />,
  };

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex flex-col items-center gap-2 px-4 pb-4 sm:left-auto sm:right-5 sm:items-end sm:pb-5"
        role="status"
        aria-live="polite"
      >
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[9px] border border-line bg-surface px-4 py-3 shadow-[0_18px_40px_-20px_rgba(11,27,51,0.5)]"
            >
              <span className="mt-0.5">{icons[t.tone]}</span>
              <p className="text-[13.5px] leading-snug text-text">{t.message}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx.push;
}

/* ------------------------------------------------------- loading / empty */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-[6px]", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line-strong bg-surface-2 px-6 py-12 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-muted">
        {icon}
      </div>
      <h3 className="mt-4 text-[15px] font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
