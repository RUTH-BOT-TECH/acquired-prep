import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  FileText,
  ListChecks,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  EmptyState,
  Input,
  Pill,
  Progress,
  Tabs,
  useToast,
} from "@/lib/ui";
import { useRouter } from "@/lib/router";
import {
  LEARNING_PATHS,
  LESSONS,
  RECENTLY_VIEWED,
  SUBJECT_CATEGORIES,
  type Lesson,
} from "@/data/learning";
import lessonStill from "@/assets/lesson-still.jpg";
import { cn } from "@/utils/cn";

/* ------------------------------------------------------------ card */

function LessonCard({ lesson, onOpen, onToggleSave }: {
  lesson: Lesson;
  onOpen: () => void;
  onToggleSave: () => void;
}) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden" hover>
      <button
        onClick={onOpen}
        className="relative block aspect-[16/9] w-full overflow-hidden bg-navy text-left"
        aria-label={`Open ${lesson.title}`}
      >
        <img
          src={lessonStill}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
          loading="lazy"
        />
        <span className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/25 to-transparent" />
        <span className="absolute left-3 top-3 rounded-[5px] bg-navy/85 px-2 py-1 text-[11px] font-medium text-white backdrop-blur">
          {lesson.level}
        </span>
        <span className="num absolute bottom-3 right-3 rounded-[5px] bg-navy/85 px-2 py-1 text-[11px] text-white backdrop-blur">
          {lesson.duration}
        </span>
        <span className="absolute bottom-3 left-3 grid h-10 w-10 place-items-center rounded-full bg-electric text-white shadow-lg transition-transform duration-300 group-hover:scale-110">
          <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" />
        </span>
        {lesson.progress > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
            <span
              className="block h-full bg-electric"
              style={{ width: `${lesson.progress}%` }}
            />
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-4.5">
        <div className="flex items-center gap-2">
          <span className="label text-electric">{lesson.subject}</span>
          <span className="h-3 w-px bg-line-strong" aria-hidden="true" />
          <span className="label text-muted-warm">{lesson.instructor}</span>
        </div>
        <h3 className="mt-2.5 flex-1 text-[15px] font-semibold leading-snug tracking-[-0.015em]">
          {lesson.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted">
          {lesson.summary}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="flex items-center gap-3 text-[12px] text-muted">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span className="num">{lesson.minutes} min</span>
            </span>
            <span className="flex items-center gap-1">
              <ListChecks className="h-3.5 w-3.5" />
              <span className="num">{lesson.chapters.length}</span>
            </span>
          </span>
          <button
            onClick={onToggleSave}
            aria-label={lesson.saved ? "Remove from saved" : "Save lesson"}
            aria-pressed={lesson.saved}
            className={cn(
              "grid h-8 w-8 place-items-center rounded-[6px] border transition-colors",
              lesson.saved
                ? "border-electric bg-electric/10 text-electric"
                : "border-line text-muted hover:text-text"
            )}
          >
            <Bookmark className="h-3.5 w-3.5" fill={lesson.saved ? "currentColor" : "none"} />
          </button>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------- hub */

export default function Learning() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"all" | "saved" | "recent" | "paths">("all");
  const [subject, setSubject] = useState("all");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<string[]>(
    LESSONS.filter((l) => l.saved).map((l) => l.id)
  );
  const [loading, setLoading] = useState(false);

  const toggleSave = (id: string) => {
    setSaved((s) => {
      const has = s.includes(id);
      toast(has ? "Removed from saved lessons." : "Saved to your library.", has ? "info" : "success");
      return has ? s.filter((x) => x !== id) : [...s, id];
    });
  };

  const withSaved = LESSONS.map((l) => ({ ...l, saved: saved.includes(l.id) }));

  const filtered = useMemo(() => {
    let list = withSaved;
    if (tab === "saved") list = list.filter((l) => saved.includes(l.id));
    if (tab === "recent") list = list.filter((l) => RECENTLY_VIEWED.includes(l.id));
    if (subject !== "all") list = list.filter((l) => l.subject === subject);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((l) => (l.title + l.subject + l.instructor).toLowerCase().includes(q));
    return list;
  }, [tab, subject, query, saved, withSaved]);

  const reload = () => {
    setLoading(true);
    window.setTimeout(() => setLoading(false), 550);
  };

  return (
    <AppShell
      title="Learning centre"
      subtitle="Video lessons, structured study materials and six-week learning paths — sequenced by what your results say you keep getting wrong."
      actions={
        <Button
          variant="outline"
          onClick={() => {
            reload();
            toast("Library refreshed from local data.", "info");
          }}
        >
          Refresh library
        </Button>
      }
    >
      <Tabs
        layoutId="learning-tabs"
        value={tab}
        onChange={(v) => {
          setTab(v);
          reload();
        }}
        tabs={[
          { id: "all", label: "All lessons", count: LESSONS.length },
          { id: "saved", label: "Saved", count: saved.length },
          { id: "recent", label: "Recently viewed", count: RECENTLY_VIEWED.length },
          { id: "paths", label: "Learning paths", count: LEARNING_PATHS.length },
        ]}
      />

      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons, subjects, instructors…"
            aria-label="Search lessons"
            className="pl-9"
          />
        </div>

        {tab !== "paths" && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 thin-scroll">
            {SUBJECT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setSubject(c.id)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200",
                  subject === c.id
                    ? "border-navy bg-navy text-[#F2F9F5]"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                )}
              >
                {c.label}
                <span className="num ml-1.5 opacity-60">{c.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* learning paths */}
      {tab === "paths" ? (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {LEARNING_PATHS.map((p, i) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: i * 0.06 }}
            >
              <Card className="flex h-full flex-col p-5" hover>
                <div className="flex items-start justify-between gap-3">
                  <span className="num text-[11px] text-electric">
                    PATH {String(i + 1).padStart(2, "0")}
                  </span>
                  <Pill tone="neutral">{p.weeks} weeks</Pill>
                </div>
                <h3 className="mt-4 text-[16.5px] font-semibold leading-snug tracking-[-0.015em]">
                  {p.title}
                </h3>
                <p className="mt-2 text-[13px] text-muted">{p.note}</p>

                <div className="mt-5 grid grid-cols-2 gap-3 border-y border-line py-4">
                  <div>
                    <p className="label text-muted-warm">Lessons</p>
                    <p className="num mt-1 text-[17px] font-medium">{p.lessons}</p>
                  </div>
                  <div>
                    <p className="label text-muted-warm">Total time</p>
                    <p className="num mt-1 text-[17px] font-medium">{p.minutes} min</p>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="label text-muted-warm">Completion</span>
                    <span className="num text-[12.5px]">{p.progress}%</span>
                  </div>
                  <Progress value={p.progress} className="mt-2" />
                </div>

                <Button
                  className="mt-5 w-full"
                  variant="outline"
                  onClick={() => navigate(`/learning/${LESSONS[i % LESSONS.length].id}`)}
                >
                  {p.progress > 0 ? "Continue path" : "Start path"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Card>
            </motion.div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<FileText className="h-4.5 w-4.5" />}
            title={
              tab === "saved"
                ? "No saved lessons yet"
                : query
                  ? `Nothing matches “${query}”`
                  : "No lessons in this category"
            }
            description={
              tab === "saved"
                ? "Tap the bookmark on any lesson to keep it here for later — your library stays on this device."
                : "Clear the search or pick another subject to browse the full library."
            }
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setSubject("all");
                  setTab("all");
                }}
              >
                Show all lessons
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {/* continue watching */}
          {tab === "all" && subject === "all" && !query && (
            <section>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <span className="label text-muted-warm">Continue watching</span>
                  <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.02em]">
                    Pick up where you stopped
                  </h2>
                </div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {withSaved
                  .filter((l) => l.progress > 0 && l.progress < 100)
                  .map((l) => (
                    <LessonCard
                      key={l.id}
                      lesson={l}
                      onOpen={() => navigate(`/learning/${l.id}`)}
                      onToggleSave={() => toggleSave(l.id)}
                    />
                  ))}
              </div>
            </section>
          )}

          <section>
            <div className="flex items-end justify-between gap-4">
              <div>
                <span className="label text-muted-warm">
                  {tab === "saved"
                    ? "Saved lessons"
                    : tab === "recent"
                      ? "Recently viewed"
                      : "Lesson library"}
                </span>
                <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.02em]">
                  {filtered.length} lesson{filtered.length > 1 ? "s" : ""}
                </h2>
              </div>
              <span className="label hidden text-muted-warm sm:block">Sorted by relevance</span>
            </div>

            {loading ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <Card key={i} className="overflow-hidden">
                    <div className="skeleton aspect-[16/9] w-full rounded-none" />
                    <div className="space-y-3 p-4.5">
                      <div className="skeleton h-3 w-24 rounded" />
                      <div className="skeleton h-4 w-full rounded" />
                      <div className="skeleton h-3 w-3/4 rounded" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((l) => (
                  <LessonCard
                    key={l.id}
                    lesson={l}
                    onOpen={() => navigate(`/learning/${l.id}`)}
                    onToggleSave={() => toggleSave(l.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

/* ------------------------------------------------------- lesson detail */

export function LessonDetail({ id }: { id: string }) {
  const { navigate } = useRouter();
  const toast = useToast();
  const lesson = LESSONS.find((l) => l.id === id);
  const [playing, setPlaying] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [saved, setSaved] = useState(lesson?.saved ?? false);
  const [progress, setProgress] = useState(lesson?.progress ?? 0);

  if (!lesson) {
    return (
      <AppShell title="Lesson not found">
        <EmptyState
          icon={<FileText className="h-4.5 w-4.5" />}
          title="That lesson is not in the library"
          description="The link may be out of date, or the lesson was moved into another learning path."
          action={
            <Button onClick={() => navigate("/learning")}>
              Back to learning centre
              <ArrowRight className="h-4 w-4" />
            </Button>
          }
        />
      </AppShell>
    );
  }

  const related = LESSONS.filter((l) => l.id !== lesson.id && l.subject === lesson.subject);
  const others = LESSONS.filter((l) => l.id !== lesson.id && l.subject !== lesson.subject);

  return (
    <AppShell
      title={lesson.title}
      subtitle={`${lesson.subject} · ${lesson.instructor} · ${lesson.duration}`}
      actions={
        <>
          <Button variant="outline" onClick={() => navigate("/learning")}>
            <ArrowLeft className="h-4 w-4" />
            Library
          </Button>
          <Button
            variant={saved ? "outline" : "primary"}
            onClick={() => {
              setSaved((s) => !s);
              toast(saved ? "Removed from saved lessons." : "Saved to your library.", "info");
            }}
          >
            <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
            {saved ? "Saved" : "Save lesson"}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* mock player */}
          <div className="relative overflow-hidden rounded-[12px] bg-navy">
            <img
              src={lessonStill}
              alt={`Still frame from ${lesson.title}`}
              className="absolute inset-0 h-full w-full object-cover opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/60 to-navy/30" aria-hidden="true" />

            <div className="relative aspect-video w-full">
              <div className="absolute inset-0 grid place-items-center">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? "Pause lesson" : "Play lesson"}
                  className="grid h-16 w-16 place-items-center rounded-full bg-electric text-white shadow-[0_18px_40px_-16px_rgba(37,99,235,0.9)] transition-transform duration-300 hover:scale-105"
                >
                  {playing ? (
                    <Pause className="h-6 w-6" fill="currentColor" />
                  ) : (
                    <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />
                  )}
                </button>
              </div>

              <div className="absolute inset-x-0 bottom-0 px-4 pb-4 sm:px-5 sm:pb-5">
                <div className="flex items-center gap-3 text-white/85">
                  <span className="num text-[12px]">
                    {playing ? "06:12" : "00:00"}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={playing ? 34 : progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    aria-label="Lesson position"
                    className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/25 accent-[#08804F]"
                  />
                  <span className="num text-[12px]">{lesson.duration}</span>
                  <Volume2 className="hidden h-4 w-4 sm:block" />
                </div>
              </div>
            </div>

            <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 sm:px-5">
              <span className="flex items-center gap-2 text-[12.5px] text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-electric" aria-hidden="true" />
                Mock player — no copyrighted video is embedded in this build
              </span>
              <span className="flex gap-1.5">
                <button
                  onClick={() => setChapter((c) => Math.max(0, c - 1))}
                  aria-label="Previous chapter"
                  className="grid h-8 w-8 place-items-center rounded-[6px] border border-white/20 text-white/80 transition-colors hover:bg-white/10"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setChapter((c) => Math.min(lesson.chapters.length - 1, c + 1))}
                  aria-label="Next chapter"
                  className="grid h-8 w-8 place-items-center rounded-[6px] border border-white/20 text-white/80 transition-colors hover:bg-white/10"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Pill tone="blue">{lesson.subject}</Pill>
            <Pill tone="neutral">{lesson.level}</Pill>
            <Pill tone="neutral">{lesson.path}</Pill>
            <span className="num text-[12.5px] text-muted">{lesson.views} views</span>
          </div>

          <h2 className="display mt-4 text-[clamp(1.5rem,3vw,2.2rem)] font-semibold">
            {lesson.title}
          </h2>
          <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-muted">
            {lesson.summary}
          </p>

          <div className="mt-6 rounded-[10px] border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-4">
              <span className="label text-muted-warm">Your progress</span>
              <span className="num text-[13px] font-medium">{progress}%</span>
            </div>
            <Progress value={progress} className="mt-3" />
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button
                size="sm"
                onClick={() => {
                  setProgress(100);
                  toast("Lesson marked complete.", "success");
                }}
              >
                <Check className="h-3.5 w-3.5" />
                Mark complete
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setProgress(0);
                  setPlaying(false);
                  toast("Progress reset for this lesson.", "info");
                }}
              >
                Reset progress
              </Button>
            </div>
          </div>

          {/* chapters */}
          <div className="mt-6">
            <h3 className="text-[16.5px] font-semibold tracking-[-0.02em]">Chapters</h3>
            <ul className="mt-4 overflow-hidden rounded-[10px] border border-line bg-surface">
              {lesson.chapters.map((c, i) => (
                <li key={c.title} className="border-b border-line last:border-0">
                  <button
                    onClick={() => {
                      setChapter(i);
                      setPlaying(true);
                    }}
                    className={cn(
                      "flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors",
                      chapter === i ? "bg-electric/[0.06]" : "hover:bg-surface-2"
                    )}
                  >
                    <span
                      className={cn(
                        "num grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px]",
                        chapter === i
                          ? "border-electric bg-electric text-white"
                          : "border-line text-muted"
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-medium">{c.title}</span>
                      <span className="num block text-[12px] text-muted">
                        starts at {c.at}
                      </span>
                    </span>
                    <span className="num shrink-0 text-[12.5px] text-muted">{c.duration}</span>
                    <Play className="h-3.5 w-3.5 shrink-0 text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* resources */}
          <div className="mt-6">
            <h3 className="text-[16.5px] font-semibold tracking-[-0.02em]">Study materials</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {lesson.resources.map((r) => (
                <li key={r.name}>
                  <button
                    onClick={() => toast("Downloads are handled by the backend — not wired up yet.", "info")}
                    className="flex w-full items-center gap-3 rounded-[9px] border border-line bg-surface px-4 py-3.5 text-left transition-all hover:border-line-strong hover:bg-surface-2"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] border border-line bg-surface-2 text-electric">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{r.name}</span>
                      <span className="num block text-[12px] text-muted">
                        {r.type} · {r.size}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* sidebar */}
        <aside className="space-y-4">
          <Card className="p-5">
            <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
              In this learning path
            </h3>
            <p className="mt-1 text-[12.5px] text-muted">{lesson.path}</p>
            <ul className="mt-4 space-y-2.5">
              {[...related, ...others].slice(0, 5).map((l) => (
                <li key={l.id}>
                  <button
                    onClick={() => navigate(`/learning/${l.id}`)}
                    className="group flex w-full items-start gap-3 rounded-[7px] p-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="num shrink-0 pt-0.5 text-[11px] text-electric">
                      {l.subject.slice(0, 3).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium leading-snug">
                        {l.title}
                      </span>
                      <span className="num block text-[11.5px] text-muted">{l.duration}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <h3 className="text-[15px] font-semibold tracking-[-0.015em]">Next up</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              Based on your Physics accuracy of 63%, the platform recommends finishing this
              path before your next mock.
            </p>
            <Button className="mt-4 w-full" onClick={() => navigate("/cbt")}>
              Practise these concepts
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
