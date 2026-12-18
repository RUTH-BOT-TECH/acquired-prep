import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Check,
  Copy,
  HandCoins,
  Link2,
  RefreshCw,
  Send,
  Ticket,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button, Card, useToast } from "@/lib/ui";
import { cn } from "@/utils/cn";

/**
 * /agent — the reseller portal, rebuilt around how it is actually used:
 * a tutorial teacher with 100 students shares one link; every student who
 * pays Premium earns them ₦500; the money builds up and they withdraw it.
 *
 * The whole page is phone-first — the teachers who will live here are on
 * their phones between classes. Exam PIN selling is deliberately absent.
 */

type Agent = {
  phone: string;
  code: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  bank_name: string | null;
  bank_account: string | null;
  bank_account_name: string | null;
  created_at: string;
  approved_at: string | null;
};

type LedgerRow = {
  id: number;
  kind: string;
  amount_kobo: number;
  ref: string | null;
  note: string | null;
  created_at: string;
};

type Voucher = {
  code: string;
  price_kobo: number;
  created_at: string;
  redeemed_by: string | null;
  redeemed_at: string | null;
};

type Payout = {
  id: number;
  amount_kobo: number;
  bank_name: string | null;
  bank_account: string | null;
  bank_account_name: string | null;
  status: string;
  created_at: string;
  decided_at: string | null;
};

type Student = {
  name: string | null;
  phone: string;
  joined: string | null;
  premiumUntil: string | null;
  premium: boolean;
};

type Rates = {
  commissionKobo: number;
  voucherPriceKobo: number;
  minPayoutKobo: number;
  faceValueKobo: number;
};

type Dashboard = {
  agent: Agent | null;
  balanceKobo: number;
  ledger: LedgerRow[];
  vouchers: Voucher[];
  payouts: Payout[];
  rates: Rates | null;
  students: Student[];
  stats: {
    studentsCount: number;
    payingCount: number;
    totalEarnedKobo: number;
    monthEarnedKobo: number;
  };
};

type Order = {
  reference: string;
  amount: number;
  authorization_url?: string | null;
  bank?: { accountNumber: string; bankName: string; amount: number } | null;
};

const naira = (kobo: number) => `₦${(Math.round(Number(kobo) || 0) / 100).toLocaleString("en-NG")}`;
const showNaira = (n: number) => `₦${(Number(n) || 0).toLocaleString("en-NG")}`;

const INPUT =
  "w-full rounded-[8px] border border-line bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-electric";
const LABEL = "block text-[12px] font-semibold text-muted";

function Pill({ status }: { status: Agent["status"] | Payout["status"] }) {
  const tone =
    status === "approved" || status === "paid"
      ? "border-electric/30 bg-electric/10 text-electric"
      : status === "pending"
        ? "border-amber-500/30 bg-amber-500/10 text-amber-600"
        : "border-red-500/30 bg-red-500/10 text-red-500";
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide", tone)}>
      {status}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Apply — the first screen a teacher sees                             */
/* ------------------------------------------------------------------ */

function HowItWorks({ rates }: { rates: Rates | null }) {
  const steps = [
    {
      icon: UserPlus,
      title: "Register and get your code",
      body: "Use your nickname as your referral code — that is what your students will type and remember.",
    },
    {
      icon: Send,
      title: "Share your link with your students",
      body: "In class, in your WhatsApp group, anywhere. Every student who joins with your link is yours.",
    },
    {
      icon: HandCoins,
      title: `Earn ${rates ? naira(rates.commissionKobo) : "₦500"} per student and withdraw`,
      body: "Your commission builds up as they pay for Premium. Request a withdrawal any time — it goes straight to your bank.",
    },
  ];
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-3">
      {steps.map((s, i) => (
        <Card key={s.title} className="p-4">
          <div className="flex items-center gap-2.5">
            <span className="num grid h-7 w-7 place-items-center rounded-full bg-electric text-[12px] font-bold text-white">
              {i + 1}
            </span>
            <s.icon className="h-[18px] w-[18px] text-electric" />
          </div>
          <p className="mt-2.5 text-[13px] font-semibold leading-snug text-text">{s.title}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{s.body}</p>
        </Card>
      ))}
    </div>
  );
}

