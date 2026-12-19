import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Bell, BookOpen, ClipboardList, Gauge, GraduationCap, LibraryBig, LifeBuoy, LogOut, Menu, MessageCircle, Mic, MonitorPlay, Moon, Search, Settings, Sun, Ticket, Trophy, User, X } from "lucide-react";
import { VoiceBar } from "@/components/VoiceBar";
import { Logo } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/lib/auth";
import { LESSONS } from "@/data/learning";
import { EXAM_CATEGORIES } from "@/data/site";
import { cn } from "@/utils/cn";
import { community, type CommunityNotification } from "@/lib/api";

export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  badge?: string;
};

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard", icon: <Gauge className="h-4 w-4" /> },
  {
    id: "ctf",
    label: "CBT practice",
    href: "/ctf/all",
    icon: <MonitorPlay className="h-4 w-4" />,
    badge: "CBT",
  },
  {
    id: "bank",
    label: "Past questions",
    href: "/bank",
    icon: <LibraryBig className="h-4 w-4" />,
  },
  {
    id: "rooms",
    label: "Study rooms",
    href: "/rooms",
    icon: <Mic className="h-4 w-4" />,
    badge: "Live",
  },
  {
    id: "leaderboard",
    label: "Leaderboard",
    href: "/leaderboard",
    icon: <Trophy className="h-4 w-4" />,
  },
  {
    id: "results",
    label: "My results",
    href: "/results",
    icon: <ClipboardList className="h-4 w-4" />,
  },
  { id: "exams", label: "Exam forms", href: "/exams", icon: <GraduationCap className="h-4 w-4" /> },
  { id: "learn", label: "Lessons", href: "/learn", icon: <BookOpen className="h-4 w-4" /> },
  { id: "novels", label: "Set texts", href: "/novels", icon: <LibraryBig className="h-4 w-4" /> },
  { id: "pins", label: "Exam PINs", href: "/pins", icon: <Ticket className="h-4 w-4" /> },
  { id: "premium", label: "Premium", href: "/premium", icon: <BadgeCheck className="h-4 w-4" /> },
  { id: "help", label: "Customer Care", href: "/help", icon: <LifeBuoy className="h-4 w-4" /> },
  { id: "profile", label: "Profile & settings", href: "/profile", icon: <User className="h-4 w-4" /> },
];

