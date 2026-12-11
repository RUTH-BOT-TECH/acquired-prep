import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Play,
  Search,
  Timer,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, EmptyState, Input, Pill, Progress, Tabs, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { EXAM_CATEGORIES } from "@/data/site";
import { SUBJECTS, type SubjectId } from "@/data/exams";
import examHall from "@/assets/exam-hall.jpg";
import { cn } from "@/utils/cn";

type CategoryId = "jamb" | "waec" | "neco" | "postutme";

const FORMAT: Record<CategoryId, { label: string; value: string }[]> = {
  jamb: [
    { label: "Questions", value: "180 objective" },
    { label: "Duration", value: "180 minutes" },
    { label: "Scoring", value: "1 mark per question, no negative marking" },
    { label: "Subjects", value: "Use of English + 3 chosen subjects" },
    { label: "Cut-off baseline", value: "180 (institution dependent)" },
    { label: "Delivery", value: "Computer-based test centre" },
  ],
  waec: [
    { label: "Questions", value: "Objective + theory + essay" },
    { label: "Duration", value: "Per paper, 150 minutes typical" },
    { label: "Scoring", value: "A1 – F9 grade band" },
    { label: "Subjects", value: "Minimum of eight for five credits" },
    { label: "Cut-off baseline", value: "C6 in five subjects" },
    { label: "Delivery", value: "Paper and/or CBT depending on subject" },
  ],
  neco: [
    { label: "Questions", value: "Objective + theory" },
    { label: "Duration", value: "Per paper, 120 minutes typical" },
    { label: "Scoring", value: "A1 – F9 grade band" },
    { label: "Subjects", value: "Minimum of eight for five credits" },
    { label: "Cut-off baseline", value: "C6 in five subjects" },
    { label: "Delivery", value: "Paper-based and CBT" },
  ],
  postutme: [
    { label: "Questions", value: "50 aptitude items" },
    { label: "Duration", value: "45 minutes" },
    { label: "Scoring", value: "Institution-specific aggregate" },
    { label: "Subjects", value: "General studies + subject battery" },
    { label: "Cut-off baseline", value: "Set by each university" },
    { label: "Delivery", value: "University CBT hall" },
  ],
};

const SESSIONS: Record<CategoryId, { name: string; detail: string; time: string; state: string }[]> = {
  jamb: [
    { name: "Mock Paper 05", detail: "180 questions · full simulation", time: "180 min", state: "Ready" },
    { name: "Use of English sprint", detail: "45 questions · comprehension focus", time: "45 min", state: "Ready" },
    { name: "Physics section drill", detail: "25 questions · mechanics + waves", time: "30 min", state: "Ready" },
    { name: "Mock Paper 04", detail: "Completed 15 Jan · scored 248", time: "180 min", state: "Completed" },
  ],
  waec: [
    { name: "English Language Paper 1", detail: "50 objective items", time: "60 min", state: "Ready" },
    { name: "Mathematics Paper 2", detail: "Theory section, structured", time: "90 min", state: "Ready" },
    { name: "Essay marking practice", detail: "Two essays against the scheme", time: "45 min", state: "Ready" },
  ],
  neco: [
    { name: "Mathematics objective", detail: "50 items · SS3 standard", time: "60 min", state: "Ready" },
    { name: "Chemistry practical theory", detail: "Structured responses", time: "75 min", state: "Ready" },
    { name: "General Mathematics Paper 1", detail: "Completed 03 Feb · scored 68", time: "90 min", state: "Completed" },
  ],
  postutme: [
    { name: "UNN aptitude battery 04", detail: "50 items · general studies", time: "45 min", state: "Ready" },
    { name: "Quantitative reasoning", detail: "25 items · timed", time: "25 min", state: "Ready" },
    { name: "Current affairs set 12", detail: "20 items · updated weekly", time: "15 min", state: "Ready" },
  ],
};

