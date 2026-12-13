# ROADMAP

Things agreed but **not built**. Each entry records the decision, not just the
feature — so nobody re-litigates it later or builds it wrong.

---

## 📌 Referral wallet — approved, build later (decided 13 Dec 2026)

### The rule, as the user set it

> "anyone who refer will collect 500 naira when the person they refer pay 2k —
> so 500 will drop in their wallet. And the admin profile will pay them."

| | |
|---|---|
| **Trigger** | The referred student's premium payment is *confirmed* |
| **Reward** | **₦500** into the referrer's wallet |
| **Who pays** | Admin, manually, from the wallet dashboard |
| **Status** | ❌ Not built. On the list only. Do not implement without a go-ahead. |

### The money

```
student pays        ₦2,043.00   (₦2,000 + Flutterwave's 2% and its VAT, passed to the student)
ACQUIRED keeps      ₦2,000.00
referral paid out   ₦  500.00
ACQUIRED nets       ₦1,500.00   → 75% of the sale
```

The ₦500 is affordable **only because** the gateway fees are grossed up onto the
student. If anything ever changes so that ACQUIRED absorbs the 2%, the referral
becomes 27% of net rather than 25%. Worth re-checking that day.

### Decisions already made

1. **Wallet, not automatic transfer.** The ₦500 lands as a balance. It does not
   move money on its own.
2. **Admin disburses.** Flutterwave's Transfers API needs its own credentials and
   compliance step; the manual payout avoids that entirely to start.
3. **One referral, one payment, one ₦500.** Not on renewals, not repeated for the
   same student.

### The trap — read this before writing any code

> ⚠️ **This is a premium feature sold as a year of access**
> (`PREMIUM_DAYS=365`). A referring student could pay ₦2,000 once, refer 4
> friends, and collect ₦2,000 — **a free year, plus ₦0 gross.** Refer 10 and the
> site pays out ₦5,000 for one sale.

Four ways to close it, pick one before building:

| Option | Effect |
|---|---|
| **Cap the reward** | Max ₦500 per referrer per year, or the referrer's own premium price |
| **Pay only on first purchase** | Referral counts only while the referrer is still inside their paid year |
| **Reward both sides** | Referrer ₦500 *and* referee ₦500 off — makes the referee's friend a *buyer*, not an attack |
| **Require the referee to be new** | Not already a user, not already premium, no shared device fingerprint |

The user's stated rule is silent on caps. **Ask before building.**

### Other things that must exist first

- **Webhook must be trustworthy.** `server/routes/payments.js` already notes that
  `verif-hash` *only proves the sender knows our secret; it does not sign the
  payload*. So a referral must never be credited straight from webhook input —
  re-verify the transaction with Flutterwave's verify endpoint, check the
  currency, the amount and the status, before crediting anything. Same path that
  grants premium today.
- **Never credit twice.** Webhooks retry. Credit keyed on payment reference.
- **Idempotency on the wallet ledger**, with an append-only history so a payout
  can be audited: credited → requested → paid, who marked it paid, when.
- **No new DDL via the app.** The app's DB role cannot create tables — new tables
  go through Supabase `execute_query` only.
- **Money-safe.** A referral failure must never block or roll back a payment.
  Premium is granted first; the wallet entry is best-effort.

### Open questions for the user

1. Cap or no cap on total referral earnings?
2. Does the referee get anything (a discount, extra questions)?
3. Minimum payout threshold before admin pays out — ₦500, ₦1,000?
4. Does the ₦500 expire if unclaimed?
5. How does the referrer *receive* the money — bank transfer, or credit toward
   their own premium?

### Suggested build order, when the time comes

1. Referral code on registration + shareable link (`?ref=CODE` — note the
   existing WhatsApp cohort tagging already uses `?ref=academy`, so namespace it
   or the two collide).
2. Wallet table + ledger, no payouts yet.
3. Credit on verified payment.
4. Admin dashboard: balances, mark-as-paid, audit trail.
5. Only then consider Flutterwave Transfers API for automatic payout.

### Naming, seen usefully already

`?ref=academy` is in use for WhatsApp cohort tagging. A referral code system
using `?ref=<code>` **will collide with it**. Use `?invite=` or `?r=`.

---

## Other outstanding items

Carried from earlier sessions — see the session notes for detail.

- **Arabic has 8 questions** — unusable for practice. Needs harvesting.
- **Thin banks:** Yoruba 116, Literature 187, Igbo 193.
- **Not audited:** CBT scoring, mock grading/papers, leaderboard (`is_seed` bug
  still open), payment receipt path.
- **Email is dead** — Resend unverified. Password reset depends on it.
- **CBT papers and mocks are not paywalled** — students get round the free tier
  by sitting a paper instead of practising.
- **Merchant name truncated** (`acquirededucons…`) on the hosted checkout page —
  fix in Flutterwave Settings → Business Profile.
- **One real ₦2,043.95 transfer** still needs to happen end to end by the user.
- **Bank-wide punctuation** pass offered, not started: `",` → `,"`.
- **Optional** `FREE_QUESTIONS_PER_DAY=5` env.
- **Harvester** ~480 of 1,933 done.
- **Vendor:** NaijaResultPins chosen. Do not wire it or change retail prices until
  the user has spoken to them.
