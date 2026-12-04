// Cloud Functions for every app in this project. Naming: <app><Action>.
// Secrets (one Claude API key per app) live in Secret Manager; limits are deploy-time settings.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten, onDocumentCreated, onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineInt, defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import { claudeAsk, firestoreMeter, publicError, utcDay } from './src/ai.js';
import { UserFacingError } from './src/errors.js';
import { handleCheckLabel, handleGenerateRecipe } from './src/pantry.js';
import { handleMatchFilms } from './src/movi-match.js';
import { onActivityDeleted, onCommentWritten, onFollowWritten, onLikeWritten, onRecCreated } from './src/movi-social.js';
import { rebuildStats } from './src/movi-stats.js';
import { deleteMyData } from './src/account.js';
import { handleReadMenu, handleShareSession } from './src/palette.js';
import { handleSuggest, handleAdmin, firestoreGeoStore } from './src/geo.js';

initializeApp();
const db = getFirestore();
const REGION = 'us-central1';
const EMULATOR = process.env.FUNCTIONS_EMULATOR === 'true';

const PANTRY_ANTHROPIC_KEY = defineSecret('PANTRY_ANTHROPIC_KEY');
const MOVI_ANTHROPIC_KEY = defineSecret('MOVI_ANTHROPIC_KEY');
const PANTRY_DAILY_PER_USER = defineInt('PANTRY_DAILY_PER_USER', { default: 8, description: 'The Pantry: AI requests each person may make per day' });
const PANTRY_DAILY_TOTAL = defineInt('PANTRY_DAILY_TOTAL', { default: 100, description: 'The Pantry: AI requests for everyone per day (the spending cap)' });
const MOVI_DAILY_PER_USER = defineInt('MOVI_DAILY_PER_USER', { default: 15, description: 'Movi: AI title-matching requests each person may make per day' });
const PALETTE_ANTHROPIC_KEY = defineSecret('PALETTE_ANTHROPIC_KEY');
const PALETTE_DAILY_PER_USER = defineInt('PALETTE_DAILY_PER_USER', { default: 10, description: 'MyPalette: menu readings each person may make per day' });
const PALETTE_DAILY_TOTAL = defineInt('PALETTE_DAILY_TOTAL', { default: 150, description: 'MyPalette: menu readings for everyone per day (the spending cap)' });
const GEO_SUGGEST_PER_IP = defineInt('GEO_SUGGEST_PER_IP', { default: 6, description: 'GeoHistory: suggestions each network address may send per day' });
const GEO_SUGGEST_TOTAL = defineInt('GEO_SUGGEST_TOTAL', { default: 300, description: 'GeoHistory: suggestions from everyone per day' });
const MOVI_DAILY_TOTAL = defineInt('MOVI_DAILY_TOTAL', { default: 200, description: 'Movi: AI requests for everyone per day (the spending cap)' });

// Only pages on these addresses may call the functions, and (outside the emulator) only with a
// valid App Check token, which proves the request came from the real site and not a script.
const CORS = [/^https:\/\/ngcoding10\.github\.io$/, /^https:\/\/ascoding11\.github\.io$/, /^https:\/\/(www\.)?ascoding11\.com$/, /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];
const callable = { region: REGION, cors: CORS, enforceAppCheck: !EMULATOR, maxInstances: 5, concurrency: 20 };
const ai = (secret) => ({ ...callable, secrets: [secret], timeoutSeconds: 120, memory: '512MiB' });

