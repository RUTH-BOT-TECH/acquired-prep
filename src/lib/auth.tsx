import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { auth as apiAuth, setToken, getToken, type ApiUser, type ExamCountdown, ApiError } from "@/lib/api";
import { useRouter } from "@/lib/router";

type AuthState = {
  user: ApiUser | null;
  exam: ExamCountdown | null;
  ready: boolean;
  login: (identifier: string, password: string) => Promise<ApiUser>;
  signup: (body: {
    name: string;
    username?: string;
    phone: string;
    email?: string;
    password: string;
    subjects?: string[];
    /** Agent referral code (optional) — sticks to the account for commission. */
    ref?: string;
  }) => Promise<ApiUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: ApiUser | null) => void;
};

const Ctx = createContext<AuthState | null>(null);

/* A copy of the last account the server confirmed, kept on the device.
 *
 * Strictly a display aid for a bad network: it is written only after the
 * server answers, read only when a request fails for a reason that is not a
 * 401, and cleared the moment a 401 arrives or the student signs out. It never
 * grants anything — every permission still comes from /auth/me on the server.
 */
const LAST_USER_KEY = "ap-last-user";

function readLastUser(): ApiUser | null {
  try {
    const raw = window.localStorage.getItem(LAST_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ApiUser;
    return parsed && parsed.phone ? parsed : null;
  } catch {
    return null;
  }
}

function writeLastUser(user: ApiUser | null) {
  try {
    if (user) window.localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* private mode — the cache is optional */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { navigate } = useRouter();
  const [user, setUser] = useState<ApiUser | null>(null);
  const [exam, setExam] = useState<ExamCountdown | null>(null);
  const [ready, setReady] = useState(false);

  /* Restore the session.
   *
   * Only an explicit 401 means "you are not signed in". Everything else — a
   * dropped connection (status 0), a 429 from the rate limiter, a cold lambda
   * answering 500 — is the server being unavailable, not the student being
   * signed out.
   *
   * This used to clear the user on ANY error, so one WiFi hiccup on a school
   * network logged a student out of a session that was perfectly valid. That
   * is the "it logs me out for any small thing" they were seeing: the token
   * was still good, the account was still good, only the last request failed.
   */
  const refresh = useCallback(async () => {
    try {
      /* Always ask the server — even when the local token is gone. The 30-day
       * session cookie rides along with same-origin requests, so a browser
       * that lost its localStorage copy (storage eviction, private mode, a
       * second origin) gets the session back and re-seeds the token here,
       * instead of being dumped on the login form. That false "signed out"
       * is exactly what kept forcing him to relog on every device. */
      const res = await apiAuth.me();
      setToken(res.token);
      setUser(res.user);
      setExam(res.exam || null);
      // A confirmed account is the only thing worth caching.
      writeLastUser(res.user);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 401) {
        // The session really is gone: the server no longer knows this token.
        setUser(null);
        try {
          window.localStorage.removeItem(LAST_USER_KEY);
        } catch {
          /* private mode */
        }
      } else {
        /* Offline or the server is unwell. Keep the student signed in and show
         * the last account we knew about, so a refresh on a bad network still
         * renders their dashboard instead of a login form. */
        const cached = readLastUser();
        if (cached) setUser(cached);
      }
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await apiAuth.login(identifier, password);
    setToken(res.token);
    setUser(res.user);
    setExam(res.exam || null);
    writeLastUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(
    async (body: {
      name: string;
      phone: string;
      email?: string;
      password: string;
      subjects?: string[];
    }) => {
      const res = await apiAuth.signup(body);
      setToken(res.token);
      setUser(res.user);
      setExam(res.exam || null);
      writeLastUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiAuth.logout();
    } catch {
      /* sign out locally regardless */
    }
    setToken(null);
    setUser(null);
    writeLastUser(null);
    navigate("/");
  }, [navigate]);

  const setUserAndCache = useCallback((u: ApiUser | null) => {
    setUser(u);
    writeLastUser(u);
  }, []);

  const value = useMemo(
    () => ({ user, exam, ready, login, signup, logout, refresh, setUser: setUserAndCache }),
    [user, exam, ready, login, signup, logout, refresh, setUserAndCache]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** Route guard: bounces to /login, remembering where the student was heading. */
export function useRequireAuth() {
  const { user, ready } = useAuth();
  const { path, navigate } = useRouter();
  useEffect(() => {
    if (ready && !user) {
      navigate(`/login?next=${encodeURIComponent(path)}`, { replace: true });
    }
  }, [ready, user, path, navigate]);
  return { user, ready };
}
