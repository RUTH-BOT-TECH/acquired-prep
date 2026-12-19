import { RouterProvider, matchPath, useRouter } from "@/lib/router";
import { ToastProvider, Button, Logo } from "@/lib/ui";
import InstallPrompt from "@/components/InstallPrompt";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider } from "@/lib/auth";
import { useTheme } from "@/hooks/useTheme";
import { useEffect } from "react";

import Landing from "@/pages/Landing";
import { LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage } from "@/pages/Auth";
import Dashboard from "@/pages/Dashboard";
import Results from "@/pages/Results";
import Profile from "@/pages/Profile";
import CbtClassic from "@/pages/CbtClassic";
import Bank from "@/pages/Bank";
import Leaderboard from "@/pages/Leaderboard";
import Premium from "@/pages/Premium";
import { Pins } from "@/pages/Pins";
import { PinHistory } from "@/pages/PinHistory";
import Learning, { LessonDetail } from "@/pages/Learning";
import Exams from "@/pages/Exams";
import News from "@/pages/News";
import NovelPage, { NovelsIndex } from "@/pages/Novel";
import Rooms from "@/pages/Rooms";
import RoomPage from "@/pages/RoomPage";
import OfflinePage from "@/pages/Offline";
import { PrivacyPolicy, TermsOfService } from "@/pages/Legal";
import Checkout from "@/pages/Checkout";
import { AgentPortal } from "@/pages/agent/AgentPortal";
import { Help } from "@/pages/Help";
import { StudentLivestream, TeacherBroadcast } from "@/pages/Livestream";

/* Agent referral capture.
 *
 * An agent shares `https://acquiredprep.com.ng/premium?ref=AG-XXXXX` (or the
 * plain site link with ?ref=). The code is remembered in localStorage so it
 * survives the student signing up and coming back later — attribution must
 * not depend on the checkout happening in the same tab session. */
(function captureAgentRef() {
  try {
    const fromSearch = new URLSearchParams(window.location.search).get("ref");
    const hash = window.location.hash || "";
    const qIndex = hash.indexOf("?");
    const fromHash = qIndex >= 0 ? new URLSearchParams(hash.slice(qIndex + 1)).get("ref") : null;
    const code = (fromSearch || fromHash || "").trim().toUpperCase();
    if (code) window.localStorage.setItem("ap-agent-code", code);
  } catch {
    /* private mode — the code simply is not remembered */
  }
})();

function NotFound() {
  const { navigate } = useRouter();
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-5">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto w-fit">
          <Logo />
        </div>
        <p className="num mt-10 text-[clamp(3.5rem,14vw,6rem)] font-medium leading-none tracking-[-0.05em] text-electric">
          404
        </p>
        <h1 className="display mt-4 text-[clamp(1.5rem,4vw,2.2rem)] font-semibold">
          That page is not on the timetable.
        </h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
          The address you followed does not match any section of ACQUIRED PREP. Head back to the
          dashboard or return to the site.
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button onClick={() => navigate("/dashboard")}>Go to dashboard</Button>
          <Button variant="outline" onClick={() => navigate("/")}>
            Back to home
          </Button>
        </div>
      </div>
    </div>
  );
}

function Routes() {
  const { path } = useRouter();
  const route = path.split("?")[0];

  if (route === "/" || route === "") return <Landing />;
  if (route === "/login") return <LoginPage />;
  if (route === "/register") return <RegisterPage />;
  if (route === "/forgot-password") return <ForgotPasswordPage />;
  if (route === "/reset-password") return <ResetPasswordPage />;
  if (route === "/dashboard") return <Dashboard />;
  // "Exam forms" is the product page; the CBT hall is reached from it at /ctf/all.
  if (route === "/exams") return <Exams />;
  if (route === "/cbt" || route === "/ctf/all") return <CbtClassic subject="all" />;
  if (route === "/results") return <Results />;
  if (route === "/profile") return <Profile />;
  if (route === "/bank") return <Bank />;
  if (route === "/leaderboard") return <Leaderboard />;
  if (route === "/premium") return <Premium />;
  if (route === "/agent") return <AgentPortal />;
  if (route === "/help") return <Help />;
  if (route === "/live") return <StudentLivestream />;
  if (route === "/broadcast") return <TeacherBroadcast />;
  if (route === "/pins") return <Pins />;
  if (route === "/pins/history") return <PinHistory />;
  if (route === "/news") return <News />;
  if (route === "/privacy") return <PrivacyPolicy />;
  if (route === "/terms") return <TermsOfService />;
  if (route === "/learn") return <Learning />;

  // /novels — every set text; /novels/<slug> — one text, chapter by chapter.
  if (route === "/novels") return <NovelsIndex />;
  const novel = matchPath("/novels/:slug", route);
  if (novel) return <NovelPage slug={decodeURIComponent(novel.slug)} />;

  // /rooms — the Study Rooms hub; /rooms/<slug> — one voice room.
  if (route === "/rooms") return <Rooms />;
  const room = matchPath("/rooms/:slug", route);
  if (room) return <RoomPage slug={decodeURIComponent(room.slug)} />;


  // /checkout/<reference> — the payment page (review, then transfer).
  const checkout = matchPath("/checkout/:reference", route);
  if (checkout) return <Checkout reference={decodeURIComponent(checkout.reference)} />;

  // older links people may already have been sent
  const payLink = matchPath("/pay/:reference", route);
  if (payLink) return <Checkout reference={decodeURIComponent(payLink.reference)} />;

  // /learn/<lesson-id> — a single lesson
  const lesson = matchPath("/learn/:id", route);
  if (lesson) return <LessonDetail id={decodeURIComponent(lesson.id)} />;
  if (route === "/offline") return <OfflinePage />;

  // /ctf/<subject> — subject CBT, and /ctf/all — mixed paper
  const ctf = matchPath("/ctf/:subject", route);
  if (ctf) return <CbtClassic subject={decodeURIComponent(ctf.subject)} />;

  return <NotFound />;
}

function ThemeBoot() {
  const { theme } = useTheme();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  return null;
}

export default function App() {
  return (
    <RouterProvider>
      <ToastProvider>
        <AuthProvider>
          <ThemeBoot />
          <ErrorBoundary>
            <Routes />
          </ErrorBoundary>
          <InstallPrompt />
        </AuthProvider>
      </ToastProvider>
    </RouterProvider>
  );
}
