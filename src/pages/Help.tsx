import { useEffect, useRef, useState } from "react";
import { Headphones, LifeBuoy, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ORG } from "@/data/site";
import { Button, Card } from "@/lib/ui";
import { cn } from "@/utils/cn";

/**
 * /help — Customer Care.
 *
 * A complaint desk that actually answers: the bot replies instantly to the
 * things it knows (payment, login, exam screen, agent money), and anything
 * it cannot answer is logged with a reference (SUP-XXXXXX) and emailed to
 * the support inbox so the team can rectify it. Deliberately standalone —
 * a student who cannot even log in must still be able to complain.
 */

type Msg = {
  from: "bot" | "me";
  text: string;
  reference?: string;
  at: string;
};

const QUICK = [
  { label: "Payment problem", text: "I paid but my Premium is not showing." },
  { label: "I can't log in", text: "I cannot log in to my account." },
  { label: "Exam screen issue", text: "The exam screen is not loading properly." },
  { label: "Agent & withdrawals", text: "I have a question about my agent commission or withdrawal." },
];

const STORE_KEY = "ap-support-thread";

function loadThread(): Msg[] {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as Msg[];
  } catch {
    /* corrupted transcript — start fresh */
  }
  return [];
}

export function Help() {
  const auth = useAuth();
  const [thread, setThread] = useState<Msg[]>(() =>
    loadThread().length
      ? loadThread()
      : [
          {
            from: "bot",
            text:
              "Hello! I am the Acquired Prep support bot. Tell me what the problem is — " +
              "payment, login, the exam screen, agent money, anything — and I will answer " +
              "instantly. If I cannot, I will log it for the team with a reference number.",
            at: new Date().toISOString(),
          },
        ]
  );
  const [phone, setPhone] = useState<string>(() => auth?.user?.phone || "");
  const [name, setName] = useState<string>(() => auth?.user?.name || "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(thread.slice(-40)));
    } catch {
      /* storage full — the thread simply won't survive a refresh */
    }
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [thread]);

  const send = async (message: string) => {
    const clean = message.trim();
    if (!clean || busy) return;
    if (!phone.trim() || phone.trim().length < 7) {
      setError("Enter your phone number first so we can reach you.");
      return;
    }
    setError(null);
    setFailedMessage(null);
    setBusy(true);
    setText("");
    setThread((t) => [...t, { from: "me", text: clean, at: new Date().toISOString() }]);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("/support/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim(), name: name.trim() || undefined, message: clean }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setText(clean);
        setError(data.error || "Customer Care could not process that message.");
        setThread((t) => t.slice(0, -1));
        return;
      }
      setThread((t) => [
        ...t,
        {
          from: "bot",
          text: data.reply,
          reference: data.answered ? undefined : data.reference,
          at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const timedOut = err instanceof DOMException && err.name === "AbortError";
      setFailedMessage(clean);
      setText(clean);
      setError(
        timedOut
          ? "Support is taking too long to respond. Your message was not confirmed as received."
          : "Could not connect to Customer Care. Your message was not confirmed as received."
      );
      setThread((t) => [
        ...t,
        {
          from: "bot",
          text: "I could not confirm that Support received your message. It is back in the message box below; retry when your connection is steady or email us directly.",
          at: new Date().toISOString(),
        },
      ]);
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100svh] bg-bg">
      {/* Header — standalone like the agent portal */}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-[720px] items-center gap-3 px-4 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-electric/10">
            <Headphones className="h-[18px] w-[18px] text-electric" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold leading-tight text-text">Customer Care</p>
            <p className="text-[12px] leading-tight text-muted">Acquired Prep · we reply fast</p>
          </div>
          <a href="#/" className="text-[12.5px] font-medium text-muted hover:text-text">
            ← Back to app
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-4 py-5">
        {/* What this desk does */}
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2">
              <LifeBuoy className="h-[18px] w-[18px] text-electric" />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-text">Complaints are logged and fixed</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                The bot answers common problems instantly. Anything it cannot answer is saved with a{" "}
                <span className="num font-semibold text-text">SUP-</span> reference and sent to the team —
                every complaint gets looked at.
              </p>
            </div>
          </div>
        </Card>

        {/* Chat thread */}
        <div className="mt-4 space-y-3">
          {thread.map((m, i) => (
            <div key={i} className={cn("flex", m.from === "me" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-[12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                  m.from === "me"
                    ? "rounded-br-[4px] bg-electric text-white"
                    : "rounded-bl-[4px] border border-line bg-surface-2 text-text"
                )}
              >
                {m.text}
                {m.reference ? (
                  <span className="num mt-1.5 block text-[11.5px] font-semibold text-electric">
                    Reference: {m.reference}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
          {busy ? (
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" /> typing…
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        {/* Quick topics */}
        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setText(q.text)}
              className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-text"
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* Composer */}
        <Card className="mt-4 p-4">
          {!auth?.user ? (
            <div className="mb-3 grid grid-cols-2 gap-2">
              <input
                type="tel"
                inputMode="tel"
                placeholder="Your phone number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-[8px] border border-line bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-electric"
              />
              <input
                type="text"
                placeholder="Your name (optional)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[8px] border border-line bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-electric"
              />
            </div>
          ) : null}

          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              placeholder="Write your complaint or question…"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (failedMessage) setFailedMessage(null);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(text);
                }
              }}
              className="min-w-0 flex-1 resize-none rounded-[8px] border border-line bg-bg px-3 py-2.5 text-[15px] leading-relaxed text-text outline-none focus:border-electric"
            />
            <Button onClick={() => void send(text)} disabled={busy || !text.trim()} className="shrink-0">
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>

          {error ? (
            <div role="alert" className="mt-3 rounded-[8px] border border-red-500/20 bg-red-500/5 p-3 text-[12px] text-red-600">
              <p className="font-medium">{error}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <a className="font-semibold underline" href={`mailto:${ORG.email}?subject=${encodeURIComponent("Acquired Prep Customer Care")}`}>
                  Email {ORG.email}
                </a>
                {failedMessage ? (
                  <button type="button" disabled={busy} onClick={() => void send(failedMessage)} className="font-semibold underline disabled:opacity-50">
                    Retry sending
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5" />
            Only the support team sees your complaints. Keep payment references in your message so we can act fast.
          </p>
        </Card>
      </main>
    </div>
  );
}
