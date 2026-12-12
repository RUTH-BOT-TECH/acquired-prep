'use strict';

/**
 * ACQUIRED PREP conversation engine — implements every flow in docs/WHATSAPP_FLOWS.md.
 *
 *   handleIncoming(phone, text) → { text }
 *
 * Works across all 25 UTME subjects, with English compulsory for everyone.
 * Scoring, streaks, premium and sessions all route through the same store
 * as the HTTP API, so nothing can drift.
 */
const config = require('../config');
const questions = require('./questions');
const scoring = require('./scoring');
const { getStore } = require('../store');
const { SUBJECTS } = require('./subjects');
const { normalisePhone, cleanName, cleanLetter, prettyPhone } = require('./utils');

/* ------------------------------------------------------------------ */
/* subject menus used by the bot                                       */
/* ------------------------------------------------------------------ */

const MENU_ORDER = [
  'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics',
  'Government', 'Geography', 'Literature in English', 'Commerce', 'Agricultural Science',
];

const EMoji = {
  Mathematics: '1️⃣', Physics: '2️⃣', Chemistry: '3️⃣', Biology: '4️⃣', Economics: '5️⃣',
  Government: '6️⃣', Geography: '7️⃣', 'Literature in English': '8️⃣', Commerce: '9️⃣',
  'Agricultural Science': '🔟',
};

const SUBJECT_PICKER =
  'Pick your 3 other subjects:\n\n' +
  MENU_ORDER.map((s, i) => `${EMoji[s]} ${s}`).join('\n') +
  '\n\n_(Reply with numbers e.g. 1 2 4)_';

const FULL_MENU = (() => {
  const lines = SUBJECTS.map((s, i) => `${i + 1}. ${s.name}`);
  return `*All 25 UTME Subjects*\n\n${lines.join('\n')}\n\nReply with a number or the subject name.`;
})();

const HELP_TEXT =
  '*ACQUIRED PREP Commands* 🎓\n' +
  '• *PRACTICE* — answer questions\n' +
  '• *1*–*25* — pick a subject\n' +
  '• *DAILY* — today\'s question\n' +
  '• *SCORE* — your stats\n' +
  '• *PROGRESS* — detailed report\n' +
  '• *TOP* — leaderboard\n' +
  '• *UPGRADE* — go premium (₦2,000)\n' +
  '• *SUBJECTS* — all 25 subjects\n' +
  '• *NEXT* — next question\n' +
  '• *STOP* — rest for now';

const PRAISE = [
  'You dey try! 🔥',
  "Sharp sharp! That's the JAMB spirit.",
  'Correct! Keep that energy 💪',
  'Na so! You are cooking.',
  'Well done — one more down.',
];

const NUM_WORDS = { 1: 'English', 2: 'Mathematics', 3: 'Biology', 4: 'Physics' };

/* ------------------------------------------------------------------ */
/* sessions                                                            */
/* ------------------------------------------------------------------ */

const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

function getSession(user) {
  const s = user.session || {};
  if (!s.updatedAt || Date.now() - s.updatedAt > SESSION_TTL_MS) return null;
  return s;
}

async function saveSession(user, patch) {
  user.session = { ...(getSession(user) || {}), ...patch, updatedAt: Date.now() };
  return (await getStore()).saveUser(user);
}

/* ------------------------------------------------------------------ */
/* message builders                                                    */
/* ------------------------------------------------------------------ */

const BAR = '━━━━━━━━━━━━━━━';

async function welcome(user) {
  if (!user.name) {
    return (
      '👋 Welcome to *ACQUIRED PREP!* 🎓\n' +
      'Your personal JAMB 2027 study partner!\n\n' +
      "I'll help you ACE your UTME with daily practice questions.\n\n" +
      "What's your name?"
    );
  }
  const exam = scoring.examCountdown();
  return (
    `Welcome back, *${user.name}*! 👋\n` +
    `🔥 Streak: ${scoring.isStreakAlive(user) ? user.streak : 0} days · ⭐ ${user.score} pts\n\n` +
    `Which subject today?\n\n${FULL_MENU}\n\n` +
    `⏳ JAMB 2027: *${exam.daysLeft} days* left 💪`
  );
}

