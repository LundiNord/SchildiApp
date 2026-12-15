# SchildiApp – ToDo (from static audit, commit d3b09c5, v1.3.0)

Static review only: nothing was built, no tests run, no PocketBase started.
Items marked *(untested)* are derived from reading code/config, not reproduced.

Legend: **P1** fix before next O-Phase · **P2** soon · **P3** nice to have

---

## P1 – Bugs / vulnerabilities

- [ ] **Umami leaks signup code and reset token (web)**
  - Where: `scripts/finish-web-build.mjs:26`
  - Problem: Umami records URL query strings by default, so `/login?code=<ersti|tutor code>` and `/reset-password?token=…` end up in the Umami DB. Contradicts the privacy text ("ohne IDs"). Tutor code in Umami = anyone with Umami access can become staff.
  - Fix: add `data-exclude-search="true" data-exclude-hash="true"` to the script tag.
  - Test: extend the build-script check so the generated `index.html` contains both attributes.

- [ ] **Ticket check-in only checks the account ID, not the QR secret**
  - Where: `src/app/ticket-check.tsx:134`, `src/app/scan.tsx:36`
  - Problem: `parseUserQr` returns `qrCode`, but both screens discard it. Account IDs are not secret (every message exposes `author`). Any Ersti can forge `schildi:user:<friend-id>` to use a friend's ticket, or burn it ("already in").
  - Fix: staff client loads `users/<id>` (staff may read it), compares `qrCode`; reject on mismatch. Keep accepting old QR codes without secret only with an explicit staff confirmation, or drop them.
  - Test: unit test for the check logic (match / mismatch / missing secret).

- [ ] **Receipt uploads likely rejected by Caddy (413)** *(untested)*
  - Where: `server/Caddyfile:12` (`max_size 1MB`) vs. `1765402000_expenses.js:44-50` (10 MB receipts)
  - Problem: phone photos at `quality: 0.6` are ~1.5–4 MB; web path sends the raw file.
  - Fix: raise `request_body max_size` (e.g. 12MB) for `/api/collections/expenses/*` only, and/or downscale in `expenses/[id].tsx` (`expo-image-manipulator`, max 1600 px).

- [ ] **No resync after realtime gap**
  - Where: `src/store/ophase-store.tsx:383-427`, `:435-440`
  - Problem: reload happens only on auth change or when `offline` is set. SSE dies in background; pocketbase-js reconnects but does not replay. Messages/news/ticket changes from the gap stay missing until app restart (also after tapping a push notification).
  - Fix: on `AppState → active` (and on realtime reconnect via `pb.realtime.onDisconnect`) refetch: messages newer than the newest known per chat, plus the small collections. Debounce (e.g. ≥ 30 s since last sync).
  - Test: reducer/loader test that a delta fetch merges without duplicates.

- [ ] **Ticket capacity not enforced server-side**
  - Where: client-only in `src/app/offer/[id].tsx:65,87`; `scan.tsx` and `ticket-check.tsx` (`sellAndAdmit`) don't check at all; no hook references `capacity`.
  - Fix: in `server/pb_hooks/tickets.pb.js` `onRecordCreateRequest`: count tickets for the offer, reject when `capacity > 0 && count >= capacity` (note: not atomic; fine at this scale, or wrap in a transaction). Show the error key in `i18n/server-messages.ts`.
  - Test: `server/tests/hooks.test.mjs` – create tickets up to capacity, next one fails.

- [ ] **Synapse outage stalls every bridged message by up to ~25 s**
  - Where: `server/pb_hooks/matrix.pb.js:58`, `matrix_lib.js:47-100`
  - Problem: bridging runs inside the message-create request. `ensurePuppet` = 4 sequential calls × 5 s timeout, then the send; the "known" marker is only stored on success so it repeats for every message.
  - Fix: circuit breaker via `$app.store()` (skip bridge for 60 s after a failure) and/or lower timeout to 2 s; longer term, queue outgoing events and send from a cron job.

- [ ] **Possible 429s for a whole lecture hall behind one NAT** *(untested)*
  - Where: `server/pb_migrations/1765400000_init_schildi.js:37-53`
  - Problem: a cold start ≈ 25–30 requests (10 `getFullList`, per-chat message pages, `authRefresh`, ~10 `POST /api/realtime`). `/api/` = 1200/min per IP ⇒ ~45 phones per minute; login and users:create are 60/min each.
  - Fix: raise `/api/` (e.g. 6000/min), exempt/raise `/api/realtime`, raise auth/create to ~200/min for the first O-Phase day. New migration, don't edit the old one. Optionally batch the subscribe calls.

---

## P2 – Hardening / privacy

- [ ] **Push content for confidential chats goes to Google in plaintext**
  - Where: `server/push/fcm.mjs:41-58` (data message), `server/pb_hooks/push_lib.js:63-81`
  - Fix: for `kind = trust` (and optionally `direct`) send a generic body ("Neue Nachricht"/"New message") without text/author. Web Push and UnifiedPush are encrypted, FCM is not.

