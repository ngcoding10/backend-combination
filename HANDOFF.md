# Handoff: one backend for The Pantry, Where Have You Been and Movi

Read this first in a new chat. It replaces the long chat that built everything. Last updated 28 Nov 2026.

## How the owner wants to work

- To-do lists for the owner go **in chat**, numbered, one step per line, **with a link on every step**. Not in docs.
- When something needs several steps from him, give them one at a time if he asks.
- Never ask him to paste a secret in chat. Public values (Firebase web config, reCAPTCHA site key) are fine.
- Be blunt about what is and isn't tested. No inflated praise.
- He is watching usage: keep tests to what is needed, avoid screenshots unless asked, use small fresh agents
  for self-contained jobs, and write a handoff like this one when a chat gets long.
- Hosting stays on `ngcoding10.github.io` for now. Moving onto the ASCoding site is a later, separate job.
- Ads (Google) are planned per site later. See `docs/STANDARD.md` → Ads.

## The pieces

| Piece | Repo | Live branch | Work branch | Live? |
|---|---|---|---|---|
| Backend (rules, functions, tests, shared web code) | `ngcoding10/backend-combination` | `main` (push = test + deploy) | `main` | **Yes**, on Firebase project `combination-23e84` |
| The Pantry (Astro + React) | `ngcoding10/recipes` | `claude/recipe-library-site-y0b77e` (GitHub Actions → Pages) | `claude/stoic-keller-0m98rl` | **Yes**, on the new backend since 24 Nov. Owner confirmed sign-in + AI recipe ("1 of 8 used") on 26 Nov. |
| Where Have You Been (static) | `ngcoding10/wherehaveyoubeen` | `main` (Pages from branch) | `claude/stoic-keller-0m98rl` | **Yes**, released 27 Nov (`main` = `4685504`, one-tap landmark ticking with pin to open map). 2 old accounts moved (backup `whyb-old-firebase_2026-11-27T00-04-17-259Z`). Old project not yet switched off. |
| Movi (static, in `docs/`) | `ngcoding10/movi` (renamed from `claude` 27 Nov; site ngcoding10.github.io/movi/) | `claude/beli-app-template-BJhj8` (Pages from branch, `/docs`) | `claude/stoic-keller-0m98rl` | **Yes**, released 27 Nov (`2c9b9dc`). 1 account, 36 entries, 36 activities moved (backup in `movi-supabase_*`), but the owner signed in with a different method and got a new empty account; the migrated account is orphaned (owner will re-add films; clean it up at switch-off). Supabase not yet switched off. |

Each live branch got a `HANDOVER.md` describing the OLD setup. They are history now; this file is current.

Read next, in this repo: `docs/STANDARD.md` (the rules every app follows), `docs/DATA-MODEL.md`, `firestore.rules`.

## What is built and verified

- **Backend:** rules, indexes, 14 functions deployed. `npm test` = 63 checks on 28 Nov (functions 23, conversion + fuzzy 7,
  rules 26, emulator end-to-end 7). Deploy and Tests workflows are green. Checked from outside: functions refuse
  callers without App Check; accounts cannot be listed.
- **Shared web code:** `web/core.js` (v1.1.0: sign-in, shared account + username, App Check, function calls) and
  `web/fuzzy.js` (typo-tolerant search). Each app holds a byte-identical copy; never edit a copy.
- **All three apps** on their work branches: pointed at `combination-23e84` with App Check site key, typo-tolerant
  search everywhere, emulator walkthroughs passing (Pantry 48/48 via `npm run test:e2e`; Where Have You Been 53/53
  via `tools/e2e-emulator.js` plus `tools/e2e-landmarks` 44/44 at `1b5e65f`; Movi 27/27 via `tests/e2e-live.cjs`, demo tests 25/25).
- **WHYB landmark checklists** (`1b5e65f`): ticking a landmark auto-logs city/region/country (marked `a:1`, removed on
  un-tick only if untouched); city and country checklists; guided "which cities / which sights" step after stamping a
  country (`g:1`); 1,587 city sights in `data/sights.json` (2,056 landmarks total, 195 of 201 target cities) kept as a
  separate "City sights" group so wonder counts/badges keep their meaning. 341 hand-checked, two 50-sample spot-checks
  0 wrong places. No rules change. Unchecked: Dubai/Shenzhen-type lists thin; target cities picked from memory.
- **Movi extras:** film list grew 36,115 → 39,259 (ids unchanged, new films appended), buried famous films lifted,
  alternate titles searchable, wording and design polish.