function questionMessage(q) {
  const body =
    `🎯 *${q.subject}${q.year ? ` · JAMB ${q.year}` : ''}*\n\n` +
    `${q.question}\n\n` +
    Object.entries(q.options).map(([k, v]) => `*${k}.* ${v}`).join('\n');
  return `${body}\n\nReply *A, B, C or D* 👇`;
}

async function scoreCard(user) {
  const store = await getStore();
  const stats = await store.statsFor(user.phone);
  const exam = scoring.examCountdown();
  const streak = scoring.isStreakAlive(user) ? user.streak : 0;
  const practised = Object.keys(stats.bySubject);

  return (
    '📊 *Your ACQUIRED PREP Stats*\n' +
    `${BAR}\n` +
    `✅ Correct Answers: ${stats.correct}\n` +
    `❌ Wrong Answers: ${stats.wrong}\n` +
    `🎯 Accuracy: ${stats.accuracy}%\n` +
    `🔥 Daily Streak: ${streak} day${streak === 1 ? '' : 's'}\n` +
    `📚 Subjects Practiced: ${practised.length}\n` +
    `⏳ Days to JAMB: ${exam.daysLeft} days left\n` +
    `${BAR}\n` +
    "Keep pushing! You've got this! 🚀"
  );
}

async function progressText(user) {
  const store = await getStore();
  const stats = await store.statsFor(user.phone);
  const { rank, totalPlayers } = await store.rankOf(user.phone);
  const exam = scoring.examCountdown();
  const rows = Object.entries(stats.bySubject)
    .map(([subject, s]) => ({ subject, ...s, accuracy: s.answered ? Math.round((s.correct / s.answered) * 100) : 0 }))
    .sort((a, b) => b.answered - a.answered);

  const lines = [
    '📈 *Your ACQUIRED PREP Progress Report*',
    BAR,
    `👤 ${user.name || 'Student'}`,
    `✅ Correct: ${stats.correct}   ❌ Wrong: ${stats.wrong}`,
    `🎯 Accuracy: ${stats.accuracy}%`,
    `🔥 Streak: ${scoring.isStreakAlive(user) ? user.streak : 0} days`,
    BAR,
  ];
  if (rows.length) {
    lines.push('*By subject:*');
    for (const r of rows) {
      const filled = Math.round(r.accuracy / 20);
      lines.push(`${r.subject}: ${'█'.repeat(filled)}${'░'.repeat(5 - filled)} ${r.accuracy}% (${r.answered} done)`);
    }
    lines.push(BAR);
  } else {
    lines.push('No questions answered yet — reply *PRACTICE* to start!');
    lines.push(BAR);
  }
  if (rank) lines.push(`🏅 Rank: #${rank} of ${totalPlayers}`);
  lines.push(`⏳ JAMB 2027: ${exam.daysLeft} days left`);
  lines.push("Keep pushing! You've got this! 🚀");
  return lines.join('\n');
}

async function leaderboardText(phone) {
  const store = await getStore();
  const top = await store.leaderboard(10);
  const { rank } = await store.rankOf(phone);
  const lines = ['🏆 *ACQUIRED PREP Leaderboard*', BAR];
  if (!top.length) {
    lines.push('Nobody has scored yet. Be the first! 🚀');
  } else {
    const medals = ['🥇', '🥈', '🥉'];
    top.forEach((u, i) => {
      lines.push(`${medals[i] || `${i + 1}.`} ${u.name || 'Anonymous'} — ${u.score} pts${u.streak > 1 ? ` 🔥${u.streak}` : ''}`);
    });
  }
  lines.push(BAR);
  lines.push(rank ? `Your rank: #${rank} 💪` : 'Your rank: unranked — answer a question to join! 💪');
  return lines.join('\n');
}

async function sendNextQuestion(user, subject) {
  const store = await getStore();
  const seen = await store.recentQuestionIds(user.phone, 80);
  const q = questions.randomUnseen(subject, seen) || questions.randomQuestion(subject);
  if (!q) return `No questions for *${subject}* yet — try another subject (reply *SUBJECTS*).`;
  await saveSession(user, { subject, questionId: q.id, stage: 'answering' });
  return questionMessage(q);
}

