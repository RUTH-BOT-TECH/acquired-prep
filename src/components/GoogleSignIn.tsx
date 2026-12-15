import { useCallback, useEffect, useRef, useState } from "react";
import { Phone, ShieldCheck } from "lucide-react";
import { Button, useToast } from "@/lib/ui";
import { setToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/lib/router";

/**
 * Sign in with Google.
 *
 * Google tells us who someone is but never gives a phone number, and this app
 * keys on phone for PINs, WhatsApp and the leaderboard. So the flow is:
 *
 *   1. Google proves the identity
 *   2. known account -> straight in
 *   3. new account   -> one screen asking for a phone, once
 *
 * If no client id is available at all the button renders disabled with a
 * plain explanation rather than doing nothing when tapped. The id is public
 * (every page that shows a Google button ships it), so the page happily takes
 * it from the server's /auth/google/status when the bundle was built without
 * VITE_GOOGLE_CLIENT_ID — the button must never die over a build setting.
 */

type GoogleCredentialResponse = { credential?: string; select_by?: string };

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (o: {
            client_id: string;
            callback: (r: GoogleCredentialResponse) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            o: { theme?: string; size?: string; width?: number; text?: string; shape?: string }
          ) => void;
        };
      };
    };
  }
}

const GIS_SRC = "https://accounts.google.com/gsi/client";

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Google script failed")));
      return;
    }
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google script failed"));
    document.head.appendChild(s);
  });
}

/** Google's mark, drawn inline so nothing external is needed to paint it. */
function GoogleMark({ muted = false }: { muted?: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill={muted ? "#b8b8bd" : "#EA4335"}
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill={muted ? "#c9c9ce" : "#4285F4"}
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill={muted ? "#d4d4d9" : "#FBBC05"}
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill={muted ? "#dcdce1" : "#34A853"}
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleSignIn({ label = "Continue with Google" }: { label?: string }) {
  const toast = useToast();
  const { navigate } = useRouter();
  const { refresh } = useAuth();
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [busy, setBusy] = useState(false);
  const [needsPhone, setNeedsPhone] = useState<{
    linkToken: string;
    email: string;
    name: string;
  } | null>(null);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  // The Google client id is public — it ships in every page that shows a
  // Google button. Prefer the value baked in at build time; otherwise ask the
  // server (which holds the real GOOGLE_CLIENT_ID) so the button works no
  // matter how the bundle was built.
  const [clientId, setClientId] = useState<string>(
    (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || ""
  );

  const handleCredential = useCallback(
    async (credential: string) => {
      setBusy(true);
      try {
        const res = await fetch("/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Google sign-in failed");

        if (data.needsPhone) {
          setNeedsPhone({
            linkToken: data.linkToken,
            email: data.email,
            name: data.name || "",
          });
          setBusy(false);
          return;
        }

        setToken(data.token);
        await refresh();
        navigate("/dashboard");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Google sign-in failed", "error");
        setBusy(false);
      }
    },
    [navigate, refresh, toast]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let id = clientId;
      if (!id) {
        try {
          const res = await fetch("/auth/google/status");
          const data = await res.json().catch(() => ({}));
          id = typeof data?.clientId === "string" ? data.clientId : "";
        } catch {
          id = "";
        }
      }
      if (cancelled) return;
      if (!id) {
        setStatus("failed");
        return;
      }
      setClientId(id);
      try {
        await loadGis();
        if (cancelled || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: id,
          callback: (r) => {
            if (r.credential) handleCredential(r.credential);
          },
          cancel_on_tap_outside: true,
        });
        if (!buttonRef.current) return;
        buttonRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          width: 320,
          text: "continue_with",
          shape: "rectangular",
        });
        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, handleCredential]);

  /* ---------- step 2: the one extra question ---------- */
  if (needsPhone) {
    const finish = async () => {
      if (phone.replace(/\D/g, "").length < 11) {
        toast("Enter your 11-digit phone number", "error");
        return;
      }
      setSaving(true);
      try {
        const res = await fetch("/auth/google/phone", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ linkToken: needsPhone.linkToken, phone, name: needsPhone.name }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Could not finish sign-up");
        setToken(data.token);
        await refresh();
        navigate("/dashboard");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Could not finish sign-up", "error");
        setSaving(false);
      }
    };

    return (
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-electric" />
          <h3 className="text-[14px] font-semibold">One more thing</h3>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          We have your Google account
          {needsPhone.email ? (
            <>
              {" "}
              (<b className="text-text">{needsPhone.email}</b>)
            </>
          ) : null}
          . Add a phone number so we can send your PINs.
        </p>

        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, "").slice(0, 14))}
          placeholder="08031234567"
          inputMode="tel"
          autoFocus
          className="mt-3 h-11 w-full rounded-[9px] border-[1.5px] border-line bg-surface px-3 text-[14px] font-semibold tracking-wide outline-none focus:border-electric"
        />

        <Button className="mt-2.5 w-full" onClick={finish} loading={saving}>
          Create my account
        </Button>

        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-correct" />
          Used only for exam PINs and account recovery. We never post or message anyone.
        </p>
      </div>
    );
  }

  /* ---------- step 1: the button ---------- */

  // The container is mounted from the first render and always visible: Google
  // refuses to paint into a display:none node, which is why a "render when
  // ready" div shows nothing. The placeholder is laid over the top so the
  // space never collapses while the script is still loading.
  if (status !== "failed") {
    return (
      <div className="w-full">
        <div className="relative w-full min-h-[44px]">
          <div ref={buttonRef} className="flex justify-center" />
          {status !== "ready" && (
            <button
              type="button"
              disabled
              className="absolute inset-0 inline-flex w-full cursor-wait items-center justify-center gap-2.5 rounded-[9px] border border-line bg-surface px-4 py-2.5 text-[13.5px] font-medium text-muted"
            >
              <GoogleMark muted />
              {status === "failed" ? "Google sign-in is unavailable right now" : label}
            </button>
          )}
        </div>
        {busy && <p className="mt-2 text-center text-[11.5px] text-muted">Signing you in…</p>}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled
      title="Google sign-in is unavailable right now — use your phone and password"
      className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-[9px] border border-line bg-surface px-4 py-2.5 text-[13.5px] font-medium text-muted"
    >
      <GoogleMark muted />
      {label}
    </button>
  );
}

export { GoogleMark };
