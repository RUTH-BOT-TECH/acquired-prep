import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CloudOff,
  Download,
  HardDriveDownload,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  WifiOff,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button, Card, Input, Pill, useToast } from "@/lib/ui";
import { useAuth } from "@/lib/auth";
import { cn } from "@/utils/cn";
import { renderQuestionText } from "@/lib/mathrender";
import { PassportCard } from "@/components/Passport";
import {
  cachedSlugs,
  clearPacks,
  downloadPacks,
  isCached,
  loadPack,
  readPackIndex,
  swReady,
  type PackIndex,
  type PackQuestion,
} from "@/lib/packs";

/* Offline study.
 *
 * The packs were being built and served for months, and nothing in this app
 * ever asked for one: "Study offline" opened a page that said to download a
 * pack and offered no way to do it. The old vanilla-JS client handled it; the
 * React rewrite did not, and the feature vanished without a single error.
 *
 * This page downloads packs through the service worker (Cache API, so they
 * survive a reload), shows the real size before the tap — English alone is
 * ~500 KB gzipped, which matters on a metered connection — and then reads the
 * pack straight out of the cache so it can be practised with the radio off.
 */

function kb(n: number) {
  return n >= 1024 ? `${(n / 1024).toFixed(1)} MB` : `${Math.round(n)} KB`;
}

/* ------------------------------------------------------------------ reader */

