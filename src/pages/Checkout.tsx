import { useEffect, useState, type ReactNode } from "react";
import { Check, Lock, Loader2, ShieldCheck, Wallet } from "lucide-react";
import { Logo } from "@/lib/ui";
import { useRouter } from "@/lib/router";

/**
 * /checkout/:reference — the payment page.
 *
 * Two steps, the way every checkout the user already trusts works:
 *   1. Review what you are buying and what it costs.
 *   2. Pay — bank transfer details, with live confirmation.
 *
 * The point of the split is that the account number is not thrown at the
 * student the instant they tap a button. They see the order first, agree to
 * it, and only then get the account. That is what makes it read as a checkout
 * rather than a pop-up.
 */

type LinkState = {
  paid: boolean;
  amount: number;
  price: number;
  fee: number;
  bank: { accountNumber: string; bankName: string; expiresAt: string | null } | null;
  hostedUrl?: string | null;
};

export default function Checkout({ reference }: { reference: string }) {
  const { navigate } = useRouter();
  const [data, setData] = useState<LinkState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"review" | "pay">("review");
  const [copied, setCopied] = useState<"account" | "amount" | null>(null);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/payment/link/${encodeURIComponent(reference)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (!d?.ok) {
          setError(d?.error || "This checkout link is not valid.");
          return;
        }
        setData(d);
        setPaid(Boolean(d.paid));
      })
      .catch(() => {
        if (alive) setError("Couldn't reach the payment server.");
      });
    return () => {
      alive = false;
    };
  }, [reference]);

  // Only poll once the student is on the payment step — nothing to wait for
  // while they are still reading the summary.
  useEffect(() => {
    if (!data || paid || step !== "pay") return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/payment/confirm?reference=${encodeURIComponent(reference)}`);
        const d = await r.json();
        if (alive && d?.paid) setPaid(true);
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
  }, [data, paid, step, reference]);

  const copy = async (value: string, which: "account" | "amount") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard blocked; the value is visible anyway */
    }
  };

  const shell = (children: ReactNode) => (
    <div className="min-h-screen bg-bg px-4 py-8">
      <div className="mx-auto w-full max-w-[460px]">
        <div className="mb-5 flex items-center justify-between">
          <Logo />
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <Lock className="h-3 w-3" /> Secure checkout
          </span>
        </div>
        {children}
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
          <ShieldCheck className="h-3 w-3" />
          Payments processed by Flutterwave
        </p>
      </div>
    </div>
  );

  if (error) {
    return shell(
      <div className="rounded-[11px] border border-line bg-surface p-6 text-center">
        <p className="text-[14px] font-semibold">This checkout isn&apos;t usable</p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{error}</p>
        <button
          onClick={() => navigate("/premium")}
          className="mt-4 rounded-[7px] bg-electric px-4 py-2 text-[13px] font-medium text-white"
        >
          Back to Premium
        </button>
      </div>
    );
  }

  if (!data) {
    return shell(
      <div className="grid place-items-center rounded-[11px] border border-line bg-surface p-10">
        <Loader2 className="h-5 w-5 animate-spin text-muted" />
      </div>
    );
  }

  if (paid) {
    return shell(
      <div className="rounded-[11px] border border-line bg-surface p-6 text-center">
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-correct/15">
          <Check className="h-5 w-5 text-correct" />
        </div>
        <p className="mt-3 text-[17px] font-semibold text-correct">Payment successful</p>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          ₦{data.amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })} received. Premium is
          active on this account.
        </p>
        <button
          onClick={() => navigate("/premium")}
          className="mt-4 w-full rounded-[7px] bg-electric px-4 py-2.5 text-[13px] font-medium text-white"
        >
          Continue to ACQUIRED PREP
        </button>
      </div>
    );
  }

  const rows = (
    <dl className="space-y-2 text-[13px]">
      <div className="flex justify-between">
        <dt className="text-muted">ACQUIRED PREP Premium</dt>
        <dd className="num">₦{data.price.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted">Duration</dt>
        <dd>1 year</dd>
      </div>
      {data.fee > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted">Transfer charge</dt>
          <dd className="num">₦{data.fee.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</dd>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-line pt-2">
        <dt className="text-[14px] font-semibold">Total</dt>
        <dd className="num text-[15px] font-semibold">
          ₦{data.amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
        </dd>
      </div>
    </dl>
  );

  /* ---------------- step 1: review ---------------- */
  if (step === "review") {
    return shell(
      <div className="overflow-hidden rounded-[11px] border border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <p className="label text-muted-warm">Step 1 of 2</p>
          <h1 className="mt-1 text-[16px] font-semibold">Review your order</h1>
        </div>

        <div className="px-5 py-5">
          <div className="rounded-md border border-line bg-[#fafafa] px-4 py-3">
            <p className="text-[13.5px] font-semibold">ACQUIRED PREP Premium</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              Unlimited questions, all 25 subjects, full mock papers and every explanation — for one
              full year.
            </p>
          </div>

          <div className="mt-4">{rows}</div>

          <div className="mt-4 rounded-md border border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-electric" />
              <p className="text-[13px] font-medium">Bank transfer</p>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              An account number appears on the next step. Transfer the exact total and premium
              activates itself.
            </p>
          </div>

          <button
            onClick={() => setStep("pay")}
            className="mt-5 w-full rounded-[7px] bg-electric px-4 py-3 text-[13.5px] font-semibold text-white"
          >
            Continue to payment
          </button>
          <p className="mt-2.5 text-center text-[11px] text-muted">
            Reference <span className="num">{reference}</span>
          </p>
        </div>
      </div>
    );
  }

  /* ---------------- step 2: pay ---------------- */
  return shell(
    <div className="overflow-hidden rounded-[11px] border border-line bg-surface">
      <div className="border-b border-line px-5 py-4">
        <p className="label text-muted-warm">Step 2 of 2</p>
        <h1 className="mt-1 text-[16px] font-semibold">Make your transfer</h1>
      </div>

      <div className="px-5 py-5">
        {data.bank ? (
          <>
            <div className="rounded-md border border-electric/30 bg-electric/5 px-4 py-3.5">
              <p className="label text-muted-warm">Account number</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="num text-[27px] font-semibold leading-none tracking-wide">
                  {data.bank.accountNumber}
                </span>
                <button
                  onClick={() => data.bank && copy(data.bank.accountNumber, "account")}
                  className="shrink-0 rounded-[5px] border border-electric/40 bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-electric"
                >
                  {copied === "account" ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{data.bank.bankName}</p>
            </div>

            <div className="mt-4">{rows}</div>

            <div className="mt-4 flex items-center justify-between rounded-md border border-line bg-[#fafafa] px-4 py-2.5">
              <div>
                <p className="label text-muted-warm">Send exactly</p>
                <p className="num text-[16px] font-semibold">
                  ₦{data.amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <button
                onClick={() => copy(String(data.amount), "amount")}
                className="rounded-[5px] border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-electric"
              >
                {copied === "amount" ? "Copied" : "Copy"}
              </button>
            </div>

            {data.bank.expiresAt && (
              <p className="mt-2.5 text-[11px] text-muted">This account expires at {data.bank.expiresAt}.</p>
            )}

            <div className="mt-4 flex items-center gap-2.5 rounded-md bg-electric/6 px-3.5 py-3">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-electric" />
              <p className="text-[11.5px] leading-relaxed text-electric">
                Waiting for your transfer — this page unlocks your premium automatically. Leave it
                open after you pay.
              </p>
            </div>

            <button
              onClick={() => setStep("review")}
              className="mt-3 w-full text-center text-[11.5px] font-medium text-muted hover:text-text"
            >
              ← Back to order
            </button>
          </>
        ) : (
          <div className="rounded-md bg-flag/8 px-3 py-3">
            <p className="text-[12.5px] leading-relaxed text-flag">
              We couldn&rsquo;t create a transfer account for this checkout. You can still pay on
              Flutterwave&rsquo;s own page — card, transfer or USSD, whichever your bank supports.
            </p>
            <button
              onClick={() => {
                if (data.hostedUrl) {
                  window.location.href = data.hostedUrl;
                  return;
                }
                navigate("/premium");
              }}
              className="mt-3 w-full rounded-[7px] bg-electric px-4 py-2.5 text-[13px] font-medium text-white"
            >
              {data.hostedUrl ? "Pay on Flutterwave" : "Back to Premium"}
            </button>
            <p className="mt-2 text-center text-[11px] text-muted">
              Premium still unlocks by itself once the payment lands.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
