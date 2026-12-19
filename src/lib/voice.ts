/**
 * The voice connection lives HERE — at module scope, outside React — so that
 * navigating the app never drops the call. Asking a question, checking the
 * dashboard, opening the leaderboard: the room keeps talking.
 *
 * RoomPage and the mini VoiceBar are only views over this store. The single
 * rule: nothing unmounts the call except an explicit leave().
 */
import type { Participant as LKParticipant, Room as LKRoom, Track } from "livekit-client";
import { rooms as roomsApi } from "@/lib/api";

export type VoicePerson = {
  identity: string;
  name: string;
  isLocal: boolean;
  micOn: boolean;
};

export type VoiceState = {
  status: "idle" | "joining" | "joined" | "error";
  slug: string | null;
  roomName: string | null;
  people: VoicePerson[];
  speaking: string[];
  muted: boolean;
  error: string;
  paywalled: boolean;
};

const IDLE: VoiceState = {
  status: "idle",
  slug: null,
  roomName: null,
  people: [],
  speaking: [],
  muted: false,
  error: "",
  paywalled: false,
};

let state: VoiceState = { ...IDLE };
const listeners = new Set<() => void>();

let room: LKRoom | null = null;
let TrackRef: typeof Track | null = null;

function emit() {
  listeners.forEach((l) => l());
}

function set(patch: Partial<VoiceState>) {
  // A fresh object every time — useSyncExternalStore compares references.
  state = { ...state, ...patch };
  emit();
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getSnapshot(): VoiceState {
  return state;
}

function syncPeople() {
  const r = room;
  if (!r) return;
  const T = TrackRef;
  const list: VoicePerson[] = [];
  const describe = (p: LKParticipant, isLocal: boolean) => {
    const pub = T ? p.getTrackPublication(T.Source.Microphone) : undefined;
    list.push({
      identity: p.identity,
      name: p.name || p.identity.replace(/^u/, ""),
      isLocal,
      micOn: isLocal ? !state.muted : Boolean(pub && !pub.isMuted),
    });
  };
  if (r.localParticipant) describe(r.localParticipant, true);
  // livekit-client 2.26 renamed `Room.participants` → `Room.remoteParticipants`.
  // Accept either name so the room survives library shifts either way.
  const others =
    (r as unknown as { participants?: Map<string, LKParticipant> }).participants ??
    (r as unknown as { remoteParticipants?: Map<string, LKParticipant> }).remoteParticipants ??
    new Map<string, LKParticipant>();
  others.forEach((p) => describe(p, false));
  set({ people: list });
}

/** Join (or switch to) a room. Safe to call when already in that room. */
export async function join(slug: string, roomName: string) {
  if (state.status === "joined" && state.slug === slug) return;
  if (room) await leave();

  set({ status: "joining", slug, roomName, error: "", paywalled: false });
  try {
    const mod = await import("livekit-client");
    const cred = await roomsApi.token(slug);
    const r = new mod.Room({ adaptiveStream: true, dynacast: true });
    TrackRef = mod.Track;

    r.on(mod.RoomEvent.Connected, () => {
      set({ status: "joined" });
      syncPeople();
    });
    r.on(mod.RoomEvent.Disconnected, () => {
      room = null;
      state = { ...IDLE };
      emit();
    });
    r.on(mod.RoomEvent.ActiveSpeakersChanged, (speakers) => {
      set({ speaking: speakers.map((p) => p.identity) });
      syncPeople();
    });
    r.on(mod.RoomEvent.ParticipantConnected, syncPeople);
    r.on(mod.RoomEvent.ParticipantDisconnected, syncPeople);
    r.on(mod.RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === mod.Track.Kind.Audio) track.attach();
    });
    r.on(mod.RoomEvent.TrackUnsubscribed, (track) => track.detach());

    room = r;
    await r.connect(cred.url, cred.token);
    await r.localParticipant.setMicrophoneEnabled(true);
    set({ muted: false });
    syncPeople();
  } catch (e) {
    const msg = e instanceof Error && e.message ? e.message : "Could not join the room";
    room = null;
    set({ status: "error", error: msg, paywalled: /premium/i.test(msg), people: [] });
  }
}

/** The ONLY thing that ends a call. */
export async function leave() {
  const r = room;
  room = null;
  try {
    await r?.disconnect();
  } catch {
    /* already gone */
  }
  state = { ...IDLE };
  emit();
}

export async function toggleMic() {
  const r = room;
  if (!r) return;
  const next = !state.muted;
  await r.localParticipant.setMicrophoneEnabled(!next);
  set({ muted: next });
  syncPeople();
}
