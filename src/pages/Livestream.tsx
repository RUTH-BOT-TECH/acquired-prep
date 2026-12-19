import { useCallback, useEffect, useRef, useState } from "react";
import type { Room as LKRoom, Track as LKTrack } from "livekit-client";
import { ArrowLeft, CircleDot, Mic, MicOff, Video, VideoOff, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { livestream } from "@/lib/api";
import { useRouter } from "@/lib/router";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/lib/ui";

type Stream = { id: string; title: string; startedAt: string };
type Credential = { token: string; url: string; room?: string; stream?: Stream; delivery?: Record<string, number> };

async function adminRequest<T>(path: string, body?: unknown): Promise<T> {
  let token = "";
  try { token = sessionStorage.getItem("ap-admin-token") || ""; } catch { /* private mode */ }
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": token },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data as T;
}

function VideoSurface({ room, host }: { room: LKRoom | null; host: boolean }) {
  const videoRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const videoRoot = videoRef.current;
    const audioRoot = audioRef.current;
    if (!room || !videoRoot || !audioRoot) return;
    let cancelled = false;
    let detachEvents: (() => void) | undefined;
    void import("livekit-client").then(({ RoomEvent, Track }) => {
      if (cancelled) return;
      const attach = (track: LKTrack) => {
        const element = track.attach();
        if (track.kind === Track.Kind.Video) {
          element.className = "h-full w-full object-contain";
          videoRoot.replaceChildren(element);
        } else {
          element.autoplay = true;
          audioRoot.appendChild(element);
        }
      };
      const subscribed = (track: LKTrack) => attach(track);
      const unsubscribed = (track: LKTrack) => track.detach().forEach((element) => element.remove());
      room.on(RoomEvent.TrackSubscribed, subscribed);
      room.on(RoomEvent.TrackUnsubscribed, unsubscribed);
      room.remoteParticipants.forEach((participant) => participant.trackPublications.forEach((publication) => {
        if (publication.track) attach(publication.track);
      }));
      if (host) room.localParticipant.trackPublications.forEach((publication) => {
        if (publication.track?.kind === Track.Kind.Video) attach(publication.track);
      });
      detachEvents = () => {
        room.off(RoomEvent.TrackSubscribed, subscribed);
        room.off(RoomEvent.TrackUnsubscribed, unsubscribed);
      };
    });
    return () => {
      cancelled = true;
      detachEvents?.();
      videoRoot.replaceChildren();
      audioRoot.replaceChildren();
    };
  }, [room, host]);
  return <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#07111f]">
    <div ref={videoRef} className="absolute inset-0 grid place-items-center text-sm text-white/50">{host ? "Camera preview will appear here" : "Waiting for the teacher’s video…"}</div>
    <div ref={audioRef} className="hidden" />
    <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-xs text-white"><CircleDot className="h-3 w-3 text-red-400" /> LIVE</div>
  </div>;
}

