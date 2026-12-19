import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Feather,
  Hash,
  ListChecks,
  Sparkles,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button, Card, Pill } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { NOVELS, getNovel, novelSlug, type Chapter, type Novel } from "@/data/novels";
import { bank } from "@/lib/api";
import { cn } from "@/utils/cn";

/* Rights holders — shown on every novel page so no one can ever claim we
   pass the authors' work off as our own. Study guides only; never full text. */
const RIGHTS: Record<string, string> = {
  "Wounds to Wings":
    "© 2025 Aturhoro Ogheneruona J.O. & Centurion Communication Ltd. All rights reserved.",
  "Things Fall Apart":
    "© 1958 Chinua Achebe. All rights reserved. First published by William Heinemann (African Writers Series).",
  "Purple Hibiscus":
    "© 2003 Chimamanda Ngozi Adichie. All rights reserved. Published by Fourth Estate (HarperCollins).",
  "So the Path Does Not Die": "Study guide only. The novel remains the property of its author and publisher.",
  "Redemption Road": "Study guide only. The novel remains the property of its author and publisher.",
  "To Kill a Mockingbird": "Study guide only. The novel remains the property of its author and publisher.",
  "Path of Lucas: The Journey He Endured": "Study guide only. The novel remains the property of its author and publisher.",
};

/* ---------------------------------------------------------------- helpers */

/** The published jacket when we have it (Wounds to Wings is a set text
 * candidates must recognise on sight), else a quiet book-jacket placeholder. */
