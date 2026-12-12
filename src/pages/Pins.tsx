import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Loader2, ShieldCheck, Ticket, TriangleAlert } from "lucide-react";
import { Button, Card, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { cn } from "@/utils/cn";

/**
 * Exam PIN purchase — the money path, client side.
 *
 * Flow is strictly: pick → (JAMB: verify profile) → pay → PIN.
 * We never show a PIN box until the server has confirmed payment AND the
 * vendor has returned a code. Anything else is a support ticket.
 */

type Item = {
  id: string;
  label: string;
  kind: string;
  price: number;
  needsProfileCode: boolean;
};

type Order = {
  reference: string;
  label: string;
  amount: number;
  status: string;
  pins: { serial: string | null; pin: string }[] | null;
  error: string | null;
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#cfe0f0] py-2.5 first:border-t-0">
      <span className="label text-[#6b8fb5]">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[14px] font-semibold tracking-wide text-electric">
          {value}
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              },
              () => {}
            );
          }}
          className="rounded border border-[#cfe0f0] bg-white px-2 py-1 text-[10px] font-semibold text-electric"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

export function Pins() {
  const { navigate } = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState<Item[]>([]);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [profileCode, setProfileCode] = useState("");
  const [candidate, setCandidate] = useState<{ name: string | null } | null>(null);
  const [checking, setChecking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);

  const item = useMemo(() => items.find((i) => i.id === selected) || null, [items, selected]);

  useEffect(() => {
    fetch("/pins/catalogue")
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || []);
        setAvailable(Boolean(d.available));
        if (d.items?.length) setSelected(d.items[0].id);
      })
      .catch(() => setAvailable(false));
  }, []);

  /* ---------------- JAMB profile check ---------------- */
  const verifyProfile = useCallback(async () => {
    if (!item || !profileCode.trim()) return;
    setChecking(true);
    setCandidate(null);
    try {
      const res = await fetch("/pins/verify-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: item.id, profileCode: profileCode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data?.error || "Could not verify that code");
      setCandidate({ name: data.name || null });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Verification failed", "error");
    } finally {
      setChecking(false);
    }
  }, [item, profileCode, toast]);

  /* ---------------- pay ---------------- */
  const pay = async () => {
    if (!item) return;
    if (!user?.phone) {
      navigate("/login?next=%2Fpins");
      return;
    }
    if (item.needsProfileCode && (!profileCode.trim() || !candidate)) {
      toast("Verify your JAMB profile code first", "error");
      return;
    }
    setPaying(true);
    try {
      const res = await fetch("/pins/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: user.phone,
          productId: item.id,
          profileCode: item.needsProfileCode ? profileCode.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.mode === "link" && data?.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      if (data?.authorization_url) {
        // Remember the reference so we can poll if the callback drops us back here.
        try {
          localStorage.setItem("pending-pin", data.reference);
        } catch {
          /* storage may be blocked; the webhook still delivers */
        }
        window.location.href = data.authorization_url;
        return;
      }
      throw new Error(data?.error || "Could not start checkout");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Checkout failed", "error");
      setPaying(false);
    }
  };

  /* ---------------- poll after returning from Flutterwave ---------------- */
  useEffect(() => {
    let ref: string | null = null;
    try {
      ref = localStorage.getItem("pending-pin");
    } catch {
      ref = null;
    }
    const params = new URLSearchParams(window.location.hash.split("?")[1] || "");
    const fromUrl = params.get("reference") || params.get("trxref");
    const reference = fromUrl || ref;
    if (!reference) return;

    let stopped = false;
    let tries = 0;

    const tick = async () => {
      if (stopped) return;
      tries += 1;
      try {
        const res = await fetch(`/pins/verify?reference=${encodeURIComponent(reference)}`);
        const data = await res.json().catch(() => ({}));
        if (data?.order) {
          setOrder({
            reference: data.order.reference,
            label: data.order.label,
            amount: data.order.amount / 100,
            status: data.order.status,
            pins: data.order.pins || null,
            error: data.order.error || null,
          });
        }
        if (data?.status === "delivered") {
          try {
            localStorage.removeItem("pending-pin");
          } catch {
            /* ignore */
          }
          stopped = true;
          return;
        }
      } catch {
        /* keep polling — a blip here must not lose the PIN */
      }
      if (tries < 40 && !stopped) setTimeout(tick, 3000);
    };
    tick();

    return () => {
      stopped = true;
    };
  }, []);

  /* ---------------- delivered ---------------- */
  if (order?.status === "delivered" && order.pins?.length) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-8">
        <Card className="p-6">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-correct">
            <Check className="h-7 w-7 text-white" strokeWidth={3} />
          </div>
          <h2 className="mt-4 text-center text-[20px] font-bold tracking-tight">Payment confirmed</h2>
          <p className="mt-1.5 text-center text-[13px] text-muted">
            Your PIN is below — it is also saved to your account.
          </p>

          <div className="mt-5 rounded-xl border-[1.5px] border-dashed border-electric bg-[#f5f9fe] px-4 py-1">
            {order.pins.map((p, i) => (
              <div key={i}>
                {p.serial && <CopyRow label="Serial" value={p.serial} />}
                <CopyRow label="PIN" value={p.pin} />
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-lg border border-[#ECECEF] bg-[#FAF7F2] px-3.5 py-3 text-[12px] leading-relaxed text-[#5a5a60]">
            <b className="text-text">
              {order.label} · {naira(order.amount)}
            </b>
            <br />
            Keep this safe. For JAMB, take the serial and PIN to an accredited CBT centre or bank to
            finish registration.
          </div>

          <div className="mt-5 flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setOrder(null)}>
              Buy another
            </Button>
            <Button className="flex-1" onClick={() => navigate("/dashboard")}>
              Done
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  /* ---------------- waiting / failed ---------------- */
  if (order) {
    const failed = ["failed", "needs_refund", "underpaid"].includes(order.status);
    return (
      <div className="mx-auto max-w-[520px] px-4 py-8">
        <Card className="p-6 text-center">
          {failed ? (
            <>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-flag/15">
                <TriangleAlert className="h-7 w-7 text-flag" />
              </div>
              <h2 className="mt-4 text-[18px] font-bold">
                {order.status === "underpaid" ? "Payment was short" : "PIN could not be issued"}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Your payment was received but we could not generate the PIN. This is on us — a refund
                is being processed to the account you paid from.
              </p>
              <div className="mt-4 rounded-lg border border-line bg-surface-2 px-3 py-2 text-left text-[11.5px] text-muted">
                Reference <b className="text-text">{order.reference}</b>
                {order.error ? (
                  <>
                    <br />
                    Reason: {order.error}
                  </>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-electric/10">
                <Loader2 className="h-7 w-7 animate-spin text-electric" />
              </div>
              <h2 className="mt-4 text-[18px] font-bold">Confirming payment…</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                This usually takes a few seconds. You can leave this page — the PIN will still be
                issued and saved to your account.
              </p>
            </>
          )}
          <Button variant="outline" className="mt-5 w-full" onClick={() => navigate("/dashboard")}>
            Back to dashboard
          </Button>
        </Card>
      </div>
    );
  }

  /* ---------------- picker ---------------- */
  return (
    <div className="mx-auto max-w-[520px] px-4 py-5">
      <button
        type="button"
        onClick={() => navigate("/premium")}
        className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>

      <div className="flex items-center gap-2">
        <Ticket className="h-4 w-4 text-electric" />
        <h1 className="text-[20px] font-bold tracking-tight">Buy an exam PIN</h1>
      </div>
      <p className="mt-1 text-[13px] text-muted">
        Delivered to this screen the second payment confirms.
      </p>
      <button
        type="button"
        onClick={() => navigate("/pins/history")}
        className="mt-2 text-[12.5px] font-medium text-electric hover:underline"
      >
        Bought one before? Find it in your PINs →
      </button>

      {available === false && (
        <div className="mt-4 rounded-lg border border-[#fedf89] bg-[#fffaeb] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#b54708]">
          <b>PIN sales are not open yet.</b> The reseller wallet is not funded, so nothing can be
          vended. Prices below are live and safe to read.
        </div>
      )}

      <div className="mt-4 space-y-2">
        {items.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => {
              setSelected(i.id);
              setCandidate(null);
              setProfileCode("");
            }}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border bg-surface px-3.5 py-3 text-left transition-colors",
              selected === i.id
                ? "border-electric bg-[#f5f9fe] ring-1 ring-inset ring-electric"
                : "border-line hover:bg-surface-2"
            )}
          >
            <span
              className={cn(
                "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                selected === i.id ? "bg-electric" : "bg-surface-2"
              )}
            >
              <Ticket
                className={cn("h-4 w-4", selected === i.id ? "text-white" : "text-electric")}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold leading-tight">{i.label}</span>
              <span className="mt-0.5 block text-[11.5px] text-muted">
                {i.needsProfileCode ? "Needs your JAMB profile code" : "Instant delivery"}
              </span>
            </span>
            <span className="num shrink-0 text-[14px] font-semibold">{naira(i.price)}</span>
          </button>
        ))}
      </div>

      {item?.needsProfileCode && (
        <Card className="mt-4 p-4">
          <label className="label text-muted-warm">JAMB profile code</label>
          <div className="mt-1.5 flex gap-2">
            <input
              value={profileCode}
              onChange={(e) => {
                setProfileCode(e.target.value.replace(/\D/g, "").slice(0, 12));
                setCandidate(null);
              }}
              placeholder="10–12 digits"
              inputMode="numeric"
              className="h-11 min-w-0 flex-1 rounded-[9px] border-[1.5px] border-line bg-surface px-3 text-[14px] font-semibold tracking-wider outline-none focus:border-electric"
            />
            <Button
              variant="outline"
              onClick={verifyProfile}
              loading={checking}
              disabled={profileCode.length < 10}
            >
              Verify
            </Button>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            Text <b className="text-text">NIN &lt;your 11-digit NIN&gt;</b> to{" "}
            <b className="text-text">55019</b> to get this (₦100).
          </p>

          {candidate && (
            <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-[#d6e8d6] bg-[#f0f7f0] px-3 py-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-correct" />
              <div>
                <p className="text-[12.5px] font-semibold">
                  {candidate.name || "Profile verified"}
                </p>
                <p className="text-[11px] text-[#5a7d5a]">
                  Check the name — a PIN cannot be moved to another profile.
                </p>
              </div>
            </div>
          )}
        </Card>
      )}

      <Button
        size="lg"
        className="mt-4 w-full"
        onClick={pay}
        loading={paying}
        disabled={available === false || !item || (item.needsProfileCode && !candidate)}
      >
        {item ? `Pay ${naira(item.price)}` : "Loading…"}
      </Button>
      <p className="mt-2.5 text-center text-[11.5px] text-muted">
        Bank transfer only · PIN appears the moment payment confirms
      </p>
    </div>
  );
}
