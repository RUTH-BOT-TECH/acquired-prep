import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  ChevronRight,
  Download,
  Search,
  X,
} from "lucide-react";
import { Button, Card, EmptyState, Input, Pill, Progress, Select, Skeleton, useToast } from "@/lib/ui";
import { PublicShell } from "@/components/layout/PublicShell";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/lib/router";
import { bank, type ApiQuestion, type SubjectInfo } from "@/lib/api";
import { renderQuestionText } from "@/lib/mathrender";
import { PaywallCard } from "@/components/PaywallCard";
import { cn } from "@/utils/cn";

const LETTERS = ["A", "B", "C", "D"] as const;

function Figure({ image }: { image?: string | null }) {
  if (!image) return null;
  return (
    <figure className="q-figure mt-3">
      <img
        src={image}
        alt="Diagram for this question"
        loading="lazy"
        className="max-h-[300px] w-auto rounded-[8px] border border-line bg-white object-contain p-2"
      />
    </figure>
  );
}

function QuestionCard({
  q,
  index,
  locked,
  onGraded,
}: {
  q: ApiQuestion;
  index: number;
  locked: "capped" | "anonymous" | null;
  /** Fires once per question with whether the first pick was right. */
  onGraded?: (correct: boolean) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // The server withholds the key once the daily allowance is spent, so a
  // question with no answer is the signal to show the paywall — not an error.
  const capped = !q.answer;
  const html = useMemo(() => renderQuestionText(q.question), [q.question]);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="num text-[11.5px] text-muted">Q{String(index + 1).padStart(3, "0")}</span>
          <Pill tone="neutral">{q.subject}</Pill>
          {q.year && <Pill tone="neutral">{q.year}</Pill>}
          {q.topic && q.topic !== "General" && <Pill tone="green">{q.topic}</Pill>}
        </div>
        <span className="num text-[11px] text-muted">{q.id}</span>
      </div>

      <div className="px-4 py-4">
        <div
          className="q-stem text-text"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <Figure image={q.image} />

        <ul className="mt-5 space-y-2">
          {LETTERS.map((l) => {
            const text = q.options?.[l] || "";
            const isKey = revealed && q.answer === l;
            const isWrongPick = revealed && picked === l && q.answer !== l;
            return (
              <li key={l}>
                <button
                  onClick={() => {
                    if (picked === null && !capped) onGraded?.(l === q.answer);
                    setPicked(l);
                  }}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-[8px] border px-3.5 py-2.5 text-left text-[14.5px] leading-[1.6] transition-all",
                    isKey
                      ? "border-correct/45 bg-correct/[0.08]"
                      : isWrongPick
                        ? "border-wrong/40 bg-wrong/[0.06]"
                        : picked === l
                          ? "border-electric/50 bg-electric/[0.05]"
                          : "border-line hover:border-line-strong hover:bg-surface-2"
                  )}
                >
                  <span
                    className={cn(
                      "num mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                      isKey
                        ? "border-correct bg-correct text-white"
                        : isWrongPick
                          ? "border-wrong bg-wrong text-white"
                          : "border-line-strong text-muted"
                    )}
                  >
                    {l}
                  </span>
                  <span
                    className="min-w-0 flex-1 [&_.frac]:inline-flex"
                    dangerouslySetInnerHTML={{ __html: renderQuestionText(text) }}
                  />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-3.5 flex items-center justify-between gap-3">
          {capped ? (
            <span className="text-[12.5px] font-medium text-muted">
              {locked === "anonymous"
                ? "Sign in to unlock the answer"
                : "Answer locked — your 5 free questions are used"}
            </span>
          ) : (
            <button
              onClick={() => setRevealed((v) => !v)}
              className="text-[12.5px] font-medium text-electric hover:underline"
            >
              {revealed ? "Hide answer" : "Show answer & explanation"}
            </button>
          )}
          {revealed && q.answer && (
            <Pill tone="green">Key: {q.answer}</Pill>
          )}
        </div>

        {revealed && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mt-3 overflow-hidden rounded-[7px] border border-line bg-surface-2 px-3.5 py-3"
          >
            <span className="label text-electric">Explanation</span>
            <div
              className="mt-1.5 text-[13px] leading-relaxed text-muted"
              dangerouslySetInnerHTML={{
                __html: renderQuestionText(q.explanation || "No explanation recorded for this question."),
              }}
            />
            <Figure image={q.answer_image} />
          </motion.div>
        )}
      </div>
    </Card>
  );
}

function BankInner({ offlineHint }: { offlineHint?: boolean }) {
  const toast = useToast();
  const { navigate } = useRouter();

  const [catalogue, setCatalogue] = useState<SubjectInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);

  const [subject, setSubject] = useState<string>("Physics");
  const [year, setYear] = useState<string>("");
  const [years, setYears] = useState<string[]>([]);
  const [q, setQ] = useState<ApiQuestion | null>(null);
  const [loadingQ, setLoadingQ] = useState(false);
  const [history, setHistory] = useState<ApiQuestion[]>([]);
  // Why the key was withheld, straight from the server:
  //   "capped"    — signed in, five free questions spent: show the price.
  //   "anonymous" — no account: show why an account is needed, never a bill,
  //                 because they have not used up anything.
  //   null        — the key came back; practice as normal.
  const [locked, setLocked] = useState<"capped" | "anonymous" | null>(null);
  const [query, setQuery] = useState("");
  /* Topics. myschool lets a candidate revise one syllabus area at a time; ours
   * only offered subject + year, so revising photosynthesis meant reading 598
   * Biology questions. */
  const [topics, setTopics] = useState<{ name: string; questions: number }[]>([]);
  /* A practice session you cannot end is not a practice session. myschool lets
   * a candidate finish and see a score; ours only offered "next question",
   * forever, with no record of how you did. */
  const [session, setSession] = useState<{ answered: number; correct: number }>({
    answered: 0,
    correct: 0,
  });
  const [topic, setTopic] = useState<string>("");
  /* Exam body and set text. Both have been on every row since the first
   * harvest and neither was reachable from here: a WAEC candidate could not
   * ask for WAEC, and the 126 Questions on Wounds to Wings were mixed in with
   * 7,338 other English rows. The lists are built from live counts, so a
   * subject with no WAEC questions simply does not offer the chip. */
  const [exam, setExam] = useState<string>("");
  const [exams, setExams] = useState<{ exam: string; questions: number }[]>([]);
  /* Seeded from the URL. The set-text page links here with
   * ?subject=English&novel=Wounds%20to%20Wings — without reading it, "Practise
   * all 126 questions" opened Physics and said nothing. */
  const initial = useMemo(() => {
    const qs = new URLSearchParams(window.location.search);
    return {
      subject: qs.get("subject") || "",
      exam: qs.get("exam") || "",
      novel: qs.get("novel") || "",
      chapter: qs.get("chapter") ? Number(qs.get("chapter")) : null,
    };
    // read once, on mount — the bank is then driven by its own controls
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [novel, setNovel] = useState<string>(initial.novel);
  const [novels, setNovels] = useState<{ title: string; questions: number }[]>([]);

  useEffect(() => {
    bank
      .subjects()
      .then((r) => {
        setCatalogue(r.subjects);
        setTotal(r.totalQuestions);
        const wanted = initial.subject;
        if (wanted && r.subjects.some((s) => s.name === wanted)) {
          setSubject(wanted);
        } else if (r.subjects.length && !r.subjects.some((s) => s.name === subject)) {
          setSubject(r.subjects[0].name);
        }
      })
      .catch(() => toast("Could not load the question bank.", "error"))
      .finally(() => setLoadingCatalogue(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = async (
    subj = subject,
    yr = year,
    tp = topic,
    ex = exam,
    nv = novel
  ) => {
    setLoadingQ(true);
    try {
      const res = await bank.question({
        subject: subj,
        year: yr || undefined,
        topic: tp || undefined,
        exam: ex || undefined,
        novel: nv || undefined,
        answer: true,
        random: true,
      });
      setQ(res.question);
      setLocked(res.locked ?? (res.question.answer ? null : "capped"));
      setHistory((h) => [res.question, ...h].slice(0, 6));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not fetch a question.", "error");
    } finally {
      setLoadingQ(false);
    }
  };

  useEffect(() => {
    bank.years(subject).then((r) => setYears(r.years || [])).catch(() => setYears([]));
    bank
      .topics(subject)
      .then((r) => setTopics(r.topics || []))
      .catch(() => setTopics([]));
    bank
      .exams(subject)
      .then((r) => setExams((r.exams || []).map((e) => ({ exam: e.exam, questions: e.questions }))))
      .catch(() => setExams([]));
    bank
      .novels(subject)
      .then((r) => setNovels((r.novels || []).map((n) => ({ title: n.title, questions: n.questions }))))
      .catch(() => setNovels([]));
    setYear("");
    setTopic("");
    setExam(initial.exam || "");
    /* Keep the text from the URL through the first catalogue load; a student
     * who lands on ?novel=... should not see the chip flash off. */
    setNovel((current) => current || initial.novel);
    setSession({ answered: 0, correct: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject]);

  useEffect(() => {
    draw(subject, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject]);

  const filtered = catalogue.filter((s) =>
    s.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  const chosen = catalogue.find((s) => s.name === subject);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,270px)_minmax(0,1fr)]">
      {/* subjects rail */}
      <aside className="min-w-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a subject"
            className="pl-9"
          />
        </div>

        <div className="mt-3 max-h-[520px] space-y-0.5 overflow-y-auto pr-1 thin-scroll">
          {loadingCatalogue &&
            Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          {filtered.map((s) => {
            const on = s.name === subject;
            return (
              <button
                key={s.name}
                onClick={() => setSubject(s.name)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left transition-colors",
                  on ? "bg-electric text-white" : "hover:bg-bg-deep"
                )}
              >
                <span className="text-[15px] leading-none">{s.emoji}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{s.name}</span>
                {on && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/70" />}
              </button>
            );
          })}
        </div>

        <Card className="mt-4 p-4">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-electric" />
            <span className="text-[13px] font-semibold">Study offline</span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            Download every subject once. Works with no data.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3 w-full"
            onClick={() => navigate("/offline")}
          >
            Open offline packs
          </Button>
        </Card>
      </aside>

      {/* question panel */}
      <main className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold">
              {subject}
              {topic && <span className="ml-2 text-[13px] font-normal text-muted">· {topic}</span>}
            </h2>
            <p className="mt-1 text-[12.5px] text-muted">
              Questions across all {catalogue.length || 25} subjects, each with
              worked answers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                draw(subject, e.target.value);
              }}
              className="h-9 w-auto min-w-[120px] text-[13px]"
            >
              <option value="">All years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
            {session.answered > 0 && (
              <div className="flex items-center gap-2 rounded-[7px] border border-line bg-surface-2 px-3 py-1.5">
                <span className="label text-muted-warm">This session</span>
                <span className="num text-[12.5px] font-semibold">
                  {session.correct}/{session.answered}
                </span>
                <span className="num text-[11.5px] text-muted">
                  {Math.round((session.correct / session.answered) * 100)}%
                </span>
                <button
                  onClick={() => setSession({ answered: 0, correct: 0 })}
                  className="ml-1 text-[11px] text-muted underline-offset-2 hover:text-text hover:underline"
                >
                  reset
                </button>
              </div>
            )}
            <Button size="sm" onClick={() => draw()} loading={loadingQ}>
              Next question
            </Button>
          </div>
        </div>

        {/* ---- exam body: only rendered where more than one exists ---- */}
        {exams.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="label mr-1 text-muted-warm">Exam</span>
            <button
              onClick={() => {
                setExam("");
                draw(subject, year, topic, "", novel);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-[12px] font-medium transition-all",
                !exam
                  ? "border-electric bg-electric text-white"
                  : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
              )}
            >
              Any
            </button>
            {exams.map((e) => {
              const on = exam === e.exam;
              return (
                <button
                  key={e.exam}
                  onClick={() => {
                    setExam(e.exam);
                    draw(subject, year, topic, e.exam, novel);
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[12px] font-medium transition-all",
                    on
                      ? "border-electric bg-electric text-white"
                      : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                  )}
                >
                  {e.exam}
                  <span className={cn("num ml-1.5 text-[10.5px]", on ? "text-white/70" : "text-muted")}>
                    {e.questions.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ---- set text: the novel as a door into the same bank ---- */}
        {novels.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="label mr-1 text-muted-warm">Set text</span>
            {novels.map((n) => {
              const on = novel === n.title;
              return (
                <button
                  key={n.title}
                  onClick={() => {
                    const next = on ? "" : n.title;
                    setNovel(next);
                    draw(subject, year, topic, exam, next);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-all",
                    on
                      ? "border-flag bg-flag text-white"
                      : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                  )}
                >
                  <BookOpen className="h-3 w-3" />
                  {n.title}
                  <span className={cn("num text-[10.5px]", on ? "text-white/70" : "text-muted")}>
                    {n.questions}
                  </span>
                </button>
              );
            })}
            <button
              onClick={() => navigate("/novels")}
              className="text-[11.5px] text-electric underline-offset-2 hover:underline"
            >
              chapter summaries →
            </button>
          </div>
        )}

        {topics.length > 1 && (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="label mr-1 text-muted-warm">Topic</span>
              <button
                onClick={() => {
                  setTopic("");
                  draw(subject, year, "");
                }}
                className={cn(
                  "rounded-full border px-3 py-1 text-[12px] font-medium transition-all",
                  !topic
                    ? "border-electric bg-electric text-white"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                )}
              >
                All
              </button>
              {topics.map((t) => {
                const on = topic === t.name;
                return (
                  <button
                    key={t.name}
                    onClick={() => {
                      setTopic(t.name);
                      draw(subject, year, t.name);
                    }}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[12px] font-medium transition-all",
                      on
                        ? "border-electric bg-electric text-white"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                    )}
                  >
                    {t.name}
                    <span className={cn("num ml-1.5 text-[10.5px]", on ? "text-white/70" : "text-muted-warm")}>
                      {t.questions}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {chosen && (
          <div className="mt-4 flex items-center gap-3">
            <Progress
              value={Math.min(100, (chosen.questions / Math.max(1, total)) * 100 * 4)}
              tone="correct"
            />
            <span className="num shrink-0 text-[11.5px] text-muted">
              coverage
            </span>
          </div>
        )}

        <div className="mt-4">
          {loadingQ && !q ? (
            <Card className="space-y-3 p-5">
              <Skeleton className="h-4 w-[80%]" />
              <Skeleton className="h-4 w-[60%]" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ) : locked === "capped" ? (
            /* The allowance is spent. Show the paywall instead of a question
               whose answer would be blank — a locked key with no explanation
               reads as a bug, not a price. */
            <PaywallCard
              dailyLimit={undefined}
              onDismiss={() => {
                // "Come back tomorrow" means something only if today stops
                // asking. Clearing the card leaves the bank browsable without
                // nagging; the next draw brings it straight back.
                setLocked(null);
                setQ(null);
              }}
            />
          ) : q ? (
            <QuestionCard
              key={q.id}
              q={q}
              index={0}
              locked={locked}
              onGraded={(ok) => setSession((v) => ({
                answered: v.answered + 1,
                correct: v.correct + (ok ? 1 : 0),
              }))}
            />
          ) : (
            <EmptyState
              icon={<BookOpenCheck className="h-5 w-5" />}
              title="No questions here yet"
              description="This subject has no items in the bank yet. Try another subject."
              action={<Button onClick={() => draw()}>Try again</Button>}
            />
          )}
        </div>

        {history.length > 1 && (
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold">Recently served</h3>
              <button
                onClick={() => setHistory([])}
                className="flex items-center gap-1 text-[12px] text-muted hover:text-text"
              >
                <X className="h-3 w-3" /> Clear
              </button>
            </div>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-[9px] border border-line bg-surface">
              {history.slice(1).map((h) => (
                <li key={h.id}>
                  <button
                    onClick={() => setQ(h)}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="num shrink-0 text-[11px] text-muted">
                      {h.year || "—"}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px]">
                      {h.question.replace(/<[^>]+>/g, "").slice(0, 90)}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {offlineHint && (
          <div className="mt-6 rounded-[9px] border border-flag/30 bg-flag/[0.07] px-4 py-3 text-[12.5px] text-flag">
            You opened the offline page. Download the pack for a subject to study with no connection.
          </div>
        )}
      </main>
    </div>
  );
}

export default function Bank({ offline = false }: { offline?: boolean }) {
  const { user, ready } = useAuth();
  const { navigate } = useRouter();

  // signed-in students get the app chrome; visitors get the public shell
  const content = (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="display text-[clamp(1.5rem,3vw,2rem)]">Past questions</h1>
          <p className="mt-1 text-[13px] text-muted">
            Every question carries its answer and the reasoning behind it.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate("/exams")}>
          Sit a timed paper <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
      <BankInner offlineHint={offline} />
    </>
  );

  if (ready && user) {
    return (
      <AppShell title="Past questions" subtitle="Browse the bank, then drill a timed paper." chromeless>
        <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-2 sm:px-6 lg:px-8">{content}</div>
      </AppShell>
    );
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">{content}</div>
    </PublicShell>
  );
}
