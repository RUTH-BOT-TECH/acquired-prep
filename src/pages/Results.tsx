import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, EmptyState, Pill, Progress, Tabs, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { mock as mockApi, social as socialApi } from "@/lib/api";
import { cn } from "@/utils/cn";

/* ------------------------------------------------------------ shapes */

type MockRow = {
  id: string;
  subject: string;
  total: number;
  correct: number;
  score: number;
  percent: number;
  durationSec: number;
  startedAt: string;
  finishedAt: string | null;
};

type SubjectRow = { subject: string; answered: number; correct: number; percent: number };

type Progress = {
  summary?: {
    answered: number;
    correct: number;
    wrong: number;
    accuracy: number;
    subjectsPracticed: number;
    rank: number;
    totalPlayers: number;
  };
  perSubject?: SubjectRow[];
  last7Days?: Array<{ date: string; answered: number; correct: number }>;
  insights?: {
    strongestSubject?: string | null;
    weakestSubject?: string | null;
    advice?: string;
  };
  exam?: { daysLeft: number; date: string };
};

/* ------------------------------------------------------------ score arc */

function ScoreGauge({ percent, score }: { percent: number; score: number }) {
  const r = 78;
  const c = Math.PI * r;
  return (
    <div className="relative w-full max-w-[260px]">
      <svg viewBox="0 0 200 118" className="w-full" role="img" aria-label={`Score ${score} of 400`}>
        <path
          d={`M 22 104 A ${r} ${r} 0 0 1 178 104`}
          fill="none"
          stroke="currentColor"
          className="text-line"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <motion.path
          d={`M 22 104 A ${r} ${r} 0 0 1 178 104`}
          fill="none"
          stroke="#08804F"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * Math.min(100, percent)) / 100 }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
        {[0, 25, 50, 75, 100].map((t) => {
          const ang = Math.PI * (1 - t / 100);
          const x1 = 100 + Math.cos(ang) * (r + 10);
          const y1 = 104 - Math.sin(ang) * (r + 10);
          const x2 = 100 + Math.cos(ang) * (r + 15);
          const y2 = 104 - Math.sin(ang) * (r + 15);
          return <line key={t} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#D3D0C6" strokeWidth="1.5" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <p className="num text-[40px] font-medium leading-none tracking-[-0.03em]">{score}</p>
        <p className="label mt-1.5 text-muted-warm">out of 400</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ trend */

function Trend({ points }: { points: Array<{ label: string; score: number }> }) {
  if (points.length < 2) return null;
  const max = 400;
  const w = 100;
  const h = 34;
  const step = w / (points.length - 1);
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${(i * step).toFixed(2)} ${(h - (p.score / max) * h).toFixed(2)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={path} fill="none" stroke="#0A8A56" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/* ------------------------------------------------------------ page */

export default function Results() {
  const { navigate } = useRouter();
  const toast = useToast();
  const { user, ready } = useAuth();

  const [tab, setTab] = useState<"overview" | "attempts" | "review">("overview");
  const [loading, setLoading] = useState(true);
  const [mocks, setMocks] = useState<MockRow[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [review, setReview] = useState<
    Array<{
      id: string;
      question: string;
      options: Record<string, string>;
      answer: string;
      given: string | null;
      explanation: string;
      subject: string;
      year?: string | null;
    }>
  >([]);
  const [reviewLoading, setReviewLoading] = useState(false);

  useEffect(() => {
    if (!ready || !user) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [h, p] = await Promise.all([
          mockApi.history(20).catch(() => ({ ok: true, mocks: [] as MockRow[] })),
          socialApi.progress().catch(() => ({ ok: true } as Progress)),
        ]);
        if (!alive) return;
        setMocks(h.mocks || []);
        setProgress(p as Progress);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ready, user]);

  /* the freshest paper — what the summary card talks about */
  const latest = mocks[0] ?? null;
  const summary = progress?.summary;

  const best = useMemo(() => {
    if (!mocks.length) return null;
    return mocks.reduce((a, b) => (b.score > a.score ? b : a));
  }, [mocks]);

  const first = mocks.length ? mocks[mocks.length - 1] : null;
  const delta =
    latest && first && mocks.length > 1 ? latest.score - first.score : latest ? latest.score : 0;

  const shownScore = latest ? Math.round((latest.correct / Math.max(1, latest.total)) * 400) : 0;
  const shownPercent = latest ? Math.round((latest.correct / Math.max(1, latest.total)) * 100) : 0;

  const trendPoints = useMemo(
    () =>
      [...mocks]
        .reverse()
        .slice(-10)
        .map((m, i) => ({ label: i === 0 ? "First" : `#${i + 1}`, score: m.score })),
    [mocks]
  );

  const subjects = progress?.perSubject ?? [];
  const strongest = progress?.insights?.strongestSubject;
  const weakest = progress?.insights?.weakestSubject;

  async function loadReview(mockId: string) {
    setReviewLoading(true);
    try {
      const res = await fetch(`/mock/${mockId}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("This paper no longer keeps its answer sheet.");
      const data = await res.json();
      setReview(data.review || []);
      setTab("review");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setReviewLoading(false);
    }
  }

  function exportCsv() {
    if (!mocks.length) {
      toast("Nothing to export yet — sit your first mock.", "info");
      return;
    }
    const rows = [
      ["Paper", "Date", "Subject", "Questions", "Correct", "Percent", "JAMB /400", "Minutes"],
      ...[...mocks].reverse().map((m) => [
        m.id,
        new Date(m.startedAt).toISOString().slice(0, 10),
        m.subject,
        String(m.total),
        String(m.correct),
        String(m.percent),
        String(m.score),
        String(Math.round((m.durationSec || 0) / 60)),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `acquired-prep-results-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Results exported as CSV.", "success");
  }

  const empty = !loading && mocks.length === 0;

  return (
    <AppShell
      title="Results & performance"
      subtitle="Every submission produces a report: subject accuracy, pace, and how far you have moved since your first attempt."
      actions={
        <>
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            Export
          </Button>
          <Button onClick={() => navigate("/exams")}>
            <RefreshCw className="h-4 w-4" />
            Sit another mock
          </Button>
        </>
      }
    >
      {loading && (
        <div className="mb-5 h-[54px] animate-pulse rounded-[10px] border border-line bg-surface-2" />
      )}

      {empty && (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No papers yet"
          description="Your first mock is the baseline — everything after it shows movement. Forty questions, eighty minutes, real JAMB marking."
          action={
            <Button onClick={() => navigate("/exams")}>
              Sit your first mock
              <ArrowRight className="h-4 w-4" />
            </Button>
          }
        />
      )}

      {!empty && !loading && (
        <>
          <Tabs
            layoutId="results-tabs"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "attempts", label: "Previous attempts", count: mocks.length },
              { id: "review", label: "Answer review" },
            ]}
          />

          {tab === "overview" && (
            <div className="mt-6 space-y-4">
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="relative overflow-hidden p-6 lg:col-span-2">
                  <div className="flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <span className="label text-muted-warm">
                        {latest
                          ? `Latest paper · ${new Date(latest.startedAt).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                            })}`
                          : "No paper yet"}
                      </span>
                      <div className="mt-4 flex items-end gap-4">
                        <p className="num text-[clamp(3rem,8vw,4.6rem)] font-medium leading-[0.85] tracking-[-0.04em]">
                          {shownScore}
                        </p>
                        <div className="pb-1.5">
                          <p className="label text-muted-warm">JAMB scale</p>
                          <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium">
                            {delta > 0 ? (
                              <>
                                <TrendingUp className="h-4 w-4 text-correct" />
                                <span className="num text-correct">+{delta}</span>
                              </>
                            ) : delta < 0 ? (
                              <>
                                <TrendingDown className="h-4 w-4 text-wrong" />
                                <span className="num text-wrong">{delta}</span>
                              </>
                            ) : (
                              <span className="text-muted">baseline</span>
                            )}
                            <span className="text-muted">vs first</span>
                          </p>
                        </div>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[12.5px]">
                        <span className="text-muted">
                          Accuracy <b className="num text-text">{summary?.accuracy ?? shownPercent}%</b>
                        </span>
                        <span className="text-muted">
                          Answered <b className="num text-text">{summary?.answered ?? 0}</b>
                        </span>
                        <span className="text-muted">
                          Rank{" "}
                          <b className="num text-text">
                            {summary?.rank ? `#${summary.rank} of ${summary.totalPlayers}` : "—"}
                          </b>
                        </span>
                      </div>
                    </div>
                    <div className="mx-auto w-full max-w-[260px] shrink-0 sm:mx-0">
                      <ScoreGauge percent={shownPercent} score={shownScore} />
                    </div>
                  </div>
                  {trendPoints.length > 1 && (
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="label mb-1 text-muted-warm">Score movement</p>
                      <Trend points={trendPoints} />
                    </div>
                  )}
                </Card>

                <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
                  <Card className="p-5">
                    <p className="label text-muted-warm">Best paper</p>
                    <p className="num mt-2 text-[28px] font-medium leading-none">{best?.score ?? "—"}</p>
                    <p className="mt-1.5 text-[12px] text-muted">
                      {best
                        ? `${best.correct}/${best.total} correct · ${new Date(best.startedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}`
                        : "Sit a paper to set a mark"}
                    </p>
                  </Card>
                  <Card className="p-5">
                    <p className="label text-muted-warm">Papers sat</p>
                    <p className="num mt-2 text-[28px] font-medium leading-none">{mocks.length}</p>
                    <p className="mt-1.5 text-[12px] text-muted">
                      {progress?.exam ? `${progress.exam.daysLeft} days to UTME` : "Keep the streak going"}
                    </p>
                  </Card>
                </div>
              </div>

              <Card className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold">Subject accuracy</h2>
                  {strongest && weakest && (
                    <p className="hidden text-[12px] text-muted sm:block">
                      Strongest <b className="text-text">{strongest}</b> · weakest{" "}
                      <b className="text-text">{weakest}</b>
                    </p>
                  )}
                </div>
                {subjects.length === 0 ? (
                  <p className="mt-3 text-[13px] text-muted">
                    Answer questions in the bank or sit a paper and this fills in per subject.
                  </p>
                ) : (
                  <ul className="mt-5 space-y-4">
                    {subjects
                      .slice()
                      .sort((a, b) => b.answered - a.answered)
                      .map((s) => (
                        <li key={s.subject}>
                          <div className="mb-1.5 flex items-baseline justify-between gap-3">
                            <span className="truncate text-[13.5px] font-medium">{s.subject}</span>
                            <span className="num shrink-0 text-[12px] text-muted">
                              {s.correct}/{s.answered} · {s.percent}%
                            </span>
                          </div>
                          <Progress value={s.percent} />
                        </li>
                      ))}
                  </ul>
                )}
                {progress?.insights?.advice && (
                  <p className="mt-5 rounded-[8px] border border-line bg-surface-2 px-3.5 py-3 text-[12.5px] text-muted">
                    {progress.insights.advice}
                  </p>
                )}
              </Card>
            </div>
          )}

          {tab === "attempts" && (
            <Card className="mt-6 overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-2">
                      {["Date", "Subject", "Score", "Accuracy", "Pace", ""].map((h) => (
                        <th key={h} className="label px-4 py-3 text-muted-warm">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {mocks.map((m) => {
                      const score = Math.round((m.correct / Math.max(1, m.total)) * 400);
                      const pace = m.total ? Math.round((m.durationSec || 0) / m.total) : 0;
                      return (
                        <tr key={m.id} className="border-b border-line last:border-0 hover:bg-surface-2/60">
                          <td className="whitespace-nowrap px-4 py-3.5 text-muted">
                            {new Date(m.startedAt).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </td>
                          <td className="max-w-[220px] truncate px-4 py-3.5 font-medium">{m.subject}</td>
                          <td className="px-4 py-3.5">
                            <span className="num font-medium">{score}</span>
                            <span className="num text-muted"> /400</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <Pill tone={m.percent >= 60 ? "green" : m.percent >= 45 ? "amber" : "red"}>
                              {m.correct}/{m.total} · {m.percent}%
                            </Pill>
                          </td>
                          <td className="num whitespace-nowrap px-4 py-3.5 text-muted">{pace}s / Q</td>
                          <td className="px-4 py-3.5 text-right">
                            <Button size="sm" variant="ghost" onClick={() => loadReview(m.id)}>
                              Review <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === "review" && (
            <div className="mt-6 space-y-3">
              {reviewLoading && (
                <p className="text-[13px] text-muted">Opening your answer sheet…</p>
              )}
              {!reviewLoading && review.length === 0 && (
                <Card className="p-8 text-center">
                  <p className="text-[14px] font-medium">Pick a paper to review</p>
                  <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] text-muted">
                    Open <b>Previous attempts</b> and press Review on any paper — you will see
                    every question, what you picked, the correct answer and the explanation.
                  </p>
                  <Button className="mt-4" variant="outline" onClick={() => setTab("attempts")}>
                    Go to attempts
                  </Button>
                </Card>
              )}
              {!reviewLoading &&
                review.map((r, i) => {
                  const got = r.given;
                  const ok = got === r.answer;
                  return (
                    <Card key={r.id} className="p-5">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="num label text-muted-warm">Q{i + 1}</span>
                        <Pill tone={ok ? "green" : got ? "red" : "neutral"}>
                          {ok ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Correct
                            </>
                          ) : got ? (
                            "Wrong"
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Skipped
                            </>
                          )}
                        </Pill>
                        <span className="text-[11.5px] text-muted">
                          {r.subject}
                          {r.year ? ` · ${r.year}` : ""}
                        </span>
                      </div>
                      <p className="text-[14px] leading-relaxed">{r.question}</p>
                      <ul className="mt-3 space-y-1.5">
                        {(["A", "B", "C", "D"] as const).map((L) => {
                          const text = r.options?.[L];
                          if (!text) return null;
                          const isKey = L === r.answer;
                          const isMine = L === got;
                          return (
                            <li
                              key={L}
                              className={cn(
                                "flex items-start gap-2.5 rounded-[8px] border px-3 py-2 text-[13px]",
                                isKey
                                  ? "border-correct/40 bg-correct/[0.07]"
                                  : isMine
                                    ? "border-wrong/40 bg-wrong/[0.06]"
                                    : "border-line"
                              )}
                            >
                              <span className="num mt-px shrink-0 font-medium">{L}</span>
                              <span className="min-w-0 flex-1">{text}</span>
                              {isKey && <span className="label shrink-0 text-correct">Answer</span>}
                              {isMine && !isKey && <span className="label shrink-0 text-wrong">You</span>}
                            </li>
                          );
                        })}
                      </ul>
                      {r.explanation && (
                        <p className="mt-3 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted">
                          <b className="text-text">Why: </b>
                          {r.explanation}
                        </p>
                      )}
                    </Card>
                  );
                })}
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
