import { type ReactNode } from "react";
import { Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { ORG } from "@/data/site";

/**
 * Privacy Policy and Terms of Service.
 *
 * These are not decoration. Google requires a reachable privacy policy on the
 * same domain before an OAuth consent screen can be published, and both links
 * already sit on the signup form — which meant every new student was clicking
 * into a 404. The wording below describes what the code actually does: which
 * fields are stored, who they are handed to, and how long a session lives.
 *
 * If the behaviour changes, this text has to change with it.
 */

const UPDATED = "12 December 2026";

function Page({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <PublicShell>
      <div className="mx-auto max-w-[820px] px-5 pb-20 pt-4 sm:px-8">
        <span className="num text-[11px] uppercase tracking-[0.14em] text-electric">Legal</span>
        <h1 className="display mt-2 text-[clamp(1.75rem,5vw,2.6rem)] font-semibold leading-tight">
          {title}
        </h1>
        <p className="mt-3 max-w-[62ch] text-[14.5px] leading-relaxed text-muted">{intro}</p>
        <p className="mt-2 text-[12px] text-muted">Last updated {UPDATED}</p>

        <div className="mt-9 space-y-8 text-[14.5px] leading-relaxed text-text">{children}</div>

        <div className="mt-10 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-electric" />
            <h2 className="text-[14px] font-semibold">Questions, or want your data removed?</h2>
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
            Write to {ORG.parent} and we will action it. Account deletion removes your profile,
            practice history and PIN records.
          </p>
          <ul className="mt-3 space-y-1.5 text-[13.5px]">
            <li className="flex items-start gap-2">
              <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <a href={`mailto:${ORG.email}`} className="text-electric hover:underline">
                {ORG.email}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <span>{ORG.phone}</span>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <span>{ORG.address}</span>
            </li>
          </ul>
        </div>
      </div>
    </PublicShell>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h2 className="display text-[17px] font-semibold sm:text-[18px]">{children}</h2>;
}

function P({ children }: { children: ReactNode }) {
  return <p className="mt-2.5 text-[14px] leading-relaxed text-muted">{children}</p>;
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-2.5 space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-muted">
          <span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-electric" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function PrivacyPolicy() {
  return (
    <Page
      title="Privacy Policy"
      intro="ACQUIRED PREP is a study and exam-preparation service run by Acquired Edu Consult. This page explains, in plain language, what we collect when you use it, why we need it, and who else sees it."
    >
      <section>
        <H>What we collect</H>
        <P>Only what the service needs to work:</P>
        <List
          items={[
            <>
              <b className="text-text">Name, phone number and (optionally) email.</b> Your phone
              identifies your account, receives exam PINs by WhatsApp where possible, and lets you
              recover access.
            </>,
            <>
              <b className="text-text">Password.</b> Stored as a one-way hash. Nobody at Acquired
              Edu Consult can read it.
            </>,
            <>
              <b className="text-text">Practice activity.</b> Answers you submit, scores, timings,
              streaks and mock results — this is what makes progress tracking and the leaderboard
              work.
            </>,
            <>
              <b className="text-text">Pin orders.</b> Which exam PIN you bought, when, and the
              reference returned by our PIN supplier, so we can resolve delivery problems.
            </>,
          ]}
        />
        <P>
          We do not ask for your date of birth, home address, BVN, bank card details, JAMB
          registration number or your JAMB profile code. We do not buy data about you from anyone
          else.
        </P>
      </section>

      <section>
        <H>Signing in with Google</H>
        <P>
          If you use the “Continue with Google” button, Google tells us your name, email address and
          a stable account identifier, and confirms the email is verified. We never receive your
          Google password. We use that email to create or find your ACQUIRED PREP account, and we
          then ask for a phone number once because the rest of the service is built around it. You
          can keep using a phone number and password instead if you prefer.
        </P>
      </section>

      <section>
        <H>Who else sees your information</H>
        <P>We keep the list short and specific:</P>
        <List
          items={[
            <>
              <b className="text-text">Vtunaija</b> — our exam-PIN supplier. When you buy a PIN we
              send only the exam type and the quantity. We do not send them your name, phone or
              email.
            </>,
            <>
              <b className="text-text">Flutterwave</b> — our payment processor. We accept bank
              transfers only, so no card details are collected at all. Flutterwave sees the amount
              and a reference, and settles the money into our account.
            </>,
            <>
              <b className="text-text">WhatsApp / SMS providers</b> — to deliver your PIN and
              welcome message, we pass on your phone number.
            </>,
            <>
              <b className="text-text">Supabase and Vercel</b> — our database and hosting providers,
              who store the data described above on our behalf.
            </>,
            <>
              <b className="text-text">Google</b> — only if you choose to sign in with Google, and
              only to verify that identity.
            </>,
          ]}
        />
        <P>
          We do not sell your data, we do not share it with advertisers, and we do not post or
          message anyone on your behalf.
        </P>
      </section>

      <section>
        <H>Where it is stored and for how long</H>
        <P>
          Your account data lives in a managed PostgreSQL database (Supabase) and the application
          runs on Vercel. Sign-in sessions expire automatically and are not kept indefinitely.
          Practice records are kept for as long as your account exists so your history and streaks
          stay intact. Ask us to delete your account and we remove your profile, practice history
          and PIN records.
        </P>
      </section>

      <section>
        <H>People under 18</H>
        <P>
          Most people preparing for JAMB, WAEC and NECO are under 18, so we designed for that: we
          collect the minimum, we run no advertising, and we do not build behavioural profiles for
          marketing. If you are under 13, please use the service with a parent or guardian.
        </P>
      </section>

      <section>
        <H>Your rights</H>
        <P>
          You can ask us to show you what we hold, correct it, or delete it. Write to{" "}
          {ORG.email} and we will respond. If you signed up with Google you can still set a
          password and sign in without Google at any time.
        </P>
      </section>

      <section>
        <H>Changes to this policy</H>
        <P>
          If we change how the service handles data, this page changes with it and the date at the
          top moves. Continuing to use ACQUIRED PREP after a change means you accept the updated
          policy.
        </P>
      </section>
    </Page>
  );
}

export function TermsOfService() {
  return (
    <Page
      title="Terms of Service"
      intro="These terms cover your use of ACQUIRED PREP, the practice platform and the exam PIN service operated by Acquired Edu Consult. By creating an account you accept them."
    >
      <section>
        <H>Your account</H>
        <P>
          Give accurate details and keep your password private. You are responsible for activity on
          your account. One account per person — shared or resold accounts may be suspended. Tell us
          immediately if you think someone else has access.
        </P>
      </section>

      <section>
        <H>Practice questions and results</H>
        <P>
          Our question bank draws on past-examination material and original explanations. We work to
          keep it accurate, but we do not guarantee that any question, answer or explanation matches
          an official marking scheme, and past questions are not a prediction of what will appear in
          your exam. Scores you see here are practice indicators, not official results.
        </P>
      </section>

      <section>
        <H>Exam PINs</H>
        <P>
          PINs are supplied through Vtunaija, a third-party vendor, and are subject to that
          vendor&apos;s availability.
        </P>
        <List
          items={[
            <>
              We never charge above the approved price for a PIN. The price you see at checkout is
              the price you pay.
            </>,
            <>
              A PIN, once delivered, is like a used scratch card — it cannot be returned. If a PIN
              arrives invalid or already used, contact us with your reference and we will query the
              vendor or replace it.
            </>,
            <>
              Payments are taken by Flutterwave by bank transfer. We do not collect or store any card
              details, because no card is ever asked for.
            </>,
            <>
              PINs are sold for the exam session they are named for and may not be valid
              indefinitely.
            </>,
          ]}
        />
      </section>

      <section>
        <H>Acceptable use</H>
        <P>
          Use ACQUIRED PREP to study. Do not scrape or copy the question bank, attempt to break or
          overload the service, resell access or PINs, or use the platform to cheat in a live
          examination. We may suspend accounts that do.
        </P>
      </section>

      <section>
        <H>Availability</H>
        <P>
          We aim to keep the service running, but it depends on third parties — hosting, database,
          PIN vendor, payment processor and messaging. We may take it down briefly for maintenance,
          and we are not liable for losses caused by an outage, a missed exam date or a vendor
          failure. Your statutory rights are not affected.
        </P>
      </section>

      <section>
        <H>Content and ownership</H>
        <P>
          The ACQUIRED PREP name, design and question bank belong to Acquired Edu Consult. You may
          use the material for your own study; you may not republish it commercially.
        </P>
      </section>

      <section>
        <H>Ending your use</H>
        <P>
          You can stop using the service at any time and ask us to delete your account. We may
          suspend or close an account that breaches these terms, and where money is involved we will
          settle any undisputed balance first.
        </P>
      </section>

      <section>
        <H>Governing law</H>
        <P>
          These terms are governed by the laws of the Federal Republic of Nigeria, and disputes fall
          to the courts of Anambra State.
        </P>
      </section>
    </Page>
  );
}