async function gradeAnswer(user, letter) {
  const session = getSession(user);
  const q = session?.questionId ? questions.getById(session.questionId) : null;
  if (!q) return 'That question expired 😅 Reply *NEXT* for a fresh one.';

  const store = await getStore();
  const today = scoring.lagosDate();
  const correct = letter === q.answer;

  const premium = scoring.isPremium(user, today);
  const answeredToday = await store.countAnswersToday(user.phone, today);
  if (!premium && answeredToday >= config.freeQuestionsPerDay) {
    return (
      `You've hit today's free limit of *${config.freeQuestionsPerDay} questions*. 🎯\n\n` +
      'Go *Premium* for ₦2,000/year:\n✅ Unlimited questions\n✅ All 25 subjects\n✅ Full explanations\n\n' +
      'Reply *UPGRADE* for your payment link, or come back tomorrow!'
    );
  }

  scoring.applyStreak(user, today);
  const points = scoring.pointsForAnswer({ correct, streak: user.streak });
  user.score = Number(user.score || 0) + points;
  if (!user.subjects) user.subjects = [];
  if (!user.subjects.includes(q.subject)) user.subjects = [...user.subjects, q.subject];
  await saveSession(user, { stage: 'reviewing' });

  await store.addAnswer({
    phone: user.phone, subject: q.subject, question_id: q.id, year: q.year,
    user_answer: letter, correct, points, answered_on: today,
  });

  const name = user.name ? ` ${user.name}` : '';
  const footer = 'Type *NEXT* to continue or *STOP* to rest';

  if (correct) {
    return (
      `✅ *Correct!* 🔥 Well done${name}! ${PRAISE[Math.floor(Math.random() * PRAISE.length)]}\n\n` +
      `+${points} pts · 🔥 ${user.streak} day streak · Total: ${user.score} pts\n\n` +
      `_${q.explanation || 'Keep practising questions like this.'}_\n\n` +
      footer
    );
  }
  return (
    `❌ *Oops!* The answer is *${q.answer}. ${q.options[q.answer]}*\n\n` +
    `Here's why 👇\n${q.explanation || `The correct answer is ${q.answer} — ${q.options[q.answer]}.`}\n\n` +
    `${points ? `+${points} pts · ` : ''}🔥 ${user.streak} day streak\n\n` +
    `No wahala — mistakes are how you learn. ${footer}`
  );
}

async function upgradeText(user) {
  const today = scoring.lagosDate();
  if (scoring.isPremium(user, today)) {
    return (
      `⭐ You're already an *ACQUIRED PREP Premium* member!\nValid until: *${user.premium_until}*\n\n` +
      'All 25 subjects, unlimited questions. Go and scatter JAMB! 🔥'
    );
  }
  const payment = await createPremiumLink(user.phone);
  return (
    '⭐ *Go Premium for ₦2,000 only!*\n' +
    `${BAR}\n` +
    '✅ Unlimited questions\n' +
    '✅ All 25 subjects unlocked\n' +
    '✅ Simple-English explanations on every question\n' +
    '✅ Full JAMB mock exam simulation\n' +
    '✅ Detailed progress report\n' +
    `${BAR}\n` +
    (payment.url
      ? `Pay here 👇\n${payment.url}\n\nAfter paying, send *PAID ${payment.reference}* to activate!`
      : 'Payment link coming shortly — reply *UPGRADE* again in a few minutes.')
  );
}

