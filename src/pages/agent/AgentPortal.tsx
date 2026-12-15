import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Copy,
  ExternalLink,
  Gift,
  HandCoins,
  Link2,
  LogOut,
  RefreshCw,
  Store,
  Ticket,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button, Card, Pill, Skeleton, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { cn } from "@/utils/cn";

/**
 * /agent — the reseller portal.
 *
 * Deliberately NOT part of the student app: no exam navigation, no dashboard
 * chrome, its own header. An agent is a person who sells Premium — via their
 * link/code (commission) or via voucher codes they buy at the agent price and
 * resell at face value (margin). Exam PIN selling is not offered here at all,
 * on purpose, until it can be designed properly.
 *
 * The money is shown in naira; every API below speaks kobo.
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

type Rates = {
  commissionKobo: number;
  voucherPriceKobo: number;
  minPayoutKobo: number;
  faceValueKobo: number;
};

const naira = (kobo: number) =>
  `₦${(Math.round(Number(kobo) || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;

const LEDGER_LABEL: Record<string, string> = {
  commission: "Commission",
  voucher_margin: "Voucher margin",
  payout: "Withdrawal",
  payout_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

function Brand({ signedIn, onSignOut }: { signedIn: boolean; onSignOut?: () => void }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-3 px-4 py-3.5">
        <a href="/" className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <span>
            <b className="block text-[14.5px] leading-tight">ACQUIRED PREP</b>
            <span className="label text-muted-warm">Agent Programme</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <a
            href="/"
            className="rounded-[6px] border border-line px-3 py-1.5 text-[12.5px] text-muted hover:text-foreground"
          >
            Main site
          </a>
          {signedIn && (
            <button
              onClick={onSignOut}
              className="flex items-center gap-1.5 rounded-[6px] border border-line px-3 py-1.5 text-[12.5px] text-muted hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "green" | "amber" }) {
  return (
    <Card className="p-4">
      <p className="label text-muted-warm">{label}</p>
      <p className={cn("num mt-1.5 text-[24px] font-medium leading-none", tone === "green" && "text-correct")}>
        {value}
      </p>
    </Card>
  );
}

function StatusPill({ status }: { status: Agent["status"] }) {
  if (status === "approved") return <Pill tone="green">Approved</Pill>;
  if (status === "pending") return <Pill tone="amber">Pending</Pill>;
  return <Pill tone="red">{status === "suspended" ? "Suspended" : "Rejected"}</Pill>;
}

/* ====================================================================== */

