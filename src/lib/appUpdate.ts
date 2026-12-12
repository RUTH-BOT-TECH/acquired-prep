/* ACQUIRED PREP — "is this phone running the deploy I think it is?"
 *
 * The problem this solves
 *   A phone does not re-download a site the way a laptop does. Once the app is
 *   on the home screen, or just sitting in the background for hours, the OS
 *   keeps the page alive and simply brings it forward. The page never asks for
 *   a new index.html, so it never picks up a release. A student taps the icon,
 *   sees the old build, and reports "you didn't update it".
 *
 * What this does
 *   The server stamps every response with the id of the bundle it is serving.
 *   We keep the id we booted with, re-check when the app comes back to the
 *   foreground, and reload if the server has moved on. One reload, then it is
 *   current. Reloads are rate-limited so a half-finished deploy cannot trap a
 *   student in a refresh loop.
 */

const RELOAD_KEY = 'acquired-update-reloaded-at';
const MIN_RELOAD_GAP_MS = 30_000;

let bootBuild: string | null = null;

async function serverBuild(): Promise<string | null> {
  try {
    const res = await fetch(`/build?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as { build?: string };
    return body.build ?? null;
  } catch {
    return null;
  }
}

function recentlyReloaded(): boolean {
  try {
    const at = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    return Date.now() - at < MIN_RELOAD_GAP_MS;
  } catch {
    return false;
  }
}

async function checkForUpdate(watched: string): Promise<void> {
  if (recentlyReloaded()) return;
  const current = await serverBuild();
  // Only act on a definite, different build. A failed check (offline, cold
  // start, network blip) must never reload the page out from under a student.
  if (!current || current === watched || current === 'unknown') return;
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* private mode — reload anyway */
  }
  window.location.replace(window.location.pathname + '?v=' + current);
}

/** Call once on boot. Safe to call twice; only the first boots. */
export function startUpdateWatcher(): void {
  if (bootBuild !== null) return;
  void (async () => {
    bootBuild = await serverBuild();
    if (!bootBuild) return;

    // The worker announces a new build to every tab it takes control of.
    // Honour it once — this is what catches a tab that stayed open.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'RELOAD_FOR_BUILD' && !recentlyReloaded()) {
          try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* ignore */ }
          const v = String(e.data.version || Date.now());
          window.location.replace(window.location.pathname + '?v=' + encodeURIComponent(v));
        }
      });
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => undefined);
    }

    // Coming back from the background is the moment a stale page is noticed.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void checkForUpdate(bootBuild!);
    });

    // A long exam can sit open across a deploy; re-check on a slow tick.
    window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkForUpdate(bootBuild!);
    }, 5 * 60_000);
  })();
}

/** For diagnostics: the build this tab actually booted with. */
export function bootedBuild(): string | null {
  return bootBuild;
}