async function createPremiumLink(phone) {
  try {
    const resp = await fetch(`${config.selfUrl}/payment/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const json = await resp.json();
    if (json.ok) return { url: json.authorization_url, reference: json.reference };
  } catch { /* offline → fall through */ }
  return { url: null, reference: null };
}

/** Resolve "3" / "chemistry" / "1 2 4" into canonical subject names. */
function parseSubjectInput(text) {
  const lower = text.toLowerCase().trim();

  // multi-select during onboarding: "1 2 4" or "1,2,4"
  const nums = lower.match(/\d{1,2}/g);
  if (nums && nums.length && /^[\d\s,+.]+$/.test(lower)) {
    const picked = [];
    for (const n of nums) {
      const idx = Number(n);
      if (idx >= 1 && idx <= 10) picked.push(MENU_ORDER[idx - 1]);
      else if (idx >= 1 && idx <= 25) picked.push(SUBJECTS[idx - 1].name);
    }
    return [...new Set(picked)];
  }

  // full 25-subject registry by index
  if (/^\d{1,2}$/.test(lower)) {
    const idx = Number(lower);
    if (idx >= 1 && idx <= SUBJECTS.length) {
      // 1–10 in the onboarding menu map to MENU_ORDER, 11–25 map to registry
      return [idx <= 10 ? MENU_ORDER[idx - 1] : SUBJECTS[idx - 1].name];
    }
  }

  const canonical = questions.normaliseSubject(lower);
  return canonical ? [canonical] : [];
}

/* ------------------------------------------------------------------ */
/* main router                                                         */
/* ------------------------------------------------------------------ */

async function handleIncoming(rawPhone, rawText) {
  let phone;
  try {
    phone = normalisePhone(rawPhone);
  } catch {
    return { text: 'Ehen! That number looks wrong. Try again later.' };
  }

  const store = await getStore();
  let user = await store.getUser(phone);
  if (!user) {
    user = await store.saveUser({
      phone, name: null, score: 0, streak: 0, longest_streak: 0,
      last_answer_date: null, subjects: [], premium_until: null,
      is_banned: false, session: {}, created_at: new Date().toISOString(),
    });
  }
  if (user.is_banned) return { text: 'This account has been suspended. Contact support.' };

  const text = String(rawText || '').trim();
  const lower = text.toLowerCase().replace(/[.!?]+$/, '');
  const exam = scoring.examCountdown();

  /* ---------- onboarding: name ---------- */
  const greeting = ['hi', 'hello', 'hey', 'start', 'hola', 'good morning', 'good afternoon', 'good evening', ''];
  if (greeting.includes(lower)) return { text: await welcome(user) };

  if (!user.name) {
    if (lower.startsWith('my name is ')) {
      const n = cleanName(text.slice(11));
      if (n) {
        user.name = n;
        await store.saveUser(user);
        return {
          text: `Great *${n}*! 💪\n\nNow pick your subjects.\n\n*Use of English is automatic for everyone.*\n\n${SUBJECT_PICKER}`,
        };
      }
    }
    // ignore command words while waiting for a name
    const isCommand = ['menu', 'help', 'subjects', 'score', 'top', 'premium', 'upgrade', 'daily', 'practice'].includes(lower);
    if (!isCommand) {
      const n = cleanName(text);
      if (n && n.length >= 2 && n.length <= 60 && !/^\d+$/.test(n)) {
        user.name = n;
        await store.saveUser(user);
        return {
          text: `Great *${n}*! 💪\n\nNow pick your subjects.\n\n*Use of English is automatic for everyone.*\n\n${SUBJECT_PICKER}`,
        };
      }
    }
  }

  /* ---------- global commands ---------- */
  if (['menu', 'help', 'commands', '?', 'info'].includes(lower)) return { text: HELP_TEXT };
  if (['subjects', 'all subjects', 'subject list'].includes(lower)) return { text: FULL_MENU };

  if (['score', 'stats', 'my score', 'mystats'].includes(lower)) return { text: await scoreCard(user) };

  if (['progress', 'progress report', 'report', 'analysis'].includes(lower)) {
    return { text: await progressText(user) };
  }

  if (['top', 'leaderboard', 'rank', 'ranking'].includes(lower)) return { text: await leaderboardText(phone) };

  if (['premium', 'upgrade', 'pay', 'subscribe', 'payment'].includes(lower)) return { text: await upgradeText(user) };

  if (lower.startsWith('paid ') || lower.startsWith('verify ')) {
    const ref = text.split(/\s+/).pop();
    if (!ref || ref.length < 6) return { text: 'Send *PAID <your payment reference>* so I can confirm it.' };
    try {
      const resp = await fetch(`${config.selfUrl}/payment/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, reference: ref }),
      });
      const json = await resp.json();
      if (json.ok && json.paid) {
        return { text: `✅ Payment confirmed! You're now *Premium* until ${json.premiumUntil}.\nUnlimited practice unlocked 🔥` };
      }
      return { text: 'I could not confirm that reference yet. If you just paid, give it a minute and send it again.' };
    } catch {
      return { text: 'Could not reach the payment service. Try again shortly.' };
    }
  }

  if (['next', 'n', 'more', 'continue', 'next question'].includes(lower)) {
    const subject = getSession(user)?.subject || (user.subjects && user.subjects[0]) || 'English';
    return { text: await sendNextQuestion(user, subject) };
  }

  if (['stop', 'end', 'quit', 'bye', 'goodbye', 'rest'].includes(lower)) {
    await saveSession(user, { stage: 'idle', questionId: null });
    return {
      text:
        `Session ended, ${user.name || 'champ'}. 👋\n` +
        `You have *${user.score} points* so far.\n\n` +
        `JAMB 2027 is in *${exam.daysLeft} days* — come back tomorrow to keep your streak alive! 🔥\n\n` +
        'Send *PRACTICE* anytime to continue.',
    };
  }

  if (['daily', 'daily question', 'question of the day', 'today'].includes(lower)) {
    const subject = getSession(user)?.subject || (user.subjects && user.subjects[0]) || 'Biology';
    const q = questions.dailyQuestion(subject, scoring.lagosDate());
    if (!q) return { text: 'No daily question ready yet — try *PRACTICE* instead.' };
    await saveSession(user, { subject: q.subject, questionId: q.id, stage: 'answering' });
    return {
      text:
        `Good morning${user.name ? ' ' + user.name : ''}! ☀️\n` +
        'Time to grind for JAMB 2027! 💪\n\n' +
        `Here is your *${q.subject}* question for today:\n\n` +
        questionMessage(q),
    };
  }

  if (['practice', 'practise', 'quiz', 'question', 'q'].includes(lower)) {
    const subject = getSession(user)?.subject || (user.subjects && user.subjects[0]) || null;
    if (subject) return { text: await sendNextQuestion(user, subject) };
    return { text: 'Which subject?\n\n' + FULL_MENU };
  }

  /* ---------- answering A–D ---------- */
  const letter = cleanLetter(lower);
  if (letter) {
    if (getSession(user)?.questionId) return { text: await gradeAnswer(user, letter) };
    return { text: "You haven't picked a question yet 😊 Reply a number 1–25 to choose a subject." };
  }

  /* ---------- subject selection ---------- */
  const picks = parseSubjectInput(text);
  if (picks.length) {
    if (picks.length > 1) {
      // onboarding multi-pick → save and start
      user.subjects = [...new Set([...(user.subjects || []), 'English', ...picks])].slice(0, 5);
      await store.saveUser(user);
      return {
        text:
          `Locked in! ✅ Your subjects:\n• English (compulsory)\n` +
          picks.map((p) => `• ${p}`).join('\n') +
          `\n\nLet's start with *${picks[0]}* 👇\n\n` +
          (await sendNextQuestion(user, picks[0])),
      };
    }
    return { text: await sendNextQuestion(user, picks[0]) };
  }

  /* ---------- fallback ---------- */
  return {
    text:
      "I didn't catch that. 🤔\n\n" +
      'Reply a *number 1–25* to pick a subject, a letter *A–D* to answer, or *MENU* for all commands.\n\n' +
      `_JAMB 2027 is in ${exam.daysLeft} days — let's go!_`,
  };
}

/* ------------------------------------------------------------------ */
/* WhatsApp Cloud API sender                                           */
/* ------------------------------------------------------------------ */

async function sendText(to, body) {
  if (!config.whatsappToken || !config.whatsappPhoneNumberId) {
    console.log(`[bot→${to}] ${body.slice(0, 120)}… (WhatsApp not configured)`);
    return { simulated: true };
  }
  const resp = await fetch(
    `https://graph.facebook.com/v21.0/${config.whatsappPhoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.whatsappToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: body.slice(0, 4096), preview_url: false },
      }),
    }
  );
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`WhatsApp send failed: ${resp.status} ${err.slice(0, 200)}`);
  }
  return resp.json();
}

module.exports = {
  handleIncoming, sendText, scoreCard, progressText, leaderboardText,
  HELP_TEXT, FULL_MENU, SUBJECT_PICKER, MENU_ORDER,
};
