/* ============================================================
   ACQUIRED PREP — API client
   Talks to the Express backend that ships in the same repo, so
   every call is same-origin: no CORS, no separate deploy, and the
   sandboxed preview works without special-casing localhost.
   ============================================================ */

const TOKEN_KEY = "ap-token";

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode — session simply won't persist */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(
      "Can't reach the server. Check your connection and try again.",
      0
    );
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      (data as { error?: string; message?: string })?.error ||
      (data as { message?: string })?.message ||
      `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

/* ------------------------------------------------------------ types */

export type ApiUser = {
  phone: string;
  email: string | null;
  name: string;
  /** JAMB-style passport photo: a 240px square JPEG data URL, or null. */
  avatar?: string | null;
  score: number;
  streak: number;
  subjects: string[];
  premium: boolean;
  premiumUntil: string | null;
  createdAt?: string;
};

export type ExamCountdown = {
  days?: number;
  date?: string;
  label?: string;
  [k: string]: unknown;
};

export type ApiQuestion = {
  id: string;
  subject: string;
  year: string | null;
  question: string;
  /**
   * Four options is the JAMB convention; English Language papers carry five.
   * Typed as a partial record so a 4-option question is still valid.
   */
  options: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>;
  image?: string | null;
  answer_image?: string | null;
  topic?: string | null;
  exam_type?: string | null;
  /** present only when the API was asked for it */
  answer?: "A" | "B" | "C" | "D";
  explanation?: string;
};

export type SubjectInfo = {
  name: string;
  emoji: string;
  questions: number;
  newestYear: string | null;
  file?: string;
  group?: string;
};

export type SubjectsResponse = {
  ok: boolean;
  totalSubjects: number;
  totalQuestions: number;
  compulsory: string;
  subjects: SubjectInfo[];
  groups?: Record<string, SubjectInfo[]>;
};

export type LeaderboardEntry = {
  position: number;
  medal: string | null;
  name: string;
  phone: string;
  score: number;
  streak: number;
  premium: boolean;
  subjects: string[];
};

export type LeaderboardResponse = {
  ok: boolean;
  leaderboard: LeaderboardEntry[];
  you: { position: number; totalPlayers: number } | null;
};

/* ------------------------------------------------------------ auth */

export const auth = {
  signup: (body: {
    name: string;
    username?: string;
    phone: string;
    email?: string;
    password: string;
    subjects?: string[];
    /** Agent referral code (optional) — sticks to the account for commission. */
    ref?: string;
  }) =>
    request<{ ok: boolean; message: string; token: string; user: ApiUser; exam: ExamCountdown }>(
      "/auth/signup",
      { method: "POST", body: JSON.stringify(body) }
    ),

  login: (login: string, password: string) =>
    request<{ ok: boolean; message: string; token: string; user: ApiUser; exam: ExamCountdown }>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ login, password }) }
    ),

  me: () =>
    request<{
      ok: boolean;
      token: string;
      user: ApiUser;
      exam: ExamCountdown;
      stats?: Record<string, number>;
    }>("/auth/me"),

  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),

  updateProfile: (body: { name?: string; email?: string; avatar?: string | null }) =>
    request<{ ok: boolean; user: ApiUser }>("/auth/profile", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  changePassword: (current: string, next: string) =>
    request<{ ok: boolean }>("/auth/password", {
      method: "POST",
      body: JSON.stringify({ current, next }),
    }),

  saveSubjects: (subjects: string[]) =>
    request<{ ok: boolean; subjects: string[] }>("/auth/subjects", {
      method: "POST",
      body: JSON.stringify({ subjects }),
    }),

  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    request<{ ok: boolean; phone: string; message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),
};

/* -------------------------------------------------------- question bank */

export const bank = {
  subjects: () => request<SubjectsResponse>("/subjects"),

  question: (params: {
    subject: string;
    year?: string;
    topic?: string;
    /* WAEC / NECO / JAMB UTME. The bank has always carried exam_type; until now
     * nothing could ask for it, so 2,882 WAEC rows sat indistinguishable. */
    exam?: string;
    /* A set text, e.g. "Wounds to Wings". Hard filter — never falls back. */
    novel?: string;
    answer?: boolean;
    random?: boolean;
  }) => {
    const qs = new URLSearchParams({ subject: params.subject });
    if (params.year) qs.set("year", params.year);
    if (params.topic) qs.set("topic", params.topic);
    if (params.exam) qs.set("exam", params.exam);
    if (params.novel) qs.set("novel", params.novel);
    if (params.answer) qs.set("answer", "true");
    if (params.random) qs.set("random", "true");
    return request<{
      ok: boolean;
      question: ApiQuestion;
      /* 'capped' = signed in with the daily allowance spent.
       * 'anonymous' = no account, so no key was ever going to be issued.
       * null = the key came back. */
      locked?: "capped" | "anonymous" | null;
      meta: { fresh: boolean; remaining: number | null; seen: number };
    }>(`/question?${qs}`);
  },

  /* Which exam bodies exist for a subject, with live counts. */
  exams: (subject?: string) =>
    request<{
      ok: boolean;
      subject: string | null;
      exams: { exam: string; questions: number; years: number[] }[];
    }>(`/exams${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`),

  /* The set texts carried in the bank, with counts and chapter numbers. */
  novels: (subject?: string) =>
    request<{
      ok: boolean;
      subject: string | null;
      novels: { title: string; subject: string; questions: number; chapters: number[] }[];
    }>(`/novels${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`),

  /* How many questions each chapter of a text has, so the study guide never
   * promises a quiz that does not exist. */
  novelChapters: (title: string) =>
    request<{
      ok: boolean;
      title: string;
      chapters: { chapter: number; questions: number }[];
    }>(`/novels/${encodeURIComponent(title)}/chapters`),

  years: (subject: string) =>
    request<{ ok: boolean; years: string[] }>(`/years?subject=${encodeURIComponent(subject)}`),

  /* Topics in a subject, with counts — the spine of "browse by topic". */
  topics: (subject: string) =>
    request<{
      ok: boolean;
      subject: string;
      total: number;
      topics: { name: string; questions: number }[];
    }>(`/topics?subject=${encodeURIComponent(subject)}`),

  answer: (body: { question_id: string; choice: string; phone?: string }) =>
    request<{
      ok: boolean;
      correct: boolean;
      answer: string;
      explanation: string;
      points: number;
      score: number;
      streak: number;
      message?: string;
    }>("/answer", { method: "POST", body: JSON.stringify(body) }),

  daily: (subject?: string) =>
    request<{ ok: boolean; question: ApiQuestion }>(
      `/daily-question${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`
    ),
};

/* --------------------------------------------------------------- mock */

export type MockQuestion = ApiQuestion & { answer?: undefined };

export const mock = {
  start: (body: {
    subjects: string[];
    count: number;
    secondsPerQuestion?: number;
    /** fixed exam clock in minutes (myschool-style: 35 practice / 120 mock) */
    durationMin?: number;
    /** include set-text (novel) questions in English papers — default true */
    includeNovel?: boolean;
    /** include comprehension passages — default true */
    includeComprehension?: boolean;
    phone?: string;
  }) =>
    request<{
      ok: boolean;
      examId: string;
      total: number;
      /** how many questions this student may still answer with keys today;
       *  `remaining: null` means unlimited (Premium) */
      allowance?: { limit: number; remaining: number | null; premium: boolean };
      subjects: string[];
      durationSec: number;
      deadline: number;
      secondsPerQuestion: number;
      questions: MockQuestion[];
      instructions: string[];
    }>("/mock/start", { method: "POST", body: JSON.stringify(body) }),

  submit: (body: { examId: string; answers: Record<string, string>; phone?: string }) =>
    request<{
      ok: boolean;
      examId: string;
      /** stored paper id — use this to re-open the answer sheet later */
      paperId: number | null;
      total: number;
      /** the full paper size — a free report may cover fewer questions */
      paperTotal?: number;
      /** questions whose answers stayed locked behind the free allowance */
      lockedCount?: number;
      correct: number;
      wrong: number;
      skipped: number;
      percent: number;
      score: number;
      jambScore?: number;
      breakdown?: Array<{ subject: string; total: number; correct: number; percent: number }>;
      review?: Array<{
        id: string;
        question: string;
        options: Record<string, string>;
        answer: string;
        given: string | null;
        explanation: string;
        subject: string;
        year?: string | null;
        /** false = no passage existed, so the item was never scored. */
        counted?: boolean;
        topic?: string | null;
      }>;
      /** Per-topic score, weakest first — what to revise tonight. */
      byTopic?: Array<{
        subject: string;
        topic: string;
        total: number;
        correct: number;
        percent: number;
      }>;
    }>("/mock/submit", { method: "POST", body: JSON.stringify(body) }),

  history: (limit = 20) =>
    request<{
      ok: boolean;
      mocks: Array<{
        id: string;
        subject: string;
        total: number;
        correct: number;
        score: number;
        percent: number;
        durationSec: number;
        startedAt: string;
        finishedAt: string | null;
      }>;
    }>(`/mock/history?limit=${limit}`),
};

/* -------------------------------------------------------- leaderboard */

export const social = {
  leaderboard: (limit = 15) => request<LeaderboardResponse>(`/leaderboard?limit=${limit}&format=1`),
  progress: () =>
    request<{
      ok: boolean;
      subjects?: Array<{ subject: string; answered: number; correct: number; percent: number }>;
      [k: string]: unknown;
    }>("/user/progress"),
};

/* ------------------------------------------------------- study rooms */

export type CommunityQuestion = {
  id: number;
  user_phone: string;
  user_name: string;
  subject: string;
  body: string;
  image?: string | null;
  helped: number;
  created_at: string;
  comment_count?: number;
};

export type CommunityComment = {
  id: number;
  question_id: number;
  user_phone: string;
  user_name: string;
  body: string;
  accepted: number;
  created_at: string;
};

export type RoomInfo = {
  slug: string;
  name: string;
  emoji: string;
  group: string;
  live: number;
};

export type RoomMessage = {
  id: number;
  room: string;
  user_phone: string;
  user_name: string;
  body: string;
  created_at: string;
};

export type CommunityNotification = {
  id: number;
  kind: string;
  question_id: number | null;
  message: string;
  read_at: string | null;
  created_at: string;
};

export const community = {
  questions: (subject = "", limit = 20, offset = 0) =>
    request<{ ok: true; questions: CommunityQuestion[] }>(
      `/community/questions?${new URLSearchParams({
        ...(subject ? { subject } : {}),
        limit: String(limit),
        offset: String(offset),
      })}`
    ),
  question: (id: number) =>
    request<{ ok: true; question: CommunityQuestion; comments: CommunityComment[] }>(
      `/community/questions/${id}`
    ),
  remove: (id: number) =>
    request<{ ok: true }>(`/community/questions/${id}`, { method: "DELETE" }),
  ask: (body: { subject: string; body: string; image?: string | null }) =>
    request<{ ok: true; question: CommunityQuestion }>(`/community/questions`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  comment: (id: number, body: string) =>
    request<{ ok: true; comment: CommunityComment }>(`/community/questions/${id}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  markHelped: (id: number, commentId: number) =>
    request<{ ok: true }>(`/community/questions/${id}/helped`, {
      method: "POST",
      body: JSON.stringify({ comment_id: commentId }),
    }),
  report: (body: { kind: string; target_id: string | number; reason?: string }) =>
    request<{ ok: true }>(`/community/report`, { method: "POST", body: JSON.stringify(body) }),
  notifications: () =>
    request<{ ok: true; notifications: CommunityNotification[] }>(`/community/notifications`),
  readNotifications: () =>
    request<{ ok: true }>(`/community/notifications/read`, { method: "POST" }),
};

export const livestream = {
  active: () => request<{ ok: true; stream: { id: string; title: string; startedAt: string } | null }>(`/livestream/active`),
  watchToken: () => request<{ ok: true; token: string; url: string; stream: { id: string; title: string; startedAt: string } }>(`/livestream/watch-token`, { method: "POST" }),
};

export const rooms = {
  list: () =>
    request<{ ok: true; voiceReady: boolean; rooms: RoomInfo[] }>(`/rooms`),
  token: (slug: string) =>
    request<{ ok: true; token: string; url: string; identity: string; name: string; room: string }>(
      `/rooms/${encodeURIComponent(slug)}/token`,
      { method: "POST" }
    ),
  chat: (slug: string, after = 0) =>
    request<{ ok: true; messages: RoomMessage[] }>(
      `/rooms/${encodeURIComponent(slug)}/chat?after=${after}`
    ),
  say: (slug: string, body: string) =>
    request<{ ok: true; message: RoomMessage }>(`/rooms/${encodeURIComponent(slug)}/chat`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
};
