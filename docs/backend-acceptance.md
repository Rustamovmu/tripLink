# TripLink backend acceptance

## Scope and reference

Backend acceptance covers authentication, roles, tours, bookings and simulated payment, follows, public profiles, reviews, favorites and visits, community articles, uploads, shared WebSocket chat, and scheduled unpaid-booking expiry. Frontend work and notifications are excluded.

Nestar is the module/resolver/service and shared-chat reference. Its API and batch test directories contain starter welcome tests, not an equivalent feature acceptance suite. Nestar has no booking-settlement implementation or TripLink's current-account and transactional-counter guarantees.

## Recorded validation — 2026-10-08

| Check | Recorded result |
| --- | --- |
| Non-writing TypeScript check | Passed, exit 0 |
| Whole-repository non-fixing ESLint | Passed, 0 errors and 0 warnings |
| All unit tests | 10 suites, 91 tests passed (2.772 s) |
| All API integration tests | 11 suites, 137 tests passed (111.454 s), including the API smoke/profile tests |
| All batch integration tests | 2 suites, 14 tests passed (17.633 s) |
| Diff whitespace check | Passed |

Total: **242 passing tests across 23 suites**. No test was excluded from these configured suites. Both integration commands exited 0 after fixture database cleanup and application closure. No development records or counters were changed. No persistent server was started; the user's process on port 3007 was left untouched.

There are no existing lint failures in this pass. Prettier still reports an existing ignored `extends: "eslint:recommended"` option when formatting approved files; this is a formatting-config warning, not an ESLint failure. Expected negative-request logs include GraphQL rejection errors, the deliberately injected article cleanup failure, and WebSocket oversized-payload rejection. They accompanied passing assertions.

This verifies the current automated suites, not production deployment, a load test, or real Postman runs. The batch cron callback is registered and triggered directly in integration tests; the 1,000-candidate cap and retained progress are tested with unit mocks, with 101 real MongoDB candidates verifying actual pagination.

### Current-account API follow-up — 2026-10-08

Added authenticated `getCurrentMember: Member` for ACTIVE USER, AGENT and ADMIN accounts. The resolver uses the existing current-account guard and safe member lookup; no database schema, service implementation or frontend files changed. The earlier 242-test full-backend result above predates this addition.

- Non-writing TypeScript check, non-fixing lint of the two changed TypeScript files, and `git diff --check` passed.
- Authentication unit tests: 18 passed in one suite.
- Authentication and public agent-profile integration tests: 25 passed in two suites, including 13 new current-account/privacy/read-only test cases. Existing tests also exercise current-account rejection after status/role changes, token expiry and account removal.
- Integration setup verifies uniquely named disposable databases before fixtures; cleanup verifies their exact names before dropping them and closes both test applications. No development records/counters, uploads, or the user's existing server were modified.
- The initial sandboxed integration attempt failed at MongoDB DNS resolution (`ECONNREFUSED`). The same command passed with approved network access. Expected rejection logs accompanied passing assertions; no remaining test failure was observed in this focused run.
- These are automated HTTP integration results. No Postman request or saved live example was created. The complete manual recipe appears under **Current account: Postman verification** below.

Focused test commands:

```sh
./node_modules/.bin/jest --runInBand --no-cache --silent --runTestsByPath apps/trip-link/src/components/auth/auth.service.spec.ts
node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/trip-link/test/jest-e2e.json --runInBand --no-cache --silent --runTestsByPath apps/trip-link/test/auth.e2e-spec.ts apps/trip-link/test/agent-profile.e2e-spec.ts
```

## Reproduce the checks

Run from the repository root with installed dependencies. Integration tests require `MONGO_DEV` pointing to a reachable MongoDB replica set that supports transactions. They substitute a uniquely named disposable database; they must not run with `NODE_ENV=production`. Never copy credentials into reports or Postman examples.