function PackReader({ slug, title, onBack }: { slug: string; title: string; onBack: () => void }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<PackQuestion[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadPack(slug)
      .then((list) => {
        if (!alive) return;
        // shuffle once, so a second session is not the same order
        const shuffled = [...list].sort(() => Math.random() - 0.5);
        setRows(shuffled);
      })
      .catch((e) => alive && setErr(e instanceof Error ? e.message : "Could not open the pack."));
    return () => {
      alive = false;
    };
  }, [slug]);

  if (err) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <WifiOff className="mx-auto h-8 w-8 text-flag" />
        <h1 className="display mt-4 text-xl font-semibold">This pack is not on the device.</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{err}</p>
        <Button className="mt-6" onClick={onBack}>
          Back to packs
        </Button>
      </div>
    );
  }

  if (!rows) {
    return (
      <div className="grid place-items-center py-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p className="text-[13.5px] text-muted">That pack is empty.</p>
        <Button className="mt-6" onClick={onBack}>
          Back to packs
        </Button>
      </div>
    );
  }

  const q = rows[i];
  const correct = picked !== null && picked === q.a;

  return (
    <div className="mx-auto max-w-[760px] px-4 pb-24 pt-4 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-strong"
        >
          <RotateCcw className="h-3.5 w-3.5 rotate-180" /> Packs
        </button>
        <div className="flex items-center gap-2">
          {/* The same slip the online paper carries. Offline is exactly where
              a candidate cannot open Settings, so it only shows a face they
              already stored — never a dead "add photo" control. */}
          {user?.avatar && <PassportCard name={user.name} phone={user.phone} avatar={user.avatar} compact />}
          <Pill tone="green" className="!text-[10px]">
            <CloudOff className="mr-1 h-3 w-3" /> offline
          </Pill>
          <span className="num text-[11.5px] text-muted">
            {i + 1} / {rows.length}
          </span>
        </div>
      </div>

      <h1 className="display mt-4 text-[15px] font-semibold text-muted">{title}</h1>

      <Card className="mt-3 p-5">
        {/* The pack is stored exactly as the bank serves it, TeX and all, so it
            has to go through the same renderer as the online bank or a maths
            question arrives as 'If angle $$\theta$$ is 135o'. */}
        <div
          className="q-text text-[15.5px] leading-[1.7] [&_.math]:text-[1em]"
          dangerouslySetInnerHTML={{ __html: renderQuestionText(q.q) }}
        />

        <div className="mt-4 space-y-2">
          {Object.entries(q.o).map(([letter, text]) => {
            const isPicked = picked === letter;
            const isAnswer = letter === q.a;
            return (
              <button
                key={letter}
                disabled={picked !== null}
                onClick={() => setPicked(letter)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-[7px] border px-3.5 py-3 text-left text-[14px] transition-colors",
                  picked === null && "hover:border-line-strong hover:bg-surface-2",
                  picked !== null && isAnswer && "border-correct bg-correct/10",
                  picked !== null && isPicked && !isAnswer && "border-wrong bg-wrong/10",
                  picked !== null && !isPicked && !isAnswer && "opacity-55"
                )}
              >
                <span className="num mt-px shrink-0 text-[11.5px] uppercase text-muted">{letter}</span>
                <span
                  className="min-w-0 flex-1"
                  dangerouslySetInnerHTML={{ __html: renderQuestionText(text) }}
                />
                {picked !== null && isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0 text-correct" />}
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div className="mt-4 rounded-[7px] border border-line bg-bg-deep p-3.5">
            <p className="text-[12px] font-semibold text-strong">
              {correct ? "Correct." : `Not quite — the answer is ${q.a}.`}
            </p>
            {q.e ? (
              <div
                className="mt-1.5 text-[12.5px] leading-relaxed text-muted"
                dangerouslySetInnerHTML={{ __html: renderQuestionText(q.e) }}
              />
            ) : (
              <p className="mt-1.5 text-[12.5px] text-muted">This question carries no explanation.</p>
            )}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <span className="text-[11.5px] text-muted">{q.y ? `JAMB ${q.y}` : ""}</span>
          <Button
            size="sm"
            onClick={() => {
              setPicked(null);
              setI((n) => (n + 1) % rows.length);
            }}
          >
            Next <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------- page */

function OfflineInner() {
  const toast = useToast();
  const [index, setIndex] = useState<PackIndex | null>(null);
  const [have, setHave] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ slug: string; title: string } | null>(null);
  const [supported, setSupported] = useState(true);

  const refreshHave = async (subjects: { slug: string }[]) => {
    const map = await cachedSlugs(subjects.map((s) => s.slug));
    setHave(map);
  };

  useEffect(() => {
    setSupported(swReady());
    readPackIndex().then((idx) => {
      setIndex(idx);
      if (idx) refreshHave(idx.subjects);
    });
  }, []);

  const filtered = useMemo(() => {
    const list = index?.subjects || [];
    const q = query.trim().toLowerCase();
    return q ? list.filter((s) => s.subject.toLowerCase().includes(q)) : list;
  }, [index, query]);

  const savedCount = Object.values(have).filter(Boolean).length;
  const savedKb = (index?.subjects || [])
    .filter((s) => have[s.slug])
    .reduce((a, s) => a + s.kb, 0);

  const grab = async (slug: string, subject: string) => {
    setBusy((b) => ({ ...b, [slug]: true }));
    try {
      const res = await downloadPacks([slug]);
      // Trust the cache itself, not the worker's word for it.
      const ok = await isCached(slug);
      setHave((h) => ({ ...h, [slug]: ok }));
      if (ok) toast(`${subject} saved for offline.`, "success");
      else if (res.failed.length) toast(`${subject} could not be downloaded. Check your connection.`, "error");
      else toast("The download did not finish.", "error");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Download failed.", "error");
    } finally {
      setBusy((b) => ({ ...b, [slug]: false }));
    }
  };

  const grabAll = async () => {
    const slugs = (index?.subjects || []).filter((s) => !have[s.slug]).map((s) => s.slug);
    if (!slugs.length) return;
    const total = (index?.subjects || [])
      .filter((s) => !have[s.slug])
      .reduce((a, s) => a + s.kb, 0);
    // A full pack is ~1.5 MB compressed. Ask before spending that on mobile data.
    if (!window.confirm(`Download ${slugs.length} packs, about ${kb(total)} of data?`)) return;
    for (const s of slugs) await grab(s, "Pack");
    const now = await cachedSlugs(slugs);
    const missed = slugs.filter((s) => !now[s]).length;
    await refreshHave(index!.subjects);
    toast(
      missed ? `${missed} pack${missed === 1 ? "" : "s"} did not download.` : "Every pack is on the device.",
      missed ? "error" : "success"
    );
  };

  const wipe = async () => {
    if (!window.confirm("Remove every downloaded pack from this device?")) return;
    await clearPacks();
    if (index) await refreshHave(index.subjects);
    toast("Offline packs cleared.", "success");
  };

  if (open) {
    return <PackReader slug={open.slug} title={open.title} onBack={() => setOpen(null)} />;
  }

  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-24 pt-4 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-[clamp(1.5rem,3vw,2rem)]">Study offline</h1>
          <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
            Download a subject once and practise it with no connection. Packs stay on this
            device until you remove them.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={grabAll} disabled={!supported}>
            <HardDriveDownload className="mr-1.5 h-3.5 w-3.5" /> Download all
          </Button>
          {savedCount > 0 && (
            <Button variant="ghost" size="sm" onClick={wipe}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Clear
            </Button>
          )}
        </div>
      </div>

      {!supported && (
        <div className="mt-4 flex items-start gap-2 rounded-[8px] border border-flag/30 bg-flag/[0.07] px-4 py-3 text-[12.5px] text-flag">
          <WifiOff className="mt-px h-4 w-4 shrink-0" />
          <span>
            Offline storage is not ready yet. It switches on a moment after the first visit —
            reload this page and it will work.
          </span>
        </div>
      )}

      {savedCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[8px] border border-correct/25 bg-correct/[0.07] px-4 py-2.5 text-[12.5px] text-correct">
          <CheckCircle2 className="h-4 w-4" />
          <span>
            <span className="font-semibold">{savedCount}</span> pack
            {savedCount === 1 ? "" : "s"} on this device · {" "}
            <span className="num">{kb(savedKb)}</span> of data
          </span>
        </div>
      )}

      <div className="relative mt-5 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a subject"
          className="pl-9"
        />
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((s) => {
          const cached = have[s.slug];
          const loading = busy[s.slug];
          return (
            <Card key={s.slug} className="flex flex-col p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="text-[18px] leading-none">{s.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold">{s.subject}</p>
                  <p className="num mt-0.5 text-[11px] text-muted">
                    {s.count.toLocaleString()} questions · {kb(s.kb)}
                  </p>
                </div>
                {cached && <CheckCircle2 className="h-4 w-4 shrink-0 text-correct" />}
              </div>

              <div className="mt-3 flex gap-2">
                {cached ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 justify-center"
                    onClick={() => setOpen({ slug: s.slug, title: s.subject })}
                  >
                    Practise
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="flex-1 justify-center"
                    disabled={loading || !supported}
                    onClick={() => grab(s.slug, s.subject)}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Saving…
                      </>
                    ) : (
                      <>
                        <Download className="mr-1.5 h-3.5 w-3.5" /> Download
                      </>
                    )}
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {index && (
        <p className="mt-6 text-[11.5px] leading-relaxed text-muted">
          {index.totalQuestions.toLocaleString()} questions across {index.subjects.length}{" "}
          subjects · updated {new Date(index.built).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
          . Set-text questions are included.
        </p>
      )}
    </div>
  );
}

export default function OfflinePage() {
  const { user, ready } = useAuth();
  if (ready && user) {
    return (
      <AppShell title="Study offline" subtitle="Download once, practise anywhere." chromeless>
        <OfflineInner />
      </AppShell>
    );
  }
  return (
    <PublicShell>
      <OfflineInner />
    </PublicShell>
  );
}
