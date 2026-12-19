import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowDown,
  ArrowLeft,
  Camera,
  Check,
  Clock3,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  RotateCw,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { community, rooms as roomsApi, type RoomMessage } from "@/lib/api";
import { Button, Card, Input, useToast } from "@/lib/ui";
import * as voice from "@/lib/voice";
import { cn } from "@/utils/cn";

/**
 * /rooms/:slug — one voice room.
 *
 * The call itself lives in lib/voice (module scope), NOT in this component:
 * navigating away — to upload a question, check results, anything — keeps
 * the room talking. Only the Leave button ends the call. This page is the
 * full view: stage, people, controls, chat, and the question uploader.
 */

function apiError(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/* --------------------------- ask a question --------------------------- */

function AskPanel({ slug, onAsked }: { slug: string; onAsked: (note: string) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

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
    setErr("");
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const submit = async () => {
    const text = body.trim();
    if (!text && !image) return;
    setBusy(true);
    setErr("");
    try {
      await community.ask({ subject: slug, body: text || "Please help with the attached question", image: image || undefined });
      toast("Question posted to the board", "success");
      onAsked(text || "a photo question");
      setBody("");
      setImage(null);
      setOpen(false);
    } catch (e) {
      setErr(apiError(e, "Could not post your question"));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Camera className="mr-1.5 h-4 w-4" /> Upload a question
      </Button>
    );
  }

  return (
    <Card className="mt-4 p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-text">
        <Sparkles className="h-4 w-4 text-electric" /> Ask the room's question
      </h3>
      <p className="mt-1 text-xs text-muted">
        Snap the question and upload it here — it posts to the question board WITHOUT leaving the call.
      </p>
      <textarea
        rows={2}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Type the question, or describe where you are stuck…"
        className="mt-2.5 w-full resize-none rounded-[8px] border border-line bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-electric"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => pickImage(e.target.files?.[0])}
        />
        <Button variant="outline" onClick={() => fileRef.current?.click()}>
          <Camera className="mr-1.5 h-3.5 w-3.5" /> {image ? "Change photo" : "Add photo"}
        </Button>
        {image ? (
          <img src={image} alt="question" className="h-12 w-12 rounded-[6px] border border-line object-cover" />
        ) : null}
        <span className="flex-1" />
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} loading={busy}>
          Post question
        </Button>
      </div>
      {err ? <p className="mt-2 text-xs font-medium text-wrong">{err}</p> : null}
    </Card>
  );
}

/* ------------------------------ the room ------------------------------ */

type ChatMessage = RoomMessage & { delivery?: "sending" | "failed" };

function messageTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, today)) return "Today";
  if (sameDay(date, yesterday)) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
}