function ApplyForm({ onDone, rates }: { onDone: () => void; rates: Rates | null }) {
  const toast = useToast();
  const [bankName, setBankName] = useState("");
  const [account, setAccount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !account.trim()) {
      toast("Your bank name and account number are needed for withdrawals", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/agent/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bank_name: bankName.trim(),
          bank_account: account.trim(),
          bank_account_name: accountName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not submit");
      toast(data.message || "Application received", "success");
      onDone();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <span className="label text-muted-warm">Become an agent</span>
      <h2 className="display mt-2 text-[clamp(1.5rem,3vw,2rem)]">Sell Premium. Keep the margin.</h2>
      <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-muted">
        Joining is free. Share your link or buy voucher codes at the agent price and resell them at
        face value — every sale is yours.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Stat label="Commission per sale" value={rates ? naira(rates.commissionKobo) : "—"} tone="green" />
        <Stat
          label="Voucher price (face value)"
          value={rates ? `${naira(rates.voucherPriceKobo)} → ${naira(rates.faceValueKobo)}` : "—"}
        />
        <Stat label="Minimum payout" value={rates ? naira(rates.minPayoutKobo) : "—"} />
      </div>

      <form onSubmit={submit} className="mt-6 grid gap-3.5 sm:max-w-md">
        <label className="block">
          <span className="label text-muted-warm">Bank name</span>
          <input
            className="mt-1 w-full rounded-[6px] border border-line bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-foreground"
            placeholder="e.g. GTBank"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="label text-muted-warm">Account number</span>
          <input
            className="mt-1 w-full rounded-[6px] border border-line bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-foreground"
            placeholder="0123456789"
            inputMode="numeric"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="label text-muted-warm">Account name</span>
          <input
            className="mt-1 w-full rounded-[6px] border border-line bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-foreground"
            placeholder="As it appears on your bank"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
          />
        </label>
        <Button type="submit" loading={busy} className="sm:w-fit">
          <UserPlus className="h-4 w-4" /> Submit application
        </Button>
      </form>
    </Card>
  );
}

/* ====================================================================== */

function VoucherBuyer({
  agent,
  rates,
  onMinted,
}: {
  agent: Agent;
  rates: Rates;
  onMinted: () => void;
}) {
  const toast = useToast();
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<{
    reference: string;
    amount: number;
    authorization_url: string | null;
    bank: { accountNumber: string; bankName: string; amount: number } | null;
  } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);

  // The payment API reports amounts in naira (not kobo like the wallet) —
  // format those with a plain naira sign, not naira().
  const showNaira = (n: number) => `₦${(Number(n) || 0).toLocaleString("en-NG")}`;

  // Money maths stays in kobo and is only converted at format time — mixing
  // the two units is how "₦8,000" once rendered as "₦80".
  const totalKobo = count * rates.voucherPriceKobo;
  const marginKobo = count * (rates.faceValueKobo - rates.voucherPriceKobo);
  const resellKobo = count * rates.faceValueKobo;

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

  // Poll the order until the money lands — then the codes arrive here.
  useEffect(() => {
    if (!order || codes.length > 0) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(
          `/agent/vouchers/confirm?reference=${encodeURIComponent(order.reference)}`
        );
        const data = await res.json().catch(() => ({}));
        if (alive && data?.paid) {
          setCodes((data.vouchers || []).map((v: { code: string }) => v.code));
          toast(`${(data.vouchers || []).length} voucher code(s) ready 🎉`, "success");
          onMinted();
        }
      } catch {
        /* a dropped poll is not an error */
      }
    };
    const id = setInterval(tick, 5000);
    tick();
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, codes.length]);

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="label text-muted-warm">Voucher codes</span>
          <p className="mt-1 text-[13px] text-muted">
            Buy at {naira(rates.voucherPriceKobo)}, resell at {naira(rates.faceValueKobo)} — you keep{" "}
            <b>{naira(rates.faceValueKobo - rates.voucherPriceKobo)}</b> per code. One code = one
            student = one year of Premium.
          </p>
        </div>
        <Ticket className="h-6 w-6 shrink-0 text-muted-warm" />
      </div>

      {codes.length > 0 ? (
        <div className="mt-4">
          <p className="text-[13px] font-medium">
            Your codes ({codes.length}) — copy each one and send it to your customer:
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {codes.map((c) => (
              <button
                key={c}
                onClick={() => {
                  navigator.clipboard?.writeText(c);
                  toast("Code copied", "success");
                }}
                className="flex items-center justify-between rounded-[6px] border border-line px-3 py-2.5 text-left hover:border-foreground"
              >
                <span className="num text-[15px] font-medium">{c}</span>
                <Copy className="h-3.5 w-3.5 text-muted-warm" />
              </button>
            ))}
          </div>
          <Button variant="outline" className="mt-3" onClick={() => setOrder(null)}>
            Buy more codes
          </Button>
        </div>
      ) : order ? (
        <div className="mt-4">
          <p className="text-[13px] text-muted">
            Pay <b className="num">{showNaira(order.amount)}</b> for {count} code{count === 1 ? "" : "s"}.
            The codes appear here automatically once payment lands.
          </p>
          {order.authorization_url && (
            <Button className="mt-3" onClick={() => window.open(order.authorization_url!, "_blank")}>
              <ExternalLink className="h-4 w-4" /> Pay with Flutterwave
            </Button>
          )}
          {order.bank && (
            <div className="mt-3 rounded-[6px] border border-line p-3">
              <p className="label text-muted-warm">Or transfer to</p>
              <p className="num mt-1 text-[16px]">{order.bank.accountNumber}</p>
              <p className="text-[12.5px] text-muted">
                {order.bank.bankName} — {showNaira(order.bank.amount)}
              </p>
            </div>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
            <RefreshCw className="h-3 w-3 animate-spin" /> Waiting for payment…
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="label text-muted-warm">How many codes?</span>
            <input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
              className="mt-1 w-24 rounded-[6px] border border-line bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-foreground"
            />
          </label>
          <div className="pb-1 text-[13px] text-muted">
            Total <b className="num">{naira(totalKobo)}</b> — resell value{" "}
            <b className="num">{naira(resellKobo)}</b>, your margin{" "}
            <b className="num text-correct">{naira(marginKobo)}</b>
          </div>
          <Button onClick={buy} loading={busy}>
            <Wallet className="h-4 w-4" /> Buy codes
          </Button>
        </div>
      )}
      <p className="mt-3 text-[11.5px] text-muted">
        Signed in as {agent.code}. Voucher purchases never activate Premium on your own account —
        they are stock for your customers.
      </p>
    </Card>
  );
}