function ApplyForm({ onDone, rates }: { onDone: () => void; rates: Rates | null }) {
  const auth = useAuth();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [bankName, setBankName] = useState("");
  const [account, setAccount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/agent/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim() || undefined,
          bank_name: bankName.trim(),
          bank_account: account.trim(),
          bank_account_name: accountName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not submit the application");
      toast(data.message || "Application received", "success");
      onDone();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-5 p-4 sm:p-5">
      <h2 className="text-[15px] font-bold text-text">Register as an agent</h2>
      <p className="mt-1 text-[12.5px] text-muted">
        Free to join. Your bank details are only used when you withdraw your commission.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <label className={LABEL} htmlFor="acode">
            Your referral code (your nickname — optional)
          </label>
          <input
            id="acode"
            className={INPUT}
            placeholder="e.g. TUNDE or MATHSCHAMP"
            value={code}
            maxLength={12}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          />
          <p className="mt-1 text-[11px] text-muted">
            3–12 letters or numbers. Leave it blank and we will generate one for you.
          </p>
        </div>
        <div>
          <label className={LABEL} htmlFor="bank">
            Bank name
          </label>
          <input
            id="bank"
            className={INPUT}
            placeholder="e.g. GTBank, Opay, Kuda"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="acct">
              Account number
            </label>
            <input
              id="acct"
              className={INPUT}
              inputMode="numeric"
              placeholder="0123456789"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={LABEL} htmlFor="aname">
              Account name
            </label>
            <input
              id="aname"
              className={INPUT}
              placeholder="As it appears on the account"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              required
            />
          </div>
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Submitting…" : "Become an agent"}
        </Button>
        {auth?.user ? null : (
          <p className="text-[11px] text-muted">
            You need a student account first — sign up with your phone number, then come back here.
          </p>
        )}
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  The dashboard pieces                                              */
/* ------------------------------------------------------------------ */

function LinkCard({ agent, onChanged }: { agent: Agent; onChanged: () => void }) {
  const toast = useToast();
  const [claim, setClaim] = useState("");
  const [busy, setBusy] = useState(false);
  const link = `${window.location.origin}/?ref=${agent.code}`;
  const isGenerated = agent.code.startsWith("AG-");

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`, "success");
    } catch {
      window.prompt(`Copy your ${what.toLowerCase()}:`, text);
    }
  };

  const share = () => {
    const msg =
      `Prepare for JAMB 2027 with Acquired Prep 🎓\n` +
      `Past questions, CBT practice and full mocks.\n\nUse my link to join: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const claimCode = async () => {
    if (!claim.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/agent/code", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: claim.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not change the code");
      toast(data.message || "Code updated", "success");
      onChanged();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="border-b border-line bg-electric/[0.06] px-4 py-3">
        <p className="flex items-center gap-2 text-[13px] font-bold text-text">
          <Link2 className="h-4 w-4 text-electric" /> Your referral link
        </p>
      </div>
      <div className="p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Your code</p>
        <p className="num mt-1 text-[26px] font-extrabold tracking-tight text-text">{agent.code}</p>

        <div className="mt-3 flex items-stretch gap-2">
          <input readOnly value={link} className={cn(INPUT, "min-w-0 flex-1 text-[12.5px]")} />
          <Button variant="ghost" onClick={() => void copy(link, "Link")} className="shrink-0">
            <Copy className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button onClick={() => void copy(agent.code, "Code")} variant="ghost">
            <Copy className="h-3.5 w-3.5" /> Copy code
          </Button>
          <Button onClick={share}>
            <Send className="h-3.5 w-3.5" /> Share on WhatsApp
          </Button>
        </div>

        {isGenerated ? (
          <div className="mt-4 rounded-[10px] border border-line bg-surface-2 p-3">
            <p className="text-[12px] font-semibold text-text">Make it your name — easier for students to type</p>
            <div className="mt-2 flex items-center gap-2">
              <input
                className={cn(INPUT, "min-w-0 flex-1")}
                placeholder="e.g. TUNDE"
                maxLength={12}
                value={claim}
                onChange={(e) => setClaim(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
              <Button onClick={() => void claimCode()} disabled={busy || claim.length < 3} className="shrink-0">
                {busy ? "…" : "Claim"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function StatsRow({ dash }: { dash: Dashboard }) {
  const stats: { label: string; value: string; big?: boolean; sub?: string }[] = [
    { label: "Available to withdraw", value: naira(dash.balanceKobo), big: true },
    { label: "Total earned", value: naira(dash.stats.totalEarnedKobo) },
    { label: "Earned last 30 days", value: naira(dash.stats.monthEarnedKobo) },
    {
      label: "Students referred",
      value: `${dash.stats.studentsCount}`,
      sub: `${dash.stats.payingCount} on Premium`,
    },
  ];
  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {stats.map((s) => (
        <Card key={s.label} className={cn("p-3.5", s.big && "border-electric/30 bg-electric/[0.05]")}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{s.label}</p>
          <p className={cn("num mt-1 font-extrabold tracking-tight text-text", s.big ? "text-[22px]" : "text-[17px]")}>
            {s.value}
          </p>
          {"sub" in s && s.sub ? <p className="mt-0.5 text-[11px] text-muted">{s.sub}</p> : null}
        </Card>
      ))}
    </div>
  );
}

function WithdrawCard({ dash, onChanged }: { dash: Dashboard; onChanged: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const rates = dash.rates;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const kobo = Math.round(Number(amount.replace(/[^\d.]/g, "")) * 100);
    setBusy(true);
    try {
      const res = await fetch("/agent/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_kobo: kobo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not request the withdrawal");
      toast("Withdrawal requested — it will be paid after review", "success");
      setAmount("");
      onChanged();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4 p-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-text">
        <Wallet className="h-4 w-4 text-electric" /> Withdraw your money
      </p>
      <p className="mt-1 text-[12px] text-muted">
        Minimum {rates ? naira(rates.minPayoutKobo) : "₦1,000"} · paid to{" "}
        <span className="font-semibold text-text">
          {dash.agent?.bank_name} {dash.agent?.bank_account}
        </span>{" "}
        ({dash.agent?.bank_account_name})
      </p>
      <form onSubmit={submit} className="mt-3 flex items-center gap-2">
        <input
          className={cn(INPUT, "min-w-0 flex-1")}
          inputMode="decimal"
          placeholder="Amount in naira (e.g. 5000)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="submit" disabled={busy || !amount.trim()} className="shrink-0">
          <Banknote className="h-4 w-4" /> Withdraw
        </Button>
      </form>

      {dash.payouts.length > 0 ? (
        <div className="mt-3 divide-y divide-line rounded-[10px] border border-line">
          {dash.payouts.slice(0, 5).map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="num text-[13px] font-semibold text-text">{naira(p.amount_kobo)}</p>
                <p className="text-[11px] text-muted">
                  {p.bank_name} {p.bank_account} · {new Date(p.created_at).toLocaleDateString()}
                </p>
              </div>
              <Pill status={p.status} />
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function StudentsCard({ students }: { students: Student[] }) {
  return (
    <Card className="mt-4 p-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-text">
        <Users className="h-4 w-4 text-electric" /> My students ({students.length})
      </p>
      <p className="mt-1 text-[12px] text-muted">
        Everyone who joined with your code. You earn when any of them pays for Premium.
      </p>
      {students.length === 0 ? (
        <p className="mt-3 rounded-[10px] border border-dashed border-line px-3 py-4 text-center text-[12px] text-muted">
          No students yet — share your link and they will appear here.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-line rounded-[10px] border border-line">
          {students.slice(0, 50).map((s, i) => (
            <div key={`${s.phone}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-text">{s.name || "Student"}</p>
                <p className="num text-[11px] text-muted">
                  {s.phone}
                  {s.joined ? ` · joined ${new Date(s.joined).toLocaleDateString()}` : ""}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                  s.premium
                    ? "border-electric/30 bg-electric/10 text-electric"
                    : "border-line text-muted"
                )}
              >
                {s.premium ? "Premium" : "Free"}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

const LEDGER_LABEL: Record<string, string> = {
  commission: "Commission",
  payout: "Withdrawal",
  payout_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

function LedgerCard({ ledger }: { ledger: LedgerRow[] }) {
  return (
    <Card className="mt-4 p-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-text">
        <HandCoins className="h-4 w-4 text-electric" /> Earnings history
      </p>
      {ledger.length === 0 ? (
        <p className="mt-3 rounded-[10px] border border-dashed border-line px-3 py-4 text-center text-[12px] text-muted">
          Nothing yet — your first commission will appear here.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-line rounded-[10px] border border-line">
          {ledger.slice(0, 30).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-semibold text-text">
                  {LEDGER_LABEL[r.kind] || r.kind}
                </p>
                <p className="truncate text-[11px] text-muted">{r.note || r.ref || ""}</p>
              </div>
              <div className="text-right">
                <p
                  className={cn(
                    "num text-[13px] font-bold",
                    r.amount_kobo >= 0 ? "text-electric" : "text-red-500"
                  )}
                >
                  {r.amount_kobo >= 0 ? "+" : "−"}
                  {naira(Math.abs(r.amount_kobo))}
                </p>
                <p className="text-[10.5px] text-muted">{new Date(r.created_at).toLocaleDateString()}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function VoucherCard({ rates, onChanged }: { rates: Rates | null; onChanged: () => void }) {
  const toast = useToast();
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [codes, setCodes] = useState<string[]>([]);

  useEffect(() => {
    if (!order || codes.length > 0) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/agent/vouchers/confirm?reference=${encodeURIComponent(order.reference)}`);
        const data = await res.json().catch(() => ({}));
        if (alive && data?.paid) {
          setCodes((data.vouchers || []).map((v: { code: string }) => v.code));
          toast(`${(data.vouchers || []).length} voucher code(s) ready`, "success");
          onChanged();
        }
      } catch {
        /* a dropped poll is not an error */
      }
    };
    const id = window.setInterval(tick, 4000);
    void tick();
    return () => {
      alive = false;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const buy = async () => {
    setBusy(true);
    setCodes([]);
    try {
      const res = await fetch("/agent/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not start the purchase");
      setOrder(data);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (!rates) return null;
  const margin = rates.faceValueKobo - rates.voucherPriceKobo;

  return (
    <Card className="mt-4 p-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-text">
        <Ticket className="h-4 w-4 text-electric" /> Extra: sell Premium vouchers
      </p>
      <p className="mt-1 text-[12px] text-muted">
        Buy codes at {naira(rates.voucherPriceKobo)} each and sell to students at {naira(rates.faceValueKobo)} —
        you keep {naira(margin)} per code. Useful when a student wants to pay you by cash or transfer.
      </p>

      <div className="mt-3 flex items-center gap-2">
        <input
          className={cn(INPUT, "num min-w-0 flex-1")}
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
        />
        <Button onClick={() => void buy()} disabled={busy} className="shrink-0">
          {busy ? "…" : `Buy ${count} — ${showNaira(count * (rates.voucherPriceKobo / 100))}`}
        </Button>
      </div>

      {order && codes.length === 0 ? (
        <div className="mt-3 rounded-[10px] border border-line bg-surface-2 p-3 text-[12px]">
          <p className="text-text">
            Pay <b className="num">{showNaira(order.amount)}</b> for {count} code{count === 1 ? "" : "s"}.
          </p>
          {order.authorization_url ? (
            <Button className="mt-2" onClick={() => window.open(order.authorization_url!, "_blank")}>
              Pay online
            </Button>
          ) : null}
          {order.bank ? (
            <div className="mt-2 text-muted">
              <p className="font-semibold text-text">Or transfer to:</p>
              <p className="num mt-1 text-[15px] font-bold text-text">{order.bank.accountNumber}</p>
              <p>
                {order.bank.bankName} — {showNaira(order.bank.amount)}
              </p>
            </div>
          ) : null}
          <p className="mt-2 flex items-center gap-1.5 text-muted">
            <RefreshCw className="h-3 w-3 animate-spin" /> waiting for payment — your codes arrive here…
          </p>
        </div>
      ) : null}

      {codes.length > 0 ? (
        <div className="mt-3 rounded-[10px] border border-electric/30 bg-electric/[0.06] p-3">
          <p className="text-[12px] font-semibold text-text">Your codes — give one per student:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {codes.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => void navigator.clipboard.writeText(c).then(() => toast("copied", "success"))}
                className="num rounded-[8px] border border-line bg-bg px-2.5 py-1.5 text-[13px] font-bold text-text hover:border-electric"
              >
                {c} <Copy className="inline h-3 w-3" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  The page                                                           */
/* ------------------------------------------------------------------ */

export function AgentPortal() {
  const auth = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<{ agent: Agent | null; rates: Rates | null } | null>(null);
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/agent/status");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not load your agent account");
      setStatus({ agent: data.agent || null, rates: data.rates || null });
      if (data.agent) {
        const d = await fetch("/agent/dashboard");
        const db = await d.json().catch(() => ({}));
        if (d.ok) setDash(db as Dashboard);
      } else {
        setDash(null);
      }
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const agent = status?.agent || null;
  const rates = useMemo(() => status?.rates || dash?.rates || null, [status, dash]);
  const approved = agent?.status === "approved";

  return (
    <div className="min-h-[100svh] bg-bg">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-[880px] items-center gap-3 px-4 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-electric/10">
            <HandCoins className="h-[18px] w-[18px] text-electric" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold leading-tight text-text">Agent Programme</p>
            <p className="text-[12px] leading-tight text-muted">
              Earn {rates ? naira(rates.commissionKobo) : "₦500"} per student who joins Premium
            </p>
          </div>
          <a href="#/help" className="text-[12.5px] font-medium text-muted hover:text-text">
            Help
          </a>
          <a href="#/" className="text-[12.5px] font-medium text-muted hover:text-text">
            ← App
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] px-4 py-5">
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-[13px] text-muted">
            <RefreshCw className="h-4 w-4 animate-spin" /> loading…
          </div>
        ) : !agent ? (
          <>
            <div className="rounded-[14px] border border-electric/25 bg-electric/[0.06] p-5">
              <h1 className="text-[20px] font-extrabold leading-snug text-text">
                Teach students?
                <br />
                Earn money while you teach them. 🎓
              </h1>
              <p className="mt-2 max-w-[560px] text-[13px] leading-relaxed text-muted">
                Share Acquired Prep with your students — past questions, CBT practice and full mocks.
                When they subscribe to Premium, you earn. It builds up in your wallet and you withdraw
                straight to your bank. Students can refer their friends the same way.
              </p>
            </div>
            <HowItWorks rates={rates} />
            <ApplyForm onDone={() => void load()} rates={rates} />
          </>
        ) : (
          <>
            {agent.status !== "approved" ? (
              <div className="flex items-center gap-3 rounded-[12px] border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3">
                <Pill status={agent.status} />
                <p className="text-[12.5px] text-muted">
                  {agent.status === "pending"
                    ? "Your application is under review. Share your link already — every student who joins with it counts once you are approved."
                    : "Your agent account is not active. Contact support if this looks wrong."}
                </p>
              </div>
            ) : null}

            <LinkCard agent={agent} onChanged={() => void load()} />
            {dash ? <StatsRow dash={dash} /> : null}
            {dash && approved ? <WithdrawCard dash={dash} onChanged={() => void load()} /> : null}
            {dash ? <StudentsCard students={dash.students || []} /> : null}
            {dash ? <LedgerCard ledger={dash.ledger || []} /> : null}
            {approved ? <VoucherCard rates={rates} onChanged={() => void load()} /> : null}

            <p className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <Check className="h-3.5 w-3.5 text-electric" /> Questions? Open{" "}
              <a href="#/help" className="font-semibold text-electric underline underline-offset-2">
                Customer Care
              </a>
            </p>
          </>
        )}

        {!auth?.user && agent ? null : null}
      </main>
    </div>
  );
}