export default function Exams() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<CategoryId>("jamb");
  const [query, setQuery] = useState("");

  const category = EXAM_CATEGORIES.find((c) => c.id === tab)!;
  const subjects = useMemo(
    () => Object.entries(SUBJECTS) as [SubjectId, (typeof SUBJECTS)[SubjectId]][],
    []
  );

  const filteredSubjects = subjects.filter(([id, s]) =>
    (s.name + id).toLowerCase().includes(query.trim().toLowerCase())
  );

  const sessions = SESSIONS[tab].filter((s) =>
    (s.name + s.detail).toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <AppShell
      title="Examination centre"
      subtitle="Four examination tracks, each with its own syllabus weighting, paper archive and progress record."
      actions={
        <>
          <Button variant="outline" onClick={() => toast("Paper archive opens once the backend is live.", "info")}>
            <FileText className="h-4 w-4" />
            Paper archive
          </Button>
          <Button onClick={() => navigate("/cbt")}>
            <Play className="h-4 w-4" />
            Launch CBT
          </Button>
        </>
      }
    >
      {/* exam hall band */}
      <div className="relative isolate overflow-hidden rounded-[12px]">
        <img
          src={examHall}
          alt="An empty examination hall with rows of desks in raking afternoon light"
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy via-navy/88 to-navy/55" aria-hidden="true" />
        <div className="relative px-5 py-7 sm:px-8 sm:py-9">
          <div className="flex items-center gap-3">
            <span className="num text-[11px] text-white/60">{category.accent}</span>
            <span className="h-px w-6 bg-white/30" aria-hidden="true" />
            <span className="label text-white/60">{category.full}</span>
          </div>
          <h2 className="display mt-4 text-[clamp(1.7rem,3.6vw,2.7rem)] font-semibold text-[#F2F9F5]">
            {category.name}
          </h2>
          <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-white/70">
            {category.blurb}
          </p>
          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/15 pt-5">
            {[
              { k: "Subjects", v: String(category.subjects) },
              { k: "Questions", v: String(category.questions) },
              { k: "Duration", v: category.duration },
              { k: "Papers", v: `${category.papers}` },
              { k: "Coverage", v: category.years },
            ].map((m) => (
              <div key={m.k}>
                <p className="label text-white/45">{m.k}</p>
                <p className="num mt-1 text-[15px] font-medium text-white">{m.v}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* tabs */}
      <div className="mt-7">
        <Tabs
          layoutId="exam-tabs"
          tabs={EXAM_CATEGORIES.map((c) => ({ id: c.id as CategoryId, label: c.name }))}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setQuery("");
          }}
        />
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter subjects and sessions…"
            aria-label="Filter subjects and sessions"
            className="pl-9"
          />
        </div>
        <p className="text-[13px] text-muted">
          Showing{" "}
          <span className="num text-text">
            {filteredSubjects.length}
          </span>{" "}
          subjects and{" "}
          <span className="num text-text">{sessions.length}</span> practice sessions
        </p>
      </div>

      {/* subjects */}
      <section className="mt-6">
        <div className="flex items-end justify-between gap-4">
          <h3 className="text-[16.5px] font-semibold tracking-[-0.02em]">Subject papers</h3>
          <span className="label text-muted-warm">Progress to date</span>
        </div>

        {filteredSubjects.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<BookOpen className="h-4.5 w-4.5" />}
              title="No subject matches that filter"
              description={`Nothing in ${category.name} matches “${query}”. Clear the filter to see all available subject papers.`}
              action={
                <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                  Clear filter
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {filteredSubjects.map(([id, s], i) => {
              const progress = Math.min(96, (category.progress + i * 7) % 100);
              return (
                <motion.div
                  key={id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Card className="flex h-full flex-col p-5" hover>
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className="grid h-9 w-9 place-items-center rounded-[7px] text-[11px] font-medium text-white"
                        style={{ background: s.colour }}
                      >
                        {s.code.slice(-3)}
                      </span>
                      <span className="num text-[11.5px] text-muted">{s.code}</span>
                    </div>
                    <h4 className="mt-4 text-[15px] font-semibold tracking-[-0.015em]">
                      {s.name}
                    </h4>
                    <p className="mt-1 text-[12.5px] text-muted">
                      {s.total} practice items in this demo bank
                    </p>

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between">
                        <span className="label text-muted-warm">Coverage</span>
                        <span className="num text-[12px]">{progress}%</span>
                      </div>
                      <Progress value={progress} className="mt-2" height={5} />
                    </div>

                    <div className="mt-5 flex gap-2 border-t border-line pt-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => navigate("/learning")}
                      >
                        Learn
                      </Button>
                      <Button size="sm" className="flex-1" onClick={() => navigate("/cbt")}>
                        Practise
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* sessions + format */}
      <div className="mt-8 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[16.5px] font-semibold tracking-[-0.02em]">
              Available practice sessions
            </h3>
            <span className="label text-muted-warm">{category.name}</span>
          </div>

          {sessions.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Timer className="h-4.5 w-4.5" />}
                title="No sessions match"
                description="Try a different search term, or clear the filter to see the full session list."
                action={
                  <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                    Clear filter
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {sessions.map((s) => (
                <li key={s.name} className="flex flex-wrap items-center gap-4 py-3.5">
                  <span
                    className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-[7px] border",
                      s.state === "Completed"
                        ? "border-correct/30 bg-correct/10 text-correct"
                        : "border-line bg-surface-2 text-electric"
                    )}
                  >
                    {s.state === "Completed" ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-medium">{s.name}</span>
                    <span className="block truncate text-[12.5px] text-muted">{s.detail}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] text-muted">
                    <Clock className="h-3.5 w-3.5" />
                    <span className="num">{s.time}</span>
                  </span>
                  <Pill tone={s.state === "Completed" ? "green" : "blue"}>{s.state}</Pill>
                  <Button
                    size="sm"
                    variant={s.state === "Completed" ? "outline" : "primary"}
                    onClick={() => navigate(s.state === "Completed" ? "/results" : "/cbt")}
                  >
                    {s.state === "Completed" ? "Review" : "Start"}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-electric" />
            <h3 className="text-[16.5px] font-semibold tracking-[-0.02em]">Exam format</h3>
          </div>
          <dl className="mt-4 divide-y divide-line">
            {FORMAT[tab].map((f) => (
              <div key={f.label} className="flex items-start justify-between gap-4 py-3">
                <dt className="label shrink-0 pt-1 text-muted-warm">{f.label}</dt>
                <dd className="text-right text-[13.5px] leading-snug">{f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 rounded-[8px] border border-line bg-surface-2 p-3.5">
            <p className="text-[12.5px] leading-relaxed text-muted">
              Information reflects published examination formats and is provided for
              preparation guidance only. Always confirm details with the official board.
            </p>
          </div>
          <Button className="mt-4 w-full" onClick={() => navigate("/cbt")}>
            Begin {category.name} practice
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
