import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/utils/cn";

type Row = { q: string; filled: (0 | 1 | 2 | 3)[] };

const ROWS: Row[] = [
  { q: "01", filled: [2] },
  { q: "02", filled: [0] },
  { q: "03", filled: [1] },
  { q: "04", filled: [3, 1] },
  { q: "05", filled: [2] },
  { q: "06", filled: [0] },
  { q: "07", filled: [] },
  { q: "08", filled: [1] },
  { q: "09", filled: [2] },
  { q: "10", filled: [3] },
];

const LETTERS = ["A", "B", "C", "D"];

/**
 * The hero object: a printed optical-mark answer sheet, filled in bubble by
 * bubble. This same bubble language reappears as the CBT question navigator.
 */
export function AnswerSheet({ className }: { className?: string }) {
  const reduce = useReducedMotion();

  return (
    <div
      className={cn(
        "relative select-none rounded-[12px] border border-line bg-surface shadow-[0_40px_80px_-40px_rgba(11,27,51,0.45)]",
        className
      )}
    >
      {/* printed header band */}
      <div className="flex items-center justify-between gap-4 rounded-t-[11px] bg-electric px-4 py-3 text-white sm:px-5">
        <div className="min-w-0">
          <p className="label text-white/55">Candidate answer sheet</p>
          <p className="mt-1 truncate text-[13px] font-medium tracking-[-0.01em]">
            JAMB UTME · Mock Paper 04
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="label text-white/55">Serial</p>
          <p className="num mt-1 text-[12px]">AP-04817-26</p>
        </div>
      </div>

      {/* timing strip */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2 sm:px-5">
        <span className="label text-muted-warm">Section A · Use of English</span>
        <span className="num flex items-center gap-1.5 text-[12px] font-medium text-electric">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-electric" />
          24:11
        </span>
      </div>

      {/* column caption */}
      <div className="flex items-center gap-4 border-b border-line px-4 py-2 sm:px-5">
        <span className="label w-8 shrink-0 text-muted-warm">No.</span>
        <div className="flex flex-1 justify-between pr-1">
          {LETTERS.map((l) => (
            <span key={l} className="label w-8 text-center text-muted-warm">
              {l}
            </span>
          ))}
        </div>
      </div>

      <ul className="px-2 py-2 sm:px-3">
        {ROWS.map((row, i) => (
          <li
            key={row.q}
            className="group flex items-center gap-4 rounded-[7px] px-2 py-[7px] transition-colors duration-200 hover:bg-electric/[0.06] sm:px-3"
          >
            <span className="num w-8 shrink-0 text-[12px] text-muted transition-colors group-hover:text-navy">
              {row.q}
            </span>
            <div className="flex flex-1 justify-between">
              {LETTERS.map((l, li) => {
                const active = row.filled.includes(li as 0 | 1 | 2 | 3);
                return (
                  <span
                    key={l}
                    className="grid w-8 place-items-center"
                    aria-hidden="true"
                  >
                    <motion.span
                      initial={reduce ? false : { scale: 0.35, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        delay: reduce ? 0 : 0.28 + i * 0.075 + li * 0.012,
                        type: "spring",
                        stiffness: 420,
                        damping: 24,
                      }}
                      className={cn(
                        "grid h-[22px] w-[22px] place-items-center rounded-full border text-[9.5px] font-bold transition-colors duration-300",
                        active
                          ? "border-electric bg-electric text-white"
                          : "border-line-strong text-transparent"
                      )}
                    >
                      {active ? l : ""}
                    </motion.span>
                  </span>
                );
              })}
            </div>
            <span
              className="hidden w-16 shrink-0 text-right sm:block"
              aria-hidden="true"
            >
              {row.filled.length === 0 ? (
                <span className="label text-flag">skipped</span>
              ) : row.filled.length > 1 ? (
                <span className="label text-wrong">double</span>
              ) : (
                <span className="label text-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  answered
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <span className="label text-muted-warm">Marks obtained</span>
        <span className="num text-[13px] font-medium">274 / 400</span>
      </div>

      {/* registration ticks */}
      <span
        className="absolute -left-2 top-16 hidden h-8 w-3 border-y border-l border-line-strong lg:block"
        aria-hidden="true"
      />
      <span
        className="absolute -right-2 bottom-24 hidden h-8 w-3 border-y border-r border-line-strong lg:block"
        aria-hidden="true"
      />
    </div>
  );
}
