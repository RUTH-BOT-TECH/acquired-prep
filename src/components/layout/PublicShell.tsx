import { type ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Menu, MessageCircle, X } from "lucide-react";
import { Button, Logo } from "@/lib/ui";
import { NAV_LINKS, ORG } from "@/data/site";
import { useRouter } from "@/lib/router";
import { cn } from "@/utils/cn";

export function PublicNav() {
  const { path, navigate } = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    if (href.startsWith("#/")) {
      navigate(href.slice(1));
      return;
    }
    const id = href.replace(/^#/, "");
    const scroll = () =>
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (path !== "/") {
      navigate("/");
      window.setTimeout(scroll, 90);
    } else {
      scroll();
    }
  };

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled
          ? "border-b border-line bg-bg/88 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8 lg:h-[70px] lg:px-10">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="shrink-0"
          aria-label="ACQUIRED PREP home"
        >
          <Logo />
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((l) => (
            <button
              key={l.label}
              onClick={() => go(l.href)}
              className="rounded-[7px] px-3.5 py-2 text-[13.5px] font-medium text-muted transition-colors duration-200 hover:bg-bg-deep hover:text-text"
            >
              {l.label}
            </button>
          ))}
        </nav>

        {/* WhatsApp channel — visible on every screen size so every visitor can join */}
        <a
          href="https://whatsapp.com/channel/0029VbF2xRaLNSa4TkxFOE2C"
          target="_blank"
          rel="noopener noreferrer"
          title="Join our WhatsApp channel — free exam updates"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-[7px] bg-[#12a86b] px-2.5 text-[12.5px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(18,168,107,0.9)] transition-colors duration-200 hover:bg-[#0e8f5b] sm:px-3.5"
        >
          <MessageCircle className="h-4 w-4" />
          <span className="hidden sm:inline">Join channel</span>
        </a>

        <div className="hidden items-center gap-2 lg:flex">
          <Button variant="ghost" size="sm" onClick={() => navigate("/login")}>
            Sign in
          </Button>
          <Button size="sm" onClick={() => navigate("/register")}>
            Get started
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <button
          className="grid h-10 w-10 place-items-center rounded-[7px] border border-line bg-surface text-text lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-line bg-bg lg:hidden"
          >
            <div className="px-5 py-4 sm:px-8">
              <ul className="divide-y divide-line">
                {NAV_LINKS.map((l, i) => (
                  <li key={l.label}>
                    <button
                      onClick={() => go(l.href)}
                      className="flex w-full items-center justify-between gap-4 py-3.5 text-left"
                    >
                      <span className="flex items-center gap-3">
                        <span className="num text-[11px] text-electric">
                          0{i + 1}
                        </span>
                        <span className="text-[15px] font-medium">{l.label}</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid grid-cols-2 gap-2.5 pb-2">
                <Button variant="outline" onClick={() => go("#/login")}>
                  Sign in
                </Button>
                <Button onClick={() => go("#/register")}>Get started</Button>
              </div>
              <a
                href="https://whatsapp.com/channel/0029VbF2xRaLNSa4TkxFOE2C"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[7px] bg-[#12a86b] px-3 py-3 text-[14px] font-semibold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                Join our WhatsApp channel
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PublicFooter() {
  const { navigate } = useRouter();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return;
    setState("loading");
    window.setTimeout(() => setState("done"), 900);
  };

  const columns = [
    {
      title: "Examinations",
      links: ["JAMB UTME", "WAEC", "NECO", "POST-UTME"],
      href: "#/exams",
    },
    {
      title: "Platform",
      links: ["Learning Centre", "Performance reports", "CBT practice", "Study reminders"],
      href: "#/learning",
    },
    {
      title: "Account",
      links: ["Sign in", "Create account", "Forgot password", "Profile & settings"],
      href: "#/login",
    },
    {
      title: "Acquired Edu Consult",
      links: ["About the parent organisation", "Teaching team", "Contact support", "Privacy notice"],
      href: "#/profile",
    },
  ];

  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
        {/* wordmark band */}
        <div className="overflow-hidden border-b border-line py-8 lg:py-10">
          <p
            className="display whitespace-nowrap text-[clamp(2.6rem,11vw,8.5rem)] font-black leading-[0.85] text-navy/90"
            aria-hidden="true"
          >
            ACQUIRED PREP
          </p>
        </div>

        <div className="grid gap-10 py-12 lg:grid-cols-[1.1fr_2fr] lg:gap-16">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-muted">
              {ORG.tagline}
            </p>
            <form onSubmit={submit} className="mt-6 max-w-sm">
              <label htmlFor="footer-email" className="label text-muted-warm">
                Exam-date reminders & new papers
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="footer-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 min-w-0 flex-1 rounded-[7px] border border-line bg-surface px-3.5 text-[14px] outline-none transition-all focus:border-electric focus:ring-[3px] focus:ring-electric/15"
                />
                <Button size="md" type="submit" loading={state === "loading"} disabled={state === "done"}>
                  {state === "done" ? "Subscribed" : "Join"}
                </Button>
              </div>
              <p className="mt-2 text-[11.5px] text-muted" role="status">
                {state === "done"
                  ? "Demo only — no data is sent anywhere. Hook this form to your mailing provider."
                  : "Frontend demo. Nothing is stored or transmitted."}
              </p>
            </form>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <h3 className="label text-muted-warm">{col.title}</h3>
                <ul className="mt-3.5 space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l}>
                      <button
                        onClick={() => navigate(col.href.replace("#", ""))}
                        className="text-left text-[13.5px] text-muted transition-colors duration-200 hover:text-electric"
                      >
                        {l}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line py-6 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {ORG.parent}. All rights reserved.
          </p>
          <p className="max-w-xl leading-relaxed">
            Independent preparation platform. Not affiliated with, endorsed by or connected to
            JAMB, WAEC, NECO or any university.
          </p>
          <p className="shrink-0 text-right">
            <span className="num">{ORG.phone}</span>
            <a
              href={ORG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block leading-relaxed hover:underline"
            >
              {ORG.address}
            </a>
            <a
              href={ORG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block font-semibold text-[#0a8a56] hover:underline"
            >
              📍 View on Google Maps →
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}


/** Page wrapper: public nav + footer + <main>. Used by every signed-out page. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100svh] bg-bg">
      <PublicNav />
      {/* the nav is fixed — pages must start below it */}
      <main className="pt-16 lg:pt-[70px]">{children}</main>
      <PublicFooter />
    </div>
  );
}