const meter = firestoreMeter(db, FieldValue);
// GeoHistory's store also keeps the server-only salt (config/geo_salt) used to hash network addresses.
const geoStore = firestoreGeoStore(db, FieldValue);
// The caller's address, for the per-address caps of the functions that work signed out: the last
// X-Forwarded-For entry is the one Google's front end added (earlier ones, and req.ip with 'trust proxy',
// can be typed by the caller); it is only ever hashed with a secret salt and the day, never stored.
const callerIp = (raw) => String(raw?.headers?.['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean).at(-1) || raw?.ip || '';
// In the emulator, with no real key, the model is replaced by a canned answer (tests only).
const asker = (secret, app) => (EMULATOR && process.env.FAKE_AI === '1')
  ? async ({ schema }) => (await import('./test/fake-model.js')).fakeAnswer(schema, app)
  : claudeAsk({ apiKey: secret.value(), log: (usage) => logger.info('anthropic usage', { app, ...usage }) });

async function run(name, fn, fallback = null) {
  try {
    return await fn();
  } catch (e) {
    const { code, message } = fallback && !(e instanceof UserFacingError) ? { code: 'internal', message: fallback } : publicError(e);
    if (!(e instanceof UserFacingError)) logger.error(`${name} failed`, { status: e?.status, message: e?.message });
    throw new HttpsError(code, message);
  }
}

// ───────── The Pantry ─────────
const pantryDeps = () => ({ ask: asker(PANTRY_ANTHROPIC_KEY, 'pantry'), meter, limits: { perUser: PANTRY_DAILY_PER_USER.value(), total: PANTRY_DAILY_TOTAL.value() } });
export const pantryGenerateRecipe = onCall(ai(PANTRY_ANTHROPIC_KEY), (req) => run('pantryGenerateRecipe', () => handleGenerateRecipe(req.auth?.uid, req.data, pantryDeps())));
export const pantryCheckLabel = onCall(ai(PANTRY_ANTHROPIC_KEY), (req) => run('pantryCheckLabel', () => handleCheckLabel(req.auth?.uid, req.data, pantryDeps())));

// ───────── Movi ─────────
const moviDeps = () => ({ ask: asker(MOVI_ANTHROPIC_KEY, 'movi'), meter, limits: { perUser: MOVI_DAILY_PER_USER.value(), total: MOVI_DAILY_TOTAL.value() } });
export const moviMatchFilms = onCall(ai(MOVI_ANTHROPIC_KEY), (req) => run('moviMatchFilms', () => handleMatchFilms(req.auth?.uid, req.data, moviDeps())));

// ───────── MyPalette ─────────
// Reading a menu can take a while (a long menu is many dishes to explain), so it gets more time.
const paletteDeps = () => ({ ask: asker(PALETTE_ANTHROPIC_KEY, 'palette'), meter, limits: { perUser: PALETTE_DAILY_PER_USER.value(), total: PALETTE_DAILY_TOTAL.value() } });
export const paletteReadMenu = onCall({ ...ai(PALETTE_ANTHROPIC_KEY), timeoutSeconds: 300 }, (req) => run('paletteReadMenu', () => handleReadMenu(req.auth?.uid, req.data, paletteDeps())));
// Anonymous training sessions, only from people who ticked the consent box. Works signed out too;
// App Check plus a per-address daily cap keep scripts out. No AI, no secret.
export const paletteShareSession = onCall({ ...callable, timeoutSeconds: 30 }, (req) => run('paletteShareSession', () => handleShareSession(req.auth?.uid, callerIp(req.rawRequest), req.data, { db, meter, FieldValue, day: utcDay(), salt: () => geoStore.salt() })));

const trigger = (document) => ({ document, region: REGION, maxInstances: 5 });
const ev = (e) => ({ before: e.data?.before?.data?.() ?? undefined, after: (e.data?.after ?? e.data)?.data?.() ?? undefined, id: Object.values(e.params)[0], now: new Date(e.time) });
export const moviOnLike = onDocumentWritten(trigger('movi_likes/{id}'), (e) => onLikeWritten(db, { ...ev(e), before: e.data.before.data(), after: e.data.after.data() }));
export const moviOnComment = onDocumentWritten(trigger('movi_comments/{id}'), (e) => onCommentWritten(db, { ...ev(e), before: e.data.before.data(), after: e.data.after.data() }));
export const moviOnFollow = onDocumentWritten(trigger('movi_follows/{id}'), (e) => onFollowWritten(db, { ...ev(e), after: e.data.after.data() }));
export const moviOnRec = onDocumentCreated(trigger('movi_recs/{id}'), (e) => onRecCreated(db, { after: e.data.data(), id: e.params.id, now: new Date(e.time) }));
export const moviOnActivityDeleted = onDocumentDeleted(trigger('movi_activities/{id}'), (e) => onActivityDeleted(db, { id: e.params.id }));

// Site-wide averages and the top list, rebuilt hourly (and only when someone ranked something).
export const moviRebuildStats = onSchedule({ schedule: 'every 60 minutes', region: REGION, timeoutSeconds: 300, memory: '512MiB', maxInstances: 1 }, async () => {
  logger.info('movi stats', await rebuildStats(db));
});

// ───────── GeoHistory ─────────
// Reader suggestions: no sign-in, so App Check plus a honeypot, a minimum time on the form and daily caps
// (per salted one-day hash of the address, and for everyone) keep scripts out. Admin view: allow-listed uids only.
export const geoSuggest = onCall({ ...callable, timeoutSeconds: 30 }, (req) => run('geoSuggest', () => handleSuggest(callerIp(req.rawRequest), req.data,
  { store: geoStore, meter, day: utcDay(), limits: { perIp: GEO_SUGGEST_PER_IP.value(), total: GEO_SUGGEST_TOTAL.value() } }), 'The suggestion could not be saved. Try again in a minute.'));
export const geoAdminSuggestions = onCall({ ...callable, timeoutSeconds: 60 }, (req) => run('geoAdminSuggestions', () => handleAdmin(req.auth?.uid, req.data,
  { store: geoStore, admins: () => geoStore.admins() }), 'That did not work. Try again.'));

// ───────── Shared ─────────
export const accountDeleteMyData = onCall({ ...callable, timeoutSeconds: 120 }, (req) => run('accountDeleteMyData', () => deleteMyData({ db, auth: getAuth(), FieldValue }, req.auth?.uid, req.data?.app)));
