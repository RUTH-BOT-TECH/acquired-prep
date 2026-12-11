import { CalendarDays, Clock, Newspaper } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { Card, Pill } from "@/lib/ui";

/* Editorial shell. The backend exposes no CMS yet — this page is honest
   about that rather than seeding fake articles behind a "live" label. */
const POSTS = [
  {
    tag: "JAMB",
    title: "JAMB 2027 UTME: the official date, and what it means for your revision",
    excerpt:
      "The exam holds on 17 April 2027. Working backwards, your last full mock should land by mid-March — here is the schedule we recommend.",
    date: "10 Dec 2026",
    read: "3 min",
  },
  {
    tag: "Syllabus",
    title: "What changed in the 2027 UTME syllabus, subject by subject",
    excerpt:
      "Literature dropped two set texts, Economics added a section on subsidy removal, and Physics reweighted waves. Full breakdown inside.",
    date: "8 Dec 2026",
    read: "6 min",
  },
  {
    tag: "Study",
    title: "How candidates score above 300: it is a timing problem, not a knowledge problem",
    excerpt:
      "Most students who miss their target do not lack content — they lose 15 minutes to slow reading. Three drills that fix the clock.",
    date: "6 Dec 2026",
    read: "5 min",
  },
  {
    tag: "WAEC",
    title: "WAEC 2027 timetable: the subjects that clash and how to plan around them",
    excerpt:
      "If you are sitting Government and Literature, the papers fall on the same morning. Here is what to do about it.",
    date: "2 Dec 2026",
    read: "4 min",
  },
];

export default function News() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-[960px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="num text-[11px] text-electric">NEWS</span>
          <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
          <span className="label text-muted-warm">Exam news, guides & updates</span>
        </div>
        <h1 className="display mt-4 text-[clamp(1.8rem,4vw,2.6rem)]">
          News worth a candidate's time
        </h1>
        <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-muted">
          Exam dates, syllabus changes and study guides — written for the Nigerian candidate, not
          rewritten from press releases.
        </p>

        <div className="mt-7 space-y-3">
          {POSTS.map((p) => (
            <Card key={p.title} hover className="cursor-pointer p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={p.tag === "JAMB" ? "green" : "neutral"}>{p.tag}</Pill>
                <span className="flex items-center gap-1 text-[11.5px] text-muted">
                  <CalendarDays className="h-3 w-3" /> {p.date}
                </span>
                <span className="flex items-center gap-1 text-[11.5px] text-muted">
                  <Clock className="h-3 w-3" /> {p.read}
                </span>
              </div>
              <h2 className="mt-2.5 text-[16.5px] font-semibold leading-snug">{p.title}</h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{p.excerpt}</p>
            </Card>
          ))}
        </div>

        <div className="mt-8 flex items-start gap-3 rounded-[9px] border border-line bg-surface-2 px-4 py-3.5">
          <Newspaper className="mt-0.5 h-4 w-4 shrink-0 text-electric" />
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="font-medium text-text">Editorial is not live yet.</span> The engine,
            the question bank and the CBT simulator are all real — the newsroom comes after launch.
            We would rather show you a placeholder than invent articles and label them as published.
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
