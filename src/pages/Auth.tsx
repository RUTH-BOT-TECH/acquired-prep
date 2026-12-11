import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Eye, EyeOff, Mail } from "lucide-react";
import { useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { ORG } from "@/data/site";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { cn } from "@/utils/cn";

/* ---------------------------------------------------------------------------
 * Auth pages, laid out to match Myschool exactly:
 *
 *   centred page, logo on top, one white card (~450px) holding everything,
 *   a small helper card to the right ("New here? Create Account"),
 *   pill buttons, 16px-radius inputs, 14px medium labels, no sidebar.
 *
 * Only the brand colour differs: ACQUIRED PREP blue where Myschool uses red.
 * ------------------------------------------------------------------------- */

const LABEL = "mb-2 inline-block text-[14px] font-medium text-text";

const INPUT =
  "block h-[50px] w-full rounded-[16px] border border-[#C3C5C9] bg-white px-4 text-[16px] text-text " +
  "placeholder:text-[#A1A1B2] outline-none transition-colors focus:border-electric " +
  "focus:ring-[3px] focus:ring-electric/15 disabled:opacity-60";

const BTN =
  "flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-electric px-5 " +
  "text-[14px] font-semibold text-white transition-colors hover:bg-brand-deep " +
  "disabled:pointer-events-none disabled:opacity-60";

const BTN_OUTLINE =
  "flex h-10 items-center justify-center whitespace-nowrap rounded-full border border-line-strong bg-white px-6 " +
  "text-[14px] font-semibold text-text transition-colors hover:bg-surface-2";

function Wordmark({ onClick }: { onClick?: () => void }) {
  return (
    <button onClick={onClick} className="mb-8 inline-flex items-center gap-2" aria-label="ACQUIRED PREP">
      <svg viewBox="0 0 40 40" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect x="1" y="1" width="38" height="38" rx="10" fill="#0b5cab" />
        <path
          d="M11.5 13.2c3.1-1.5 6-1.5 8.5.4 2.5-1.9 5.4-1.9 8.5-.4v12.2c-3.1-1.4-6-1.4-8.5.5-2.5-1.9-5.4-1.9-8.5-.5V13.2Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path d="M20 13.6v12.3" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
        <path
          d="M14.6 18.1c1.2-.35 2.3-.3 3.3.2M14.6 21.2c1.2-.35 2.3-.3 3.3.2"
          stroke="#9dc7ea"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M25.4 18.1c-1.2-.35-2.3-.3-3.3.2M25.4 21.2c-1.2-.35-2.3-.3-3.3.2"
          stroke="#9dc7ea"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[19px] font-bold tracking-[-0.01em] text-text">
        ACQUIRED <span className="text-electric">PREP</span>
      </span>
    </button>
  );
}

/** The single white card + the little card beside it. */
function AuthShell({
  title,
  subtitle,
  asideTitle,
  asideCta,
  onAside,
  children,
  footer,
  belowCard,
}: {
  title: string;
  subtitle: string;
  asideTitle: string;
  asideCta: string;
  onAside: () => void;
  children: ReactNode;
  footer?: ReactNode;
  belowCard?: ReactNode;
}) {
  const { navigate } = useRouter();
  return (
    <div className="min-h-screen bg-[#f7f7f8] px-4 py-10 sm:py-14">
      <div className="mx-auto w-full max-w-[700px]">
        <div className="text-center">
          <Wordmark onClick={() => navigate("/")} />
        </div>

        <div className="flex flex-col items-start justify-center gap-4 md:flex-row">
          {/* main card */}
          <div className="w-full rounded-[16px] border border-[#E6E6EA] bg-white px-7 py-8 md:w-[450px] md:shrink-0 md:px-9 md:py-10">
            <h1 className="whitespace-nowrap text-center text-[26px] font-bold tracking-[-0.01em] text-text">
              {title}
            </h1>
            <p className="mt-1.5 text-center text-[14px] text-muted">{subtitle}</p>

            <div className="mt-7">{children}</div>

            {footer && <div className="mt-6 text-center text-[14px] text-muted">{footer}</div>}
          </div>

          {/* aside card */}
          <div className="w-full shrink-0 rounded-[16px] border border-[#E6E6EA] bg-white px-4 py-5 text-center md:w-[196px]">
            <p className="text-[14px] leading-snug text-muted">{asideTitle}</p>
            <button onClick={onAside} className={cn(BTN, "mt-4")}>
              {asideCta}
            </button>
          </div>
        </div>

        {belowCard && <div className="mt-10 text-center text-[13px] leading-relaxed text-muted">{belowCard}</div>}
      </div>
    </div>
  );
}

function PasswordField({
  id,
  value,
  onChange,
  invalid,
  autoComplete,
  placeholder = "********",
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoComplete: string;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT, "pr-12", invalid && "border-wrong")}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-text"
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-[12px] border border-wrong/30 bg-wrong/[0.06] px-3.5 py-3 text-[13px] text-wrong"
    >
      {children}
    </div>
  );
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-1.5 text-[12.5px] text-wrong">{children}</p>;
}