export function StudentLivestream() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [stream, setStream] = useState<Stream | null>(null);
  const [room, setRoom] = useState<LKRoom | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);

  const refresh = useCallback(async () => {
    try { const result = await livestream.active(); setStream(result.stream); }
    catch { /* session/API hiccups should not replace the current view */ }
  }, []);
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 20000); return () => window.clearInterval(timer); }, [refresh]);
  useEffect(() => () => { void room?.disconnect(); }, [room]);

  const watch = async () => {
    setBusy(true); setError("");
    try {
      const credential = await livestream.watchToken();
      const { Room, RoomEvent } = await import("livekit-client");
      const next = new Room({ adaptiveStream: true, dynacast: true });
      next.on(RoomEvent.Disconnected, () => setConnected(false));
      await next.connect(credential.url, credential.token);
      setRoom(next); setStream(credential.stream); setConnected(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join the live class");
    } finally { setBusy(false); }
  };

  return <AppShell title="Live class" subtitle="Watch the teacher’s live lesson. Your camera and microphone stay off.">
    <div className="mx-auto max-w-4xl space-y-5">
      <button onClick={() => navigate("/dashboard")} className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"><ArrowLeft className="h-4 w-4" /> Back to dashboard</button>
      {stream ? <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div><span className="text-xs font-semibold uppercase tracking-wider text-red-500">Teacher is live</span><h1 className="mt-1 text-2xl font-semibold">{stream.title}</h1></div>
          <span className="rounded-full bg-electric/10 px-3 py-1 text-xs font-medium text-electric">Premium class</span>
        </div>
        {connected ? <VideoSurface room={room} host={false} /> : <div className="grid aspect-video place-items-center rounded-2xl bg-[#07111f] p-6 text-center text-white"><div><Video className="mx-auto mb-3 h-9 w-9 text-electric" /><p className="text-lg font-medium">Ready to watch?</p><p className="mt-1 text-sm text-white/60">Only the teacher can turn on a camera or microphone.</p></div></div>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {!connected && (user?.premium
          ? <Button className="mt-4" onClick={watch} disabled={busy}>{busy ? "Connecting…" : "Watch live"}</Button>
          : <button className="mt-4 rounded-lg bg-electric px-4 py-2.5 text-sm font-semibold text-white" onClick={() => navigate("/premium")}>Upgrade to Premium to watch</button>)}
        {connected && <button onClick={() => { void room?.disconnect(); setRoom(null); setConnected(false); }} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm"><X className="h-4 w-4" /> Leave stream</button>}
      </section> : <section className="rounded-2xl border border-line bg-surface p-7 text-center"><Video className="mx-auto h-10 w-10 text-muted" /><h1 className="mt-3 text-xl font-semibold">No live class right now</h1><p className="mt-2 text-sm text-muted">When your teacher goes live, you’ll see the announcement here and in Notifications.</p><button onClick={refresh} className="mt-4 rounded-lg border border-line px-4 py-2 text-sm">Check again</button></section>}
      {!user?.premium && <div className="rounded-xl border border-amber-300/50 bg-amber-50 p-4 text-sm text-amber-900">Livestream watching is reserved for Premium students. <button className="ml-1 font-semibold underline" onClick={() => navigate("/premium")}>Explore Premium</button></div>}
    </div>
  </AppShell>;
}

export function TeacherBroadcast() {
  const [title, setTitle] = useState("");
  const [stream, setStream] = useState<Stream | null>(null);
  const [room, setRoom] = useState<LKRoom | null>(null);
  const [email, setEmail] = useState(false);
  const [sms, setSms] = useState(false);
  const [camera, setCamera] = useState(true);
  const [microphone, setMicrophone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [configured, setConfigured] = useState(false);
  const { navigate } = useRouter();

  useEffect(() => {
    let active = true;
    adminRequest<{ configured: boolean; stream: Stream | null }>("/admin/livestream")
      .then((result) => { if (active) { setConfigured(result.configured); setStream(result.stream); } })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);
  useEffect(() => () => { void room?.disconnect(); }, [room]);

  const start = async () => {
    setBusy(true); setError(""); setMessage("");
    let connectedRoom: LKRoom | null = null;
    try {
      const result = await adminRequest<{ stream: Stream; token: string; url: string; room: string; delivery: Record<string, number> }>("/admin/livestream/start", { title, channels: { email, sms } });
      const { Room } = await import("livekit-client");
      connectedRoom = new Room({ adaptiveStream: true, dynacast: true });
      await connectedRoom.connect(result.url, result.token);
      await connectedRoom.localParticipant.setCameraEnabled(camera);
      await connectedRoom.localParticipant.setMicrophoneEnabled(microphone);
      setRoom(connectedRoom); setStream(result.stream);
      const count = result.delivery?.inApp || 0;
      setMessage(`Live now. In-app notices sent to ${count} students.${email ? ` Emails sent: ${result.delivery?.emailSent || 0}.` : ""}${sms ? ` SMS sent: ${result.delivery?.smsSent || 0}.` : ""}`);
    } catch (err) {
      if (connectedRoom) await connectedRoom.disconnect();
      setError(err instanceof Error ? err.message : "Could not start the live class");
    } finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true); setError("");
    try {
      await adminRequest("/admin/livestream/stop", {});
      await room?.disconnect(); setRoom(null); setStream(null); setMessage("The live class has ended.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not end the live class"); }
    finally { setBusy(false); }
  };
  const toggleDevice = async (device: "camera" | "microphone") => {
    if (!room) return;
    const enabled = device === "camera" ? !camera : !microphone;
    try {
      if (device === "camera") { await room.localParticipant.setCameraEnabled(enabled); setCamera(enabled); }
      else { await room.localParticipant.setMicrophoneEnabled(enabled); setMicrophone(enabled); }
    } catch (err) { setError(err instanceof Error ? err.message : "Could not change device"); }
  };

  return <main className="min-h-screen bg-bg px-4 py-7 text-text sm:px-8">
    <div className="mx-auto max-w-4xl">
      <button onClick={() => navigate("/")} className="mb-5 inline-flex items-center gap-2 text-sm text-muted"><ArrowLeft className="h-4 w-4" /> Back</button>
      <div className="mb-6"><p className="text-xs font-semibold uppercase tracking-[.18em] text-electric">Admin · live broadcast</p><h1 className="mt-2 text-3xl font-semibold">Teacher livestream</h1><p className="mt-2 max-w-2xl text-sm text-muted">Broadcast one-way video and audio. Students can watch only; their publish permissions are disabled on the server.</p></div>
      {!configured && <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Livestream credentials are not configured on this deployment yet. Add the LiveKit server URL, API key and API secret before going live.</div>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {stream ? <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="mb-4 flex items-center justify-between gap-4"><div><span className="text-sm font-semibold text-red-500">● LIVE</span><h2 className="mt-1 text-xl font-semibold">{stream.title}</h2></div><button disabled={busy} onClick={stop} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">{busy ? "Ending…" : "End livestream"}</button></div>
        <VideoSurface room={room} host />
        <div className="mt-4 flex gap-2"><button aria-label="Toggle camera" onClick={() => toggleDevice("camera")} className="rounded-lg border border-line p-3">{camera ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</button><button aria-label="Toggle microphone" onClick={() => toggleDevice("microphone")} className="rounded-lg border border-line p-3">{microphone ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</button></div>
        {!room && <p className="mt-3 text-sm text-amber-800">The stream is active, but this browser has not joined as the host. End it and start a fresh broadcast to reconnect.</p>}
      </section> : <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <label className="block text-sm font-medium">Live class title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="e.g. Biology: Genetics revision" className="mt-2 block w-full rounded-lg border border-line bg-bg px-3 py-3 text-sm outline-none focus:border-electric" /></label>
        <fieldset className="mt-5"><legend className="text-sm font-medium">Optional notices to send (in-app notice is always sent)</legend><div className="mt-3 flex flex-wrap gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Email students with saved addresses</label><label className="flex items-center gap-2"><input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} /> SMS students (uses configured provider)</label></div><p className="mt-2 text-xs text-muted">SMS charges may apply. Students without a saved email/phone delivery configuration are not contacted on that channel.</p></fieldset>
        <div className="mt-6 flex flex-wrap items-center gap-3"><Button disabled={!configured || busy || !title.trim()} onClick={start}>{busy ? "Starting…" : "Start livestream"}</Button><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} /> Camera</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={microphone} onChange={(e) => setMicrophone(e.target.checked)} /> Microphone</label></div>
      </section>}
    </div>
  </main>;
}