export default function RoomPage({ slug }: { slug: string }) {
  const { user } = useRequireAuth();
  const toast = useToast();
  const s = useSyncExternalStore(voice.subscribe, voice.getSnapshot);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [showLatest, setShowLatest] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const cursorRef = useRef(0);
  const isPremium = Boolean(user?.premium);

  const roomName = slug.replace(/-/g, " ");
  const joined = s.status === "joined" && s.slug === slug;

  // Auto-rejoin nothing: joining is explicit. If the call is already live
  // (because you never left), the page simply shows the live room.
  const join = useCallback(() => {
    void voice.join(slug, roomName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, roomName]);

  // Reset the history cursor when switching between subject rooms.
  useEffect(() => {
    cursorRef.current = 0;
    nearBottomRef.current = true;
    setMessages([]);
  }, [slug]);

  // Text chat is available to Premium room members without a voice join.
  // Poll by the greatest server ID, independently of optimistic messages.
  useEffect(() => {
    if (!isPremium) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await roomsApi.chat(slug, cursorRef.current);
        if (!alive || !r.messages.length) return;
        cursorRef.current = Math.max(cursorRef.current, ...r.messages.map((m) => m.id));
        setMessages((prev) => {
          const pending = prev.filter((m) => m.id < 0);
          const byId = new Map(prev.filter((m) => m.id > 0).map((m) => [m.id, m]));
          for (const message of r.messages) byId.set(message.id, message);
          return [...byId.values()].sort((a, b) => a.id - b.id).concat(pending);
        });
      } catch {
        /* transient network errors are recovered by the next poll */
      }
    };
    void tick();
    const timer = window.setInterval(tick, 2500);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [isPremium, slug]);

  useEffect(() => {
    if (nearBottomRef.current) {
      chatEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
      setShowLatest(false);
    } else {
      setShowLatest(true);
    }
  }, [messages.length]);

  const send = async (retryId?: number) => {
    const body = retryId ? messages.find((m) => m.id === retryId)?.body || "" : text.trim();
    if (!body || !isPremium) return;
    const optimisticId = retryId ?? -Date.now();
    if (retryId) {
      setMessages((prev) => prev.map((m) => m.id === retryId ? { ...m, delivery: "sending" } : m));
    } else {
      setText("");
      nearBottomRef.current = true;
      setMessages((prev) => [...prev, {
        id: optimisticId,
        room: `prep-${slug}`,
        user_phone: user?.phone || "",
        user_name: user?.name || "You",
        body,
        created_at: new Date().toISOString(),
        delivery: "sending",
      }]);
    }
    try {
      const r = await roomsApi.say(slug, body);
      cursorRef.current = Math.max(cursorRef.current, r.message.id);
      setMessages((prev) => [...prev.filter((m) => m.id !== optimisticId && m.id !== r.message.id), r.message].sort((a, b) => a.id - b.id));
    } catch (e) {
      setMessages((prev) => prev.map((m) => m.id === optimisticId ? { ...m, delivery: "failed" } : m));
      toast(apiError(e, "Message not sent. Tap to retry."), "error");
    }
  };

  const announceQuestion = async (note: string) => {
    const body = `📎 I posted a question on the board: ${note.slice(0, 80)}`;
    const tempId = -Date.now();
    nearBottomRef.current = true;
    setMessages((prev) => [...prev, {
      id: tempId,
      room: `prep-${slug}`,
      user_phone: user?.phone || "",
      user_name: user?.name || "You",
      body,
      created_at: new Date().toISOString(),
      delivery: "sending",
    }]);
    try {
      const r = await roomsApi.say(slug, body);
      cursorRef.current = Math.max(cursorRef.current, r.message.id);
      setMessages((prev) => [...prev.filter((m) => m.id !== tempId && m.id !== r.message.id), r.message].sort((a, b) => a.id - b.id));
    } catch {
      setMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, delivery: "failed" } : m));
    }
  };

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
    if (nearBottomRef.current) setShowLatest(false);
  };

  return (
    <AppShell
      title={`🎙 ${roomName}`}
      subtitle="Voice-only room — talk through the questions together. Be kind; admins can remove anyone."
    >
      <div className="mx-auto grid max-w-[1040px] gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* stage */}
        <div>
          <Card className="p-3 sm:p-5">
            <div className="flex items-center justify-between">
              <a href="#/rooms" className="flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-text">
                <ArrowLeft className="h-4 w-4" /> All rooms
              </a>
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <Users className="h-3.5 w-3.5" /> {s.people.length}{" "}
                {s.people.length === 1 ? "person" : "people"} here
              </span>
            </div>

            {!joined ? (
              <div className="mt-6 flex flex-col items-center py-8 text-center">
                <div className="grid h-16 w-16 place-items-center rounded-full bg-electric/10">
                  <Mic className="h-7 w-7 text-electric" />
                </div>
                <h2 className="mt-4 text-lg font-bold capitalize text-text">{roomName} voice room</h2>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  Join to listen and talk. Your microphone starts on — you can mute yourself any time.
                  The call keeps running even if you browse the app.
                </p>
                {s.error ? (
                  <div className="mt-4 rounded-[6px] border border-wrong/40 bg-wrong/10 px-3 py-2 text-sm text-wrong">
                    {s.error}
                  </div>
                ) : null}
                {s.status === "joined" && s.slug && s.slug !== slug ? (
                  <p className="mt-3 text-xs text-muted">
                    You are live in <b>{s.roomName}</b> — joining here switches rooms.
                  </p>
                ) : null}
                {s.paywalled ? (
                  <Button href="#/premium" className="mt-4">
                    Upgrade to Premium
                  </Button>
                ) : (
                  <Button className="mt-4" onClick={join} loading={s.status === "joining"}>
                    <Mic className="mr-1.5 h-4 w-4" />{" "}
                    {s.status === "error" ? "Try again" : s.status === "joined" ? "Switch to this room" : "Join the room"}
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
                  {s.people.map((p) => (
                    <div
                      key={p.identity}
                      className={cn(
                        "flex min-w-0 flex-col items-center rounded-[10px] border p-3 transition-colors sm:p-4",
                        s.speaking.includes(p.identity) ? "border-electric bg-electric/5" : "border-line"
                      )}
                    >
                      <div
                        className={cn(
                          "grid h-12 w-12 place-items-center rounded-full text-base font-bold",
                          s.speaking.includes(p.identity) ? "bg-electric text-white" : "bg-bg-deep text-text"
                        )}
                      >
                        {(p.name || "?").slice(0, 1).toUpperCase()}
                      </div>
                      <p className="mt-2 max-w-full truncate text-xs font-semibold text-text">
                        {p.name}
                        {p.isLocal ? " (you)" : ""}
                      </p>
                      {p.micOn ? (
                        <Mic className="mt-1 h-3.5 w-3.5 text-correct" />
                      ) : (
                        <MicOff className="mt-1 h-3.5 w-3.5 text-wrong" />
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Button variant={s.muted ? "outline" : "primary"} onClick={() => void voice.toggleMic()}>
                    {s.muted ? <MicOff className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
                    {s.muted ? "Unmute" : "Mute"}
                  </Button>
                  <Button variant="danger" onClick={() => void voice.leave()}>
                    <PhoneOff className="mr-1.5 h-4 w-4" /> Leave
                  </Button>
                </div>
              </>
            )}

            <AskPanel
              slug={slug}
              onAsked={(note) => void announceQuestion(note)}
            />
          </Card>

          <div className="mt-3 flex items-start gap-2 rounded-[8px] border border-line bg-surface-2 px-3 py-2.5 text-xs text-muted">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-flag" />
            <p>
              House rules: keep it about learning, no abuse, no sharing exam malpractice. Students can be reported and
              admins can remove anyone from any room instantly.
            </p>
          </div>
        </div>

        {/* Chat: thumb-friendly and usable without joining voice. */}
        <Card className="relative flex h-[min(68dvh,520px)] min-h-[360px] flex-col overflow-hidden p-0 sm:h-[560px]">
          <div className="flex items-center justify-between border-b border-line px-3 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-correct/10 text-correct">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold capitalize text-text">{roomName} chat</h3>
                <p className="text-[11px] text-muted">{isPremium ? (joined ? "Voice connected · chat is live" : "Room chat · voice join not required") : "Premium room chat"}</p>
              </div>
            </div>
            <span className="ml-2 flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
              <span className={cn("h-2 w-2 rounded-full", isPremium ? "bg-correct" : "bg-muted")} />
              {isPremium ? "Live" : "Locked"}
            </span>
          </div>

          <div
            ref={chatScrollRef}
            onScroll={handleChatScroll}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-bg/50 px-3 py-3 sm:px-4"
          >
            {!isPremium ? (
              <div className="flex h-full flex-col items-center justify-center px-3 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-electric/10 text-electric"><MessageCircle className="h-5 w-5" /></div>
                <p className="mt-3 text-sm font-semibold text-text">Join the conversation</p>
                <p className="mt-1 text-xs text-muted">Room chat is available to Premium students, even when they are not on a voice call.</p>
                <Button href="#/premium" className="mt-3" size="sm">Upgrade to Premium</Button>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-3 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-surface text-muted"><MessageCircle className="h-5 w-5" /></div>
                <p className="mt-3 text-sm font-semibold text-text">No messages yet</p>
                <p className="mt-1 text-xs text-muted">Say hello or share the question you are working on.</p>
              </div>
            ) : (
              messages.map((m, index) => {
                const mine = m.user_phone === user?.phone;
                const previous = messages[index - 1];
                const showDate = !previous || dateLabel(previous.created_at) !== dateLabel(m.created_at);
                const showName = !mine && (!previous || previous.user_phone !== m.user_phone || showDate);
                return (
                  <div key={m.id}>
                    {showDate ? <div className="my-3 flex justify-center"><span className="rounded-full bg-surface px-3 py-1 text-[10px] font-semibold text-muted shadow-sm">{dateLabel(m.created_at)}</span></div> : null}
                    <div className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start")}>
                      {!mine ? (
                        <div className="mb-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                          {(m.user_name || "S").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                        </div>
                      ) : null}
                      <div className={cn("max-w-[84%] sm:max-w-[80%]", mine ? "items-end" : "items-start")}>
                        {showName ? <p className="mb-1 ml-1 text-[10px] font-semibold text-muted">{m.user_name || "Student"}</p> : null}
                        <div className={cn(
                          "rounded-2xl px-3 py-2 shadow-sm",
                          mine ? "rounded-br-sm bg-[#d9fdd3] text-[#173b25] dark:bg-electric/20 dark:text-text" : "rounded-bl-sm border border-line bg-surface text-text",
                          m.delivery === "failed" ? "border border-wrong" : ""
                        )}>
                          <p className="whitespace-pre-wrap break-words text-[13px] leading-5">{m.body}</p>
                          <div className={cn("mt-1 flex items-center justify-end gap-1 text-[9px]", mine ? "text-muted" : "text-muted")}>
                            <span>{messageTime(m.created_at)}</span>
                            {m.delivery === "sending" ? <Clock3 className="h-3 w-3" aria-label="Sending" /> : null}
                            {m.delivery === "failed" ? (
                              <button onClick={() => void send(m.id)} className="inline-flex items-center gap-1 font-semibold text-wrong" aria-label="Retry sending">
                                <RotateCw className="h-3 w-3" /> Retry
                              </button>
                            ) : mine && m.id > 0 ? <Check className="h-3 w-3 text-correct" /> : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {showLatest && isPremium ? (
            <button
              onClick={() => { nearBottomRef.current = true; chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); setShowLatest(false); }}
              className="absolute bottom-[76px] right-4 z-10 grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-text shadow-lg"
              aria-label="Scroll to latest messages"
            ><ArrowDown className="h-4 w-4" /></button>
          ) : null}

          <form
            className="flex items-center gap-2 border-t border-line bg-surface px-3 py-3 sm:px-4"
            onSubmit={(e) => { e.preventDefault(); void send(); }}
          >
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={isPremium ? "Message the room…" : "Upgrade to use room chat"}
              disabled={!isPremium}
              maxLength={500}
              className="min-w-0 rounded-full px-4"
            />
            <button
              type="submit"
              disabled={!isPremium || !text.trim()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-electric text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Send message"
            ><Send className="h-4 w-4" /></button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
