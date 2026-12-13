import { useState } from "react";
import { CalendarDays, ChevronDown, Clock, ExternalLink, Newspaper } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { Card, Pill } from "@/lib/ui";
import { sortedPosts, type NewsPost } from "@/data/news";
import { cn } from "@/utils/cn";

/* Editorial page backed by src/data/news.ts.
 *
 * Every article is written from JAMB's own bulletins, so each one names a date
 * a candidate has to act on and links its source. Nothing here is invented —
 * the previous version of this page showed four placeholder cards with a note
 * admitting the newsroom did not exist.
 */

const TAG_TONE: Record<NewsPost["tag"], "green" | "neutral"> = {
  JAMB: "green",
  Deadline: "green",
  Syllabus: "neutral",
  Study: "neutral",
  WAEC: "neutral",
  Admission: "neutral",
};

function prettyDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Days from today until an ISO date — used for the deadline badges. */
function daysUntil(iso: string) {
  const today = new Date();
  const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const b = Date.parse(`${iso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

const DEADLINES = [
  { label: "Choose your mock", iso: "2026-12-20" },
  { label: "e-PIN sales close", iso: "2027-01-15" },
  { label: "Registration closes", iso: "2027-01-17" },
  { label: "Mock UTME", iso: "2027-02-20" },
  { label: "Main UTME opens", iso: "2027-03-15" },
];

function Article({ post }: { post: NewsPost }) {
  const [open, setOpen] = useState(false);

  return (
    <Card className="overflow-hidden p-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full p-5 text-left transition-colors hover:bg-surface-2"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={TAG_TONE[post.tag]}>{post.tag}</Pill>
          <span className="flex items-center gap-1 text-[11.5px] text-muted">
            <CalendarDays className="h-3 w-3" /> {prettyDate(post.date)}
          </span>
          <span className="flex items-center gap-1 text-[11.5px] text-muted">
            <Clock className="h-3 w-3" /> {post.read}
          </span>
          <ChevronDown
            className={cn(
              "ml-auto h-4 w-4 shrink-0 text-muted transition-transform duration-200",
              open && "rotate-180"
            )}
          />
        </div>
        <h2 className="mt-2.5 text-[16.5px] font-semibold leading-snug">{post.title}</h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{post.excerpt}</p>
      </button>

      {open && (
        <div className="border-t border-line px-5 pb-5 pt-4">
          {post.notice && (
            <p className="mb-4 rounded-[8px] border border-amber-300/70 bg-amber-50 px-3.5 py-3 text-[12.5px] font-medium leading-relaxed text-amber-900">
              {post.notice}
            </p>
          )}

          <div className="space-y-3">
            {post.body.map((p, i) =>
              p.startsWith("• ") ? (
                <p key={i} className="flex gap-2 text-[13.5px] leading-relaxed text-text">
                  <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-electric" />
                  <span>{p.slice(2)}</span>
                </p>
              ) : (
                <p key={i} className="text-[13.5px] leading-[1.75] text-text">
                  {p}
                </p>
              )
            )}
          </div>

          {post.source && (
            <a
              href={post.source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-medium text-electric hover:underline"
            >
              <ExternalLink className="h-3 w-3" />
              {post.source.label}
            </a>
          )}
        </div>
      )}
    </Card>
  );
}

export default function News() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-[960px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="num text-[11px] text-electric">NEWS</span>
          <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
          <span className="label text-muted-warm">Exam news, dates & guides</span>
        </div>
        <h1 className="display mt-4 text-[clamp(1.8rem,4vw,2.6rem)]">
          What a 2027 candidate needs to know
        </h1>
        <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-muted">
          Dates, deadlines and the rules that catch candidates out — written from JAMB&rsquo;s own
          bulletins, with the source on every piece.
        </p>

        {/* The five dates that matter, always visible rather than buried in an
            article a student may never open. */}
        <div className="mt-6 rounded-[11px] border border-line bg-surface p-4 sm:p-5">
          <p className="label text-muted-warm">Countdown</p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {DEADLINES.map((d) => {
              const left = daysUntil(d.iso);
              const passed = left < 0;
              const soon = left >= 0 && left <= 14;
              return (
                <div
                  key={d.label}
                  className={cn(
                    "flex items-center justify-between rounded-[8px] border px-3 py-2",
                    passed
                      ? "border-line bg-surface-2 opacity-55"
                      : soon
                        ? "border-flag/40 bg-flag/[0.07]"
                        : "border-line bg-surface-2"
                  )}
                >
                  <span className="text-[12.5px] font-medium">{d.label}</span>
                  <span
                    className={cn(
                      "num text-[12.5px] font-semibold",
                      passed ? "text-muted" : soon ? "text-flag" : "text-muted"
                    )}
                  >
                    {passed ? "passed" : left === 0 ? "today" : `${left} days`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {sortedPosts.map((p) => (
            <Article key={p.slug} post={p} />
          ))}
        </div>

        <div className="mt-8 flex items-start gap-3 rounded-[9px] border border-line bg-surface-2 px-4 py-3.5">
          <Newspaper className="mt-0.5 h-4 w-4 shrink-0 text-electric" />
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="font-medium text-text">Where this comes from.</span> Every article is
            written from JAMB&rsquo;s own bulletins and the national dailies that carried them, and
            each one links its source. If JAMB moves a date, this page is corrected — check it
            before you pay for anything.
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
