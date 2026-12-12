import { useEffect, useState, type ReactNode } from "react";
import { Check, Loader2, Wallet } from "lucide-react";
import { Logo } from "@/lib/ui";

/**
 * /pay/:reference — a standalone payment page.
 *
 * Modelled on the Remita slips people in Nigeria already know: one reference,
 * one account number, one amount, nothing to log into. It exists so a payment
 * link can be pasted into WhatsApp and opened by someone who has never used
 * the site and has no intention of registering first.
 *
 * Deliberately outside AppShell — no sidebar, no nav, no auth. A page whose
 * only job is "pay this" should not give the reader a hundred ways to leave.
 */

type LinkState = {
  paid: boolean;
  amount: number;
  price: number;
  fee: number;
  bank: { accountNumber: string; bankName: string; expiresAt: string | null } | null;
};

export default function PayLink({ reference }: { reference: string }) {
  const [data, setData] = useState<LinkState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"account" | "amount" | null>(null);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/payment/link/${encodeURIComponent(reference)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (!d?.ok) {
          setError(d?.error || "This payment link is not valid.");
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

  // Poll only while there is something to wait for.
  useEffect(() => {
    if (!data || paid) return;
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
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [data, paid, reference]);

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
      <div className="mx-auto w-full max-w-[440px]">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        {children}
        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted">
          ACQUIRED PREP · JAMB &amp; WAEC practice · payments by Flutterwave
        </p>
      </div>
    </div>
  );

  if (error) {
    return shell(
      <div className="rounded-[11px] border border-line bg-surface p-6 text-center">
        <p className="text-[14px] font-semibold">This link isn&apos;t usable</p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{error}</p>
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
      <div className="rounded-[11px] border border-correct/40 bg-correct/8 p-6 text-center">
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-correct/15">
          <Check className="h-5 w-5 text-correct" />
        </div>
        <p className="mt-3 text-[16px] font-semibold text-correct">Payment received</p>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          This payment has been confirmed. Nothing more to do.
        </p>
        <a
          href="/#/premium"
          className="mt-4 inline-block rounded-[7px] bg-electric px-4 py-2 text-[13px] font-medium text-white"
        >
          Go to ACQUIRED PREP
        </a>
      </div>
    );
  }

  return shell(
    <div className="overflow-hidden rounded-[11px] border border-line bg-surface">
      <div className="border-b border-line bg-[#fafafa] px-5 py-4">
        <p className="label text-muted-warm">Payment reference</p>
        <p className="num mt-1 break-all text-[13px] font-medium">{reference}</p>
      </div>

      <div className="px-5 py-5">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-electric" />
          <h1 className="text-[15px] font-semibold">Bank transfer</h1>
        </div>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          Transfer the exact total below from your bank app. This page confirms by itself — you can
          leave it open.
        </p>

        {data.bank ? (
          <>
            <div className="mt-4 rounded-md border border-line bg-[#fafafa] px-4 py-3">
              <p className="label text-muted-warm">Account number</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="num text-[26px] font-semibold leading-none tracking-wide">
                  {data.bank.accountNumber}
                </span>
                <button
                  onClick={() => data.bank && copy(data.bank.accountNumber, "account")}
                  className="shrink-0 rounded-[5px] border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-medium text-electric"
                >
                  {copied === "account" ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{data.bank.bankName}</p>
            </div>

            <dl className="mt-4 space-y-2 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-muted">Premium (1 year)</dt>
                <dd className="num">
                  ₦{data.price.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                </dd>
              </div>
              {data.fee > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Transfer charge</dt>
                  <dd className="num">
                    ₦{data.fee.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-line pt-2">
                <dt className="font-medium">Total to send</dt>
                <dd className="flex items-center gap-2">
                  <span className="num text-[16px] font-semibold">
                    ₦{data.amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                  </span>
                  <button
                    onClick={() => copy(String(data.amount), "amount")}
                    className="rounded-[4px] border border-line bg-surface px-1.5 py-0.5 text-[10.5px] font-medium text-electric"
                  >
                    {copied === "amount" ? "Copied" : "Copy"}
                  </button>
                </dd>
              </div>
            </dl>

            {data.bank.expiresAt && (
              <p className="mt-3 text-[11.5px] text-muted">
                This account expires at {data.bank.expiresAt}.
              </p>
            )}

            <div className="mt-4 flex items-center gap-2 rounded-md bg-electric/6 px-3 py-2.5">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-electric" />
              <p className="text-[11.5px] leading-relaxed text-electric">
                Waiting for your transfer — this unlocks automatically.
              </p>
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-md bg-flag/8 px-3 py-3 text-[12.5px] leading-relaxed text-flag">
            The account for this reference could not be shown. Ask for a fresh payment link.
          </p>
        )}
      </div>
    </div>
  );
}
