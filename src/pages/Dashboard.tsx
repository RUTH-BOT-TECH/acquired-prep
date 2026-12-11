import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  Flame,
  Play,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, EmptyState, Pill, Progress, Skeleton } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { bank, mock as mockApi, social } from "@/lib/api";
import { cn } from "@/utils/cn";

type ProgressRes = {
  summary: {
    answered: number;
    correct: number;
    wrong: number;
    accuracy: number;
    subjectsPracticed: number;
    rank: number | null;
    totalPlayers: number;
  };
  perSubject: Array<{
    subject: string;
    answered: number;
    correct: number;
    accuracy: number;
    verdict: "strong" | "improving" | "needs work" | "not started";
  }>;
  last7Days: Array<{ date: string; answered: number; correct: number }>;
  insights: { strongestSubject: string | null; weakestSubject: string | null; advice: string };
  exam: { daysLeft: number; date: string };
};

type MockRow = {
  id: string;
  subject: string;
  total: number;
  correct: number;
  score: number;
  percent: number;
  startedAt: string;
  finishedAt: string | null;
};

/* ------------------------------------------------------------- score spark */

function Sparkline({ days }: { days: Array<{ date: string; answered: number; correct: number }> }) {
  const w = 300;
  const h = 64;
  const max = Math.max(1, ...days.map((d) => d.answered));
  const pts = days.map((d, i) => {
    const x = (i / Math.max(1, days.length - 1)) * w;
    const y = h - (d.correct / max) * (h - 8) - 4;
    return `${x},${y}`;
  });

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#08804F" stopOpacity={0.22} />
          <stop offset="100%" stopColor="#08804F" stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts.join(" ")} ${w},${h}`} fill="url(#spark-fill)" />
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="#08804F"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* --------------------------------------------------------------- stat card */

function Stat({
  label,
  value,
  sub,
  icon: Icon,
  i,
}: {
  label: string;
  value: string;
  sub: string;
  icon: typeof Target;
  i: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <span className="label text-muted-warm">{label}</span>
          <Icon className="h-3.5 w-3.5 text-electric" />
        </div>
        <p className="num mt-2.5 text-[26px] font-medium leading-none tracking-[-0.02em]">{value}</p>
        <p className="mt-1.5 text-[11.5px] text-muted">{sub}</p>
      </Card>
    </motion.div>
  );
}

export default function Dashboard() {
  const { navigate } = useRouter();
  const { user } = useAuth();

  const [progress, setProgress] = useState<ProgressRes | null>(null);
  const [mocks, setMocks] = useState<MockRow[]>([]);
  const [bankStats, setBankStats] = useState<{ total: number; subjects: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      social.progress(),
      mockApi.history(6),
      bank.subjects(),
    ]).then(([p, m, b]) => {
      if (!alive) return;
      if (p.status === "fulfilled") setProgress(p.value as unknown as ProgressRes);
      if (m.status === "fulfilled") setMocks((m.value.mocks as MockRow[]) || []);
      if (b.status === "fulfilled")
        setBankStats({ total: b.value.totalQuestions, subjects: b.value.totalSubjects });
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const s = progress?.summary;
  const daysLeft = progress?.exam?.daysLeft ?? 0;
  const firstName = (user?.name || "candidate").split(" ")[0];

  const recentAvg = useMemo(() => {
    const done = mocks.filter((m) => m.finishedAt);
    if (!done.length) return null;
    return Math.round(done.reduce((a, m) => a + m.percent, 0) / done.length);
  }, [mocks]);

  return (
    <AppShell
      title={`Good day, ${firstName}.`}
      subtitle={
        daysLeft > 0
          ? `${daysLeft} days to UTME. ${(bankStats?.total || 7116).toLocaleString()} questions are waiting.`
          : "Your question bank is ready. Start with a timed paper."
      }
      actions={
        <>
          <Button variant="outline" onClick={() => navigate("/results")}>
            My results
          </Button>
          <Button onClick={() => navigate("/exams")}>
            Start a mock <ArrowRight className="h-4 w-4" />
          </Button>
        </>
      }
    >
      {/* welcome band */}
      <div className="relative overflow-hidden rounded-[12px] bg-navy p-5 text-[#f7f7f7] sm:p-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.1]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0 27px, #f7f7f7 27px 28px)",
          }}
          aria-hidden="true"
        />
        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-8">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Pill tone="onband">JAMB UTME 2027 · {progress?.exam?.date || "17 April"}</Pill>
              {user?.premium && <Pill tone="onband">✓ Premium</Pill>}
            </div>
            <p className="display mt-4 text-[clamp(1.4rem,2.8vw,2rem)] font-semibold">
              {s && s.answered > 0
                ? `${s.answered.toLocaleString()} answered. ${s.accuracy}% accuracy. Keep the streak.`
                : "Twelve minutes today beats three hours you keep postponing."}
            </p>

            <div className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
              {[
                { k: "Streak", v: `${user?.streak ?? 0} days`, icon: Flame },
                { k: "Points", v: String(user?.score ?? 0), icon: Trophy },
                {
                  k: "Rank",
                  v: s?.rank ? `#${s.rank}` : "—",
                  icon: TrendingUp,
                },
              ].map((m) => (
                <span key={m.k} className="flex items-center gap-2">
                  <m.icon className="h-3.5 w-3.5 text-lume" />
                  <span className="text-[13px] text-white/60">{m.k}</span>
                  <span className="num text-[13px] font-medium text-white">{m.v}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-2.5">
            <button
              onClick={() => navigate("/exams")}
              className="flex items-center gap-3 rounded-[9px] border border-white/15 bg-white/[0.06] px-4 py-3 text-left transition-colors hover:bg-white/[0.11]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-lume/20 text-lume">
                <Play className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">Sit a CBT paper</span>
                <span className="num block text-[11.5px] text-white/55">
                  timed · real past questions
                </span>
              </span>
            </button>
            <button
              onClick={() => navigate("/bank")}
              className="flex items-center gap-3 rounded-[9px] border border-white/15 bg-white/[0.06] px-4 py-3 text-left transition-colors hover:bg-white/[0.11]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-lume/20 text-lume">
                <BookOpenCheck className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">Browse the bank</span>
                <span className="num block text-[11.5px] text-white/55">
                  {(bankStats?.total || 7116).toLocaleString()} questions · {bankStats?.subjects || 25} subjects
                </span>
              </span>
            </button>
            <button
              onClick={() => navigate("/leaderboard")}
              className="flex items-center gap-3 rounded-[9px] border border-white/15 bg-white/[0.06] px-4 py-3 text-left transition-colors hover:bg-white/[0.11]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-lume/20 text-lume">
                <Zap className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">Climb the leaderboard</span>
                <span className="block text-[11.5px] text-white/55">
                  +10 per correct answer
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[110px] w-full" />)
        ) : (
          <>
            <Stat
              label="Answered"
              value={(s?.answered || 0).toLocaleString()}
              sub={`${s?.correct || 0} correct`}
              icon={BookOpenCheck}
              i={0}
            />
            <Stat
              label="Accuracy"
              value={`${s?.accuracy || 0}%`}
              sub={s && s.answered > 0 ? `${s.wrong} wrong` : "no answers yet"}
              icon={Target}
              i={1}
            />
            <Stat
              label="Mock average"
              value={recentAvg != null ? `${recentAvg}%` : "—"}
              sub={`${mocks.filter((m) => m.finishedAt).length} papers sat`}
              icon={TrendingUp}
              i={2}
            />
            <Stat
              label="Streak"
              value={`${user?.streak ?? 0}d`}
              sub={user?.premium ? "premium · no daily cap" : "free · 20 a day"}
              icon={Flame}
              i={3}
            />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* last 7 days */}
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold">Last 7 days</h2>
              <p className="mt-0.5 text-[12px] text-muted">Correct answers per day</p>
            </div>
            <Pill tone="neutral">
              {progress?.last7Days?.reduce((a, d) => a + d.correct, 0) || 0} correct
            </Pill>
          </div>
          <div className="mt-3">
            {progress?.last7Days ? (
              <Sparkline days={progress.last7Days} />
            ) : (
              <Skeleton className="h-16 w-full" />
            )}
          </div>
          <div className="mt-1 flex justify-between">
            {(progress?.last7Days || []).map((d) => (
              <span key={d.date} className="num text-[10px] text-muted">
                {d.date.slice(8, 10)}
              </span>
            ))}
          </div>

          {progress?.insights?.advice && (
            <p className="mt-4 rounded-[7px] border border-line bg-surface-2 px-3 py-2.5 text-[12.5px] leading-relaxed text-muted">
              {progress.insights.advice}
            </p>
          )}
        </Card>

        {/* subject strength */}
        <Card className="p-5">
          <h2 className="text-[14px] font-semibold">Subject strength</h2>
          {!progress?.perSubject?.length ? (
            <div className="mt-4">
              <EmptyState
                icon={<Target className="h-5 w-5" />}
                title="Nothing measured yet"
                description="Answer a few questions and your strongest and weakest subjects appear here."
                action={
                  <Button size="sm" onClick={() => navigate("/exams")}>
                    Start practising
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-3.5 space-y-3">
              {progress.perSubject.slice(0, 6).map((p) => (
                <li key={p.subject}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[12.5px] font-medium">{p.subject}</span>
                    <span className="num shrink-0 text-[11.5px] text-muted">
                      {p.correct}/{p.answered} · {p.accuracy}%
                    </span>
                  </div>
                  <Progress
                    value={p.accuracy}
                    height={5}
                    tone={p.accuracy >= 70 ? "correct" : p.accuracy >= 40 ? "flag" : "wrong"}
                    className="mt-1.5"
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* recent papers */}
      <Card className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold">Recent papers</h2>
          <button
            onClick={() => navigate("/results")}
            className="text-[12px] font-medium text-electric hover:underline"
          >
            See all
          </button>
        </div>
        {mocks.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-[13px] text-muted">
              No papers sat yet. Your first result appears here the moment you submit.
            </p>
            <Button size="sm" className="mt-3" onClick={() => navigate("/exams")}>
              Sit your first paper
            </Button>
          </div>
        ) : (
          <table className="w-full">
            <tbody className="divide-y divide-line">
              {mocks.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5">
                    <p className="text-[13px] font-medium">{m.subject || "Mixed paper"}</p>
                    <p className="num text-[11px] text-muted">
                      {m.finishedAt ? new Date(m.finishedAt).toLocaleDateString("en-NG") : "in progress"}
                    </p>
                  </td>
                  <td className="num hidden px-2 py-2.5 text-right text-[12px] text-muted sm:table-cell">
                    {m.correct}/{m.total}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span
                      className={cn(
                        "num text-[13px] font-medium",
                        m.percent >= 50 ? "text-correct" : "text-wrong"
                      )}
                    >
                      {m.score}
                      <span className="text-[10px] text-muted">/400</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </AppShell>
  );
}