/* ------------------------------------------------------------ sidebar */

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { path, navigate } = useRouter();
  const { user, exam, logout } = useAuth();
  const initials = (user?.name || "Candidate")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const daysToExam = Number((exam as { days?: number } | null)?.days ?? 0);

  const go = (href: string) => {
    navigate(href);
    onNavigate?.();
  };

  return (
    <div className="flex h-full flex-col border-r border-line bg-surface">
      <div className="flex h-16 shrink-0 items-center border-b border-line px-5 lg:h-[70px]">
        <button onClick={() => go("/")} aria-label="ACQUIRED PREP home">
          <Logo />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 thin-scroll" aria-label="Dashboard">
        <p className="label px-3 pb-3 text-muted-warm">Preparation</p>
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = path.startsWith(item.href);
            return (
              <li key={item.id}>
                <button
                  onClick={() => go(item.href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-[7px] px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors duration-200",
                    active
                      ? "bg-electric/[0.08] text-electric"
                      : "text-[#4a4a4f] hover:bg-surface-2 hover:text-text"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-rail"
                      className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r bg-electric"
                      transition={{ type: "spring", stiffness: 500, damping: 42 }}
                    />
                  )}
                  <span className={active ? "text-electric" : "text-[#8b8b91]"}>
                    {item.icon}
                  </span>
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full border border-electric/30 bg-electric/10 px-1.5 py-0.5 text-[10px] font-medium text-electric">
                      {item.badge}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-7 rounded-[9px] border border-white/12 bg-white/[0.04] p-4">
          <div className="flex items-center justify-between">
            <span className="label text-muted-warm">UTME countdown</span>
            <span className="num text-[11px] text-lume">2027</span>
          </div>
          <p className="num mt-2.5 text-[26px] font-medium leading-none">{daysToExam || "—"}</p>
          <p className="mt-1.5 text-[12.5px] text-muted">
            days to {(exam as { date?: string } | null)?.date || "UTME 2027"}
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/12">
            <div className="h-full w-[38%] rounded-full bg-lume" />
          </div>
          <button
            onClick={() => go("/exams")}
            className="mt-3.5 w-full rounded-full border border-line-strong py-2 text-[12.5px] font-medium text-text transition-colors hover:bg-surface-2"
          >
            View study plan
          </button>
        </div>
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        <button
          onClick={() => go("/profile")}
          className="flex w-full items-center gap-3 rounded-[7px] px-2 py-2 text-left transition-colors hover:bg-white/[0.06]"
        >
          <span className="num grid h-9 w-9 shrink-0 place-items-center rounded-full bg-electric text-[12px] font-medium text-white">
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-medium">
              {user?.name || "Sign in"}
            </span>
            <span className="block truncate text-[11.5px] text-muted">
              {user ? `${user.score} pts · ${user.streak}-day streak` : "No account yet"}
            </span>
          </span>
          <Settings className="h-4 w-4 shrink-0 text-muted" />
        </button>
        <button
          onClick={async () => {
            if (user) await logout();
            else go("/login");
          }}
          className="mt-1 flex w-full items-center gap-3 rounded-[7px] px-3 py-2 text-left text-[12.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <LogOut className="h-3.5 w-3.5" />
          {user ? "Sign out" : "Sign in"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- search */

function SearchBox() {
  const { navigate } = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  /* ⌘K / Ctrl+K focuses the field */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const out: { kind: string; label: string; meta: string; href: string }[] = [];
    LESSONS.filter((l) => l.title.toLowerCase().includes(term) || l.subject.toLowerCase().includes(term))
      .slice(0, 4)
      .forEach((l) =>
        out.push({ kind: "Lesson", label: l.title, meta: l.subject, href: `/learning/${l.id}` })
      );
    EXAM_CATEGORIES.filter((e) => e.name.toLowerCase().includes(term))
      .slice(0, 3)
      .forEach((e) => out.push({ kind: "Exam", label: e.name, meta: e.full, href: "/exams" }));
    NAV_ITEMS.filter((n) => n.label.toLowerCase().includes(term)).forEach((n) =>
      out.push({ kind: "Page", label: n.label, meta: "Navigate", href: n.href })
    );
    return out.slice(0, 7);
  }, [q]);

  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search lessons, exams, pages…"
        aria-label="Search"
        className="h-10 w-full rounded-[7px] border border-line bg-surface pl-9 pr-14 text-[13.5px] outline-none transition-all placeholder:text-muted/70 focus:border-electric focus:ring-[3px] focus:ring-electric/15"
      />
      <kbd className="num pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-bg px-1.5 py-0.5 text-[10px] text-muted sm:block">
        ⌘K
      </kbd>

      <AnimatePresence>
        {open && q.trim() && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_24px_60px_-30px_rgba(11,27,51,0.5)]"
          >
            {results.length === 0 ? (
              <p className="px-4 py-5 text-[13.5px] text-muted">
                No matches for “{q}”. Try “physics”, “mock” or “results”.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {results.map((r) => (
                  <li key={r.kind + r.label}>
                    <button
                      onClick={() => {
                        navigate(r.href);
                        setOpen(false);
                        setQ("");
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-bg"
                    >
                      <span className="label w-14 shrink-0 text-muted-warm">{r.kind}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">
                          {r.label}
                        </span>
                        <span className="block truncate text-[12px] text-muted">{r.meta}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------- shell */

export function AppShell({
  title,
  subtitle,
  actions,
  children,
  chromeless = false,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  chromeless?: boolean;
}) {
  const { navigate, path } = useRouter();
  const { theme, toggle } = useTheme();
  const { user } = useAuth();
  const initials = (user?.name || "Candidate")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const unread = notifications.some((n) => !n.read_at);
  const current = NAV_ITEMS.find((n) => path.startsWith(n.href));

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  useEffect(() => {
    let live = true;
    const load = () => community.notifications().then((r) => { if (live) setNotifications(r.notifications); }).catch(() => {});
    if (user) {
      load();
      const timer = window.setInterval(load, 30000);
      return () => { live = false; window.clearInterval(timer); };
    }
    setNotifications([]);
    return () => { live = false; };
  }, [user?.phone]);

  return (
    <div className="min-h-[100svh] bg-bg">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block">
        <SidebarContent />
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div
              className="absolute inset-0 bg-[#131212]/45"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw]"
            >
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="absolute -right-11 top-3.5 grid h-9 w-9 place-items-center rounded-full bg-white text-text shadow-md"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="lg:pl-[264px]">
        {/* top bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:h-[70px] lg:px-8">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-[7px] border border-line bg-surface lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>

            <button
              onClick={() => navigate("/")}
              aria-label="ACQUIRED PREP home"
              className="shrink-0 lg:hidden"
            >
              <Logo />
            </button>

            <div className="hidden min-w-0 flex-1 md:block">
              <span className="text-[15px] font-semibold text-text">
                {current ? current.label : "ACQUIRED PREP"}
              </span>
              <p className="num mt-0.5 truncate text-[12px] text-muted">
                {user ? `${user.subjects?.[0] || "UTME"} candidate` : "Not signed in"} ·{" "}
                {user?.premium ? "Premium" : "Free plan"}
              </p>
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-none md:justify-end">
              <div className="hidden md:block">
                <SearchBox />
              </div>

              {/* WhatsApp channel — every signed-in student sees it on every page */}
              <a
                href="https://whatsapp.com/channel/0029VbF2xRaLNSa4TkxFOE2C"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Join our WhatsApp channel"
                title="Join our WhatsApp channel — free exam updates"
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-[7px] bg-[#12a86b] px-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#0e8f5b] sm:px-3.5"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="hidden sm:inline">Join channel</span>
              </a>

              <button
                onClick={toggle}
                aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[7px] border border-line bg-surface text-muted transition-colors hover:text-text"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative shrink-0">
                <button
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                  className="relative grid h-10 w-10 place-items-center rounded-[7px] border border-line bg-surface text-muted transition-colors hover:text-text"
                >
                  <Bell className="h-4 w-4" />
                  {unread && (
                    <span
                      className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-electric"
                      aria-hidden="true"
                    />
                  )}
                </button>
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="absolute right-0 top-12 z-50 w-[300px] overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_24px_60px_-30px_rgba(11,27,51,0.5)]"
                    >
                      <div className="flex items-center justify-between border-b border-line px-4 py-3">
                        <span className="label text-muted-warm">Reminders</span>
                        <button
                          onClick={() => {
                            community.readNotifications().catch(() => {});
                            setNotifications((items) => items.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
                            setNotifOpen(false);
                          }}
                          className="text-[12px] font-medium text-electric hover:underline"
                        >
                          {unread ? "Mark all read" : "Dismiss"}
                        </button>
                      </div>
                      <ul className="divide-y divide-line">
                        {notifications.length ? notifications.slice(0, 8).map((n) => (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => { setNotifOpen(false); if (n.kind === "livestream") navigate("/live"); }}
                              className="flex w-full gap-3 px-4 py-3 text-left hover:bg-bg"
                            >
                              <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", n.read_at ? "bg-line-strong" : "bg-electric")} />
                              <span>
                                <span className="block text-[13px] font-medium">{n.message}</span>
                                <span className="block text-[12px] text-muted">{new Date(n.created_at).toLocaleString()}</span>
                              </span>
                            </button>
                          </li>
                        )) : <li className="px-4 py-5 text-[13px] text-muted">You’re all caught up.</li>}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                onClick={() => navigate("/profile")}
                className="num grid h-10 w-10 shrink-0 place-items-center rounded-full bg-electric text-[12px] font-medium text-white transition-transform hover:scale-105"
                aria-label="Open profile"
              >
                {initials}
              </button>
            </div>
          </div>

        </header>

        <main className={cn("px-4 pb-16 pt-6 sm:px-6 lg:px-8", chromeless && "px-0 pb-0 pt-0")}>
          {!chromeless && (
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h1 className="display text-[clamp(1.6rem,3.2vw,2.3rem)]">{title}</h1>
                {subtitle && (
                  <p className="mt-2.5 max-w-2xl text-[14.5px] leading-relaxed text-muted">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
            </div>
          )}
          {children}
        </main>
        <VoiceBar />
      </div>
    </div>
  );
}

export function PageLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-[13.5px] text-muted" role="status">
      <GraduationCap className="h-4 w-4 animate-pulse text-electric" />
      {label}…
    </div>
  );
}
