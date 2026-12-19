'use strict';

/**
 * LiveKit voice-room plumbing — access tokens + server-side moderation calls.
 *
 * Tokens are plain HS256 JWTs (LiveKit's documented scheme), so no SDK is
 * needed on the server: the browser uses livekit-client, the server only
 * signs tokens and calls the RoomService twirp API for moderation.
 *
 * Config comes from LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET.
 * With nothing configured the routes report "voice is not configured yet"
 * instead of failing — the question board must work regardless.
 */
const crypto = require('node:crypto');

function livekitConfig() {
  return {
    url: String(process.env.LIVEKIT_URL || '').trim(),
    apiKey: String(process.env.LIVEKIT_API_KEY || '').trim(),
    apiSecret: String(process.env.LIVEKIT_API_SECRET || '').trim(),
  };
}

function configured() {
  const { url, apiKey, apiSecret } = livekitConfig();
  return Boolean(url && apiKey && apiSecret);
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

/**
 * Sign a LiveKit access token.
 * video grants reference: https://docs.livekit.io/home/get-started/authentication/
 *   roomJoin, room, canPublish, canSubscribe, canPublishData, roomAdmin, roomList
 */
function signToken({ identity, name = '', room, canPublish = true, admin = false, ttlSeconds = 60 * 60 * 6 }) {
  const { url, apiKey, apiSecret } = livekitConfig();
  if (!configured()) {
    throw new Error('LiveKit is not configured (LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET)');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const grants = admin
    ? { roomList: true, roomCreate: true, roomAdmin: true, roomJoin: true, canPublish: true, canSubscribe: true }
    : {
        roomJoin: true,
        room,
        canPublish: Boolean(canPublish),
        canSubscribe: true,
        canPublishData: false,
        roomAdmin: false,
      };
  const payload = b64url(
    JSON.stringify({
      iss: apiKey,
      sub: identity,
      name,
      nbf: nowSec - 10,
      exp: nowSec + ttlSeconds,
      video: grants,
    })
  );
  const sig = crypto.createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest('base64url');
  return {
    token: `${header}.${payload}.${sig}`,
    url: url.startsWith('wss://') ? `https://${url.slice('wss://'.length)}` : url,
  };
}

function serverToken() {
  // A room-unrestricted admin identity, for RoomService calls.
  return signToken({ identity: `server-${crypto.randomBytes(4).toString('hex')}`, room: undefined, admin: true, ttlSeconds: 120 });
}

async function twirp(method, body) {
  const { token, url } = serverToken();
  const res = await fetch(`${url}/twirp/livekit.RoomService/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LiveKit ${method} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return res.json();
}

/** Drop a participant from a room right now (moderation). */
function removeParticipant(room, identity) {
  return twirp('RemoveParticipant', { room, identity });
}

/** End a broadcast room and disconnect all participants. */
function deleteRoom(room) {
  return twirp('DeleteRoom', { room });
}

/** Live occupancy for the room list (empty when LiveKit is idle). */
async function listRooms() {
  const out = await twirp('ListRooms', {});
  return out.rooms || [];
}

/** Who is actually in this room right now — the authoritative headcount. */
async function listParticipants(room) {
  const out = await twirp('ListParticipants', { room });
  return out.participants || [];
}

module.exports = { configured, signToken, removeParticipant, deleteRoom, listRooms, listParticipants };
