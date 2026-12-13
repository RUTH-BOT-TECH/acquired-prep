import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type RouterValue = {
  path: string;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
};

const RouterContext = createContext<RouterValue | null>(null);

function readHash(): string {
  const raw = window.location.hash.replace(/^#/, "");
  if (raw.length > 0) return raw;
  /* No hash at all.
   *
   * This app routes on the hash, and there is no server-side router, so
   * /premium with no hash used to resolve to "/" — a refresh on a page reached
   * by a plain link dropped the student on the landing page, which reads as
   * being signed out. The pathname is the best guess available, and renderRoute
   * falls back to the landing page for anything it does not recognise, so
   * guessing costs nothing.
   */
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  return path;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(() =>
    typeof window === "undefined" ? "/" : readHash()
  );

  useEffect(() => {
    const onHashChange = () => setPath(readHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    const next = to.startsWith("/") ? to : `/${to}`;
    if (opts?.replace) {
      window.history.replaceState(null, "", `#${next}`);
      setPath(next);
    } else if (next !== readHash()) {
      window.location.hash = next;
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const value = useMemo(() => ({ path, navigate }), [path, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("useRouter must be used inside RouterProvider");
  return ctx;
}

/** Matches "/learning/:id" style patterns. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const a = path.split("?")[0].split("/").filter(Boolean);
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}
