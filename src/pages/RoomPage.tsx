import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  Camera,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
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

export default function RoomPage({ slug }: { slug: string }) {
  const { user } = useRequireAuth();
  const toast = useToast();
  const s = useSyncExternalStore(voice.subscribe, voice.getSnapshot);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [text, setText] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const roomName = slug.replace(/-/g, " ");
  const joined = s.status === "joined" && s.slug === slug;

  // Auto-rejoin nothing: joining is explicit. If the call is already live
  // (because you never left), the page simply shows the live room.
  const join = useCallback(() => {
    void voice.join(slug, roomName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, roomName]);

  // Chat: pull new messages every 3s while in the room.
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  useEffect(() => {
    if (!joined) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await roomsApi.chat(slug, lastId);
        if (alive && r.messages.length) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...r.messages.filter((m) => !seen.has(m.id))];
          });
        }
      } catch {
        /* chat is best-effort while connected */
      }
    };
    void tick();
    const t = window.setInterval(tick, 3000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [joined, slug, lastId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    try {
      const r = await roomsApi.say(slug, body);
      setMessages((prev) => (prev.some((m) => m.id === r.message.id) ? prev : [...prev, r.message]));
    } catch (e) {
      toast(apiError(e, "Could not send the message"), "error");
    }
  };

  return (
    <AppShell
      title={`🎙 ${roomName}`}
      subtitle="Voice-only room — talk through the questions together. Be kind; admins can remove anyone."
    >
      <div className="mx-auto grid max-w-[940px] gap-4 lg:grid-cols-[1fr_320px]">
        {/* stage */}
        <div>
          <Card className="p-5">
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
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {s.people.map((p) => (
                    <div
                      key={p.identity}
                      className={cn(
                        "flex flex-col items-center rounded-[10px] border p-4 transition-colors",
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
              onAsked={(note) =>
                setMessages((prev) => [
                  ...prev,
                  {
                    id: Date.now(),
                    user_phone: user?.phone || "",
                    user_name: user?.name || "You",
                    body: `📎 I posted a question on the board: ${note.slice(0, 80)}`,
                    created_at: new Date().toISOString(),
                  } as RoomMessage,
                ])
              }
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

        {/* chat */}
        <Card className="flex h-[560px] flex-col p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-text">
            <MessageCircle className="h-4 w-4 text-electric" /> Room chat
          </h3>
          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-xs text-muted">
                No messages yet. Say hello, or paste the question you want the room to look at.
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={cn("text-sm", m.user_phone === user?.phone ? "text-right" : "")}>
                  <span className="text-[11px] font-semibold text-muted">{m.user_name || "Student"}</span>
                  <p
                    className={cn(
                      "mt-0.5 inline-block max-w-[95%] whitespace-pre-wrap rounded-[8px] px-2.5 py-1.5 text-left text-text",
                      m.user_phone === user?.phone ? "bg-electric/10" : "bg-bg"
                    )}
                  >
                    {m.body}
                  </p>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={joined ? "Type a message…" : "Join to chat"}
              disabled={!joined}
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
            />
            <Button onClick={send} disabled={!joined || !text.trim()} size="sm">
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
