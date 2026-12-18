import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Grid3X3, RotateCcw, Send, TriangleAlert, X, ChevronDown } from "lucide-react";
import { Button, Card, Modal, Pill, Progress, useToast, Logo, EmptyState } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { ApiError, bank, mock as mockApi, type MockQuestion } from "@/lib/api";
import { PaywallCard } from "@/components/PaywallCard";
import { renderQuestionText } from "@/lib/mathrender";
import { CbtCalculator, CalculatorButton } from "@/components/CbtCalculator";
import { PassportCard } from "@/components/Passport";
import { cn } from "@/utils/cn";

/**
 * Four options is the JAMB convention, but English papers carry five — so the
 * paper renders exactly the options a question has. Drawing a fifth button for
 * a 4-option question would let a student "choose" an option that does not
 * exist; hiding a real fifth would make the question unanswerable.
 */
const ALL_LETTERS = ["A", "B", "C", "D", "E"] as const;
type Letter = (typeof ALL_LETTERS)[number];

const lettersFor = (q: { options?: Record<string, string> } | undefined): Letter[] => {
  const opts = q && q.options;
  if (!opts) return ["A", "B", "C", "D"];
  const present = ALL_LETTERS.filter((l) => opts[l] !== undefined && opts[l] !== "");
  return present.length ? present : ["A", "B", "C", "D"];
};

type Phase = "setup" | "paper" | "result";

type Report = Awaited<ReturnType<typeof mockApi.submit>>;

