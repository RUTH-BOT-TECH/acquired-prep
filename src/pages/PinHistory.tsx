import { useEffect, useState } from "react";
import { ArrowLeft, Ticket, RefreshCw } from "lucide-react";
import { Button, Card, useToast } from "@/lib/ui";
import { useRouter } from "@/lib/router";
import { useAuth } from "@/lib/auth";
import { cn } from "@/utils/cn";

/**
 * A student's PIN history.
 *
 * This exists because students WILL close the tab mid-purchase. A PIN that can
 * only be seen once is a support ticket, and during registration week that is
 * the worst thing to have. Everything ever bought is here, forever.
 */

type Pin = { serial: string | null; pin: string };
type Order = {
  reference: string;
  label: string;
  amount: number;
  status: string;
  pins: Pin[] | null;
  created_at: string;
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

const STATUS: Record<string, { text: string; cls: string }> = {
  delivered: { text: "Delivered", cls: "bg-[#f0f7f0] text-[#1a7f37] border-[#d6e8d6]" },
  processing: { text: "Being issued", cls: "bg-[#f5f9fe] text-electric border-[#cfe0f0]" },
  pending: { text: "Awaiting payment", cls: "bg-surface-2 text-muted border-line" },
  awaiting_payment: { text: "Awaiting payment", cls: "bg-surface-2 text-muted border-line" },
  needs_refund: { text: "Refund due", cls: "bg-[#fffaeb] text-[#b54708] border-[#fedf89]" },
  underpaid: { text: "Underpaid", cls: "bg-[#fffaeb] text-[#b54708] border-[#fedf89]" },
  failed: { text: "Failed", cls: "bg-[#fdf2f2] text-[#c81e1e] border-[#f5c2c2]" },
};

function PinBlock({ pins }: { pins: Pin[] }) {
  return (
    <div className="mt-3 rounded-lg border border-[#cfe0f0] bg-[#f5f9fe] px-3 py-1">
      {pins.map((p, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-3 border-t border-[#cfe0f0] py-2 first:border-t-0"
        >
          <div className="min-w-0">
            {p.serial && (
              <p className="font-mono text-[11px] text-[#6b8fb5]">Serial {p.serial}</p>
            )}
            <p className="font-mono text-[13.5px] font-semibold tracking-wide text-electric">
              {p.pin}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(p.pin).catch(() => {})}
            className="shrink-0 rounded border border-[#cfe0f0] bg-white px-2 py-1 text-[10px] font-semibold text-electric"
          >
            Copy
          </button>
        </div>
      ))}
    </div>
  );
}

export function PinHistory() {
  const { navigate } = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    // Never leave the screen on a permanent "Loading…": if we have no phone
    // yet (auth still hydrating, or signed out) show the empty state instead.
    if (!user?.phone) {
      setOrders([]);
      return;
    }
    setRefreshing(true);
    try {
      const res = await fetch(`/pins/orders?phone=${encodeURIComponent(user.phone)}`);
      const data = await res.json().catch(() => ({}));
      setOrders(data.orders || []);
    } catch {
      setOrders([]);
      toast("Could not load your PIN history", "error");
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.phone]);

  return (
    <div className="mx-auto max-w-[560px] px-4 py-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate("/pins")}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Buy a PIN
        </button>
        <button
          type="button"
          onClick={load}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-text disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> Refresh
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Ticket className="h-4 w-4 text-electric" />
        <h1 className="text-[20px] font-bold tracking-tight">Your PINs</h1>
      </div>
      <p className="mt-1 text-[13px] text-muted">
        Every PIN you have bought, saved here permanently.
      </p>

      {orders === null && (
        <Card className="mt-4 p-6 text-center text-[13px] text-muted">Loading…</Card>
      )}

      {orders?.length === 0 && (
        <Card className="mt-4 p-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-2">
            <Ticket className="h-5 w-5 text-electric" />
          </div>
          <p className="mt-3 text-[14px] font-semibold">No PINs yet</p>
          <p className="mt-1 text-[12.5px] text-muted">
            Anything you buy will appear here, so you can never lose one.
          </p>
          <Button className="mt-4" onClick={() => navigate("/pins")}>
            Buy your first PIN
          </Button>
        </Card>
      )}

      <div className="mt-4 space-y-3">
        {orders?.map((o) => {
          const badge = STATUS[o.status] || {
            text: o.status,
            cls: "bg-surface-2 text-muted border-line",
          };
          const when = o.created_at ? new Date(o.created_at) : null;
          return (
            <Card key={o.reference} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold leading-tight">{o.label}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {naira(o.amount)}
                    {when && !Number.isNaN(when.getTime())
                      ? ` · ${when.toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}`
                      : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                    badge.cls
                  )}
                >
                  {badge.text}
                </span>
              </div>

              {o.pins?.length ? <PinBlock pins={o.pins} /> : null}

              {o.status === "processing" && (
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                  Your PIN is being generated. Tap refresh in a few seconds.
                </p>
              )}
              {o.status === "needs_refund" && (
                <p className="mt-3 text-[11.5px] leading-relaxed text-[#b54708]">
                  Your payment was received but the PIN could not be issued. A refund is being
                  processed — nothing further is needed from you.
                </p>
              )}
              {o.status === "awaiting_payment" && (
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                  We have not been paid for this yet. Finish checkout to get your PIN.
                </p>
              )}

              <p className="mt-2.5 font-mono text-[10px] text-muted/70">{o.reference}</p>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
