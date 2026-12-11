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
  }) => Promise<ApiUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: ApiUser | null) => void;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { navigate } = useRouter();
  const [user, setUser] = useState<ApiUser | null>(null);
  const [exam, setExam] = useState<ExamCountdown | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setReady(true);
      return;
    }
    try {
      const res = await apiAuth.me();
      setUser(res.user);
      setExam(res.exam || null);
    } catch (err) {
      // 401 simply means "not signed in" — not an error worth surfacing
      if (!(err instanceof ApiError) || err.status !== 401) {
        /* keep whatever we have */
      }
      setUser(null);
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
    navigate("/");
  }, [navigate]);

  const value = useMemo(
    () => ({ user, exam, ready, login, signup, logout, refresh, setUser }),
    [user, exam, ready, login, signup, logout, refresh]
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
