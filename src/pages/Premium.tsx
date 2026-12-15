import { useEffect, useState } from "react";
import { Check, Mail, Sparkles, Ticket, Wallet, Zap } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PublicShell } from "@/components/layout/PublicShell";
import { useAuth } from "@/lib/auth";
import { Button, Card, Pill, Skeleton, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { cn } from "@/utils/cn";

const PERKS = [
  "Unlimited questions — no 20-a-day cap",
  "Full-length 4-subject mock papers",
  "Every worked explanation, unlocked",
  "Offline packs for all 25 subjects",
  "Priority WhatsApp support",
];

/**
 * PIN prices come from the server (/pins/catalogue), which is the only place
 * that knows what we actually pay the vendor plus markup. Hardcoding them here
 * is how you end up advertising ₦5,700 for a ₦7,200 JAMB PIN.
 */
type PinItem = { id: string; label: string; price: number; needsProfileCode: boolean };

/** Shown only until /pins/catalogue answers. Prices match the server table. */
const FALLBACK_PINS: PinItem[] = [
  { id: "jamb-utme", label: "JAMB UTME PIN", price: 7200, needsProfileCode: true },
  { id: "waec-result", label: "WAEC Result Checker", price: 5500, needsProfileCode: false },
  { id: "neco-result", label: "NECO Result Token", price: 2200, needsProfileCode: false },
];

const COMPARE = [
  { k: "Questions per day", free: "20", premium: "Unlimited" },
  { k: "Full mock papers", free: "1 a week", premium: "Unlimited" },
  { k: "Explanations", free: "First 5", premium: "Every question" },
  { k: "Subject coverage", free: "4 subjects", premium: "All 25" },
  { k: "Offline packs", free: "—", premium: "All subjects" },
  { k: "Price", free: "₦0 forever", premium: "₦2,000 / year" },
];

function Inner({ signedIn }: { signedIn: boolean }) {
  const { user, refresh: refreshUser } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [pins, setPins] = useState<PinItem[]>([]);
  const [pinsAvailable, setPinsAvailable] = useState<boolean | null>(null);
  /* Agent attribution: the code an agent's link dropped here (see App.tsx),
   * shown in the field so the student can see and change it. */
  const [agentField, setAgentField] = useState<string>(() => {
    try {
      return window.localStorage.getItem("ap-agent-code") || "";
    } catch {
      return "";
    }
  });
  const [voucherCode, setVoucherCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  // Bank-transfer checkout, shown inline so the student never leaves the page.
  const [transfer, setTransfer] = useState<{
    reference: string;
    accountNumber: string;
    bankName: string;
    amount: number;
    price: number;
    fee: number;
    expiresAt: string | null;
  } | null>(null);
  const [paid, setPaid] = useState(false);
  const [checking, setChecking] = useState(false);
  // A payment started earlier and not yet finished — the way back to the
  // account number after a trip to the banking app.
  const [pending, setPending] = useState<{
    reference: string;
    amount: number;
    price: number;
  } | null>(null);
  // The receipt needs somewhere to go. Signup makes email optional, so most
  // students have only a phone number — ask once, here, at the moment it
  // starts to matter. Asked only when the account has no address on file.
  const [receiptEmail, setReceiptEmail] = useState("");
  const needsEmail = !user?.email;
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  /* A bank transfer means the student leaves this tab — to their banking app,
   * to read a USSD prompt, or because the phone locked. Coming back to a page
   * that has forgotten the reference strands them: the money is sent, the
   * account number is gone, and nothing on screen proves they paid.
   *
   * The reference is kept per account, so two students sharing a phone never
   * see each other's checkout, and the same tab can always find its way back
   * to the order it started. */
  const holdKey = user?.phone ? `ap-pay-${user.phone}` : null;

  // Coming back from a banking app: offer the order again instead of a fresh one.
  useEffect(() => {
    if (!holdKey || !signedIn) return;
    let held: string | null = null;
    try {
      held = window.localStorage.getItem(holdKey);
    } catch {
      return;
    }
    if (!held) return;
    fetch(`/payment/link/${encodeURIComponent(held)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        // Paid, or superseded: either way the old reference is finished with.
        if (!d?.ok) {
          try { window.localStorage.removeItem(holdKey); } catch { /* private mode */ }
          return;
        }
        if (d.paid) {
          setPaid(true);
          return;
        }
        setPending({ reference: held as string, amount: d.amount, price: d.price });
      })
      .catch(() => {
        /* offline: the offer simply does not appear */
      });
  }, [holdKey, signedIn]);

  useEffect(() => {
    fetch("/pins/catalogue")
      .then((r) => r.json())
      .then((d) => {
        setPins(d.items || []);
        setPinsAvailable(Boolean(d.available));
      })
      .catch(() => setPinsAvailable(false));
  }, []);

  const pay = async () => {
    if (!signedIn) {
      navigate("/login?next=%2Fpremium");
      return;
    }
    // A missing address is not a reason to block the sale — the student can
    // pay without one. It only costs them the receipt, so warn rather than
    // refuse, and only when they typed something that looks wrong.
    const typed = receiptEmail.trim();
    const looksWrong = typed.length > 0 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed);
    if (looksWrong) {
      toast("That email does not look right — check it, or leave it empty", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/payment/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: user?.phone,
          email: typed || user?.email,
          agentCode: agentField.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));

      /* Record the reference first, whichever door we send them through. It is
       * what brings them back to this order after leaving the tab. */
      if (data?.reference) {
        try {
          if (holdKey) window.localStorage.setItem(holdKey, data.reference);
        } catch {
          /* private mode — the trip to the banking app just gets riskier */
        }
      }

      /* Hosted checkout is checked FIRST, and that order matters.
       *
       * Every response carries a reference, so the "if we have a reference,
       * go to our own checkout page" branch always won and this one never
       * ran — the Flutterwave page was unreachable no matter how the server
       * was configured. */
      if (data?.mode === "link" && data?.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      if (data?.reference) {
        navigate(`/checkout/${data.reference}`);
        return;
      }
      if (data?.bank) {
        setTransfer({
          reference: data.reference,
          accountNumber: data.bank.accountNumber,
          bankName: data.bank.bankName,
          amount: data.bank.amount,
          price: data.price ?? data.bank.amount,
          fee: data.fee?.charge ?? 0,
          expiresAt: data.bank.expiresAt,
        });
        setPaid(false);
        return;
      }
      // No account could be issued — follow Flutterwave's page instead.
      if (data?.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      toast(data?.error || "Payments aren't switched on yet.", "info");
    } catch {
      toast("Couldn't reach the payment server. Try again shortly.", "error");
    } finally {
      setLoading(false);
    }
  };

  /**
   * Ask the server for a shareable payment page. The link can be pasted into
   * WhatsApp and opened by someone with no account — the whole point of
   * /pay/:reference.
   */
  const makeShareLink = async () => {
    // A link is useful to a guest too — they may be creating it for a student.
    const phone = user?.phone || window.prompt("Phone number for this payment:") || "";
    if (!phone.trim()) return;
    setShareBusy(true);
    try {
      const res = await fetch("/payment/transfer-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.trim(),
          email: user?.email,
          agentCode: agentField.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.url) {
        setShareUrl(data.url);
        try {
          await navigator.clipboard.writeText(data.url);
          toast("Payment link copied — paste it anywhere", "success");
        } catch {
          toast("Payment link ready", "success");
        }
        // Show the page immediately; the admin can copy the URL from it too.
        window.open(data.url, "_blank", "noopener");
        return;
      }
      toast(data?.error || "Couldn't create a link.", "error");
    } catch {
      toast("Couldn't reach the payment server.", "error");
    } finally {
      setShareBusy(false);
    }
  };

  /* Coming back from Flutterwave.
   *
   * The redirect goes to /premium?tx_ref=...&transaction_id=... — but this app
   * routes on the hash, so those are real query parameters sitting outside it,
   * which is why they are read from window.location.search and not from the
   * router.
   *
   * The payment is verified even when the tab has no memory of starting one:
   * a webview, or a student who paid on a friend's phone, arrives exactly like
   * this. Premium is granted server-side by the reference, so there is nothing
   * to guess — `/payment/verify` finds the payer from our own record.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const txRef =
      params.get("tx_ref") ||
      params.get("trxref") ||
      params.get("reference") ||
      new URLSearchParams(window.location.hash.split("?")[1] || "").get("tx_ref");
    const transactionId = params.get("transaction_id");
    if (!txRef && !transactionId) return;

    setChecking(true);
    const finish = async () => {
      const clean = () => window.history.replaceState(null, "", "/premium#/premium");
      try {
        const r = await fetch("/payment/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tx_ref: txRef, transaction_id: transactionId }),
        });
        const d = await r.json().catch(() => ({}));
        if (d?.paid) {
          setPaid(true);
          try {
            if (holdKey) window.localStorage.removeItem(holdKey);
          } catch {
            /* private mode */
          }
          // The account object in memory still says "free". Without this the
          // student is sent back to a page that contradicts the toast.
          await refreshUser().catch(() => {});
          toast("Payment confirmed — premium is active 🎉", "success");
          clean();
          // A full load, not a route change: the header, the paywall and the
          // practice screen all read premium from different places.
          setTimeout(() => window.location.replace("/#/premium"), 1500);
          return;
        }
        // Not paid (or cancelled). Say so plainly and drop the query string
        // so a refresh does not re-run this.
        toast(d?.reason || "That payment was not completed.", "info");
      } catch {
        toast("Couldn't confirm the payment. Check again in a minute.", "error");
      } finally {
        setChecking(false);
        clean();
      }
    };
    finish();
    // Deliberately once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Waiting on a payment whose outcome this page cannot see.
   *
   * After hosted checkout the student may arrive with no tx_ref at all, and a
   * bank transfer can land minutes later. Asking the server is what turns
   * "I think I paid" into premium, without the student having to know that a
   * webhook exists. Cheap: one call every 6s, and only while something is
   * actually outstanding. */
  useEffect(() => {
    if (!signedIn || user?.premium || paid) return;
    const outstanding = Boolean(pending) || checking;
    if (!outstanding) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/payment/status?phone=${encodeURIComponent(user?.phone || "")}`);
        const d = await r.json().catch(() => ({}));
        if (alive && d?.premium) {
          setPaid(true);
          try {
            if (holdKey) window.localStorage.removeItem(holdKey);
          } catch {
            /* private mode */
          }
          await refreshUser().catch(() => {});
          toast("Payment confirmed — premium is active 🎉", "success");
          setTimeout(() => window.location.replace("/#/premium"), 1200);
        }
      } catch {
        /* a dropped poll is not an error; the next one catches up */
      }
    };
    const id = setInterval(tick, 6000);
    tick();
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, user?.premium, user?.phone, paid, pending, checking]);

  // Only used in the fallback case where we had to show an account number.
  useEffect(() => {
    if (!transfer || paid) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/payment/confirm?reference=${encodeURIComponent(transfer.reference)}`);
        const d = await r.json();
        if (alive && d?.paid) {
          setPaid(true);
          try {
            if (holdKey) window.localStorage.removeItem(holdKey);
          } catch {
            /* private mode */
          }
          toast("Payment received — premium is active 🎉", "success");
          setTimeout(() => window.location.reload(), 1200);
        }
      } catch {
        /* a dropped poll is not an error; the next one will catch up */
      }
    };
    const id = setInterval(tick, 5000);
    tick();
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [transfer, paid]);

  return (
    <div className="mx-auto max-w-[1000px]">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* plan */}
        <Card className="relative overflow-hidden p-6">
          {user?.premium && (
            <span className="absolute right-4 top-4">
              <Pill tone="green">
                <Check className="h-3 w-3" /> Active
              </Pill>
            </span>
          )}

          <span className="label text-muted-warm">Premium</span>
          <h2 className="display mt-3 text-[clamp(1.6rem,3.4vw,2.2rem)]">
            Every question. Every mock. All year.
          </h2>
          <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-muted">
            About ₦6 a day. Cancel-free — one payment covers the full 2027 cycle.
          </p>

          <div className="mt-5 flex items-baseline gap-2">
            <p className="num text-[38px] font-medium leading-none">₦2,000</p>
            <p className="text-[13px] text-muted">per year</p>
          </div>
          <p className="mt-1.5 text-[11.5px] text-muted">
            One payment for the full 2027 cycle. No renewals to remember.
          </p>

          <ul className="mt-5 space-y-2">
            {PERKS.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[13px]">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-correct/12">
                  <Check className="h-2.5 w-2.5 text-correct" />
                </span>
                {p}
              </li>
            ))}
          </ul>

          {shareUrl ? (
            <div className="mt-6 rounded-lg border border-electric/30 bg-electric/5 p-4">
              <p className="label text-muted-warm">Shareable payment link</p>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener"
                className="mt-1.5 block break-all text-[12px] font-medium text-electric hover:underline"
              >
                {shareUrl}
              </a>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                Anyone who opens this sees the account number and amount. No account needed.
              </p>
              <a
                href={shareUrl}
                className="mt-2.5 inline-block text-[11.5px] font-medium text-electric hover:underline"
              >
                Open it →
              </a>
            </div>
          ) : checking ? (
            <div className="mt-6 rounded-lg border border-line bg-surface p-4 text-center">
              <p className="text-[13.5px] font-medium">Checking your payment…</p>
              <p className="mt-1 text-[12px] text-muted">Talking to Flutterwave. This takes a moment.</p>
            </div>
          ) : transfer ? (
            <TransferPanel
              {...transfer}
              paid={paid}
              onRestart={() => {
                setTransfer(null);
                setPaid(false);
              }}
            />
          ) : (
            <>
              {pending && !transfer && (
                /* The evidence that this student already started paying. Without
                 * it, a student back from their banking app sees the same
                 * "Pay ₦2,000" button and pays a second time. */
                <div className="mt-5 rounded-[9px] border border-brand/25 bg-brand/[0.06] p-4">
                  <p className="text-[13px] font-semibold text-ink">
                    You have a payment waiting to be completed
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    ₦{pending.amount.toLocaleString("en-NG")} — finish the transfer and this
                    unlocks by itself. Don&rsquo;t start a second payment.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() => navigate(`/checkout/${pending.reference}`)}
                    >
                      Show my account number
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setPending(null);
                        try {
                          if (holdKey) window.localStorage.removeItem(holdKey);
                        } catch {
                          /* private mode */
                        }
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {needsEmail && (
                <div className="mt-6">
                  <label
                    htmlFor="receipt-email"
                    className="mb-1.5 block text-[12.5px] font-medium text-ink"
                  >
                    Where should we send your receipt?
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="receipt-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={receiptEmail}
                      onChange={(e) => setReceiptEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-11 w-full rounded-[7px] border border-line bg-surface pl-9 pr-3 text-[14px] outline-none focus:border-electric"
                    />
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-muted">
                    Optional — but without it we cannot email you proof of payment.
                  </p>
                </div>
              )}

              {/* Agent code: optional, visible, editable. An agent's link
               * pre-fills it — a student should always be able to see WHO is
               * being credited and to clear it. */}
              <div className="mt-4">
                <label
                  htmlFor="agent-code"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink"
                >
                  Agent code <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="agent-code"
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  value={agentField}
                  onChange={(e) => setAgentField(e.target.value)}
                  placeholder="e.g. AG-7K2M9"
                  className="h-11 w-full rounded-[7px] border border-line bg-surface px-3 text-[14px] uppercase outline-none focus:border-electric"
                />
                <p className="mt-1.5 text-[11.5px] text-muted">
                  Bought a code from an agent? Enter it here so they get credit — or skip it.
                </p>
              </div>

              <Button className="mt-4 w-full" size="lg" onClick={pay} loading={loading}>
                <Wallet className="h-4 w-4" />
                {user?.premium ? "Renew for another year" : "Continue to bank transfer"}
              </Button>
              <p className="mt-2.5 text-center text-[11.5px] text-muted">
                ₦2,000 plus Flutterwave&rsquo;s transfer charge, confirmed on the next screen
                · an account number appears instantly · unlocks itself when the money lands
              </p>

              {/* Voucher redeem: the face-to-face path. The student paid the
               * agent directly; the code is what turns that into Premium. */}
              <div className="mt-4 rounded-[9px] border border-line bg-surface p-3.5">
                <p className="text-[12.5px] font-medium text-ink">
                  Have a voucher code from an agent?
                </p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value)}
                    placeholder="V-XXXXXXXX"
                    className="h-10 flex-1 rounded-[7px] border border-line bg-surface px-3 text-[13.5px] uppercase outline-none focus:border-electric"
                  />
                  <Button
                    variant="outline"
                    loading={redeeming}
                    disabled={!voucherCode.trim() || !signedIn}
                    onClick={async () => {
                      setRedeeming(true);
                      try {
                        const res = await fetch("/agent/voucher/redeem", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ code: voucherCode.trim() }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(data.error || "could not redeem that code");
                        toast(data.message || "Voucher redeemed 🎉", "success");
                        setVoucherCode("");
                        await refreshUser().catch(() => {});
                        setTimeout(() => window.location.reload(), 1200);
                      } catch (err) {
                        toast((err as Error).message, "error");
                      } finally {
                        setRedeeming(false);
                      }
                    }}
                  >
                    Redeem
                  </Button>
                </div>
                {!signedIn && (
                  <p className="mt-1.5 text-[11.5px] text-muted">Sign in first to redeem a code.</p>
                )}
              </div>

              <button
                onClick={makeShareLink}
                disabled={shareBusy}
                className="mt-2 w-full text-center text-[11.5px] font-medium text-electric hover:underline disabled:opacity-40"
              >
                {shareBusy ? "Creating link…" : "Or create a shareable payment link"}
              </button>

            </>
          )}
        </Card>

        {/* pins */}
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-electric" />
              <h3 className="text-[14px] font-semibold">Exam PINs</h3>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              WAEC, NECO, NABTEB and JAMB PINs — delivered on screen the moment payment confirms.
            </p>
            <ul className="mt-3 divide-y divide-line">
              {(pins.length ? pins : FALLBACK_PINS).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{p.label}</p>
                    <p className="text-[11.5px] text-muted">
                      {p.needsProfileCode ? "JAMB profile code needed" : "Instant delivery"}
                    </p>
                  </div>
                  <span className="num shrink-0 text-[13px] font-medium">
                    ₦{p.price.toLocaleString("en-NG")}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={() => navigate("/pins")}
            >
              <Wallet className="h-3.5 w-3.5" /> Buy a PIN
            </Button>
            {pinsAvailable === false && (
              <p className="mt-2 text-center text-[11px] text-muted">
                Opening shortly — the vendor wallet is not funded yet.
              </p>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-flag" />
              <h3 className="text-[14px] font-semibold">Free plan still works</h3>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              20 questions a day, one mock a week, forever. Premium exists for candidates who want
              to go faster — not because the free plan is crippled.
            </p>
          </Card>
        </div>
      </div>

      {/* comparison */}
      <Card className="mt-4 overflow-hidden">
        <div className="grid grid-cols-[1.4fr_1fr_1fr] border-b border-line bg-surface-2 px-4 py-2.5">
          <span className="label text-muted-warm">What you get</span>
          <span className="label text-center text-muted-warm">Free</span>
          <span className="label flex items-center justify-center gap-1 text-electric">
            <Sparkles className="h-3 w-3" /> Premium
          </span>
        </div>
        {COMPARE.map((r, i) => (
          <div
            key={r.k}
            className={cn(
              "grid grid-cols-[1.4fr_1fr_1fr] items-center px-4 py-2.5 text-[13px]",
              i > 0 && "border-t border-line"
            )}
          >
            <span className="text-muted">{r.k}</span>
            <span className="text-center">{r.free}</span>
            <span className="text-center font-medium">{r.premium}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function Premium() {
  const { user, ready } = useAuth();

  // While the session is still being checked, `user` is null but the student
  // is very likely signed in. Saying "sign in" during those few hundred
  // milliseconds is what made a refresh look like a logout — the page renders
  // the guest view first, and the flash is what people remember.
  if (!ready) {
    return (
      <PublicShell>
        <div className="mx-auto grid max-w-[1240px] place-items-center px-4 py-24">
          <Skeleton className="h-6 w-40" />
        </div>
      </PublicShell>
    );
  }

  if (user) {
    return (
      <AppShell title="Premium" subtitle="One payment, the whole 2027 cycle." chromeless>
        <div className="px-4 pb-16 pt-2 sm:px-6 lg:px-8">
          <Inner signedIn />
        </div>
      </AppShell>
    );
  }
  return (
    <PublicShell>
      <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <Inner signedIn={false} />
      </div>
    </PublicShell>
  );
}

/**
 * The account details, on the page. No redirect, no hosting, nothing that can
 * fail to render: the student reads the number here and types it into their
 * banking app, which is what they were going to do anyway.
 */
function TransferPanel({
  accountNumber,
  bankName,
  amount,
  price,
  fee,
  expiresAt,
  paid,
  onRestart,
}: {
  accountNumber: string;
  bankName: string;
  amount: number;
  price: number;
  fee: number;
  expiresAt: string | null;
  paid: boolean;
  onRestart: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked — the number is on screen anyway */
    }
  };

  if (paid) {
    return (
      <div className="mt-6 rounded-lg border border-correct/40 bg-correct/8 p-4 text-center">
        <p className="text-[14px] font-semibold text-correct">Payment received</p>
        <p className="mt-1 text-[12.5px] text-muted">Premium is active. Reloading…</p>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-lg border border-line bg-surface p-4">
      <p className="label text-muted-warm">Transfer to this account</p>

      <div className="mt-3 rounded-md border border-line bg-[#fafafa] px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="num text-[22px] font-semibold leading-none tracking-wide">
            {accountNumber}
          </span>
          <button
            onClick={copy}
            className="shrink-0 rounded-[5px] border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-electric"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-1.5 text-[12px] text-muted">{bankName}</p>
      </div>

      <dl className="mt-3 space-y-1.5 text-[12.5px]">
        <div className="flex justify-between">
          <dt className="text-muted">Premium (1 year)</dt>
          <dd className="num">₦{price.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</dd>
        </div>
        {fee > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Transfer charge</dt>
            <dd className="num">₦{fee.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-line pt-1.5">
          <dt className="font-medium">Total to send</dt>
          <dd className="num font-semibold">₦{amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Account name</dt>
          <dd className="font-medium">Flutterwave MFB</dd>
        </div>
        {expiresAt && (
          <div className="flex justify-between">
            <dt className="text-muted">Expires</dt>
            <dd className="text-[12px]">{expiresAt}</dd>
          </div>
        )}
      </dl>

      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
        Send the <strong className="font-semibold text-text">exact total</strong> from your bank app — a different amount will not match.
        This page checks automatically and unlocks premium the moment it arrives — leave it open.
      </p>

      <button
        onClick={onRestart}
        className="mt-3 text-[11.5px] font-medium text-electric hover:underline"
      >
        Use a different number
      </button>
    </div>
  );
}