/* ====================================================================== */

function WithdrawForm({ balanceKobo, rates, bank, onDone }: {
  balanceKobo: number;
  rates: Rates;
  bank: { bank_name: string | null; bank_account: string | null; bank_account_name: string | null };
  onDone: () => void;
}) {
  const toast = useToast();
  const [nairaAmt, setNairaAmt] = useState("");
  const [busy, setBusy] = useState(false);
  const amountKobo = Math.round((Number(nairaAmt) || 0) * 100);
  const can = amountKobo >= rates.minPayoutKobo && amountKobo <= balanceKobo;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/agent/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_kobo: amountKobo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "could not request the payout");
      toast(data.message || "Withdrawal requested", "success");
      setNairaAmt("");
      onDone();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <span className="label text-muted-warm">Withdraw</span>
      <p className="mt-1 text-[13px] text-muted">
        Minimum {naira(rates.minPayoutKobo)} — paid to {bank.bank_name || "your bank"}{" "}
        {bank.bank_account ? `(${bank.bank_account})` : ""}.
      </p>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label text-muted-warm">Amount (₦)</span>
          <input
            inputMode="numeric"
            value={nairaAmt}
            onChange={(e) => setNairaAmt(e.target.value.replace(/[^\d]/g, ""))}
            placeholder={`${Math.floor(balanceKobo / 100)}`}
            className="mt-1 w-36 rounded-[6px] border border-line bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-foreground"
          />
        </label>
        <Button type="submit" loading={busy} disabled={!can}>
          <HandCoins className="h-4 w-4" /> Request payout
        </Button>
      </form>
    </Card>
  );
}

/* ====================================================================== */

