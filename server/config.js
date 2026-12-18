'use strict';

/**
 * Central configuration. Every value can be overridden with an env var so the
 * same code runs locally, on Vercel, or on any Node host.
 */
const path = require('node:path');

const bool = (v, fallback = false) => {
  if (v === undefined || v === null || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
};

const config = {
  bundleSha: process.env.APP_BUNDLE_SHA || '',
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),

  // shared secret the WhatsApp bot (or any client) sends in the x-api-key header.
  // Leave empty in development to disable the check.
  botApiKey: process.env.BOT_API_KEY || '',

  // storage: "sqlite" (default), "postgres" (Vercel/Neon), or "json" (fallback)
  storageDriver:
    process.env.STORAGE_DRIVER ||
    (process.env.DATABASE_URL ? 'postgres' : 'sqlite'),

  databaseUrl: process.env.DATABASE_URL || '',
  dataDir: process.env.DATA_DIR || path.resolve(__dirname, '..', 'data'),
  dbDir: process.env.DB_DIR || path.resolve(__dirname, '..', 'db'),

  // quiz rules
  freeQuestionsPerDay: Number(process.env.FREE_QUESTIONS_PER_DAY || 5),
  pointsPerCorrect: Number(process.env.POINTS_PER_CORRECT || 10),
  streakBonusPoints: Number(process.env.STREAK_BONUS_POINTS || 2),
  streakBonusCapDays: Number(process.env.STREAK_BONUS_CAP_DAYS || 10),
  // include questions from the most recent sittings (2021-2025).
  // On by default: ACQUIRED PREP is a free study tool and recent papers are the
  // most valuable practice material for 2027 candidates.
  includeRecentYears: bool(process.env.INCLUDE_RECENT_YEARS, true),

  // JAMB UTME 2027 (the exam this app is built for)
  /* JAMB's published 2027 UTME window is 15–25 March 2027 (bulletin of
   * 30 Nov 2026, confirmed by the registration circular). The countdown is
   * pinned to the OPENING day, so students stop being told they have more
   * time than they do — the old value said 17 April, three weeks late.
   * Override with EXAM_DATE if JAMB moves it. */
  examDate: process.env.EXAM_DATE || '2027-03-15',
  // The last day of the window; the site shows the range.
  examDateEnd: process.env.EXAM_DATE_END || '2027-03-25',

  // ---------------------------------------------------------------
  // Payments — Flutterwave Standard Checkout (v3).
  //
  // The public and encryption keys are deliberately not read here. Checkout
  // is a server-side redirect: the browser is handed a link and never sees a
  // key. The encryption key is only needed for direct card charges, which
  // this app does not do. Adding them would be noise that looks like
  // security.
  // ---------------------------------------------------------------
  flutterwave: {
    secretKey: process.env.FLW_SECRET_KEY || '',
    // the hash you type into Dashboard -> Settings -> Webhooks.
    // Flutterwave echoes it back in `verif-hash`; it does not sign the body.
    secretHash: process.env.FLW_SECRET_HASH || '',
    redirectUrl:
      process.env.FLW_REDIRECT_URL ||
      `${process.env.PUBLIC_BASE_URL || 'https://acquired-prep-ng.vercel.app'}/premium`,

    // -------------------------------------------------------------
    // Who pays Flutterwave's cut.
    //
    // Nigeria local rate is 2% (1.4% transaction + 0.6% platform) and
    // 7.5% VAT is charged on that fee. Left alone, Flutterwave takes it
    // out of the settlement, so a N2,000 sale puts N1,956 in the wallet.
    //
    // With passFees on we charge the student the grossed-up amount so the
    // full N2,000 still lands. VAT on the fee cannot legally be passed to
    // a customer, so it is folded into the same single charge and shown to
    // the student as one "transfer charge" line.
    //
    // IMPORTANT: if you also switch on "Charge my customer" in the
    // Flutterwave dashboard, the fee is added twice. Leave that off.
    // -------------------------------------------------------------
    // -------------------------------------------------------------
    // How the student pays.
    //
    //   'link'     -> Flutterwave's own hosted checkout page. They pick
    //                 bank transfer there and Flutterwave shows them the
    //                 account number. Our page never displays bank details.
    //   'transfer' -> we create the account ourselves and print it inline.
    //
    // Default is 'link' because that is what the user asked for. Flipping
    // it is one environment variable, not a code change.
    //
    // 'link' depends on Flutterwave Dashboard -> Settings -> Business
    // Preferences -> Payment Methods -> Bank Transfer being ENABLED, and
    // "Enable Dashboard Payment Options" being UNTICKED. Without both, the
    // hosted page drops the method and the student sees an empty checkout.
    // -------------------------------------------------------------
    mode: process.env.FLW_CHECKOUT_MODE || 'link',

    /* Which methods the hosted page may offer.
     *
     * Google Pay is deliberately left out. Its fee is 3.8% against the 2% our
     * price already carries: on a ₦2,043.95 sale that is roughly ₦40 of our
     * margin, taken silently, per student. Cards are kept because a parent
     * paying for a child often has one; transfer stays first because it is
     * what the class will use and what every Nigerian bank supports.
     *
     * IMPORTANT: this only decides anything once "Enable Dashboard Payment
     * Options" is unchecked in the Flutterwave dashboard. While that global
     * switch is on, the dashboard list overrides this entirely — which is how
     * a checkout asking for banktransfer came back offering Google Pay. */
    paymentOptions: process.env.FLW_PAYMENT_OPTIONS || 'banktransfer',

    // How long a bank-transfer account stays valid. Flutterwave's own default
    // is 900s (15 minutes), which expires mid-transfer for a parent on another
    // bank. An hour is long enough to walk to an ATM.
    transferExpirySeconds: Number(process.env.FLW_TRANSFER_EXPIRY_SECONDS || 3600),

    feeRate: Number(process.env.FLW_FEE_RATE ?? 0.02),
    vatRate: Number(process.env.FLW_VAT_RATE ?? 0.075),
    passFees: (process.env.FLW_PASS_FEES ?? 'true') !== 'false',
  },
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'https://acquired-prep-ng.vercel.app',

  premiumPriceKobo: Number(process.env.PREMIUM_PRICE_KOBO || 200000), // ₦2,000
  premiumDays: Number(process.env.PREMIUM_DAYS || 365),

  /* ---------------------------------------------------------------- agent
   * The reseller programme ("agents"): ordinary people who sell Premium to
   * students. Two ways to earn, both worth the same ₦400 a sale on defaults:
   *
   *   1. Commission — share their link/code; when a student pays, the agent
   *      is credited after the payment settles (never before).
   *   2. Vouchers — buy Premium codes at the agent price and resell at face
   *      value; the margin is theirs immediately and nothing can claw it back.
   *
   * Rates are admin-editable at /admin (stored in settings, these are just the
   * defaults). Nothing here involves exam PINs — the programme sells Premium
   * only, deliberately, until PIN selling is designed properly. */
  agentCommissionKobo: Number(process.env.AGENT_COMMISSION_KOBO || 50000), // ₦500 per Premium sold
  agentVoucherPriceKobo: Number(process.env.AGENT_VOUCHER_PRICE_KOBO || 160000), // ₦1,600 (face ₦2,000)
  agentMinPayoutKobo: Number(process.env.AGENT_MIN_PAYOUT_KOBO || 100000), // ₦1,000

  /* Customer care — where unanswered complaints land so a human rectifies
   * them. The bot answers what it can; the rest is logged and emailed here. */
  supportInboxEmail: process.env.SUPPORT_INBOX_EMAIL || 'acquirededuconsult@gmail.com',

  // Exam PIN vending (WAEC / NECO / NABTEB / JAMB) — VTUAfrica
  //
  // Pins are PAID FOR UP FRONT from a prepaid reseller wallet, so the server
  // only ever vends after the customer's Flutterwave payment is verified. With no
  // key set the whole feature stays hidden, which is what we want until the
  // reseller account is funded.
  // which vendor is live: "vtuafrica" (default), "vtunaija" or "babspay"
  pinVendor: process.env.PIN_VENDOR || 'vtuafrica',
  babspayApiKey: process.env.BABSPAY_API_KEY || '',
  vtunaijaApiKey: process.env.VTUNAIJA_API_KEY || '',
  vtunaijaBaseUrl: process.env.VTUNAIJA_BASE_URL || 'https://vtunaija.com.ng/api',
  vtuApiKey: process.env.VTUAFRICA_API_KEY || '',
  vtuBaseUrl:
    process.env.VTUAFRICA_BASE_URL || 'https://vtuafrica.com.ng/portal/api',
  vtuSandbox: bool(process.env.VTUAFRICA_SANDBOX, true),
  // hard stop if the prepaid float drops below this (naira)
  vtuMinFloatNaira: Number(process.env.VTUAFRICA_MIN_FLOAT || 0),
  // markup applied on top of the seller's price, in naira
  pinMarkupNaira: Number(process.env.PIN_MARKUP_NAIRA || 0),

  // Sign in with Google. With these unset the button stays disabled and
  // nothing else changes.
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',

  // Notifications. All optional — with none set, nothing is sent and
  // nothing breaks.
  appName: process.env.APP_NAME || 'ACQUIRED PREP',
  smsApiKey: process.env.SMS_API_KEY || '',
  smsSender: process.env.SMS_SENDER || '',

  // WhatsApp Cloud API (only needed for the reference webhook)
  whatsappToken: process.env.WHATSAPP_TOKEN || '',
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'aceutme-verify',
  whatsappPinTemplate: process.env.WHATSAPP_PIN_TEMPLATE || '',
  whatsappWelcomeTemplate: process.env.WHATSAPP_WELCOME_TEMPLATE || '',
  whatsappTemplateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',

  // base URL of this API — lets the bot call its own payment/verify routes
  selfUrl: process.env.SELF_URL || 'http://localhost:' + (process.env.PORT || 3000),

  // Transactional email (Resend). Both optional: with neither set, the app
  // sends no mail and never fails because of it. See lib/mailer.js.
  mailApiKey: process.env.MAIL_API_KEY || '',
  mailFrom: process.env.MAIL_FROM || 'ACQUIRED PREP <hello@acquiredprep.com.ng>',
  // How long a password reset link stays usable.
  resetTokenMinutes: Number(process.env.RESET_TOKEN_MINUTES || 60),

  // how many days of inactivity before a streak dies
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  // per signed-in account
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 150),
  // per anonymous IP — a whole classroom shares one address
  rateLimitMaxAnon: Number(process.env.RATE_LIMIT_MAX_ANON || 1200),
};

config.isProduction = config.env === 'production';
config.subjectList = ['English', 'Mathematics', 'Biology', 'Physics'];

module.exports = config;