**Never tested against the real project:** a real Google sign-in, a real AI call with the owner's Claude keys,
App Check on the real domains, phones/Safari. The owner's Pantry test (below) is the first real check.

## How to run the emulator tests

Local calls must not go through the outbound proxy in the cloud sandbox:

```bash
cd backend-combination
FAKE_AI=1 env -u HTTPS_PROXY -u https_proxy -u HTTP_PROXY -u http_proxy npx firebase emulators:start --project demo-apps --only auth,firestore,functions
```

Then, with `NODE_PATH=$(npm root -g)` for Playwright: Pantry `npm run test:e2e`; Where Have You Been serve the folder
on port 8000 and `node tools/e2e-emulator.js`; Movi serve `docs/` on 8765 and `node tests/e2e-live.cjs`.
Tests stub or override the real config, so they never touch `combination-23e84`.

## What is left, in order

1. **Owner confirms The Pantry** on the live site: Google sign-in, create a recipe ("1 of 8 used today"), save,
   reload. If the AI call fails, the Pantry key in Secret Manager (`PANTRY_ANTHROPIC_KEY`) is the first suspect.
2. **Move old data, then release Where Have You Been.** Data must move BEFORE release so people keep their ids:
   owner adds repo secret `OLD_WHYB_SERVICE_ACCOUNT` (private key from the old project), then run the
   `Move old data` workflow → `whyb-from-old-firebase` in `look` mode, read the counts, then `commit`. Then release:
   merge `origin/main` (it has one extra commit: HANDOVER.md + old tests) into the work branch and fast-forward `main`.
   The script has only been tested on made-up data.
3. **Move Movi's data, then release Movi.** Owner adds `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; run
   `movi-from-supabase` `look` then `commit` (1 account, 35 rankings expected). Passwords do not carry over: an
   email+password account uses "Forgot password" once; Google accounts just sign in. Then merge the live branch's
   HANDOVER commit and fast-forward `claude/beli-app-template-BJhj8`.
   - A hand-copied Movi also lives at `ascoding11.com/movi` (repo `ASCoding11/ASCoding11.github.io`, folder `movi/`,
     plus an `/offline.js` line). It stays on Supabase until someone copies the new `docs/` over.
4. **After each app is confirmed:** switch on App Check enforcement for Firestore and Authentication
   (console → App Check → APIs). Only after all three are live and the App Check "verified requests" graphs look
   right. Then the owner can delete the old projects (`the-pantry-8e315`, `where-have-you-been-f130a`) and pause
   Supabase. Backups of what was moved are in the admin-only collection `_migration_backups`.
5. **Tidy:** owner can remove the `Project IAM Admin` role from the `firebase-adminsdk-fbsvc` account (only the
   first deploy needed it). Old key `movi-match-films` in the Claude console can go once Movi is confirmed.
6. **Movi posters:** about 1,770 of the 3,144 new films have one. `python3 tools/enrich_from_wikidata.py docs/data --minutes=110`
   adds roughly 500 per run (Wikipedia throttles). A free TMDB API key from the owner would finish it in minutes
   (`tools/fetch_tmdb_posters.py`); ask for it through the secure credential form, not chat.

## Launch checklist (owner's list), per site

Already in place on all three: HTTPS, favicon and app icons, Open Graph image and tags, unique titles and
descriptions, canonical links, `robots.txt`, `sitemap.xml`, custom 404, image alt text, mobile layout, loading /
empty / error states, sign-in, database rules with tests, secrets kept server-side, server-side input checks on
functions, daily AI limits, bot protection (App Check, to be enforced in step 4), versioned data files for caching.

| Item | State | Who |
|---|---|---|
| Privacy policy + terms | Movi has both. Pantry terms and both pages for Where Have You Been were being added on the work branches (check `git log`). | done / verify |
| Custom domain | Not set. Needed for ads, Search Console at the root, and for `robots.txt` to count (on `github.io/<app>` crawlers read only the root one). Adding a domain touches four settings: Auth authorized domains, reCAPTCHA key domains, `CORS` in `functions/index.js`, each app's canonical/sitemap URLs. | owner buys; then code change |
| Google Search Console | Needs the domain (or a `ngcoding10.github.io` user-site repo for verification). | owner |
| Database backups | Not set up. Firestore scheduled backups are a console/`gcloud` setting on `combination-23e84`. | owner clicks, or script it |
| Analytics | None, on purpose. Adding any (and ads) requires a cookie consent choice first and privacy page updates. | decide together |
| Error monitoring | None. Functions log to Google Cloud Logging. A small client error reporter is a possible addition. | to build |
| Uptime monitoring | None. A free external monitor on the three URLs is enough. | owner |
| Cookie consent | Not needed today (no analytics, no ads). Needed the day either is added. | later |
| Cross-browser / real phones | Only desktop Chromium at phone size was tested. | owner to try on a phone and Safari |
| Payments | None. | n/a |