function Dashboard({ agent, onRefresh }: { agent: Agent; onRefresh: () => void }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [balanceKobo, setBalanceKobo] = useState(0);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [rates, setRates] = useState<Rates | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/agent/dashboard");
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBalanceKobo(data.balanceKobo || 0);
        setLedger(data.ledger || []);
        setVouchers(data.vouchers || []);
        setPayouts(data.payouts || []);
        setRates(data.rates || null);
      }
    } catch {
      /* offline: the numbers stay where they were */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shareLink = useMemo(() => {
    const origin = typeof window === "undefined" ? "https://acquiredprep.com.ng" : window.location.origin;
    // The link leads to SIGNUP with the code auto-filled: once the student
    // registers through it, the code sticks to their account and every
    // Premium they ever buy credits this agent.
    return `${origin}/register?ref=${agent.code}`;
  }, [agent.code]);

  const copy = (value: string, what: string) => {
    navigator.clipboard?.writeText(value);
    toast(`${what} copied`, "success");
  };

  const earned = ledger
    .filter((l) => Number(l.amount_kobo) > 0)
    .reduce((s, l) => s + Number(l.amount_kobo), 0);

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="label text-muted-warm">Agent dashboard</span>
          <h1 className="display mt-1 text-[clamp(1.5rem,3vw,2rem)]">
            Welcome back, agent <span className="num">{agent.code}</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill status={agent.status} />
          <Button variant="outline" size="sm" onClick={() => { load(); onRefresh(); }}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-[86px]" />
          <Skeleton className="h-[86px]" />
          <Skeleton className="h-[86px]" />
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Stat label="Wallet balance" value={naira(balanceKobo)} tone="green" />
            <Stat label="Total earned" value={naira(earned)} />
            <Stat
              label="Codes sold / redeemed"
              value={`${vouchers.length} / ${vouchers.filter((v) => v.redeemed_by).length}`}
            />
          </div>

          {/* ------------------------------- share ------------------------------ */}
          <Card className="mt-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="label text-muted-warm">Your selling link</span>
                <p className="mt-1 text-[13px] text-muted">
                  Share it anywhere — WhatsApp status, DMs, your school group. When someone signs
                  up through it, your code sticks to their account — whenever they buy Premium, you
                  earn {rates ? naira(rates.commissionKobo) : "your commission"}.
                </p>
              </div>
              <Link2 className="h-6 w-6 shrink-0 text-muted-warm" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="num flex-1 overflow-x-auto whitespace-nowrap rounded-[6px] border border-line px-3 py-2 text-[13px]">
                {shareLink}
              </code>
              <Button variant="outline" onClick={() => copy(shareLink, "Link")}>
                <Copy className="h-3.5 w-3.5" /> Copy link
              </Button>
              <Button variant="outline" onClick={() => copy(agent.code, "Code")}>
                <Copy className="h-3.5 w-3.5" /> Copy code
              </Button>
            </div>
            <p className="mt-2 text-[11.5px] text-muted">
              Students can also type your code <b className="num">{agent.code}</b> in the
              &ldquo;Referral Code&rdquo; box when signing up. Your own signups never count — no
              self-referral.
            </p>
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {rates && (
              <VoucherBuyer agent={agent} rates={rates} onMinted={load} />
            )}
            {rates && (
              <WithdrawForm
                balanceKobo={balanceKobo}
                rates={rates}
                bank={agent}
                onDone={load}
              />
            )}
          </div>

          {/* ------------------------------ ledger ------------------------------ */}
          <Card className="mt-4 p-5">
            <div className="flex items-center justify-between">
              <span className="label text-muted-warm">Earnings &amp; wallet history</span>
              <Banknote className="h-5 w-5 text-muted-warm" />
            </div>
            {ledger.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted">
                Nothing here yet — your first sale will show up in this list.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-muted-warm">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">What</th>
                      <th className="py-2 pr-3 font-medium">Note</th>
                      <th className="py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((l) => (
                      <tr key={l.id} className="border-b border-line/60">
                        <td className="py-2 pr-3 num text-muted">
                          {String(l.created_at).slice(0, 10)}
                        </td>
                        <td className="py-2 pr-3">{LEDGER_LABEL[l.kind] || l.kind}</td>
                        <td className="py-2 pr-3 text-muted">{l.note || l.ref || "—"}</td>
                        <td
                          className={cn(
                            "py-2 text-right num",
                            Number(l.amount_kobo) < 0 ? "text-muted" : "text-correct"
                          )}
                        >
                          {Number(l.amount_kobo) < 0 ? "−" : "+"}
                          {naira(Math.abs(Number(l.amount_kobo)))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ----------------------------- payouts ------------------------------ */}
          <Card className="mt-4 p-5">
            <div className="flex items-center justify-between">
              <span className="label text-muted-warm">Withdrawals</span>
              <HandCoins className="h-5 w-5 text-muted-warm" />
            </div>
            {payouts.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted">No withdrawal requests yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-muted-warm">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Amount</th>
                      <th className="py-2 pr-3 font-medium">Bank</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => (
                      <tr key={p.id} className="border-b border-line/60">
                        <td className="py-2 pr-3 num text-muted">
                          {String(p.created_at).slice(0, 10)}
                        </td>
                        <td className="py-2 pr-3 num">{naira(p.amount_kobo)}</td>
                        <td className="py-2 pr-3 text-muted">
                          {p.bank_name || "—"} {p.bank_account || ""}
                        </td>
                        <td className="py-2">
                          {p.status === "paid" ? (
                            <Pill tone="green">Paid</Pill>
                          ) : p.status === "rejected" ? (
                            <Pill tone="red">Rejected</Pill>
                          ) : (
                            <Pill tone="amber">Pending</Pill>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ----------------------------- vouchers ----------------------------- */}
          {vouchers.length > 0 && (
            <Card className="mt-4 p-5">
              <div className="flex items-center justify-between">
                <span className="label text-muted-warm">Your voucher codes</span>
                <Gift className="h-5 w-5 text-muted-warm" />
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-muted-warm">
                      <th className="py-2 pr-3 font-medium">Code</th>
                      <th className="py-2 pr-3 font-medium">Bought</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vouchers.map((v) => (
                      <tr key={v.code} className="border-b border-line/60">
                        <td className="py-2 pr-3 num">{v.code}</td>
                        <td className="py-2 pr-3 num text-muted">
                          {String(v.created_at).slice(0, 10)}
                        </td>
                        <td className="py-2">
                          {v.redeemed_by ? (
                            <span className="text-muted">
                              Redeemed {String(v.redeemed_at || "").slice(0, 10)}
                            </span>
                          ) : (
                            <Pill tone="green">Available</Pill>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <p className="mt-6 text-center text-[11.5px] text-muted">
            Questions about your earnings? WhatsApp support: 09078835850 · ACQUIRED EDUCATIONAL
            CONSULT, 4 Niran Oyedele Street, Off U-Turn, Abule Egba, Lagos State.
          </p>
        </>
      )}
    </div>
  );
}

/* ====================================================================== */

export function AgentPortal() {
  const { user, ready, logout, refresh } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();
  const [agent, setAgent] = useState<Agent | null | undefined>(undefined);
  const [rates, setRates] = useState<Rates | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setAgent(null);
      return;
    }
    try {
      const res = await fetch("/agent/status");
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAgent(data.agent || null);
        setRates(data.rates || null);
      }
    } catch {
      setAgent(null);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="min-h-screen bg-background">
      <Brand signedIn={Boolean(user)} onSignOut={logout} />
      {!ready || agent === undefined ? (
        <div className="mx-auto max-w-[1080px] px-4 py-8">
          <Skeleton className="h-[220px]" />
        </div>
      ) : !user ? (
        <div className="mx-auto max-w-[520px] px-4 py-12">
          <Card className="p-6 text-center">
            <Store className="mx-auto h-8 w-8 text-muted-warm" />
            <h2 className="display mt-3 text-[22px]">Agent sign in</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              The agent programme uses your normal ACQUIRED PREP account. Sign in (or create an
              account) and come back here to apply.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button onClick={() => navigate("/login?next=%2Fagent")}>Sign in</Button>
              <Button variant="outline" onClick={() => navigate("/register")}>
                Create an account
              </Button>
            </div>
          </Card>
        </div>
      ) : agent === null ? (
        <div className="mx-auto max-w-[1080px] px-4 py-8">
          <ApplyForm
            rates={rates}
            onDone={async () => {
              await refresh().catch(() => {});
              load();
            }}
          />
        </div>
      ) : agent.status === "approved" ? (
        <Dashboard agent={agent} onRefresh={load} />
      ) : agent.status === "pending" ? (
        <div className="mx-auto max-w-[520px] px-4 py-12">
          <Card className="p-6 text-center">
            <Clock className="mx-auto h-8 w-8 text-muted-warm" />
            <h2 className="display mt-3 text-[22px]">Application received</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              Your agent code is <b className="num">{agent.code}</b>. It switches on as soon as the
              console approves your application — usually within a day. You will sell Premium through
              your link and voucher codes, and withdraw your earnings to{" "}
              {agent.bank_name || "your bank"}.
            </p>
            <Button variant="outline" className="mt-5" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Check again
            </Button>
          </Card>
        </div>
      ) : (
        <div className="mx-auto max-w-[520px] px-4 py-12">
          <Card className="p-6 text-center">
            <h2 className="display mt-3 text-[22px]">
              {agent.status === "suspended" ? "Account suspended" : "Application not approved"}
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              {agent.status === "suspended"
                ? "Your agent account is suspended. Contact support on WhatsApp 09078835850 to resolve it."
                : "This application was not approved. You can apply again with your current bank details."}
            </p>
            {agent.status === "rejected" && (
              <Button
                className="mt-5"
                onClick={async () => {
                  try {
                    const res = await fetch("/agent/apply", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        bank_name: agent.bank_name || "",
                        bank_account: agent.bank_account || "",
                        bank_account_name: agent.bank_account_name || "",
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.error || "could not re-apply");
                    toast(data.message || "Application received", "success");
                    load();
                  } catch (err) {
                    toast((err as Error).message, "error");
                  }
                }}
              >
                <UserPlus className="h-4 w-4" /> Apply again
              </Button>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

/* A tiny clock icon inline — lucide has it, but keeping the imports tight. */
function Clock(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

export default AgentPortal;
