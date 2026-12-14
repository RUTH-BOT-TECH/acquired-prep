import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, UserRound } from "lucide-react";
import { auth as authApi } from "@/lib/api";
import { useToast } from "@/lib/ui";
import { cn } from "@/utils/cn";

/**
 * Candidate passport photograph.
 *
 * JAMB's UTME software puts the candidate's photograph in the corner of the
 * screen for the whole paper, and the real thing cannot be sat without one
 * captured at the registration centre. Students practise here to get used to
 * that screen, so a mock with a blank grey square where their face should be
 * does not look like the exam. This is the same picture, from the same place:
 * the student adds it once in Settings and every paper carries it.
 *
 * The image is cropped square and shrunk to 240px on the device before it is
 * sent. A phone camera photo is 3–8 MB; the server body limit is 100 KB, and a
 * passport photo on an exam slip is small. Doing the resize here means a
 * student on a slow connection never uploads megabytes for a thumbnail, and a
 * stored record stays a few kilobytes.
 */

const MAX_STORED = 240; // px, square
const ACCEPT = "image/png,image/jpeg,image/webp";

/** Crop to a centred square, shrink, and hand back a data URL. */
async function toPassport(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a picture file (JPG or PNG).");
  if (file.size > 12 * 1024 * 1024) throw new Error("That picture is too large — pick one under 12 MB.");

  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = MAX_STORED;
  canvas.height = MAX_STORED;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process the picture.");
  // White fill: a transparent PNG on the dark card would otherwise read as a
  // black square and look like a broken image.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, MAX_STORED, MAX_STORED);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, MAX_STORED, MAX_STORED);
  bitmap.close?.();

  const url = canvas.toDataURL("image/jpeg", 0.82);
  // ~16 KB of base64 per image at this size; anything wildly past that is a
  // sign the canvas fell back to a lossless format.
  if (url.length > 40_000) throw new Error("That picture could not be shrunk enough — try another.");
  return url;
}

/* ------------------------------------------------------------------ */
/*  JAMB-style candidate slip                                          */
/* ------------------------------------------------------------------ */

/**
 * The photograph as it appears on the exam screen: a square, a name, and the
 * registration number, boxed like the printout. `compact` is the header
 * version — it collapses to just the picture and name on a phone.
 */
export function PassportCard({
  name,
  phone,
  avatar,
  compact = false,
  className,
}: {
  name?: string | null;
  phone?: string | null;
  avatar?: string | null;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-[7px] border border-line bg-surface-2 p-1.5",
        className
      )}
      title={name ? `${name}${phone ? ` · ${phone}` : ""}` : "Candidate"}
    >
      <span className="relative grid h-11 w-9 shrink-0 place-items-center overflow-hidden rounded-[3px] border border-line-strong bg-white">
        {avatar ? (
          <img src={avatar} alt={name ? `${name} — passport photograph` : "Passport photograph"} className="h-full w-full object-cover" />
        ) : (
          <UserRound className="h-4 w-4 text-muted-warm" aria-hidden="true" />
        )}
      </span>
      <span className={cn("min-w-0", compact && "hidden sm:block")}>
        <span className="block max-w-[150px] truncate text-[12px] font-semibold leading-tight">
          {name || "Candidate"}
        </span>
        <span className="num block text-[10px] leading-tight text-muted">
          {phone || "No reg. number"}
        </span>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Upload / replace / remove — lives in Profile › Settings            */
/* ------------------------------------------------------------------ */

export function PassportUploader({
  avatar,
  onSaved,
}: {
  avatar: string | null | undefined;
  onSaved: (next: string | null) => void | Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(avatar ?? null);
  const toast = useToast();

  // The account can change underneath us (another tab, a refresh).
  useEffect(() => setPreview(avatar ?? null), [avatar]);

  const save = async (next: string | null) => {
    setBusy(true);
    const before = preview;
    setPreview(next); // optimistic — the picture appears the moment it is chosen
    try {
      await authApi.updateProfile({ avatar: next });
      await onSaved(next);
      toast(next ? "Passport photograph saved." : "Photograph removed.", "success");
    } catch (err) {
      setPreview(before);
      toast((err as Error).message || "Could not save the photograph.", "error");
    } finally {
      setBusy(false);
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await toPassport(file);
      await save(url);
    } catch (err) {
      toast((err as Error).message || "That picture did not work.", "error");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className={cn(
          "group relative grid h-[92px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-[5px] border-2 border-dashed border-line-strong bg-surface-2 transition-colors",
          !busy && "hover:border-electric hover:bg-electric/[0.04]"
        )}
        aria-label={preview ? "Replace passport photograph" : "Add passport photograph"}
      >
        {preview ? (
          <img src={preview} alt="Your passport photograph" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-muted">
            <UserRound className="h-6 w-6" aria-hidden="true" />
            <span className="text-[9.5px] font-medium uppercase tracking-wide">No photo</span>
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-black/45">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
          </span>
        )}
        {!busy && preview && (
          <span className="absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
        )}
      </button>

      <div className="min-w-0">
        <p className="text-[13.5px] font-semibold">Passport photograph</p>
        <p className="mt-1 max-w-[380px] text-[12px] leading-relaxed text-muted">
          Shows beside your name on every mock paper, the way JAMB's exam screen shows it.
          A clear, front-facing picture of your face is what you want here — it is cropped
          square and kept small.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="rounded-[6px] border border-line-strong bg-surface px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-electric hover:text-electric disabled:opacity-50"
          >
            {preview ? "Replace photo" : "Upload photo"}
          </button>
          {preview && (
            <button
              type="button"
              onClick={() => save(null)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium text-muted transition-colors hover:text-wrong disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          )}
        </div>
      </div>

      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = ""; // allow choosing the same file again
        }}
      />
    </div>
  );
}