**Databases:** since 2026-12-17 the API and batch apps connect to `MONGO_PROD` only when `NODE_ENV=production`; otherwise, including a local `npm run start:dev`, `apps/trip-link/src/database/database.module.ts` uses `MONGO_DEV`, the development database. (Before that change `start:dev` used the production database.) For manual or Postman write testing, do not use the development records: start a separate server with `NODE_ENV=test` and `MONGO_DEV` pointing to a uniquely named disposable database, as described in [live Postman verification](postman/README.md#how-the-run-was-made).

```sh
./node_modules/.bin/tsc --noEmit --incremental false
./node_modules/.bin/eslint "{src,apps,libs,test}/**/*.ts"
NODE_OPTIONS=--experimental-vm-modules ./node_modules/.bin/jest --runInBand --no-cache --silent
NODE_OPTIONS=--experimental-vm-modules node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/trip-link/test/jest-e2e.json --runInBand --no-cache --silent
NODE_OPTIONS=--experimental-vm-modules node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/batch/test/jest-e2e.json --runInBand --no-cache --silent
git diff --check
```

Do not use `npm run lint` for verification: it includes `--fix`. Since the NestJS 12 upgrade (2026-12-17) every Jest command needs `NODE_OPTIONS=--experimental-vm-modules` (Node 24.9 or later): the NestJS 12 packages are ESM-only, and Jest loads them through Node's `require(esm)` only with that flag. Without it each suite fails with "Must use import to load ES Module". The `npm test` scripts set it. Type checking above does not emit build files or an incremental cache. Jest commands do not generate coverage artifacts.

Each integration suite closes its application and removes its disposable database after checking the exact name. Upload tests use a temporary storage root and delete it; chat tests use an ephemeral local port and terminate their clients. No existing development member, booking, counter, or upload is a fixture. Rejection tests intentionally log GraphQL errors; judge results by Jest's assertions and exit status.

The API smoke test validates the current TripLink welcome response. The profile suite guards against production execution and checks the disposable database before fixture writes and cleanup. These are test changes, with no application API, DTO, schema, role, or UI change.

## Coverage and practical limits

| Area | Acceptance behavior |
| --- | --- |
| Authentication | Current member status and role checked against MongoDB; expired/invalid tokens and stale roles rejected; anonymous public requests allowed |
| Tours | Agent ownership; admin publication/status changes; seat/date restrictions; input validation; stable sorting; supplied-token validation |
| Bookings | Confirmation, rejection, cancellation, payment, completion, expiry and refund; ownership/role checks; duplicate and concurrent requests; seat restoration and settlement constraints |
| Follows/profiles | USER and AGENT follow relationships, counters, pagination, privacy, and public-tour review/rating aggregates |
| Reviews | Completed-booking eligibility, uniqueness, owner edits/removal, moderation and transactional ratings |
| Favorites/visits | USER and AGENT access, unique visits, exact counters, concurrent toggles and cancellation races |
| Articles | Immediate publication by AGENT/ADMIN, optional authentication, privacy, filtering, ownership, unique views, like toggles, deletion races and transactional hard-removal cleanup |
| Uploads | Real multipart PNG requests and static bytes/headers; roles, file validation, traversal rejection and cleanup |
| Chat | Real WebSocket clients, all three active roles, broadcast, history retention (five messages in this pass; 50 since 2026-10-11), validation, account changes, expiry and cleanup |
| Batch | Default-disabled scheduling, cutoff eligibility, bounded progress, transaction rollback, independent workers, admin/payment races and shutdown waiting |

Unit tests use mocks where indicated. Integration tests use real MongoDB, HTTP and WebSocket clients; selected fault/race tests inject failures or pause a real transaction. These are automated integration results, **not saved Postman response examples**.

Payment and refunds are simulated. The current chat (updated 2026-10-11) is one shared room with the latest 50 messages in process memory; history disappears on restart and is not shared across server instances. Private messaging is excluded from the product; its unused Conversation/Message schemas and enums have been removed. Existing database records are not deleted by this source cleanup. Notifications are not implemented. This 2026-10-08 pass did not cover article comments or refresh sessions; both were added later. See [article comments](article-comments.md) and [authentication](authentication.md): rotating refresh sessions, logout, logout-all, per-session revocation, and revocation of other sessions on password change. Account validation does not revoke an already executing request.

Scheduled expiry runs every minute in the batch app only when `BATCH_BOOKING_EXPIRY_ENABLED=true`. It handles departed UNPAID PENDING/CONFIRMED bookings, at most 1,000 scanned per pass in pages of 100. Progress is in memory, inconsistent records are skipped/logged, and PAID/REFUNDED bookings require their existing manual settlement operations. It uses transactions across workers but does not add a distributed scheduler lock. Do not enable it against a database whose eligible records you intend to preserve during testing. The scheduled job was run live on 2026-12-22 with a disposable database ([results](postman/README.md#scheduled-batch-jobs--live-run-2026-12-22)).

## Reusable Postman Variables

The usual endpoint is `http://localhost:3007/graphql`. These are Variables templates, not a collection export or complete GraphQL operations. Object-input examples assume the operation declares `$input`; scalar examples explicitly name the declared variable. If a saved operation declares a different variable, use that exact name. Resolver argument names alone do not determine Variables keys.

All IDs below are placeholders: replace them with IDs returned by fresh disposable fixtures. Historical example IDs may have been deleted and cannot be reused. Use an access token belonging to a real ACTIVE member of the stated role; supplying an invalid or disabled-account token to an optional-auth query is rejected. Access tokens expire after 15 minutes; get a new one by logging in again or with `POST /auth/refresh` (see [authentication](authentication.md)). Keep tokens in local Postman authorization/environment settings, never in checked-in guides or saved response bodies.

For manual writes, first use a dedicated test server connected to a uniquely named disposable database, with real USER, AGENT and ADMIN fixture records. Public signup creates USER accounts only. Start only your own server on a free port; adjust the endpoint if 3007 belongs to an existing server. Provision the ADMIN fixture in that disposable database, not by promoting a development member. Close your own server afterward. Use the automated suites for past-departure and race fixtures; do not change development dates to simulate them.

### Signup, login and authentication

`Signup` and `Login` need no token, but both require these headers. Without them the request returns a GraphQL `FORBIDDEN` error with the message `Authentication request origin is not allowed`.

- `Content-Type: application/json`
- `Origin: http://localhost:3000` (must be listed in the test server's `FRONTEND_ORIGINS`)
- `X-TripLink-Auth: 1`

Both return `accessToken` and `member` and set the HTTP-only refresh cookie; no refresh token appears in the JSON. Cookie, refresh, logout and session recipes are in [authentication](authentication.md).

`Signup`: public signup creates USER accounts only. `memberType` may be omitted; `AGENT` or `ADMIN` is rejected. Use a unique nickname for each disposable run: 3–30 letters, digits, `_`, `.` or `-`, stored in lowercase; reserved names such as `admin` are rejected. Passwords are 12–1024 characters and may contain spaces. Email and phone are optional.

```json
{"input":{"memberNick":"tltest-user-001","memberPassword":"disposable test passphrase","memberEmail":"tltest-user-001@example.com"}}
```

`Login`: same headers. `memberNick` also accepts the member's email. Returns an access token for the current account.

```json
{"input":{"memberNick":"tltest-user-001","memberPassword":"disposable test passphrase"}}
```

Signup and login share rate limits: 30 requests per IP per minute and 10 per nickname per 15 minutes. Past either limit they return `AUTH_RATE_LIMITED`, so space out repeated runs.

AGENT fixture: sign up another USER, then the ADMIN fixture sends `UpdateMemberByAdmin` (ADMIN token; `$input`). Log that member in again afterwards: once the role changes, its earlier access token and session no longer work.

```json
{"input":{"memberId":"DISPOSABLE_MEMBER_ID","memberType":"AGENT"}}
```

The first ADMIN cannot come from signup; create it directly in the disposable database, as `apps/trip-link/test/auth.e2e-spec.ts` does.

`CheckAuth`: any ACTIVE role/access token; `CheckAuthRoles`: USER/AGENT token.

```json
{}
```

### Current account: Postman verification

`GetCurrentMember` restores the authenticated account for ACTIVE USER, AGENT and ADMIN members. It accepts no member ID and returns the existing safe `Member` fields from the current database record. It does not issue a token or increment views, follows or other counters. Public `getMember(memberId: ...)` still excludes ADMIN profiles. Nestar provides the authenticated resolver/service structure, but has no dedicated current-account query.

**Endpoint:** POST `http://localhost:3008/graphql` for a separately started disposable test server; substitute its actual free port. The usual development endpoint is `http://localhost:3007/graphql`; do not change records or statuses there for this test.

**Prerequisites:** the exact dedicated disposable database described above, an ACTIVE USER, AGENT and ADMIN fixture, their login tokens, and an additional ADMIN controller fixture for changing only fixture status/role. ADMIN fixtures must be provisioned in that disposable database; public signup cannot create ADMIN. Keep passwords/tokens in local Postman settings and do not save them in example bodies.

**GraphQL operation:**

```graphql
query GetCurrentMember {
  getCurrentMember {
    _id
    memberType
    memberStatus
    memberNick
    memberFullname
    memberImage
    memberCountry
    memberDesc
    memberFavoriteDestinations
    memberTours
    memberReviews
    memberFollowers
    memberFollowings
    memberLikes
    memberViews
    memberComments
    createdAt
    updatedAt
  }
}
```

**Exact Variables JSON:**

```json
{}
```

**Test steps and expected responses:**

1. Select GraphQL body mode, paste the operation and Variables, and set Authorization to Bearer Token using the USER fixture's login token. Send, then repeat with AGENT and ADMIN tokens. Expect HTTP 200, no `errors`, and `data.getCurrentMember` containing that token owner's `_id`, current role/status (`ACTIVE`), profile fields and counters. No password, email, phone, address or access token is returned.
2. Update only a disposable fixture's profile using existing account/admin operations. Repeat with its original, still-valid token: expect the current database values, not stale profile values from JWT claims. Repeated reads must leave stored records/counters unchanged.
3. Remove authorization, supply an invalid/expired token, or use a token whose fixture was deleted or whose role no longer matches. Expect HTTP 200 with `data: null`, `errors[0].extensions.code: "UNAUTHENTICATED"`, and message `You are not authenticated, please login first!`. An expired token also carries `extensions.authCode: "ACCESS_TOKEN_EXPIRED"`; a token from a logged-out or revoked session carries `"SESSION_REVOKED"`.
4. Using the controller fixture, set only a disposable member to `PENDING`, `BLOCK` or `SUSPENDED`. Its current-account query must return HTTP 200 with `data: null`, code `FORBIDDEN`, `authCode` `ACCOUNT_UNAVAILABLE`, and message `This account is not available!`. Restore that fixture to `ACTIVE`; its unchanged matching-role token works again until it expires (access tokens last 15 minutes). Role changes require a fresh login while the token role differs from the database role.
5. Try selecting `memberPassword`, `memberEmail`, `memberPhone`, `memberAddress`, `memberAuthType` or `accessToken`, or supplying a `memberId` argument to `getCurrentMember`. Expect HTTP 400 and `GRAPHQL_VALIDATION_FAILED`, with no member data.
6. Call the existing public `getMember` operation with the disposable ADMIN's ID, anonymously and with a valid token. Expect HTTP 200 with `data: null`, code `NOT_FOUND`, and message `No data found!`.

**Cleanup:** verify the disposable database's exact name before dropping it, remove any task-owned temporary uploads, close the test application/server, and clear fixture IDs/tokens from active Postman settings. Never alter development records to simulate rejection cases. These instructions are a manual test recipe, not live Postman responses or saved examples.

### Public lists, member profiles and follows

`GetTours`, `GetAgents`, `GetBoardArticles`: anonymous or a valid token; `$input`.

```json
{"input":{"page":1,"limit":10,"search":{}}}
```

`GetMember`: anonymous or valid token; declares `$memberId`.

```json
{"memberId":"DISPOSABLE_MEMBER_ID"}
```

`ToggleFollowMember`: USER/AGENT token; declares `$memberId`. Target another ACTIVE USER/AGENT; do not follow yourself.

```json
{"memberId":"DISPOSABLE_OTHER_MEMBER_ID"}
```

`GetMemberFollowers`, `GetMemberFollowings`: anonymous or valid token; `$input`.

```json
{"input":{"page":1,"limit":10,"search":{"memberId":"DISPOSABLE_MEMBER_ID"}}}
```

### Tours, favorites and visits

`CreateTour`: AGENT token; `$input`. Replace both dates with future dates before each run. Returned departures have IDs needed by bookings. Creation produces DRAFT; the owning agent submits PENDING, then ADMIN approves ACTIVE.

```json
{"input":{"tourTitle":"Disposable Seoul tour","tourDescription":"[DISPOSABLE API TEST] A guided city tour for acceptance testing.","tourDestination":"Seoul","tourCountry":"South Korea","tourCity":"Seoul","tourImages":[],"tourPrice":100,"tourDurationDays":1,"tourAvailableDates":[{"startDate":"2099-10-10T09:00:00.000Z","endDate":"2099-10-10T18:00:00.000Z","availableSeats":4}],"tourAvailableSeats":4,"tourMaxGroupSize":4,"tourCategory":"CITY","tourDifficulty":"EASY","tourLanguages":["English"],"tourTransportation":[],"tourMeals":[],"tourItinerary":[],"tourIncludedServices":[],"tourExcludedServices":[]}}
```

`UpdateTour`: owning AGENT token; `$input`, submit for approval.

```json
{"input":{"tourId":"DISPOSABLE_TOUR_ID","tourStatus":"PENDING"}}
```

`UpdateTourByAdmin`: ADMIN token; `$input`, approve a pending tour.

```json
{"input":{"tourId":"DISPOSABLE_TOUR_ID","tourStatus":"ACTIVE"}}
```

`GetTour`: anonymous or valid token; authenticated USER/AGENT reads count visits. `ToggleFavoriteTour`: USER/AGENT token. Both templates assume `$tourId`.

```json
{"tourId":"DISPOSABLE_ACTIVE_TOUR_ID"}
```

`GetFavoriteTours`, `GetVisitedTours`: USER/AGENT token; `$input`.

```json
{"input":{"page":1,"limit":10}}
```

### Bookings and simulated settlement

`CreateBooking`: USER token; public eligible tour with a future departure, using its returned departure ID; `$input`.

```json
{"input":{"tourId":"DISPOSABLE_ACTIVE_TOUR_ID","tourDateId":"DISPOSABLE_DEPARTURE_ID","numberOfPeople":1}}
```

`ConfirmBooking`: owning AGENT token. `PayBooking`: booking owner's USER token. `ExpireBookingByAdmin`: ADMIN token. `CompleteBooking`: owning AGENT token. For operations declaring `$input: String!` and passing it to `bookingId`, use:

```json
{"input":"DISPOSABLE_BOOKING_ID"}
```

The existing saved PayBooking operation uses this `input` key. Payment requires an unpaid CONFIRMED booking before departure on an eligible tour. Expiry requires an unpaid PENDING/CONFIRMED booking after departure. Completion requires a paid CONFIRMED booking after its end and the existing tour eligibility rules. Use separate disposable bookings for incompatible terminal paths.

`CancelBooking`: booking owner's USER token, unpaid and before departure; `$input`.

```json
{"input":{"bookingId":"DISPOSABLE_BOOKING_ID","cancellationReason":"[DISPOSABLE API TEST] Cancel unpaid booking."}}
```

`RejectBooking`: owning AGENT token for a PENDING booking; `$input`.

```json
{"input":{"bookingId":"DISPOSABLE_PENDING_BOOKING_ID","rejectionReason":"[DISPOSABLE API TEST] Reject pending booking."}}
```

`RefundBookingByAdmin`: ADMIN token; paid booking meeting refund eligibility, including cancelled-tour requirements after departure; `$input`.

```json
{"input":{"bookingId":"DISPOSABLE_PAID_BOOKING_ID","refundReason":"[DISPOSABLE API TEST] Simulated refund."}}
```

`GetMyBookings`: USER token; `GetAgentBookings`: AGENT token; `GetAllBookingsByAdmin`: ADMIN token; `$input`.

```json
{"input":{"page":1,"limit":10,"search":{}}}
```

### Reviews

`CreateReview`: booking owner's USER token; a paid COMPLETED booking without an existing review; `$input`.

```json
{"input":{"bookingId":"DISPOSABLE_COMPLETED_BOOKING_ID","reviewRating":5,"reviewComment":"[DISPOSABLE API TEST] Review a completed trip."}}
```

`GetTourReviews`: anonymous or valid token; `$input`.

```json
{"input":{"page":1,"limit":10,"search":{"tourId":"DISPOSABLE_PUBLIC_TOUR_ID"}}}
```

`GetPublicAgentReviews`: anonymous or valid token; declares `$agentId` and `$input`.

```json
{"agentId":"DISPOSABLE_AGENT_ID","input":{"page":1,"limit":10,"search":{}}}
```

`ModerateReviewByAdmin`: ADMIN token; `$input`.

```json
{"input":{"reviewId":"DISPOSABLE_REVIEW_ID","reviewStatus":"HIDDEN","moderationReason":"[DISPOSABLE API TEST] Verify moderation."}}
```

### Community articles

`CreateBoardArticle`: AGENT/ADMIN token; immediately ACTIVE; `$input`.

```json
{"input":{"articleCategory":"FREE","articleTitle":"Disposable travel article","articleContent":"[DISPOSABLE API TEST] Plain text article for acceptance testing."}}
```

`GetBoardArticle`: anonymous or valid token. `LikeTargetBoardArticle`: any ACTIVE USER/AGENT/ADMIN token. `RemoveBoardArticleByAdmin`: ADMIN token, already DELETE article. These templates assume `$articleId`.

```json
{"articleId":"DISPOSABLE_ARTICLE_ID"}
```

`UpdateBoardArticle`: AGENT/ADMIN owner token; `UpdateBoardArticleByAdmin`: ADMIN token; `$input`, soft deletion is terminal.

```json
{"input":{"_id":"DISPOSABLE_ARTICLE_ID","articleStatus":"DELETE"}}
```

`GetAllBoardArticlesByAdmin`: ADMIN token; `$input`.

```json
{"input":{"page":1,"limit":10,"search":{"articleStatus":"DELETE"}}}
```

### Upload Variables

`ImageUploader`: valid token; USER/AGENT/ADMIN for member/article images, AGENT/ADMIN for tour images. Declares `$file` and `$target`; the file must be mapped through GraphQL multipart upload, not submitted as a JSON string.

```json
{"file":null,"target":"member"}
```

`ImagesUploader`: declares `$files` and `$target`; each null requires its own multipart mapping and file.

```json
{"files":[null],"target":"tour"}
```

### Expected results and cleanup

Successful requests populate their operation's `data` field without GraphQL errors. A successful HTTP 200 alone does not establish GraphQL success. Inspect `errors[].extensions.code`: invalid/stale tokens yield `UNAUTHENTICATED`; disabled accounts and denied roles yield `FORBIDDEN`; input errors yield `BAD_REQUEST` (GraphQL coercion may use a GraphQL validation code); absent/ineligible targets and invalid state transitions use the service's `NOT_FOUND`, `CONFLICT` or `BAD_REQUEST` conventions. Database failures remain server errors.

Check that duplicate/denied mutations do not change records or counters. Repeated likes, favorites and follows are toggles, not duplicate-create rejection cases. Authenticated article detail views count once per member; anonymous reads do not increment views. Soft-deleted articles disappear from public lists; permanent article removal deletes only its ARTICLE relationships.

This pass does not create or update a Postman collection and saves no Postman live examples. Live examples for signup, login, current account, roles and sessions, plus a recorded live chat run, were saved later, on 2026-12-17: see [live Postman verification](postman/README.md). A second live collection the same day covers uploads, tours, favorites/follows, bookings and payment, reviews, articles/comments, the Help Center and the AI assistant: see [marketplace live run](postman/README.md#marketplace-areas--live-run-2026-12-17). When actual Postman testing is requested, send real requests, save clearly named success/rejection examples labelled `(live)`, distinguish fault-injected results from ordinary live responses, and remove access tokens from saved data. WebSocket messages use the chat event contract, not GraphQL Variables; connection, authentication and re-authentication frames are in [shared chat](shared-chat.md#postman-websocket-verification).

Remove fixtures only from the exact dedicated disposable database after recording results, then drop that database after verifying its full expected name. Remove only the test server's temporary upload directory, close chat clients, and stop the server you started. Do not change development records or counters. Since all fixtures and counters belong to the disposable database, dropping it removes their increments together. Clear fixture IDs from active Postman Variables; saved example IDs are historical afterward.

## Focused shared-chat upgrade acceptance — 2026-10-11

The approved upgrade adds distinct-member presence snapshots, authenticated per-account typing aggregated across tabs and 50-message memory retention. See [the current contract and exact Postman WebSocket recipes](shared-chat.md). No GraphQL change or database migration is required. Earlier five-message test records describe the prior implementation.

- Non-writing backend typecheck and focused non-fixing socket lint passed.
- 16 socket unit tests and 18 real WebSocket integration tests passed. The integration run used its uniquely named disposable database and ephemeral port, then cleaned up clients/application/database.
- This is focused chat validation, not a new whole-backend acceptance run. No live Postman examples were saved, development records changed, or existing server stopped.


## Focused shared-chat profile-photo acceptance — 2026-10-11

- User requested saved member photos instead of initials. Chat identity now additionally exposes `memberImage` from the current verified account; no JWT claim, contact-data exposure, GraphQL change, extra profile query or migration was added. Missing photos are empty strings; older frames without the field remain frontend-compatible. ADMIN names remain unlinked.
- Backend non-writing typecheck, focused non-fixing lint, 39 auth/socket unit tests and 19 real WebSocket integration tests passed. These supersede the earlier focused chat totals only for the changed suites; they are not a whole-backend acceptance rerun.
- Frontend Yarn typecheck, focused non-fixing lint and 50 tests passed. The seven chat tests include the actual MUI Avatar with controlled image-load failures, current/removed photos, all roles, legacy/offline messages and People-view photos.
- [Chat contract and exact photo Postman frames](shared-chat.md#profile-photo-verification--2026-10-11) document setup, responses, spoofing rejection and cleanup. Image integration fixtures verify paths, not file bytes. No saved live Postman examples or development fixture writes were made. The ephemeral server and disposable database were cleaned up; existing servers were left running.


## Authentication upgrade acceptance — 2026-10-13

The approved authentication upgrade adds 15-minute access JWTs, rotating seven-day sliding refresh cookies, fixed 30-day database sessions, immediate checks of current session/account status, independent device sessions and owned session controls. GraphQL/Apollo and existing business roles/rules remain intact. See [the complete authentication guide](authentication.md) for exact configuration, schema/index setup, lifecycle/security decisions, endpoint contracts, Postman operations/Variables, changed-file manifest, validation and limits. Prior auth instructions describe the earlier lifecycle; current login/signup require allowlisted Origin and X-TripLink-Auth, and old access tokens require a fresh sign-in.

Acceptance: 141 unit tests/16 suites; 203 API integration tests/16 suites; 17 batch tests/3 suites; 93 frontend tests. Both non-writing typechecks, non-fixing lint, diff checks and frontend GraphQL validation (63 documents/15 fixtures/0 errors) passed. Disposable databases and task-owned browser servers are cleaned after validation. An intermediate repeated article ownership assertion failed; both its fresh isolated rerun and the subsequent full API rerun passed. Chrome browser evidence and limitations are recorded in the guide. Production origins remain configurable and undecided; production index setup/hosting checks and actual Postman live example saving were not performed.


## Authentication extension acceptance — 2026-10-13

The [account-security report](account-security.md) records the exact new/changed files, endpoint contracts, migration, configuration and release blockers. Complete API integration: 230 tests/17 suites passed. Complete unit run in the applied backend: 161 tests/18 suites passed. Complete batch integration: 17 tests/3 suites passed. Frontend: 103 tests passed; 63 GraphQL documents/15 fixtures validated without errors. Non-writing type checks, whole-backend non-fixing lint and focused frontend non-fixing lint passed. Provider cryptographic validation is offline; API exchange/SMTP are mocked. No real-provider/SMTP or live Postman acceptance is claimed. Development records were preserved. Production audit found 32 inherited advisories including one critical; remediation remains a release blocker. On 2026-12-17 the December patches brought this to 22 production advisories (11 high, 11 moderate, none critical), and the `file-type` override and `semver` update the same day to 19 (11 high, 8 moderate, none critical); see [account security](account-security.md#i-executed-validation).


## Integration test reliability — 2026-12-17

Test-only changes; no API, schema, security or Postman change. Commits: `44caba2`, `24e19a3`, `89f0615`, `d0d053d`, `fb4d26b`.

### Problems found and fixes

- **Leftover fixture databases.** Mongoose builds collections and indexes in the background after the app starts. A build still running when `afterAll` drops the database recreates it. `dropTestDatabase(connection)` in `apps/trip-link/test/test-database.ts` waits for those builds (`model.init()`) for at most 10 s, then drops the database. The limit keeps a stalled cluster from failing the cleanup hook of a suite whose tests passed; the worst case is one leftover database. It is used by agent-profile, ranking, follow, upload, help-center, local-provider and both smoke tests. local-provider previously emptied its collections and kept its uniquely named database; it now drops it after its exact-name guard.
- **Requests answered by another local program.** When the app is not already listening, supertest 6.3.4 starts it on a random port on all interfaces for each request, then sends the request to `127.0.0.1`. macOS allows that bind even when another program holds the same port on `127.0.0.1` (for example an editor or agent helper), and the more specific binding receives the request. Symptoms were intermittent: a response from the other program (a non-TripLink 401 body with no GraphQL `errors`), hung requests, and a jest process that did not exit. `listenOnLoopback(app)` in `apps/trip-link/test/test-server.ts` listens on a free `127.0.0.1` port once after `init()`, so supertest reuses it. It is called in 17 API suites and two batch suites (`app`, and the `api` app in `booking-expiry`); the socket suite already listened on `127.0.0.1`.

Rules for new integration suites: call `listenOnLoopback(app)` after `init()` before using supertest, and call `dropTestDatabase(connection)` only after the suite's exact-name check. It waits only for the connection it is given, so a suite with more than one connection to its database must first call `waitForIndexes(otherConnection, INDEX_BUILD_WAIT_MS)` for each of the others. Also call `waitForIndexes(connection)` at the end of `beforeAll`, with `INDEX_SETUP_TIMEOUT_MS` as its limit, in suites that use short waits or can finish before the index builds do.

### One-time cleanup

23 leftover test databases from earlier runs (18 local-provider, 3 ranking, 1 help-center, 1 deployment QA) were dropped. The exact names were recorded and dry-run first, and the databases configured in `MONGO_DEV`/`MONGO_PROD` were excluded. The cluster went from 33 databases and 372 collections to 14 and 78. No development records were changed.

### Validation

| Check | Result |
| --- | --- |
| Non-writing type check, non-fixing lint of changed files, `git diff --check` | Passed |
| Each changed suite run 3 times, leftover check after each | Passed, no new databases |
| help-center run 12 times after the loopback fix (failed about 1 run in 4 before) | 12/12 passed |
| Full API integration run | 249 tests / 18 suites passed (463 s) |
| Full batch integration run | 17 tests / 3 suites passed |
| Leftover test databases after both runs | 0 |

Unit suites were not rerun because only test files changed. Earlier full API runs during this work did fail. Run 1 had 13 failed tests: eight AI tests whose setup stalled on MongoDB index builds, and five board-article tests (two race-test timeouts and three unexpected responses). Four suites' cleanup hooks also timed out on the same stalls, before the wait was bounded. Run 3 had 4 failures: three help-center timeouts, matching three hung connections to an editor helper's port, and one socket authentication timeout. Run 4 had one help-center failure with the same symptom (an expected error missing); the other program's response body was captured in later repeat runs, not in run 4 itself. The MongoDB stalls in run 1 and the socket timeout were unexplained at the time and did not recur in that work. A likely cause was found on [2026-12-22](#integration-test-stability--2026-12-22): index builds from suites that start together. These are automated results, not saved Postman examples.

## NestJS 11 and Apollo Server 5 upgrade — 2026-12-17

Dependency upgrade with one configuration change; details and the changed-file list are in [completed tasks](COMPLETED_TASKS.md#nestjs-11-and-apollo-server-5-upgrade--2026-12-17). The code-first GraphQL schema is unchanged.

### Behaviour changes for clients and Postman

- Variables that do not match the schema (wrong type, unknown or missing input field) now return **HTTP 400** with `errors[0].extensions.code: "BAD_USER_INPUT"`; before the upgrade the same body arrived with HTTP 200. Resolver errors (UNAUTHENTICATED, FORBIDDEN, BAD_REQUEST, NOT_FOUND, CONFLICT, AUTH_RATE_LIMITED) still return HTTP 200, and query validation failures (`GRAPHQL_VALIDATION_FAILED`) still return HTTP 400. Apollo Client 3 reports HTTP 400 responses as network errors with the GraphQL body attached.
- GraphiQL replaces GraphQL Playground at `GET /graphql` outside production. With `NODE_ENV=production` no landing page is served (`GET /graphql` returns HTTP 400).

Postman check, against a server started with `NODE_ENV=test` and a disposable `MONGO_DEV` database (never against `MONGO_PROD`): POST `/graphql`, no token, headers `Content-Type: application/json`. Query:

```graphql
query GetTours($input: ToursInquiry!) {
	getTours(input: $input) {
		metaCounter {
			total
		}
	}
}
```

Variables `{ "input": { "page": 1, "limit": 10, "search": {} } }` return HTTP 200 with data. Variables `{ "input": { "page": "one", "limit": 10, "search": {} } }` return HTTP 400 with `BAD_USER_INPUT` and `data` absent. This is a read-only query; it creates no fixtures.

### Validation

| Check | Result |
| --- | --- |
| `./node_modules/.bin/tsc --noEmit --incremental false` | Passed, no source changes needed |
| `./node_modules/.bin/eslint "{src,apps,libs,test}/**/*.ts"` | 0 errors, 0 warnings |
| Full unit run | 181 tests / 19 suites passed |
| Full API integration run | 249 tests / 18 suites passed (526 s) |
| Full batch integration run | 17 tests / 3 suites passed |
| Printed code-first schema, before and after (database-free schema factory, sorted) | Identical, 960 lines |
| HTTP status, database-free app with TripLink's GraphQL options and error formatter, old and new packages | Only invalid Variables changed (200 → 400) |
| `npm audit --omit=dev` | 19 → 1 advisory (GHSA-c4qx-w738-7hr3, listed against 4 packages); including dev tooling 51 → 25 |

The first API run stopped in its first suite: `@nestjs/platform-socket.io` had been removed as unused, but test apps that do not install `WsAdapter` fall back to Nest's default Socket.IO adapter for the chat gateway, and Nest exits when it is missing. The package was kept (upgraded to 11.2.14) and the full runs above were repeated. The aborted run left one empty disposable database (`tl_bk_e2e_6b22f64bcdc7812fd14bca17`), which was dropped after an exact-name check. Four older `tl_*_e2e_*` databases from before this task were left untouched. These are automated results, not saved Postman examples.

## NestJS 12 and @nestjs/graphql 14 upgrade — 2026-12-17

Stage 2 of the dependency upgrade; details and the changed-file list are in [completed tasks](COMPLETED_TASKS.md#nestjs-12-and-nestjsgraphql-14-upgrade--2026-12-17). No API, schema or behaviour change was intended or observed. Every Jest command now needs `NODE_OPTIONS=--experimental-vm-modules` (see [Reproduce the checks](#reproduce-the-checks)).

| Check | Result |
| --- | --- |
| `./node_modules/.bin/tsc --noEmit --incremental false` | Passed (after the TypeScript 6 `tsconfig.json` changes) |
| `./node_modules/.bin/eslint "{src,apps,libs,test}/**/*.ts"` | 0 errors, 0 warnings |
| Full unit run | 181 tests / 19 suites passed |
| Full API integration run | 250 tests / 18 suites passed (510 s) |
| Full batch integration run | 17 tests / 3 suites passed |
| `nest build trip-link`, `nest build batch` (webpack) | Both compiled; `dist/apps/<app>/main.js` written |
| Printed code-first schema compared with the NestJS 11 install | Identical |
| HTTP status and landing page, database-free app with TripLink's GraphQL options | Unchanged from NestJS 11: invalid Variables 400, resolver errors 200, GraphiQL outside production only |
| `npm audit --omit=dev` | 1 advisory (GHSA-c4qx-w738-7hr3) listed against 1 package; including dev tooling 21 |
| Leftover test databases created by these runs | 0 |

Postman: no operation, Variables, role or response changed, so the existing recipes apply unchanged. No live Postman request was run or saved. These are automated results.

## Upload and booking error changes — 2026-12-22

Full integration run after the [upload error](COMPLETED_TASKS.md#clear-upload-size-and-multipart-errors--2026-12-17) and [booking state error](COMPLETED_TASKS.md#clear-booking-state-errors--2026-12-22) changes.

| Check | Result |
| --- | --- |
| `./node_modules/.bin/tsc --noEmit --incremental false` | Passed |
| Whole-repository non-fixing ESLint | 0 errors, 0 warnings |
| Full unit run | 187 tests / 19 suites passed |
| Full API integration run | 251 tests / 18 suites passed (259 s, `--maxWorkers=4`) |
| Full batch integration run | 17 tests / 3 suites passed (70 s, alongside the API run) |
| Leftover test databases created by these runs | 0 |

Each suite uses its own disposable database, so this run used `--maxWorkers=4` for the API suites instead of `--runInBand`. These are automated results; no live Postman request was run or saved.

## Integration test stability — 2026-12-22

Two problems appeared when the API suites (`--maxWorkers=4`) and the batch suites ran together: chat tests timed out, and an empty `tl_app_e2e_…` database was sometimes left behind.

**Cause.** The app starts 66 index builds on each suite's empty database. Several suites starting together send over 300 builds to the shared test cluster at once. The cluster then stalls: ordinary commands took 5–9 seconds instead of about 0.05.

- The chat test waited 5 seconds for a reply that needed one stalled account lookup.
- The welcome-page suite finished before its builds. `dropTestDatabase` waited its 10-second limit, dropped the database, and the unfinished builds created it again.

**Fix (tests only).** `waitForIndexes(connection)` in `apps/trip-link/test/test-database.ts` waits up to 45 seconds in `beforeAll`. The chat suite and both welcome-page suites use it. The chat suite also waits up to 15 seconds for a message and now uses `dropTestDatabase`.

| Check | Before | After |
| --- | --- | --- |
| Five suites started together, 3 rounds: chat test | Failed 3 of 3 | Passed 3 of 3 |
| Same rounds: leftover databases | 3 | 0 |
| Full API and batch run together: chat suite | Failed in 2 of 3 runs that day | Passed 2 of 2 |
| Full API and batch run together: leftover databases | 0 | 0 |

The first full run after the fix passed 258 of 259 API tests and 17 of 17 batch tests. The one failure had a different cause: `refresh-session.e2e-spec.ts`, "allows one atomic rotation and an idempotent same-operation recovery", compared two whole cookies. Their tokens and `Expires` values were identical, but `Max-Age` was 604799 in one and 604798 in the other because the replies fell on either side of a second. The API behaved correctly. The test now requires everything except `Max-Age` to be identical and allows `Max-Age` to differ by at most 2 seconds.

| Final check | Result |
| --- | --- |
| Type check, whole-repository non-fixing lint | Passed |
| Full API integration run | 259 tests / 19 suites passed (159 s, `--maxWorkers=4`) |
| Full batch integration run | 17 tests / 3 suites passed (62 s, alongside the API run) |
| Leftover test databases | 0 |

Unit tests were not rerun because only integration tests and documentation changed.

## Integration test workers and clock tests — 2026-12-23

`npm run test:e2e` used Jest's default of 11 suites at once on a 12-core computer. This overloaded the shared test cluster in the way described above, and setup steps ran out of time. Tests and test configuration only; no application code changed.

| Suites at once | API tests passed | Time | Leftover databases |
| --- | --- | --- | --- |
| 11 (old default; the first of two runs overlapped other work) | 162 and 102 of 260 | 127 s and 151 s | 16 in total |
| 4 | 260 of 260 | 152 s | 0 |
| 2 | 259 of 260 (a clock test, below) | 290 s | 0 |

**Workers.** `apps/trip-link/test/jest-e2e.json` now sets `"maxWorkers": 4`. A command-line value such as `--maxWorkers=2` or `--runInBand` still overrides it.

**Clock tests.** Request limits restart at each clock minute. Two tests counted requests in real time, so a run that crossed into a new minute allowed one request too many: "enforces exactly six requests per member per minute across two service instances" in `ai.e2e-spec.ts` and "uses atomic shared rate-limit buckets and preserves records after rejection" in `refresh-session.e2e-spec.ts`. Forcing that crossing made both old tests fail 3 of 3 times. They now hold the clock during the test, and also check the last millisecond of the minute and the first request of the next one. The limits work as designed.

| Check | Result |
| --- | --- |
| The two changed test files, 5 rounds | 26 of 26 passed each time |
| Full API integration run with plain `npm run test:e2e`, 3 runs in a row | 260 tests / 19 suites passed each time (181 s, 156 s, 180 s) |
| Full batch integration run, alongside the third API run | 17 tests / 3 suites passed (59 s) |
| Type check, whole-repository non-fixing lint | Passed |
| Leftover test databases from these runs | 0 |

**Gap found here, fixed [later that day](#test-database-cleanup-in-every-suite--2026-12-23).** Running a single quick test with `-t` could still leave an empty database. The three runs that forced the minute change left three `tl_rfs_e2e_…` databases, because the suite dropped its database before the index builds finished and they created it again. They were empty and were dropped by exact name. Suites that called `connection.dropDatabase()` directly, instead of `dropTestDatabase`, did not wait for those builds.

Unit tests were not rerun because only integration tests, their configuration and documentation changed. The suites still depend on a shared online database, so a slow cluster can still cause timeouts.

## Test database cleanup in every suite — 2026-12-23

Twelve integration suites dropped their database directly, without waiting for the index builds that Mongoose starts with the app. When a suite finished quickly, for example with `-t`, the unfinished builds created the database again, empty. Test cleanup only; no application code, API or Postman change.

**Fix.** All twelve now use `dropTestDatabase`, after the same exact-name checks as before: `account-security`, `ai`, `auth`, `board-article`, `booking`, `comment`, `refresh-session`, `review`, `tour-interactions` and `tour` in the API, and `booking-expiry` and `ranking` in batch. No suite drops its database directly any more.

**Two connections in `booking-expiry`.** This suite starts the batch app and the API app on one database, each with its own connection. The batch connection has 3 models and the API connection has 18. Waiting only for the batch connection still left a database every time, so the suite first waits for the API connection.

One quick test from each of the twelve suites, four suites at a time:

| Version | Databases left behind |
| --- | --- |
| Before, 3 rounds | 3, 4 and 3 |
| Helper only, in a temporary copy, 2 rounds | 1 and 1 (`booking-expiry`) |
| Final version, 3 rounds | 0, 0 and 0 |

| Check | Result |
| --- | --- |
| `ai`, `refresh-session`, `review` and `booking-expiry`, one quick test each, run on their own | Passed, no databases left |
| Full API integration run | 260 tests / 19 suites passed (171 s) |
| Full batch integration run, alongside the API run | 17 tests / 3 suites passed (60 s) |
| Type check, whole-repository non-fixing lint, formatting of the test files | Passed |
| Leftover test databases | 0 |

The empty databases from the "before" and "helper only" rounds were dropped by exact name. Unit tests were not rerun because only integration test cleanup and documentation changed.

**Limit.** `dropTestDatabase` still stops waiting after 10 seconds, so that a stalled cluster cannot fail a suite whose tests passed. A longer stall can still leave one empty database.

## Apollo Server 6 and GraphQL 17 — 2026-12-27

Dependency upgrade; details and changed files are in [completed tasks](COMPLETED_TASKS.md#apollo-server-6-and-graphql-17--2026-12-27). The GraphQL schema is identical, and existing Postman requests work unchanged.

### Behavior changes for clients and Postman

- GraphQL's own English error texts changed, for example `Variable "$input" has invalid value at .page: Int cannot represent non-integer value: "1"`. HTTP status and `extensions.code` stay the same.
- A subscription request now returns the code `GRAPHQL_VALIDATION_FAILED` instead of `BAD_REQUEST`, still with HTTP 400. The API has no subscriptions.
- Manipulated upload requests that attach a file inside another file now return HTTP 400 `BAD_REQUEST`.
- When the client disconnects, the server stops preparing the answer. An action that has started still finishes.

Postman check: POST `/graphql`, no token. Query `query T($input: ToursInquiry!) { getTours(input: $input) { metaCounter { total } } }`. Variables `{ "input": { "page": 1, "limit": 5, "search": {} } }` return HTTP 200 with data. With `"page": "1"` the request returns HTTP 400 `BAD_USER_INPUT` with the text above. The query only reads, so there is nothing to clean up.

### Validation

| Check | Result |
| --- | --- |
| Type check, whole-repository non-fixing lint | Passed |
| Full unit run | 193 tests / 19 suites passed |
| Full API integration run | 337 tests / 23 suites passed (207 s) |
| Full batch integration run, alongside the API run | 17 tests / 3 suites passed |
| Printed schema, before and after | Identical |
| 104 equal requests to the old and the new API as real servers | 87 answers identical, 17 with the changed texts above |
| 72 bookings, confirmations, payments and cancellations with a broken connection | All completed; seats, counters and payment data correct, as with the old API |
| `npm ci`, build and start of both apps on Node 22.24 with npm 10.9.4 | Passed |
| `npm audit --omit=dev` | 0 advisories |

No live Postman request was run or saved. These are automated results.
