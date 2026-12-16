import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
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
import { social, type LeaderboardEntry } from "@/lib/api";
import { cn } from "@/utils/cn";

/* --------------------------------------------------------------- promo rail */

const PROMOS = [
  {
    tag: "FREE",
    title: "Start practising free",
    value: "Every subject",
    note: "25 subjects · no card needed",
    href: "/exams",
    tone: "from-[#0b5cab] to-[#084586]",
  },
  {
    tag: "OFFLINE",
    title: "Study with no data",
    value: "1 MB pack",
    note: "Whole bank, saved to your phone",
    href: "/bank",
    tone: "from-[#067647] to-[#04663c]",
  },
  {
    tag: "NEW",
    title: "WAEC & NECO PINs",
    value: "At cost",
    note: "Delivered in minutes",
    href: "/premium",
    tone: "from-[#b45309] to-[#8f4207]",
  },
];

function PromoRail() {
  const [i, setI] = useState(0);
  const { navigate } = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => setI((v) => (v + 1) % PROMOS.length), 5500);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="mt-2">
      <div className="relative overflow-hidden rounded-[14px]">
        <div
          className="flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ transform: `translateX(-${i * 100}%)` }}
        >
          {PROMOS.map((p) => (
            <button
              key={p.title}
              onClick={() => navigate(p.href)}
              className={cn(
                "relative flex min-h-[132px] w-full shrink-0 items-center overflow-hidden bg-gradient-to-br px-5 py-5 text-left text-white",
                p.tone
              )}
            >
              <div className="relative z-10 max-w-[62%]">
                <span className="inline-block rounded-[4px] bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide">
                  {p.tag}
                </span>
                <p className="mt-2 text-[13px] font-medium text-white/85">{p.title}</p>
                <p className="text-[21px] font-bold leading-tight">{p.value}</p>
                <span className="mt-1 inline-block text-[11.5px] text-white/80">{p.note}</span>
              </div>
              <div className="pointer-events-none absolute -right-6 top-1/2 h-28 w-28 -translate-y-1/2 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -right-2 top-1/2 grid h-16 w-16 -translate-y-1/2 place-items-center rounded-full bg-white/15">
                <BookOpenCheck className="h-8 w-8 text-white" />
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex justify-center gap-1.5">
        {PROMOS.map((p, n) => (
          <button
            key={p.title}
            onClick={() => setI(n)}
            aria-label={`Slide ${n + 1}`}
            className={cn(
              "h-[3px] rounded-full transition-all duration-300",
              n === i ? "w-6 bg-electric" : "w-3 bg-[#d5d5d8]"
            )}
          />
        ))}
      </div>
    </section>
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
    accent: "#0b5cab",
    tag: "Core",
    live: true,
  },
  {
    id: "jamb",
    name: "JAMB UTME Practice",
    blurb: "Real UTME past questions, 400-point scoring, full 4-subject mock papers.",
    href: "/ctf/all",
    icon: Timer,
    accent: "#0b5cab",
    tag: "4 subjects",
    live: true,
  },
  {
    id: "bank",
    name: "Past Questions Bank",
    blurb: "Browse past questions by subject and year, with worked explanations.",
    href: "/bank",
    icon: BookOpenCheck,
    accent: "#067647",
    tag: "25 subjects",
    live: true,
  },
  {
    id: "waec",
    name: "WAEC & NECO",
    blurb: "Theory and objective practice built from WAEC and NECO past papers.",
    href: "/exams",
    icon: Newspaper,
    accent: "#b45309",
    tag: "Coming",
  },
];

function TakeATest() {
  const { navigate } = useRouter();
  return (
    <section className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold tracking-[-0.02em]">Take a test</h2>
        <button
          onClick={() => navigate("/exams")}
          className="grid h-6 w-6 place-items-center text-muted"
          aria-label="See all tests"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
          </svg>
        </button>
      </div>

      {/* horizontal rail on phones, grid from md up — same as Myschool */}
      <div className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {TESTS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => navigate(t.href)}
              className="group flex w-[280px] shrink-0 snap-start items-center gap-3.5 rounded-[14px] border border-[#ECECEF] bg-[#FAF7F2] p-3.5 text-left transition-colors hover:bg-[#F6F2EB] sm:w-auto"
            >
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.06)]">
                <Icon className="h-6 w-6" style={{ color: t.accent }} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold leading-snug">{t.name}</span>
                <span className="mt-0.5 line-clamp-3 block text-[12.5px] leading-[1.45] text-[#5d5d63]">
                  {t.blurb}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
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
    <section className="mt-7">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold tracking-[-0.02em]">
          {user ? `Welcome back, ${user.name.split(" ")[0]}` : "Your feed"}
        </h2>
        <button
          onClick={() => navigate(user ? "/dashboard" : "/register")}
          className="flex h-9 items-center gap-1.5 rounded-full border border-[#E2E2E6] bg-white px-3.5 text-[13.5px] font-semibold text-text"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          </svg>
          Customise
        </button>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative grid h-14 w-14 place-items-center rounded-full bg-bg-deep text-[17px] font-semibold text-text">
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
            title: "₦2,000 a year",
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
            <a
              href="https://whatsapp.com/channel/0029VbF2xRaLNSa4TkxFOE2C"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12.5px] font-semibold text-[#0a8a56] hover:underline"
            >
              Join our WhatsApp channel →
            </a>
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