## Things that would surprise you

- Pushing to `main` here deploys to production (after tests). There is no staging project.
- Movi film ids are positions in `docs/data/index.json`. Never reorder; only append. Anything "most popular first"
  sorts by popularity, not id.
- All apps share one origin, so they share Firebase sign-in state and browser storage; storage keys are prefixed
  `pantry.`, `whyb.`, `movi.`.
- Opening Movi while signed in elsewhere shows a "Join Movi as @name" screen; nothing is created until they join.
- `usernames/{name}` can be read by exact name without sign-in (the sign-up form needs it); neither usernames nor
  accounts can be listed.
- The owner pasted two Claude API keys and showed others in screenshots in the old chat and chose not to rotate
  them. Do not repeat them anywhere.

## Two newer apps (added 26 Nov 2026)

### GeoHistory (`ngcoding10/geohistory`, `main`, static, no backend yet)
Type a year, the world map redraws to that time, with powers, territories and events. Pushed to `main`; Pages not
yet turned on by the owner (repo must be public).
- State on 26 Nov after five rounds (`main` at `471b2ab`, pushed, clean): borders for every change-year 3400 BC-1885
  (Cliopatria, CC BY) and every year 1886-2019 (CShapes, non-commercial), sketch maps before that and as soft regions
  for stateless peoples; atlas-style look; empires draw as one at world zoom and split into parts when zoomed in (424
  dated memberships, 216 verified); Before/After in every state panel; WWI/WWII occupation overlay; about 131,000
  events (about 27,800 unverified Wikipedia year-article sentences); `tools/audit.py` 1,181 of 1,202; `tools/e2e.cjs`
  99 checks; `data/` about 104 MB (ceiling 150). Full known limits are in that repo's README.
- Clean-up round 6 finished 27 Nov (`main` at `7310d5b`, full rebuild, audit 1,222 of 1,236, e2e 100 of 100,
  `data/` 114 MB). Remote branch `wip-round6` is obsolete (its work is squashed into main); the proxy would not let
  me delete it, so the owner can delete it on GitHub.
- Round 7 finished (`main` at `755383b`): animated time travel (`js/travel.js`: passes through every stored map year,
  cross-fades with colour kept per power, speed 1-50x, reduced-motion and slow-device fallback; no shape morphing).
  Audit 1,231 of 1,242, e2e 108 of 108, `data/` 120 MB. Event classifier: 38 of 150 wrong/too general on a fresh
  sample (was 47). OpenHistoricalMap fixed Malwa 1450, Ottawa 1870, Goa 1600. Before/After: 7 rule fixes, 50 states
  read. Memberships 231 of 418 confirmed. First load 1776: 6.37 -> 4.39 MB.
- Left: 11 audit failures (blank: Cuttack 1450, Berlin AD 100, Buenos Aires 1700; 8 source errors in CREDITS);
  "Vietnam" name shared by two states; Egypt 1886 predecessor "British Africa"; Ethiopia predecessor Ifat; 187
  memberships unconfirmed; 1885->1886 source switch jumps in the animation; occupation hatching pops, doesn't fade.
  Never checked: real phones, real GPUs (headless frames 430-600 ms at 1280x800, software rendering).
- Round 8 (`9c78440`): changed-shapes-only animation (no cross-fades, snapping borders, sweep + stamp + flash), 24-colour
  bold palette with per-map graph colouring, war layer (battle markers, war markers, red edge; from event data only),
  map key (`js/key.js`), new time bar (prev/next change, play, Slow/Normal/Fast/Fastest, ticks + era bands), copy and
  type pass. Audit 1,231/1,242, e2e 124/124. Weak: flash subtle, red edge = whole state not front, frames 20-35%
  slower (software render), open key covers the Americas on desktop, ~1% colour flips.
- Rounds 9-10 (27-28 Nov, `main` at `31fd9944`): flag fill (modern successor's flag, own flag if no successor; curated
  `tools/curated/flag_fills.json`), dated flag badges (307 states), country context panel (`js/context.js`; fields
  spot-checked at <=2% error), 90 multi-source event write-ups + ~93k labelled Wikipedia excerpts, year-first panel,
  calm animation (no flash), scholarly look. Audit 1,364/1,376, e2e 157/158 last full run (one threshold loosened, not
  rerun). data/ 139.4 MB. Write-up queue resumes at `tools/curated/writeups/queue.json` (next: COVID-19, quantum
  mechanics, Russo-Ukrainian war). 19 flag images still missing (Commons refuses scripts).