- [ ] **`users.qrCode` readable by others and user-writable**
  - Where: `init_schildi.js:70,74`
  - Fix: add `@request.body.qrCode:isset = false` to `users.updateRule`; stop exposing staff codes (move the field to a hidden field + `GET /api/schildi/my-qr`, or accept the low impact and document it). Consider rotating the code on demand.

- [ ] **Paid-ticket fields are client-controlled; paid tickets deletable**
  - Where: `src/store/remote-actions.ts:153-171`, `init_schildi.js:181` (`deleteRule: STAFF`), `tickets_lib.js`
  - Fix: set `paidAt` (and `collectedBy` = `auth.id` unless explicitly handed over) in `setPayment`; restrict deleting/unpaying a paid ticket to admins; optionally log changes.

- [ ] **Matrix appservice endpoints and PocketBase dashboard are public via Caddy**
  - Where: `server/Caddyfile`, `matrix.pb.js:15-45`
  - Fix: `@matrix path /_matrix/*` + `remote_ip` allowlist (Synapse only) and the same for `/_/*` (admin IPs / VPN). Compare `hs_token` constant-time; drop the `?access_token=` fallback if Synapse sends the header.

- [ ] **Web: add a CSP** (`<meta http-equiv="Content-Security-Policy">` in `public/index.html`) – token lives in localStorage; allow only self, the PB host, Umami host, OSM tiles.

- [ ] **Push container: timeouts**
  - Where: `server/push/server.mjs:49`, `fcm.mjs:102`
  - Fix: `timeout` for Web Push, `AbortSignal.timeout(10_000)` for FCM fetches, so one hung service can't stall the 20-wide batch loop.

- [ ] **Matrix bot auto-joins every invite** (`matrix_lib.js:198-203`) – only join rooms that are linked (`chats.matrixRoom`) or ignore invites from outside the homeserver.

- [ ] **Constant-time compares** for signup codes, `PUSH_SECRET`, `hs_token` (`crypto.timingSafeEqual` in Node; `$security.equal` in PB hooks).

- [ ] **Ticket codes: `Math.random`** (`src/backend/remote.ts:326`) → `expo-crypto` `getRandomBytes`.

- [ ] **Tokens/cached chats in plain AsyncStorage** (`src/backend/pb.ts`, `src/store/cache.ts`) – on native use `expo-secure-store` for the auth token; consider excluding `direct`/`trust` chats from the offline cache.

---

## P3 – Performance / polish

- [ ] **Chat list rendering** (`src/components/chat-view.tsx`): `ScrollView` + `map` over the full timeline, `reactionSummary` per message = O(messages × reactions). Switch to `FlatList`, pre-index reactions by `messageId`, memoise per-chat timeline.
- [ ] **Reducer** (`ophase-store.tsx` `applyRealtime`): `findIndex` + array copy per event; keep per-collection `Map`s or cap messages per chat in memory.
- [ ] **Initial load** (`src/backend/remote.ts:269-298`): one message request per chat → single filtered request or lazy load per opened chat; staff load all users each start.
- [ ] **Realtime `messages` subscription is `*`**: every client gets every visible message and PocketBase evaluates the `chat.members` rule per client/message. Subscribe per open chat plus a lightweight unread signal.
- [ ] **Live location race** (`src/live/live.ts:163-219, 272-292`): a stop during the first `update→404→create` can leave the record alive until `until` (≤ 3 h). Track an in-flight promise and delete after it settles.
- [ ] **Reminders**: editing an event's start time after its reminder went out the same day never re-reminds (`reminded` is per date). Store `date + start` instead.
- [ ] **Docs**: README/server README – note the Caddy body limit, rate-limit values and the NAT caveat; mention that the tutor code in a QR code is as sensitive as the code itself.

---

## Verified OK (no action)

- Empty-owner-match rule bug (`author = @request.auth.id`) already fixed by migration `1765401700`.
- Role can't be escalated via sign-up or profile update (`signup_code.pb.js`, `users.updateRule`).
- Push SSRF protections (endpoint allowlist, `safe-agent.mjs` DNS-time IP check, no redirects).
- `Bearer ${await accessToken()}` in `fcm.mjs:104` is correct (tool output had masked it).
- DST/Berlin time maths in `reminders_lib.js`; poll integrity; trust chats never bridged; protected receipt files.
- Dependency versions exist: PocketBase 0.40.6 (latest), connector 3.3.6, web-push 4.0.0, pocketbase-js 0.29.0. Expo template has `allowBackup=false`.

---

## Suggested order

1. Umami `exclude-search` (one line) → 2. QR secret in ticket check → 3. Caddy body limit → 4. resync on foreground → 5. capacity hook → 6. rate limits + Matrix circuit breaker → then P2.
Each fix on its own branch with a unit/hook test; nothing pushed without review.
