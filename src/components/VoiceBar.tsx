import { useSyncExternalStore } from "react";
import { Mic, MicOff, PhoneOff, Phone } from "lucide-react";
import * as voice from "@/lib/voice";
import { cn } from "@/utils/cn";

/**
 * The mini call bar — always on screen while a voice room is live, wherever
 * you are in the app. Navigating never drops the call (see lib/voice), and
 * this bar is how you get back to the room or mute from any page.
 */
export function VoiceBar() {
  const s = useSyncExternalStore(voice.subscribe, voice.getSnapshot);
  if (s.status !== "joined" || !s.slug) return null;

  const here = window.location.hash.replace(/^#/, "");
  const roomPath = `/rooms/${s.slug}`;
  if (here === roomPath) return null; // the room page has full controls already

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3">
      <div className="mx-auto flex max-w-[560px] items-center gap-2.5 rounded-[14px] border border-electric/30 bg-bg/95 px-3.5 py-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur">
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-electric/15">
          <Phone className="h-4 w-4 text-electric" />
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-electric" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-bold leading-tight text-text">
            🔊 {s.roomName || s.slug}
          </p>
          <p className="text-[11px] leading-tight text-muted">
            {s.people.length} {s.people.length === 1 ? "person" : "people"} in the call · still live
          </p>
        </div>
        <button
          type="button"
          onClick={() => void voice.toggleMic()}
          aria-label={s.muted ? "Unmute" : "Mute"}
          className={cn(
            "grid h-9 w-9 place-items-center rounded-full border transition-colors",
            s.muted
              ? "border-wrong/40 bg-wrong/10 text-wrong"
              : "border-line bg-surface-2 text-text hover:border-line-strong"
          )}
        >
          {s.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <a
          href={`#${roomPath}`}
          className="rounded-[8px] bg-electric px-3 py-2 text-[12px] font-semibold text-white"
        >
          Open
        </a>
        <button
          type="button"
          onClick={() => void voice.leave()}
          aria-label="Leave call"
          className="grid h-9 w-9 place-items-center rounded-full border border-wrong/40 bg-wrong/10 text-wrong"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