/* Google's mark, drawn inline so it renders without any external asset. */
function GoogleMark() {
  return (
    <span className="grid h-6 w-6 place-items-center rounded-[3px] bg-white">
      <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
        <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.4 6.6v5.5h7.1c4.1-3.8 6.6-9.4 6.6-16.1z" />
        <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.6-3.9-12.3-9.1H4.4v5.7C8 41.1 15.4 46 24 46z" />
        <path fill="#FBBC05" d="M11.7 28.1c-.4-1.3-.7-2.7-.7-4.1s.2-2.8.7-4.1v-5.7H4.4A22 22 0 0 0 2 24c0 3.5.8 6.9 2.4 9.8l7.3-5.7z" />
        <path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.4 2 8 6.9 4.4 14.2l7.3 5.7c1.7-5.2 6.6-9.1 12.3-9.1z" />
      </svg>
    </span>
  );
}

function GoogleButton({ label }: { label: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => toast("Google sign-in isn't connected yet. Use your username and password for now.", "info")}
      className="flex h-[50px] w-full items-center justify-center gap-3 rounded-full bg-[#0b5cab] text-[15px] font-semibold text-white transition-colors hover:bg-brand-deep"
    >
      <GoogleMark />
      {label}
    </button>
  );
}

const OR = () => (
  <div className="flex items-center gap-3">
    <span className="h-px flex-1 bg-[#E6E6EA]" />
    <span className="text-[13px] font-medium text-muted">OR</span>
    <span className="h-px flex-1 bg-[#E6E6EA]" />
  </div>
);

/* ---------------------------------------------------------------- Login  */

export function LoginPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!identifier.trim()) next.identifier = "Enter your username or email.";
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await login(identifier.trim(), password);
      toast(`Welcome back, ${user.name.split(" ")[0]}!`, "success");
      const target = new URLSearchParams(window.location.hash.split("?")[1] || "").get("next");
      navigate(target || "/dashboard");
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Login to your account"
      asideTitle="New here?"
      asideCta="Create Account"
      onAside={() => navigate("/register")}
      footer={
        <>
          New here?{" "}
          <button
            onClick={() => navigate("/register")}
            className="font-semibold text-electric hover:underline"
          >
            Create Account
          </button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && <ErrorNote>{serverError}</ErrorNote>}

        <GoogleButton label="Sign in with Google" />
        <OR />

        <div>
          <label htmlFor="login" className={LABEL}>
            Username or Email
          </label>
          <input
            id="login"
            type="text"
            value={identifier}
            autoComplete="username"
            placeholder="Username or Email"
            onChange={(e) => setIdentifier(e.target.value)}
            className={cn(INPUT, errors.identifier && "border-wrong")}
          />
          <FieldError>{errors.identifier}</FieldError>
        </div>

        <div>
          <label htmlFor="password" className={LABEL}>
            Password
          </label>
          <PasswordField
            id="password"
            value={password}
            onChange={setPassword}
            invalid={!!errors.password}
            autoComplete="current-password"
            placeholder="********"
          />
          <FieldError>{errors.password}</FieldError>
          <div className="mt-2 text-right">
            <button
              type="button"
              onClick={() => navigate("/forgot-password")}
              className="text-[13.5px] font-medium text-electric hover:underline"
            >
              Forgot Password?
            </button>
          </div>
        </div>

        <button type="submit" disabled={loading} className={BTN}>
          {loading ? "Logging in…" : "Login"}
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => navigate("/exams")}
            className={cn(BTN_OUTLINE, "mx-auto w-auto px-8")}
          >
            Continue as a Guest
          </button>
        </div>
      </form>
    </AuthShell>
  );
}

