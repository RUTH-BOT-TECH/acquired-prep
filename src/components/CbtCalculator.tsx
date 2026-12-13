import { useCallback, useEffect, useRef, useState } from "react";
import { Calculator, GripHorizontal, X } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * The on-screen calculator, modelled on the one JAMB ships inside the UTME
 * software: a draggable panel that floats above the paper, never a full-screen
 * modal. Candidates are forbidden from carrying their own so this has to feel
 * like the real thing on the day — hence memory keys (MC/MR/M+/M−), a square
 * root, percentage and backspace, laid out in the same order as the JAMB unit.
 *
 * Drag is pointer-based rather than mouse-based so it works under a thumb on a
 * phone; the panel is clamped to the viewport so it can never be lost off-screen.
 */

type Op = "+" | "−" | "×" | "÷";

const DECIMALS = 10;

/** Trim float noise (0.1 + 0.2) and never show more than 10 significant places. */
function tidy(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  if (Number.isInteger(n)) return String(n);
  const s = n.toFixed(DECIMALS).replace(/0+$/, "").replace(/\.$/, "");
  // Very large / very small results fall back to exponential like the real unit.
  if (s.length > 14) return n.toExponential(6);
  return s;
}

function compute(a: number, b: number, op: Op): number {
  switch (op) {
    case "+":
      return a + b;
    case "−":
      return a - b;
    case "×":
      return a * b;
    case "÷":
      return b === 0 ? NaN : a / b;
  }
}

const PANEL_W = 264;
const PANEL_H = 384;

