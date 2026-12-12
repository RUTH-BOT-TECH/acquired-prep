import { useEffect, useState } from "react";
import { Check, CreditCard, Sparkles, Ticket, Wallet, Zap } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PublicShell } from "@/components/layout/PublicShell";
import { useAuth } from "@/lib/auth";
import { Button, Card, Pill, useToast } from "@/lib/ui";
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
  { k: "Price", free: "₦0 forever", premium: "₦1,000 / year" },
];

function Inner({ signedIn }: { signedIn: boolean }) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [yearly, setYearly] = useState(true);
  const [pins, setPins] = useState<PinItem[]>([]);
  const [pinsAvailable, setPinsAvailable] = useState<boolean | null>(null);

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
    setLoading(true);
    try {
      // Paystack checkout is wired on the backend at /payment/initiate;
      // this front end just needs the public key switched on before launch.
      const res = await fetch("/payment/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: yearly ? "yearly" : "monthly", phone: user?.phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      toast(
        data?.error ||
          "Card checkout isn't switched on yet. Premium will open once payments are provisioned.",
        "info"
      );
    } catch {
      toast("Couldn't reach the payment server. Try again shortly.", "error");
    } finally {
      setLoading(false);
    }
  };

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
            Less than ₦3 a day. Cancel-free — one payment covers the full 2027 cycle.
          </p>

          <div className="mt-5 flex items-baseline gap-2">
            <p className="num text-[38px] font-medium leading-none">
              ₦{yearly ? "1,000" : "200"}
            </p>
            <p className="text-[13px] text-muted">{yearly ? "per year" : "per month"}</p>
          </div>

          <div className="mt-3 inline-flex rounded-[7px] border border-line p-0.5">
            {[
              { id: true, label: "Yearly · save 58%" },
              { id: false, label: "Monthly" },
            ].map((o) => (
              <button
                key={String(o.id)}
                onClick={() => setYearly(o.id)}
                className={cn(
                  "rounded-[5px] px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                  yearly === o.id ? "bg-electric text-white" : "text-muted hover:text-text"
                )}
              >
                {o.label}
              </button>
            ))}
          </div>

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

          <Button className="mt-6 w-full" size="lg" onClick={pay} loading={loading}>
            <CreditCard className="h-4 w-4" />
            {user?.premium ? "Renew for another year" : "Go premium — ₦1,000"}
          </Button>
          <p className="mt-2.5 text-center text-[11.5px] text-muted">
            Paystack · card, transfer or USSD · instant activation
          </p>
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
  if (ready && user) {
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
