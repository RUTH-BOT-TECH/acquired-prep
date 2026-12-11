import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gift,
  MonitorPlay,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { Button, Card, Pill } from "@/lib/ui";
import { Logo } from "@/lib/ui";
import { PublicShell } from "@/components/layout/PublicShell";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { bank, social, type LeaderboardEntry, type SubjectsResponse } from "@/lib/api";
import { cn } from "@/utils/cn";

/* --------------------------------------------------------------- promo rail */

const PROMOS = [
  {
    kicker: "JAMB UTME 2027",
    title: "7,116 past questions. 25 subjects. All free to start.",
    body: "Sit real past questions in the exact CBT environment JAMB uses — then see why every answer was right.",
    cta: "Start a free mock",
    href: "/exams",
    tone: "from-[#04231A] via-[#06402A] to-[#0A8A56]",
  },
  {
    kicker: "Offline packs",
    title: "Download all 25 subjects. Study with no data.",
    body: "1 MB for the entire bank. Load it once, revise on the bus, in the hostel, during a blackout.",
    cta: "Get the packs",
    href: "/bank",
    tone: "from-[#053B3F] via-[#076B45] to-[#12A86B]",
  },
  {
    kicker: "New · 2027",
    title: "WAEC & NECO scratch cards, sold at cost.",
    body: "Result checkers and registration PINs, delivered in minutes. No queue, no middleman markup.",
    cta: "See PIN prices",
    href: "/premium",
    tone: "from-[#3B2A05] via-[#7A4E06] to-[#B45309]",
  },
];

