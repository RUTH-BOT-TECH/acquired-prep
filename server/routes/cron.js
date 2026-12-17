'use strict';

/**
 * GET /cron/backup — the nightly database backup.
 *
 * Vercel Cron calls this once a day (vercel.json → crons) and authenticates
 * with `Authorization: Bearer ${CRON_SECRET}`. The job dumps both application
 * databases (Acquired Prep + Acquired School) and:
 *
 *   1. emails the gzipped JSON dumps to the owner's inbox — always, and
 *   2. uploads them into the owner's Google Drive "Acquired Backups" folder
 *      as soon as GDRIVE_REFRESH_TOKEN is configured.
 *
 * A backup problem must never take the site down: every step reports its
 * outcome in the JSON response instead of throwing.
 */
const express = require('express');
const zlib = require('zlib');
const crypto = require('crypto');
const { wrap, ApiError } = require('../middleware/error');
const { dumpDatabase } = require('../lib/dbBackup');
const mailer = require('../lib/mailer');

const router = express.Router();

const BACKUP_EMAIL = process.env.BACKUP_EMAIL || 'acquirededuconsult@gmail.com';

router.get(
  '/cron/backup',
  wrap(async (req, res) => {
    const secret = process.env.CRON_SECRET || '';
    if (!secret) throw new ApiError(503, 'backups are not configured');
    const auth = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (auth !== secret) throw new ApiError(401, 'wrong secret');

    const started = Date.now();
    const stamp = new Date().toISOString().slice(0, 10);
    const sources = [
      { name: 'prep', url: process.env.DATABASE_URL },
      { name: 'school', url: process.env.SCHOOL_DB_URL },
    ];

    const attachments = [];
    const summary = [];
    for (const s of sources) {
      if (!s.url) {
        summary.push({ db: s.name, skipped: 'no database url' });
        continue;
      }
      try {
        const dump = await dumpDatabase(s.url);
        const gz = zlib.gzipSync(JSON.stringify(dump.data));
        attachments.push({
          filename: `${s.name}-backup-${stamp}.json.gz`,
          content: gz.toString('base64'),
        });
        summary.push({ db: s.name, tables: dump.tables, rows: dump.rows, gzBytes: gz.length });
      } catch (err) {
        summary.push({ db: s.name, error: err.message });
      }
    }

    /* 1. Email — works from day one, no linking required. */
    let email = { ok: false, skipped: 'nothing to send' };
    if (attachments.length) {
      email = await mailer.send({
        to: BACKUP_EMAIL,
        subject: `Acquired backup ${stamp} — ${summary
          .map((s) => `${s.db}: ${s.rows != null ? s.rows + ' rows' : s.error || '—'}`)
          .join(' · ')}`,
        html:
          `<p>Automatic nightly backup for <b>${stamp}</b>.</p>` +
          `<pre>${JSON.stringify(summary, null, 2)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')}</pre>` +
          `<p>The attachments are gzipped JSON dumps of every database table. ` +
          `Keep them safe — they restore the whole system.</p>`,
        text: `Acquired backup ${stamp}: ${JSON.stringify(summary)}`,
        attachments,
      });
    }

    /* 2. Google Drive — switches on when GDRIVE_REFRESH_TOKEN exists. */
    let drive = { ok: false, skipped: 'not linked yet' };
    if (process.env.GDRIVE_REFRESH_TOKEN && attachments.length) {
      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: process.env.GDRIVE_CLIENT_ID || '',
            client_secret: process.env.GDRIVE_CLIENT_SECRET || '',
            refresh_token: process.env.GDRIVE_REFRESH_TOKEN,
            grant_type: 'refresh_token',
          }),
        }).then((r) => r.json());
        if (!tokenRes.access_token) throw new Error(tokenRes.error || 'no access token');

        const uploaded = [];
        for (const a of attachments) {
          const meta = {
            name: a.filename,
            parents: process.env.GDRIVE_FOLDER_ID ? [process.env.GDRIVE_FOLDER_ID] : undefined,
          };
          const boundary = 'acqbackup' + crypto.randomBytes(6).toString('hex');
          const body =
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
            `${JSON.stringify(meta)}\r\n` +
            `--${boundary}\r\nContent-Type: application/gzip\r\n` +
            `Content-Transfer-Encoding: base64\r\n\r\n${a.content}\r\n` +
            `--${boundary}--`;
          const up = await fetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${tokenRes.access_token}`,
                'Content-Type': `multipart/related; boundary=${boundary}`,
              },
              body,
            }
          );
          const txt = await up.text();
          if (!up.ok) throw new Error(`upload ${up.status} ${txt.slice(0, 160)}`);
          uploaded.push(a.filename);
        }
        drive = { ok: true, uploaded };
      } catch (err) {
        drive = { ok: false, error: err.message };
      }
    }

    res.json({ ok: true, stamp, summary, email, drive, ms: Date.now() - started });
  })
);

module.exports = router;
