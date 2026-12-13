import { Lock, Sparkles } from "lucide-react";
import { Button } from "@/lib/ui";
import { useRouter } from "@/lib/router";

/**
 * Shown the moment a free account runs out of its daily questions.
 *
 * The server answers 402 with the price and the limit, so this card can state
 * exactly what happened rather than a generic error. A student who is stopped
 * mid-practice needs one obvious way forward: pay, and keep going.
 *
 * Nothing here is nagging — it appears once the limit is genuinely reached,
 * and the free allowance is deliberately generous enough to prove the product
 * before anyone is asked for money.
 */
export function PaywallCard({
  dailyLimit,
  onDismiss,
}: {
  /** how many free questions a day the account gets */
  dailyLimit?: number;
  onDismiss?: () => void;
}) {
  const { navigate } = useRouter();

  return (
    <div className="rounded-[12px] border border-line bg-surface p-6 text-center sm:p-8">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand/[0.09]">
        <Lock className="h-5 w-5 text-brand-deep" />
      </div>

      <h2 className="mt-4 text-[19px] font-semibold text-ink">
        You&rsquo;ve finished your 5 free questions
      </h2>

      <p className="mx-auto mt-2 max-w-[380px] text-[13.5px] leading-relaxed text-muted">
        {dailyLimit
          ? `Free accounts get ${dailyLimit} questions a day, and yours are used.`
          : "Free accounts get 5 questions a day, and yours are used."}{" "}
        They come back tomorrow — or Premium removes the limit now, across all 25 subjects,
        for a full year.
      </p>

      <div className="mx-auto mt-5 max-w-[320px] rounded-[9px] border border-line bg-surface-2 px-4 py-3.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] text-muted">ACQUIRED PREP Premium</span>
          <span className="num text-[17px] font-semibold text-ink">₦2,000</span>
        </div>
        <p className="mt-1 text-left text-[11.5px] text-muted">
          One payment · a full year · all 25 subjects
        </p>
        {/* Flutterwave adds its transfer charge on top, and the checkout shows
            the total. Saying so here stops the student believing they were
            overcharged the first time they see ₦2,043.95. */}
        <p className="mt-1 text-left text-[11px] text-muted">
          Flutterwave adds its transfer charge at checkout — about ₦44.
        </p>
      </div>

      <Button className="mx-auto mt-5 w-full max-w-[320px]" size="lg" onClick={() => navigate("/premium")}>
        <Sparkles className="h-4 w-4" /> Unlock unlimited practice
      </Button>

      {onDismiss && (
        <div className="mt-3">
          <button
            onClick={onDismiss}
            className="block w-full text-center text-[12.5px] font-medium text-muted hover:text-ink"
          >
            I&rsquo;ll come back tomorrow
          </button>
          <p className="mt-1.5 text-[11.5px] text-muted">
            Your 5 free questions reset at midnight.
          </p>
        </div>
      )}
    </div>
  );
}
