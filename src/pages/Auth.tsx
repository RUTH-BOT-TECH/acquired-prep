import { useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Button, Field, Input, Logo, Pill, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { ORG } from "@/data/site";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { cn } from "@/utils/cn";

/**
 * MOCK AUTHENTICATION — every handler below resolves locally after a short
 * delay. Replace `fakeRequest` with the real auth call when the backend lands.
 */
const fakeRequest = (ms = 1100) => new Promise((r) => setTimeout(r, ms));

type AuthShellProps = {
  eyebrow: string;
  title: ReactNode;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  side: "login" | "register" | "forgot" | "reset";
};

const SIDE_COPY: Record<
  AuthShellProps["side"],
  { label: string; headline: string; body: string; points: string[] }
> = {
  login: {
    label: "Welcome back",
    headline: "Your last paper ended at 274.",
    body: "Sign in to pick up the question you flagged in Physics and finish today's drill.",
    points: ["Resume where you stopped", "Full attempt history", "Study reminders intact"],
  },
  register: {
    label: "New candidate",
    headline: "Set up your file in under a minute.",
    body: "Tell us the examination you are sitting and your four subjects. Everything downstream adapts to it.",
    points: ["Free diagnostic paper", "No card required", "Delete your data any time"],
  },
  forgot: {
    label: "Account recovery",
    headline: "We will send a reset link.",
    body: "Enter the email on your candidate profile. The link expires after thirty minutes.",
    points: ["Single-use link", "30-minute expiry", "No passwords stored in plain text"],
  },
  reset: {
    label: "Set a new password",
    headline: "Choose something you will not forget at 7am.",
    body: "Eight characters minimum, with a number. Your sessions elsewhere will be signed out.",
    points: ["Minimum 8 characters", "Session invalidation", "Strength meter included"],
  },
};

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
  side,
}: AuthShellProps) {
  const { navigate } = useRouter();
  const copy = SIDE_COPY[side];

  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
      {/* form column */}
      <div className="flex min-h-screen flex-col px-5 py-7 sm:px-8 lg:px-14 lg:py-9">
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-[13px] font-medium text-muted transition-colors hover:text-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to site
          </button>
          <button
            onClick={() => navigate("/")}
            aria-label="ACQUIRED PREP home"
            className="lg:hidden"
          >
            <Logo />
          </button>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="label text-electric">{eyebrow}</span>
            <h1 className="display mt-4 text-[clamp(1.75rem,3.6vw,2.4rem)] font-semibold">
              {title}
            </h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-7 border-t border-line pt-5 text-center text-[13.5px] text-muted">
              {footer}
            </div>
          </motion.div>
        </div>

        <p className="mx-auto max-w-[420px] text-[11.5px] leading-relaxed text-muted">
          {ORG.parent} · {ORG.address}
        </p>
      </div>

      {/* brand column */}
      <aside className="relative hidden overflow-hidden bg-navy text-[#f7f7f7] lg:block">
        <div
          className="absolute inset-0 opacity-[0.13]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0 31px, #f7f7f7 31px 32px)",
          }}
          aria-hidden="true"
        />
        <div
          className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-electric/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo invert />

          <div>
            <span className="label text-white/50">{copy.label}</span>
            <p className="display mt-5 max-w-md text-[clamp(1.8rem,2.6vw,2.6rem)] font-semibold">
              {copy.headline}
            </p>
            <p className="mt-5 max-w-sm text-[14.5px] leading-relaxed text-white/65">
              {copy.body}
            </p>
            <ul className="mt-8 space-y-3 border-t border-white/15 pt-7">
              {copy.points.map((p) => (
                <li key={p} className="flex items-center gap-3 text-[13.5px] text-white/75">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-electric/60 bg-electric/25">
                    <Check className="h-3 w-3 text-white" />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <p className="flex items-center gap-2 text-[12px] text-white/45">
            <ShieldCheck className="h-3.5 w-3.5" />
            Your password is hashed on our server and never stored in the browser.
          </p>
        </div>
      </aside>
    </div>
  );
}

function PasswordField({
  id,
  value,
  onChange,
  invalid,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
        className="pr-11"
        placeholder="••••••••"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-[6px] text-muted transition-colors hover:text-text"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function LoginPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    const isPhone = /^[0-9+\s-]{10,}$/.test(email.trim());
    if (!isPhone && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      next.email = "Enter your phone number or email address.";
    }
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      toast(`Welcome back, ${user.name.split(" ")[0]}!`, "success");
      const next = new URLSearchParams(window.location.hash.split("?")[1] || "").get("next");
      navigate(user.premium ? next || "/dashboard" : next || "/dashboard");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Something went wrong. Try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      side="login"
      eyebrow="Student sign in"
      title="Continue your preparation."
      subtitle="Use the phone number on your candidate profile."
      footer={
        <>
          No account yet?{" "}
          <button
            onClick={() => navigate("/register")}
            className="font-medium text-electric underline-offset-4 hover:underline"
          >
            Create one free
          </button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && (
          <div
            role="alert"
            className="rounded-[8px] border border-wrong/30 bg-wrong/8 px-3.5 py-3 text-[13px] text-wrong"
          >
            {serverError}
          </div>
        )}

        <Field label="Phone or email" htmlFor="login" error={errors.email}>
          <Input
            id="login"
            type="text"
            inputMode="text"
            value={email}
            autoComplete="username"
            placeholder="08031234567"
            invalid={!!errors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password}
          hint={
            <button
              type="button"
              onClick={() => navigate("/forgot-password")}
              className="text-electric underline-offset-4 hover:underline"
            >
              Forgot?
            </button>
          }
        >
          <PasswordField
            id="password"
            value={password}
            onChange={setPassword}
            invalid={!!errors.password}
            autoComplete="current-password"
          />
        </Field>

        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Sign in
          {!loading && <ArrowRight className="h-4 w-4" />}
        </Button>

        <p className="text-center text-[12.5px] text-muted">
          Sign in with the same phone number you registered with.
        </p>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const { signup } = useAuth();
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    exam: "JAMB UTME",
    password: "",
    confirm: "",
    agree: false,
  });
  const [subjectList, setSubjectList] = useState<string[]>(["English"]);
  const [serverError, setServerError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const strength = (() => {
    const p = form.password;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();
  const strengthMeta = [
    { label: "Too short", tone: "bg-wrong" },
    { label: "Weak", tone: "bg-wrong" },
    { label: "Fair", tone: "bg-flag" },
    { label: "Good", tone: "bg-electric" },
    { label: "Strong", tone: "bg-correct" },
  ][strength];

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const digits = form.phone.replace(/[^0-9]/g, "").replace(/^234/, "0");
    if (form.name.trim().length < 2) next.name = "Enter your full name.";
    if (!/^0[789]\d{9}$/.test(digits))
      next.phone = "Enter a valid Nigerian number, e.g. 08031234567.";
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(form.email))
      next.email = "That email doesn't look right.";
    if (strength < 2) next.password = "Use at least 8 characters with a number.";
    if (form.confirm !== form.password) next.confirm = "Passwords do not match.";
    if (!form.agree) next.agree = "You must accept the terms to continue.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await signup({
        name: form.name.trim(),
        phone: digits,
        email: form.email.trim() || undefined,
        password: form.password,
        subjects: subjectList,
      });
      toast(`Welcome to ACQUIRED PREP, ${user.name.split(" ")[0]}!`, "success");
      navigate("/dashboard");
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not create your account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      side="register"
      eyebrow="Create candidate profile"
      title="Start with a diagnostic paper."
      subtitle="Free, no card required. Your first report lands in about twelve minutes."
      footer={
        <>
          Already registered?{" "}
          <button
            onClick={() => navigate("/login")}
            className="font-medium text-electric underline-offset-4 hover:underline"
          >
            Sign in
          </button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4.5">
        {serverError && (
          <div
            role="alert"
            className="rounded-[8px] border border-wrong/30 bg-wrong/8 px-3.5 py-3 text-[13px] text-wrong"
          >
            {serverError}
          </div>
        )}
        <Field label="Full name" htmlFor="name" error={errors.name}>
          <Input
            id="name"
            value={form.name}
            autoComplete="name"
            placeholder="Chiamaka Obi"
            invalid={!!errors.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>

        <Field
          label="Phone number"
          htmlFor="rphone"
          error={errors.phone}
          hint="Used to sign in"
        >
          <Input
            id="rphone"
            type="tel"
            inputMode="tel"
            value={form.phone}
            autoComplete="tel"
            placeholder="08031234567"
            invalid={!!errors.phone}
            onChange={(e) => set("phone", e.target.value)}
          />
        </Field>

        <Field label="Email address" htmlFor="remail" error={errors.email} hint="optional">
          <Input
            id="remail"
            type="email"
            value={form.email}
            autoComplete="email"
            placeholder="you@example.com"
            invalid={!!errors.email}
            onChange={(e) => set("email", e.target.value)}
          />
        </Field>

        <Field label="Target examination" htmlFor="exam" hint="Changeable later">
          <div className="relative">
            <select
              id="exam"
              value={form.exam}
              onChange={(e) => set("exam", e.target.value)}
              className="h-11 w-full appearance-none rounded-[7px] border border-line bg-surface px-3.5 text-[14.5px] outline-none transition-all focus:border-electric focus:ring-[3px] focus:ring-electric/15"
            >
              {["JAMB UTME", "WAEC", "NECO", "POST-UTME"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted">
              ▾
            </span>
          </div>
        </Field>

        <Field label="Password" htmlFor="rpass" error={errors.password}>
          <PasswordField
            id="rpass"
            value={form.password}
            onChange={(v) => set("password", v)}
            invalid={!!errors.password}
            autoComplete="new-password"
          />
          <div className="flex items-center gap-3 pt-1.5">
            <div className="flex flex-1 gap-1">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors duration-300",
                    i < strength ? strengthMeta.tone : "bg-bg-deep"
                  )}
                />
              ))}
            </div>
            <span className="label text-muted-warm">{strengthMeta.label}</span>
          </div>
        </Field>

        <Field label="Confirm password" htmlFor="cpass" error={errors.confirm}>
          <PasswordField
            id="cpass"
            value={form.confirm}
            onChange={(v) => set("confirm", v)}
            invalid={!!errors.confirm}
            autoComplete="new-password"
          />
        </Field>

        <div className="space-y-1.5">
          <label className="label text-muted-warm">Subjects you are sitting</label>
          <div className="flex flex-wrap gap-1.5">
            {["English", "Mathematics", "Physics", "Chemistry", "Biology", "Economics", "Government", "Literature in English", "Geography", "Agricultural Science"].map((sub) => {
              const on = subjectList.includes(sub);
              return (
                <button
                  key={sub}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setSubjectList((list) => {
                      if (sub === "English") return list;
                      return on ? list.filter((x) => x !== sub) : [...list, sub];
                    })
                  }
                  className={
                    "rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors " +
                    (on
                      ? "border-electric bg-electric/[0.08] text-electric"
                      : "border-line text-muted hover:border-line-strong hover:text-text")
                  }
                >
                  {sub}
                </button>
              );
            })}
          </div>
          <p className="text-[11.5px] text-muted">
            English is compulsory — it is already included.
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-muted">
            <input
              type="checkbox"
              checked={form.agree}
              onChange={(e) => set("agree", e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#08804F]"
            />
            <span>
              I accept the terms of use and the privacy notice of {ORG.parent}.
            </span>
          </label>
          {errors.agree && (
            <p className="text-[12.5px] text-wrong" role="alert">
              {errors.agree}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Create profile
          {!loading && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setError("");
    setLoading(true);
    await fakeRequest(1000);
    setLoading(false);
    setSent(true);
    toast("Reset link generated — demo only, nothing was sent.", "info");
  };

  return (
    <AuthLayout
      side="forgot"
      eyebrow="Forgot password"
      title={sent ? "Check your inbox." : "Recover your candidate file."}
      subtitle={
        sent
          ? `If an account exists for ${email}, a reset link is on its way. It expires in 30 minutes.`
          : "Enter the email you registered with and we will send a reset link."
      }
      footer={
        <>
          Remembered it?{" "}
          <button
            onClick={() => navigate("/login")}
            className="font-medium text-electric underline-offset-4 hover:underline"
          >
            Back to sign in
          </button>
        </>
      }
    >
      {sent ? (
        <div className="space-y-5">
          <div className="rounded-[10px] border border-line bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-correct/12 text-correct">
                <Check className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[14px] font-medium">Link generated</p>
                <p className="text-[12.5px] text-muted">Reference AP-RST-04817</p>
              </div>
            </div>
          </div>
          <Button className="w-full" size="lg" onClick={() => navigate("/reset-password")}>
            Open reset form (demo)
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            className="w-full"
            size="lg"
            onClick={() => setSent(false)}
          >
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <Field label="Email address" htmlFor="femail" error={error}>
            <Input
              id="femail"
              type="email"
              value={email}
              autoComplete="email"
              placeholder="chiamaka.obi@example.com"
              invalid={!!error}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Send reset link
            {!loading && <ArrowRight className="h-4 w-4" />}
          </Button>
          <p className="text-center text-[12.5px] text-muted">
            Frontend demo — no email is actually dispatched.
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (password.length < 8) next.password = "At least 8 characters.";
    if (confirm !== password) next.confirm = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setLoading(true);
    await fakeRequest(1100);
    setLoading(false);
    setDone(true);
    toast("Password updated — demo only.", "success");
  };

  return (
    <AuthLayout
      side="reset"
      eyebrow="Password reset"
      title={done ? "Password updated." : "Set a new password."}
      subtitle={
        done
          ? "Your other sessions have been signed out. Continue to your dashboard."
          : "This replaces the password on your candidate profile."
      }
      footer={
        <>
          Need help?{" "}
          <button
            onClick={() => navigate("/login")}
            className="font-medium text-electric underline-offset-4 hover:underline"
          >
            Contact support
          </button>
        </>
      }
    >
      {done ? (
        <Button className="w-full" size="lg" onClick={() => navigate("/dashboard")}>
          Go to dashboard
          <ArrowRight className="h-4 w-4" />
        </Button>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <Field label="New password" htmlFor="np" error={errors.password} hint="Min. 8 characters">
            <PasswordField
              id="np"
              value={password}
              onChange={setPassword}
              invalid={!!errors.password}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirm new password" htmlFor="cp" error={errors.confirm}>
            <PasswordField
              id="cp"
              value={confirm}
              onChange={setConfirm}
              invalid={!!errors.confirm}
              autoComplete="new-password"
            />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Update password
            {!loading && <ArrowRight className="h-4 w-4" />}
          </Button>
          <div className="flex justify-center">
            <Pill tone="neutral">Token: AP-RST-04817 · expires in 30:00</Pill>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
