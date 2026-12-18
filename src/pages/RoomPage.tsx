import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, MessageCircle, Mic, MicOff, PhoneOff, Send, ShieldAlert, Users } from "lucide-react";
import type { Participant as LKParticipant, Room as LKRoom } from "livekit-client";
import { AppShell } from "@/components/layout/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { rooms as roomsApi, type RoomMessage } from "@/lib/api";
import { Button, Card, Input } from "@/lib/ui";
import { cn } from "@/utils/cn";

type Status = "idle" | "joining" | "joined" | "error";

type Person = {
  identity: string;
  name: string;
  isLocal: boolean;
  micOn: boolean;
};

function apiError(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export default function RoomPage({ slug }: { slug: string }) {
  const { user } = useRequireAuth();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [paywalled, setPaywalled] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [muted, setMuted] = useState(false);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [text, setText] = useState("");
  const roomRef = useRef<LKRoom | null>(null);
  const trackRef = useRef<typeof LKTrack | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const roomName = slug.replace(/-/g, " ");

  const syncPeople = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    const T = trackRef.current;
    const list: Person[] = [];
    const describe = (p: LKParticipant, isLocal: boolean) => {
      const pub = T ? p.getTrackPublication(T.Source.Microphone) : undefined;
      list.push({
        identity: p.identity,
        name: p.name || p.identity.replace(/^u/, ""),
        isLocal,
        micOn: isLocal ? !muted : Boolean(pub && !pub.isMuted),
      });
    };
    if (r.localParticipant) describe(r.localParticipant, true);
    // livekit-client 2.26 renamed `Room.participants` to `Room.remoteParticipants`
    // and dropped the old property entirely — so `r.participants.forEach` threw
    // "Cannot read properties of undefined (reading 'forEach')" the moment the
    // room connected (that was the study-room error on the student's screen).
    // Accept either name so the page survives library shifts either way.
    const others =
      (r as unknown as { participants?: Map<string, LKParticipant> }).participants ??
      (r as unknown as { remoteParticipants?: Map<string, LKParticipant> }).remoteParticipants ??
      new Map<string, LKParticipant>();
    others.forEach((p) => describe(p, false));
    setPeople(list);
  }, [muted]);

  const join = useCallback(async () => {
    setStatus("joining");
    setError("");
    setPaywalled(false);
    try {
      const mod = await import("livekit-client");
      const cred = await roomsApi.token(slug);
      const r = new mod.Room({ adaptiveStream: true, dynacast: true });
      trackRef.current = mod.Track;
      r.on(mod.RoomEvent.Connected, () => {
        setStatus("joined");
        syncPeople();
      });
      r.on(mod.RoomEvent.Disconnected, () => {
        setStatus("idle");
        setPeople([]);
        roomRef.current = null;
      });
      r.on(mod.RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setSpeaking(new Set(speakers.map((p) => p.identity)));
        syncPeople();
      });
      r.on(mod.RoomEvent.ParticipantConnected, syncPeople);
      r.on(mod.RoomEvent.ParticipantDisconnected, syncPeople);
      r.on(mod.RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === mod.Track.Kind.Audio) track.attach();
      });
      r.on(mod.RoomEvent.TrackUnsubscribed, (track) => track.detach());
      roomRef.current = r;
      await r.connect(cred.url, cred.token);
      await r.localParticipant.setMicrophoneEnabled(true);
      setMuted(false);
      syncPeople();
    } catch (e) {
      const msg = apiError(e, "Could not join the room");
      setPaywalled(/premium/i.test(msg));
      setError(msg);
      setStatus("error");
    }
  }, [slug, syncPeople]);

  const leave = useCallback(() => {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setPeople([]);
    setStatus("idle");
  }, []);

  const toggleMic = useCallback(async () => {
    const r = roomRef.current;
    if (!r) return;
    const next = !muted;
    await r.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
    syncPeople();
  }, [muted, syncPeople]);

  // Chat: pull new messages every 3s while in the room.
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  useEffect(() => {
    if (status !== "joined") return;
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
  }, [status, slug, lastId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  // Leaving the page drops the call.
  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
      roomRef.current = null;
    };
  }, []);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    try {
      const r = await roomsApi.say(slug, body);
      setMessages((prev) => (prev.some((m) => m.id === r.message.id) ? prev : [...prev, r.message]));
    } catch (e) {
      setError(apiError(e, "Could not send the message"));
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
              <a href="/rooms" className="flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-text">
                <ArrowLeft className="h-4 w-4" /> All rooms
              </a>
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <Users className="h-3.5 w-3.5" /> {people.length} {people.length === 1 ? "person" : "people"} here
              </span>
            </div>

            {status !== "joined" ? (
              <div className="mt-6 flex flex-col items-center py-8 text-center">
                <div className="grid h-16 w-16 place-items-center rounded-full bg-electric/10">
                  <Mic className="h-7 w-7 text-electric" />
                </div>
                <h2 className="mt-4 text-lg font-bold capitalize text-text">{roomName} voice room</h2>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  Join to listen and talk. Your microphone starts on — you can mute yourself any time.
                </p>
                {error ? (
                  <div className="mt-4 rounded-[6px] border border-wrong/40 bg-wrong/10 px-3 py-2 text-sm text-wrong">
                    {error}
                  </div>
                ) : null}
                {paywalled ? (
                  <Button href="/premium" className="mt-4">
                    Upgrade to Premium
                  </Button>
                ) : (
                  <Button className="mt-4" onClick={join} loading={status === "joining"}>
                    <Mic className="mr-1.5 h-4 w-4" /> {status === "error" ? "Try again" : "Join the room"}
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {people.map((p) => (
                    <div
                      key={p.identity}
                      className={cn(
                        "flex flex-col items-center rounded-[10px] border p-4 transition-colors",
                        speaking.has(p.identity) ? "border-electric bg-electric/5" : "border-line"
                      )}
                    >
                      <div
                        className={cn(
                          "grid h-12 w-12 place-items-center rounded-full text-base font-bold",
                          speaking.has(p.identity) ? "bg-electric text-white" : "bg-bg-deep text-text"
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

                <div className="mt-6 flex items-center justify-center gap-3">
                  <Button variant={muted ? "outline" : "primary"} onClick={toggleMic}>
                    {muted ? <MicOff className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
                    {muted ? "Unmute" : "Mute"}
                  </Button>
                  <Button variant="danger" onClick={leave}>
                    <PhoneOff className="mr-1.5 h-4 w-4" /> Leave
                  </Button>
                </div>
              </>
            )}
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
              placeholder={status === "joined" ? "Type a message…" : "Join to chat"}
              disabled={status !== "joined"}
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
            />
            <Button onClick={send} disabled={status !== "joined" || !text.trim()} size="sm">
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