function Cover({ novel, className }: { novel: Novel; className?: string }) {
  if (novel.coverImage) {
    return (
      <div className={cn("relative overflow-hidden rounded-[6px]", className)}>
        <img
          src={novel.coverImage}
          alt={`${novel.title} by ${novel.author} — book cover`}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }
  const initials = novel.title
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <div
      className={cn("relative grid place-items-center overflow-hidden rounded-[6px]", className)}
      style={{ background: `linear-gradient(145deg, ${novel.cover.from}, ${novel.cover.to})` }}
    >
      {/* the spine */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[6px]"
        style={{ background: "linear-gradient(90deg, rgba(0,0,0,.45), transparent)" }}
      />
      <span
        aria-hidden
        className="display absolute inset-x-0 top-0 h-px"
        style={{ background: "linear-gradient(90deg, transparent, rgba(232,220,198,.5), transparent)" }}
      />
      <div className="px-3 text-center">
        <p
          className="display text-[clamp(1.4rem,6vw,2.1rem)] font-semibold leading-none tracking-tight"
          style={{ color: novel.cover.ink }}
        >
          {initials}
        </p>
        <p
          className="mt-2 text-[7.5px] font-medium uppercase leading-tight tracking-[0.18em]"
          style={{ color: novel.cover.ink, opacity: 0.72 }}
        >
          {novel.author}
        </p>
      </div>
    </div>
  );
}

/** A numbered chapter block that opens to the full detail. */
function ChapterCard({
  chapter,
  questionCount,
  onPractice,
  defaultOpen,
  guideUnit = "chapter",
  bookTotal,
}: {
  chapter: Chapter;
  questionCount: number | null;
  onPractice: () => void;
  defaultOpen?: boolean;
  guideUnit?: "chapter" | "section";
  bookTotal: number | null;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));

  return (
    <Card className="overflow-hidden p-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-start gap-4 p-4 text-left transition-colors hover:bg-surface-2 sm:p-5"
      >
        <span className="num mt-0.5 shrink-0 text-[13px] font-medium tabular-nums text-electric">
          {String(chapter.n).padStart(2, "0")}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="display text-[15.5px] font-semibold leading-snug">{chapter.title}</span>
            <span className="num text-[11px] text-muted">{chapter.pages}</span>
          </span>
          <span className="mt-1.5 block text-[13px] leading-relaxed text-muted">{chapter.gist}</span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {guideUnit === "chapter" && questionCount !== null && questionCount > 0 && (
            <span className="hidden items-center gap-1 rounded-full bg-electric/10 px-2 py-0.5 text-[10.5px] font-medium text-electric sm:flex">
              <ListChecks className="h-3 w-3" />
              {questionCount}
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted transition-transform duration-200",
              open && "rotate-180"
            )}
          />
        </span>
      </button>

      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          transition={{ duration: 0.22, ease: [0.2, 0.7, 0.3, 1] }}
          className="overflow-hidden border-t border-line"
        >
          <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[1.55fr_1fr]">
            {/* --- what happens --- */}
            <div>
              <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                <BookOpen className="h-3 w-3" /> What happens
              </h4>
              <ol className="mt-3 space-y-2.5">
                {chapter.beats.map((b, i) => (
                  <li key={i} className="flex gap-3 text-[13.5px] leading-[1.62]">
                    <span className="num mt-[3px] shrink-0 text-[10.5px] tabular-nums text-electric">
                      {i + 1}
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ol>

              <p className="mt-5 border-l-2 border-electric/40 pl-3 text-[13px] italic leading-relaxed text-muted">
                {chapter.soWhat}
              </p>
            </div>

            {/* --- details + quiz --- */}
            <div className="space-y-5">
              <div>
                <h4 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                  <Hash className="h-3 w-3" /> Worth memorising
                </h4>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {chapter.details.map((d, i) => (
                    <li key={i}>
                      <span className="inline-block rounded-full border border-line bg-bg-deep px-2.5 py-1 text-[11.5px] leading-none text-strong">
                        {d}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[6px] border border-line bg-bg-deep p-3.5">
                <p className="text-[12px] leading-relaxed text-muted">
                  {guideUnit === "section"
                    ? bookTotal === null
                      ? "Checking the practice questions available for this book…"
                      : bookTotal > 0
                        ? `This book has ${bookTotal} original practice question${bookTotal === 1 ? "" : "s"}. They are grouped by the whole text, not assigned to this study section.`
                        : "Book-specific practice questions are still being written."
                    : questionCount === null
                      ? "Checking how many questions we carry on this chapter…"
                      : questionCount > 0
                        ? `${questionCount} question${questionCount === 1 ? "" : "s"} in the bank come from this chapter.`
                        : "Questions for this chapter are still being written."}
                </p>
                <Button
                  size="sm"
                  variant={guideUnit === "section" ? (bookTotal ? "primary" : "outline") : (questionCount ? "primary" : "outline")}
                  disabled={guideUnit === "section" ? !bookTotal : !questionCount}
                  onClick={onPractice}
                  className="mt-3 w-full justify-center"
                >
                  {guideUnit === "section" ? "Practise questions for this book" : "Test yourself — exam questions"}
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
                <p className="mt-2 text-[11px] leading-snug text-muted">
                  Opens the available questions for this set text. The full novel is not reproduced here.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------- page */

export default function NovelPage({ slug }: { slug: string }) {
  const { navigate } = useRouter();
  const { user, ready } = useAuth();
  const novel = getNovel(slug);

  /** How many servable questions each chapter has — never hard-coded. */
  const [perChapter, setPerChapter] = useState<Record<number, number> | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    if (!novel) return;
    let alive = true;
    bank
      .novels()
      .then((r) => {
        const hit = r.novels?.find((n) => n.title === novel.title);
        if (alive && hit) setTotal(hit.questions);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [novel]);

  // Pull the chapter tally once, from the same endpoint the quiz uses.
  useEffect(() => {
    if (!novel) return;
    let alive = true;
    (async () => {
      const counts: Record<number, number> = {};
      try {
        const res = await bank.novelChapters(novel.title);
        if (!alive) return;
        for (const row of res.chapters || []) counts[row.chapter] = row.questions;
        setPerChapter(counts);
      } catch {
        if (alive) setPerChapter({});
      }
    })();
    return () => {
      alive = false;
    };
  }, [novel]);

  /* Practising a chapter opens the text's own question set. There is no
   * per-chapter filter in the API yet, so rather than pretend, the button
   * promises the text and the count above the button tells the truth about
   * which chapter a question came from (every explanation cites it). */
  const practice = () =>
    navigate(`/bank?subject=${encodeURIComponent(novel?.subject || "English")}&novel=${encodeURIComponent(novel?.title || "")}`);

  if (!novel) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-2xl px-5 py-24 text-center">
          <h1 className="display text-2xl font-semibold">That text is not on the list.</h1>
          <p className="mt-2 text-[14px] text-muted">
            We carry the set texts prescribed for JAMB, WAEC and NECO.
          </p>
          <Button className="mt-6" onClick={() => navigate("/novels")}>
            See the set texts
          </Button>
        </div>
      </PublicShell>
    );
  }

  const body = (
    <div className="mx-auto max-w-[1180px] px-4 pb-20 pt-4 sm:px-6 lg:px-8">
      {/* ---------------------------------------------------------- hero */}
      <button
        onClick={() => navigate("/novels")}
        className="mb-5 inline-flex items-center gap-1.5 text-[12.5px] text-muted transition-colors hover:text-strong"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All set texts
      </button>

      <div className="relative overflow-hidden rounded-[10px] border border-line">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ background: `linear-gradient(135deg, ${novel.cover.from} 0%, ${novel.cover.to} 62%)` }}
        />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 82% 18%, rgba(232,220,198,.55), transparent 42%)",
          }}
        />
        <div className="relative grid gap-6 p-5 sm:p-8 lg:grid-cols-[176px_1fr] lg:gap-9">
          <Cover novel={novel} className="h-[214px] w-[156px] lg:h-[236px] lg:w-[176px]" />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {novel.exams.map((e) => (
                <span
                  key={e}
                  className="rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#1f0b08]/85 backdrop-blur"
                >
                  {e} {novel.year}
                </span>
              ))}
              <span className="rounded-full bg-black/[0.07] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#1f0b08]/70">
                Set text
              </span>
            </div>

            <h1
              className="display mt-3 text-[clamp(1.7rem,4.4vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.02em]"
              style={{ color: novel.cover.ink }}
            >
              {novel.title}
            </h1>
            <p className="mt-1.5 text-[13px] leading-snug" style={{ color: novel.cover.ink, opacity: 0.66 }}>
              {novel.subtitle}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px]" style={{ color: novel.cover.ink, opacity: 0.8 }}>
              <span className="inline-flex items-center gap-1.5">
                <Feather className="h-3.5 w-3.5" /> {novel.author}
              </span>
              <span aria-hidden className="opacity-40">·</span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" /> {novel.narrator}
              </span>
              <span aria-hidden className="opacity-40">·</span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" /> {novel.chapters.length} {novel.guideUnit === "section" ? "study sections" : "chapters"}
              </span>
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={practice} className="shadow-none">
                Practise all {total ?? "…"} questions
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                onClick={practice}
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                {novel.guideUnit === "section" ? "Start with the first section" : "Start from Chapter 1"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* --------------------------------------------------------- blurb */}
      <div className="mt-9 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {/* drop cap: the first paragraph should read like a book, not a card */}
          <p className="reading-body reading-drop text-strong">{novel.blurb}</p>

          <div className="mt-6 rounded-[8px] border border-line bg-bg-deep p-4">
            <p className="flex items-start gap-2 text-[13px] leading-relaxed text-muted">
              <Sparkles className="mt-[3px] h-3.5 w-3.5 shrink-0 text-flag" />
              <span>
                {novel.expectedInExam > 0 ? (
                  <>
                    <span className="font-medium text-strong">
                      JAMB's current Use of English reading text.
                    </span>{" "}
                    Practise the novel questions alongside the original book; the question count in our bank is shown separately below.
                  </>
                ) : novel.exams.some((exam) => ["JAMB", "WAEC", "NECO"].includes(exam)) ? (
                  <>
                    <span className="font-medium text-strong">
                      Prescribed Literature prose set text for {novel.exams.join(" / ")}.
                    </span>{" "}
                    Use these original revision notes with the complete book. This page does not reproduce the novel.
                  </>
                ) : (
                  <>
                    <span className="font-medium text-strong">
                      A core text for Arts and Literature students.
                    </span>{" "}
                    Read it for class discussions, essay answers and your school's literature exams —
                    the notes below keep key ideas in one place.
                  </>
                )}
              </span>
            </p>
          </div>

          {/* --------------------------------------------------- chapters */}
          <div className="mt-9">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <h2 className="display text-[19px] font-semibold tracking-tight">
                  {novel.guideUnit === "section" ? "Study guide sections" : "Chapter by chapter"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {novel.guideUnit === "section"
                    ? "Tap a section for an original plot overview, key details and themes. These are study sections, not invented chapter summaries."
                    : "Tap any chapter to read the events, names and details that matter. This is a study guide, not the full novel."}
                </p>
              </div>
              <span className="hidden text-[11.5px] text-muted sm:block">
                {novel.guideUnit === "section"
                  ? (total === null ? "Checking questions…" : `${total} practice questions`)
                  : `${perChapter ? Object.keys(perChapter).length : "—"} of ${novel.chapters.length} chapters with questions`}
              </span>
            </div>

            <div className="space-y-2.5">
              {novel.chapters.map((c, i) => (
                <ChapterCard
                  key={c.n}
                  chapter={c}
                  questionCount={perChapter ? (perChapter[c.n] ?? 0) : null}
                  bookTotal={total}
                  guideUnit={novel.guideUnit || "chapter"}
                  onPractice={practice}
                  defaultOpen={i === 0}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------- sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="p-4">
            <h3 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
              <Users className="h-3 w-3" /> Who's who
            </h3>
            <ul className="mt-3 space-y-2.5">
              {novel.characters.map((c) => (
                <li key={c.name} className="text-[12px] leading-[1.55]">
                  <span className="font-medium text-strong">{c.name}</span>
                  <span className="text-muted"> — {c.role}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <h3 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
              <CheckCircle2 className="h-3 w-3" /> Themes
            </h3>
            <ul className="mt-3 space-y-2.5">
              {novel.themes.map((t) => (
                <li key={t.name} className="text-[12px] leading-[1.55]">
                  <span className="font-medium text-strong">{t.name}.</span>{" "}
                  <span className="text-muted">{t.note}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">Setting</h3>
            <p className="mt-2 text-[12px] leading-[1.6] text-muted">{novel.setting}</p>
          </Card>

          <Card className="p-4">
            <h3 className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
              <BookOpen className="h-3 w-3" /> Rights & credit
            </h3>
            <p className="mt-3 text-[11.5px] font-medium leading-[1.6] text-strong">
              {novel.title} {RIGHTS[novel.title] ?? "© the author & publisher. All rights reserved."}
            </p>
            <p className="mt-2 text-[11px] leading-[1.55] text-muted">
              This page is an ACQUIRED PREP study guide — chapter summaries and exam notes only.
              It is <em>not</em> the original book, and no part of the story is claimed as our
              own. All rights to the story remain with the author and publisher. Students should
              read the original text alongside these notes.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );

  if (ready && user) {
    return (
      <AppShell title={novel.title} subtitle={`${novel.author} · ${novel.year} set text`} chromeless>
        {body}
      </AppShell>
    );
  }
  return <PublicShell>{body}</PublicShell>;
}

/* --------------------------------------------------------- novels index */

const examTone = (e: string): "blue" | "green" | "amber" | "red" | "neutral" =>
  e === "JAMB" ? "blue" : e === "Arts" ? "amber" : e === "WAEC" ? "green" : e === "NECO" ? "red" : "neutral";

export function NovelsIndex() {
  const { navigate } = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<string | null>(null);

  useEffect(() => {
    bank
      .novels()
      .then((r) => {
        const m: Record<string, number> = {};
        for (const n of r.novels || []) m[n.title] = n.questions;
        setCounts(m);
      })
      .catch(() => {});
  }, []);

  const tags = Array.from(new Set(NOVELS.flatMap((n) => n.exams)));
  const shown = filter ? NOVELS.filter((n) => n.exams.includes(filter)) : NOVELS;

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-20 pt-4 sm:px-6 lg:px-8">
      <h1 className="display text-[clamp(1.5rem,3vw,2rem)]">Set texts</h1>
      <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted">
        Explore the prose set texts prescribed for JAMB, WAEC and NECO, plus classics our Arts
        and Literature students read. Use the study guides, then practise the questions available
        for each book.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {[null, ...tags].map((t) => (
          <button
            key={t ?? "all"}
            onClick={() => setFilter(t)}
            className={cn(
              "rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors",
              filter === t
                ? "border-brand bg-brand text-white"
                : "border-line bg-surface text-muted hover:text-text"
            )}
          >
            {t ?? "All"}
          </button>
        ))}
        {filter && (
          <span className="ml-1 text-[11px] text-muted">
            {shown.length} text{shown.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((n) => (
          <Card key={n.title} hover className="overflow-hidden p-0">
            <button
              onClick={() => navigate(`/novels/${novelSlug(n.title)}`)}
              className="flex w-full gap-4 p-4 text-left"
            >
              <Cover novel={n} className="h-[104px] w-[74px] shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-1">
                  {n.exams.map((e) => (
                    <Pill key={e} tone={examTone(e)} className="!px-1.5 !py-0.5 !text-[9.5px]">
                      {e}
                    </Pill>
                  ))}
                </div>
                <h3 className="display mt-1.5 text-[14px] font-semibold leading-snug">{n.title}</h3>
                <p className="mt-0.5 text-[11.5px] text-muted">{n.author}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-electric">
                  <ListChecks className="h-3 w-3" />
                  {counts[n.title] ?? "—"} questions · {n.chapters.length} {n.guideUnit === "section" ? "study sections" : "chapters"}
                </p>
              </div>
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
}