function formatClock(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * A "fill the gap labelled N" item whose passage was never captured. These
 * are counting on the reader having text that does not exist in the bank.
 * The numbered-reference form counts too: "In question number 24 above…" /
 * "In question numbered 3 above…" point back at a printed passage, and one of
 * them reached a candidate as a bare stem with nothing to read.
 */
function isOrphanGap(q: { question?: string; passage?: string } | null | undefined) {
  if (!q?.question) return false;
  if (q.passage) return false;
  return (
    /gap labelled/i.test(q.question) ||
    /\b(numbered|numbers?|questions?|items?)\s+\d+(\s*(to|-|–|and)\s*\d+)?\s+(above|below|before)\b/i.test(q.question)
  );
}

/** Renders scraped question text safely — subscripts, fractions, diagrams. */
/**
 * Collapsible passage. Open by default — a student must never miss it — but
 * collapsible so it can be folded away to reveal more question space on a
 * phone. The open/closed choice is held by the parent so it carries across
 * every gap question in the same passage instead of springing back open.
 */
function PassagePanel({
  passage,
  open,
  onToggle,
}: {
  passage: string;
  open: boolean;
  onToggle: () => void;
}) {
  const html = useMemo(() => renderQuestionText(passage), [passage]);
  return (
    <div className="mb-4 overflow-hidden rounded-[9px] border border-line bg-bg/60">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="passage-body"
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2"
      >
        <span className="label text-[11px] tracking-[0.08em] text-muted">PASSAGE</span>
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-electric">
          {open ? "Hide passage" : "Show passage"}
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-180")}
          />
        </span>
      </button>
      {open && (
        <div
          id="passage-body"
          className="q-text max-h-[46vh] overflow-y-auto border-t border-line px-4 py-3.5 text-[14.5px] leading-[1.8] [&_.frac]:align-middle"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </div>
  );
}

function QuestionBody({
  text,
  image,
  passage,
  passageOpen,
  onTogglePassage,
  className,
}: {
  text: string;
  image?: string | null;
  /* Cloze/comprehension passages: the gap questions are unanswerable
     without the text they refer to, and the source scraper never kept it. */
  passage?: string | null;
  passageOpen?: boolean;
  onTogglePassage?: () => void;
  className?: string;
}) {
  const html = useMemo(() => renderQuestionText(text), [text]);
  return (
    <div className={className}>
      {passage && (
        <PassagePanel
          passage={passage}
          open={passageOpen ?? true}
          onToggle={onTogglePassage ?? (() => {})}
        />
      )}
      {/* No size here on purpose.
       *
       * This div used to hardcode text-[15.5px], and an inner class always beats
       * an inherited one — so every caller that asked for something smaller
       * (options at 14.5px, explanations at 13.5px, the review screen at 13px)
       * was silently overridden. The stem reads at 15.5px because that is what
       * QuestionBody passes for a stem, not because it is forced here. */}
      <div
        className="q-text [&_.frac]:align-middle"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {image && (
        <figure className="q-figure mt-4">
          <img
            src={image}
            alt="Diagram for this question"
            loading="lazy"
            className="max-h-[340px] w-auto rounded-[8px] border border-line bg-white object-contain p-2"
            onError={(e) => {
              (e.currentTarget.closest("figure") as HTMLElement | null)?.classList.add("hidden");
            }}
          />
        </figure>
      )}
    </div>
  );
}

export default function CbtClassic({ subject: routeSubject }: { subject: string }) {
  const { navigate } = useRouter();
  const toast = useToast();
  const { user } = useAuth();

  const [phase, setPhase] = useState<Phase>("setup");
  const [subjects, setSubjects] = useState<{ name: string; questions: number; emoji: string }[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);

  const [picked, setPicked] = useState<string[]>([]);
  // Passage visibility is deliberately shared across the whole paper: a
  // student who folds it away on gap 6 does not want it unfolding again on 7.
  const [passageOpen, setPassageOpen] = useState(true);
  const [count, setCount] = useState(40);

  const [examId, setExamId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [, setDurationSec] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Letter>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [palette, setPalette] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  // the daily free allowance ran out — show the paywall instead of the setup
  const [paywall, setPaywall] = useState(false);
  /* How many questions this student may still answer with keys today
   * (null = unlimited / Premium). The paper is never trimmed — a free
   * student sits the normal full-length paper — but every answer spends one
   * unit of the day's five, exactly like the practice bank, and the paywall
   * comes the moment their run is finished. */
  const [freeRemaining, setFreeRemaining] = useState<number | null>(null);
  // the free run is finished — the paywall replaces the question, as in PQ
  const [paywalled, setPaywalled] = useState(false);
  // JAMB forbids personal calculators, so the software carries its own. It
  // floats above the paper and can be dragged clear of the question stem.
  const [calcOpen, setCalcOpen] = useState(false);
  // The confirmation dialog parks here until the candidate presses Y.
  const [submitArmed, setSubmitArmed] = useState(false);

  const [report, setReport] = useState<Report | null>(null);
  const [filter, setFilter] = useState<"all" | "missed">("all");
  const submittedRef = useRef(false);

  /* ------------------------------------------------- load the catalogue */
  useEffect(() => {
    bank
      .subjects()
      .then((res) => {
        const list = res.subjects.map((s) => ({
          name: s.name,
          questions: s.questions,
          emoji: s.emoji,
        }));
        setSubjects(list);
        // deep-link /ctf/biology preselects that subject
        if (routeSubject && routeSubject !== "all" && routeSubject !== "cbt") {
          const match = list.find(
            (s) => s.name.toLowerCase() === routeSubject.toLowerCase()
          );
          if (match) setPicked([match.name]);
        } else {
          // "Sit a mock" with nothing named: default to the candidate's own
          // four JAMB subjects so the paper is one tap away, not a form.
          const mine = (user?.subjects || []).filter((n) =>
            list.some((s) => s.name.toLowerCase() === n.toLowerCase())
          );
          setPicked(mine.length ? mine.slice(0, 4) : list.slice(0, 4).map((s) => s.name));
        }
      })
      .catch(() => toast("Could not load subjects — check your connection.", "error"))
      .finally(() => setLoadingSubjects(false));
  }, [routeSubject, toast, user?.subjects]);

  /* ------------------------------------------------------------ timer */
  useEffect(() => {
    if (phase !== "paper") return;
    const id = window.setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const submit = useCallback(
    async (auto = false) => {
      // A paper started while the server was unreachable can arrive without an
      // examId. Failing silently here would leave the candidate stuck on a
      // paper they can never hand in, so say it out loud and unstick them.
      if (!examId) {
        toast("This paper was not registered with the server, so it cannot be marked. Start a new paper.", "error");
        setConfirmSubmit(false);
        setSubmitArmed(false);
        setPhase("setup");
        return;
      }
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        const res = await mockApi.submit({
          examId,
          answers: answers as unknown as Record<string, string>,
          phone: user?.phone,
        });
        setReport(res);
        setPhase("result");
        if (!auto) toast("Paper submitted. Your report is ready.", "success");
      } catch (err) {
        submittedRef.current = false;
        toast(err instanceof Error ? err.message : "Could not submit this paper.", "error");
      } finally {
        setSubmitting(false);
        setConfirmSubmit(false);
      }
    },
    [examId, answers, user, toast]
  );

  useEffect(() => {
    if (phase === "paper" && remaining === 0) {
      toast("Time up — your paper was submitted automatically.", "error");
      submit(true);
    }
  }, [remaining, phase, submit, toast]);

  /* --------------------------------------------------------- keyboard */
  /* One answer costs one unit of the day's five — the practice bank's rule,
   * applied inside the paper. The free run is never shortened: the student
   * sits the normal paper ("Question 5 of 40"), and the paywall arrives the
   * moment their run is finished — right after their last free answer, and
   * again on any attempt beyond it. Changing an answer already paid for is
   * free. */
  const pick = useCallback(
    (qid: string, letter: Letter) => {
      if (answers[qid]) {
        setAnswers((a) => ({ ...a, [qid]: letter }));
        return;
      }
      const done = Object.keys(answers).length;
      if (freeRemaining !== null && done >= freeRemaining) {
        setPaywalled(true);
        return;
      }
      setAnswers((a) => ({ ...a, [qid]: letter }));
      if (freeRemaining !== null && done + 1 >= freeRemaining) setPaywalled(true);
    },
    [answers, freeRemaining]
  );

  useEffect(() => {
    if (phase !== "paper") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      // The calculator needs the number and operator keys while it is open, but
      // answering and navigating must keep working — a candidate works a sum
      // and picks the answer without closing it. Its own handler ignores
      // letters, so the two sets do not collide.
      if (calcOpen && /^[0-9.+\-*/=]$/.test(e.key)) return;

      /* ---- JAMB's nine keys: A B C D · P N · S Y R -------------------
       * A candidate who has practised on the real UTME software will reach
       * for these without looking. Anything else — arrows, mouse — still
       * works, but these have to behave exactly as JAMB's do or the practice
       * teaches the wrong muscle memory.
       */
      const k = e.key;
      const upper = k.toUpperCase();

      // Y — confirm the submission that S armed.
      if (upper === "Y" && submitArmed) {
        e.preventDefault();
        setSubmitArmed(false);
        setConfirmSubmit(true);
        return;
      }
      // R — take back a submission the candidate started but has not confirmed.
      if (upper === "R" && submitArmed) {
        e.preventDefault();
        setSubmitArmed(false);
        toast("Submission cancelled. Back to the paper.", "success");
        return;
      }
      // Once the confirmation dialog is up, Y submits and R returns — exactly
      // as the real software does on its own confirm screen.
      if (confirmSubmit) {
        if (upper === "Y") {
          e.preventDefault();
          void submit();
          return;
        }
        if (upper === "R") {
          e.preventDefault();
          setConfirmSubmit(false);
          return;
        }
      }
      // S — arm submission. Never submits immediately: JAMB always asks.
      if (upper === "S") {
        e.preventDefault();
        setSubmitArmed(true);
        return;
      }
      // N — next question, P — previous question.
      if (upper === "N") {
        e.preventDefault();
        setCurrent((c) => Math.min(questions.length - 1, c + 1));
        return;
      }
      if (upper === "P") {
        e.preventDefault();
        setCurrent((c) => Math.max(0, c - 1));
        return;
      }
      // Arrows remain available for candidates on a laptop trackpad.
      if (k === "ArrowRight") setCurrent((c) => Math.min(questions.length - 1, c + 1));
      if (k === "ArrowLeft") setCurrent((c) => Math.max(0, c - 1));

      // A–E select an option. A letter beyond what this question offers is
      // ignored rather than silently answering with a non-existent choice.
      const idx = ALL_LETTERS.indexOf(upper as Letter);
      const q = questions[current];
      const usable = lettersFor(q);
      if (idx >= 0 && q && idx < usable.length) pick(q.id, usable[idx]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, questions, current, calcOpen, submitArmed, toast, pick]);

  const [mode, setMode] = useState<"practice" | "standard" | "mock">("standard");
  const [includeNovel, setIncludeNovel] = useState(true);
  const [includeComprehension, setIncludeComprehension] = useState(true);
  const MODE_MINUTES = { practice: 35, standard: 80, mock: 120 } as const;

  const begin = async () => {
    if (!picked.length) {
      toast("Pick at least one subject to sit.", "error");
      return;
    }
    setStarting(true);
    try {
      const res = await mockApi.start({
        subjects: picked,
        count,
        durationMin: MODE_MINUTES[mode],
        includeNovel,
        includeComprehension,
        phone: user?.phone,
      });
      if (!res.questions?.length) throw new Error("This paper came back empty. Try another subject.");
      setFreeRemaining(
        res.allowance && res.allowance.remaining != null ? res.allowance.remaining : null
      );
      setPaywalled(false);
      setExamId(res.examId);
      setQuestions(res.questions);
      setDurationSec(res.durationSec);
      setRemaining(res.durationSec);
      setAnswers({});
      setMarked([]);
      setCurrent(0);
      submittedRef.current = false;
      setPassageOpen(true);
      setPhase("paper");
      setReport(null);
    } catch (err) {
      // 402 = the daily free allowance is gone: show the paywall, not a toast.
      if (err instanceof ApiError && err.status === 402) {
        setPaywall(true);
        return;
      }
      toast(err instanceof Error ? err.message : "Could not start the paper.", "error");
    } finally {
      setStarting(false);
    }
  };

  /* =========================================================== SETUP */
  if (paywall) {
    // Same card the practice bank shows when the five free questions are
    // used — one obvious way forward (Premium), and an honest way out.
    return (
      <div className="min-h-screen bg-bg">
        <header className="border-b border-line">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
            <button onClick={() => navigate("/")} aria-label="ACQUIRED PREP">
              <Logo />
            </button>
            <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
            </Button>
          </div>
        </header>
        <div className="mx-auto max-w-[440px] px-5 py-10">
          <PaywallCard onDismiss={() => setPaywall(false)} />
        </div>
      </div>
    );
  }

  if (phase === "setup") {
    return (
      <div className="min-h-screen bg-bg">
        <header className="border-b border-line">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
            <button onClick={() => navigate("/")} aria-label="ACQUIRED PREP">
              <Logo />
            </button>
            <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:py-14">
          <div className="flex items-center gap-3">
            <span className="num text-[11px] text-electric">CBT</span>
            <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
            <span className="label text-muted-warm">JAMB UTME 2027 · Computer-based test</span>
          </div>
          <h1 className="display mt-5 text-[clamp(2rem,5vw,3.4rem)] font-semibold">
            Sit the paper exactly as JAMB delivers it.
          </h1>
          <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-muted">
            Real past questions, a live countdown, mark-for-review, and a submission you cannot
            undo. Pick your subjects and the number of questions — we build the paper.
          </p>

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-12">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="label text-muted-warm">1 · Subjects</span>
                <span className="text-[12.5px] text-muted">
                  {picked.length === 0 ? "All 25 subjects" : `${picked.length} selected`}
                </span>
              </div>

              {loadingSubjects ? (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-[62px] animate-pulse rounded-[9px] bg-bg-deep" />
                  ))}
                </div>
              ) : (
                <div className="mt-3 grid max-h-[380px] gap-2 overflow-y-auto pr-1 thin-scroll sm:grid-cols-2">
                  {subjects.map((s) => {
                    const on = picked.includes(s.name);
                    return (
                      <button
                        key={s.name}
                        onClick={() =>
                          setPicked((p) =>
                            p.includes(s.name) ? p.filter((x) => x !== s.name) : [...p, s.name]
                          )
                        }
                        aria-pressed={on}
                        className={cn(
                          "flex items-center gap-3 rounded-[9px] border p-3.5 text-left transition-all duration-200",
                          on
                            ? "border-electric bg-electric/[0.07]"
                            : "border-line bg-surface hover:border-line-strong"
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-[20px] w-[20px] shrink-0 place-items-center rounded-full border transition-all",
                            on ? "border-electric bg-electric" : "border-line-strong"
                          )}
                        >
                          {on && <Check className="h-3 w-3 text-white" />}
                        </span>
                        <span className="text-[16px] leading-none">{s.emoji}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-medium">{s.name}</span>
                          <span className="num block text-[11.5px] text-muted">
                            past questions
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-8">
                <span className="label text-muted-warm">2 · Paper length</span>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[10, 20, 40, 60, 80, 100, 120].map((n) => (
                    <button
                      key={n}
                      onClick={() => setCount(n)}
                      aria-pressed={count === n}
                      className={cn(
                        "rounded-[7px] border px-3.5 py-2 text-[13.5px] font-medium transition-all",
                        count === n
                          ? "border-electric bg-electric text-white"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <Card className="p-5">
                <span className="label text-muted-warm">Test mode</span>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["practice", "Practice", 35],
                      ["standard", "Standard", 80],
                      ["mock", "Full mock", 120],
                    ] as const
                  ).map(([id, label, mins]) => (
                    <button
                      key={id}
                      onClick={() => setMode(id)}
                      className={cn(
                        "rounded-[8px] border p-2.5 text-center transition-colors",
                        mode === id
                          ? "border-electric bg-electric/10"
                          : "border-line-strong hover:border-muted/50"
                      )}
                    >
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
                        {label}
                      </span>
                      <span className="num mt-1 block text-[22px] font-extrabold leading-none text-text">
                        {mins}
                      </span>
                      <span className="block text-[11px] text-muted">Min</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text">
                    <input
                      type="checkbox"
                      checked={includeNovel}
                      onChange={(e) => setIncludeNovel(e.target.checked)}
                      className="h-4 w-4 accent-[#0b5cab]"
                    />
                    Include novel (set text) questions
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text">
                    <input
                      type="checkbox"
                      checked={includeComprehension}
                      onChange={(e) => setIncludeComprehension(e.target.checked)}
                      className="h-4 w-4 accent-[#0b5cab]"
                    />
                    Include comprehension passages
                  </label>
                </div>
              </Card>

              <Card className="p-5">
                <span className="label text-muted-warm">Your paper</span>
                <dl className="mt-4 space-y-3 text-[13.5px]">
                  {[
                    ["Subjects", picked.length ? String(picked.length) : "All"],
                    ["Questions", String(count)],
                    ["Time allowed", `${MODE_MINUTES[mode]} minutes`],
                    ["Mode", mode === "practice" ? "Practice" : mode === "standard" ? "Standard" : "Full mock"],
                    ["Scoring", "JAMB 400-point scale"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3">
                      <dt className="text-muted">{k}</dt>
                      <dd className="num font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <Button className="mt-5 w-full" size="lg" onClick={begin} loading={starting}>
                  Begin examination
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <p className="mt-3 text-center text-[12px] leading-relaxed text-muted">
                  The timer cannot be paused. The paper submits itself when time runs out.
                </p>
              </Card>

              {picked.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {picked.map((p) => (
                    <Pill key={p} tone="green">
                      {p}
                      <button
                        onClick={() => setPicked((x) => x.filter((y) => y !== p))}
                        aria-label={`Remove ${p}`}
                        className="ml-0.5 opacity-60 hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Pill>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ========================================================== RESULT */
  if (phase === "result" && report) {
    const review = report.review || [];
    const shown =
      filter === "all"
        ? review
        : review.filter((r) => r.given !== r.answer && r.counted !== false);
    return (
      <div className="min-h-screen bg-bg">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-3 px-5 sm:px-8">
            <div className="min-w-0">
              <span className="label text-muted-warm">Examination report</span>
              <p className="truncate text-[15px] font-semibold">JAMB UTME 2027 · CBT mock</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setPhase("setup")}>
                <RotateCcw className="h-3.5 w-3.5" /> New paper
              </Button>
              <Button size="sm" onClick={() => navigate("/dashboard")}>
                Dashboard
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1080px] px-5 py-8 sm:px-8">
          <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
            <div className="relative bg-navy px-6 py-8 text-[#f7f7f7] sm:px-9">
              <div className="relative flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <span className="label text-white/50">Final score</span>
                  <h1 className="display mt-3 text-[clamp(1.6rem,4vw,2.6rem)] font-semibold">
                    {report.jambScore != null ? `${report.jambScore} / 400` : `${report.percent}%`}
                  </h1>
                  <p className="num mt-2 text-[13.5px] text-white/60">
                    {report.correct} correct · {report.wrong} wrong · {report.skipped} skipped ·{" "}
                    {report.total} questions
                  </p>
                </div>
                <div className="flex items-end gap-6">
                  <div>
                    <p className="label text-white/50">Accuracy</p>
                    <p className="num text-[clamp(2.2rem,6vw,3.2rem)] font-medium leading-none">
                      {report.percent}
                      <span className="text-[0.45em] text-white/55">%</span>
                    </p>
                  </div>
                  <div className="border-l border-white/20 pl-6">
                    <p className="label text-white/50">Raw</p>
                    <p className="num text-[26px] font-medium leading-none">
                      {report.correct}
                      <span className="text-white/50">/{report.total}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Free practice covers the day's allowance; the rest of the paper
              stays locked. Say so plainly and give one obvious way forward. */}
          {report.paperTotal != null && report.lockedCount != null && report.lockedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-6 py-4 sm:px-9">
              <p className="text-[13px] leading-relaxed text-muted">
                Free practice — you answered{" "}
                <b className="text-text">
                  {report.total} of {report.paperTotal}
                </b>{" "}
                questions today. The other {report.lockedCount} answer
                {report.lockedCount === 1 ? "" : "s"} stay
                {report.lockedCount === 1 ? "s" : ""} locked — Premium unlocks full papers now,
                and your free questions reset at midnight.
              </p>
              <Button size="sm" onClick={() => navigate("/premium")}>
                Unlock full papers
              </Button>
            </div>
          )}

          {report.breakdown && report.breakdown.length > 0 && (
              <div className="grid gap-px bg-line sm:grid-cols-2">
                {report.breakdown.map((b) => (
                  <div key={b.subject} className="bg-surface px-5 py-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13.5px] font-medium">{b.subject}</span>
                      <span className="num text-[12.5px] text-muted">
                        {b.correct}/{b.total}
                      </span>
                    </div>
                    <Progress value={b.percent} tone={b.percent >= 50 ? "correct" : "wrong"} className="mt-2.5" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* What to revise next. myschool keeps an explanation behind every
              question but never tells a candidate where they are weak; the
              per-subject bar above only says "Physics 6/10". This says which
              TOPIC inside Physics. Weakest first, and only topics that were
              actually asked. */}
          {report.byTopic && report.byTopic.length > 0 && (
            <div className="mt-6 rounded-[11px] border border-line bg-surface p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold">What to revise next</h2>
                <span className="label text-muted-warm">weakest first</span>
              </div>
              <div className="mt-4 space-y-2.5">
                {report.byTopic!.slice(0, 6).map((t) => {
                  const weak = t.percent < 50;
                  return (
                    <div key={`${t.subject}-${t.topic}`} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13px] font-medium">{t.topic}</span>
                          <span className="num shrink-0 text-[11.5px] text-muted">
                            {t.correct}/{t.total}
                          </span>
                        </div>
                        <Progress
                          value={t.percent}
                          tone={weak ? "wrong" : t.percent >= 75 ? "correct" : "electric"}
                          className="mt-1.5"
                        />
                      </div>
                      <span
                        className={cn(
                          "num w-10 shrink-0 text-right text-[12px] font-semibold",
                          weak ? "text-wrong" : "text-muted"
                        )}
                      >
                        {t.percent}%
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-[12px] leading-relaxed text-muted">
                Practise these in the{" "}
                <button
                  onClick={() => navigate("/bank")}
                  className="font-medium text-electric underline-offset-2 hover:underline"
                >
                  Past questions
                </button>{" "}
                tab — it now filters by topic.
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">Answer review</h2>
            <div className="flex gap-1.5">
              {(["all", "missed"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "rounded-[6px] border px-3 py-1.5 text-[12.5px] font-medium capitalize",
                    filter === f
                      ? "border-electric bg-electric text-white"
                      : "border-line bg-surface text-muted"
                  )}
                >
                  {f === "all"
                    ? `All ${review.length}`
                    : `Missed ${review.filter((r) => r.given !== r.answer && r.counted !== false).length}`}
                </button>
              ))}
            </div>
          </div>

          <ul className="mt-3 space-y-4">
            {shown.map((r, i) => {
              const ok = r.given === r.answer;
              /* An item that could not be answered was excluded from the score,
               * so it must not be shown as a wrong answer. Painting it red is
               * the review-screen half of the same lie the CBT banner used to
               * tell. */
              const excluded = r.counted === false;
              return (
                <li
                  key={r.id}
                  className={cn(
                    "overflow-hidden rounded-[10px] border bg-surface",
                    excluded ? "border-line" : ok ? "border-correct/30" : "border-wrong/30"
                  )}
                >
                  <div
                    className={cn(
                      "flex items-center justify-between gap-3 px-5 py-2.5",
                      excluded ? "bg-surface-2" : ok ? "bg-correct/[0.07]" : "bg-wrong/[0.06]"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <span className="num text-[12px] font-medium">Q{String(i + 1).padStart(2, "0")}</span>
                      <span className="label text-muted-warm">
                        {r.subject}
                        {r.year ? ` · ${r.year}` : ""}
                      </span>
                    </span>
                    <Pill tone={excluded ? "neutral" : ok ? "green" : r.given ? "red" : "amber"}>
                      {excluded ? "Not marked" : ok ? "Correct" : r.given ? "Incorrect" : "Unanswered"}
                    </Pill>
                  </div>
                  <div className="px-5 py-4">
                    <QuestionBody text={r.question} passage={(r as { passage?: string }).passage} />
                    <ul className="mt-4 space-y-2">
                      {lettersFor({ options: r.options }).map((l) => {
                        const isAnswer = l === r.answer;
                        const isGiven = l === r.given;
                        return (
                          <li
                            key={l}
                            className={cn(
                              "flex items-start gap-3 rounded-[7px] border px-3.5 py-2.5 text-[13.5px]",
                              isAnswer
                                ? "border-correct/40 bg-correct/[0.07]"
                                : isGiven
                                  ? "border-wrong/40 bg-wrong/[0.06]"
                                  : "border-line"
                            )}
                          >
                            <span
                              className={cn(
                                "num grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                                isAnswer
                                  ? "border-correct bg-correct text-white"
                                  : isGiven
                                    ? "border-wrong bg-wrong text-white"
                                    : "border-line-strong text-muted"
                              )}
                            >
                              {l}
                            </span>
                            <span className="flex-1">
                              <QuestionBody text={r.options[l] || ""} />
                            </span>
                            {isAnswer && <span className="label shrink-0 pt-0.5 text-correct">Key</span>}
                            {isGiven && !isAnswer && (
                              <span className="label shrink-0 pt-0.5 text-wrong">Yours</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {r.explanation && (
                      <div className="mt-4 rounded-[7px] border border-line bg-surface-2 px-3.5 py-3">
                        <span className="label mr-2 text-electric">Why</span>
                        <QuestionBody text={r.explanation} className="mt-1.5 text-[13px] text-muted" />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </main>
      </div>
    );
  }

  /* =========================================================== PAPER */
  const q = questions[current];
  const answeredCount = Object.keys(answers).length;
  const urgent = remaining <= 60;

  /**
   * JAMB papers are sat in numbered subject sections, and the real CBT lets a
   * candidate jump between them without submitting. Questions come back from
   * /mock/start grouped by subject, so the sections are already there — this
   * just names them and records where each one starts.
   *
   * Without this the only way to reach English from the middle of Maths was
   * to finish the whole paper, which is not how the exam works.
   */
  const sections: { subject: string; start: number; count: number }[] = [];
  for (let i = 0; i < questions.length; i += 1) {
    const name = questions[i].subject || "General";
    const last = sections[sections.length - 1];
    if (last && last.subject === name) last.count += 1;
    else sections.push({ subject: name, start: i, count: 1 });
  }
  const currentSection = sections.findIndex(
    (sec) => current >= sec.start && current < sec.start + sec.count
  );

  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-[60px] max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Logo />
            <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
            <span className="hidden truncate text-[13px] text-muted sm:block">
              {picked.join(" · ") || "Mixed paper"}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className={cn(
                "flex items-center gap-2 rounded-[7px] border px-3 py-1.5",
                urgent ? "border-wrong/40 bg-wrong/[0.07] text-wrong" : "border-line bg-surface-2"
              )}
            >
              <Clock className={cn("h-3.5 w-3.5", urgent && "urgent")} />
              <span className={cn("num text-[14px] font-semibold tabular-nums", urgent && "urgent")}>
                {formatClock(remaining)}
              </span>
            </div>
            {/* JAMB's screen carries the candidate's photograph all through the
                paper; a mock that leaves it out does not look like the exam.
                It only appears once a student has added one in Settings. */}
            {user?.avatar && (
              <PassportCard
                name={user.name}
                phone={user.phone}
                avatar={user.avatar}
                compact
                className="hidden border-line bg-surface-2 md:flex"
              />
            )}
            <CalculatorButton open={calcOpen} onClick={() => setCalcOpen((v) => !v)} />
            <Button size="sm" variant="outline" onClick={() => setPalette((v) => !v)} className="lg:hidden">
              <Grid3X3 className="h-3.5 w-3.5" />
              <span className="num">{answeredCount}</span>
            </Button>
            <Button size="sm" onClick={() => setConfirmSubmit(true)} loading={submitting}>
              <Send className="h-3.5 w-3.5" /> Submit
            </Button>
          </div>
        </div>
        <Progress value={(answeredCount / questions.length) * 100} height={3} className="rounded-none" />

        {sections.length > 1 && (
          <div className="border-t border-line bg-surface">
            <div className="mx-auto flex max-w-[1400px] items-center gap-2 overflow-x-auto px-4 py-2 thin-scroll sm:px-6">
              <span className="label shrink-0 text-muted-warm">Sections</span>
              {sections.map((sec, i) => {
                const done = sec.start <= current && current < sec.start + sec.count;
                const answeredInSection = questions
                  .slice(sec.start, sec.start + sec.count)
                  .filter((qq) => answers[qq.id]).length;
                return (
                  <button
                    key={`${sec.subject}-${sec.start}`}
                    onClick={() => setCurrent(sec.start)}
                    aria-current={done ? "true" : undefined}
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] transition-colors",
                      done
                        ? "border-electric bg-electric text-white"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                    )}
                  >
                    <span className={cn("num text-[10.5px]", done ? "text-white/80" : "text-muted")}>
                      {i + 1}
                    </span>
                    <span className="font-medium">{sec.subject}</span>
                    <span className={cn("num text-[10.5px]", done ? "text-white/80" : "text-muted")}>
                      {answeredInSection}/{sec.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6 sm:px-6">
        <main className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1.5">
            <span className="num text-[13px] font-medium text-muted">
              Question <span className="text-text">{current + 1}</span> of {questions.length}
              {currentSection >= 0 && sections[currentSection] && (
                <span className="ml-2 text-[12px] text-muted">
                  · Section {currentSection + 1} of {sections.length}
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              {q?.subject && <Pill tone="neutral">{q.subject}</Pill>}
              {q?.year && <Pill tone="neutral">{q.year}</Pill>}
            </div>
          </div>

          <motion.div
            key={q?.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="mt-4 rounded-[12px] border border-line bg-surface p-5 sm:p-7"
          >
            {paywalled ? (
              /* The free run is finished — the paywall replaces the question,
                 exactly as it replaces the next draw in past questions. The
                 paper stays around it: the student can still review, submit,
                 or pay to answer the rest. */
              <PaywallCard
                dailyLimit={freeRemaining ?? undefined}
                onDismiss={() => setPaywalled(false)}
              />
            ) : q ? (
              <>
                {/* A gap question whose passage was never captured cannot be
                    attempted — the student has nothing to read. Rather than
                    let them guess blind, show the answer and its reasoning
                    up front and mark the item, so it still teaches. */}
                {isOrphanGap(q) && (
                  <div className="mb-4 rounded-[9px] border border-amber-300/70 bg-amber-50 p-3.5 text-[12.5px] leading-relaxed text-amber-900">
                    <p className="mb-1 font-semibold">Passage not available</p>
                    The reading passage for this question never came through from the
                    source, so there is nothing to read and nothing to eliminate.
                    <span className="mt-1 block font-medium">
                      This item is not marked — it cannot cost you a mark.
                    </span>
                    Move past it and read the answer and its explanation in the review
                    screen after you submit.
                  </div>
                )}
                <QuestionBody
                  text={q.question}
                  image={q.image}
                  passage={(q as { passage?: string }).passage}
                  passageOpen={passageOpen}
                  onTogglePassage={() => setPassageOpen((v) => !v)}
                  /* A long stem on a phone needs air between the lines and a
                   * slightly relaxed size; 15.5px at 1.75 was cramped against
                   * the rule above it. */
                  className="q-stem text-text"
                />
                {isOrphanGap(q) && (
                  <div className="mt-4 rounded-[9px] border border-line bg-bg/60 p-4">
                    <p className="label mb-1.5 text-[11px] tracking-[0.08em] text-muted">
                      {q.explanation ? "ANSWER & EXPLANATION" : "HOW TO HANDLE THIS"}
                    </p>
                    {q.explanation ? (
                      <QuestionBody text={q.explanation} className="text-[13.5px] text-muted" />
                    ) : (
                      /* The exam API withholds explanations on purpose, so a
                         student cannot read answers mid-paper. Say what they
                         can actually do instead of showing an empty box. */
                      <p className="text-[13px] leading-relaxed text-muted">
                        This item is excluded from your score on this paper — it cannot
                        cost you a mark. Read the answer and full explanation in the
                        review screen after you submit.
                      </p>
                    )}
                  </div>
                )}
                <ul className="mt-7 space-y-3">
                  {lettersFor(q).map((l) => {
                    const chosen = answers[q.id] === l;
                    return (
                      <li key={l}>
                        <button
                          onClick={() => pick(q.id, l)}
                          aria-pressed={chosen}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-[9px] border p-3.5 text-left transition-all duration-150",
                            chosen
                              ? "border-electric bg-electric/[0.07] shadow-[0_0_0_3px_rgba(8,128,79,0.10)]"
                              : "border-line hover:border-line-strong hover:bg-surface-2"
                          )}
                        >
                          <span
                            className={cn(
                              "num grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[12px] font-bold transition-all",
                              chosen
                                ? "border-electric bg-electric text-white"
                                : "border-line-strong text-muted"
                            )}
                          >
                            {l}
                          </span>
                          <span className="min-w-0 flex-1">
                            <QuestionBody
                              text={q.options[l] || ""}
                              className="text-[15px] leading-[1.6]"
                            />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <button
                    onClick={() =>
                      setMarked((m) =>
                        m.includes(q.id) ? m.filter((x) => x !== q.id) : [...m, q.id]
                      )
                    }
                    className={cn(
                      "flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                      marked.includes(q.id)
                        ? "bg-flag/10 text-flag"
                        : "text-muted hover:bg-bg-deep hover:text-text"
                    )}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {marked.includes(q.id) ? "Marked for review" : "Mark for review"}
                  </button>
                  <button
                    onClick={() =>
                      setAnswers((a) => {
                        const next = { ...a };
                        delete next[q.id];
                        return next;
                      })
                    }
                    className="text-[12.5px] text-muted hover:text-text"
                  >
                    Clear response
                  </button>
                </div>
              </>
            ) : (
              <EmptyState
                icon={<TriangleAlert className="h-5 w-5" />}
                title="No question loaded"
                description="This paper did not load correctly. Start a new one."
                action={<Button onClick={() => setPhase("setup")}>Start over</Button>}
              />
            )}
          </motion.div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => setCurrent((c) => Math.max(0, c - 1))}
              disabled={current === 0}
            >
              <ArrowLeft className="h-4 w-4" /> Previous <kbd className="ml-1.5 hidden sm:inline rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">P</kbd>
            </Button>

            {current === questions.length - 1 ? (
              <Button onClick={() => setConfirmSubmit(true)}>
                Review & submit <Send className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}>
                Next <kbd className="mr-1.5 hidden sm:inline rounded border border-white/25 bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">N</kbd> <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </div>

          {/* Shortcut legend — mirrors the on-screen strip in the real UTME
              software, where the nine keys are always visible. */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-[7px] border border-line bg-surface px-3 py-2 text-[11px] text-muted">
            <span className="font-semibold uppercase tracking-[0.06em] text-muted-warm">Keys</span>
            {([
              ["A–E", "Answer"],
              ["P", "Previous"],
              ["N", "Next"],
              ["S", "Submit"],
              ["Y", "Yes"],
              ["R", "Return"],
            ] as const).map(([key, what]) => (
              <span key={key} className="inline-flex items-center gap-1">
                <kbd className="num rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                  {key}
                </kbd>
                <span>{what}</span>
              </span>
            ))}
          </div>
        </main>

        {/* question palette */}
        <aside
          className={cn(
            "shrink-0 lg:w-[248px]",
            palette
              ? "fixed inset-0 z-40 w-full overflow-y-auto bg-bg p-4 lg:static lg:z-auto lg:w-[248px] lg:overflow-visible lg:bg-transparent lg:p-0"
              : "hidden lg:block"
          )}
        >
          <div className="lg:sticky lg:top-[76px]">
            <div className="flex items-center justify-between lg:hidden">
              <span className="label text-muted-warm">Question palette</span>
              <button onClick={() => setPalette(false)} aria-label="Close palette">
                <X className="h-5 w-5" />
              </button>
            </div>

            <Card className="mt-3 p-4 lg:mt-0">
              <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                {[
                  ["Answered", answeredCount, "bg-electric"],
                  ["Left", questions.length - answeredCount, "bg-line-strong"],
                  ["Marked", marked.length, "bg-flag"],
                ].map(([label, n, tone]) => (
                  <div key={String(label)} className="flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 rounded-full", tone as string)} />
                    <span className="text-muted">{label}</span>
                    <span className="num ml-auto font-medium">{n}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-6 gap-1.5">
                {questions.map((qq, i) => {
                  const isAnswered = Boolean(answers[qq.id]);
                  const isMarked = marked.includes(qq.id);
                  const isCurrent = i === current;
                  return (
                    <button
                      key={qq.id}
                      onClick={() => {
                        setCurrent(i);
                        setPalette(false);
                      }}
                      aria-current={isCurrent ? "true" : undefined}
                      aria-label={`Question ${i + 1}${isAnswered ? ", answered" : ""}${isMarked ? ", marked" : ""}`}
                      className={cn(
                        "num grid h-8 place-items-center rounded-[5px] border text-[11.5px] font-medium transition-all",
                        isMarked
                          ? "border-flag bg-flag text-white"
                          : isAnswered
                            ? "border-electric bg-electric text-white"
                            : "border-line bg-surface text-muted hover:border-line-strong",
                        isCurrent && "ring-2 ring-navy ring-offset-1"
                      )}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              <Button
                className="mt-4 w-full"
                size="sm"
                variant="outline"
                onClick={() => setConfirmSubmit(true)}
              >
                Submit paper
              </Button>
            </Card>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Submit this paper?"
        description="Once submitted the timer stops and your report is final. You cannot change answers afterwards."
      >
        <dl className="space-y-2.5 text-[13.5px]">
          {[
            ["Answered", `${answeredCount} of ${questions.length}`],
            ["Unanswered", String(questions.length - answeredCount)],
            ["Marked for review", String(marked.length)],
            ["Time left", formatClock(remaining)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-muted">{k}</dt>
              <dd className="num font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {questions.length - answeredCount > 0 && (
          <p className="mt-4 rounded-[7px] border border-flag/30 bg-flag/[0.07] px-3 py-2.5 text-[12.5px] text-flag">
            You still have {questions.length - answeredCount} unanswered question
            {questions.length - answeredCount === 1 ? "" : "s"}. There is no penalty for guessing.
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setConfirmSubmit(false)}>
            Keep working
          </Button>
          <Button onClick={() => submit()} loading={submitting}>
            Submit final paper
          </Button>
        </div>
      </Modal>

      {/* The calculator floats above the paper and survives question changes. */}
      {phase === "paper" && <CbtCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />}

      {/* The S key arms submission; this banner tells the candidate Y or R. */}
      {submitArmed && (
        <div className="fixed inset-x-0 bottom-0 z-[96] border-t border-flag/40 bg-flag px-4 py-3 text-center text-[13px] font-medium text-white">
          Ready to submit. Press{" "}
          <kbd className="num mx-0.5 rounded border border-white/40 bg-white/20 px-1.5 py-0.5 text-[11px] font-bold">Y</kbd>{" "}
          to confirm, or{" "}
          <kbd className="num mx-0.5 rounded border border-white/40 bg-white/20 px-1.5 py-0.5 text-[11px] font-bold">R</kbd>{" "}
          to return to the paper.
        </div>
      )}
    </div>
  );
}
