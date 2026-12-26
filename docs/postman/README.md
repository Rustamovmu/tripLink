# Live Postman verification (2026-12-17 to 2026-12-26)

Eight live runs, two on 2026-12-17, three on 2026-12-22, two on 2026-12-23 and one on 2026-12-26:

- Auth, signup, sessions and chat: this first section.
- Marketplace areas (uploads, tours, favorites and follows, bookings and simulated payment, reviews, articles and comments, Help Center, AI assistant): [second section](#marketplace-areas--live-run-2026-12-17).
- Changed upload and booking error responses: [third section](#upload-and-booking-error-responses--live-run-2026-12-22).
- Password reset by recovery code: [fourth section](#password-reset-by-recovery-code--live-run-2026-12-22).
- Scheduled batch jobs (unpaid booking expiry and popularity ranking): [fifth section](#scheduled-batch-jobs--live-run-2026-12-22).
- Emailed verification and password reset links: [sixth section](#emailed-verification-and-reset-links--live-run-2026-12-23).
- Limit on current-password checks: [seventh section](#current-password-checks--live-run-2026-12-23).
- Shared chat with blocked, signed-out and expired members: [last section](#shared-chat--live-run-2026-12-26).

## Auth, signup, sessions and chat

These are **live** results: real requests to a running TripLink API, not mocks or automated-test responses. They were sent by a Node script over HTTP and WebSocket, not from the Postman app, because no Postman CLI or API access was available. The HTTP results are saved as Postman examples in an importable collection. Postman collection files cannot hold WebSocket requests, so the chat results are recorded below.

- Collection: [triplink-auth-sessions-live-2026-12-17.postman_collection.json](triplink-auth-sessions-live-2026-12-17.postman_collection.json): 28 requests, 26 saved examples, each named `… (live)`.
- Scope: the recipes in [backend acceptance](../backend-acceptance.md#signup-login-and-authentication), [authentication](../authentication.md#api-and-postman-recipes) and [shared chat](../shared-chat.md#postman-websocket-verification).

### How the run was made

- A task-owned API was started from source (`apps/trip-link/src/main.ts`, no build) on `127.0.0.1:3017`. It used `NODE_ENV=test` and the uniquely named database `tl_pmlive_6b22eae060b915565c23373a`, and the run confirmed the server connected to exactly that database. Throwaway JWT secrets were generated for the run, so its tokens are useless against any other server. `FRONTEND_ORIGINS` was `http://localhost:3000`. AI, SMTP and social providers were off.
- Fixtures, all nicknames starting `pmlive-`:
  - USER: created by signup.
  - ADMIN: created by signup, then its `memberType` was set to ADMIN directly in the disposable database. Public signup and the API cannot create the first ADMIN.
  - AGENT: created by signup, then promoted with `UpdateMemberByAdmin`.
- Afterwards the server was stopped and the database was dropped after an exact-name check; a cluster check found 0 leftover test databases. No development records, counters, uploads or existing servers were touched.
- Access tokens, refresh cookies and connection strings were never printed or saved. In the examples they appear as `<redacted access token>` and `triplink_refresh=<redacted refresh token>`. IDs and nicknames in the examples belong to deleted fixtures; do not reuse them.

### Results

All 26 HTTP checks and 7 chat checks behaved as documented.

| Area | Checked live |
| --- | --- |
| Signup | USER signup sets an HTTP-only, `SameSite=Lax`, `Path=/auth` cookie with `Cache-Control: no-store`. Missing Origin/X-TripLink-Auth → `FORBIDDEN` "Authentication request origin is not allowed". `memberType: "AGENT"` → `BAD_REQUEST` "memberType must be one of the following values: USER". 10-character password → `BAD_REQUEST`. |
| Login | USER, ADMIN and promoted AGENT logins succeed. Wrong password → `UNAUTHENTICATED` "Invalid nickname or password!". |
| Current account | USER and ADMIN read their own record. No token → `UNAUTHENTICATED` with `authCode: "UNAUTHORIZED"`. |
| Roles | After promotion the pre-promotion token → `UNAUTHENTICATED`; a fresh login returns AGENT. `CheckAuthRoles` accepts AGENT and gives ADMIN `FORBIDDEN`. |
| Status | Blocked USER → `FORBIDDEN` with `authCode: "ACCOUNT_UNAVAILABLE"`; restored to ACTIVE afterwards. |
| Sessions | `POST /auth/refresh` → 201 with a new access token and a rotated cookie. Without the cookie → 401 (cookie cleared). Without `X-TripLink-Auth` → 403. `GET /auth/sessions` lists owned sessions. Logout and logout-all → 201 `{ "success": true }`; their tokens then fail with `authCode: "SESSION_REVOKED"`. |
| Chat | See below. |

One documentation gap: `GET /auth/sessions` also returns `expiresAt` and `absoluteExpiresAt`, which the session table in [authentication](../authentication.md) does not list.

### Chat (WebSocket) results

Endpoint `ws://<test host>/chat`. Frames as sent and received; tokens redacted.

1. **Authenticate USER, AGENT and ADMIN.** Send `{"event":"authenticate","data":{"token":"<access token>"}}`. Each client receives `authenticated`, then `getMessages`. The ADMIN client then receives a `presence` snapshot with `totalMembers: 3` and `totalClients: 3`. Each identity has exactly four fields:

   ```json
   {"event":"authenticated","data":{"memberData":{"_id":"6b22eae4827d80d75a7dba52","memberNick":"pmlive-user-23373a","memberType":"USER","memberImage":""},"totalClients":1}}
   ```

2. **Broadcast.** USER sends `{"event":"message","data":"Hello travel group! (disposable live check)"}`. All three clients receive the same message with the same UUID `_id`.
3. **History.** `{"event":"getMessages","data":{}}` returns that one message.
4. **Forged sender data.** `{"event":"message","data":{"text":"spoof","memberImage":"uploads/member/other.png"}}` and `{"event":"typing","data":{"isTyping":true,"memberId":"spoof"}}` both return `BAD_REQUEST`; the socket stays open.
5. **Unauthenticated.** `getMessages` without authenticating returns the error below, then the socket closes with code 1008:

   ```json
   {"event":"error","data":{"code":"UNAUTHENTICATED","message":"Please authenticate with a valid access token"}}
   ```

6. **Expiry and re-authentication (fault-injected).** A later run waited for the [real expiry](#shared-chat--live-run-2026-12-26). Waiting 15 minutes was impractical here, so this step used a 2-second token for the USER's real session, signed with the test server's throwaway secret. This is the same method `apps/trip-link/test/socket.e2e-spec.ts` uses. After expiry, `getMessages` returned the error below and the socket stayed open:

   ```json
   {"event":"error","data":{"code":"ACCESS_TOKEN_EXPIRED","message":"Access token expired"}}
   ```

   Sending `{"event":"reauthenticate","data":{"token":"<fresh access token, same member>"}}` returned `authenticated` for the same `_id`, then history.
7. **Different member.** `reauthenticate` with another member's token returned `UNAUTHENTICATED`, and the socket closed with code 1008.

### Re-running in Postman

1. Start your own TripLink API on a free port against a new, uniquely named disposable database. Use [the test suites](../../apps/trip-link/test/) as the reference for creating it and verifying its name. Do not use port 3007 or development records.
2. Import the collection. Create a Postman environment, for example `TripLink disposable`, and select it. The login and signup scripts store `userToken`, `adminToken`, `agentToken`, `staleAgentToken`, `userMemberId` and `agentMemberId` there. Environment values stay on your machine; do not share or export them.
3. Set the collection variables: `baseUrl` to your test server, and fresh values for `userNick`, `adminNick` and `agentNick` on every run. `origin` must be listed in that server's `FRONTEND_ORIGINS`.
4. Run folder 1 in order. After "Setup — Signup ADMIN candidate", set that member's `memberType` to `ADMIN` directly in the disposable database, then run "Login — ADMIN fixture". Run folders 2 and 3 in order. The refresh and logout requests use Postman's cookie jar for that host.
5. For chat, open a Postman WebSocket request to `ws://<host>:<port>/chat` and send the frames above, using the tokens from your environment.
6. Clean up: close WebSocket clients, stop your server, verify the disposable database's exact name before dropping it, delete the task-owned environment values, and clear the host's cookies in Postman.

Rate limits apply to signup and login: 30 per IP per minute, and 10 per nickname per 15 minutes.

## Marketplace areas — live run (2026-12-17)

Live results for the areas that had only automated coverage: uploads, tours, favorites/visits/follows, bookings and simulated payment, reviews, articles and comments, the Help Center and the AI assistant. As in the first run, a Node script sent real HTTP requests to a running TripLink API and saved each response as a Postman example. The Postman app was not used.

- Collection: [triplink-marketplace-live-2026-12-17.postman_collection.json](triplink-marketplace-live-2026-12-17.postman_collection.json). It holds 153 requests in 9 folders: 10 setup requests without examples, then 143 saved examples. 141 are labelled `… (live)` and 2 are labelled `… (live, fault-injected)`.
- Every GraphQL operation was validated against the running server's schema before sending: 60 operations, 0 invalid.

### Marketplace run: setup

- A task-owned API was started from source (`apps/trip-link/src/main.ts` through ts-node, no build) on `127.0.0.1:3017`. It used `NODE_ENV=test` and the database `tl_pmlive_8996e084ca3d529096c935b2`. All five fixture members were found in exactly that database before any other request was sent. JWT secrets were throwaway values generated for the run. `FRONTEND_ORIGINS` was `http://localhost:3000`. `GEMINI_API_KEY` was not set, and SMTP and social sign-in were off.
- The server was started from an empty temporary folder, so `uploads/` resolved there and not in the repository. After the first upload the file was found in that folder, and the repository's `uploads/` had 168 files both before and after the run.
- Fixtures, all nicknames starting `pmlive-`: USER and USER2 by signup, AGENT and AGENT2 by signup and then `updateMemberByAdmin`, and ADMIN by signup with `memberType` then set to ADMIN directly in the disposable database.
- Upload fixtures were a 1×1 PNG, a JPEG converted from it, a text file named `.png` and a 15,000,001-byte file that starts with a PNG signature.

### Fault-injected steps

A booking can only be created for a future departure. Completion and admin expiry need a departure in the past. For those two steps, the booking's own date snapshot was moved into the past in the disposable database just before the request:

```js
db.bookings.updateOne(
  { _id: ObjectId("<bookingId>") },
  { $set: { selectedDate: ISODate("2026-12-01T00:00:00Z"), selectedEndDate: ISODate("2026-12-03T00:00:00Z") } }
)
```

- `completeBooking — AGENT completes booking A after its end date` (live, fault-injected).
- `expireBookingByAdmin — departed unpaid booking E` (live, fault-injected).

Two later examples depend on booking A's completion. They are ordinary live responses but would not be reachable without it: `createReview — USER reviews completed booking A` and `refundBookingByAdmin — completed booking A on a cancelled tour`. The tour's own departure dates were not changed.

### Marketplace run: results

152 of 153 requests matched the expected result. The remaining one, the over-size upload, was rejected but not in the way the run expected; see the findings below.

| Folder | Checked live |
| --- | --- |
| 1. Uploads | USER member image, AGENT tour PNG+JPEG pair and article image return `uploads/<target>/<uuid>.<ext>`. `GET /uploads/...` returns 200 `image/png` with `X-Content-Type-Options: nosniff`. USER uploading to `tour` → `FORBIDDEN`. A text file named `.png` → `BAD_REQUEST` "Please provide jpg, jpeg or png images!". Target `property` → `BAD_REQUEST`. No token → `UNAUTHENTICATED`. 11 files → HTTP 413. Missing `Apollo-Require-Preflight` → HTTP 400 CSRF error. Over 15,000,000 bytes: see findings. |
| 2. Tours | AGENT creates a DRAFT, submits it (PENDING), and ADMIN publishes and features it (ACTIVE). The public `getTours` search with destination, category, effective-price, duration, date-range, seats, featured and text filters finds it. A 360–500 price filter excludes it because its effective price is the 350 discount. USER create → `FORBIDDEN`. Discount above price and a seat-total mismatch → `BAD_REQUEST`. DRAFT is not public (`NOT_FOUND`). Another AGENT's edit → `NOT_FOUND`. ADMIN PENDING → COMPLETED → `FORBIDDEN`. Sort `propertyRank` → `BAD_REQUEST` listing the allowed sorts. `page: "one"` → HTTP 400 `BAD_USER_INPUT` with no `data`. An anonymous read records no view; a USER read records one. |
| 3. Favorites, visits, follows | Favorite toggles on, off, on, and `tourFavoriteCount` follows (1, 0, 1). `getFavoriteTours` and `getVisitedTours` each list the tour. USER follows AGENT and AGENT follows USER. The follower and following lists show the rows. The public AGENT profile shows `memberFollowers: 1`. Self-follow → `BAD_REQUEST` "Self subscription is denied!". Following an ADMIN → `NOT_FOUND`. ADMIN favorite or follow → `FORBIDDEN`. Public `getMember` on the ADMIN → `NOT_FOUND`. |
| 4. Bookings and payment | Booking A (2 people): PENDING/UNPAID, total 700 (2 × 350) → confirmed (tour seats 16 → 14, departure 10 → 8) → paid (`PAY-…` reference) → completed (fault-injected). Booking B: confirmed, then cancelled by USER with seats restored. Booking C: rejected by AGENT. Booking D: paid, then refunded by ADMIN before departure (CANCELLED/REFUNDED, departure seats restored). Booking E: expired by ADMIN (fault-injected). Rejections: AGENT books → `FORBIDDEN`. 7 people with max group 6 → `BAD_REQUEST`. Another AGENT confirms, paying twice and USER cancelling a paid booking → `NOT_FOUND`. Reason "no" → `BAD_REQUEST`. Completing before the end date → `BAD_REQUEST`. Expiring before departure → `BAD_REQUEST` "Cannot expire a booking before its departure.". The USER, AGENT and ADMIN lists show the expected totals. Another AGENT sees none. USER on the admin list → `FORBIDDEN`. |
| 5. Reviews | USER reviews completed booking A; the tour shows average 5 from 1 review. The owner edits it to 4. It appears in the public tour, public agent, my, agent and admin lists. ADMIN hides it (gone from the public list) and restores it. The owner removes it (DELETE), and the tour shows 0 reviews. Rejections: a cancelled booking → `NOT_FOUND`. Rating 6 → `BAD_REQUEST`. AGENT → `FORBIDDEN`. A second review → `CONFLICT`. Another USER's edit → `NOT_FOUND`. Refunding completed booking A on an ACTIVE tour → `CONFLICT`. After ADMIN cancels the tour (clearing featured), the refund succeeds: still COMPLETED, now REFUNDED. |
| 6. Articles and comments | AGENT publishes an article with an uploaded image. A USER read counts one view. Like and unlike toggle `meLiked` and the count. The author edits the title. USER and AGENT comment and the owner edits. Owner and admin soft-deletes work, then hard removal of a deleted comment. ADMIN soft-deletes the article (no longer public), then hard-removes it. Rejections: USER publish → `FORBIDDEN`. 2-character title, a `uploads/member/…` image and a 101-character comment → `BAD_REQUEST`. Another AGENT's or member's edit → `NOT_FOUND`. ADMIN rewriting comment text → `BAD_REQUEST`. Hard-removing an ACTIVE article → `CONFLICT`. After removal, the disposable database had 0 likes, views and comments for the article. |
| 7. Help Center | ADMIN creates a FAQ and a notice as HOLD drafts. Drafts are not public. Publishing both, the public topic list and `getHelpEntry` work, then the notice is removed (`true`, then `NOT_FOUND`). USER create and AGENT admin list → `FORBIDDEN`. A FAQ without a topic → "FAQ topic is required". A notice with a topic → "Notices cannot have an FAQ topic". |
| 8. AI assistant (no key) | No token → `UNAUTHENTICATED`. A valid USER request → `AI_UNAVAILABLE` "AI assistance is temporarily unavailable.". 1001 characters → `BAD_REQUEST`. History role `system` → `BAD_REQUEST` "history.0.role must be one of the following values: user, assistant". USER2's first six requests in one minute → `AI_UNAVAILABLE`; the seventh → `AI_RATE_LIMITED`. No request reached Google. |

### Findings

None of these needed a code change for the run. Each was reported, not fixed, during the run. Findings 1 and 2 were fixed later the same day, and the booking part of finding 3 on 2026-12-22; the responses recorded above and in the collection are from before that fix.

1. **Over-size upload error is generic.** A 15,000,001-byte file returns HTTP 200 with `INTERNAL_SERVER_ERROR` "Upload failed!", not a size-specific code. `graphql-upload` stops the stream at `maxFileSize`, and `UploadService` reports any stream failure as `UPLOAD_FAILED`. No file or temporary file was kept. `apps/trip-link/test/upload.e2e-spec.ts` asserts only that an error is returned, so this is existing behaviour. A client cannot tell "too large" from a server fault.
   *Fixed after this run:* the same request now returns HTTP 200 with `PAYLOAD_TOO_LARGE` "Each image must be 15,000,000 bytes or smaller!". Other stream or disk failures still return `UPLOAD_FAILED`.
2. **Too many files returns a non-GraphQL body.** 11 files return HTTP 413 `{"statusCode":413,"message":"10 max file uploads exceeded."}` from the multipart middleware. Apollo Client sees this as a network error without GraphQL `errors`.
   *Fixed after this run:* the status stays 413, and the body is now `{"errors":[{"message":"10 max file uploads exceeded.","extensions":{"code":"PAYLOAD_TOO_LARGE"}}]}`. A malformed multipart request returns HTTP 400 with `BAD_REQUEST` in the same shape.
3. **Not-yours is usually `NOT_FOUND`, not `FORBIDDEN`.** Another agent editing a tour or confirming a booking, another member editing a review, article or comment, paying twice and cancelling a paid booking all return `NOT_FOUND` "No data found!". Role denials return `FORBIDDEN`. The frontend should treat both as "action not available".
   *Changed after this run, bookings only:* confirming, rejecting, completing, cancelling or paying **your own** booking in the wrong state (for example paying twice) now returns `CONFLICT` "This action is not available for the booking in its current state!". Someone else's booking still returns the same `NOT_FOUND` as a missing one, on purpose, so the API does not confirm that it exists.
4. **Admin comment list for a removed article returns `NOT_FOUND`**, not an empty list. Cleanup was confirmed directly in the database.
5. **An invalid admin tour transition** (PENDING → COMPLETED) returns `FORBIDDEN` "Not Allowed Request!". Invalid owner input returns `BAD_REQUEST`.

### Not covered by this run

- A real Gemini answer: the run had no API key, so no request reached Google.
- The batch app's scheduled expiry and ranking jobs. Only the manual `expireBookingByAdmin` was run. The scheduled jobs were run live later, on [2026-12-22](#scheduled-batch-jobs--live-run-2026-12-22).
- WebSocket chat (see the first section), password reset and social sign-in.
- Booking races and transaction faults (covered by the integration suites, not by live requests).

### Re-running the marketplace collection in Postman

1. Start your own TripLink API with `NODE_ENV=test` on a free port, against a new uniquely named disposable database. Start it from a temporary folder, or check where `uploads/` resolves, so test uploads do not land in the repository's `uploads/`. Do not use port 3007 or development records.
2. Import the collection, select a Postman environment such as `TripLink disposable`, and set `baseUrl` and fresh values for `userNick`, `user2Nick`, `agentNick`, `agent2Nick` and `adminNick`. `origin` must be in the server's `FRONTEND_ORIGINS`. The request scripts store tokens, member IDs, upload paths and record IDs (`tourId`, `tourDateId`, `bookingId`, `reviewId`, `articleId`, `helpEntryId`, …) in that environment.
3. Run folder 0 in order. Before "Setup — Login ADMIN fixture", set the ADMIN candidate's `memberType` to `ADMIN` directly in the disposable database.
4. In folder 1, choose a file for every form-data file row: a small real PNG or JPEG, a text file renamed to `.png`, or a PNG over 15,000,000 bytes, as each row's description says.
5. Run folders 2–8 in order; later folders use IDs saved earlier. Before the two fault-injected requests in folder 4, run the `updateOne` shown above for that booking in the disposable database. Send the last AI request seven times within one UTC minute.
6. Clean up: stop your server, verify the disposable database's exact name before dropping it, delete the temporary upload folder, and clear the environment values. IDs, nicknames and upload paths in the saved examples belong to deleted fixtures; do not reuse them.

### Marketplace run: cleanup

The server (pid 71379) was stopped. `tl_pmlive_8996e084ca3d529096c935b2` was dropped after an exact-name check, and a cluster listing found no `tl_pmlive_` database left. The temporary server folder and its 4 uploaded files were deleted. The repository's `uploads/` still has 168 files. No development records, counters, uploads or existing servers were touched. The four older `tl_*_e2e_*` test databases on the cluster were left as they were.

## Upload and booking error responses — live run (2026-12-22)

Checks the responses changed after the marketplace run: the upload errors (findings 1 and 2) and the booking state errors (part of finding 3). For these requests, use this collection instead of the older examples, which are kept as a historical record.

- Collection: [triplink-error-responses-live-2026-12-22.postman_collection.json](triplink-error-responses-live-2026-12-22.postman_collection.json). It holds 42 requests in 4 folders: 20 setup requests without examples, then 22 saved examples. 21 are labelled `… (live)` and 1 is labelled `… (live, fault-injected)`.
- Requests were sent by a Node script over HTTP, not by the Postman app. The setup matches the marketplace run: a task-owned API started from source on port 3017 with `NODE_ENV=test`, throwaway JWT secrets, no Gemini key, a temporary upload folder and the disposable database `tl_pmerr_fe4d2873cd7645a0077b4774`. All five fixture members were found in exactly that database before any direct database write.

### Error run: results

All 42 requests matched the expected result.

| Folder | Live result |
| --- | --- |
| 1. Upload errors | A normal PNG is accepted. A 15,000,001-byte file → HTTP 200 `PAYLOAD_TOO_LARGE` "Each image must be 15,000,000 bytes or smaller!", alone or in a batch with a valid image. 11 files → HTTP 413 `PAYLOAD_TOO_LARGE` "10 max file uploads exceeded.". `map` = `not-json` → HTTP 400 `BAD_REQUEST`. The last two have a GraphQL `errors` body. No rejected upload left a file. |
| 2. Own booking in the wrong state | `CONFLICT` "This action is not available for the booking in its current state!" for paying or completing a pending booking, paying twice, cancelling, confirming or rejecting a paid booking, and paying after departure (fault-injected). |
| 3. Someone else's or missing booking | The same `NOT_FOUND` "No data found!" for both, on pay, cancel, confirm, reject and complete. |

The rejected actions changed no booking or tour record in the database.

### Re-running the error collection in Postman

1. Follow steps 1–2 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman) with this collection. In every form-data row, choose a file as its description says.
2. Run folder 0 in order. Before "Setup — Login ADMIN fixture", set the ADMIN candidate's `memberType` to `ADMIN` directly in the disposable database. The setup creates booking A (pending), B (confirmed and paid) and C (confirmed, unpaid).
3. Run folders 1–3 in order. Before "payBooking — USER pays own booking C after departure", set booking C's `selectedDate` to a past date in the disposable database, as shown in [Fault-injected steps](#fault-injected-steps). `missingBookingId` is a valid ID that matches no booking.
4. Clean up as in the marketplace instructions.

### Error run: cleanup

The server was stopped, the database was dropped after an exact-name check, and no `tl_` test database is left on the cluster. The temporary folder was deleted. The repository's `uploads/` had 168 files before and after.

## Password reset by recovery code — live run (2026-12-22)

- Collection: [triplink-password-reset-live-2026-12-22.postman_collection.json](triplink-password-reset-live-2026-12-22.postman_collection.json). It holds 40 requests in 5 folders: 3 setup requests without examples, then 37 saved examples. 36 are labelled `… (live)` and 1 is labelled `… (live, fault-injected)`. Access tokens and recovery codes are redacted, and cookies are omitted.
- Requests were sent by a Node script over HTTP, not by the Postman app. A task-owned API was started from source on port 3017 with `NODE_ENV=test`, throwaway JWT secrets, email and social sign-in off, and the disposable database `tl_pmpwd_b5e173f0722c79da1b80c45e`. Both fixture members were found in exactly that database before any direct database write.
- Fixtures: USER signed in on two devices, and USER2.

### Password reset run: results

All 40 requests matched the expected result.

| Folder | Live result |
| --- | --- |
| 1. Recovery codes | Ten codes are returned once; the account's security record holds ten hashes and no plain code. No token → 401. Missing `X-TripLink-Auth` → 403. A sign-in older than 5 minutes → 403 `REAUTHENTICATION_REQUIRED` (fault-injected). Reauthentication: wrong password → 400, correct password → 201. |
| 2. Forgot password (email off) | HTTP 201 with the same message for an existing username, an unknown username and an email address. Sixth request in 15 minutes → 429 `AUTH_RATE_LIMITED`. |
| 3. Rejected resets | Missing `X-TripLink-Auth` → 403. Both a link token and a code, or a weak password → 400. A wrong code, an unknown username and another user's code → 400 with the same message. A fake link token → 401. The password, codes and sessions did not change. |
| 4. Successful reset and one-time codes | HTTP 201. No recovery codes remain, and USER2 keeps all ten. Both devices' access tokens and refresh cookies fail with `SESSION_REVOKED`, and USER2 stays signed in. The old password fails and the new one works. A used code and an unused code from the same list → 400 with the same message, and the password from the refused reset does not work. After signing in, a new list can be created and one of its codes → 201. Eleventh request in 15 minutes → 429. |

No token, cookie, recovery code or password was found in the server log.

### Password reset run: finding, fixed

The first run on 2026-12-22 (39 requests) found that the other nine recovery codes kept working after a reset, so someone with a copied list could reset the password again. A successful reset, by recovery code or emailed link, now cancels every remaining code. This second run confirms it live for recovery codes, and its results replaced the first run's collection.

### Password reset run: not covered

Reset links sent by email, because they need a real mail server. They were run live on [2026-12-23](#emailed-verification-and-reset-links--live-run-2026-12-23). A code from a list replaced by generating a new one was refused with 400 in the first run; this run did not repeat it, because resets are limited to 10 per window.

### Re-running the password reset collection in Postman

1. Start your own API as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman), with `SMTP_ENABLED=false`.
2. Import the collection, select a disposable environment, and set `baseUrl` and fresh `userNick` and `user2Nick` values. Scripts store tokens, cookies and codes in that environment. Each request turns the cookie jar off, because two devices are simulated.
3. Run the folders in order, once, inside one 15-minute clock window (starting at :00, :15, :30 or :45). Resets are limited to 10 and forgot-password requests to 5 per window. Send the first forgot-password request twice more before the sixth-request example.
4. Before "recovery-codes/generate — sign-in older than 5 minutes", set `lastAuthenticatedAt` of the device 1 session in `refreshSessions` to 6 minutes ago in the disposable database. Its `_id` is the `sid` claim of `device1Token`.
5. The collection's scripts only store values and do not check results, so compare each response with its saved example.
6. Clean up: stop your server, verify the exact database name before dropping it, and clear the environment values.

### Password reset run: cleanup

The server was stopped, the database was dropped after an exact-name check, and no `tl_` test database is left on the cluster. The temporary folder was deleted. The repository's `uploads/` had 168 files before and after.

## Scheduled batch jobs — live run (2026-12-22)

- Collection: [triplink-batch-jobs-live-2026-12-22.postman_collection.json](triplink-batch-jobs-live-2026-12-22.postman_collection.json). It holds 70 requests in 4 folders: 46 setup requests without examples, then 24 saved examples. 19 are labelled `… (live)` and 5 are labelled `… (live, clock-shifted)`.
- Two runs are combined. Folder 1 (expiry) is from the first run. Folders 2 and 3 (profile views and ranking) are from a second run after two fixes, so their IDs differ from folder 1. The expiry job did not change and was not run again.
- The jobs have no endpoint, so Postman cannot trigger them. The examples show API responses before and after the jobs ran. Database comparisons and log checks were made by the script and are recorded only here.
- Requests were sent by a Node script over HTTP, not by the Postman app. The API (port 3017) and the batch app (port 3018) were started from source as separate processes with `NODE_ENV=test` and a disposable database: `tl_batch_1d2fb9423d10d0ca09fa772e` for the first run and `tl_batch_1b22e835f8ff82605b0a841e` for the second. The five fixture members were found in exactly that database, in each run, before the only direct database write, which gave the ADMIN fixture its role.

### Batch jobs run: results

All requests (64 in the first run, 55 in the second) and every check matched the expected result.

**Unpaid booking expiry, on the real clock.** The sold-out tour's departure was set one minute ahead through the API and then allowed to pass. No booking date was edited.

| Case | Live result |
| --- | --- |
| Job switched off | A scheduled minute passed after the departure; no booking or tour changed |
| Pending, unpaid, departed | Cancelled with the reason "Expired unpaid booking after departure."; no seat change |
| Confirmed, unpaid, departed | Cancelled with the same reason; its one seat was returned, the booking count went from 2 to 1 and the tour from SOLD_OUT to ACTIVE |
| Confirmed, paid, departed | Unchanged |
| Pending and confirmed, unpaid, later departure | Unchanged |
| Next scheduled minute | 0 bookings scanned; no seat returned twice |

**Popularity ranking, clock-shifted.** These are the second run's results. Each worker's own clock was moved to 20 seconds before 01:00 in Seoul, and its real daily schedule then started the job. The API, the database and the computer kept the real time.

| Case | Live result |
| --- | --- |
| Job switched off | 01:00 passed; all scores stayed 0 |
| Run 1 | Tours 7, 3, 1 and 0; agents 27 and 11. Every score equals the [formula](../ranking.md) |
| Run 2, after one tour went back to PENDING and AGENT2 was suspended | That tour went from 3 to 0, AGENT2 from 11 to 0, and AGENT from 27 to 22 |
| Other fields | All other tour and member fields were identical after each run, including `updatedAt` |

All eight batch processes in the two runs stopped within 0.1 seconds of SIGTERM while idle. Their logs held no token, password, connection detail, member name or member ID.

**Profile views, second run.** Each row is one `getMember` read, in this order.

| Visit | `memberViews` in the reply |
| --- | --- |
| Not signed in, AGENT's profile | 0 |
| USER, first visit, then again | 1, then still 1 |
| USER2, first visit | 2 |
| AGENT on their own profile, then ADMIN | Still 2 |
| AGENT on AGENT2's profile, then on USER's profile | 1 each |
| USER on the ADMIN profile | `NOT_FOUND` |

Three simultaneous first visits by USER2 to USER's profile counted once. The database held one record per viewer and profile, and no other member field changed, including `updatedAt`.

### Batch jobs run: findings, fixed

The first run found two problems. Both were fixed the same day and confirmed live by the second run.

1. **Profile views never counted towards the agent score.** The formula adds `memberViews`, but no code increased that counter. Now each signed-in USER or AGENT counts once per profile; own, anonymous and ADMIN visits do not count. In the second run the visits added 2 points to AGENT and 1 to AGENT2.
2. **A successful ranking run wrote no log line.** Each completed run now logs exactly one line. Run 1 logged `{"job":"RECALCULATE_RANKINGS","state":"completed","tours":4,"agents":2}` and run 2 the same with `"agents":1`. The switched-off worker logged none.

### Batch jobs run: not covered

Large volumes, several batch copies at once, stopping in the middle of a run, and the Docker or production setup. Integration tests cover paging beyond 100 bookings and several workers.

### Re-running the batch jobs collection

1. Start your own API as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman), on a new disposable database. Follow the same instructions for the environment, the image files and the ADMIN fixture.
2. In "Setup — Create tour1", replace the saved past departure with a `startDate` a few minutes ahead and a later `endDate`. Finish the setup folder before that departure.
3. Start the batch app with the same `MONGO_DEV` disposable database and its own `PORT_BATCH`. Never enable the jobs against a database whose bookings you want to keep.
4. After the departure, send the "job switched off" request. Restart the batch app with `BATCH_BOOKING_EXPIRY_ENABLED=true`, wait for the next full minute and send the rest of folder 1.
5. Run folder 2 in order, once: a repeated visit does not count again, so the numbers only match on fresh fixtures.
6. For folder 3, use `BATCH_RANKING_ENABLED=true` and wait for 01:00 Seoul time. The run used a small preload script to shift the batch process's clock instead.
7. Stop both servers, verify the exact database name before dropping it, and clear the environment values.

### Batch jobs run: cleanup

All started processes were stopped, both databases were dropped after exact-name checks, and no `tl_` test database is left on the cluster. The temporary folder was deleted. The repository's `uploads/` had 168 files before and after.

## Emailed verification and reset links — live run (2026-12-23)

- Collection: [triplink-email-links-live-2026-12-23.postman_collection.json](triplink-email-links-live-2026-12-23.postman_collection.json). It holds 59 requests in 5 folders: 4 setup requests without examples, then 55 saved examples. 50 are labelled `… (live)` and 5 are labelled `… (live, fault-injected)`. Access tokens and recovery codes are redacted, cookies are omitted, and link tokens appear only as variables.
- Email: the API sent real SMTP messages to a temporary mail server on the same computer. It stored them, could not forward them and refused connections from other computers. All addresses end in `.test`. TLS and a mail sign-in were required, and the API checked the server's certificate, a throwaway one it was told to trust.
- API: started from source with `NODE_ENV=test` and throwaway JWT secrets. Folders 0–3 used mail port 587 (STARTTLS) and database `tl_pmmail_a194103d66f9b48e06b39e15`; folder 4 used mail port 465 (TLS from the start) and `tl_pmmail_5c25aefa2473b7a90fe22daf`. Fixture members were found in exactly those databases before any direct database write.
- Requests were sent by a Node script over HTTP, not by the Postman app. The frontend page was checked in headless Chrome with a production build of a temporary copy of `tripLInk-next`. Browser results are recorded only here.

### Email links run: API results

All 59 requests and every check matched the expected result.

| Area | Live result |
| --- | --- |
| Emails | 11 of 11 arrived over TLS 1.3 with the right sender, recipient, subject and link. The encoded message splits each link across lines, so read the decoded text, not the raw source. |
| Verification request | No token → 401. Missing `X-TripLink-Auth` → 403. Not an email address → 400. Sign-in older than 5 minutes → 403 `REAUTHENTICATION_REQUIRED` (fault-injected). Sixth request in 15 minutes → 429. |
| Verification link | Works once; again → 401. Expired → 401 (fault-injected). Generating recovery codes cancels a pending link → 400. An address verified by another member → 409. The old address stays active until the new one is verified. |
| Forgot password | Email sent for the username and the verified address. None for a replaced address, an unverified account or an unknown username. All five replies are identical. Sixth request → 429. |
| Reset link | Works once; again → 401. Expired → 401 (fault-injected). Weak password → 400 and the link still works. Signs out both devices. Cancels the other pending reset link and all recovery codes (400). The verified address is kept. A reset token cannot verify an address → 401. |
| Mail server off (fault-injected) | Forgot password: the same reply. Verification request: 500 in this run, now 503 (finding 5). The verified address did not change, and new emails worked once the server was back. |

No link token, access token, cookie, recovery code, password or email address was found in the API logs.

### Email links run: frontend page results

The first browser run used only a desktop-size window (1100px), where both links worked. **On phone-size screens (767px and narrower) both links failed:** the page dropped the token and showed the "Send reset link" form. An earlier version of this section said the links worked without mentioning phones; that was wrong. The page was fixed later the same day in `tripLInk-next`.

The browser check was repeated after the fix with real emails, the real API and database `tl_pmmail_bea9f02342b1f3f792c1ec43`. All 50 checks passed: 24 at 390px, the same 24 at 1100px, a log scan and the database cleanup check.

| Area | Result at both sizes |
| --- | --- |
| Opening a link | Shows its own form and changes nothing until the button is pressed. |
| Using a link | Verifies the address or resets the password, and shows one success message. Mismatched passwords are refused in the page. |
| Used link | The API returns 401 and the page shows "This request has expired. Please try again." The password does not change. |
| Token | Gone from the address bar once the page loads. Not found in browser storage, the page, request URLs, `Referer` headers or the logs. Sent only to the two auth endpoints. |

Reloading the page after opening a link shows the "Send reset link" form, because the token is kept only in memory. Open the emailed link again to continue.

### Email links run: findings

Fixed on 2026-12-23 in `tripLInk-next`:

1. **The token stayed in the address bar.** The page removed it, then Next.js put it back about 13 ms later. A small script in `pages/_document.tsx` now takes it out before Next.js starts.
2. **A used link showed only "Something went wrong!".** Three API messages were missing from the English, Korean and Uzbek translation files.
3. **Submitting the page immediately after it opened could fail.** The buttons now stay disabled until the signed-in check finishes. The extra "Saved" message on this page is also gone.
4. **Both links failed on phone-size screens.** The shared layout rebuilt the whole page when it detected a phone, which lost the token. It now keeps one page for both sizes.

Fixed on 2026-12-23 in this repository:

5. **With the mail server off, a verification request returned a generic 500.** It now returns 503 with "Unable to send the verification email. Check the address and try again later.", and the page shows that text in all three languages. See [the check after the fix](#email-links-run-mail-server-failure-after-the-fix).
6. **Forgot-password response time revealed accounts with a verified email.** The reply was the same for everyone, but it took about 105 ms longer for these accounts, and one request was enough to guess right 93–97% of the time. The API now replies before it looks up the account. See [the measurements](#email-links-run-forgot-password-timing).

### Email links run: mail server failure after the fix

Run on 2026-12-23 with the real API, the temporary mail server and database `tl_pmmail_672d9030963c1986760f7fa8`. All 19 checks passed. The saved "verification/request — mail server off" example was replaced with this live reply; its Postman access token is a variable.

| Situation | Live result |
| --- | --- |
| Mail server stopped (fault-injected) | 503 `{"message":"Unable to send the verification email. Check the address and try again later.","error":"Service Unavailable","statusCode":503}`. The verified address did not change. |
| Mail server refuses the address (550, fault-injected) | The same 503. A mail server can refuse mail because of the address or its own settings, so the API does not say which. |
| Forgot password with the mail server stopped | 201 with the usual reply, unchanged. |
| Mail server running again | 201. The email arrived and the new address was verified. |
| API log | One warning per failure with only an error code, such as `ESOCKET`. No address, link or password. |
| Security page, mail server stopped | The new message in English, Korean and Uzbek at 390px, and in English at 1100px. The button works again afterwards. |
| Sixth request in 15 minutes | 429. The page now shows "Too many authentication requests. Please try again later." |

To test it in Postman:

1. Start your own API, a temporary mail server and a disposable database as in [the re-running steps](#re-running-the-email-links-collection-in-postman).
2. Sign in as any ACTIVE disposable member (USER, AGENT or ADMIN) less than 5 minutes before the request, and set `user3Token` to the access token and `user3Email` to a new `.test` address.
3. Stop the mail server and send `POST {{baseUrl}}/auth/email/verification/request` with `Origin: {{origin}}`, `X-TripLink-Auth: 1`, `Authorization: Bearer {{user3Token}}` and body `{"email": "{{user3Email}}"}`. This is a REST request, so there are no GraphQL Variables. Expect the 503 above.
4. Start the mail server and send it again. Expect 201 `{"success": true}` and one email.
5. Failed sends count towards the limit of five requests per 15 minutes, and towards the limit of three verification emails per member. Clean up as in the re-running steps.

### Email links run: forgot-password timing

Measured on 2026-12-23 before and after the fix, with the real API, the temporary mail server and a disposable database each time (`tl_pmtime_fadc5e3c237ce47bfcbbf23b` before, `tl_pmtime_8204d6fce43e4cc02a8eb412` after). Each measurement had two runs with 60 requests of each kind, sent one at a time in random order, each after the previous email had arrived. All 1,440 replies were the same 201 message, and an email arrived only for the two kinds that should get one.

| Identifier in the request | Email sent | Median before (run 1, run 2) | Median after (run 1, run 2) |
| --- | --- | --- | --- |
| Username with a verified email | Yes | 268 ms, 263 ms | 52 ms, 51 ms |
| Verified email address | Yes | 266 ms, 267 ms | 54 ms, 55 ms |
| Verified email of a blocked account | No | 215 ms, 210 ms | 55 ms, 56 ms |
| Username without a verified email | No | 160 ms, 163 ms | 51 ms, 55 ms |
| Unknown username | No | 157 ms, 160 ms | 52 ms, 56 ms |
| Unknown email address | No | 163 ms, 158 ms | 54 ms, 55 ms |

How often a guess from the response time of one request was right, in run 1 and run 2 (50% is pure luck). The cut-off time was chosen on half of the requests and tested on the other half.

| Guess | Before | After |
| --- | --- | --- |
| Is this email address verified or unknown? | 93%, 96% | 51%, 40% |
| Does this username have a verified email? | 94%, 97% | 50%, 49% |
| Is this the email of a blocked account or unknown? | 86%, 96% | 48%, 43% |
| Control: unknown username or unknown email? | 56%, 47% | 52%, 47% |
| Control: username without a verified email or unknown username? | 52%, 57% | 48%, 47% |

Above 60% in both runs was set in advance as the sign of a real leak. Chance alone gives about 40–60% here. Guesses from the median of five requests were right 95–100% of the time before the fix and 32–62% after it, where chance gives about 32–68%.

- **Cause:** for an eligible account, the API looked up the account again and saved the reset link before it replied. Those two steps took 51 and 53 ms here, which explained the whole gap.
- **Fix:** `forgot()` in `account-security.service.ts` replies right after the request-limit check and does everything else in the background. The reply now waits for the same single database step for everyone, so the distance to the database no longer matters.
- **What remains:** preparing and sending an email costs the API about 2.5 ms of work after the reply. This is not new: the API also sent the email after its reply before the fix. Small requests sent nonstop from the same computer for 300 ms after each reply, about 4,000 each time, gave a weak hint. Their average time guessed right 65–74% of the time from one forgot-password request and 74–87% from five. Treat these as lower limits, because about one email in five left after those 300 ms. It was not tested over the internet, where normal delays are much longer than 2.5 ms. Doing this work in a separate process would remove the hint.
- **Limits:** the requests came from the same computer as the API. The five-request numbers were worked out from the single requests. The request limit ran normally, but its stored counters were lowered in the disposable database so that all requests fit.
- **In Postman:** the saved `password/forgot` requests and replies are unchanged. The email now arrives a moment after the reply.

### Email links run: limit on reset emails

Since 2026-12-23 an account gets at most three reset emails in each 15-minute clock window, whichever IP address, username or email address the requests use ([rule and reasons](../account-security.md#gh-sessions-and-security)). It was checked the same day with the real API, the temporary mail server and database `tl_pmlimit_bf9473ccee9ec9666a864cb4`. All 10 checks passed.

| Situation | Live result |
| --- | --- |
| Seven requests for one account from seven IP addresses, by username and by email address | 201 with the usual reply every time. Three emails arrived. |
| Another account in the same window | 201, and its email arrived. |
| Newest link while the limit is reached | It reset the password. The new password signs in and the old one does not. |
| Six requests from one IP address in one window | Five times 201, then 429 `AUTH_RATE_LIMITED`, as before. |
| API log | "Password reset email was not sent (account limit reached)" for each of the four emails not sent. No username, address, link, password or IP address. |
| Stored counters | A hash, numbers and a date. No username, address or IP address. |

The IP addresses were simulated with the `X-Forwarded-For` header, so this API ran with `AUTH_TRUST_PROXY_HOPS=1`. The Postman test below does not need that.

To test it in Postman:

1. Start your own API, a temporary mail server and a disposable database as in [the re-running steps](#re-running-the-email-links-collection-in-postman), then run folders 0 and 1. USER now has the verified address `{{userEmail2}}`.
2. Instead of folder 2, send `POST {{baseUrl}}/auth/password/forgot` four times inside one 15-minute clock window with `Origin: {{origin}}`, `X-TripLink-Auth: 1` and body `{"identifier": "{{userNick}}"}`. Use `{{userEmail2}}` in some of them. No access token is needed. This is a REST request, so there are no GraphQL Variables.
3. Expect 201 with the same message four times, but only three emails and one new line in the API log.
4. Send it once more in the next window. Expect 201 and one email.
5. Expected rejections: 403 without `X-TripLink-Auth` or with an `Origin` that is not allowed, 400 for an empty identifier, and 429 for the sixth request from one IP address in a window.
6. Clean up as in the re-running steps.

### Email links run: limits on verification emails

Since 2026-12-23 a member can send at most three verification emails in each 15-minute clock window, and an address can receive at most six from all members together. The limit per IP address is unchanged ([rule and reasons](../account-security.md#gh-sessions-and-security)). It was checked the same day with the real API, the temporary mail server and database `tl_pmverify_a403202bfd0a9a71a1b80cfd`. All 18 checks passed.

| Situation | Live result |
| --- | --- |
| Member A sends to three addresses, two of them with a `+tag` | 201 three times, and three emails. |
| A's fourth request | 429 `AUTH_RATE_LIMITED`, and no email. |
| B sends three times and C once to the address that A had used with tags | 201 every time. That mailbox got six emails in total. A's refused request had not counted. |
| D sends to that address | 429, and no email. |
| D sends to another address | 201, and an email. |
| A's first link, while A is over the limit | It verified the address. A reset email then arrived there. |
| Two members send six requests from one IP address, each within the member and address limits | Five times 201, then 429. |
| Stored counters | Only a hash, numbers and a date. |
| API log | No username, address, link, password or IP address. |

The IP addresses were simulated with the `X-Forwarded-For` header, so this API ran with `AUTH_TRUST_PROXY_HOPS=1`. The main Postman test below (steps 1–5) does not need that.

To test it in Postman:

1. Start your own API, a temporary mail server and a disposable database as in [the re-running steps](#re-running-the-email-links-collection-in-postman), then run only folder 0. It signs up USER and USER2. Continue within 5 minutes of that sign-up, because the endpoint needs a recent sign-in, and stay inside one 15-minute clock window.
2. With `Authorization: Bearer {{device1Token}}`, `Origin: {{origin}}` and `X-TripLink-Auth: 1`, send `POST {{baseUrl}}/auth/email/verification/request` four times with body `{"email": "{{userEmail}}"}`. Any role may do this. It is a REST request, so there are no GraphQL Variables.
3. Expect 201 `{"success": true}` and an email three times, then 429 `{"message":"Too many authentication requests. Please try again later.","authCode":"AUTH_RATE_LIMITED"}` and no email.
4. Send it once with `{{user2Token}}` instead. Expect 201 and an email, because USER2 has their own limit.
5. Other rejections: 401 without a token, 403 without `X-TripLink-Auth` or with an `Origin` that is not allowed, 400 for something that is not an email address, and 429 for the sixth request from one IP address in a window. A sign-in older than 5 minutes gets 403 `REAUTHENTICATION_REQUIRED`. Test that one in a new window, because steps 2–4 use all five requests of the IP address.
6. The address limit cannot be reached from one computer in the setup above, because the IP limit of five comes first. To test it, start the API with `AUTH_TRUST_PROXY_HOPS=1` and send a different `X-Forwarded-For` header with each request. In a new window, with recent sign-ins, send one address three times as USER, three times as USER2 and once as a third member (folder 4 has a sign-up for USER3). Expect 429 for the last request. Never do this on a public server.
7. Clean up as in the re-running steps.

### Email links run: not covered

Real mail providers, spam filtering, delivery delays, production HTTPS, other browsers and physical phones. Phone size was tested in headless Chrome at 390px.

### Re-running the email links collection in Postman

1. Run a local mail server that stores messages without forwarding them, on port 587 with STARTTLS or 465 with TLS. The API accepts only these ports and checks the certificate, so start the API with `NODE_EXTRA_CA_CERTS` pointing to the test certificate.
2. Start your own API as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman), with `SMTP_ENABLED=true`, the matching `SMTP_*` values and `EMAIL_FROM`.
3. Import the collection, select a disposable environment, and set `baseUrl`, `origin` and fresh usernames and `.test` addresses.
4. Run folders 0–3 in order inside one 15-minute clock window. After each email, copy the token into the variable named in the next request's description. Send each verification request only once: in folder 1, USER uses all three verification emails that one member can send in a window.
5. Run folder 4 in the next window, or on another disposable database. Follow the descriptions for the database changes and for stopping the mail server. Start it again before "password/forgot — mail server on again". Send each `password/forgot` request in this folder only once: together they use all three reset emails that USER3 can get in one window, and the failed one counts too. Send each verification request in this folder only once as well: USER3 uses all three of their verification emails, and the failed one counts. The request with the old sign-in is refused with 403 and does not count towards this limit.
6. Clean up: stop the servers, verify the exact database name before dropping it, and delete the stored emails, the certificate and the environment values.

### Email links run: cleanup

All started processes were stopped, every `tl_pmmail_` database was dropped after an exact-name check, and no `tl_` test database is left on the cluster. The temporary folder was deleted. The repository's `uploads/` had 168 files before and after.

## Current-password checks — live run (2026-12-23)

Since 2026-12-23 a session can check the current password at most ten times in each 15-minute clock window (starting at :00, :15, :30 and :45). The password change (`updateMember`) and the identity check (`/auth/security/reauthenticate`) share this limit ([rule and reasons](../account-security.md#gh-sessions-and-security)). It was checked the same day with the real API and database `tl_pmguess_361360d7bb9f76a9b80f3e9e`. All 13 checks passed. A Node script sent the requests, and no Postman collection was saved.

| Situation | Live result |
| --- | --- |
| Five wrong password changes in one session | HTTP 200 with `UNAUTHENTICATED` "Current password is incorrect!" each time. The code is `BAD_REQUEST` since later that day ([results](#current-password-checks-run-messages-in-the-forms)). |
| Five wrong identity checks in the same session | 400 each time. |
| Then the right password, in both places | Password change: HTTP 200 with `AUTH_RATE_LIMITED`. Identity check: 429 `AUTH_RATE_LIMITED`. |
| The same session at the limit | Still signed in, and other profile changes work. |
| The member's other session, same window | It changed the password. That signed the first session out, and only the new password signs in. |
| A new sign-in, same window | It has its own limit: the identity check gives 201. |
| 30 wrong password changes at the same moment from 30 IP addresses | Ten were checked and 20 got `AUTH_RATE_LIMITED`. |
| Stored counters and API log | Counters: a hash, numbers and a date. Log: no username, password, token or IP address. |

The IP addresses were simulated with the `X-Forwarded-For` header, so this API ran with `AUTH_TRUST_PROXY_HOPS=1`. The Postman test below does not need that.

To test it in Postman:

1. Start your own API with a disposable database as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman). Sign up a disposable USER and set `userToken` to its access token. Any role may use this operation. Stay inside one 15-minute clock window.
2. Send `POST {{baseUrl}}/graphql` with `Authorization: Bearer {{userToken}}` and this operation:

   ```graphql
   mutation ChangePassword($input: MemberUpdate!) {
     updateMember(input: $input) { accessToken member { _id memberNick } }
   }
   ```

   ```json
   {"input":{"passwordChange":{"currentPassword":"not the right password","newPassword":"A different travel passphrase!"}}}
   ```

3. Send it ten times. Expect HTTP 200 with `Current password is incorrect!` and code `BAD_REQUEST` each time.
4. Put the right password in `currentPassword` and send it again. Expect HTTP 200 with `Too many authentication requests. Please try again later.` and code `AUTH_RATE_LIMITED`. The password does not change.
5. Send `POST {{baseUrl}}/auth/security/reauthenticate` with the same token, `Origin: {{origin}}`, `X-TripLink-Auth: 1` and body `{"password": "<the right password>"}`. Expect 429 `AUTH_RATE_LIMITED`.
6. Sign in again, set `userToken` to the new access token and repeat step 4. Expect a new `accessToken`: the password has changed.
7. Clean up: stop the API, and verify the exact database name before dropping it.

### Current-password checks run: messages in the forms

Later on 2026-12-23 the code for a wrong current password changed from `UNAUTHENTICATED` to `BAD_REQUEST`, because the member is still signed in. The message and HTTP 200 stayed the same. The frontend forms got their own messages for five mistakes in the same task.

This was checked with the real API, database `tl_pmmsgs_14cca0e92c3f51b61d50d594` and a production build of a temporary copy of `tripLInk-next` in headless Chrome. All 79 checks passed. The page checks were repeated in English, Korean and Uzbek at 390px and 1100px.

| Situation | Live result |
| --- | --- |
| Steps 3 to 6 above, sent by a script | Ten wrong passwords: HTTP 200 with `BAD_REQUEST`. Then `AUTH_RATE_LIMITED` for the password change and 429 for the identity check. After a new sign-in the password changes. |
| `updateMember` with an invalid token | Still `UNAUTHENTICATED`. |
| Profile and security pages: wrong current password, unchanged password, very common password | Each mistake has its own message. |
| Security page, then the right password | The password is saved and the member stays signed in. Only the new password signs in. |
| Sign-in page, wrong password | "Invalid nickname or password!", no longer "Please login again." |
| Sign-up and profile pages, taken username | "Nickname, email, or phone is already in use!" |
| Sign-up page, very common password | "Use a stronger password with 12–1024 characters. Spaces and passphrases are welcome." |

**Found, and fixed [later that day](#form-messages-next-to-the-pressed-button):** the sign-up, profile and security forms showed the message at the top. With the pressed button in the middle of the screen, the message was outside the visible area at both sizes, so the member had to scroll up to see it. The sign-in form did not have this problem.

The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Form messages next to the pressed button

Later on 2026-12-23 `tripLInk-next` was changed so that each form message appears directly above the pressed button. The page scrolls only if the message is not fully visible. The API did not change.

This was checked with the real API, database `tl_pmplace_06173c47156f1db5539914ef` and a production build of a temporary copy of the frontend in headless Chrome. All 240 checks passed: English at 390px and 1100px, Korean and Uzbek at 390px, all with a screen height of 844px.

| Situation | Live result |
| --- | --- |
| Sign-in, sign-up, profile, security, tour and article forms, with the button near the top, middle and bottom of the screen | One message, fully visible and not covered by the header or the chat buttons. |
| Enter pressed in a field further up | The page scrolls to the message. |
| Button in the middle of the screen | The message appears and the page does not move. |
| Rejected image on the profile, tour and article forms | The message is above the upload button. |
| Security page: identity, password, other devices, recovery codes | Each message is in the section that was used. |
| Valid tour draft at 1100px | The draft is still saved. |

Only rejected files were uploaded, so `uploads/` did not change. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Clear messages for rejected images and article titles

Later on 2026-12-23 `tripLInk-next` got its own texts for a refused image and a wrong article title. The API did not change: it still answers HTTP 200 with `BAD_REQUEST` and "Please provide jpg, jpeg or png images!" or "articleTitle must be longer than or equal to 3 characters".

This was checked with the real API, database `tl_imgmsg_18a20653cecd051a83193828` and a production build of a temporary copy of the frontend in headless Chrome. All 213 checks passed, in English, Korean and Uzbek at 390px and 1100px.

| Situation | Live result |
| --- | --- |
| Text file named `.jpg`, PNG named `.jpg` and WebP named `.jpg` on the profile, tour and article forms | "A selected file is not a real JPEG or PNG image, or its name has the wrong ending. Choose another file." |
| Good and refused tour image together | The same message, and no image is stored. |
| "Insert image" in the article editor, refused file | The same message below the editor. The page scrolls to it. |
| Server unreachable during an upload | "Unable to reach the server. Please retry." |
| Article title "ab" with spaces | "The title needs 3–50 characters. Spaces at the start and end do not count." |
| Article without text, Enter pressed in the title, twice | "Write at least 3 characters of article text." is scrolled into view both times. |
| Good images and a valid article | The images are stored and shown, and the article is saved. |

The servers and Chrome were stopped, the database was dropped after an exact-name check, and the test images were deleted with their temporary folder.

#### Clear texts for the remaining API errors

On 2026-12-24 the API got one new message, and `tripLInk-next` got its own texts for the API errors that still showed "Something went wrong!".

`createBooking` and `confirmBooking` now answer HTTP 200 with `BAD_REQUEST` "This departure does not have enough seats left or can no longer be booked." when seats are missing or the departure has started. A group larger than the tour allows still gets "Not Allowed Request!".

This was checked with the real API, database `tl_errtext_116519f8c1a4526b18af3a2f` and a production build of a temporary copy of the frontend in headless Chrome. All 151 checks passed, in English, Korean and Uzbek at 390px and 1100px.

| Situation | Live result |
| --- | --- |
| Traveler books two seats while the agent confirms someone else's booking and leaves one | "This departure does not have enough seats left or can no longer be booked." Nothing is saved. One seat can still be booked. |
| Agent confirms a second request for two people with one seat left | The same message. The request stays `PENDING`. |
| `name@gmail` at sign-up and as recovery email | "Enter a full email address, such as name@example.com." |
| One-letter full name with a space, at sign-up and on the profile | "The full name needs 2–100 characters. Spaces at the start and end do not count." |
| Username of only spaces on the profile | "Choose a username with 3–30 letters, numbers, underscores, periods or hyphens." |
| 21 favorite destinations | "Use up to 20 destinations with up to 100 characters each." |
| Itinerary day with the title "A" | "Each itinerary day needs a title with 2–120 characters and a description with 5–2,000 characters." |
| 21 languages on a tour | "A list is too long. …" with the limits |
| Blocked member signs in | "This account is not available." |
| Admin completes a tour too early, or with an open booking | "Cannot complete a tour before all departures have ended." or "Cannot complete a tour with unsettled bookings." |
| Server unreachable on the security and recovery pages | "Unable to reach the server. Please retry." On the security page the member stays signed in and the next try works. |
| Correct booking, profile, tour and sign-up after these errors | Saved. |

The live check also found that the `/auth` REST endpoints send refused fields as a list: `{"message":["email must be an email"],"error":"Bad Request","statusCode":400}`. The frontend now reads both forms.

Role changes, the blocked status, tour publication and past departure dates were set directly in the disposable database. No email was sent. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Visible messages for bookings and tour lists

Later on 2026-12-24 `tripLInk-next` got visible messages for booking and tour actions. The API did not change.

This was checked with the real API, database `tl_bookmsg_b9570227a716c98f8f56f3a4` and a production build of a temporary copy of the frontend in headless Chrome. All 459 checks passed, in English, Korean and Uzbek at 390px and 1100px. A second run in Uzbek with every card button at the bottom edge of the screen (database `tl_bookmsg_db5b3129cde1c13a767161b1`) passed all 156 checks. The page had to scroll for 17 of its 40 messages.

| Action | Live result |
| --- | --- |
| Agent confirms, rejects or completes a booking; traveler pays, cancels or reviews; admin expires or refunds | "Saved" on the same card. The card stays on the page while the list reloads. |
| Agent confirms with too few seats | "This departure does not have enough seats left or can no longer be booked." below the button. The booking stays `PENDING`. |
| Agent confirms after the traveler cancelled; traveler cancels a booking that was cancelled in another window | "This record changed. Refresh and try again." The card now shows "Cancelled" and no longer has the button. |
| Agent confirms a booking, or submits a tour for approval, in a filtered list | The card leaves the list, and "Saved" appears above it. Changing the filter removes the message. |
| Cancel in the question before a payment, refund or tour status change | No message, and nothing changes in the database. |
| Server unreachable during a payment | "Unable to reach the server. Please retry." on the card. The list stays. |
| Traveler books two seats after someone else took them | The message appears above "Request booking", and the page shows the one seat that is left. |
| Traveler books that seat | One message with the booking code. |
| Traveler books again after the tour sold out | "This record is unavailable.", and the page says that the tour is not available for booking. |
| Admin completes a tour too early or with an open booking, or features a tour | The reason or "Saved" on that tour. |

Role changes, published tours, past dates and some paid or completed bookings were set directly in the disposable database. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Visible messages for reviews, articles and comments

Later on 2026-12-24 `tripLInk-next` got visible messages for reviews, articles and comments. The API did not change.

This was checked with the real API, database `tl_commsg_ce3954615d9380d0d3a28ea3` and a production build of a temporary copy of the frontend in headless Chrome. All 765 checks passed, as traveler, agent and admin, in English, Korean and Uzbek at 390px and 1100px. The pressed button was at the top, in the middle or at the bottom of the screen. The page had to scroll for 90 of the 152 messages.

| Action | Live result |
| --- | --- |
| Traveler saves a review; admin hides a review or shows it again | "Saved" below the buttons of that review. |
| Traveler removes a review | "Saved" on that review. It now says "Deleted" and has no buttons. |
| Traveler saves a review that an admin just hid; admin hides a review that the traveler just removed | "This record is unavailable." The card shows the current status and has no buttons. |
| Cancel in the question before a removal, payment, refund or tour status change | No message, an older message goes away, and nothing changes in the database. |
| Traveler posts a comment, also from page 2 | "Saved" directly below "Post comment". Page 1 opens with the new comment. |
| Traveler edits a comment right after posting | One message, on that comment. |
| Traveler deletes a comment, or one that an admin just removed | The comment leaves the list. "Saved" or "This record is unavailable." appears above the list. |
| Agent saves an edited article or tour draft | The form closes, and "Saved" appears on that card. |
| Agent deletes an article, or one that was just deleted in another session | The article leaves the list, and the message appears above it. Changing the category removes the message. |
| Admin deletes a comment, then removes it permanently | "Saved" on the comment, which now says "Deleted"; then "Saved" above the comments. |
| Admin deletes an article, then removes it permanently from the "Deleted" list | "Saved" above the list both times. The permanent removal also closes the comments of that article. |
| Server unreachable while saving a review or comment, deleting an article, or liking a story | "Unable to reach the server. Please retry." below the button. The list and the typed text stay. |
| Like after the connection is back | The like is saved without a message. |

Earlier runs of this script failed on mistakes in the script, not in the website. One is useful to know: Chrome's offline switch can react late, so that a request right after switching the connection on still fails. The script now waits until a plain request succeeds.

Role changes, published tours, past dates, paid or completed bookings, some creation dates and twelve comments were set directly in the disposable database. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Visible messages for members, profiles and the Help Center

Later on 2026-12-24 `tripLInk-next` got visible messages for follower lists, the agents page, profiles, favorites, admin members and the Help Center. The comments in the admin article list now open inside their article. The API did not change.

This was checked with the real API, one database per language (`tl_membmsg_4296a6633f804b3951906594`, `tl_membmsg_e27418459bcda8b62a146cd3` and `tl_membmsg_977b26d81472188f60b0ca29`) and a production build of a temporary copy of the frontend in headless Chrome. All 4,395 checks passed, as traveler, agent and admin, in English, Korean and Uzbek at 320px, 390px, 768px, 1100px and 1440px. The pressed button was at the top, in the middle or at the bottom of the screen. Each of the 735 messages was the only one, in the right language, completely visible and in the right place.

| Action | Live result |
| --- | --- |
| Traveler follows or unfollows someone in the follower list | "Member followed" or "Member unfollowed" on that person's card. The list stays in place. |
| Traveler follows a member who was just blocked | The card leaves the list, and "This record is unavailable." appears above it. |
| Traveler unfollows the last person on page 2 | Page 1 opens with "Member unfollowed" above the list. The list never looks empty. |
| Traveler follows or unfollows an agent | "Agent followed" or "Agent unfollowed" on that card. The last agent moves to the top, and the page scrolls to the card. When an agent moves from page 2 to page 1, the message appears above the list. |
| Follow or like on an agent or member profile | No message when it works. Without a connection, one reason directly below the two buttons. |
| Traveler saves a tour or removes it from the favorites | "Added to favorites" or "Removed from favorites" below the button. If the tour was already saved in another window, "Save tour" removes it, and the message says so. |
| The favorites cannot be loaded | "Unable to reach the server. Please retry." in the selected language. After "Retry" the button works. |
| Agent saves an edited article or tour draft | "Saved" on that card. The title of the card is visible as well. |
| Admin saves a member | "Saved" below "Save member", and the table stays in place. A nickname in use shows "Nickname, email, or phone is already in use!". A nickname with 30 characters is accepted. A member with an old two-character nickname keeps it when the role changes. |
| Admin saves a member who was just removed | "This record is unavailable." above the table. |
| Admin saves a member, and only the reload of the table fails | "Saved" above the reason. After "Retry", "Saved" is in the editor. |
| Admin copies a member ID | "Member ID copied" below that member, and the right ID is on the clipboard. If Chrome refuses it: "Could not copy the member ID. Allow clipboard access in your browser and try again." |
| Admin refreshes the members without a connection | The reason appears once. |
| Admin creates a FAQ or a notice | "Saved" on the new entry: on page 2 for the FAQ, on page 1 for the notice. Without a connection, the reason appears above the buttons of the window, and the typed text stays. |
| Admin publishes, unpublishes or edits an entry on page 2 | "Saved" on that entry. Page 2 stays open. |
| Admin deletes an entry | The window closes. Without a connection, the reason is on the entry. If the entry was just deleted in another session, "This record is unavailable." appears above the list. After the last entry of page 2, page 1 opens with "Saved" above the list. |
| Admin opens the comments of an article | They open inside that article. After deleting one, "Saved" is on that comment, and the comments stay open. "Close comments" closes them. |

The first run at 1440px found one mistake: in Uzbek the header is higher there and covered the edge of a message at the top. The distance was corrected, and all widths were checked again.

Roles, members, follows, tours, articles, comments, Help Center entries and the changes "in another session" were set directly in the disposable databases. The sign-up limit was also reset there between runs. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Text fields that grow with their text

Later on 2026-12-24 `tripLInk-next` got text fields that grow with their text. Before, long text spilled out of fields with several lines and covered the fields and buttons next to them. The API did not change.

This was checked with the real API, one database per language (`tl_fields_5e84bf68d945fb1306689752` for English and `tl_fields_509dfc2eaf3c402ad3fbe1e3` for Uzbek) and a production build of a temporary copy of the frontend in headless Chrome. All 232 checks per language passed, as traveler, agent and admin, at 320px, 390px and 1100px. In every field the text stayed inside its box and covered nothing, and the page was never wider than the screen.

| Action | Live result |
| --- | --- |
| Admin creates a FAQ with 1,000 characters | "Content" is 301px high on a phone (12 lines) and 255px at 1100px. "Title", the choices and "Save" are free. Without a connection, the reason is completely visible above the buttons. |
| Admin edits FAQs with 150, 1,000 and 10,000 characters | "Content" shows 6 to 12 lines. The end of the text can be reached and changed. The full text is stored. |
| Admin edits the FAQ with 10,000 characters at 320 × 568px | "Title" and "Save" can be reached by scrolling the window, and the entry is stored. |
| Admin refunds a booking with a reason of 500 characters | At 390px the field grows from 48px to 301px. The reason is stored. |
| Traveler posts a comment with 100 characters | At 390px the field grows from 48px to 117px. After posting it is 48px again. |
| Traveler cancels a booking with a reason of 500 characters | At 390px the field grows from 48px to 347px. The reason is stored. |
| Traveler writes or edits a review with 2,000 characters | The whole text is visible: 1,313px at 390px, 531px at 1100px. The review is stored. |
| Traveler sends 900 characters in the shared chat | The field grows from 48px to 108px (4 lines) and then scrolls. "Send" stays free. After sending it is 48px again. |
| Traveler types 700 characters for the AI assistant | The field grows to 104px (4 lines) and then scrolls. Nothing was sent to the AI. |
| Agent opens the rejection reason, the profile and the tour form | The same heights as with the old frontend. |

The first Uzbek run reported one failure at 320px, and the mistake was in the script: the hint of the AI assistant needs two lines there, so the empty field is 64px high. The expectation was corrected, and 320px was checked again. For comparison, the same script ran with the old frontend in its own database (`tl_fields_0bbc7b520a091e45ecef5280`) and reported 95 failures.

Roles, the tour, bookings, one review, the article and three FAQs were set directly in the disposable databases, and the sign-up limit was reset there between runs. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Outdated member edits by admins

Later on 2026-12-24 `updateMemberByAdmin` got two optional input fields, `expectedMemberType` and `expectedMemberStatus`: the role and status that the admin saw. The edit is refused when the member has others by now. Requests without these fields, such as the saved examples in the older collections, work as before.

These requests were sent to the real API with a disposable database (`tl_outdated_d438595975c12e262a9ea2f8`), by script and not in Postman. They used the token of an ADMIN and a member who was `USER` and `ACTIVE` at the start:

| Request, in this order | Live result |
| --- | --- |
| `memberStatus: BLOCK`, expected `USER` and `ACTIVE` | HTTP 200, the member is `USER` and `BLOCK` |
| `memberType: AGENT`, expected `USER` and `ACTIVE` (outdated) | HTTP 200, `CONFLICT` "The role or status of this member has changed. Check the current values and save again." Nothing is saved. |
| `memberType: AGENT`, expected `USER` and `BLOCK` | HTTP 200, the member is `AGENT` and `BLOCK` |
| `memberType: USER` and `memberStatus: ACTIVE`, no expected values | HTTP 200, the member is `USER` and `ACTIVE` |
| Only the expected values | HTTP 200, `BAD_REQUEST` "Provide at least one field to update!" |
| A member ID that does not exist | HTTP 200, `NOT_FOUND` "No data found!" |
| `expectedMemberStatus: GONE` | HTTP 400, `BAD_USER_INPUT` |
| The token of a USER, or no token | HTTP 200, `FORBIDDEN` or `UNAUTHENTICATED` |

The website was checked with one database per language (the one above for English, `tl_outdated_69820c91bb6b837466336e36` for Korean and `tl_outdated_f19472a8e2de45491dcc9ec9` for Uzbek) and a production build of a temporary copy of the frontend in headless Chrome. Two admins were signed in at the same time. All 144 checks passed, in three languages at 390px and 1100px.

| Action | Live result |
| --- | --- |
| Admin B blocks a member, then admin A saves a new role in an editor that was already open | A sees the reason below "Save member", and the editor and the table show the block. The member stays blocked. After A saves again, the member has the new role and is still blocked. |
| Both admins save a different status at the same moment | One sees "Saved", the other one the reason. The first save stays, and both see its status. |
| Admin A changes only the nickname while admin B blocks the member | "Saved". The member has the new nickname and stays blocked. |
| The member edits the own profile while the editor is open | "Saved". Both changes stay. |
| Admin renames a deleted member or changes the role | "Saved". The deletion date stays. After the status is `ACTIVE` again, there is no deletion date. |
| The table shows only active members, and the member is blocked in the meantime | The member leaves the table, and the reason is above it. |
| Admin opens the own account | Role and status are locked. The nickname can be changed. |

For comparison, the same script ran with the previous frontend and the new API (`tl_outdated_fcc2462d7362997be30b64fa`). Saving still worked, but the blocked member was unblocked without a message, both simultaneous saves said "Saved", and a new nickname changed the deletion date.

At 390px the first run could not press the fields, because the script always clicked their middle, which is outside the screen there. It now clicks a visible part, as a person does.

The admin roles, five test members, the starting role and status of the sixth one and the deletion date were set directly in the disposable databases, and the sign-up limit was reset there. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Outdated edits of Help Center entries

Later on 2026-12-24 `updateHelpEntry` got one optional input field, `expectedUpdatedAt`: the `updatedAt` that the admin saw. The edit is refused when the entry has changed since then. Requests without this field, such as the saved examples in the older collections, work as before.

These requests were sent to the real API with a disposable database (`tl_helpedit_2f8cbd9adc454a8e361f3710`), by script and not in Postman. They used the token of an ADMIN and a new FAQ draft. The operation and the Variables are in [Help Center](../help-center.md#publish-edit-unpublish):

| Request, in this order | Live result |
| --- | --- |
| A new title, with the time of the created entry | HTTP 200, the title is saved and `updatedAt` is new |
| A new text and `noticeStatus: ACTIVE`, with the same time (outdated) | HTTP 200, `CONFLICT` "This entry has changed. Load the current version and try again." Nothing is saved. |
| A new text, with the current time | HTTP 200, the text is saved |
| `noticeStatus: ACTIVE`, without a time | HTTP 200, the entry is published |
| Only the time | HTTP 200, `BAD_REQUEST` "At least one update field is required" |
| `expectedUpdatedAt: null` | HTTP 200, `BAD_REQUEST` "expectedUpdatedAt must be a Date instance" |
| `expectedUpdatedAt: "yesterday"` | HTTP 400, `BAD_USER_INPUT` |
| The token of a USER, or no token | HTTP 200, `FORBIDDEN` or `UNAUTHENTICATED` |
| An edit after the entry was deleted | HTTP 200, `NOT_FOUND` "Help entry not found" |

The website was checked with one database per language (the one above for English, `tl_helpedit_85475277f879d358e69d61d8` for Korean and `tl_helpedit_a11d184a5edb2708b888827e` for Uzbek) and a production build of a temporary copy of the frontend in headless Chrome. Two admins were signed in at the same time. All 324 checks passed: FAQs and notices, in three languages at 390px and 1100px.

| Action | Live result |
| --- | --- |
| Admin B saves a new title and text, then admin A saves an entry that was already open | The version of B stays. The window of A stays open with the typed text, and the reason is above the buttons. The list behind shows the version of B. |
| A presses "Save" again | Refused again. |
| A closes the window, opens the entry again and saves | The window shows the version of B. "Saved". |
| Admin B takes the entry offline while A edits it | The save of A is refused, and the entry stays offline. |
| Both admins save at the same moment | One sees "Saved", the other one the reason. The first save stays, and the other window keeps its text. |
| Admin B deletes the entry while A edits it | "This record is unavailable." The typed text stays, and the entry leaves the list. |
| The same with a text of 10,000 characters | The reason is completely visible above the buttons, and both texts are unchanged. |
| "Publish", "Unpublish", "Delete permanently" and new entries | As before, with "Saved". |

For comparison, the same script ran with the previous frontend and the new API (`tl_helpedit_b86ce2cb1b67bf9f759d60af`). Saving still worked, but the text of admin B was lost without a message, and an entry that B had taken offline was published again.

In the first run the script did not recognize the question before a removal, although it was open. After this was corrected in the script, all checks were run again.

The admin roles and six test entries for each run were set directly in the disposable databases, and the sign-up limit was reset there. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Tour approval

Later on 2026-12-24 `updateTourByAdmin` got one optional input field, `expectedUpdatedAt`: the `updatedAt` that the admin saw. The change is refused when the tour has changed since then. Requests without this field, such as the saved examples in the older collections, work as before. In addition, `updateTour` no longer changes the content of published tours.

These requests were sent to the real API with a disposable database (`tl_approval_c740740da3703368296419fc`), by script and not in Postman. They used the tokens of an ADMIN, an AGENT and a USER and tours of this agent.

Approval by the ADMIN:

```graphql
mutation UpdateTourByAdmin($input: TourAdminUpdate!) {
  updateTourByAdmin(input: $input) { _id tourTitle tourPrice tourStatus tourFeatured updatedAt }
}
```

```json
{ "input": { "tourId": "<PENDING tour ID>", "tourStatus": "ACTIVE", "expectedUpdatedAt": "<updatedAt from getAllToursByAdmin>" } }
```

| Request | Live result |
| --- | --- |
| The agent changes the price of the waiting tour, then the admin approves with the time from before | HTTP 200, `CONFLICT` "This tour has changed. Check the current version and try again." Nothing is saved. |
| Approval with the current time | HTTP 200, `ACTIVE` with the new price |
| Approval without a time | HTTP 200, `ACTIVE` |
| `tourStatus: DRAFT` with an outdated time | HTTP 200, `CONFLICT`. Nothing is saved. |
| Only the time | HTTP 200, `BAD_REQUEST` "Provide at least one field to update!" |
| `expectedUpdatedAt: null` | HTTP 200, `BAD_REQUEST` "Bad Request" |
| `expectedUpdatedAt: "yesterday"` | HTTP 400, `BAD_USER_INPUT` |
| The token of an AGENT or a USER, or no token | HTTP 200, `FORBIDDEN` or `UNAUTHENTICATED` |
| A tour that does not exist | HTTP 200, `NOT_FOUND` "No data found!" |

Changes by the AGENT:

```graphql
mutation UpdateTour($input: TourUpdate!) {
  updateTour(input: $input) { _id tourTitle tourPrice tourStatus updatedAt }
}
```

| Variables | Live result |
| --- | --- |
| `{ "input": { "tourId": "<ACTIVE tour ID>", "tourTitle": "New title" } }` | HTTP 200, `FORBIDDEN` "Published tours cannot be edited. Only their status can be changed." Nothing is saved. |
| The same with `"tourStatus": "ACTIVE"` or `"CANCELLED"` | The same refusal |
| A new `tourDescription` for a `SOLD_OUT` tour | The same refusal |
| A new title and `"tourStatus": "PENDING"` for an `ACTIVE` tour | HTTP 200, `PENDING` with the new title |
| Only `"tourStatus": "CANCELLED"` for an `ACTIVE` tour | HTTP 200, `CANCELLED` |
| Only the `tourId` | HTTP 200. Nothing changes except `updatedAt`. This was so before and was fixed later that day, see [the next section](#empty-tour-updates-and-incomplete-waiting-tours). |

The website was checked with one database per language (the one above for English, `tl_approval_32ad3c40210bb2c6820b7b53` for Korean and `tl_approval_0b7114e0f87d73c9e8cd8db8` for Uzbek) and a production build of a temporary copy of the frontend in headless Chrome. An admin and an agent were signed in at the same time. All 198 checks passed, in three languages at 390px and 1100px.

| Action | Live result |
| --- | --- |
| The admin looks at the list | A waiting tour has "View tour", but no "Publish". The buttons of the other tours are as before. |
| "View tour" | The whole tour opens at its beginning, with photos. The decisions are next to it, on phones below it. There is no booking form. |
| "Publish" | "Saved" on the card, and the tour is public. |
| The agent changes title and price while the tour is open, then the admin presses "Publish" | Not published. The current version appears, and the reason is at the buttons. A second "Publish" publishes this version. |
| The agent returns the tour to draft, then the admin presses "Publish" (list filtered by "Pending") | Not published. The tour leaves the list, and the reason is above the list. |
| The agent changes the tour, then the admin presses "Draft" | "Saved". |
| The agent saves an edit after the approval | "This tour is published, so it can no longer be edited." The typed text stays, and the published tour is unchanged. |
| The admin publishes and the agent saves at the same moment | The approval was first in all six runs, and the save was refused. The other order is covered by an automated API test. |
| "Resubmit for approval", "Feature", "Cancelled" and "Back to tours" | As before. |

For comparison, the same script ran with the previous frontend and the new API (`tl_approval_34eee105c44d0f7020b4ac56`). The list showed neither description nor price, and the version that the admin had not seen was published. The public tour page of both frontends was compared with the same active and the same sold-out tour at both widths: the HTML, the position of every element and the pictures were equal.

The first run found a real error: the page crashed when the tour view closed (see [the log](../COMPLETED_TASKS.md#tour-approval-only-the-version-that-the-admin-saw--2026-12-24)). It also had two mistakes in the script: it waited in the wrong way for the tour form, and it took the Korean "No reviews yet" for the review section. After the corrections, all checks were run again.

The roles, the tours and their statuses were set directly in the disposable databases, and the sign-up limit was reset there. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Empty tour updates and incomplete waiting tours

Later on 2026-12-24 `updateTour` was corrected: it refuses requests without any change, and a waiting tour keeps its required content also when the request does not contain the status. The operation is the same as in [the section above](#tour-approval).

These requests were sent to the real API with a disposable database (`tl_empty_96cacd627daf5ce3f951c9fa`), by script and not in Postman. They used the tokens of two AGENTs and a USER. Nothing was saved after any refusal, and `updatedAt` stayed the same.

| Variables, sent by the owner | Live result |
| --- | --- |
| `{ "input": { "tourId": "<tour ID>" } }` for a `DRAFT`, `PENDING` or `ACTIVE` tour | HTTP 200, `BAD_REQUEST` "Provide at least one field to update!" |
| The same for a `CANCELLED` tour | HTTP 200, `FORBIDDEN` "Not Allowed Request!" |
| The same for a missing tour, or with the token of another agent | HTTP 200, `NOT_FOUND` "No data found!" |
| The same with the token of a USER, or without a token | HTTP 200, `FORBIDDEN` or `UNAUTHENTICATED` |
| `{ "input": { "tourId": "<PENDING tour ID>", "tourImages": [] } }` | HTTP 200, `BAD_REQUEST` "Bad Request" |
| The same with `"tourAvailableDates": [], "tourAvailableSeats": 0` or `"tourItinerary": []` | The same refusal |
| A new `tourTitle` for a `PENDING` tour | HTTP 200, the title is saved |
| `"tourStatus": "DRAFT"` and `"tourImages": []` together for a `PENDING` tour | HTTP 200, `DRAFT` without photos |
| `"tourImages": []` for a `DRAFT` tour | HTTP 200, saved |
| `"tourStatus": "PENDING"` for a draft without photos | HTTP 200, `BAD_REQUEST` "Bad Request" |

The tour form was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome. Six agents worked at the same time: English, Korean and Uzbek, at 390px and 1100px. All 90 checks passed.

| Action | Live result |
| --- | --- |
| Remove all photos, all departures or the whole itinerary of a waiting tour and save | "A tour that is waiting for approval needs photos, departures and an itinerary. Return it to draft if you want to remove them." The text is completely visible above the button, and nothing is saved. |
| "Return to draft", then remove everything and save | "Saved". |
| A new title and one of two photos removed, for a waiting tour | "Saved". |
| The tour was submitted elsewhere while its draft was open, then all photos are removed | The API refuses it: "Some details are missing or not valid. Check them and try again." |
| A new tour without photos, departures and itinerary | Saved as a draft. |

The agent roles, the tours and their statuses were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Departures keep their IDs

Later on 2026-12-24 `updateTour` was corrected: a departure with the same start and end keeps its ID, so open bookings survive an edit. The Variables are the same as before. `TourDateInput` still has no `_id`; a request that contains one returns HTTP 400 with `BAD_USER_INPUT`.

These requests were sent to the real API with a disposable database (`tl_departure_9282b3e5d02dcd0559e11bd8`), by script and not in Postman. For every row, a USER booked the only departure of an `ACTIVE` tour, the AGENT resubmitted the tour and sent this edit, the ADMIN published the tour, and the AGENT sent `confirmBooking`:

```json
{
  "input": {
    "tourId": "<PENDING tour ID>",
    "tourTitle": "A corrected title",
    "tourAvailableSeats": 8,
    "tourAvailableDates": [
      { "startDate": "2035-05-01T00:00:00.000Z", "endDate": "2035-05-03T00:00:00.000Z", "availableSeats": 8 }
    ]
  }
}
```

| Departures in the edit | Live result |
| --- | --- |
| The same dates | The ID is kept. `confirmBooking` returns `CONFIRMED`. |
| The same dates with 5 instead of 8 seats | The same |
| The same dates and one more departure | The same |
| The start moved by a day | The departure has a new ID. `confirmBooking` returns `BAD_REQUEST` "This departure does not have enough seats left or can no longer be booked." `rejectBooking` works. (Later that day this case got [its own message](#bookings-without-their-departure).) |
| Another departure instead | The same as for a moved start |

The whole path was also checked in the same run with a production build of a temporary copy of the frontend in headless Chrome, in English at 390px and 1100px. All 24 checks passed.

| Action | Live result |
| --- | --- |
| A traveler books the first of two departures, and the agent resubmits the tour and corrects its title in the form | "Saved". Both departures keep their IDs. |
| The admin publishes the tour, and a second traveler books on a page that was open the whole time | The booking is created. |
| The agent confirms the first booking | "Saved". One seat is taken from the booked departure. |

The same script with the previous API (`tl_departure_5ba39285cd9a7682ab25cef3`) showed the error: both departures got new IDs, the second traveler saw "This record is unavailable.", and the agent could not confirm any booking after an edit.

The first two versions of the script had mistakes: one waited in the wrong way for the booking form, and one typed into the title of an itinerary day instead of the tour title. The results above are from the corrected script.

The roles and the tours were set directly in the disposable databases, and the sign-up limit was reset there. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Bookings without their departure

Later on 2026-12-24 `confirmBooking` got its own message for a booking whose departure was moved or removed. It is HTTP 200 with `BAD_REQUEST` "The booked departure was moved or removed, so this booking can only be rejected." The operation, its Variables and the error code are the same as before.

These requests were sent to the real API with a disposable database (`tl_gone_837750f7d46841f73d3b45e0`), by script and not in Postman. For every row, a USER booked two places on the only departure of an `ACTIVE` tour, and the AGENT resubmitted the tour and saved the departures again. Unless the row says otherwise, the ADMIN then published the tour. After that, the AGENT sent:

```graphql
mutation ConfirmBooking($bookingId: String!) {
  confirmBooking(bookingId: $bookingId) { _id bookingStatus }
}
```

```json
{ "bookingId": "<PENDING booking ID>" }
```

| Departures after the edit | Live result |
| --- | --- |
| The start moved by a day, the end moved by a day, or another departure instead | `BAD_REQUEST` "The booked departure was moved or removed, so this booking can only be rejected." |
| The start moved, and the tour still waits for approval | The same |
| The same dates | `CONFIRMED` |
| The same dates, and the tour still waits for approval | `BAD_REQUEST` "This departure does not have enough seats left or can no longer be booked." |
| The same dates with only one seat | The same |

For the replaced departure, these requests followed:

| Request | Live result |
| --- | --- |
| `confirmBooking` by another AGENT | `NOT_FOUND` "No data found!" |
| `confirmBooking` by the USER | `FORBIDDEN` "Allowed only for members with specific roles!" |
| `rejectBooking` by the AGENT, with a reason | `REJECTED` |
| `confirmBooking` by the AGENT after that | `CONFLICT` "This action is not available for the booking in its current state!" |

The agent's booking page was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px. In the English window at 1100px the page was already open when the departure moved. All 40 checks passed.

| Action | Live result |
| --- | --- |
| The agent presses "Confirm and reserve seats" on the booking whose departure has moved | The new message, translated, on the same card below the buttons. The booking stays `PENDING`, and no seats are taken. |
| The agent confirms a booking of the other departure, which did not change | "Saved" |
| The agent enters a reason and presses "Reject" on the first booking | The booking is `REJECTED`, and the message and the confirm button are gone. |

The roles and the tours were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Bookings of a departure that no longer exists

Later on 2026-12-24 `createBooking` got its own message for a departure that was moved or removed while the traveler had the tour page open. It is HTTP 200 with `NOT_FOUND` "This departure was moved or removed. Check the current dates." The operation, its Variables and the error code are the same as before; the text was "No data found!".

These requests were sent to the real API with a disposable database (`tl_traveler_c29068fd8149ec114429f610`), by script and not in Postman. For every row, the AGENT resubmitted an `ACTIVE` tour with one departure and saved the departures again. Unless the row says otherwise, the ADMIN then published the tour. After that, the USER sent this request with the departure ID from before the edit:

```graphql
mutation CreateBooking($input: BookingInput!) {
  createBooking(input: $input) { _id bookingStatus }
}
```

```json
{ "input": { "tourId": "<tour ID>", "tourDateId": "<departure ID from before the edit>", "numberOfPeople": 2 } }
```

| Situation | Live result |
| --- | --- |
| The start moved by a day, the end moved by a day, or another departure instead | `NOT_FOUND` "This departure was moved or removed. Check the current dates." |
| After the moved start, with the current departure ID | `PENDING` |
| The start moved, and the tour still waits for approval | `NOT_FOUND` "No data found!" |
| A tour that does not exist | The same |
| The same dates | `PENDING` |
| The same dates with only one seat | `BAD_REQUEST` "This departure does not have enough seats left or can no longer be booked." |
| With the token of the AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| Without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |

The tour page was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px. All 40 checks passed, three times in a row.

| Action | Live result |
| --- | --- |
| The traveler chooses a departure. The agent moves it, or removes it so that only another one is left, and the tour is published again. The traveler presses "Request booking". | The new message, translated, directly above the button. Nothing is saved. The page shows the current dates, and the old one is no longer chosen. |
| The traveler chooses a current date and presses "Request booking" again | The booking is created for the new date, and the message is gone. |

The first three runs of the script each had one window that stopped. The script signed in with a direct request while the first page was still checking the sign-in. That check had no cookie yet, and its answer removed the new one. The website runs both one after the other, so visitors are not affected. The results above are from the corrected script.

The roles and the tours were set directly in the disposable databases, and the sign-up limit was reset there. The servers and Chrome were stopped, and every database of these runs was dropped after an exact-name check.

#### Hint in My bookings for a missing departure

Later on 2026-12-24 `tripLInk-next` got a hint for travelers whose booked departure was moved or removed. The API was not changed. The list already contains what the page needs: the departure is gone when `tourDateId` is not among the IDs in `tourData.tourAvailableDates`.

These requests were sent to the real API with a disposable database (`tl_hint_b03c4bd63779932cf39be364`), by script and not in Postman. The USER booked the only departure of an `ACTIVE` tour, the AGENT resubmitted the tour and saved the departures again, and the USER sent:

```graphql
query MyBookings($input: MyBookingsInquiry!) {
  getMyBookings(input: $input) {
    list { _id tourDateId bookingStatus tourData { tourStatus tourAvailableDates { _id } } }
  }
}
```

```json
{ "input": { "page": 1, "limit": 20, "search": { "bookingStatus": "PENDING" } } }
```

| Situation | Live result |
| --- | --- |
| The start moved by a day, or another departure instead, and the tour is published again | The booking is `PENDING`. Its `tourDateId` is not in the list of departures. |
| The start moved, and the tour still waits for approval | The same |
| The same dates | The `tourDateId` is in the list. |
| With the token of the AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| Without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |

The page was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px. All 27 checks passed.

| Action | Live result |
| --- | --- |
| The traveler opens "My bookings" with two bookings of the same tour. The departure of one of them has moved. | Only this booking shows "The booked departure was moved or removed, so the agent can no longer confirm this booking. You can cancel it below.", translated, above the reason and the button. |
| The traveler opens the page before the departure moves | No hint. It appears when the page is loaded again. |
| The traveler enters a reason and presses "Cancel unpaid booking" | "Saved". The booking is `CANCELLED`, and the hint is gone. The other booking stays `PENDING`. |

The roles and the tours were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Unapproved tour content stays hidden

Later on 2026-12-24 the lists of travelers were changed: while a new version of a tour waits for approval, `getMyBookings` and `getMyReviews` send the content that was approved last.

These requests were sent to the real API with a disposable database (`tl_approved_0515f89ad94ab4d39e840d77`), by script and not in Postman. The USER had a review and two open bookings of an `ACTIVE` tour. The AGENT resubmitted the tour with another title, description and price, and moved the booked departure from 2035-05-01 to 2035-04-30. The other departure, 2035-06-01, stayed the same.

```graphql
query MyBookings($input: MyBookingsInquiry!) {
  getMyBookings(input: $input) {
    list { _id tourDateId tourData { tourTitle tourDescription tourPrice tourStatus tourAvailableDates { _id startDate } } }
  }
}
```

```json
{ "input": { "page": 1, "limit": 20, "search": {} } }
```

`getMyReviews` with `MyReviewsInquiry` takes the same Variables.

| Tour | USER: `getMyBookings`, `getMyReviews` | AGENT and ADMIN: their booking and review lists |
| --- | --- | --- |
| `PENDING` | "A city walk", price 100, departure 2035-06-01 | "A title nobody approved", price 900, departures 2035-04-30 and 2035-06-01 |
| Returned to `DRAFT` by the ADMIN | The same | The same |
| Approved, `ACTIVE` | "A title nobody approved", price 900, departures 2035-04-30 and 2035-06-01 | The same |

| Request | Live result |
| --- | --- |
| `getMyBookings` for a tour that was set to `PENDING` in the database, without a stored approved version | `tourData` is `null`. |
| `tourData { approvedVersion }` | HTTP 400 `GRAPHQL_VALIDATION_FAILED` "Cannot query field "approvedVersion" on type "Tour"." |
| `getMyBookings` with the token of the AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| `getMyBookings` without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |

The pages were checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: travelers in English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px, and an agent in English at 1100px. All 72 checks passed.

| Action | Live result |
| --- | --- |
| The traveler opens "My bookings" and "My reviews" while the new version waits | The approved title everywhere. Only the booking of the moved departure shows the hint. |
| The ADMIN approves the new version, and the traveler loads the pages again | The new title everywhere |
| The ADMIN cancels the tour instead | The approved title stays. |
| The agent opens the bookings and reviews while the new version waits | The new title everywhere |

The roles, the tours and the completed bookings were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Bookings of a cancelled tour

Later on 2026-12-24 cancelling a tour was changed: it now also closes the open bookings of the tour and refunds paid ones.

These requests were sent to the real API with a disposable database (`tl_closed_d36d2e924f118a55d09f1963`), by script and not in Postman. A USER had three bookings of one `ACTIVE` tour (waiting, confirmed, paid) and a paid booking of a second tour whose trip had begun.

The AGENT who owns the tour cancels it:

```graphql
mutation UpdateTour($input: TourUpdate!) {
  updateTour(input: $input) { tourStatus tourAvailableSeats tourBookingCount }
}
```

```json
{ "input": { "tourId": "<tour ID>", "tourStatus": "CANCELLED" } }
```

An ADMIN uses `updateTourByAdmin` with `TourAdminUpdate` and the same Variables. The USER then reads the result:

```graphql
query MyBookings($input: MyBookingsInquiry!) {
  getMyBookings(input: $input) {
    list { _id bookingStatus paymentStatus cancellationReason refundReason refundReference }
  }
}
```

```json
{ "input": { "page": 1, "limit": 20, "search": {} } }
```

The tour returned `CANCELLED`, all 8 seats and 0 bookings.

| Booking before | `getMyBookings` afterwards |
| --- | --- |
| `PENDING`, `UNPAID` | `CANCELLED`, `UNPAID`, `cancellationReason` "The tour was cancelled." |
| `CONFIRMED`, `UNPAID` | The same |
| `CONFIRMED`, `PAID` | `CANCELLED`, `REFUNDED`, `refundReason` "The tour was cancelled.", `refundReference` `REF-…` |
| `CONFIRMED`, `PAID`, the trip has begun | No change |

| Request | Live result |
| --- | --- |
| `updateTour` with the token of the USER | `FORBIDDEN` "Allowed only for members with specific roles!", nothing changed |
| `updateTour` with the token of another AGENT | `NOT_FOUND` "No data found!", nothing changed |
| `updateTour` without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!", nothing changed |
| `updateTour` by the AGENT for the tour that is already cancelled | `FORBIDDEN` "Not Allowed Request!" |
| `payBooking`, `confirmBooking` and `cancelBooking` for the closed bookings | `CONFLICT` "This action is not available for the booking in its current state!" |
| `createBooking` for the cancelled tour | `NOT_FOUND` "No data found!" |
| `refundBookingByAdmin` for the booking that is already refunded | `NOT_FOUND` "No data found!" |
| `refundBookingByAdmin` for the trip that has begun | `CANCELLED`, `REFUNDED` |
| `updateTourByAdmin` with `CANCELLED` for a tour that was cancelled earlier and still had open bookings | `CANCELLED`. The bookings were closed as in the table above, and the seats were returned. |

The last row was prepared by setting the tour to `CANCELLED` directly in the disposable database.

The pages were checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: travelers in English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px, and an agent and an admin in English at 1100px. All 74 checks passed.

| Action | Live result |
| --- | --- |
| The agent presses "Cancel tour", or the admin presses "Cancelled" | "Cancel this tour? This cannot be undone. Unpaid bookings are cancelled, and paid bookings are refunded unless the trip has already begun." After the confirmation: "Saved". |
| The traveler presses "Simulate payment" on a page that was loaded before the cancellation | "This record changed. Refresh and try again." The booking then shows that it was cancelled. Nothing was paid. |
| The traveler, agent and admin open their bookings | The closed bookings show the reason in the language of the page. The begun trip shows "The tour was cancelled. An admin decides about the refund." |
| The admin enters a reason and presses "Simulate refund" for the begun trip | "Saved". The hint is gone. |

The roles, the tours and the dates of the begun trips were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Admin bookings by tour status

Later on 2026-12-24 `getAllBookingsByAdmin` got the optional filter `tourStatus`. With it an admin finds the paid bookings of cancelled tours that wait for a refund decision.

These requests were sent to the real API with a disposable database (`tl_filter_b8f93813a9477229988366dc`), by script and not in Postman. A USER had a paid booking whose trip had begun, and the AGENT then cancelled the tour.

```graphql
query Bookings($input: AllBookingsInquiry!) {
  getAllBookingsByAdmin(input: $input) {
    list { _id bookingStatus paymentStatus tourData { tourStatus } }
    metaCounter { total }
  }
}
```

```json
{
  "input": {
    "page": 1,
    "limit": 12,
    "search": { "bookingStatus": "CONFIRMED", "paymentStatus": "PAID", "tourStatus": "CANCELLED" }
  }
}
```

All other filters (`userId`, `agentId`, `tourId`) can be added. The first four requests below also had the `tourId` of this tour.

| Request with the token of the ADMIN | Live result |
| --- | --- |
| The Variables above | The booking, `CONFIRMED`, `PAID`, tour `CANCELLED`, total 1 |
| The same after `refundBookingByAdmin` | Empty list, `metaCounter` `[]` |
| Only `"tourStatus": "CANCELLED"` after the refund | The booking, now `CANCELLED`, `REFUNDED`, total 1 |
| `"tourStatus": "ACTIVE"` | Empty list, `metaCounter` `[]` |
| `"tourStatus": "GONE"` | HTTP 400 `BAD_USER_INPUT` "Value "GONE" does not exist in "TourStatus" enum." |

| Request | Live result |
| --- | --- |
| `getAllBookingsByAdmin` with the token of a USER or an AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| `getAllBookingsByAdmin` without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |
| `getMyBookings` by the USER with `"tourStatus": "CANCELLED"` | HTTP 400 `BAD_USER_INPUT` "Field "tourStatus" is not defined by type "BookingSearch"." |
| `getAgentBookings` by the AGENT with `"tourStatus": "CANCELLED"` | HTTP 400 `BAD_USER_INPUT` "Field "tourStatus" is not defined by type "AgentBookingSearch"." |

The three HTTP 400 messages are shortened; they start with `Variable "$input" got invalid value`.

The pages were checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: admins in English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px, a traveler in English at 390px and an agent in English at 1100px. All 63 checks passed.

| Action | Live result |
| --- | --- |
| The admin opens "Bookings" | 12 newer paid bookings of another tour. The open decision is not on the first page. |
| The admin presses "Show open refund decisions" | The three filters show "Confirmed", "Paid" and "Cancelled". Every booking in the list shows "The tour was cancelled. An admin decides about the refund." |
| The admin enters a reason and presses "Simulate refund" | "Saved". The booking leaves the list. |
| The admin sets the first two filters to "All" | The refunded booking is in the list again. |
| The admin sets "Tour status" to "Active" | Only bookings of the other tour |
| The traveler and the agent open their bookings | The two old filters, without the new filter and button |

The roles, the tours, the dates of the begun trips and the newer bookings were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Declined refunds

Later on 2026-12-24 an admin got a second choice for the paid bookings of a cancelled tour: `declineRefundByAdmin` completes the booking without a refund.

These requests were sent to the real API with a disposable database (`tl_decline_c114d62728f5a37d6b1abd1c`), by script and not in Postman. A USER had paid bookings of an `ACTIVE` tour, one of a trip that had ended and one of a trip that was still running. The AGENT then cancelled the tour.

```graphql
mutation DeclineRefund($input: BookingRefundDeclineInput!) {
  declineRefundByAdmin(input: $input) {
    _id bookingStatus paymentStatus refundDeclineReason refundDeclinedAt completedAt
  }
}
```

```json
{ "input": { "bookingId": "<booking ID>", "declineReason": "The trip took place as planned" } }
```

To find the open decisions, use the Variables of [Admin bookings by tour status](#admin-bookings-by-tour-status). `getMyBookings`, `getAgentBookings` and `getAllBookingsByAdmin` return the two new fields as well.

| Request with the token of the ADMIN | Live result |
| --- | --- |
| The Variables above, the trip has ended | `COMPLETED`, `PAID`, with the reason and the time. The seats and the booking count of the tour did not change. |
| The same again | `CONFLICT` "This action is not available for the booking in its current state!" |
| The trip is still running | `BAD_REQUEST` "Not Allowed Request!" |
| The tour is not cancelled | `BAD_REQUEST` "Not Allowed Request!" |
| An unknown booking | `NOT_FOUND` "No data found!" |
| `"declineReason": "no"` | `BAD_REQUEST` "declineReason must be longer than or equal to 3 characters" |
| A reason of five spaces | `BAD_REQUEST` "Bad Request" |
| Without `declineReason` | HTTP 400 `BAD_USER_INPUT` "Field "declineReason" of required type "String!" was not provided." (shortened) |
| `refundBookingByAdmin` after declining | `COMPLETED`, `REFUNDED` |
| `declineRefundByAdmin` after that refund | `CONFLICT` "This action is not available for the booking in its current state!" |

| Request | Live result |
| --- | --- |
| `declineRefundByAdmin` with the token of a USER or an AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| `declineRefundByAdmin` without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |
| `completeBooking` by the AGENT for the same booking | `BAD_REQUEST` "Not Allowed Request!", as before |
| `createReview` by the USER after declining | Saved |
| `getTourReviews` for the cancelled tour | `NOT_FOUND` "No data found!", so the review is not public. `getPublicAgentReviews` does not contain it either. |

Declining and refunding at the same moment was sent four times, twice with the refund 60 ms later. Without the delay the refund was saved first, and declining returned `CONFLICT`. With the delay declining was saved first, and the refund followed: `COMPLETED`, `REFUNDED`.

To repeat this in Postman, follow the setup and cleanup steps in [Re-running in Postman](#re-running-in-postman). The end of the trip has to be set directly in the disposable database (`selectedDate` and `selectedEndDate` of the booking). Do not change development records for it.

The pages were checked in the same run with a production build of a temporary copy of the frontend in headless Chrome, for an admin, a traveler and an agent: English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px. All 95 checks passed.

| Action | Live result |
| --- | --- |
| The admin presses "Show open refund decisions" | "Decline refund" next to "Simulate refund" if the trip has ended, otherwise only "Simulate refund". Both are off without a reason. |
| The admin enters a reason and presses "Decline refund" | "Decline the refund for this booking? The booking will be completed and stay paid." Cancelling the question changes nothing. After the confirmation: "Saved", and the booking leaves the list. |
| The traveler and the agent open their bookings | "Completed", "Paid" and "Refund declined:" with the reason. The traveler can write a review. |
| The admin presses "Decline refund" on a page that was loaded before another refund | "This record changed. Refresh and try again." The button is gone. |
| The admin refunds the declined booking | All three see only the refund. |

The roles, the tours and the dates of the trips were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Admin statistics

Later on 2026-12-24 `getStatisticsByAdmin` was added. It returns totals of the platform for an admin dashboard.

These requests were sent to the real API with a disposable database (`tl_decline_95cb210f800297bc8dfc669f`), by script and not in Postman. There were one USER, one AGENT and one ADMIN.

```graphql
query Statistics {
  getStatisticsByAdmin {
    memberCount userCount agentCount
    tourCount publicTourCount pendingTourCount
    bookingCount paidAmount refundedAmount
  }
}
```

The query has no input, so the Variables are `{}`.

| Request with the token of the ADMIN | Live result |
| --- | --- |
| Without tours and bookings | `memberCount` 3, `userCount` 1, `agentCount` 1, everything else 0 |
| After the USER booked an `ACTIVE` tour for 3 people at 99.95 | `tourCount` 1, `publicTourCount` 1, `bookingCount` 1, `paidAmount` 0 |
| After `confirmBooking` and `payBooking` | `paidAmount` 299.85, `refundedAmount` 0 |
| After `refundBookingByAdmin` | `paidAmount` 0, `refundedAmount` 299.85, `bookingCount` still 1 |

| Request | Live result |
| --- | --- |
| With the token of the USER or the AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| Without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |

To measure the speed, 20,000 bookings, 5,000 members and 2,000 tours were then written into the disposable database. The request took 168 ms (median of 20, slowest 377 ms), and `getCurrentMember` took 145 ms.

To repeat this in Postman, follow the setup and cleanup steps in [Re-running in Postman](#re-running-in-postman). On a development database the query is safe as well, because it only reads.

The roles and the tour were set directly in the disposable database, and the sign-up limit was reset there. The server was stopped, and the database was dropped after an exact-name check.

#### Hint for a second open booking

On 2026-12-26 `getMyBookings` got the optional search field `tourId`. The booking form of `tripLInk-next` uses it to show travelers the open bookings that they already have for the chosen departure.

These requests were sent to the real API with a disposable database (`tl_open_be788f2839fa6332be273fa7`), by script and not in Postman. The USER had two bookings of an `ACTIVE` tour: one confirmed and paid, one cancelled.

```graphql
query MyBookings($input: MyBookingsInquiry!) {
  getMyBookings(input: $input) {
    list { _id bookingCode tourDateId numberOfPeople bookingStatus paymentStatus }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 100, "search": { "tourId": "<tour ID>" } } }
```

| Request | Live result |
| --- | --- |
| With the token of the USER | Both bookings of this tour, `total` 2 |
| Also with `"bookingStatus": "CONFIRMED"` | Only the paid booking, `total` 1 |
| With the ID of a tour that only another traveler booked | Empty `list` and empty `metaCounter` |
| With the token of another USER | Empty `list` and empty `metaCounter` |
| `"tourId": "first"` | `BAD_REQUEST` "search.tourId must be a mongodb id" |
| With the token of the AGENT or the ADMIN | `FORBIDDEN` "Allowed only for members with specific roles!" |
| Without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |

The page was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: in English, Korean and Uzbek, each at 320, 390 and 1100px. All 45 checks passed.

| Action | Live result |
| --- | --- |
| The traveler books a departure | Only the message about the new booking, no hint |
| The traveler opens the tour in a second tab and chooses the same departure | "You already have an open booking for this departure." with the code, people and status of the booking, translated, between "Departure" and "People" |
| The traveler chooses the other departure | No hint |
| The traveler books again in the second tab | The second booking is created. The hint names only the first one, because the new one has its own message. |
| The traveler goes back to the first tab | The hint now names the booking from the second tab. |
| The agent confirms the first booking, and the traveler pays it and comes back to the tab | The hint shows "Confirmed / Paid". |
| The traveler cancels the second booking and comes back to the tab | It is no longer in the hint. |
| The traveler clicks "My bookings" in the hint | The list of bookings opens. |
| An AGENT, an ADMIN or a visitor opens the tour | The page does not ask for bookings. |
| The API does not know `tourId` yet (this answer was simulated) | No hint and no error. Booking still works. |

To repeat the requests in Postman, follow the setup and cleanup steps in [Re-running in Postman](#re-running-in-postman). On a development database the query is safe as well, because it only reads.

The roles and the tours were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Notice for agents about other open bookings

Later on 2026-12-26 the bookings in `getAgentBookings` got the field `otherOpenBookings`: the other `PENDING` and `CONFIRMED` bookings of the same traveler for the same departure, the oldest first. The agent's booking cards of `tripLInk-next` show them.

These requests were sent to the real API with a disposable database (`tl_notice_30d36948958055fac32cce7f`), by script and not in Postman. For one departure, the USER had a paid booking for 2 people, a rejected booking and a new request for 3 people. The USER also had a request for another departure, and another USER had one for the first departure.

```graphql
query AgentBookings($input: AgentBookingsInquiry!) {
  getAgentBookings(input: $input) {
    list {
      bookingCode numberOfPeople bookingStatus paymentStatus
      otherOpenBookings { bookingCode numberOfPeople bookingStatus paymentStatus }
    }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 20, "search": { "tourId": "<tour ID>", "bookingStatus": "PENDING" } } }
```

| Request | Live result |
| --- | --- |
| With the token of the AGENT | Three requests. The one for 3 people names the paid booking, although the filter hides it. The rejected booking is not named. The other two requests have an empty `otherOpenBookings`. |
| With the token of another AGENT, without `bookingStatus` | Empty `list` and empty `metaCounter` |
| With the token of the USER | `FORBIDDEN` "Allowed only for members with specific roles!" |
| Without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |
| The same field in `getMyBookings` (USER) or `getAllBookingsByAdmin` (ADMIN) | `otherOpenBookings` is `null` in every booking |

The page was checked in the same run with a production build of a temporary copy of the frontend in headless Chrome: in English, Korean and Uzbek, each at 320, 390 and 1100px. All 33 checks passed.

| Action | Live result |
| --- | --- |
| The agent opens "Tour bookings". The traveler's first request is on page 2. | The second request on page 1 shows "Other open bookings of this traveler for this departure:" with the code, people and status of the first one, translated, above the reason and the buttons. |
| The agent opens page 2 | The first request names the second one. Requests for another departure or from another traveler have no notice. |
| The agent confirms the first request | "Saved". The confirmed booking has no notice. |
| The traveler pays, and the agent opens the page again | The other request shows "Confirmed / Paid" and can still be confirmed. |
| The agent filters by pending bookings | The notice stays, although the paid booking is hidden. |
| The agent rejects the second request, and the traveler sends a third one | The third one names only the paid booking. |
| The traveler opens "My bookings", or an admin opens the bookings | No notice, and the page does not ask for the field. |

To repeat the requests in Postman, follow the setup and cleanup steps in [Re-running in Postman](#re-running-in-postman). On a development database the query is safe as well, because it only reads.

The roles, the tours and twelve rejected bookings that fill the first page were set directly in the disposable database, and the sign-up limit was reset there. The servers and Chrome were stopped, and the database was dropped after an exact-name check.

#### Profile updates with null

Since 2026-12-27 `updateMember` refuses `null` for the nickname, full name, photo, country, description and favorite destinations, as all other update requests do. Before, `null` ended in `INTERNAL_SERVER_ERROR`.

These requests were sent to the real API with a disposable database (`tl_null_558d239b83772867ede68f03`), by script and not in Postman. They used the token of a USER; every role may use this operation.

```graphql
mutation UpdateProfile($input: MemberUpdate!) {
  updateMember(input: $input) {
    member { _id memberNick memberFullname memberImage memberCountry memberDesc memberFavoriteDestinations }
  }
}
```

```json
{ "input": { "memberFullname": null, "memberDesc": "Changed" } }
```

| `input` | Live result |
| --- | --- |
| As above | HTTP 200, `BAD_REQUEST` "memberFullname must be longer than or equal to 2 characters, memberFullname must be a string". The description is not saved either. |
| `null` for one of the other five fields | HTTP 200, `BAD_REQUEST`. The message names the field, and nothing is saved. |
| `{ "memberImage": "", "memberCountry": "", "memberDesc": "", "memberFavoriteDestinations": [] }` | HTTP 200. The four fields are empty, and the full name stays. |
| `{ "passwordChange": null, "memberDesc": "Back again" }` | HTTP 200. The description is saved, and the password stays the same. |
| `{ "passwordChange": null }` | HTTP 200, `BAD_REQUEST` "Provide at least one field to update!" |
| `null` for the description, without a token | HTTP 200, `UNAUTHENTICATED` "You are not authenticated, please login first!" |

The same run sent `null` for each of the 203 optional fields in the 34 GraphQL requests that have one. None ended in a server error.

To test it in Postman:

1. Start your own API with a disposable database as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman). Sign up a disposable USER and set `userToken` to its access token.
2. Send the operation to `POST {{baseUrl}}/graphql` with `Authorization: Bearer {{userToken}}` and the inputs from the table.
3. Clean up: stop the API, and verify the exact database name before dropping it.

The database of this run was dropped after an exact-name check, and the server was stopped.

#### Internal error texts stay in the log

Since 2026-12-27 a GraphQL request that fails unexpectedly returns `INTERNAL_SERVER_ERROR` "Something went wrong!". Before, clients got the internal error text, for example the address of the database server. The API log still has the full text.

These requests were sent to the real API with a disposable database (`tl_leak_acb6faa7131a61f1edb641ba`), by script and not in Postman. The version before the change got the same requests at the same time. No token is needed.

```graphql
query Tours($input: ToursInquiry!) {
  getTours(input: $input) {
    list { _id tourTitle }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 5, "search": { "text": "Busan" } } }
```

| Situation | Before | Now |
| --- | --- | --- |
| Normal request | HTTP 200 with an empty list, because the database has no tours | The same |
| The text index of `tours` is missing | HTTP 200, `INTERNAL_SERVER_ERROR` "text index required for $text query" | HTTP 200, `INTERNAL_SERVER_ERROR` "Something went wrong!" |
| A saved tour has no title, with `"search": {}` | The same code with "Cannot return null for non-nullable field Tour.tourTitle." | As above |
| The API cannot reach the database, with `"search": {}` | The same code with "getaddrinfo ENOTFOUND" and the address of the database server | As above |
| `"page": 0` | HTTP 200, `BAD_REQUEST` "page must not be less than 1" | The same |

To test it in Postman:

1. Start your own API with a disposable database as in step 1 of [the marketplace instructions](#re-running-the-marketplace-collection-in-postman).
2. Send the operation to `POST {{baseUrl}}/graphql` with the Variables above. Expect an empty list.
3. In exactly that database, remove the text index: `db.tours.dropIndex("tourTitle_text_tourDestination_text_tourCountry_text_tourCity_text")`.
4. Send the same request again. Expect `INTERNAL_SERVER_ERROR` "Something went wrong!", and in the API log `INTERNAL_SERVER_ERROR: text index required for $text query`.
5. Send it with `"page": 0`. Expect `BAD_REQUEST` "page must not be less than 1".
6. Clean up: stop the API, and verify the exact database name before dropping it.

The databases of this run were dropped after an exact-name check, and the servers were stopped.

#### Null in search filters

Since 2026-12-27 `null` in a search means "no filter", as if the field was left out. Before, nine filters returned an empty list for `null`: `featured`, `minimumRating`, `minimumAvailableSeats` and `reviewRating` in the requests below. All other filters already worked this way, except the seven IDs in the last row and `commentStatus`, which was changed [later that day](#null-for-the-comment-status).

These requests were sent to the real API with a disposable database (`tl_filter_5466f23995264a9bb37acf69`) that had three public tours and three reviews, by script and not in Postman. The version before the change got the same requests at the same time.

Public request, without a token:

```graphql
query Tours($input: ToursInquiry!) {
  getTours(input: $input) {
    list { _id tourTitle }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 10, "search": { "featured": null, "minimumRating": null, "minimumAvailableSeats": null } } }
```

With the token of a USER:

```graphql
query MyReviews($input: MyReviewsInquiry!) {
  getMyReviews(input: $input) {
    list { _id reviewRating }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 10, "search": { "reviewRating": null } } }
```

The numbers are the `total` of each answer:

| Filter | Request | Left out | `null` before | `null` now | With a value |
| --- | --- | --- | --- | --- | --- |
| `featured` | `getTours`, `getAllToursByAdmin` | 3 | 0 | 3 | `true` 1, `false` 2 |
| `minimumRating` | `getTours` | 3 | 0 | 3 | `4` 1, `0` 3 |
| `minimumAvailableSeats` | `getTours` | 3 | 0 | 3 | `5` 2 |
| `minimumAvailableSeats` with an `availableDateRange` | `getTours` | 2 | 0 | 2 | `5` 1 |
| `reviewRating` | `getTourReviews`, `getPublicAgentReviews`, `getMyReviews`, `getAgentReviews`, `getAllReviewsByAdmin` | 3 | 0 | 3 | `5` 1 |

These answers did not change. The last row comes from a second run with its own disposable database, which sent `null` for every optional field:

| Request | Live result |
| --- | --- |
| `minimumRating: 6` | `BAD_REQUEST` "search.minimumRating must not be greater than 5" |
| `reviewRating: 0` | `BAD_REQUEST` "search.reviewRating must not be less than 1" |
| `getMyReviews` without a token | `UNAUTHENTICATED` "You are not authenticated, please login first!" |
| `getAllToursByAdmin` with the token of an AGENT | `FORBIDDEN` "Allowed only for members with specific roles!" |
| `null` for one of the seven IDs in `getAllBookingsByAdmin` and `getAllReviewsByAdmin` | `BAD_REQUEST` "Bad Request". A missing ID must not show every record. |

To test it in Postman:

1. Send the first request to `POST {{baseUrl}}/graphql` with `"search": {}` and note the `total`.
2. Send it with the Variables above. Expect the same `total`.
3. Do the same with the second request and `Authorization: Bearer {{userToken}}`.
4. Send `"minimumRating": 6`. Expect the message in the table.

The requests only read, so they are safe on a development database, and there is nothing to clean up. The databases of this run were dropped after an exact-name check, and the servers were stopped.

#### Null for the comment status

Later on 2026-12-27 `commentStatus` in `getAllCommentsByAdmin` got the same rule: `null` means "no filter".

These requests were sent to the real API with a disposable database (`tl_comment_b753a16bfbef227b3eda08f1`), by script and not in Postman. The article had one active and one deleted comment. The version before the change got the same requests at the same time. The list needs the token of an ADMIN.

```graphql
query GetAllCommentsByAdmin($input: AllCommentsInquiry!) {
  getAllCommentsByAdmin(input: $input) {
    list { _id commentContent commentStatus }
    metaCounter { total }
  }
}
```

```json
{ "input": { "page": 1, "limit": 10, "search": { "commentRefId": "<article ID>", "commentStatus": null } } }
```

| `commentStatus` | Before | Now |
| --- | --- | --- |
| Left out | Both comments | The same |
| `null` | HTTP 200, `BAD_REQUEST` "Bad Request" | Both comments |
| `"ACTIVE"` | The active comment | The same |
| `"DELETE"` | The deleted comment | The same |
| `"HIDDEN"`, an unknown status | HTTP 400, `BAD_USER_INPUT` | The same |

With `null`, now:

| Request | Live result |
| --- | --- |
| Token of a USER or an AGENT | HTTP 200, `FORBIDDEN` "Allowed only for members with specific roles!" |
| No token | HTTP 200, `UNAUTHENTICATED` "You are not authenticated, please login first!" |
| ID of an article that does not exist | HTTP 200, `NOT_FOUND` "No data found!" |

To test it in Postman:

1. Send the operation to `POST {{baseUrl}}/graphql` with `Authorization: Bearer {{adminToken}}` and the ID of an article, without `commentStatus`. Note the `total`.
2. Send it with `"commentStatus": null`. Expect the same `total`.
3. Send it with `"ACTIVE"` and with `"DELETE"`. Together they have the same `total`.
4. Send it with `null` and the token of a USER. Expect `FORBIDDEN`.

The requests only read, so they are safe on a development database, and there is nothing to clean up. The databases of this run were dropped after an exact-name check, and the servers were stopped.

## Shared chat — live run (2026-12-26)

This run followed the change that checks all recipients of a message at the same time. It covers what the [first chat run](#chat-websocket-results) did not: members who are blocked or sign out while connected, and a token that really expires after 15 minutes. All 30 checks passed.

A Node script sent the requests and frames to the real API with the disposable database `tl_pmchat_7c9ef05e272dd843394a996a`. It did not use the Postman app. Postman collection files cannot hold WebSocket requests, so there is no new collection; the frames are below, with tokens removed.

The members were two USERs (`traveler` and `guest`), an AGENT and an ADMIN. The AGENT was promoted, and `guest` was blocked and unblocked, with `UpdateMemberByAdmin`. Only the role of the first ADMIN was set directly in the disposable database.

| Situation | Live result |
| --- | --- |
| All four join | `presence` with `totalMembers` 4 and `totalClients` 4. Each identity has only `_id`, `memberNick`, `memberType` and `memberImage`. |
| The AGENT sends a message | All four receive it with the same `_id`. |
| Only spaces, or 1001 characters | `BAD_REQUEST` "Message must contain 1–1000 characters". Nobody receives anything, the history does not change and the connection stays open. |
| The ADMIN blocks `guest` | At first nothing: the connection stays open but receives nothing. Since later that day it is [closed at once](#blocked-members-leave-the-chat-at-once). |
| Then the AGENT sends a message | `guest` gets only `FORBIDDEN` and is closed with code 1008. The other three get the message, then `info` with `left` and `presence` with three members. |
| `guest` connects again | `FORBIDDEN`, code 1008. |
| The ADMIN unblocks `guest` | `guest` can join again with the same token. The history contains the missed message. |
| `guest` signs out with `POST /auth/logout`, then the AGENT sends a message | `guest` gets only `UNAUTHENTICATED` and is closed with code 1008. The other three get the message. |
| The token of `traveler` expires after 900 seconds, then the AGENT sends a message | `traveler` gets only `ACCESS_TOKEN_EXPIRED`, and the connection stays open. The others get the message. |
| `traveler` calls `POST /auth/refresh` and sends `reauthenticate` | `authenticated` and a history with the missed message. After that `traveler` receives new messages again. |

With three or four people online, a message reached everyone in 176 to 198 ms.

**Found, fixed later that day:** after `reauthenticate`, the room also got `info` with `joined`, although the member never left. Now it gets only `presence`. This was checked with automated tests, not with another live run. To test it in Postman, look at another connection in steps 5 and 6: expect `presence` and no `info`.

The frames that `guest` and `traveler` received instead of the message:

```json
{"event":"error","data":{"code":"FORBIDDEN","message":"This account is not available"}}
{"event":"error","data":{"code":"UNAUTHENTICATED","message":"Please authenticate with a valid access token"}}
{"event":"error","data":{"code":"ACCESS_TOKEN_EXPIRED","message":"Access token expired"}}
```

To repeat this in Postman:

1. Do steps 1 to 3 of [Re-running in Postman](#re-running-in-postman). In the [first collection](triplink-auth-sessions-live-2026-12-17.postman_collection.json), use the signup, login and promotion requests to create a USER, an AGENT and an ADMIN. Send "Signup — USER" again with another `userNick` for the second USER, and note its token and ID.
2. Open four WebSocket requests to `ws://<host>:<port>/chat`. Send this on each one within 10 seconds, with its own token:

   ```json
   {"event":"authenticate","data":{"token":"<access token>"}}
   ```

3. Send `{"event":"message","data":"Hello"}` from the AGENT. Expect the same message with the same `_id` on all four.
4. Send `UpdateMemberByAdmin` with the token of the ADMIN and these Variables. Expect `FORBIDDEN` and code 1008 on the blocked connection at once. Then send another message from the AGENT and expect it on the others.

   ```json
   {"input":{"memberId":"<ID of the second USER>","memberStatus":"BLOCK","expectedMemberStatus":"ACTIVE"}}
   ```

5. Leave the first USER connected until the token is older than 15 minutes. Shortly before that, sign in again as the AGENT and send `{"event":"reauthenticate","data":{"token":"<new token>"}}` on its connection. Then send a message from the AGENT. Expect only `ACCESS_TOKEN_EXPIRED` on the connection of the USER, which stays open.
6. Sign in again as that USER, or use `POST /auth/refresh`, and send `reauthenticate` with the new token. Expect `authenticated` and a history with the missed message.
7. Clean up as in step 6 of [Re-running in Postman](#re-running-in-postman).

The server was stopped, and the database was dropped after an exact-name check.

### Blocked members leave the chat at once

Later on 2026-12-26 the API was changed: when an admin saves another status or role with `updateMemberByAdmin`, the chat checks all connections of that member at once. Before, a blocked member stayed connected and appeared online until the next activity in the chat.

This was checked with the real API, the real website in headless Chrome and the disposable database `tl_block_fdd6a91019532b470b9431dd`, by script and not in Postman. All 15 checks passed. Nobody did anything in the chat meanwhile. The times run from the reply to the admin until the page showed the member as signed out.

| An admin saves | Live result for the member |
| --- | --- |
| `memberStatus: BLOCK`, with two tabs open | Both get `FORBIDDEN` and are closed. The website signs the member out after 125 ms. |
| `memberStatus: SUSPENDED`, on My page | The same after 126 ms. My page shows "Login to continue". |
| `memberType: AGENT` | `UNAUTHENTICATED` and closed. Signed out after 98 ms. After signing in again, the new AGENT is connected. |
| Only `memberDesc` | Nothing. The member stays signed in and connected. |
| `memberStatus: BLOCK`, token already expired | `ACCESS_TOKEN_EXPIRED`. The website tries to renew the token and gets 403. Signed out after 250 ms. |
| `memberStatus: ACTIVE` after a block | The member can sign in and chat again. |

The other members saw one person less online. While blocked, signing in returned "This account is not available!". For comparison, the same API without the new check left a blocked member looking signed in for the whole 8 seconds of that test.

For the expired token, this API issued tokens for 75 seconds instead of 15 minutes (fault-injected). The [real expiry](#shared-chat--live-run-2026-12-26) was checked separately.

**Found, fixed later that day:** the website signed the blocked member out without saying why. Now it shows a message in all open tabs. This was checked with the same API code, the website in headless Chrome and the disposable database `tl_block_cba84449f93d81c4cafe8b03`, also by script; all 33 checks passed:

| Why the member was signed out | Message below "You were signed out." |
| --- | --- |
| Blocked or suspended, also when the token had already expired (50-second tokens, fault-injected) | "This account is not available." |
| New role, or session ended on another device | "Your session is unavailable. Please sign in again." with a link "Login" |
| Visitor who was never signed in | None |

The API did not change, so there is nothing new to test in Postman.

To test it in Postman, do steps 1 to 4 [above](#shared-chat--live-run-2026-12-26). For a suspended member use `"memberStatus":"SUSPENDED"`, and for a role change these Variables:

```json
{"input":{"memberId":"<ID of the second USER>","memberType":"AGENT","expectedMemberType":"USER"}}
```

Expect `UNAUTHENTICATED` and code 1008 at once. If only `memberDesc` is sent, expect no frame. With the token of a USER or an AGENT, `UpdateMemberByAdmin` returns `FORBIDDEN`, and the chat connection of the member stays open.

The API, the website and Chrome were stopped, and the database was dropped after an exact-name check.