export function CbtCalculator({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  /* ------------------------------------------------------------ position */
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Park it bottom-right on first open — out of the way of the question stem.
  useEffect(() => {
    if (!open || pos) return;
    const x = Math.max(12, window.innerWidth - PANEL_W - 24);
    const y = Math.max(12, window.innerHeight - PANEL_H - 24);
    setPos({ x, y });
  }, [open, pos]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!pos) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const x = Math.min(Math.max(0, e.clientX - d.dx), window.innerWidth - PANEL_W);
    const y = Math.min(Math.max(0, e.clientY - d.dy), window.innerHeight - PANEL_H);
    setPos({ x, y });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  /* ------------------------------------------------------------ the maths */
  const [display, setDisplay] = useState("0");
  const [acc, setAcc] = useState<number | null>(null); // left operand
  const [pending, setPending] = useState<Op | null>(null);
  const [fresh, setFresh] = useState(true); // next digit starts a new number
  const [memory, setMemory] = useState(0);
  const [taped, setTaped] = useState<string>(""); // little breadcrumb of the sum

  const current = () => Number(display) || 0;

  const digit = useCallback((d: string) => {
    setDisplay((cur) => {
      if (fresh || cur === "0" || cur === "Error") return d === "." ? "0." : d;
      if (d === "." && cur.includes(".")) return cur;
      if (cur.replace(/[-.]/g, "").length >= 15) return cur;
      return cur === "0" && d !== "." ? d : cur + d;
    });
    setFresh(false);
  }, [fresh]);

  const applyPending = useCallback(
    (rhs: number): number => {
      if (acc === null || pending === null) return rhs;
      return compute(acc, rhs, pending);
    },
    [acc, pending]
  );

  const operator = useCallback(
    (op: Op) => {
      const value = current();
      const result = applyPending(value);
      setAcc(result);
      setDisplay(tidy(result));
      setPending(op);
      setFresh(true);
      setTaped(`${tidy(result)} ${op}`);
    },
    [applyPending, current]
  );

  const equals = useCallback(() => {
    const value = current();
    const result = applyPending(value);
    setDisplay(tidy(result));
    setAcc(null);
    setPending(null);
    setFresh(true);
    setTaped("");
  }, [applyPending, current]);

  const clearAll = useCallback(() => {
    setDisplay("0");
    setAcc(null);
    setPending(null);
    setFresh(true);
    setTaped("");
  }, []);

  const backspace = useCallback(() => {
    setDisplay((cur) => {
      if (cur === "Error") return "0";
      const next = cur.slice(0, -1);
      return next === "" || next === "-" ? "0" : next;
    });
  }, []);

  const negate = useCallback(() => {
    setDisplay((cur) => (cur === "0" || cur === "Error" ? cur : cur.startsWith("-") ? cur.slice(1) : "-" + cur));
  }, []);

  const sqrt = useCallback(() => {
    const v = current();
    setDisplay(v < 0 ? "Error" : tidy(Math.sqrt(v)));
    setFresh(true);
  }, [current]);

  const percent = useCallback(() => {
    const v = current();
    // JAMB unit treats % as "x per cent of the running total", like a handheld.
    const base = acc ?? 0;
    const out = pending === "+" || pending === "−" ? (base * v) / 100 : v / 100;
    setDisplay(tidy(out));
    setFresh(false);
  }, [acc, current, pending]);

  const decimalPoint = useCallback(() => digit("."), [digit]);

  /* --------------------------------------------------- physical keyboard */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA"].includes(t.tagName)) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        digit(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        decimalPoint();
      } else if (e.key === "+" || e.key === "-") {
        e.preventDefault();
        operator(e.key === "+" ? "+" : "−");
      } else if (e.key === "*" || e.key === "x" || e.key === "X") {
        e.preventDefault();
        operator("×");
      } else if (e.key === "/") {
        e.preventDefault();
        operator("÷");
      } else if (e.key === "Enter" || e.key === "=") {
        e.preventDefault();
        equals();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      } else if (e.key === "Escape") {
        clearAll();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, digit, decimalPoint, operator, equals, backspace, clearAll]);

  if (!open || !pos) return null;

  /* --------------------------------------------------------------- ui bits */
  const Key = ({
    children,
    onClick,
    tone = "default",
    wide,
    label,
  }: {
    children: React.ReactNode;
    onClick: () => void;
    tone?: "default" | "fn" | "op" | "equals";
    wide?: boolean;
    label?: string;
  }) => (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "num flex h-11 items-center justify-center rounded-[6px] border text-[15px] font-medium transition-colors select-none",
        "active:scale-[0.97]",
        wide && "col-span-2",
        tone === "default" && "border-line bg-surface text-ink hover:bg-surface-2",
        tone === "fn" && "border-line bg-surface-2 text-muted hover:bg-line/60",
        tone === "op" && "border-line bg-surface-2 text-brand-deep hover:bg-line/60 font-semibold",
        tone === "equals" && "border-brand bg-brand text-white hover:bg-brand-deep"
      )}
    >
      {children}
    </button>
  );

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Calculator"
      style={{ left: pos.x, top: pos.y, width: PANEL_W }}
      className="fixed z-[95] overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_24px_60px_-18px_rgba(11,27,51,0.4)]"
    >
      {/* title bar — the drag handle */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="flex cursor-grab touch-none items-center justify-between border-b border-line bg-surface-2 px-3 py-2 active:cursor-grabbing"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          <GripHorizontal className="h-3.5 w-3.5" />
          Calculator
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close calculator"
          className="rounded p-1 text-muted hover:bg-line/60 hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* readout */}
      <div className="border-b border-line px-3 pb-2 pt-3">
        <div className="num h-4 text-right text-[11px] text-muted-warm tabular-nums">
          {memory !== 0 && <span className="mr-2 text-brand-deep">M</span>}
          {taped || "\u00A0"}
        </div>
        <div
          className="num overflow-hidden text-ellipsis whitespace-nowrap text-right text-[26px] font-semibold leading-tight tabular-nums text-ink"
          aria-live="polite"
        >
          {display}
        </div>
      </div>

      {/* keys */}
      <div className="grid grid-cols-5 gap-1.5 p-2.5">
        <Key tone="fn" onClick={() => setMemory(0)} label="Memory clear">
          MC
        </Key>
        <Key tone="fn" onClick={() => setDisplay(tidy(memory))} label="Memory recall">
          MR
        </Key>
        <Key tone="fn" onClick={() => setMemory(memory + current())} label="Memory add">
          M+
        </Key>
        <Key tone="fn" onClick={() => setMemory(memory - current())} label="Memory subtract">
          M−
        </Key>
        <Key tone="fn" onClick={backspace} label="Backspace">
          ⌫
        </Key>

        <Key tone="fn" onClick={percent} label="Percent">
          %
        </Key>
        <Key tone="fn" onClick={sqrt} label="Square root">
          √
        </Key>
        <Key tone="fn" onClick={negate} label="Plus minus">
          ±
        </Key>
        <Key tone="fn" onClick={clearAll} label="Clear">
          C
        </Key>
        <Key tone="op" onClick={() => operator("÷")} label="Divide">
          ÷
        </Key>

        <Key onClick={() => digit("7")}>7</Key>
        <Key onClick={() => digit("8")}>8</Key>
        <Key onClick={() => digit("9")}>9</Key>
        <Key tone="op" onClick={() => operator("×")} label="Multiply">
          ×
        </Key>
        <Key tone="op" onClick={() => operator("−")} label="Minus">
          −
        </Key>

        <Key onClick={() => digit("4")}>4</Key>
        <Key onClick={() => digit("5")}>5</Key>
        <Key onClick={() => digit("6")}>6</Key>
        <Key tone="op" onClick={() => operator("+")} label="Plus">
          +
        </Key>
        <Key tone="equals" onClick={equals} label="Equals" wide={false}>
          =
        </Key>

        <Key onClick={() => digit("1")}>1</Key>
        <Key onClick={() => digit("2")}>2</Key>
        <Key onClick={() => digit("3")}>3</Key>
        <Key onClick={() => digit("0")} wide>
          0
        </Key>
        <Key onClick={decimalPoint} label="Decimal point">
          .
        </Key>
      </div>

      <div className="border-t border-line px-3 py-1.5 text-[10px] leading-tight text-muted-warm">
        Drag the bar to move · keys on your keyboard work too
      </div>
    </div>
  );
}

/** The small header button that opens the calculator, styled to sit with the
 *  clock and submit controls. */
export function CalculatorButton({
  open,
  onClick,
}: {
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={open}
      aria-label="Calculator"
      title="Calculator"
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-[7px] border px-3 text-[13px] font-medium transition-colors",
        open
          ? "border-brand/40 bg-brand/[0.08] text-brand-deep"
          : "border-line bg-surface text-ink hover:bg-surface-2"
      )}
    >
      <Calculator className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Calculator</span>
    </button>
  );
}