function PromoRail() {
  const [i, setI] = useState(0);
  const { navigate } = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => setI((v) => (v + 1) % PROMOS.length), 6500);
    return () => window.clearInterval(id);
  }, []);

  const p = PROMOS[i];

  return (
    <div className="relative overflow-hidden rounded-[12px] border border-line">
      <div className={cn("bg-gradient-to-br px-6 py-9 text-[#F2F9F5] sm:px-10 sm:py-12", p.tone)}>
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0 27px, #F2F9F5 27px 28px)",
          }}
          aria-hidden="true"
        />
        <div className="relative">
          <span className="label text-white/60">{p.kicker}</span>
          <h2 className="display mt-3 max-w-[20ch] text-[clamp(1.5rem,4vw,2.3rem)] font-semibold">
            {p.title}
          </h2>
          <p className="mt-3 max-w-[46ch] text-[14px] leading-relaxed text-white/75">{p.body}</p>
          <Button
            className="mt-6 bg-[#F2F9F5] text-[#04231A] hover:bg-white"
            onClick={() => navigate(p.href)}
          >
            {p.cta} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="absolute bottom-4 right-4 flex items-center gap-1.5 sm:bottom-5 sm:right-6">
        <button
          onClick={() => setI((v) => (v - 1 + PROMOS.length) % PROMOS.length)}
          aria-label="Previous"
          className="grid h-7 w-7 place-items-center rounded-full border border-white/25 text-white/70 hover:bg-white/10"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => setI((v) => (v + 1) % PROMOS.length)}
          aria-label="Next"
          className="grid h-7 w-7 place-items-center rounded-full border border-white/25 text-white/70 hover:bg-white/10"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="absolute bottom-5 left-6 flex gap-1.5 sm:left-10">
        {PROMOS.map((_, n) => (
          <button
            key={n}
            onClick={() => setI(n)}
            aria-label={`Promo ${n + 1}`}
            className={cn(
              "h-1 rounded-full transition-all",
              n === i ? "w-6 bg-white" : "w-1.5 bg-white/40"
            )}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- take a test */

type TestTile = {
  id: string;
  name: string;
  blurb: string;
  href: string;
  icon: typeof MonitorPlay;
  accent: string;
  tag?: string;
  live?: boolean;
};

const TESTS: TestTile[] = [
  {
    id: "cbt",
    name: "CBT Simulator",
    blurb: "Build any paper — choose subjects, length and pace — and sit it in the real exam interface.",
    href: "/exams",
    icon: MonitorPlay,
    accent: "#04231A",
    tag: "Core",
    live: true,
  },
  {
    id: "jamb",
    name: "JAMB UTME Practice",
    blurb: "Real UTME past questions, 400-point scoring, full 4-subject mock papers.",
    href: "/ctf/all",
    icon: Timer,
    accent: "#0A8A56",
    tag: "4 subjects",
    live: true,
  },
  {
    id: "bank",
    name: "Past Questions Bank",
    blurb: "Browse all 7,116 questions by subject and year, with worked explanations.",
    href: "/bank",
    icon: BookOpenCheck,
    accent: "#0D6E63",
    tag: "25 subjects",
    live: true,
  },
  {
    id: "waec",
    name: "WAEC & NECO",
    blurb: "Theory and objective practice built from WAEC and NECO past papers.",
    href: "/exams",
    icon: Newspaper,
    accent: "#7A4E06",
    tag: "Coming",
  },
];

function TakeATest() {
  const { navigate } = useRouter();
  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Take a test</h2>
        <span className="text-[12.5px] text-muted">No card required to start</span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TESTS.map((t, i) => {
          const Icon = t.icon;
          return (
            <motion.button
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => navigate(t.href)}
              className="group relative flex flex-col justify-between overflow-hidden rounded-[11px] border border-line bg-surface p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_18px_40px_-26px_rgba(4,35,26,0.45)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="grid h-11 w-11 place-items-center rounded-[9px] text-white"
                    style={{ background: t.accent }}
                  >
                    <Icon className="h-[19px] w-[19px]" />
                  </span>
                  {t.tag && (
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                        t.live
                          ? "border-correct/30 bg-correct/[0.08] text-correct"
                          : "border-line bg-bg-deep text-muted"
                      )}
                    >
                      {t.tag}
                    </span>
                  )}
                </div>
                <h3 className="mt-4 text-[14.5px] font-semibold leading-snug">{t.name}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t.blurb}</p>
              </div>
              <span className="mt-4 flex items-center gap-1 text-[12.5px] font-medium text-electric">
                {t.live ? "Start now" : "Preview"}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- stats */

function StatsStrip() {
  const [data, setData] = useState<SubjectsResponse | null>(null);
  useEffect(() => {
    bank.subjects().then(setData).catch(() => undefined);
  }, []);

  const items = [
    { value: data ? data.totalQuestions.toLocaleString() : "7,116", label: "Past questions" },
    { value: data ? String(data.totalSubjects) : "25", label: "Subjects" },
    { value: "400", label: "JAMB scoring scale" },
    { value: "1 MB", label: "Full offline pack" },
  ];

  return (
    <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[11px] border border-line bg-line sm:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="bg-surface px-5 py-4">
          <p className="num text-[22px] font-medium leading-none tracking-[-0.02em]">{it.value}</p>
          <p className="mt-1.5 text-[12px] text-muted">{it.label}</p>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- feed */

function YourFeed() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [top, setTop] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    social.leaderboard(5).then((r) => setTop(r.leaderboard)).catch(() => undefined);
  }, []);

  return (
    <section className="mt-8">
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
        {user ? `Welcome back, ${user.name.split(" ")[0]}` : "Your feed"}
      </h2>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative grid h-14 w-14 place-items-center rounded-full bg-navy text-[17px] font-medium text-[#F2F9F5]">
                  {user.name.slice(0, 1).toUpperCase()}
                  {user.streak > 0 && (
                    <span className="absolute -bottom-1 -right-1 flex items-center gap-0.5 rounded-full border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-flag">
                      <Flame className="h-2.5 w-2.5" />
                      {user.streak}
                    </span>
                  )}
                </div>
                <div>
                  <p className="num text-[24px] font-medium leading-none">{user.score} pts</p>
                  <p className="mt-1 text-[12.5px] text-muted">
                    {user.premium ? "Premium · unlimited practice" : "Free plan · 20 questions a day"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => navigate("/exams")}>
                  Continue practice <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate("/results")}>
                  My results
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[14.5px] font-semibold">Create a free account</p>
                <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-muted">
                  Save your streak, keep your scores, climb the leaderboard. 20 free questions every
                  day, forever.
                </p>
              </div>
              <Button onClick={() => navigate("/register")}>
                Sign up free <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {[
              { icon: TrendingUp, k: "Daily streak", v: user ? `${user.streak} days` : "—" },
              { icon: Trophy, k: "Leaderboard", v: "Live now" },
              { icon: ShieldCheck, k: "Exam date", v: "17 Apr 2027" },
            ].map((s) => (
              <div key={s.k} className="flex items-center gap-2.5 rounded-[8px] border border-line bg-surface-2 px-3 py-2.5">
                <s.icon className="h-3.5 w-3.5 text-electric" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted">{s.k}</p>
                  <p className="truncate text-[12.5px] font-medium">{s.v}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold">This week's top</h3>
            <button
              onClick={() => navigate("/leaderboard")}
              className="text-[12px] font-medium text-electric hover:underline"
            >
              See all
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {top.length === 0 &&
              Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="h-6 animate-pulse rounded bg-bg-deep" />
              ))}
            {top.map((e) => (
              <li key={e.phone} className="flex items-center gap-2.5">
                <span className="num w-4 text-[11.5px] text-muted">{e.position}</span>
                <span className="grid h-6 w-6 place-items-center rounded-full bg-bg-deep text-[10px] font-medium">
                  {e.name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px]">{e.name}</span>
                <span className="num text-[12px] font-medium">{e.score}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- news */

const NEWS = [
  {
    tag: "JAMB",
    title: "JAMB 2027 UTME: official exam date is 17 April",
    date: "Updated today",
    read: "3 min",
  },
  {
    tag: "Syllabus",
    title: "What changed in the 2027 UTME syllabus — subject by subject",
    date: "2 days ago",
    read: "6 min",
  },
  {
    tag: "Study",
    title: "How to score above 300: the timing problem nobody fixes",
    date: "4 days ago",
    read: "5 min",
  },
  {
    tag: "WAEC",
    title: "WAEC 2027 timetable and the subjects that clash",
    date: "1 week ago",
    read: "4 min",
  },
];

function LatestNews() {
  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Latest from ACQUIRED</h2>
        <span className="text-[12.5px] text-muted">Exam news & study guides</span>
      </div>

      <div className="mt-3 divide-y divide-line rounded-[11px] border border-line bg-surface">
        {NEWS.map((n, i) => (
          <article
            key={n.title}
            className="flex cursor-pointer items-start gap-4 px-5 py-4 transition-colors hover:bg-surface-2"
          >
            <span className="num mt-0.5 w-6 shrink-0 text-[12px] text-muted">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={n.tag === "JAMB" ? "green" : "neutral"}>{n.tag}</Pill>
                <span className="text-[11.5px] text-muted">
                  {n.date} · {n.read} read
                </span>
              </div>
              <h3 className="mt-1.5 text-[14px] font-medium leading-snug">{n.title}</h3>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- premium strip */

function PremiumStrip() {
  const { navigate } = useRouter();
  return (
    <div className="mt-8 overflow-hidden rounded-[11px] border border-line bg-surface">
      <div className="grid gap-px bg-line sm:grid-cols-3">
        {[
          {
            icon: Sparkles,
            title: "₦1,000 a year",
            body: "Unlimited questions, full mocks, no daily cap.",
            href: "/premium",
          },
          {
            icon: Wallet,
            title: "WAEC PINs at cost",
            body: "Result checkers and registration cards, delivered instantly.",
            href: "/premium",
          },
          {
            icon: Gift,
            title: "Refer & earn",
            body: "Every friend who joins earns you a week of premium.",
            href: "/dashboard",
          },
        ].map((c) => (
          <button
            key={c.title}
            onClick={() => navigate(c.href)}
            className="flex items-start gap-3 bg-surface px-5 py-5 text-left transition-colors hover:bg-surface-2"
          >
            <c.icon className="mt-0.5 h-4 w-4 shrink-0 text-electric" />
            <span>
              <span className="block text-[13.5px] font-semibold">{c.title}</span>
              <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted">{c.body}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- page */

export default function Landing() {
  const { user } = useAuth();
  const { navigate } = useRouter();

  // a signed-in student belongs on the dashboard — this mirrors Myschool's
  // behaviour of putting the feed in front of the marketing, not after it
  useEffect(() => {
    if (user) {
      const t = window.setTimeout(() => undefined, 0);
      return () => window.clearTimeout(t);
    }
  }, [user]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <PromoRail />
        <TakeATest />
        <StatsStrip />
        <YourFeed />
        <LatestNews />
        <PremiumStrip />

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[11px] border border-line bg-surface px-5 py-5">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
            <span className="hidden text-[12.5px] text-muted sm:block">
              Built for Nigerian candidates. No affiliate of JAMB, WAEC or NECO.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/bank")}>
              Browse questions
            </Button>
            <Button size="sm" onClick={() => navigate(user ? "/dashboard" : "/register")}>
              {user ? "Go to dashboard" : "Create free account"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
