import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/lib/ui";

/**
 * Install the app, offered in words a student understands.
 *
 * Chrome's own install UI lives in a menu most people never open, and once it
 * has been dismissed it stays quiet for a long time. For a product used every
 * day on a phone, that is the difference between an app and a bookmark.
 *
 * Deliberately quiet about itself:
 *
 *   - Never shown if the app is already installed (display-mode: standalone,
 *     or iOS's navigator.standalone).
 *   - Never shown again in the same browser once dismissed. Nagging is how
 *     people learn to ignore banners.
 *   - Android gets the real one-tap prompt via beforeinstallprompt.
 *   - iOS gets instructions, because Safari has no prompt API at all and a
 *     button that does nothing is worse than a sentence that works.
 */

const DISMISSED_KEY = "ap-install-dismissed";

type BipEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches;
  // iOS has never implemented display-mode for home-screen apps reliably
  const ios = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mq || ios);
}

function isIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iOS = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports as Macintosh but has a touch screen
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  return iOS || ipadOs;
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BipEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (localStorage.getItem(DISMISSED_KEY) === "1") return;
    } catch {
      /* private mode — showing it is harmless */
    }

    const onBip = (e: Event) => {
      // Chrome fires this when the app is installable. Suppressing it keeps
      // Chrome from showing its own mini-infobar and lets us ask in our words.
      e.preventDefault();
      setDeferred(e as BipEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onBip);

    // Safari: no event, so decide on our own after a moment on the page.
    if (isIos()) {
      const t = window.setTimeout(() => setShow(true), 4000);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", onBip);
      };
    }

    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* nothing to do */
    }
  };

  const install = async () => {
    if (isIos()) {
      setIosHelp(true);
      return;
    }
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") setShow(false);
    else dismiss();
    setDeferred(null);
  };

  if (!show) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md sm:left-auto sm:right-5 sm:mx-0">
      <div className="rounded-[12px] border border-line bg-surface p-4 shadow-[0_10px_40px_-12px_rgba(17,17,17,0.35)]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[9px] bg-electric text-white">
            <Download className="h-4 w-4" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium">Keep ACQUIRED PREP on your phone</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              {iosHelp
                ? "Tap the Share button at the bottom of Safari, then choose “Add to Home Screen”."
                : "Opens full screen, works when your data is low, and you stop hunting for the link."}
            </p>

            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" onClick={install}>
                {iosHelp ? "Got it" : "Install"}
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                Not now
              </Button>
            </div>
          </div>

          <button
            onClick={dismiss}
            aria-label="Dismiss"
            className="-mr-1 -mt-1 rounded p-1 text-muted transition-colors hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
