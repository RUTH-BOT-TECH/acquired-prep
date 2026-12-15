import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  GraduationCap,
  Mail,
  Monitor,
  Palette,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PassportUploader } from "@/components/Passport";
import { Button, Card, Field, Input, Modal, Pill, Switch, Tabs, Textarea, useToast } from "@/lib/ui";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/lib/auth";
import { auth as authApi } from "@/lib/api";
import { ORG } from "@/data/site";
import { cn } from "@/utils/cn";

type TabId = "profile" | "exam" | "account" | "notifications" | "appearance" | "help";

const EMPTY_PROFILE = { name: "", email: "", phone: "", school: "", bio: "" };

export default function Profile() {
  const toast = useToast();
  const { theme, toggle } = useTheme();
  const { user, exam, refresh } = useAuth();
  const examDate = (() => {
    const raw = (exam as { date?: string } | undefined)?.date;
    const d = raw ? new Date(raw) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  })();
  const [tab, setTab] = useState<TabId>("profile");

  const live = {
    name: user?.name ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    school: localStorage.getItem("ap-school") || "",
    bio: localStorage.getItem("ap-bio") || "",
  };

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [draft, setDraft] = useState(EMPTY_PROFILE);

  useEffect(() => {
    setProfile(live);
    setDraft(live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.name, user?.email, user?.phone]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);

  /* Change password. The button used to show "requires backend verification"
   * and do nothing — but /auth/password has always been there. This wires it
   * up: current password checked server-side, new one hashed and stored. */
  const [pwCur, setPwCur] = useState("");
  const [pwNext, setPwNext] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const savePassword = async () => {
    if (!pwCur) {
      toast("Enter your current password.", "error");
      return;
    }
    if (pwNext.length < 8) {
      toast("New password must be at least 8 characters.", "error");
      return;
    }
    setPwSaving(true);
    try {
      await authApi.changePassword(pwCur, pwNext);
      toast("Password updated.", "success");
      setPwCur("");
      setPwNext("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update password.", "error");
    } finally {
      setPwSaving(false);
    }
  };

  const [prefs, setPrefs] = useState({
    targetExam: "JAMB UTME",
    examYear: "2027",
    subjects: ["Use of English", "Mathematics", "Physics", "Chemistry"],
    dailyDrill: true,
    weeklyReport: true,
    reminders: true,
    productNews: false,
    sound: true,
    autoSubmit: false,
  });

  const setPref = <K extends keyof typeof prefs>(k: K, v: (typeof prefs)[K]) =>
    setPrefs((p) => ({ ...p, [k]: v }));

  const updateDraft = (k: keyof typeof draft, v: string) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setDirty(true);
    setErrors((e) => ({ ...e, [k]: "" }));
  };

  const save = async () => {
    const next: Record<string, string> = {};
    if (draft.name.trim().length < 3) next.name = "Enter your full name.";
    if (draft.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(draft.email))
      next.email = "Enter a valid email.";
    setErrors(next);
    if (Object.keys(next).length) {
      toast("Fix the highlighted fields before saving.", "error");
      return;
    }
    setSaving(true);
    try {
      await authApi.updateProfile({
        name: draft.name.trim(),
        ...(draft.email ? { email: draft.email.trim() } : {}),
      });
      // school + bio have no server column yet — keep them on this device
      localStorage.setItem("ap-school", draft.school);
      localStorage.setItem("ap-bio", draft.bio);
      await refresh();
      setProfile(draft);
      setDirty(false);
      toast("Profile saved.", "success");
    } catch (err) {
      toast((err as Error).message || "Could not save your profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  const TABS: { id: TabId; label: string }[] = [
    { id: "profile", label: "Profile" },
    { id: "exam", label: "Exam preferences" },
    { id: "account", label: "Account" },
    { id: "notifications", label: "Notifications" },
    { id: "appearance", label: "Appearance" },
    { id: "help", label: "Help & support" },
  ];

  return (
    <AppShell
      title="Profile & settings"
      subtitle="Your candidate file — changes here save to your account."
      actions={
        tab === "profile" && (
          <>
            <Button
              variant="outline"
              onClick={() => {
                setDraft(profile);
                setDirty(false);
                setErrors({});
              }}
              disabled={!dirty}
            >
              Discard
            </Button>
            <Button onClick={save} loading={saving} disabled={!dirty}>
              {!saving && <Save className="h-4 w-4" />}
              Save changes
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* identity rail */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <Card className="overflow-hidden">
            <div className="relative bg-gradient-to-br from-[#0b5cab] to-[#084586] px-5 py-6 text-center text-white">
              <div
                className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/10"
                aria-hidden="true"
              />
              <div className="relative">
                <span className="num mx-auto grid h-16 w-16 place-items-center overflow-hidden rounded-full bg-white text-[20px] font-semibold text-electric ring-2 ring-white/25">
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt="Your passport photograph"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (user?.name || "?")
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0]!.toUpperCase())
                      .join("")
                  )}
                </span>
                <p className="mt-3.5 text-[15.5px] font-semibold">{profile.name}</p>
                <p className="num mt-1 text-[11.5px] text-white/55">{user?.phone ?? ""}</p>
                <div className="mt-3.5 flex justify-center">
                  <Pill tone="onband">{user?.premium ? "Premium" : "Free plan"}</Pill>
                </div>
              </div>
            </div>
            <dl className="divide-y divide-line px-5 py-1">
              {[
                { k: "Target exam", v: prefs.targetExam },
                {
                  k: "Exam date",
                  v: examDate
                    ? examDate.toLocaleDateString("en-NG", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "17 Apr 2027",
                },
                { k: "Member since", v: user?.createdAt ? new Date(user.createdAt).toLocaleDateString("en-NG", { month: "short", year: "numeric" }) : "—" },
                { k: "Study streak", v: `${user?.streak ?? 0} days` },
              ].map((m) => (
                <div key={m.k} className="flex items-center justify-between gap-3 py-3">
                  <dt className="label text-muted-warm">{m.k}</dt>
                  <dd className="text-[13.5px] font-medium">{m.v}</dd>
                </div>
              ))}
            </dl>
          </Card>

        </aside>

        {/* settings */}
        <div className="min-w-0">
          <Tabs layoutId="settings-tabs" tabs={TABS} value={tab} onChange={setTab} />

          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6"
          >
            {tab === "profile" && (
              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 border-b border-line pb-4">
                  <User className="h-4 w-4 text-electric" />
                  <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                    Profile information
                  </h3>
                </div>

                {/* The photograph sits above the typed fields because it is
                    saved by itself: choosing one uploads and stores it right
                    away, and the circle in the rail above updates on the spot.
                    Folding it into "Save changes" would leave a student who
                    only wanted a photo unable to finish. */}
                <div className="mt-5 border-b border-line pb-5">
                  <PassportUploader
                    avatar={user?.avatar}
                    onSaved={() => refresh()}
                  />
                </div>

                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <Field label="Full name" htmlFor="p-name" error={errors.name}>
                    <Input
                      id="p-name"
                      value={draft.name}
                      invalid={!!errors.name}
                      onChange={(e) => updateDraft("name", e.target.value)}
                    />
                  </Field>
                  <Field label="Email address" htmlFor="p-email" error={errors.email}>
                    <Input
                      id="p-email"
                      type="email"
                      value={draft.email}
                      invalid={!!errors.email}
                      onChange={(e) => updateDraft("email", e.target.value)}
                    />
                  </Field>
                  <Field label="Phone number" htmlFor="p-phone" error={errors.phone}>
                    <Input
                      id="p-phone"
                      value={draft.phone}
                      invalid={!!errors.phone}
                      onChange={(e) => updateDraft("phone", e.target.value)}
                    />
                  </Field>
                  <Field label="School" htmlFor="p-school" hint="Optional">
                    <Input
                      id="p-school"
                      value={draft.school}
                      onChange={(e) => updateDraft("school", e.target.value)}
                    />
                  </Field>
                  <Field
                    label="About you"
                    htmlFor="p-bio"
                    hint={`${draft.bio.length}/240`}
                    className="sm:col-span-2"
                  >
                    <Textarea
                      id="p-bio"
                      rows={4}
                      maxLength={240}
                      value={draft.bio}
                      onChange={(e) => updateDraft("bio", e.target.value)}
                    />
                  </Field>
                </div>

                <div className="mt-6 flex items-center gap-3 border-t border-line pt-5">
                  <Button onClick={save} loading={saving} disabled={!dirty}>
                    {!saving && <Save className="h-4 w-4" />}
                    Save changes
                  </Button>
                  {dirty && (
                    <span className="text-[12.5px] text-flag">Unsaved changes</span>
                  )}
                  {!dirty && (
                    <span className="flex items-center gap-1.5 text-[12.5px] text-correct">
                      <Check className="h-3.5 w-3.5" /> Up to date
                    </span>
                  )}
                </div>
              </Card>
            )}

            {tab === "exam" && (
              <div className="space-y-4">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center gap-2 border-b border-line pb-4">
                    <GraduationCap className="h-4 w-4 text-electric" />
                    <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                      Examination preferences
                    </h3>
                  </div>

                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <Field label="Target examination" htmlFor="e-exam">
                      <div className="relative">
                        <select
                          id="e-exam"
                          value={prefs.targetExam}
                          onChange={(e) => setPref("targetExam", e.target.value)}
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
                    <Field label="Examination year" htmlFor="e-year">
                      <div className="relative">
                        <select
                          id="e-year"
                          value={prefs.examYear}
                          onChange={(e) => setPref("examYear", e.target.value)}
                          className="h-11 w-full appearance-none rounded-[7px] border border-line bg-surface px-3.5 text-[14.5px] outline-none transition-all focus:border-electric focus:ring-[3px] focus:ring-electric/15"
                        >
                          {["2026", "2027", "2028"].map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted">
                          ▾
                        </span>
                      </div>
                    </Field>
                  </div>

                  <div className="mt-6">
                    <span className="label text-muted-warm">Subject combination</span>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["Use of English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature", "Economics", "Government"].map(
                        (s) => {
                          const on = prefs.subjects.includes(s);
                          return (
                            <button
                              key={s}
                              aria-pressed={on}
                              onClick={() =>
                                setPref(
                                  "subjects",
                                  on
                                    ? prefs.subjects.filter((x) => x !== s)
                                    : [...prefs.subjects, s]
                                )
                              }
                              className={cn(
                                "rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200",
                                on
                                  ? "border-electric bg-electric text-white"
                                  : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
                              )}
                            >
                              {on && <Check className="mr-1.5 inline h-3 w-3 align-[-1px]" />}
                              {s}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <p className="mt-3 text-[12.5px] text-muted">
                      JAMB requires four subjects including Use of English. Selected:{" "}
                      <span className="num text-text">{prefs.subjects.length}</span>
                    </p>
                  </div>
                </Card>

                <Card className="p-5 sm:p-6">
                  <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                    Practice behaviour
                  </h3>
                  <div className="mt-2 divide-y divide-line">
                    <Switch
                      checked={prefs.dailyDrill}
                      onChange={(v) => setPref("dailyDrill", v)}
                      label="Daily drill"
                      description="Serve a ten-question drill every morning at 07:00."
                    />
                    <Switch
                      checked={prefs.autoSubmit}
                      onChange={(v) => setPref("autoSubmit", v)}
                      label="Warn me at five minutes remaining"
                      description="A non-blocking alert while a paper is running."
                    />
                    <Switch
                      checked={prefs.sound}
                      onChange={(v) => setPref("sound", v)}
                      label="Interface sounds"
                      description="Subtle audio cues on selection and submission."
                    />
                  </div>
                </Card>
              </div>
            )}

            {tab === "account" && (
              <div className="space-y-4">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center gap-2 border-b border-line pb-4">
                    <ShieldCheck className="h-4 w-4 text-electric" />
                    <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                      Account settings
                    </h3>
                  </div>

                  <div className="mt-5 space-y-4">
                    <Field label="Email address" htmlFor="a-email" hint="Used to sign in">
                      <Input id="a-email" value={profile.email} readOnly className="bg-surface-2" />
                    </Field>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Current password" htmlFor="a-cur">
                        <Input
                          id="a-cur"
                          type="password"
                          placeholder="••••••••"
                          value={pwCur}
                          onChange={(e) => setPwCur(e.target.value)}
                          autoComplete="current-password"
                        />
                      </Field>
                      <Field label="New password" htmlFor="a-new" hint="Min. 8 characters">
                        <Input
                          id="a-new"
                          type="password"
                          placeholder="••••••••"
                          value={pwNext}
                          onChange={(e) => setPwNext(e.target.value)}
                          autoComplete="new-password"
                        />
                      </Field>
                    </div>
                    <Button variant="outline" onClick={savePassword} loading={pwSaving}>
                      Update password
                    </Button>
                  </div>
                </Card>

                <Card className="border-wrong/30 p-5 sm:p-6">
                  <div className="flex items-center gap-2 border-b border-wrong/25 pb-4">
                    <AlertTriangle className="h-4 w-4 text-wrong" />
                    <h3 className="text-[15.5px] font-semibold tracking-[-0.015em] text-wrong">
                      Danger zone
                    </h3>
                  </div>
                  <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-muted">
                    Deleting your candidate file removes every attempt, saved lesson and
                    preference. This cannot be undone. In this frontend build no data actually
                    exists beyond the current browser session.
                  </p>
                  <Button variant="danger" className="mt-4" onClick={() => setDeleteOpen(true)}>
                    <Trash2 className="h-4 w-4" />
                    Delete candidate file
                  </Button>
                </Card>
              </div>
            )}

            {tab === "notifications" && (
              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 border-b border-line pb-4">
                  <Bell className="h-4 w-4 text-electric" />
                  <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                    Notification preferences
                  </h3>
                </div>
                <div className="divide-y divide-line">
                  <Switch
                    checked={prefs.reminders}
                    onChange={(v) => setPref("reminders", v)}
                    label="Study reminders"
                    description="Push-style prompts before each scheduled session."
                  />
                  <Switch
                    checked={prefs.weeklyReport}
                    onChange={(v) => setPref("weeklyReport", v)}
                    label="Weekly performance report"
                    description="A summary of attempts, accuracy and improvement every Sunday."
                  />
                  <Switch
                    checked={prefs.dailyDrill}
                    onChange={(v) => setPref("dailyDrill", v)}
                    label="New paper alerts"
                    description="When a new mock or past-paper archive is published."
                  />
                  <Switch
                    checked={prefs.productNews}
                    onChange={(v) => setPref("productNews", v)}
                    label="Product news from Acquired Edu Consult"
                    description="Occasional updates about the platform itself."
                  />
                </div>
                <div className="mt-5 flex items-center gap-3 rounded-[8px] border border-line bg-surface-2 px-4 py-3">
                  <Mail className="h-4 w-4 shrink-0 text-muted" />
                  <p className="text-[12.5px] leading-relaxed text-muted">
                    Notifications are delivered in-app only in this build. Email and push
                    delivery require the backend.
                  </p>
                </div>
              </Card>
            )}

            {tab === "appearance" && (
              <div className="space-y-4">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center gap-2 border-b border-line pb-4">
                    <Palette className="h-4 w-4 text-electric" />
                    <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                      Appearance
                    </h3>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {[
                      { id: "light", label: "Paper", note: "Default · examination stock" },
                      { id: "dark", label: "Ink", note: "Low-light study sessions" },
                    ].map((opt) => {
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => (active ? null : toggle())}
                          aria-pressed={active}
                          className={cn(
                            "overflow-hidden rounded-[10px] border p-4 text-left transition-all duration-200",
                            active
                              ? "border-electric shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
                              : "border-line hover:border-line-strong"
                          )}
                        >
                          <span
                            className={cn(
                              "mb-3.5 flex h-20 items-end gap-2 rounded-[6px] border p-3",
                              opt.id === "light"
                                ? "border-line bg-[#f7f7f7]"
                                : "border-[#262C35] bg-[#0E1116]"
                            )}
                          >
                            <span
                              className={cn(
                                "h-2 w-10 rounded-full",
                                opt.id === "light" ? "bg-[#131212]" : "bg-[#F2F1EC]"
                              )}
                            />
                            <span className="h-2 w-6 rounded-full bg-[#08804F]" />
                            <span
                              className={cn(
                                "h-2 w-4 rounded-full",
                                opt.id === "light" ? "bg-[#D3D0C6]" : "bg-[#333A45]"
                              )}
                            />
                          </span>
                          <span className="flex items-center justify-between">
                            <span className="text-[14.5px] font-medium">{opt.label}</span>
                            {active && <Check className="h-4 w-4 text-electric" />}
                          </span>
                          <span className="mt-1 block text-[12.5px] text-muted">{opt.note}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-4 rounded-[8px] border border-line bg-surface-2 px-4 py-3.5">
                    <span className="flex items-center gap-3">
                      <Monitor className="h-4 w-4 text-muted" />
                      <span>
                        <span className="block text-[14px] font-medium">Follow system setting</span>
                        <span className="block text-[12.5px] text-muted">
                          Sync with your device preference
                        </span>
                      </span>
                    </span>
                    <button
                      onClick={toggle}
                      className="text-[13px] font-medium text-electric hover:underline"
                    >
                      {theme === "dark" ? "Switch to light" : "Switch to dark"}
                    </button>
                  </div>
                </Card>
              </div>
            )}

            {tab === "help" && (
              <div className="space-y-4">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center gap-2 border-b border-line pb-4">
                    <CircleHelp className="h-4 w-4 text-electric" />
                    <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">
                      Help & support
                    </h3>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {[
                      { icon: Mail, t: "Email support", v: ORG.email, s: "Replies within one working day" },
                      { icon: Phone, t: "Phone line", v: ORG.phone, s: "Mon–Fri, 08:00–17:00 WAT" },
                    ].map((c) => (
                      <div key={c.t} className="rounded-[9px] border border-line bg-surface-2 p-4">
                        <span className="grid h-9 w-9 place-items-center rounded-[7px] border border-line bg-surface text-electric">
                          <c.icon className="h-4 w-4" />
                        </span>
                        <p className="label mt-3 text-muted-warm">{c.t}</p>
                        <p className="num mt-1 text-[14px] font-medium">{c.v}</p>
                        <p className="mt-1 text-[12.5px] text-muted">{c.s}</p>
                      </div>
                    ))}
                  </div>

                  <ul className="mt-5 overflow-hidden rounded-[9px] border border-line">
                    {[
                      "How do I change my subject combination?",
                      "Why does my timer keep running if I switch tabs?",
                      "Can I practice without a data connection?",
                      "How is the readiness percentage calculated?",
                    ].map((q) => (
                      <li key={q} className="border-b border-line last:border-0">
                        <button
                          onClick={() => toast("Help article opens here once content is connected.", "info")}
                          className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[14px] transition-colors hover:bg-surface-2"
                        >
                          {q}
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 rounded-[8px] border border-line bg-surface-2 p-4 text-[12.5px] leading-relaxed text-muted">
                    {ORG.parent} · {ORG.address}
                  </div>
                </Card>
              </div>
            )}
          </motion.div>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your candidate file?"
        description="This removes attempts, saved lessons and preferences permanently."
      >
        <div className="rounded-[8px] border border-wrong/30 bg-wrong/[0.06] px-4 py-3.5 text-[13.5px] leading-relaxed text-wrong">
          There is no undo. In this frontend build nothing is persisted, so the effect is
          limited to the current session.
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setDeleteOpen(false)}>
            Keep my file
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setDeleteOpen(false);
              toast("Demo only — no data was actually deleted.", "error");
            }}
          >
            Delete permanently
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
