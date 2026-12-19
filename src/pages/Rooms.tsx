import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  CheckCircle2,
  Flag,
  ImagePlus,
  MessageCircle,
  Mic,
  Radio,
  Send,
  Sparkles,
  Users,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useRequireAuth } from "@/lib/auth";
import {
  community,
  rooms as roomsApi,
  type CommunityComment,
  type CommunityNotification,
  type CommunityQuestion,
  type RoomInfo,
} from "@/lib/api";
import { Button, Card, EmptyState, Pill, Skeleton, Textarea } from "@/lib/ui";
import { cn } from "@/utils/cn";

const SUBJECT_LABEL: Record<string, string> = {};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function apiError(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/* ------------------------------------------------------------- question */

function QuestionCard({
  q,
  subjectName,
  canModerate,
  onHelped,
}: {
  q: CommunityQuestion;
  subjectName: string;
  canModerate: boolean;
  onHelped: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<CommunityComment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await community.question(q.id);
      setComments(r.comments);
    } catch (e) {
      setErr(apiError(e, "Could not load the comments"));
    }
  }, [q.id]);

  useEffect(() => {
    if (open && comments === null) void load();
  }, [open, comments, load]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr("");
    try {
      const r = await community.comment(q.id, text.trim());
      setComments((prev) => [...(prev || []), r.comment]);
      setText("");
      onHelped(q.id);
    } catch (e) {
      setErr(apiError(e, "Could not post your comment"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand">
          {(q.user_name || "?").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-text">{q.user_name || "Student"}</span>
            <Pill tone="blue">{subjectName}</Pill>
            {q.helped ? (
              <Pill tone="green">
                <CheckCircle2 className="mr-1 inline h-3 w-3" /> Helped
              </Pill>
            ) : null}
            <span className="text-xs text-muted">{timeAgo(q.created_at)}</span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-text">{q.body}</p>
          {q.image ? (
            <img
              src={q.image}
              alt="question"
              className="mt-2 max-h-80 rounded-lg border border-line object-contain"
            />
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text"
            >
              <MessageCircle className="h-4 w-4" />
              {q.comment_count ?? 0} {q.comment_count === 1 ? "comment" : "comments"}
            </button>
            <button
              onClick={() => {
                if (window.confirm("Report this question to the admins?")) {
                  void community
                    .report({ kind: "question", target_id: q.id, reason: "reported from feed" })
                    .then(() => window.alert("Thanks — an admin will review it."))
                    .catch((e) => window.alert(apiError(e, "Could not send the report")));
                }
              }}
              className="flex items-center gap-1.5 text-xs text-muted hover:text-wrong"
            >
              <Flag className="h-3.5 w-3.5" /> Report
            </button>
            {canModerate ? (
              <button
                onClick={() => {
                  if (window.confirm("Delete this question? Its comments will go too.")) {
                    void community
                      .remove(q.id)
                      .then(() => onHelped(q.id))
                      .catch((e) => window.alert(apiError(e, "Could not delete the question")));
                  }
                }}
                className="flex items-center gap-1.5 text-xs font-medium text-wrong/80 hover:text-wrong"
                aria-label="Delete your question"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            ) : null}
          </div>

          {open && (
            <div className="mt-3 border-t border-line pt-3">
              {comments === null ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <div className="space-y-3">
                  {comments.map((c) => (
                    <div key={c.id} className="rounded-lg bg-bg p-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-text">{c.user_name || "Student"}</span>
                        {c.accepted ? <Pill tone="green">Solved it</Pill> : null}
                        <span className="text-[11px] text-muted">{timeAgo(c.created_at)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-text">{c.body}</p>
                      {canModerate && !q.helped ? (
                        <button
                          onClick={() => {
                            void community
                              .markHelped(q.id, c.id)
                              .then(() => onHelped(q.id))
                              .catch((e) => setErr(apiError(e, "Could not mark as helped")));
                          }}
                          className="mt-1.5 text-[11px] font-semibold text-correct hover:underline"
                        >
                          This solved it ✓
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {comments.length === 0 ? (
                    <p className="text-xs text-muted">No comments yet — be the first to help.</p>
                  ) : null}
                  {err ? <p className="text-xs text-wrong">{err}</p> : null}
                  <div className="flex items-end gap-2">
                    <Textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Write a comment…"
                      rows={2}
                      className="flex-1"
                    />
                    <Button size="sm" onClick={send} loading={busy} disabled={!text.trim()}>
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------- the page */

export default function Rooms() {
  const { user, ready } = useRequireAuth();
  const [tab, setTab] = useState<"questions" | "rooms">("questions");
  const [roomList, setRoomList] = useState<RoomInfo[]>([]);
  const [voiceReady, setVoiceReady] = useState(false);
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [subject, setSubject] = useState("");
  const [askSubject, setAskSubject] = useState("general");
  const [askBody, setAskBody] = useState("");
  const [askImage, setAskImage] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isPremium = Boolean(user?.premium);
  const subjectName = (slug: string) =>
    roomList.find((r) => r.slug === slug)?.name || slug.replace(/-/g, " ");

  const refresh = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [q, r] = await Promise.all([
        community.questions(subject, 30),
        roomsApi.list(),
      ]);
      setQuestions(q.questions);
      setRoomList(r.rooms);
      setVoiceReady(r.voiceReady);
    } catch (e) {
      setErr(apiError(e, "Could not load the Study Rooms"));
    } finally {
      setLoading(false);
    }
  }, [subject]);

  useEffect(() => {
    if (ready) void refresh();
  }, [ready, refresh]);

  // Occupancy is live data: refresh it quietly every 20s (and whenever the
  // tab comes back to the front) so "N in the room" is never a stale lie.
  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      roomsApi
        .list()
        .then((r) => {
          setRoomList(r.rooms);
          setVoiceReady(r.voiceReady);
        })
        .catch(() => undefined);
    };
    const t = window.setInterval(tick, 20000);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || !isPremium) return;
    community
      .notifications()
      .then((r) => setNotifications(r.notifications.filter((n) => !n.read_at)))
      .catch(() => undefined);
  }, [ready, isPremium]);

  const pickImage = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setErr("The question image must be a PNG, JPG or WEBP");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErr("That image is over 3 MB — please choose a smaller one");
      return;
    }
    const r = new FileReader();
    r.onload = () => setAskImage(String(r.result));
    r.readAsDataURL(file);
  };

  const post = async () => {
    if (!askBody.trim() || posting) return;
    setPosting(true);
    setErr("");
    try {
      await community.ask({ subject: askSubject, body: askBody.trim(), image: askImage });
      setAskBody("");
      setAskImage(null);
      await refresh();
    } catch (e) {
      setErr(apiError(e, "Could not post your question"));
    } finally {
      setPosting(false);
    }
  };

  return (
    <AppShell
      title="Study Rooms"
      subtitle="Ask the questions you don't understand — classmates answer, and voice rooms let you talk it through live."
    >
      <div className="mx-auto max-w-[940px]">
        {/* tabs */}
        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1">
          {(
            [
              ["questions", "Question board", MessageCircle],
              ["rooms", "Voice rooms", Mic],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-[6px] px-3 py-2 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm",
                tab === id ? "bg-brand text-white" : "bg-surface text-muted hover:text-text"
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
          <div className="ml-auto">
            <button
              onClick={() => {
                setShowNotes((v) => !v);
                if (!showNotes && notifications.length) {
                  void community.readNotifications().catch(() => undefined);
                }
              }}
              className="relative flex items-center gap-1.5 rounded-[6px] border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-text"
            >
              <Bell className="h-4 w-4" /> Updates
              {notifications.length > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-wrong px-1 text-[10px] font-bold text-white">
                  {notifications.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {showNotes ? (
          <Card className="mt-3 p-4">
            <h3 className="text-sm font-bold text-text">Your updates</h3>
            {notifications.length === 0 ? (
              <p className="mt-2 text-xs text-muted">Nothing new yet — we'll tell you when someone answers your question.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {notifications.map((n) => (
                  <li key={n.id} className="text-sm text-text">
                    {n.message}{" "}
                    <span className="text-xs text-muted">· {timeAgo(n.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}

        {err ? (
          <div className="mt-3 rounded-[6px] border border-wrong/40 bg-wrong/10 px-3 py-2 text-sm text-wrong">{err}</div>
        ) : null}

        {tab === "questions" ? (
          <div className="mt-4 space-y-4">
            {/* composer */}
            <Card className="p-4">
              <h3 className="text-sm font-bold text-text">
                <Sparkles className="mr-1.5 inline h-4 w-4 text-brand" />
                Don't understand a question? Ask it here.
              </h3>
              {isPremium ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={askSubject}
                      onChange={(e) => setAskSubject(e.target.value)}
                      className="rounded-[6px] border border-line bg-bg px-2.5 py-2 text-sm text-text"
                    >
                      {roomList.map((r) => (
                        <option key={r.slug} value={r.slug}>
                          {r.emoji} {r.name}
                        </option>
                      ))}
                    </select>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => pickImage(e.target.files?.[0])}
                    />
                    <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
                      <ImagePlus className="h-4 w-4" /> {askImage ? "Photo added ✓" : "Add photo"}
                    </Button>
                    {askImage ? (
                      <button onClick={() => setAskImage(null)} className="text-xs text-wrong">
                        remove
                      </button>
                    ) : null}
                  </div>
                  <Textarea
                    value={askBody}
                    onChange={(e) => setAskBody(e.target.value)}
                    rows={3}
                    placeholder="Type the question, or describe the part that is confusing you…"
                    className="mt-2"
                  />
                  <div className="mt-2 flex justify-end">
                    <Button onClick={post} loading={posting} disabled={askBody.trim().length < 5}>
                      <Send className="mr-1.5 h-3.5 w-3.5" /> Post question
                    </Button>
                  </div>
                </>
              ) : (
                <div className="mt-2 rounded-[6px] border border-dashed border-line p-4 text-center">
                  <p className="text-sm text-text">
                    You can read every question and answer. <b>Premium students</b> can ask, comment and join voice rooms.
                  </p>
                  <Button href="#/premium" className="mt-3" size="sm">
                    Upgrade to Premium
                  </Button>
                </div>
              )}
            </Card>

            {/* subject filter */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSubject("")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold",
                  subject === "" ? "border-brand bg-brand/10 text-brand" : "border-line text-muted"
                )}
              >
                All
              </button>
              {roomList.slice(0, 12).map((r) => (
                <button
                  key={r.slug}
                  onClick={() => setSubject(r.slug)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold",
                    subject === r.slug ? "border-brand bg-brand/10 text-brand" : "border-line text-muted"
                  )}
                >
                  {r.emoji} {r.name}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : questions.length === 0 ? (
              <EmptyState
                icon={<MessageCircle className="h-5 w-5" />}
                title="No questions yet"
                description="Be the first to ask — someone in the community usually knows the answer."
              />
            ) : (
              <div className="space-y-3">
                {questions.map((q) => (
                  <motion.div key={q.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                    <QuestionCard
                      q={q}
                      subjectName={subjectName(q.subject)}
                      canModerate={q.user_phone === user?.phone}
                      onHelped={refresh}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4">
            <Card className="flex items-center gap-3 p-4">
              <Radio className={cn("h-5 w-5", voiceReady ? "text-correct" : "text-muted")} />
              <div className="text-sm text-text">
                {voiceReady ? (
                  <>
                    <b>Voice rooms are live.</b> Join your subject room, talk through the hard questions together.
                  </>
                ) : (
                  <>
                    <b>Voice rooms are warming up.</b> The question board works now; calling will switch on in a moment.
                  </>
                )}
              </div>
            </Card>
            {!isPremium ? (
              <Card className="mt-3 p-4 text-center">
                <p className="text-sm text-text">
                  Voice rooms are part of <b>Premium</b> — listen in, ask live, learn faster.
                </p>
                <Button href="#/premium" className="mt-3" size="sm">
                  Upgrade to Premium
                </Button>
              </Card>
            ) : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {roomList.map((r) => (
                <Card key={r.slug} hover className="p-3 sm:p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{r.emoji}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-text">{r.name}</p>
                      <p className="text-[11px] text-muted">{r.group}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <Users className="h-3.5 w-3.5" /> {r.live} in the room
                    </span>
                    <Button
                      href={`#/rooms/${r.slug}`}
                      size="sm"
                      variant={isPremium ? "primary" : "ghost"}
                    >
                      <Mic className="mr-1 h-3.5 w-3.5" /> Join
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
