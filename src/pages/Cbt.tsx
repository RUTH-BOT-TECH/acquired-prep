import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Flag,
  Info,
  LayoutGrid,
  RotateCcw,
  ShieldAlert,
  Timer as TimerIcon,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { Button, Logo, Modal, Pill, Progress, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { EXAM_META, QUESTIONS, SUBJECTS, type Choice, type Question, type SubjectId } from "@/data/exams";
import { cn } from "@/utils/cn";

type Phase = "start" | "paper" | "done" | "review";
type Filter = "all" | SubjectId;

const LETTERS: Choice[] = ["A", "B", "C", "D"];

function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function Cbt() {
  const { navigate } = useRouter();
  const toast = useToast();
  const reduce = useReducedMotion();

  const [phase, setPhase] = useState<Phase>("start");
  const [filter, setFilter] = useState<Filter>("all");
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Choice>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [remaining, setRemaining] = useState(EXAM_META.durationSeconds);
  const [navOpen, setNavOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const submittedRef = useRef(false);

  const questions: Question[] = useMemo(
    () => (filter === "all" ? QUESTIONS : QUESTIONS.filter((q) => q.subject === filter)),
    [filter]
  );

  const question = questions[current];
  const answered = questions.filter((q) => answers[q.id]).length;
  const flagged = questions.filter((q) => marked.includes(q.id)).length;
  const unanswered = questions.length - answered;

  /* ------------------------------------------------------------ timer */
  useEffect(() => {
    if (phase !== "paper") return;
    const id = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const finish = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const correct = questions.filter((q) => answers[q.id] === q.answer).length;
    const wrong = questions.filter((q) => answers[q.id] && answers[q.id] !== q.answer).length;
    const skip = questions.length - correct - wrong;
    const attempt = {
      at: new Date().toISOString(),
      filter,
      total: questions.length,
      correct,
      wrong,
      skip,
      answers,
      elapsed: EXAM_META.durationSeconds - remaining,
    };
    try {
      window.sessionStorage.setItem("ap-last-attempt", JSON.stringify(attempt));
    } catch {
      /* storage unavailable — the report still renders from memory */
    }
    setPhase("done");
    setSubmitOpen(false);
    setNavOpen(false);
  }, [answers, filter, questions, remaining]);

  /* auto submit on expiry */
  useEffect(() => {
    if (phase === "paper" && remaining === 0) {
      toast("Time expired — your paper was submitted automatically.", "error");
      finish();
    }
  }, [remaining, phase, finish, toast]);

  /* ------------------------------------------------------- keyboard */
  useEffect(() => {
    if (phase !== "paper") return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "ArrowRight") setCurrent((c) => Math.min(questions.length - 1, c + 1));
      if (e.key === "ArrowLeft") setCurrent((c) => Math.max(0, c - 1));
      const idx = LETTERS.indexOf(e.key.toUpperCase() as Choice);
      if (idx >= 0 && question) {
        setAnswers((a) => ({ ...a, [question.id]: LETTERS[idx] }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, questions.length, question]);

  const select = (letter: Choice) => {
    if (!question) return;
    setAnswers((a) => ({ ...a, [question.id]: letter }));
  };

  const clearResponse = () => {
    if (!question) return;
    setAnswers((a) => {
      const next = { ...a };
      delete next[question.id];
      return next;
    });
  };

  const toggleMark = () => {
    if (!question) return;
    setMarked((m) =>
      m.includes(question.id) ? m.filter((x) => x !== question.id) : [...m, question.id]
    );
  };

  /* ------------------------------------------------------ start screen */
  if (phase === "start") {
    return (
      <div className="min-h-screen bg-bg">
        <header className="border-b border-line">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
            <button onClick={() => navigate("/exams")} aria-label="ACQUIRED PREP">
              <Logo />
            </button>
            <Button variant="outline" size="sm" onClick={() => navigate("/exams")}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Examination centre
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-16">
            <div>
              <div className="flex items-center gap-3">
                <span className="num text-[11px] text-electric">CBT</span>
                <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
                <span className="label text-muted-warm">{EXAM_META.code}</span>
              </div>
              <h1 className="display mt-5 text-[clamp(2rem,5vw,3.4rem)] font-semibold">
                {EXAM_META.title}
              </h1>
              <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-muted">
                {EXAM_META.instructions}
              </p>

              <div className="mt-8">
                <span className="label text-muted-warm">Choose your paper</span>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      { id: "all", name: "Mixed paper", detail: `${QUESTIONS.length} questions · all subjects` },
                      ...Object.entries(SUBJECTS).map(([id, s]) => ({
                        id,
                        name: s.name,
                        detail: `${s.total} questions · ${s.code}`,
                      })),
                    ] as { id: Filter; name: string; detail: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setFilter(opt.id)}
                      aria-pressed={filter === opt.id}
                      className={cn(
                        "flex items-center gap-3 rounded-[9px] border p-4 text-left transition-all duration-200",
                        filter === opt.id
                          ? "border-electric bg-electric/[0.06] shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
                          : "border-line bg-surface hover:border-line-strong"
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border transition-all",
                          filter === opt.id ? "border-electric bg-electric" : "border-line-strong"
                        )}
                      >
                        {filter === opt.id && <Check className="h-3 w-3 text-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[14.5px] font-medium">
                          {opt.name}
                        </span>
                        <span className="block truncate text-[12.5px] text-muted">
                          {opt.detail}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  size="lg"
                  onClick={() => {
                    submittedRef.current = false;
                    setAnswers({});
                    setMarked([]);
                    setCurrent(0);
                    setRemaining(EXAM_META.durationSeconds);
                    setPhase("paper");
                  }}
                >
                  Begin examination
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => navigate("/dashboard")}>
                  Save for later
                </Button>
              </div>
            </div>

            {/* instructions card */}
            <aside className="rounded-[12px] border border-line bg-surface p-6">
              <div className="flex items-center gap-2 border-b border-line pb-4">
                <Info className="h-4 w-4 text-electric" />
                <h2 className="text-[15px] font-semibold">Before you begin</h2>
              </div>
              <ol className="mt-4 space-y-4">
                {[
                  "The countdown starts the moment you press begin and cannot be paused.",
                  "Select one option per question. You may change an answer at any time before submitting.",
                  "Use Mark for review on anything you want to return to; flagged items stay visible in the palette.",
                  "Your paper is submitted automatically when the timer reaches zero.",
                  "Keyboard: ← → to move, A–D to select an option.",
                ].map((t, i) => (
                  <li key={i} className="flex gap-3.5">
                    <span className="num shrink-0 text-[11px] text-electric">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[13.5px] leading-relaxed text-muted">{t}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-5">
                {[
                  { k: "Questions", v: String(questions.length) },
                  { k: "Duration", v: `${Math.round(EXAM_META.durationSeconds / 60)} min` },
                  { k: "Marks", v: String(questions.length) },
                ].map((m) => (
                  <div key={m.k}>
                    <p className="label text-muted-warm">{m.k}</p>
                    <p className="num mt-1 text-[17px] font-medium">{m.v}</p>
                  </div>
                ))}
              </div>

              <p className="mt-5 rounded-[8px] border border-line bg-surface-2 p-3.5 text-[12.5px] leading-relaxed text-muted">
                Mock examination — frontend demonstration. No score is transmitted anywhere;
                your attempt is held in this browser session only.
              </p>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  /* ------------------------------------------------------ result screen */
  if (phase === "done" || phase === "review") {
    const correct = questions.filter((q) => answers[q.id] === q.answer).length;
    const wrong = questions.filter((q) => answers[q.id] && answers[q.id] !== q.answer).length;
    const skip = questions.length - correct - wrong;
    const percent = Math.round((correct / questions.length) * 100);

    const bySubject = (Object.keys(SUBJECTS) as SubjectId[])
      .map((id) => {
        const set = questions.filter((q) => q.subject === id);
        const c = set.filter((q) => answers[q.id] === q.answer).length;
        return { id, name: SUBJECTS[id].name, total: set.length, correct: c, colour: SUBJECTS[id].colour };
      })
      .filter((s) => s.total > 0);

    if (phase === "review") {
      return (
        <div className="min-h-screen bg-bg">
          <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-4 px-5 sm:px-8">
              <div className="min-w-0">
                <span className="label text-muted-warm">Answer review</span>
                <p className="truncate text-[15px] font-semibold">{EXAM_META.title}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setPhase("done")}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to report
              </Button>
            </div>
          </header>

          <main className="mx-auto max-w-[1080px] px-5 py-8 sm:px-8">
            <ul className="space-y-4">
              {questions.map((q, i) => {
                const given = answers[q.id];
                const ok = given === q.answer;
                return (
                  <li
                    key={q.id}
                    className={cn(
                      "overflow-hidden rounded-[10px] border bg-surface",
                      ok ? "border-correct/30" : "border-wrong/30"
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center justify-between gap-3 px-5 py-3",
                        ok ? "bg-correct/[0.07]" : "bg-wrong/[0.06]"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="num text-[12px] font-medium">
                          Q{String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="label text-muted-warm">{q.topic}</span>
                      </span>
                      <Pill tone={ok ? "green" : given ? "red" : "amber"}>
                        {ok ? "Correct" : given ? "Incorrect" : "Unanswered"}
                      </Pill>
                    </div>
                    <div className="px-5 py-4">
                      <p className="text-[14.5px] leading-relaxed">{q.text}</p>
                      <ul className="mt-4 space-y-2">
                        {LETTERS.map((l) => {
                          const isAnswer = l === q.answer;
                          const isGiven = l === given;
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
                              <span className="flex-1">{q.options[l]}</span>
                              {isAnswer && (
                                <span className="label shrink-0 pt-0.5 text-correct">Key</span>
                              )}
                              {isGiven && !isAnswer && (
                                <span className="label shrink-0 pt-0.5 text-wrong">Yours</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-4 rounded-[7px] border border-line bg-surface-2 px-3.5 py-3 text-[13px] leading-relaxed text-muted">
                        <span className="label mr-2 text-electric">Why</span>
                        {q.explanation}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-bg">
        <header className="border-b border-line">
          <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-4 px-5 sm:px-8">
            <button onClick={() => navigate("/dashboard")} aria-label="ACQUIRED PREP">
              <Logo />
            </button>
            <Pill tone="green">
              <Check className="h-3 w-3" /> Submitted
            </Pill>
          </div>
        </header>

        <main className="mx-auto max-w-[1080px] px-5 py-10 sm:px-8 lg:py-14">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
              <div className="relative bg-navy px-6 py-8 text-[#f7f7f7] sm:px-9">
                <div
                  className="pointer-events-none absolute inset-0 opacity-[0.1]"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(to bottom, transparent 0 27px, #f7f7f7 27px 28px)",
                  }}
                  aria-hidden="true"
                />
                <div className="relative flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <span className="label text-white/50">Examination complete</span>
                    <h1 className="display mt-3 text-[clamp(1.6rem,4vw,2.6rem)] font-semibold">
                      {EXAM_META.title}
                    </h1>
                    <p className="mt-2 text-[13.5px] text-white/60">
                      {filter === "all" ? "Mixed paper" : SUBJECTS[filter as SubjectId].name} ·{" "}
                      {questions.length} questions ·{" "}
                      <span className="num">{formatTime(EXAM_META.durationSeconds - remaining)}</span>{" "}
                      used
                    </p>
                  </div>
                  <div className="flex items-end gap-6">
                    <div>
                      <p className="label text-white/50">Score</p>
                      <p className="num text-[clamp(2.4rem,7vw,3.6rem)] font-medium leading-none">
                        {percent}
                        <span className="text-[0.45em] text-white/55">%</span>
                      </p>
                    </div>
                    <div className="border-l border-white/20 pl-6">
                      <p className="label text-white/50">Raw</p>
                      <p className="num text-[26px] font-medium leading-none">
                        {correct}
                        <span className="text-white/50">/{questions.length}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-px bg-line sm:grid-cols-3">
                {[
                  { k: "Correct", v: correct, tone: "text-correct" },
                  { k: "Incorrect", v: wrong, tone: "text-wrong" },
                  { k: "Unanswered", v: skip, tone: "text-flag" },
                ].map((s) => (
                  <div key={s.k} className="bg-surface px-6 py-5">
                    <p className="label text-muted-warm">{s.k}</p>
                    <p className={cn("num mt-2 text-[28px] font-medium leading-none", s.tone)}>
                      {s.v}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* subject breakdown */}
            <div className="mt-4 rounded-[12px] border border-line bg-surface p-5 sm:p-6">
              <h2 className="text-[16.5px] font-semibold tracking-[-0.02em]">
                Subject performance
              </h2>
              <ul className="mt-5 space-y-4">
                {bySubject.map((s) => (
                  <li key={s.id}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[14px] font-medium">{s.name}</span>
                      <span className="num text-[13px] text-muted">
                        {s.correct}/{s.total}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-deep">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: s.colour }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(s.correct / s.total) * 100}%` }}
                        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" className="flex-1" onClick={() => setPhase("review")}>
                Review answers
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setAnswers({});
                  setMarked([]);
                  setCurrent(0);
                  setRemaining(EXAM_META.durationSeconds);
                  submittedRef.current = false;
                  setPhase("paper");
                  toast("Fresh copy of the paper started.", "info");
                }}
              >
                <RotateCcw className="h-4 w-4" />
                Retake paper
              </Button>
              <Button size="lg" variant="outline" className="flex-1" onClick={() => navigate("/results")}>
                <Trophy className="h-4 w-4" />
                Full performance report
              </Button>
            </div>

            <p className="mt-6 text-center text-[12px] text-muted">
              Sample marking — this attempt is held in browser session storage only and is not
              sent to any server.
            </p>
          </motion.div>
        </main>
      </div>
    );
  }

  /* -------------------------------------------------------- paper view */
  return (
    <div className="min-h-screen bg-bg pb-24 lg:pb-0">
      {/* exam header */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:px-6">
          <button
            onClick={() => setExitOpen(true)}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] border border-line text-muted transition-colors hover:text-text"
            aria-label="Exit examination"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-[14px] font-semibold tracking-[-0.015em]">
              {EXAM_META.title}
            </p>
            <p className="num truncate text-[11.5px] text-muted">{EXAM_META.code}</p>
          </div>

          <div className="flex flex-1 items-center justify-center gap-3">
            <span className="label hidden text-muted-warm md:inline">Time left</span>
            <span
              className={cn(
                "num flex items-center gap-2 rounded-[7px] border px-3 py-1.5 text-[17px] font-medium tabular-nums transition-colors",
                remaining <= 60
                  ? "border-wrong/45 bg-wrong/10 text-wrong urgent"
                  : remaining <= 300
                    ? "border-flag/40 bg-flag/10 text-flag"
                    : "border-line bg-bg text-text"
              )}
              role="timer"
              aria-live="off"
            >
              <TimerIcon className="h-4 w-4" />
              {formatTime(remaining)}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="label hidden text-muted-warm lg:inline">
              {answered}/{questions.length} answered
            </span>
            <Button size="sm" onClick={() => setSubmitOpen(true)}>
              Submit paper
            </Button>
          </div>
        </div>
        <div className="h-[3px] w-full bg-bg-deep">
          <div
            className="h-full bg-electric transition-all duration-1000 ease-linear"
            style={{ width: `${(remaining / EXAM_META.durationSeconds) * 100}%` }}
          />
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_312px] lg:gap-8 lg:py-8">
        {/* question */}
        <main className="min-w-0">
          <AnimatePresence mode="wait">
            <motion.article
              key={question?.id}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden rounded-[12px] border border-line bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-5 py-3 sm:px-6">
                <span className="flex items-center gap-3">
                  <span className="num text-[13px] font-medium">
                    Q{String(current + 1).padStart(2, "0")}
                  </span>
                  <span className="h-3 w-px bg-line-strong" aria-hidden="true" />
                  <span className="label text-muted-warm">
                    {question ? SUBJECTS[question.subject].name : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="label text-muted-warm">{question?.topic}</span>
                  <Pill tone="neutral">1 mark</Pill>
                </span>
              </div>

              <div className="px-5 py-6 sm:px-7 sm:py-8">
                <p className="max-w-3xl text-[16.5px] leading-[1.75] tracking-[-0.005em] sm:text-[17.5px]">
                  {question?.text}
                </p>

                <ul className="mt-7 space-y-3" role="radiogroup" aria-label="Answer options">
                  {LETTERS.map((l) => {
                    const chosen = question && answers[question.id] === l;
                    return (
                      <li key={l}>
                        <button
                          role="radio"
                          aria-checked={!!chosen}
                          onClick={() => select(l)}
                          className={cn(
                            "group flex w-full items-start gap-4 rounded-[9px] border px-4 py-3.5 text-left transition-all duration-200",
                            chosen
                              ? "border-electric bg-electric/[0.055] shadow-[0_0_0_3px_rgba(37,99,235,0.1)]"
                              : "border-line bg-surface hover:border-line-strong hover:bg-surface-2"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full border text-[11px] font-bold transition-all duration-200",
                              chosen
                                ? "border-electric bg-electric text-white"
                                : "border-line-strong text-muted group-hover:border-navy/40"
                            )}
                          >
                            {chosen ? <Check className="h-3.5 w-3.5" /> : l}
                          </span>
                          <span
                            className={cn(
                              "flex-1 text-[15px] leading-relaxed",
                              chosen ? "text-text" : "text-text/90"
                            )}
                          >
                            {question?.options[l]}
                          </span>
                          <span
                            className={cn(
                              "label shrink-0 pt-1 opacity-0 transition-opacity",
                              chosen && "opacity-100 text-electric"
                            )}
                          >
                            Selected
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-6">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleMark}
                  className={cn(
                    marked.includes(question?.id ?? "") &&
                      "border-flag/50 bg-flag/10 text-flag hover:border-flag"
                  )}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {marked.includes(question?.id ?? "") ? "Marked" : "Mark for review"}
                </Button>
                <Button variant="ghost" size="sm" onClick={clearResponse}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear response
                </Button>

                <div className="ml-auto flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={current === 0}
                    onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    disabled={current === questions.length - 1}
                    onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </motion.article>
          </AnimatePresence>

          <p className="mt-4 hidden text-[12.5px] text-muted lg:block">
            Keyboard: <span className="num">←</span> <span className="num">→</span> to move
            between questions, <span className="num">A</span>–<span className="num">D</span> to
            select an option.
          </p>
        </main>

        {/* navigator */}
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-[12px] border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-semibold">Question palette</h2>
              <LayoutGrid className="h-4 w-4 text-muted" />
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {questions.map((q, i) => {
                const isCurrent = i === current;
                const isAnswered = !!answers[q.id];
                const isMarked = marked.includes(q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrent(i)}
                    aria-label={`Question ${i + 1}${isAnswered ? ", answered" : ", unanswered"}${isMarked ? ", marked for review" : ""}`}
                    aria-current={isCurrent}
                    className={cn(
                      "num relative grid aspect-square place-items-center rounded-[6px] border text-[11.5px] font-medium transition-all duration-200",
                      isCurrent
                        ? "border-navy bg-navy text-[#f7f7f7] ring-2 ring-electric ring-offset-2 ring-offset-surface"
                        : isAnswered
                          ? "border-electric/40 bg-electric/12 text-electric hover:bg-electric/20"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:bg-surface-2"
                    )}
                  >
                    {i + 1}
                    {isMarked && (
                      <span
                        className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-flag ring-2 ring-surface"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <ul className="mt-5 space-y-2 border-t border-line pt-4 text-[12px] text-muted">
              {[
                { c: "border-electric/40 bg-electric/12", t: `Answered — ${answered}` },
                { c: "border-line bg-surface", t: `Unanswered — ${unanswered}` },
                { c: "border-flag bg-flag/15", t: `Marked for review — ${flagged}` },
                { c: "border-navy bg-navy", t: "Current question" },
              ].map((l) => (
                <li key={l.t} className="flex items-center gap-2.5">
                  <span className={cn("h-3.5 w-3.5 rounded-[4px] border", l.c)} aria-hidden="true" />
                  {l.t}
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-line pt-4">
              <Progress value={(answered / questions.length) * 100} height={5} />
              <p className="mt-2 text-[12px] text-muted">
                <span className="num text-text">{answered}</span> of{" "}
                <span className="num">{questions.length}</span> answered
              </p>
            </div>

            <Button className="mt-4 w-full" onClick={() => setSubmitOpen(true)}>
              Submit paper
            </Button>
          </div>
        </aside>
      </div>

      {/* mobile bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2 px-4 py-3">
          <Button
            variant="outline"
            size="sm"
            disabled={current === 0}
            onClick={() => setCurrent((c) => Math.max(0, c - 1))}
            aria-label="Previous question"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <button
            onClick={() => setNavOpen(true)}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-[7px] border border-line bg-bg text-[13px] font-medium"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="num">
              Q {current + 1}/{questions.length}
            </span>
            <span className="label text-muted-warm">· palette</span>
          </button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleMark}
            aria-label="Mark for review"
            className={cn(marked.includes(question?.id ?? "") && "border-flag text-flag")}
          >
            <Flag className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            disabled={current === questions.length - 1}
            onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
            aria-label="Next question"
          >
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* mobile palette sheet */}
      <AnimatePresence>
        {navOpen && (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <motion.div
              className="absolute inset-0 bg-navy/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNavOpen(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-5 thin-scroll"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">Question palette</h2>
                <button
                  onClick={() => setNavOpen(false)}
                  aria-label="Close palette"
                  className="grid h-9 w-9 place-items-center rounded-[7px] border border-line"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-2">
                {questions.map((q, i) => {
                  const isAnswered = !!answers[q.id];
                  const isMarked = marked.includes(q.id);
                  return (
                    <button
                      key={q.id}
                      onClick={() => {
                        setCurrent(i);
                        setNavOpen(false);
                      }}
                      className={cn(
                        "num relative grid aspect-square place-items-center rounded-[6px] border text-[12px] font-medium",
                        i === current
                          ? "border-navy bg-navy text-[#f7f7f7] ring-2 ring-electric ring-offset-2"
                          : isAnswered
                            ? "border-electric/40 bg-electric/12 text-electric"
                            : "border-line text-muted"
                      )}
                    >
                      {i + 1}
                      {isMarked && (
                        <span
                          className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-flag"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setNavOpen(false)}>
                  Keep answering
                </Button>
                <Button className="flex-1" onClick={() => setSubmitOpen(true)}>
                  Submit paper
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* submit confirmation */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit your paper?"
        description="You cannot reopen this attempt once it is submitted."
      >
        <div className="grid grid-cols-3 gap-3">
          {[
            { k: "Answered", v: answered, c: "text-correct" },
            { k: "Unanswered", v: unanswered, c: "text-flag" },
            { k: "Marked", v: flagged, c: "text-muted" },
          ].map((s) => (
            <div key={s.k} className="rounded-[8px] border border-line bg-surface-2 p-3.5 text-center">
              <p className={cn("num text-[24px] font-medium leading-none", s.c)}>{s.v}</p>
              <p className="label mt-2 text-muted-warm">{s.k}</p>
            </div>
          ))}
        </div>

        {unanswered > 0 && (
          <p className="mt-4 flex items-start gap-2.5 rounded-[8px] border border-flag/30 bg-flag/[0.07] px-3.5 py-3 text-[13px] leading-relaxed text-flag">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {unanswered} question{unanswered > 1 ? "s are" : " is"} still unanswered. Unanswered
            items score zero — there is no penalty for guessing instead.
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setSubmitOpen(false)}>
            Keep answering
          </Button>
          <Button onClick={finish}>Submit and see my score</Button>
        </div>
      </Modal>

      {/* exit confirmation */}
      <Modal
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="Leave the examination?"
        description="Your current answers will not be scored if you leave now."
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setExitOpen(false)}>
            Stay in the paper
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setExitOpen(false);
              navigate("/exams");
            }}
          >
            Leave and discard
          </Button>
        </div>
      </Modal>
    </div>
  );
}