- Write-up research PAUSED by the owner (442 written; resume via tools/curated/writeups/queue.json `resume`). Last 3 batches
  failed the 2% re-check (4/10/12%); recommended next step is a clean-up pass over all write-ups (rule 8 + numsingle.py).
  Owner's rule for wars/conflicts incl. Gaza and Israeli-Palestinian items (Q124086054, Q151622): "completely factual and
  contextual", a dated sequence of who did what; write neutrally with each claim sourced/attributed. Not started yet.
- **The owner's priority is depth and accuracy above everything: "tons and tons of research, be super thorough".**
- Owner's decisions: non-commercial-licensed datasets ARE allowed (his call; record each in `CREDITS.md`; they must
  be swapped out or cleared before ads go on that site). Content written from AI knowledge is allowed, but mark it
  as curated, keep it conservative, and cross-check dates against Wikidata/Wikipedia wherever possible.
- Only one agent at a time in that repo.

### GeoHistory reader suggestions and admin page (28 Nov 2026)
- Backend: `geoSuggest` (no sign-in; App Check, honeypot, >=3 s on the form, per salted one-day address hash
  `GEO_SUGGEST_PER_IP`=6/day and `GEO_SUGGEST_TOTAL`=300/day in `functions/.env`) writes `geo_suggestions/{id}`;
  `geoAdminSuggestions` lists / updates / deletes them for allow-listed uids only. Code `functions/src/geo.js`.
  `geo_suggestions` and `config/*` are closed to browsers (rules tests). The hash salt is generated on first use and
  kept in `config/geo_salt` (server-only); no Secret Manager secret needed.
- Site: form at the bottom of every panel (Firebase loads only when it is opened); `admin.html` (Google sign-in).
  GeoHistory reuses The Pantry's registered web app config (same origin, already in App Check): no console step.
- Hidden door: type `lavafoundry` three times in the search box, then triple-click "The" in the year heading.
  Only a door; the lock is the server-side allow-list.
- **Adding an admin = one line:** put the account id (uid) in `functions/admins.json`, e.g.
  `"geohistory": ["AbC123..."]`, push to `main`; the Deploy workflow applies it. The owner gets his uid by signing in
  on `admin.html`, which then says "Not an admin. Your account id is ...". (The Firestore doc `config/admins`
  `{ geohistory: [uid] }` also works, without a deploy, from the Firebase console.) Uids are not secret.
- Admin list is empty as of this note until the owner sends his uid.

### MyPalette (`ngcoding10/mypalette`, `main`; backend merged and deployed 27 Nov, `a88cc36`)
Learns what food someone likes from training rounds, then reads a menu photo and gives a top 3. Version 1 is built;
training works with no setup (`?train=1` is the link the owner sends to testers).
- New intake flow 27 Nov (`ebe07b7`): typed likes/dislikes/allergies chips with spelling correction (`js/foods.js`),
  allergy hard filter (`js/rules.js`), 26 menus, guess-then-pick up to 25. Synthetic hit rate 62% at 10 menus vs 57% no learning.
- Connected 27 Nov: secret `PALETTE_ANTHROPIC_KEY` exists, web app registered, config + App Check key in `js/config.js`.
- Setup is complete: key, web app, App Check key in `js/config.js`, Pages. The `mypalette` branch is fully in `main`; nothing is left to
  merge from it. Last full deploy checked: 22 Dec, rules and both palette functions.
- 24 Dec: checked against the site's real payloads. The rules already accept `tolerates` (foods you can live with) and `calories`
  (inside `intake`, 15 of 20 keys). `paletteReadMenu` now takes both as their own `profile` fields. Until the site sends them
  (`profileForServer` in its `js/learner.js`), it still tucks them into likes/dislikes, where 12 dislikes push the tolerated foods out.
- Automated browsers fail App Check on the live sites (403 "App attestation failed", GeoHistory's page too), so a real phone is the only live test.
- Watch: a very long menu (about 80 dishes) is estimated to come close to the 16,000-token answer cap; if cut off, it fails and still counts.
- Never tested with real Claude or a real camera. Learner hit rates so far are on synthetic people only; the real
  test is `tools/evaluate.mjs` on exported tester sessions.