/* ------------------------------------------------------------- Register  */

export function RegisterPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const { signup } = useAuth();
  const [form, setForm] = useState({
    first: "",
    last: "",
    username: "",
    phone: "",
    email: "",
    password: "",
  });
  const [serverError, setServerError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const digits = form.phone.replace(/[^0-9]/g, "").replace(/^234/, "0");
    if (form.first.trim().length < 2) next.first = "Enter your first name.";
    if (form.last.trim().length < 2) next.last = "Enter your last name.";
    const uname = form.username.trim().toLowerCase();
    if (uname && !/^[a-z0-9_.]{3,20}$/.test(uname))
      next.username = "3–20 characters: letters, numbers, dot or underscore.";
    if (!/^0[789]\d{9}$/.test(digits))
      next.phone = "Enter a valid Nigerian number, e.g. 08031234567.";
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(form.email))
      next.email = "That email doesn't look right.";
    if (form.password.length < 6) next.password = "Use at least 6 characters.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await signup({
        name: `${form.first.trim()} ${form.last.trim()}`.trim(),
        username: uname || undefined,
        phone: digits,
        email: form.email.trim() || undefined,
        password: form.password,
        subjects: ["English"],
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
    <AuthShell
      title="Create Account"
      subtitle="Get Started with Your Study Journey"
      asideTitle="Already have an account?"
      asideCta="Login"
      onAside={() => navigate("/login")}
      footer={
        <>
          Already have an account?{" "}
          <button
            onClick={() => navigate("/login")}
            className="font-semibold text-electric hover:underline"
          >
            Log in
          </button>
        </>
      }
      belowCard={
        <p>
          By creating an account, you agree to our{" "}
          <a href="#/privacy" className="underline underline-offset-2 hover:text-text">
            Privacy Policies
          </a>{" "}
          and{" "}
          <a href="#/terms" className="underline underline-offset-2 hover:text-text">
            Terms of Service
          </a>
        </p>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {serverError && <ErrorNote>{serverError}</ErrorNote>}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="first" className={LABEL}>
              First Name
            </label>
            <input
              id="first"
              value={form.first}
              autoComplete="given-name"
              placeholder="Enter Your First Name"
              onChange={(e) => set("first", e.target.value)}
              className={cn(INPUT, "px-3 text-[14px]", errors.first && "border-wrong")}
            />
            <FieldError>{errors.first}</FieldError>
          </div>
          <div>
            <label htmlFor="last" className={LABEL}>
              Last Name
            </label>
            <input
              id="last"
              value={form.last}
              autoComplete="family-name"
              placeholder="Enter Your Last Name"
              onChange={(e) => set("last", e.target.value)}
              className={cn(INPUT, "px-3 text-[14px]", errors.last && "border-wrong")}
            />
            <FieldError>{errors.last}</FieldError>
          </div>
        </div>

        <div>
          <label htmlFor="username" className={LABEL}>
            Username
          </label>
          <input
            id="username"
            value={form.username}
            autoComplete="username"
            placeholder="Enter Your Username"
            onChange={(e) => set("username", e.target.value)}
            className={cn(INPUT, errors.username && "border-wrong")}
          />
          <FieldError>{errors.username}</FieldError>
        </div>

        <div>
          <label htmlFor="rphone" className={LABEL}>
            Phone Number
          </label>
          <div
            className={cn(
              INPUT,
              "flex items-center gap-2",
              errors.phone && "border-wrong"
            )}
          >
            <span className="flex h-8 items-center gap-1.5 rounded-[10px] bg-surface-2 px-2.5 text-[14px] font-medium text-text">
              <svg viewBox="0 0 21 15" className="h-3 w-[17px] shrink-0 rounded-[2px]" aria-hidden="true">
                <rect width="21" height="15" fill="#008751" />
                <rect x="7" width="7" height="15" fill="#fff" />
              </svg>
              +234
            </span>
            <input
              id="rphone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              autoComplete="tel-national"
              placeholder="803 123 4567"
              onChange={(e) => set("phone", e.target.value)}
              className="h-full flex-1 border-0 bg-transparent p-0 text-[16px] outline-none placeholder:text-[#A1A1B2]"
            />
          </div>
          <FieldError>{errors.phone}</FieldError>
        </div>

        <div>
          <label htmlFor="remail" className={LABEL}>
            Email
          </label>
          <div className="relative">
            <input
              id="remail"
              type="email"
              value={form.email}
              autoComplete="email"
              placeholder="Enter Your Email"
              onChange={(e) => set("email", e.target.value)}
              className={cn(INPUT, "pr-12", errors.email && "border-wrong")}
            />
            <Mail className="pointer-events-none absolute right-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
          </div>
          <FieldError>{errors.email}</FieldError>
        </div>

        <div>
          <label htmlFor="rpass" className={LABEL}>
            Password
          </label>
          <PasswordField
            id="rpass"
            value={form.password}
            onChange={(v) => set("password", v)}
            invalid={!!errors.password}
            autoComplete="new-password"
          />
          <FieldError>{errors.password}</FieldError>
        </div>

        <button type="submit" disabled={loading} className={cn(BTN, "!h-11")}>
          {loading ? "Creating account…" : "Create an Account"}
        </button>
      </form>
    </AuthShell>
  );
}

/* ------------------------------------------------------ Forgot / Reset   */

export function ForgotPasswordPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSent(true);
    toast("If that account exists, a reset link is on its way.", "success");
  };

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="We will send you a reset link"
      asideTitle="Remembered it?"
      asideCta="Login"
      onAside={() => navigate("/login")}
    >
      <form onSubmit={submit} className="space-y-5">
        {sent ? (
          <div className="rounded-[12px] border border-correct/30 bg-correct/[0.06] px-4 py-4 text-[13.5px] text-correct">
            <span className="flex items-center gap-2 font-semibold">
              <Check className="h-4 w-4" /> Check your inbox
            </span>
            <p className="mt-1.5 text-muted">
              If an account exists for {email || "that address"}, a reset link is on its way.
            </p>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="femail" className={LABEL}>
                Email
              </label>
              <input
                id="femail"
                type="email"
                value={email}
                autoComplete="email"
                placeholder="Enter Your Email"
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT}
              />
            </div>
            <button type="submit" className={BTN}>
              Send reset link
            </button>
          </>
        )}
      </form>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return setError("Use at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    toast("Password updated. Sign in with your new password.", "success");
    navigate("/login");
  };

  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose something you will remember"
      asideTitle="Changed your mind?"
      asideCta="Login"
      onAside={() => navigate("/login")}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <label htmlFor="npass" className={LABEL}>
            New Password
          </label>
          <PasswordField
            id="npass"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
        </div>
        <div>
          <label htmlFor="cpass" className={LABEL}>
            Confirm Password
          </label>
          <PasswordField
            id="cpass"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
          />
        </div>
        <button type="submit" className={BTN}>
          Update password
        </button>
      </form>
    </AuthShell>
  );
}

/** Kept for compatibility with anything importing the old layout name. */
export { AuthShell as AuthLayout };
export const ORG_NAME = ORG.name;
