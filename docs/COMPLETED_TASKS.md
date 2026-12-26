# TripLink completed tasks

## Gemini AI assistant integration — 2026-10-13

Implemented the separately approved AI assistant in the existing frontend/backend architecture after inspecting TripLink and Nestar module/auth/chat/tour references. Nestar has no AI feature equivalent. Kept Apollo/GraphQL, current-account authentication, the existing shared room, and all existing dependency versions.

### Behavior and impacts

- Added authenticated aiChat for ACTIVE USER/AGENT/ADMIN, with validated 1–1000-character input, at most five prior user/assistant turns, and current public tour grounding through exported TourService. Default replies request 1–3 sentences/200 tokens; explicit detail permits 600. One official @google/genai 2.28.0 request attempt, minimal thinking, no automatic retries, and a 20-second provider timeout.
- GEMINI_API_KEY is backend-only; GEMINI_MODEL defaults to gemini-3.5-flash-lite. Missing key/provider failures expose safe AI_UNAVAILABLE or AI_RATE_LIMITED codes.
- New MongoDB ai_usage collection holds only TTL quota counters and ownership-tagged 60-second request leases: per member 6/minute, 60/day and one in flight; global 60/minute and 1000/day. Quotas are shared across application processes and fail closed.
- No existing tour/member/booking schema, role or lifecycle change. Public sources include exact effective prices and trusted detail IDs. No AI booking/payment/cancellation writes or personal booking data. Catalogue context is partial and bounded; translated keyword retrieval has documented limits.
- Added a separate glass AI panel beside Shared chat using existing MUI/SCSS. Welcome, quick actions, plain-text bubbles, sources, loading/manual retry, synchronous submission locking, clear, session memory across routes, logout/token cleanup, IME-safe Enter, auto-scroll, mobile viewport/focus handling and reduced-motion support. Desktop rooms remain independently accessible.
- Backend SDK was installed with isolated Yarn resolution and nested dependencies. Comparing the original and new package-lock entries found zero existing packages changed and 41 added SDK/tree entries. No frontend dependency or framework upgrade.
- Exact created/modified file manifest, configuration, API contract, Postman operation/Variables/role prerequisites and success/rejection/cleanup recipes are in [the AI guide](ai-assistant.md#files).

### Validation and cleanup

- Frontend non-writing yarn typecheck and focused non-fixing lint: passed, zero lint warnings/errors.
- All 79 frontend tests passed, including five AI tests and seven existing chat tests.
- Backend non-writing typecheck and focused non-fixing AI/module lint: passed, zero warnings/errors.
- 23 focused AI unit tests passed.
- Eight real AI HTTP/MongoDB tests (mocked Gemini) and 19 existing real WebSocket tests passed, 27 total. Fixtures verified their uniquely named disposable database before cleanup; databases, applications and WebSocket clients were cleaned up.
- Frontend contract check: 63 GraphQL documents and 15 existing variable fixtures, zero errors; AI Variables additionally exercised by DTO/HTTP tests. Both repository diff checks passed.
- Chrome: isolated frontend on 3011 and disposable backend on 3088; AI response with real fixture tour/source facts, shared-room echo while both panels open, adjacent launchers, and 390px mobile panel. Gemini was mocked. Desktop/mobile screenshot review returned ship with no material fixes; incumbent visual-system documentation was preserved.
- Task-owned preview browser tab closed; both temporary servers stopped and ports confirmed closed. The exact preview database was verified and dropped. Existing servers on 3000/3007 remained untouched. No development records, counters, credentials or uploads changed. No Git commits or saved Postman examples.
- Initial sandboxed MongoDB DNS failed; the same integration command passed with approved network access. Preview displayed an existing homepage date-picker hydration warning and shared-chat focus warning while changing emulated devices. Unrelated fixture homepage data was deliberately incomplete.
- The Impeccable detector binary was unavailable, so final review used screenshots/source. No new visual identity or design documentation files were created.

### Limits and next task

GEMINI_API_KEY is absent in the backend environment; no real Gemini generation, language-quality/latency evaluation, production deployment or load test was performed. This is focused integration acceptance, not a new whole-backend acceptance pass. Add the key locally and restart the backend before live use. Next backend task: a small live Gemini acceptance pass using disposable fixtures, with explicitly recorded provider responses and token usage.



## Shareable tour search URLs — 2026-10-10

Implemented Nestar-style `/tour?input=<URL-encoded JSON>` in the existing frontend. Inspected Nestar's property page/filter/homepage navigation and backend property resolver, and TripLink's tour resolver, frontend types, inquiry DTOs and service filters. The frontend now restores applied filters, sorting, page and limit from the URL after router readiness. Search resets pagination to page 1; pagination preserves the complete inquiry; Reset clears filters while retaining the locale. Existing readable-parameter links and the unchanged property-route compatibility mapping remain supported. JSON input takes precedence over readable parameters.

### Behavior and impacts

- A shared parser/serializer constructs only allowed DTO fields and checks enum values, finite numbers, bounds, array sizes, string lengths, MongoDB agent IDs and date ranges. Unknown fields never reach GraphQL. Malformed/invalid links show an English/Korean/Russian error and Reset without mounting the tour query.
- Homepage search and hero destination links generate JSON URLs. Default inquiry is page 1, limit 12, createdAt/DESC and search `{}`. No separate Share button is needed; copy the browser address.
- Departure dates use ISO instants; local form display preserves the recipient's timezone. Unedited date endpoints retain their original instant, including a repeated daylight-saving hour. Untouched array filters and API filters without form controls survive submission. Existing single-value controls display the first array entry and replace that array only when edited.
- No backend business API, schema, authentication, dependency or configuration change. Existing Apollo `getTours` remains the data source. Links reproduce criteria against current data, not an immutable result snapshot. No token is included in generated links.

### Exact changed files

Frontend repository `/Users/a1234/Developer/tripLInk-next`:

- Created `libs/triplink/tourSearchUrl.ts` and `tests/tour-search-url.test.cjs`.
- Updated `libs/components/triplink/TourSearch.tsx`, `libs/triplink/homeSearch.ts`, `libs/components/homepage/HeaderFilter.tsx` and `tests/home-search.test.cjs`.
- Updated `public/locales/en/common.json`, `public/locales/kr/common.json` and `public/locales/ru/common.json`.

Backend repository: this completion record only (`docs/COMPLETED_TASKS.md`).

### Validation and resources

- Frontend `yarn typecheck`: passed (no emit, incremental disabled).
- Frontend `yarn test`: 21/21 passed, including JSON/Unicode/reserved-character round trips, invalid inputs, field allowlisting, readable-link compatibility, array/hidden-filter preservation, timezone/DST conversion and unedited endpoint preservation.
- Whole-frontend `yarn lint --no-cache`: passed, zero warnings/errors. Following final helper changes, direct non-fixing ESLint of all changed TypeScript/TSX files passed. Frontend/backend diff checks passed.
- Browser verification used a task-owned copy in `/private/tmp`, a temporary server on port 3011 and a test-only anonymous same-origin GraphQL proxy to the existing localhost:3007 API. The proxy logged only `getTours` Variables for comparison. This proxy was not added to either repository and does not validate production CORS configuration.
- Chrome Incognito: shared URLs restored controls/results, pagination preserved limit/sort/filters, reload and Back/Forward restored pages, unchanged submission retained arrays, category edits retained other filters, invalid Korean links emitted no tour query, and Reset preserved locale. The same shared link in another anonymous window produced identical GraphQL Variables and the same first tour.
- Safari Private Browsing: homepage submission and hero links used JSON input. The same shared URL in the temporary production build restored controls/results with identical GraphQL Variables and the same first tour as Chrome.
- An isolated `yarn build` passed (65 static pages, including existing application pages and the test-only proxy route). Temporary development hot reload intermittently displayed blank pages; the production-build Safari check succeeded. No production deployment or rebuild of the user's running frontend was performed. The existing Browserslist metadata warning remains; dependencies were not updated.
- Task-owned development/production servers stopped, port 3011 verified closed, and the exact temporary copy removed. Existing servers on ports 3000 and 3007 remained running. Only anonymous list queries were sent; no development records/counters or writable fixtures were changed. Safari and one task-owned Chrome window were closed; the UI timed out while locating the remaining Chrome test window, which may still be open.
- No Postman requests/examples or Git commits were created. The existing frontend server can continue serving its earlier build until the user rebuilds/restarts it.

Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.

## Nestar-next → TripLink-next frontend migration — 2026-10-09

Implemented the nine migration phases in the existing frontend directory, preserving repository history, Pages Router, React, Apollo, MUI, SCSS and next-i18next. Nestar frontend/backend sources and TripLink resolver/DTO/service contracts were inspected before feature adaptation. Bookings and simulated settlement have no Nestar equivalent; their behavior follows TripLink contracts.

### Phase results and impacts

1. **Baseline and transport:** repaired the original TypeScript blockers, updated package/visible branding, configured HTTP/GraphQL/native `/chat` endpoints at localhost:3007, and added backend CORS before GraphQL/upload processing. `FRONTEND_ORIGINS` is a comma-separated allowlist, defaulting to localhost:3000; POST/OPTIONS and Authorization/Content-Type/Apollo-Require-Preflight are supported. No business resolver/schema was changed.
2. **Contracts:** added operation-specific typed Tour, Booking, Review, AuthPayload, Member, Follow, Article, Comment and Chat contracts and 56 Apollo documents in the existing user/admin organization. Inputs are explicit; pagination is one-based with required search objects and empty totals. Added validation against the actual backend schema and DTOs.
3. **Authentication:** AuthPayload stores token and member separately; current-member restoration has loading/error states and generation checks that discard late responses. PHONE signup exposes USER/AGENT; password inputs are masked. Private cache/chat clear on logout, account changes and invalid sessions. Removed unsupported refresh/subscription behavior and credential logging; internal return URLs and validated role guards are enforced.
4. **Marketplace:** `/tour` and `/tour/detail` replace active property screens. Legacy URLs redirect with IDs and supported filters. URL filters, allowlisted sorting, destination/duration/departures/seats/effective prices/itinerary/ratings, homepage collections, public profiles/agent tours and public reviews use supported APIs. A neutral image fallback handles unavailable assets.
5. **Profiles and social:** supported profile/password fields, reusable authenticated multipart uploads, tour favorites/history, member likes and follow toggles/lists. Favorite initialization uses the actual favorite list; toggle results are authoritative and affected counters/lists refresh.
6. **Tour management:** preserved the mypage category workspace and mapped old categories. Agent draft creation/editing validates itinerary, departure dates, discounts and capacity without spreading output records into inputs. Owner transitions and admin publication/featured/status actions follow backend permissions; there is no tour hard-delete action. Admin tours replaces property management with a legacy redirect.
7. **Bookings and reviews:** USER/AGENT workspaces and admin lists support dedicated booking/payment transitions, historical snapshots and clearly labelled simulated payments. Completed/paid owning USER bookings enable reviews; existing-review lookup prevents a duplicate form. Review editing/removal and admin moderation use supported APIs. Submission locks and refetches handle lifecycle/capacity/rating updates.
8. **Community and chat:** article authoring uses plain text and AGENT/ADMIN permissions; ACTIVE members comment/like, owners edit/delete comments, and admins moderate. Native WebSocket `/chat` authenticates before sending, reads `data`, deduplicates stable IDs, retains five messages and clears connections/history across accounts. Reconnection is manual and authorization failure stops retries.
9. **Navigation, localization and cleanup:** responsive role navigation, workspace/admin layouts, English/Korean/Russian labels and loading/empty/error/forbidden/success states. Removed replaced property contracts/components and unsupported navigation; obsolete refresh/subscription dependencies and unused transitive lock entries were removed without upgrading dependencies. Admin home exposes management lists rather than fabricated statistics. Explicit translation configuration also removes fallback SSR initialization warnings.

Typecheck was run during feature phases; final checks below cover the complete resulting source. The exact file manifest follows. Existing frontend AGENTS.md edits belong to the user and were preserved.

### Validation performed

- Frontend `yarn typecheck` (`tsc --noEmit --incremental false`): passed.
- Frontend `yarn lint --no-cache`: passed, zero warnings/errors. Both repositories' `git diff --check`: passed.
- `yarn test`: 10/10 passed, covering capacity/lifecycle gates, refunds, safe redirects, chat deduplication, multipart mapping, locale keys, error classification and session race/cache cleanup.
- `yarn validate:contracts`: 56 documents and 10 representative GraphQL/DTO variable fixtures, zero errors; validation builds the current code-first backend schema without a database.
- `yarn test:integration`: passed using the actual frontend documents and actual backend bootstrap on a uniquely named disposable transaction-capable database and task-owned ephemeral server. Covers signup/login/current member, role rejection, draft/submission/publication, favorites/follows/profile, booking confirmation/simulated payment/completion, premature-review rejection and review creation/editing, article/comment/like. Test-only time travel affects only its own booking snapshot.
- Backend API Jest command: `node -r dotenv/config node_modules/jest/bin/jest.js --config apps/trip-link/test/jest-e2e.json --runInBand --no-cache --silent`: all 161 tests in 12 suites passed. Includes upload HTTP/static rejection, chat multi-client authentication/history/disconnect, ownership/account availability, transactional capacity races, settlement, reviews, moderation and social interactions. This was the API suite, not a new run of all backend unit/batch suites.
- Backend `./node_modules/.bin/tsc --noEmit --incremental false` and non-fixing ESLint of changed `apps/trip-link/src/main.ts`: passed. An initial noEmit invocation attempted an incremental cache write denied by the sandbox; the explicitly non-incremental retry passed without writing a cache.
- CORS: source-configured Express harness verified JSON/multipart OPTIONS 204, allowlist rejection and bypass of upload processing; the existing localhost:3007 server also returned the expected preflight headers.
- Native Safari/Chrome browser checks: anonymous discovery/details; Korean/Russian labels; viewport exercise; disposable USER login/reload/bookings/reviews/shared-chat echo; AGENT workspace/draft creation and admin rejection; ADMIN member/tour management and logout. The USER admin guard was also verified against a production build. These are selected real browser journeys, not exhaustive cross-browser or real-device acceptance.
- Final `yarn build`: passed, all 56 static pages generated. Final build embeds normal localhost:3007 endpoints and `/chat`, not the temporary fixture endpoint. No production deployment was performed.

### Data and resources

All write testing used uniquely named disposable databases, verified exact names before dropping, and task-owned servers/upload directories. Databases, uploads, clients, and temporary browser tabs were cleaned up; task servers were stopped. The user's existing backend process on port 3007 was not stopped or manually restarted. Development records/counters were not modified. No Git commit was created. Ignored `.env.development` received only the `/chat` WebSocket endpoint correction; environment secrets were not copied into documentation. Generated dependency/build artifacts are not source changes in the manifest.

### Limits and next task

Simulated payments and a shared last-five in-memory chat remain intentional. No real payments, notifications, direct messaging, dependency upgrades, router migration, new business APIs or fabricated aggregates were introduced. Frontend logout clears local/cache/socket state; this does not add backend token revocation. Legacy unused CSS/assets can remain where they do not participate in active property behavior. Full real-device/accessibility and every visual failure-state combination require further manual acceptance; automated backend rejection coverage does not establish all browser presentation states.

No actual Postman requests, saved live examples, load tests or deployment were performed. Next proposed backend task: actual Postman verification with named disposable fixtures and clearly named live examples, under separate approval. See backend-acceptance.md for role/fixture and multipart recipes.

### Postman verification for the CORS change

Endpoint: `http://localhost:3007/graphql`. Anonymous role; no token or writable fixture required for this read-only operation:

```graphql
query FrontendConnectivity($input: ToursInquiry!) {
  getTours(input: $input) {
    list { _id tourTitle }
    metaCounter { total }
  }
}
```

Exact Variables:

```json
{"input":{"page":1,"limit":1,"search":{}}}
```

1. POST with `Origin: http://localhost:3000`, `Content-Type: application/json`, `Apollo-Require-Preflight: true`; expect the normal GraphQL list (possibly empty) and matching Access-Control-Allow-Origin.
2. OPTIONS with `Origin: http://localhost:3000`, `Access-Control-Request-Method: POST`, and `Access-Control-Request-Headers: authorization,content-type,apollo-require-preflight`; expect 204 and the allow-origin/method/header values. This same preflight enables JSON and multipart. Browser multipart must generate its own boundary.
3. Repeat OPTIONS with an origin absent from FRONTEND_ORIGINS; expect no matching Access-Control-Allow-Origin. Postman does not enforce browser CORS; verify response headers and browser behavior. CORS is not business authorization: protected operations still require an ACTIVE supported role's bearer token.
4. Real upload success/rejection requests need disposable ACTIVE USER/AGENT fixtures and cleanup from backend-acceptance.md. Do not mutate development records to simulate rejection. The automated upload suite passed; these steps are a manual recipe, not saved Postman responses.

### Exact backend source/document files

- Modified `apps/trip-link/src/main.ts`: origin allowlist and preflight handling before uploads.
- Added `docs/COMPLETED_TASKS.md`: this implementation, validation and manual verification record.

### Exact frontend source/configuration manifest

`M` modified, `A` added, `D` deleted after replacement. Paths are relative to `/Users/a1234/Developer/tripLInk-next`.

```text
D	apollo/admin/mutation.ts
D	apollo/admin/query.ts
M	apollo/client.ts
M	apollo/store.ts
D	apollo/user/mutation.ts
D	apollo/user/query.ts
M	libs/auth/index.ts
M	libs/components/Chat.tsx
M	libs/components/Footer.tsx
M	libs/components/Top.tsx
M	libs/components/admin/AdminMenuList.tsx
D	libs/components/admin/community/CommunityArticleList.tsx
D	libs/components/admin/cs/FaqList.tsx
D	libs/components/admin/cs/InquiryList.tsx
D	libs/components/admin/cs/NoticeList.tsx
D	libs/components/admin/properties/PropertyList.tsx
D	libs/components/admin/users/MemberList.tsx
D	libs/components/agent/ReviewCard.tsx
D	libs/components/common/AgentCard.tsx
D	libs/components/common/CommunityCard.tsx
D	libs/components/common/PropertyBigCard.tsx
D	libs/components/community/TViewer.tsx
D	libs/components/community/Teditor.tsx
D	libs/components/cs/Faq.tsx
D	libs/components/cs/Inquiry.tsx
D	libs/components/cs/Notice.tsx
D	libs/components/homepage/Advertisement.tsx
D	libs/components/homepage/CommunityBoards.tsx
D	libs/components/homepage/CommunityCard.tsx
D	libs/components/homepage/Events.tsx
M	libs/components/homepage/HeaderFilter.tsx
D	libs/components/homepage/PopularProperties.tsx
D	libs/components/homepage/PopularPropertyCard.tsx
D	libs/components/homepage/TopAgentCard.tsx
D	libs/components/homepage/TopAgents.tsx
D	libs/components/homepage/TopProperties.tsx
D	libs/components/homepage/TopPropertyCard.tsx
D	libs/components/homepage/TrendProperties.tsx
D	libs/components/homepage/TrendPropertyCard.tsx
M	libs/components/layout/LayoutAdmin.tsx
M	libs/components/layout/LayoutBasic.tsx
M	libs/components/layout/LayoutFull.tsx
M	libs/components/layout/LayoutHome.tsx
D	libs/components/member/MemberArticles.tsx
D	libs/components/member/MemberFollowers.tsx
D	libs/components/member/MemberFollowings.tsx
D	libs/components/member/MemberMenu.tsx
D	libs/components/member/MemberProperties.tsx
D	libs/components/mypage/AddNewProperty.tsx
D	libs/components/mypage/Article.tsx
D	libs/components/mypage/MyArticles.tsx
D	libs/components/mypage/MyFavorites.tsx
D	libs/components/mypage/MyMenu.tsx
D	libs/components/mypage/MyProfile.tsx
D	libs/components/mypage/MyProperties.tsx
D	libs/components/mypage/PropertyCard.tsx
D	libs/components/mypage/RecentlyVisited.tsx
D	libs/components/mypage/WriteArticle.tsx
D	libs/components/property/Filter.tsx
D	libs/components/property/PropertyCard.tsx
D	libs/components/property/Review.tsx
M	libs/config.ts
D	libs/enums/board-article.enum.ts
D	libs/enums/comment.enum.ts
D	libs/enums/common.enum.ts
D	libs/enums/like.enum.ts
D	libs/enums/member.enum.ts
D	libs/enums/notice.enum.ts
D	libs/enums/notification.enum.ts
D	libs/enums/property.enum.ts
D	libs/enums/view.enum.ts
M	libs/hooks/useDeviceDetect.ts
D	libs/sweetAlert.ts
D	libs/types/board-article/board-article.input.ts
D	libs/types/board-article/board-article.ts
D	libs/types/board-article/board-article.update.ts
D	libs/types/comment/comment.input.ts
D	libs/types/comment/comment.ts
D	libs/types/comment/comment.update.ts
D	libs/types/common.ts
M	libs/types/customJwtPayload.ts
D	libs/types/follow/follow.input.ts
D	libs/types/follow/follow.ts
D	libs/types/like/like.input.ts
D	libs/types/like/like.ts
D	libs/types/member/member.input.ts
D	libs/types/member/member.ts
D	libs/types/member/member.update.ts
D	libs/types/property/property.input.ts
D	libs/types/property/property.ts
D	libs/types/property/property.update.ts
D	libs/types/view/view.input.ts
D	libs/types/view/view.ts
D	libs/utils.ts
M	next-i18next.config.js
M	next.config.js
M	package.json
M	pages/_admin/community/index.tsx
M	pages/_admin/cs/faq.tsx
M	pages/_admin/cs/inquiry.tsx
M	pages/_admin/cs/notice.tsx
M	pages/_admin/index.tsx
M	pages/_admin/properties/index.tsx
M	pages/_admin/users/index.tsx
M	pages/_app.tsx
M	pages/_document.tsx
M	pages/about/index.tsx
M	pages/account/join.tsx
M	pages/agent/detail.tsx
M	pages/agent/index.tsx
M	pages/community/detail.tsx
M	pages/community/index.tsx
M	pages/cs/index.tsx
M	pages/index.tsx
M	pages/member/index.tsx
M	pages/mypage/index.tsx
M	pages/property/detail.tsx
M	pages/property/index.tsx
M	public/img/logo/favicon.svg
M	public/locales/en/common.json
M	public/locales/kr/common.json
M	public/locales/ru/common.json
M	yarn.lock
A	.env.example
A	.eslintrc.json
A	apollo/admin/triplink.ts
A	apollo/user/triplink.ts
A	libs/auth/returnUrl.ts
A	libs/auth/token.ts
A	libs/components/triplink/AdminMembers.tsx
A	libs/components/triplink/Bookings.tsx
A	libs/components/triplink/Common.tsx
A	libs/components/triplink/Community.tsx
A	libs/components/triplink/Join.tsx
A	libs/components/triplink/Members.tsx
A	libs/components/triplink/Profiles.tsx
A	libs/components/triplink/Reviews.tsx
A	libs/components/triplink/Session.tsx
A	libs/components/triplink/TourDetail.tsx
A	libs/components/triplink/TourManagement.tsx
A	libs/components/triplink/TourSearch.tsx
A	libs/components/triplink/Tours.tsx
A	libs/components/triplink/Workspace.tsx
A	libs/triplink/chat.ts
A	libs/triplink/errors.ts
A	libs/triplink/rules.ts
A	libs/types/triplink/index.ts
A	libs/uploads/index.ts
A	pages/_admin/bookings/index.tsx
A	pages/_admin/reviews/index.tsx
A	pages/_admin/tours/index.tsx
A	pages/tour/detail.tsx
A	pages/tour/index.tsx
A	public/img/tour-placeholder.svg
A	scripts/contract-fixtures.cjs
A	scripts/runtime-smoke.cjs
A	scripts/validate-contracts.cjs
A	scss/triplink.scss
A	tests/migration.test.cjs
```

## First homepage redesign — 2026-10-10

Applied the frontend `skills/user-project/SKILL.md` to the user-approved first-pass plan. The supplied HTML was used as a design reference only. No backend implementation, schema, Apollo operations, authentication logic, admin layout, shared chat, or lower homepage tour sections were changed.

### Phase 1 — hero and working search implemented

- Five locally hosted reference photographs: Swiss Alps, Kyoto, Cappadocia, Seoul, and Bali. Teal background survives image failure. Neutral translated destination copy and existing `/tour` search links replace mock inventory/certification claims.
- React carousel with six-second autoplay, 700ms fade, previous/next, five indicators, counter, pause/play, and horizontal touch swipes. Pointer hover (excluding touch), keyboard focus, hidden tabs, and reduced motion suspend autoplay; timers/listeners clean up on unmount.
- Overlapping responsive native search form: destination, optional paired calendar dates, and integer traveler count 1–100. Same-day ranges allowed; reversed/partial/invalid ranges rejected. Local full-day endpoints serialize to ISO using the existing `text/start/end/seats/page` URL contract.
- Results date inputs accept ISO and existing datetime-local URLs, preserving milliseconds and existing filters/Apollo variables.
- Changed frontend files: `libs/components/homepage/HeaderFilter.tsx`, `libs/components/homepage/homeContent.ts`, `libs/components/layout/LayoutHome.tsx`, `libs/components/triplink/TourSearch.tsx`, `libs/triplink/homeSearch.ts`, `pages/index.tsx`, `tests/home-search.test.cjs`, shared SCSS/locales, and `public/img/homepage/{swiss-alps,kyoto,cappadocia,seoul,bali}.jpg`.
- Phase validation: `yarn typecheck` and `git diff --check` passed. Focused date tests cover optional dates, same-day ranges, invalid input, old URLs, Seoul/UTC, and New York 23-hour/25-hour DST days.

### Phase 2 — shared branding implemented

- Light sticky public header and responsive MUI modal navigation drawer; existing home/tour/agent/community/about routes, account links, logout, language selection, and ADMIN-only navigation preserved.
- Existing animated `BrandLogo`, white panels, home link, and footer non-interactive branding retained. Logo/favicon files were already present as uncommitted work before this pass and were not changed by this redesign.
- Responsive footer columns contain existing marketplace routes and five curated destination searches with the current-year copyright.
- Locally hosted Outfit and Plus Jakarta Sans variable fonts, OFL licenses, and `font-display: swap`, scoped to the redesigned components.
- Changed frontend files: `libs/components/Top.tsx`, `libs/components/Footer.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,ru}/common.json`, and `public/fonts/{Outfit.ttf,Outfit-OFL.txt,PlusJakartaSans.ttf,PlusJakartaSans-OFL.txt}`.
- Phase/final validation: `yarn typecheck`, `git diff --check`, all 14 tests from `yarn test`, and SCSS compilation passed. Rendered navigation was checked for anonymous/USER/AGENT/ADMIN across English/Korean/Russian using mocked presentation state, not real authentication changes.

### Runtime evidence and remaining visual checks

- Actual Safari/Chrome desktop views showed loaded photography/fonts, readable overlays, header navigation, and the overlapping search panel. Selecting Kyoto updated its heading/counter/CTA; Chrome autoplay advanced slides. Anonymous Safari and the existing USER Chrome session displayed the expected account controls.
- A temporary React/jsdom runtime harness passed carousel wraparound/navigation, active-only focus targets, autoplay scheduling, mouse/focus/visibility pauses, play/resume, touch swipe/cancel, reduced-motion behavior, image failure fallback, and timer/listener cleanup. These are DOM simulation checks, not real touch-device or layout measurements.
- Read-only live backend request to `http://localhost:3007/graphql` succeeded with `ToursInquiry` variables combining text `Seoul`, a same-day 2099-10-10 Seoul local range (`2099-10-09T15:00:00.000Z` through `2099-10-10T14:59:59.999Z`), page 1, limit 12, and `minimumAvailableSeats: 2`. Returned zero results without GraphQL errors. No records/counters were modified.
- Homepage English/Korean/Russian, a combined-search results URL, all five image URLs, and both font URLs returned HTTP 200. Each homepage response contained one h1.
- Browser inspection repeatedly failed with lost-window/screen-capture errors during responsive inspection. Exact 320px/440px/tablet visual QA, drawer keyboard/focus-return behavior in a real browser, all-language mobile layout, and real-device swipe/reduced-motion checks remain unverified. They must not be inferred from the DOM simulation or desktop screenshots. Existing loading/error/empty handling was retained; no induced backend failure was tested.
- No dependencies added, commits created, user servers stopped, or later homepage sections started.

Suggested frontend commit: `feat: redesign TripLink homepage hero and shared navigation`

Suggested backend documentation commit: `docs: record first homepage redesign and validation`

## Cinematic destination photography — 2026-10-10

Applied the user-approved plan and `skills/user-project/SKILL.md`. Expanded the existing homepage carousel to 14 destinations in this order: Swiss Alps, Seoul, Dolomites, Lofoten, Patagonia, Iceland, Santorini, Bali, Kyoto, Cappadocia, Petra, Samarkand, Istanbul, Sossusvlei.

### Completed changes

- Preserved Swiss Alps and Seoul photos byte-for-byte and retained their slide copy. Replaced Bali, Kyoto, and Cappadocia photos; added nine locally hosted destination JPEGs. All twelve new exports are 2560px wide, quality 90, without upscaling; original source widths range from 4735px to 8256px.
- Reviewed source location metadata/captions, Unsplash free-license status, original dimensions, JPEG decoding, sharpness, and wide/narrow crop previews before installation. Rejected portrait Patagonia, Iceland, and Kyoto candidates because wide cropping removed key subjects; installed landscape alternatives. Credits, source links, export URLs, original/export dimensions, and rejected candidates are recorded in frontend `public/img/homepage/SOURCES.md`.
- Added English, Korean, and Russian destination copy. Existing `/tour?text=...` CTA and footer search contracts retained; footer already consumes the shared destination list and now automatically includes all 14 destinations.
- Derived the counter from the list length. Added two rows of seven indicators on small screens and stacked tablet controls, with extra content spacing. Added scoped image focal positions for selected desktop/mobile crops.
- Changed frontend files: `libs/components/homepage/homeContent.ts`, `libs/components/homepage/HeaderFilter.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,ru}/common.json`, `public/img/homepage/SOURCES.md`, replaced `{bali,kyoto,cappadocia}.jpg`, and added `{dolomites,lofoten,patagonia,iceland,santorini,petra,samarkand,istanbul,sossusvlei}.jpg`.
- Preserved branding/compass animation, search logic, six-second carousel timing and fade behavior, tour sections, authentication, Apollo/backend integration, chat, favicon, and admin layout. No dependencies added. Preexisting `package.json`/`yarn.lock` changes were left untouched.

### Actual validation

- `yarn typecheck`, `git diff --check`, SCSS compilation, and all 14 existing tests from `yarn test` passed.
- A temporary React/jsdom runtime harness checked all 14 slide selections and their destination search links, dynamic counters, wraparound, one h1, inactive-link tabindex, autoplay, pointer/focus/visibility pauses, pause/play, touch swipe/cancel, reduced-motion behavior, image-error fallback, and timer/listener cleanup. All translated slide keys exist in en/kr/ru. These are DOM simulations, not browser layout or native keyboard/touch checks.
- Actual homepage HTTP response contained 14 slides, one h1, counter `01 / 14`, and all 14 matching footer destination links. Every local photo URL returned bytes identical to its disk asset and decoded successfully.
- Retained asset SHA-256 checks passed: Swiss Alps `1853ce20369697342a05ddf1e4b30e04498eedbaa1fae72f8ed695247a137b17`; Seoul `f88c283218b1f74deca522fe03be80112045385bce1c7dee469c7517bf5ce671`.
- Visual asset crop previews were reviewed at wide and narrow aspect ratios. Exact 320px, 440px, tablet, and desktop browser layout/text-contrast verification remains unverified: Safari displayed a blank page after reload despite a valid homepage HTTP response, and subsequent capture failed with ScreenCaptureKit error -3811. No cause was established. Real-browser keyboard activation, reduced-motion rendering, and real-device swipe also remain unverified; do not infer those passes from DOM simulation. No browser settings were changed.
- No commits created, servers stopped, backend implementation changed, or later homepage sections started.

Suggested frontend commit: `feat: expand cinematic destination carousel to 14 slides`

Suggested backend documentation commit: `docs: record cinematic carousel expansion and validation`

## Elegant, role-aware public navigation — 2026-10-10

Implemented the user-approved navigation plan using `skills/user-project/SKILL.md`, `.agents/skills/frontend-design/SKILL.md`, and `.agents/skills/web-design-guidelines/SKILL.md`. Inspected the current TripLink header/workspace/session logic and corresponding Nestar frontend header. Fetched current Vercel Web Interface Guidelines for the scoped review.

### Changes

- White sticky header with subtle border/shadow, teal typography, coral active-route underline, existing logo sizes/compass animation, and 8px vertical padding. Public links remain Home, Tours, Agents, Community, About.
- Existing MUI Menu presents initials/nickname, accessible full-name labeling, and role-specific shortcuts. All roles receive My workspace and Profile; USER gets My bookings/Favorites/My reviews; AGENT gets My tours/Create tour/Tour bookings/Tour reviews/My articles; ADMIN gets Admin management/My articles/Write article. Links point to existing workspace category URLs and admin users route. Logout calls the original auth function, separated by a divider.
- Stable desktop account-control width during session loading, long-name truncation, 44px controls, labeled native language select preserving current URL/query parameters, ArrowDown opening, native MUI menu navigation/dismissal/focus restoration, and closure on route/session/role/breakpoint changes.
- Retained 1200px breakpoint. White mobile drawer contains public links, inline role-specific account links, Logout, and language control. MUI handles modal focus containment. Scoped reduced-motion overrides and overscroll containment apply to portal surfaces. Added translated skip-to-content link with focused target and header scroll offset.
- Exact frontend files changed this task: `libs/components/Top.tsx`, `scss/triplink.scss`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/ru/common.json`. Existing cinematic-photo changes in shared SCSS/locales were preserved. Preexisting package/lockfile changes were not touched; no dependencies added.
- No GraphQL/API/schema/security rules, backend implementation, authentication implementation, logo component, footer styles/content, carousel/search, tour sections, shared chat, or separate admin toolbar were changed.

### Actual validation

- `yarn typecheck`, `git diff --check`, SCSS compilation, and all 14 existing `yarn test` cases passed. The first typecheck caught an optional translation-result type for the nickname fallback; corrected it to a string and subsequent checks passed.
- Temporary React/jsdom test with actual MUI components passed loading/anonymous presentation and USER/AGENT/ADMIN across en/kr/ru; all shortcut destinations; nested public and category active states; accessible long nickname; ArrowDown menu opening/navigation; Escape and focus return; drawer link parity, modal focus containment and focus return; language URL/query preservation; route/logout/auth-loss closure; and skip-link target focus. Authentication/logout were mocked, not real account changes. No layout engine is present in jsdom.
- Actual Chrome desktop screenshot showed the refined white header, one-row five-link navigation, active underline, initials/nickname/language controls, and complete AGENT menu without clipping. Chrome accessibility state exposed all expected live AGENT shortcuts. No authentication state was changed for testing.
- Scoped guidelines review addressed labels, semantic navigation/actions, decorative icons, focus states, skip navigation, long content, minimum touch controls, modal overscroll, reduced motion, and native select colors. No remaining actionable static findings in the changed navigation scope.
- Exact 320px/440px/tablet/1200px layout matrix and all-language visual checks remain unverified. Safari continued showing a blank page after reload, and native Chrome input/observation switched between windows; real keyboard commands did not yield a reliable visible state change. Real-browser keyboard/focus and reduced-motion rendering must not be inferred from DOM simulations. Desktop screenshot success does not establish the responsive matrix.
- No commits created, servers stopped, browser preferences changed, or backend fixtures/records modified.

Suggested frontend commit: `feat: refine TripLink navigation with role-aware account menus`

Suggested backend documentation commit: `docs: record public navigation redesign and validation`

## Deep teal navigation and premium logo refinement — 2026-10-10

Implemented the user's requested follow-up using the supplied Riviera screenshot as visual reference, plus user-project, frontend-design, and web-design-guidelines. Current guidelines were fetched for the scoped review. No third-party site content was treated as instructions.

- Changed `libs/components/BrandLogo.tsx`, `libs/components/Top.tsx`, and `scss/triplink.scss` only in the frontend. Preserved preexisting work in those files.
- Public navigation now uses solid deep teal `#073f4c`, white 17px desktop navigation, larger 17px drawer links, 14px account/language controls, stronger teal hover/active backgrounds, and pale coral focus/active accents. Expanded inner width to 1440px while retaining the 1200px drawer breakpoint and 44px controls.
- Replaced the displayed PNG lockup with the existing inline vector compass plus a Georgia serif TripLink wordmark and coral dot. Removed the large white logo panel and small raster tagline from the displayed component; the original PNG asset is preserved. The header uses an optional `inverse` prop (default false); the footer receives the same refined logo in dark teal by default. Compass badge remains stationary and the existing 900ms hover/focus spin, reduced-motion and touch-only exclusions are retained. Each instance keeps unique gradient/filter IDs and one accessible TripLink label; SVG and visual lettering are decorative.
- Corrected inherited font styling so both Trip and Link use the same serif family despite the global reset, and header links use the intended Jakarta family. No dependencies, image-generation tooling, or raster edits needed for the code/vector logo refinement.
- Validation: `yarn typecheck`, `git diff --check`, and SCSS compilation passed. Existing actual-MUI/jsdom navigation harness passed USER/AGENT/ADMIN across all three locales, shortcut links, arrow navigation/Escape/focus return, drawer focus containment, language URL preservation, closure behaviors and skip focus. A two-instance logo render check passed unique IDs, valid gradient/filter references, decorative SVG attributes and accessible labels.
- White-on-header contrast calculated at 11.51:1. Actual Chrome desktop screenshots confirmed the teal surface, larger one-row links, legible serif wordmark, compact compass badge and account controls without visible clipping. A typography inconsistency observed in the first screenshot was corrected and confirmed in the final screenshot.
- Exact mobile/tablet viewport matrix, real-device interaction and animated/reduced-motion rendering remain unverified. Static responsive/motion styles were inspected; DOM checks are not visual layout validation. No authentication, Apollo/GraphQL/backend logic, homepage/carousel/search, shared chat, admin toolbar, favicon or photograph assets were modified. No commits created or servers stopped.

Suggested frontend commit: `feat: add deep teal navigation and refined TripLink branding`

Suggested backend documentation commit: `docs: record navigation and logo styling refinement`


## Premium cinematic hero and floating tour search — 2026-10-10

Implemented the user's supplied hero/search brief using user-project, frontend-design, web-design-guidelines, and framer-motion-animator. Read the project/backend instructions and acceptance context, inspected the existing carousel/search and Nestar reference, and fetched the current Web Interface Guidelines. Adapted the brief to installed packages and the existing React-state carousel rather than adding dependencies.

### Changes

- Refined the homepage hero with rounded framing, layered cinematic overlays, responsive typography, glass controls, stable pill indicators, tabular slide counter, restrained fades/text entrance, and a gentle image zoom that pauses with carousel interaction and respects reduced motion.
- Preserved all 14 photographs, destinations, search links, six-second autoplay, hover/focus/visibility pauses, touch swipe, wraparound, active-only link focus, image fallback, and timer cleanup. Used Next Image for responsive optimized loading; initially render the first two images and progressively retain visited/current-next images.
- Extracted HomeSearchForm with installed MUI calendar popovers, localized calendar text/date formatting, a traveler popover with integer limits 1–100, field icons, visible focus states, validation feedback, and guarded loading/retry behavior. Retained the existing buildHomeSearch contract, optional paired dates, local day boundaries, and /tour query parameters. No Apollo, API, schema, authentication, or backend-service changes.
- Added English, Korean, and Russian labels for the new controls. Refined scoped desktop/tablet/mobile styles while preserving the existing navigation, logo animation, footer, lower tour sections, shared chat, and separate admin layout.
- Frontend files changed in this pass: libs/components/homepage/HeaderFilter.tsx, new libs/components/homepage/HomeSearchForm.tsx, scss/triplink.scss, and public/locales/{en,kr,ru}/common.json. Earlier uncommitted navigation/photo work and preexisting package.json/yarn.lock changes were preserved.

### Actual validation and limitations

- yarn typecheck, scoped yarn lint for both changed components, git diff --check, and SCSS compilation passed. yarn test passed all 14 existing date/search tests, including same-day ranges and timezone/daylight-saving cases. Final yarn build passed, generating all 56 static pages; homepage reported 106 kB / 343 kB first-load JS.
- Temporary React/jsdom carousel harness passed all 14 slides/search links, counter, wraparound, active-link tabindex, autoplay, interaction/visibility pauses, touch swipe/cancel, reduced-motion logic, image fallback, and cleanup. Temporary actual-MUI search harness passed calendar opening, traveler increment/decrement/manual limits, focus return, date query serialization, same-day and invalid/omitted date ranges, loading/duplicate prevention, navigation failure/retry, and validation focus. These are DOM simulations, not real-device or browser-layout checks.
- Homepage HTTP markup contained 14 slides, one h1, four search fields, and two initial images. Static accessibility/guidelines review covered labels, focus states, calendar localization, decorative icons, reduced motion, responsive content, and stable indicator sizing.
- Real 320px/440px/tablet/desktop layout, crop/contrast, native keyboard/touch, and calendar/popover clipping checks remain unverified. Running the production build replaced development assets used by the user's existing frontend server; main.js and _app.js returned 404 and the browser preview became blank. This interruption was acknowledged. The user declined an agent restart and chose to restart the frontend themselves. No server was stopped or restarted by the agent; backend port 3007 was left untouched. Live visual validation must be completed after the preview is restored.
- No dependencies added, commits created, or later homepage sections started.

Suggested frontend commit: feat: refine cinematic hero and floating tour search

Suggested backend documentation commit: docs: record premium hero and search redesign

## Premium TripLink footer — 2026-10-10

Implemented the approved footer plan using user-project, frontend-design, and web-design-guidelines. Read the project/backend instructions and backend acceptance context, inspected the existing and Nestar reference footers, and reviewed the current Web Interface Guidelines.

- Changed frontend files: libs/components/Footer.tsx, scss/triplink.scss, and public/locales/en/common.json, public/locales/kr/common.json, public/locales/ru/common.json. Preserved earlier uncommitted navigation, hero, photographs, locale, and package work.
- Added a full-width deep-ocean teal footer, inverse existing TripLink logo, existing Outfit/Jakarta typefaces, white headings, aqua secondary text, coral focus accents, and compact desktop/tablet/mobile layouts. Corrected the public legacy wrapper's dark background, extra padding, and flex sizing. Added bottom/safe-area clearance so the fixed shared-chat button does not obscure the final footer row at page end.
- Kept existing brand description, promise, navigation, copyright and tagline. Shows Swiss Alps, Seoul, Dolomites, Lofoten, Patagonia and Iceland in two destination columns, preserving existing search URLs, with a Browse tours link.
- Added labeled Telegram, LinkedIn and GitHub links to the exact supplied creator profiles using installed MUI icons, decorative-icon accessibility attributes, new-tab descriptions, target="_blank", and rel="noopener noreferrer". New labels have English/Korean/Russian translations. Social hover transitions respect reduced motion; all links have visible focus styling and 44px minimum interaction height.
- Validation: yarn typecheck and scoped non-fixing yarn lint passed with no lint warnings/errors; git diff --check and in-memory SCSS compilation passed. An ephemeral React server-render check using actual Footer/BrandLogo/MUI icons and stubbed translation/Next Link adapters passed translated new labels in all three locales, six search links, inverse branding, and all three exact safe social URLs. No permanent test files were added. Calculated contrast against #073f4c: white 11.51:1, aqua 8.66:1, coral 5.65:1.
- Live Chrome visual inspection on the public About page covered English 320px, 390px, 768px and 1440px layouts and Russian 1440px/768px views. English screenshots confirmed compact columns, wrapped mobile social buttons, no visible footer overflow/wrapper gap, and bottom-row chat clearance after refinement. Russian tablet view was partial. New locale labels remained English in the running preview because existing translations were cached; their saved translations passed the independent render check.
- Limits: the complete three-locale viewport matrix, final Russian/Korean wrapping with fresh translation resources, keyboard interaction/focus traversal, reduced-motion browser behavior, actual external link clicks and homepage visual acceptance remain unverified. The existing browser session redirected the home URL to the admin tour page; no session/logout/account changes were made. Browser inspection ended when the active Chrome window changed during user activity. Existing chat connection warnings appeared during responsive device transitions; chat logic was untouched.
- No dependencies, API/schema/types, Apollo/authentication/backend-service changes, production build, commits, or server restarts/stops. The user's development preview and backend port 3007 were left running.

Suggested frontend commit: feat: add premium TripLink footer and creator social links

Suggested backend documentation commit: docs: record premium footer implementation and validation

Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.

## Reference charcoal footer redesign — 2026-10-10

Implemented the approved adaptation of Footer #007.jpeg using user-project, frontend-design and web-design-guidelines. The supplied image was treated as a visual reference, retaining TripLink content instead of the sample brand/posts/contact details. Fetched the current Web Interface Guidelines for review.

- Frontend files changed in this pass: libs/components/Footer.tsx and scss/triplink.scss only. About TripLink already had English/Korean/Russian translations, so no locale file changes were necessary. Earlier uncommitted frontend and backend documentation work was preserved.
- Replaced footer/wrapper teal with #363636 charcoal, white headings, #c8c8c8 text and #ef6b73 accents. Added an About TripLink heading above the existing inverse logo, with short red underlines on the four main column headings. Reduced the logo size only through footer-scoped selectors; shared logo/header code is untouched.
- Changed desktop to four equal columns above 1024px, tablet to two columns at 600–1024px, and mobile to stacked sections below 600px. Kept two-column destination links, full-width centered content, safe-area padding, and 76px minimum bottom clearance for shared chat. Retained existing footer copy, six destinations, Browse tours, Marketplace/TripLink navigation, copyright and tagline.
- Replaced social pills with 44px white circular Telegram/LinkedIn/GitHub icon links. Preserved the exact supplied URLs, new-tab attributes and safe rel values. Platform names are now visually hidden but remain accessible; the creator label is a paragraph caption rather than a fifth heading. Decorative icons, visible red focus outline, charcoal icons on red hover, and reduced-motion transitions are preserved.
- Validation passed: yarn typecheck, scoped non-fixing yarn lint (no warnings/errors), git diff --check, and in-memory SCSS compilation. An ephemeral React render check using actual Footer/BrandLogo/MUI icons with translation and Next Link adapters passed all three locales, four translated headings, captions/new-tab descriptions, six search links, exact social URLs and accessible hidden platform names. Static compiled CSS checks passed responsive grids and circular target sizes. Contrast on charcoal: white 12.08:1, muted text 7.22:1, red focus/decorative/icon accent 4.04:1.
- Live read-only HTTP checks returned 200 for homepage, About, Korean About and Russian About, each with four footer headings and three external social links. Chrome's homepage accessibility tree also showed the changed footer, localized accessible social names, destinations and retained navigation.
- Limits: actual screenshot review at 320/390/768/desktop widths, Korean/Russian visual wrapping, keyboard traversal/focus appearance, and reference matching in live screenshots remain unverified. Native Chrome inspection was interrupted by active user/window changes and a window-not-found error; an isolated in-app browser was unavailable. No user browser session/account changes or server restart was used to work around this. Existing translation caching may still affect recently added labels in the development preview.
- No dependencies, Apollo/GraphQL, API/schema/types, authentication, backend services, production build, server stops/restarts or commits were changed/performed.

Suggested frontend commit: style: match footer reference with charcoal columns and circular socials

Suggested backend documentation commit: docs: record reference footer redesign and validation

Next proposed backend task: actual Postman verification using disposable fixtures and clearly named live examples, under separate approval.

## Teal footer alignment and navbar member photo — 2026-10-10

Implemented the approved plan using user-project, frontend-design and web-design-guidelines. Inspected Top, existing footer styles, Nestar navbar image rendering, profile upload/save flow, current-member GraphQL selection, reactive session hydration, and backend member output/resolver contracts. Fetched current Web Interface Guidelines for review.

- Frontend files changed in this pass: libs/components/Top.tsx and scss/triplink.scss. Preserved all earlier uncommitted work and the navbar's existing theme, menus and role navigation.
- Recolored only footer-scoped palette/wrapper rules from charcoal to navbar-compatible deep teal #073f4c, pale aqua #c6e6e0, coral #f2a289, and teal divider #1c5360. Kept the reference-inspired four-column layout, heading underlines, compact inverse logo, circular social links, content, responsiveness and chat clearance. Footer Link wordmark now matches the navbar's aqua wordmark.
- Added installed MUI Avatar using saved member.memberImage and the existing imageUrl helper, with initials when missing or when image loading fails. Desktop button and mobile drawer share the same avatar rendering; fixed 30px dimensions, decorative image accessibility attributes and existing named account button prevent duplicate announcements. Added a drawer identity row beside the nickname. Added passHref to the existing logo Link to clear its lint warning.
- Existing memberVar changes refresh the avatar after profile save/authentication/session hydration. Local unsaved upload previews remain confined to the existing profile form. No query/mutation, authentication, upload/save logic, API, schema, backend, shared image helper, dependency, header palette, or footer markup changes.
- Validation passed: yarn typecheck, scoped non-fixing yarn lint (no warnings/errors), git diff --check, in-memory SCSS compilation, static footer-palette and avatar selector checks. An ephemeral actual React/MUI/Apollo reactive-state jsdom harness passed USER/AGENT/ADMIN saved-photo URLs, ArrowDown menu opening, Escape closing, drawer avatar and role-specific shortcuts, reactive image changes, missing/broken image initials, restored valid image after failure, member nickname changes, anonymous state and cleanup. The imageUrl helper was verified for uploads/member and /uploads/member paths. Browser image loading was simulated; jsdom produced expected zero-layout MUI anchor warnings, not assertion failures. No permanent test files were added.
- Live desktop Chrome screenshot on /mypage confirmed the saved profile photo visibly replaces initials beside Admin, while the navbar retains its existing appearance and profile-page photo. Full responsive visual inspection and footer/navbar side-by-side screenshot were interrupted by active Chrome window changes. Mobile/tablet photo cropping, actual browser fallback/error cases, and live profile-save updates remain unverified; the DOM harness is not real-browser layout validation.
- No user records/profile image/token/status changes, server restart/stop, production build, or commits. Existing development preview/backend were left running.

Suggested frontend commit: fix: show navbar member photos and align footer with teal navigation

Suggested backend documentation commit: docs: record navbar avatar and footer alignment validation

Next proposed backend task: actual Postman verification using disposable fixtures and clearly named live examples, under separate approval.

## Premium tour cards, favorites/views, and clear homepage navigation — 2026-10-10

Implemented the approved premium-card plan and subsequent user requests to add hearts/view counts and make the existing navbar clear over the homepage hero. Applied user-project, frontend-design and current Web Interface Guidelines. Inspected existing shared cards, Tour GraphQL selections/favorite operations, Apollo normalized cache/session state, backend acceptance and Nestar favorite controls. Nestar property likes are not copied: TripLink already exposes tour favorites for USER/AGENT accounts.

- Frontend files changed: libs/components/triplink/Tours.tsx; new libs/components/triplink/TourFavorites.tsx; pages/_app.tsx; libs/components/Top.tsx; libs/components/layout/LayoutHome.tsx; scss/triplink.scss; public/locales/en/common.json, kr/common.json and ru/common.json.
- Shared cards now have 3:2 actual tour photos, 24px rounded white surfaces, restrained shadows/borders, Outfit headings/Jakarta supporting text, responsive 1/2/3-column grids and bottom price/action rows. Photo/title/View tour retain existing detail routes. Category, destination, duration, genuine featured/sold-out badges, ratings/reviews and no-review text use existing tour data. Broken/missing photos retain the existing placeholder. Manual 44px previous/next controls wrap and reset when tour/image lists change; no autoplay or unrelated replacement photography.
- USD prices use active-locale Intl formatting, including zero prices. A valid lower discount shows the struck regular price and teal effective price; equal/higher discounts do not inflate the displayed price. Added English/Korean/Russian gallery, action, badge, price, review, heart and count labels, including plural fallbacks for the project's kr locale code.
- Heart actions use existing FAVORITES/FAVORITE_TOGGLE documents without GraphQL/backend changes. A small provider inside the existing Apollo tree loads saved IDs once per eligible session (paginated at 100), shares saved/pending/error state and actual returned favorite counts across cards, prevents duplicate toggles, supports retries, and discards stale UI results after account/session changes. USER/AGENT accounts can save/unsave, anonymous visitors get a login link, ADMIN controls are omitted to preserve existing backend permissions. Cards show actual view/save counts with localized number formatting. Existing list queries, inputs, filters, pagination, empty/loading/error states and detail favorite implementation remain intact.
- Homepage navigation now overlays the hero with a translucent dark gradient for contrast and returns to solid teal after 24px scroll; inner-page navigation stays solid teal. Homepage-only wrapper/hero spacing keeps content below the overlay. Logo, links, language selector, saved member photo, nickname, account menu and drawer behavior remain unchanged. Named the existing homepage layout function to satisfy its existing display-name lint rule.
- Passed: yarn typecheck after phases/final; scoped non-fixing yarn eslint for all changed TSX (zero errors/warnings); in-memory SCSS compilation; git diff --check. Ephemeral actual React/MUI/Apollo-reactive jsdom harnesses passed gallery next/previous wraparound/reset, single/missing/broken images, detail-link targets, long full titles, no/positive reviews, featured/sold-out states, regular/lower/higher/zero pricing, locale labels, view/save counters, one shared favorite fetch, 101-favorite pagination, pending duplicate-click protection, server-confirmed save/unsave counts, errors/retry, stale result suppression after logout, USER/AGENT/ADMIN/anonymous controls, unchanged list loading/empty/error states, and clear/solid navbar states after scroll/route changes with unchanged photo/routes/language. Initial harness failures were setup errors (Node navigator getter, missing jsdom Image/helper); corrected harnesses passed. Initial lint found missing passHref and existing anonymous layout display name; corrected and rechecked.
- Live desktop Chrome homepage screenshots confirmed rounded cards, aligned discounted price/action rows, real view/save counts, placeholder images and existing footer/chat spacing. The current browser account is ADMIN; interactive favorite behavior used fixtures, not live account/data changes. Preview initially served cached plural translations; a later live tree showed the updated singular save label. Chrome window changes repeatedly interrupted subsequent navbar/responsive inspection. Full 320/390/768/desktop x three-locale overflow/cropping/focus checks, every shared-card page, and final clear-navbar visual inspection remain unverified. jsdom does not verify real layout or network image loading. Reviewed scoped focus, native semantic controls, decorative icons, contrast and reduced-motion rules against current guidelines; existing homepage section-heading hierarchy is outside this card-only scope.
- No production build, server restart/stop, dependency installation, backend/API/schema/authentication edits, development data/token modifications, or Git commits. Existing work and running services were preserved. This repository changes only this completion entry.

Suggested frontend commit: feat: refine tour cards with favorites views and clear home navigation

Suggested backend documentation commit: docs: record premium cards and clear navbar validation

## Clear navigation on every public page — 2026-10-10

Applied the user's follow-up request to make navigation clear on every page, matching the homepage. Frontend changes are limited to libs/components/Top.tsx and scss/triplink.scss. Removed the homepage route restriction from the clear-header class; all public layouts using Top now use the same translucent styling at the top and retain solid teal after 24px scroll. Extended desktop inner-page header-basic banners behind navigation with compensated height/padding to preserve title position. Pages without banners retain their normal content clearance. Existing menu controls, links, language selector, saved member avatar, role navigation, session behavior and homepage overlay rules are unchanged. No API/schema/Apollo/dependency changes.

Passed yarn typecheck, scoped non-fixing yarn eslint for Top.tsx, in-memory SCSS compilation and frontend diff whitespace checks. An ephemeral React/MUI harness verified clear navigation across home, tour, agent, community, about, mypage, account/join and tour/detail routes, solid styling on scroll, and unchanged navigation URLs/language/photo. Live Chrome inspection initially showed the Agent page accessibility tree, then the user navigated to the homepage before screenshot capture; the screenshot confirmed clear homepage styling, not Agent-page layout. Full inner-page and mobile visual review remains unverified. No server restart/build, user data changes or commits.

Suggested frontend commit: fix: apply clear navigation across public pages

Suggested backend documentation commit: docs: record clear navigation across public pages

## Help Center FAQs and notices — 2026-10-10

Implemented the approved Help Center plan using Nestar's accordion/notice presentation as reference. Its hardcoded content and placeholder administration were replaced by TripLink database-backed public/admin operations, not copied as working APIs. Reused notices with preserved legacy enum values, NOTICE and FAQ topics, HOLD drafts/ACTIVE publication, immutable kind/token author, trimmed plain text, stable filtering/pagination, current ACTIVE ADMIN enforcement and permanent removal. Public optional-auth reads expose published Help Center entries only.

Connected `/help-center`, legacy `/cs` tab redirects, existing admin FAQ/notice routes, desktop/mobile/footer/admin navigation, typed Apollo contracts, responsive query states, FAQ accordions, notice dialogs and locked management dialogs with named permanent-delete confirmation. Added English/Korean/Russian UI labels, contract fixtures and runtime smoke coverage. No auto seed: six starter FAQs are prepared for explicit admin entry/publication in [Help Center guide](help-center.md). The guide includes exact changed-file manifest, Postman operations/Variables/access/rejections/cleanup and acceptance limits. Preserved earlier clear-navigation changes and completion entries.

Passed backend non-writing type check, whole-app non-fixing lint, three service unit tests and eight disposable Help Center integration tests; frontend Yarn type check, all 14 existing tests, scoped lint, GraphQL contract validation (62 documents/15 fixtures/zero errors), runtime HTTP GraphQL lifecycle/list checks and both diff whitespace checks. Live desktop browser verified full draft/publish/edit/unpublish/delete lifecycle with public visibility after each action. 390px mobile checks verified public controls/navigation/notice dialog and admin notice list/editor layout. Full second mobile lifecycle and exhaustive locale/screen-reader acceptance remain unverified due repeated native window-capture failures. Chrome showed MUI focus/aria-hidden and existing shared-chat closure warnings; recorded in the guide without claiming full accessibility acceptance. Browser preview used a temporary same-origin proxy; deployment origin configuration is unchanged.

Disposable databases/uploads, temporary build directories and task-owned listeners/processes were cleaned; user's 3000/3007 servers and development data remained untouched. Actual Postman execution/example saving remains separate. No dependencies, startup content seeding or commits.

Suggested tripLink commit: feat: add Help Center FAQ and notice management APIs

Suggested tripLInk-next commit: feat: connect public Help Center and admin FAQ notice management

Next proposed backend task: actual Help Center Postman verification with disposable fixtures and clearly named live examples, under separate approval.

## Tour-search hydration mismatch fix — 2026-10-10

Resolved the user's reported /tour runtime error: expected server HTML to contain a matching form inside div. Existing uncommitted TourSearch URL/filter work read router.isReady during rendering. Static prerendering selected a loading paragraph while a ready client router selected the form during initial hydration. The Next.js useRouter documentation explicitly restricts readiness checks to effects for this reason.

Frontend changes in this pass: libs/components/triplink/TourSearch.tsx and new tests/tour-search-hydration.test.cjs. Added effect-driven queryReady state initialized false so SSR and initial browser markup both show the existing loading state. URL parsing/form/list rendering begins after the router is ready in an effect. Preserved all existing URL validation, filter serialization, form edits, pagination, navbar styling, Apollo/backend behavior and other uncommitted changes. No dependency additions.

The new regression test uses real React renderToString/hydrateRoot with isolated router/UI/list adapters. Before the fix it reproduced the exact missing-form warning and recoverable hydration failures. After the fix it passes empty direct URLs, filtered ready-router loads, delayed router readiness, preserved text/seats filters and malformed-link handling without any recoverable hydration error or premature list rendering. Passed yarn typecheck, non-fixing scoped yarn eslint for TourSearch.tsx, yarn test (22 tests passed), and frontend whitespace checks. Live Chrome /tour reload removed the error overlay and showed the search fields and existing tour cards. The reload tool initially reported a macOS screen-capture failure, but a subsequent fresh accessibility tree confirmed the reload completed and the error overlay was absent. No production build/server restart, member/data mutations or commits. Browser console instrumentation and the full responsive/locale matrix were not performed in this focused fix.

Suggested frontend commit: fix: hydrate tour search after router readiness

Suggested backend documentation commit: docs: record tour search hydration fix

## Homepage section redesign — 2026-10-10

Implemented the approved homepage content redesign below the existing hero. Frontend files changed: pages/index.tsx, new libs/components/homepage/HomeSections.tsx, scss/triplink.scss, and public/locales/en/common.json, public/locales/kr/common.json, public/locales/ru/common.json. Replaced repeated catalog cards with large Featured photo cards, horizontal rating cards, portrait-led Top agents, view-ranked Top tours rows, and illustrated seasonal Events tickets. Reused typed TOURS/AGENTS documents, public-session readiness, query states, image URLs and the existing shared TourFavoritesProvider. Queries use six featured/rating/view-sorted tours and four follower-sorted agents. Preserved hero/search/navigation, catalog cards, backend integration, routes and GraphQL/domain contracts. Events are static worldwide editorial inspiration with official links, without upcoming-date or booking claims. No dependencies added.

Passed Yarn non-writing typecheck after component and presentation phases, non-fixing scoped ESLint (zero errors/warnings), in-memory SCSS compilation and frontend diff whitespace checks. An ephemeral real React/MUI/i18next/JSDOM harness with isolated Apollo/router adapters verified all three locales; independent success/loading/empty/error render states; missing images/avatars; sold-out, unrated and discounted tours; ranking inputs; anonymous/ADMIN/restoring controls; and USER/AGENT saved-state synchronization across duplicate cards using the real favorites provider. Mocked harness checks are not live API mutation acceptance. Live Chrome accessibility inspection confirmed the five sections, actual tour/agent links, event links and the ADMIN session; Featured correctly has no results in current development data. Browser interactions intermittently failed with noWindowsAvailable, so full desktop/tablet/375px visual, keyboard and long-title acceptance remains unverified. No development records, account/session data, uploads or counters were changed; no servers started/restarted, builds, Postman requests or commits.

Suggested frontend commit: feat: add distinct homepage tour agent and event cards

Suggested backend documentation commit: docs: record homepage section redesign

Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.

## Homepage editorial section backgrounds — 2026-10-10

Implemented the approved travel editorial design below the existing hero. Changed frontend files: pages/index.tsx, libs/components/homepage/HomeSections.tsx, scss/triplink.scss and public/locales/en/common.json, public/locales/kr/common.json, public/locales/ru/common.json. Replaced the enclosing page container with five full-width bands and aligned 1200px inner containers. Featured uses pale teal and the existing Swiss Alps image; Best rated uses a cool light background, Hirosaki blossoms and white cards; Top agents uses deep teal with white profile cards and a light loading indicator; Top tours uses an opaque teal copy panel beside Istanbul photography; Events uses pale blue with existing photographic cards. Added translated editorial introductions, responsive padding and stacked mobile introductions. Decorative images use empty alt text and are not represented as API tour photos. Preserved hero/search/navigation, ranking queries, cards, saved-tour state, links and independent query states. No dependencies, downloads, API/schema/domain/Apollo changes.

Passed Yarn non-writing typecheck, scoped non-fixing ESLint with zero errors/warnings, in-memory SCSS compilation and diff whitespace checks. Existing ephemeral real React/MUI/i18next/JSDOM harness with mocked Apollo/router adapters passed all three locales, query states, tour prices/status, role-specific controls and shared USER/AGENT saved state. Live Chrome accessibility inspection confirmed all editorial introductions, section links and real tour/agent/event content; Featured currently has no results. Native browser scrolling failed with noWindowsAvailable, preventing full desktop/tablet/375px visual, image-crop and keyboard acceptance. Those remain unverified; no browser role mutations or development data writes were performed. No servers restarted, builds, Postman requests or commits.

Suggested frontend commit: feat: add editorial backgrounds to homepage sections

Suggested backend documentation commit: docs: record homepage editorial section backgrounds

Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.

## Homepage automatic photo sliders and Top tours video — 2026-10-10

Implemented the user's request to add automatic image Swipers to Featured and Best rated introductions and a video to Top tours, preserving the editorial section work already present. Frontend changes for this addition: new libs/components/homepage/IntroMedia.tsx, integration in libs/components/homepage/HomeSections.tsx, scoped media styles in scss/triplink.scss, translated media-control labels in public/locales/{en,kr,ru}/common.json, and public/video/top-tours-temple.mp4, top-tours-temple.jpg and SOURCES.md. Existing Yarn-installed Swiper 8 supplies looping photo sliders with 5-second autoplay, previous/next and pause/resume, hover/focus/document visibility pause and reduced-motion handling. No new dependencies or GraphQL/API changes.

User selected Ali Kargı's Pexels clip https://www.pexels.com/video/aerial-view-of-temple-in-city-11208054/ after declining the initially proposed download. Downloaded the exact selected 1920x1080 MP4 locally (approximately 6.7 MB, 10 seconds), documented its Pexels license/source and extracted a 1280x720 poster. Existing ads.mov is untouched. Top tours video is muted, looping and inline, loads on visibility, pauses offscreen/hidden or for reduced motion, supports persistent manual pause/resume, and falls back to the existing Istanbul image on media failure.

Passed Yarn typecheck, scoped non-fixing ESLint, in-memory SCSS compilation and diff whitespace checks. An ephemeral JSDOM harness using actual Swiper/React verified autoplay start/stop, pause/resume, reduced motion and teardown; simulated HTML media methods/IntersectionObserver verified muted/loop/inline/preload attributes, viewport pause, persistent user pause, resume and image error fallback. Native AVFoundation decoded the selected video and generated its poster outside the sandbox after sandbox decoding was blocked; visually inspected the extracted frame. Live Chrome accessibility inspection confirmed both slider regions/controls and the Top tours video/pause control; a screenshot confirmed Featured/Best rated photo slider layout. Full mobile/tablet and live browser video-loop/keyboard acceptance remain unverified. No development records, sessions or counters changed, no servers restarted, builds or commits.

Suggested frontend commit: feat: add homepage photo sliders and Istanbul video

Suggested backend documentation commit: docs: record homepage slider and video update

Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Featured tours accordion photo introduction

- Replaced only the Featured tours introductory Swiper with an accordion photo gallery inspired by https://reactbits.dev/components/accordion-gallery. Existing Iceland, Sossusvlei, and Petra assets and translated labels are reused; no dependencies added.
- Added `libs/components/homepage/IntroGallery.tsx`, integrated through `HomeSections.tsx`, and scoped SCSS. Desktop panels expand horizontally; phone panels stack vertically. Hover, tap, arrow/Home/End keyboard focus, optional five-second auto advance, pause/resume, reduced-motion and hidden-document pause are supported.
- Best rated keeps its independent rectangular slider. Tour cards, saved controls, GraphQL queries and Top tours video retain their behavior.
- Validation: Yarn typecheck, scoped non-fixing ESLint, SCSS compilation, git diff --check passed. A temporary React/JSDOM harness verified auto advance, focus pause, keyboard focus navigation, tap selection, persistent pause/resume, reduced motion and timer cleanup. Live browser visual verification of this gallery at desktop/tablet/375px remains outstanding.
- Suggested frontend commit: `feat(home): add featured tours accordion gallery`; backend docs commit: `docs: record featured accordion gallery work`.


### 2026-10-10 — Separate photographic collections for homepage sections

- Downloaded 13 new Unsplash photographs: ten in `public/img/homepage/featured/` and three in `public/img/homepage/rated/`. Featured accordion and Best rated slider now use separate assets; neither collection reuses hero or event photographs. Tour/API images remain governed by existing query data.
- Updated `IntroGallery.tsx`, `IntroMedia.tsx`, and introduction metadata in `HomeSections.tsx`. Removed the unused hero-based Featured slide list. Top tours video fallback now uses the video poster instead of a hero photograph. Existing event photographs and hero assets remain unchanged.
- Recorded exact source pages, download URLs, and photographer metadata in `public/img/homepage/SOURCES.md`; all pages identify free photos under the Unsplash License. Decoded all 13 JPEGs and visually reviewed landscape crop previews. Verified unique file hashes against existing hero/event images.
- Validation: Yarn typecheck, scoped non-fixing lint, whitespace checks and temporary React/JSDOM media interaction checks passed. Live responsive browser visual verification remains outstanding.
- Suggested frontend commit: `feat(home): give sections distinct photo collections`; backend docs commit: `docs: record separate homepage photograph collections`.


### 2026-10-10 — Best rated circular carousel and new photo collection

- Added `libs/components/homepage/IntroCircularCarousel.tsx`, a CSS 3D cylinder interpretation of https://reactbits.dev/components/circular-carousel. Integrated only the Best rated introduction through `HomeSections.tsx`; scoped presentation in `scss/triplink.scss`. No dependencies, GraphQL, domain type or backend changes.
- Downloaded 13 new source photographs into `public/img/homepage/rated-circular/`: replaced the previous three photos and added ten. Verified no JPEG hash duplicates against any previous local assets. Sources and photographer metadata are recorded in `public/img/homepage/SOURCES.md`; all source pages identify free use under the Unsplash License. Decoded every asset and reviewed portrait crop previews.
- Provides optional five-second auto advance, previous/next, horizontal swipe, arrow/Home/End keyboard navigation, manual pause/resume, hover/focus/hidden-document pause, and reduced-motion support. Native vertical scrolling is preserved. Existing translations supply labels; tour rating cards, query states, and links remain unchanged.
- Validation: Yarn typecheck, scoped non-fixing ESLint, SCSS compilation, git diff --check, and temporary React/JSDOM checks passed. Tests cover all 13 local files, keyboard wrapping, swipe, vertical gesture rejection, autoplay and pause/resume, focus/reduced-motion/hidden-document pauses, and timer cleanup. Actual desktop Chrome screenshot confirms the carousel renders with the existing section and cards. Tablet and 375px visual checks remain outstanding; native UI interaction reported a changed-app state during navigation.
- Suggested frontend commit: `feat(home): add best rated circular photo carousel`; backend docs commit: `docs: record best rated circular carousel work`.


### 2026-10-10 — Homepage articles with authors and comment previews

- Added `libs/components/homepage/HomeArticles.tsx` and mounted it between Top tours and Events through `HomeSections.tsx`. Shows up to three newest published articles across categories using existing typed ARTICLES/COMMENTS queries and session-readiness handling.
- Cards display uploaded photos with error/missing-image fallback, category, title, plain-text excerpt, author avatar/name with nullable-author fallback, publication date, comment total and two newest comment previews with commenter names. Links reuse community list/detail routes. No homepage publishing/editing/comment-entry actions were added.
- Added scoped three/two/one-column desktop/tablet/mobile styles in `scss/triplink.scss` and English/Korean/Russian interface translations. No dependencies, API/schema/domain types, authentication or Apollo transport changed.
- Validation: Yarn typecheck, scoped non-fixing ESLint (zero warnings/errors), SCSS compilation and frontend diff whitespace checks passed. A temporary React/JSDOM harness with mocked query states verified request variables, two-comment previews, links, safe text rendering, null authors/photos, image failure, zero comments, loading/empty/error isolation, retry, session gating and locale keys. Anonymous read-only requests to the running backend returned articles and two newest comments. Chrome accessibility inspection of the existing signed-in ADMIN homepage confirmed the section placement, author and comment preview; the existing browser page had stale translation props until reload. Full native visual/mobile/keyboard verification remains outstanding; responsive breakpoints and focus styling were inspected in source. No task-created backend records, counters, uploads, Postman examples, servers or commits.
- Suggested frontend commit: `feat(home): show articles with authors and comment previews`.
- Suggested backend documentation commit: `docs: record homepage articles section`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Tours catalog redesign

- Replaced the tall search form in `libs/components/triplink/TourSearch.tsx` with text search, Apply/Reset and segmented Destinations, Dates, Duration, Price, Activity level, Sort and More filters panels. Native details keep draft fields mounted; Escape/outside-click dismiss panels. Category/rating/seats remain available; invalid native fields/ranges open their panel with guidance. Existing URL normalization, hidden filters, exact date instants, pagination, router readiness and Apollo transport are preserved.
- Added Tours-only banner markup in `libs/components/layout/LayoutBasic.tsx` for desktop/mobile, using a locally hosted Lago di Braies photograph by Marcus Ganahl. `public/img/banner/tours-alpine-lake.jpg` and `TOURS_SOURCE.md` record the image and Unsplash source/license. Heading: Tours / Find your next journey. Desktop/mobile minimum heights: 320/200px.
- Scoped catalog styling in `scss/triplink.scss`: desktop/tablet/mobile grids use three/two/one columns; cards retain galleries, role-aware favorites, truthful prices and badges. Catalog view/save statistics and category labels are hidden; member/profile grids keep their existing styles. No promotional tile, invented claims, dependency, API/schema/domain type or authentication changes.
- Updated English/Korean/Russian locale files. Extended `tests/tour-search-hydration.test.cjs` with panel persistence, deferred application, combined inputs, incomplete ranges, Escape focus restoration, outside dismissal, Reset and URL back/forward restoration; fixed the test Box stub to forward refs.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation and whitespace checks passed. All 23 configured frontend tests passed. Downloaded banner decoded and visually inspected. Live Chrome screenshot/accessibility inspection confirmed compact desktop panels, catalog layout and signed-in ADMIN reads. Anonymous read-only catalog GraphQL request passed. Tablet/375px native screenshots and full native keyboard/gallery acceptance remain outstanding because user activity interrupted browser control; responsive CSS and existing gallery/favorite code were inspected. No development writes or favorite toggles, no API/detail mutations, new servers, commits or Postman examples.
- Suggested frontend commit: `feat(tours): redesign catalog filters and alpine banner`.
- Suggested backend documentation commit: `docs: record tours catalog redesign`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Calendar-only tour filters, combined sort and visible likes

- Updated `TourSearch.tsx` date inputs to calendar-only dates and replaced Sort/Order with one combined sorting selector. All eight backend sort fields retain both directions via descriptive options, without a separate Order control. Edited dates become local midnight/end-of-day ISO instants; untouched URL date instants remain unchanged.
- Added `calendarDateInstant` to `libs/triplink/tourSearchUrl.ts`, validating calendar dates and including the entire end day through DST transitions. Existing URL parser/application contracts and GraphQL integration are preserved.
- Added catalog-only presentation through `Tours.tsx`: hearts visible for all roles, ADMIN/ineligible hearts disabled, anonymous hearts link to login, eligible USER/AGENT hearts retain the existing favorite toggle. Likes display the real tourFavoriteCount and response-backed count updates; no separate tour-like API was invented. Featured tours show a Top tour badge using tourFeatured, not an inferred or fabricated ranking. Profile/saved grids keep existing labels/presentation.
- Changed scoped styles, English/Korean/Russian locale files, and two existing search test files. Tests assert date-only controls, absence of a direction field, combined sort submission, full-day conversion, DST and invalid calendar rejection. Temporary mocked-card rendering checks cover disabled ADMIN hearts, anonymous login, eligible pressed states, response counts and Featured-only Top tour badges.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation and diff whitespace checks passed; all 24 frontend tests passed. Native browser visual verification was not rerun for this follow-up. No backend API/schema/permissions, database records, counters or uploaded images changed.
- Suggested frontend commit: `fix(tours): simplify date sorting filters and show likes`.
- Suggested backend documentation commit: `docs: record tour filters and likes follow-up`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Immediate tour heart/count feedback

- Updated `TourFavorites.tsx` to optimistically toggle the heart and adjust the visible favorite/like count before awaiting the existing mutation. On success, reconcile with server favorited/count fields; on failure, restore that tour's prior state/count and show the error. Per-tour locks and stale-session protections remain, including concurrent requests on different tours.
- `Tours.tsx` and homepage `HomeSections.tsx` now supply displayed counts to the shared toggle. Scoped SCSS uses a neutral pending cursor instead of the busy cursor; ADMIN/ineligible catalog hearts remain disabled with a not-allowed cursor.
- Added `tests/tour-favorites.test.cjs`, exercising real provider state with deferred mocked requests: immediate add/remove, authoritative server count, rollback, duplicate protection, independent concurrent tours and late response after logout.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation, diff whitespace checks and all 25 frontend tests passed. No live mutation or development counter changes. This improves immediate UI feedback; backend request latency was not measured or modified. No API/schema/permissions/dependency changes, native browser acceptance rerun, server changes or commits.
- Suggested frontend commit: `perf(tours): update likes optimistically with rollback`.
- Suggested backend documentation commit: `docs: record optimistic tour likes`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Tour detail page design

- Redesigned frontend `libs/components/triplink/TourDetail.tsx` with a prominent title/location header, real Top tour badge and likes count, wide photo gallery with arrows and selectable thumbnails, overview facts, agent profile, departure cards, day-by-day itinerary, inclusions and reviews navigation.
- Added a desktop sticky price/booking sidebar and a stacked mobile layout through scoped `scss/triplink.scss` styles. Prices use USD locale formatting and strike through the original only for a genuine lower discount. Existing BookingForm, FavoriteButton, PublicReviews, TOUR query, session gating and mutation callbacks remain in place. Missing/broken photos retain the existing placeholder; absent agent/departures/itinerary have neutral text. Departure times remain visible for booking accuracy.
- Added English/Korean/Russian translations in the three common.json locale files. No API/schema/domain-type/dependency/authentication changes or live record mutations.
- Validation: Yarn typecheck, focused non-fixing ESLint with no warnings, SCSS compilation, git diff --check and all 25 existing frontend tests passed. A temporary React/JSDOM render verified gallery navigation, thumbnail selection, broken/missing image fallback, empty data, real discounts, Featured-only badge and existing booking/favorite/review integration props. Native visual verification was blocked by a macOS screen-capture failure; desktop/tablet/mobile visual acceptance remains outstanding. No server changes or commits.
- Suggested frontend commit: `feat(tours): design tour detail gallery and booking layout`.
- Suggested backend documentation commit: `docs: record tour detail design`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.

### 2026-10-10 — Premium agents directory and follow controls

- Redesigned frontend `libs/components/triplink/Profiles.tsx` AgentDirectory with a travel hero, readable profile cards, initials for missing portraits, actual tour/follower counts, profile links, accessible name search, clear-search control, result total and useful empty state. `MemberProfile` behavior is unchanged. Retained the existing AGENTS operation, follower sorting, pagination and public-session gating.
- Updated only the `/agent` generic-banner condition in `libs/components/layout/LayoutBasic.tsx`; the directory supplies its own desktop/mobile hero. Added isolated `.triplink-agents` styles in `scss/triplink.scss` and translations in `public/locales/{en,kr,ru}/common.json`. Existing user edits to shared SCSS/locales and TourDetail.tsx were preserved.
- Added real Interlaken hiking photography by aiden patrissi as `public/img/banner/agents-guide-hero.jpg`, sourced from https://unsplash.com/photos/a-group-of-people-walking-up-a-hill-next-to-a-lake-ya6RQ8tCoC8 under the Unsplash License. Attribution/download metadata is in `public/img/banner/AGENTS_SOURCE.md`. No generated image is used or represented as an agent portrait.
- Added Follow/Unfollow buttons using the existing FOLLOW_TOGGLE mutation and server isFollowing/counter values. Refresh current member and directory after success; disable actions while pending and display success/error feedback. USER/AGENT may follow other members; ADMIN/self controls are omitted; anonymous visitors get a login link. Backend APIs/schema/permissions are unchanged.
- Added `tests/agents-directory.test.cjs`: React/JSDOM tests with mocked transport run the real directory and useAction implementation, covering mutation variables, server counts/state after follow and unfollow, pending-click lock, failed request preservation, ADMIN/self/AGENT/anonymous visibility and login link.
- Validation: Yarn typecheck passed after design and follow phases; focused non-fixing ESLint passed without warnings; SCSS compiled; git diff --check passed; all 26 frontend tests passed. Native Chrome desktop and 390px mobile screenshots verified real-photo crop and responsive layout; live name search/empty/clear states verified. The photo endpoint returned HTTP 200. Follow mutations were tested with mocked requests; no development record mutations were initiated by the agent. A user-origin follow success was visible in the shared browser and was not counted as an agent-run acceptance test. Shared chat emitted a connection-close warning during responsive layout switching; chat source was unchanged.
- No server changes or Git commits. Suggested frontend commit: `feat(agents): redesign directory and add follow controls`.
- Suggested backend documentation commit: `docs: record agents directory design and follow controls`.
- Next proposed backend task: actual Postman verification with disposable fixtures and clearly named live examples, under separate approval.


### 2026-10-10 — Agent profile design and swipeable tour cards

- Redesigned `/agent/detail` in frontend `libs/components/triplink/Profiles.tsx`: full-width scenic photograph, overlapping profile summary, initials fallback, actual tour/follower/following/like totals, existing role-aware follow/member-like actions, tour/review/connection sections and truthful empty review state. The real Lago di Braies photograph is the existing `public/img/banner/tours-alpine-lake.jpg`, with source/license recorded in `TOURS_SOURCE.md`. `/member` retains its existing presentation.
- Updated `libs/components/layout/LayoutBasic.tsx` to let the agent detail page supply its own hero. Added scoped `.triplink-profile` responsive styling and shared native scroll-snap card gallery styles in `scss/triplink.scss`. Cards retain authentic prices, discounts, badges and favorite provider logic.
- Updated shared `libs/components/triplink/Tours.tsx` photo galleries to horizontal native scrolling, supporting touch/trackpad swiping, previous/next arrows, wrapping counters, reduced-motion preference, active-slide keyboard focus and individual missing/broken-image fallbacks. Multiple-photo controls are omitted for single/missing photos. Corrected card favorite presentation from saves to likes; the existing favorite operation remains unchanged. PublicReviews now has an h2 and explicit empty-review text.
- Corrected connection destinations in `libs/components/triplink/Members.tsx`: agent profiles use agent/detail, other members use member, and unavailable members render neutral text instead of an empty-ID link. Added English/Korean/Russian profile strings.
- Added `tests/tour-card-gallery.test.cjs`, exercising native-scroll state changes, arrow wrapping, reduced motion, active link focus, missing/single/broken images, existing tour destinations, real discounts and likes labels. Updated the existing agents-directory test icon stub for the new profile import.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation, git diff --check and all 27 frontend tests passed. Native Chrome desktop screenshots/accessibility confirmed hero/profile/card rendering, pluralized likes, connection URLs and live gallery arrow progression from photo 1 to 2 without navigation. Native mobile visual/gesture acceptance remains unverified: Chrome device-toolbar toggles did not expose a responsive viewport, and one native input call reported noWindowsAvailable. Responsive styles and native scroll behavior are covered by inspection and mocked gallery tests. No live follow/like/favorite mutations were initiated by the agent.
- Preserved GraphQL/Apollo, authentication, backend APIs and existing user edits. No dependencies, backend source changes, servers or Git commits.
- Suggested frontend commit: `feat(agents): redesign profile and add swipeable tour cards`.
- Suggested backend documentation commit: `docs: record agent profile and gallery improvements`.


### 2026-10-10 — Public profile connections and author articles

- Inspected Nestar MemberFollowers/MemberFollowings/MemberArticles and TripLink follow resolver/service/DTOs and public article author filters. Adapted the existing frontend contract rather than copying Nestar-specific schema fields. No backend API/schema/source change.
- Frontend `libs/components/triplink/Profiles.tsx`: follower/following labels and counts link to their lists; navigation exposes articles, followers and following; both profile types show public articles filtered by the visited member ID. Agent tours retain search.agentId. Public profile state remounts on viewer account changes; profile follow actions refresh mounted MEMBER/FOLLOWERS/FOLLOWINGS queries.
- `libs/components/triplink/Members.tsx`: linked avatar/name rows route AGENT to agent/detail and USER to member, show role/country and actual follower/tour totals, and offer viewer-specific Follow/Unfollow. Wait for session hydration and remount lists on owner/list/viewer changes; maintain pagination and null-member handling. Actions lock duplicate clicks, report failures, refresh current member and all mounted relationship/profile queries. ADMIN/self actions omitted; anonymous visitors see login links.
- `libs/components/triplink/Community.tsx`: optional public memberId filter reuses ARTICLES without changing documents; public profile lists omit owner editing controls. Existing community/mine/admin behavior retained.
- `scss/triplink.scss`: wrapping connection cards, focus styles, contrast and anchored-section scroll offsets. Added English/Korean/Russian empty/action/role strings in common.json files. Updated existing directory test import mock and added `tests/profile-connections.test.cjs` for visited-owner Variables, USER/AGENT destinations, viewer state, follow/unfollow, pending lock, errors, role/self/login/hydration rules and public article author filtering.
- Validation: Yarn typecheck, focused non-fixing ESLint without warnings, SCSS compilation, git diff --check and all 29 frontend tests passed. Native Chrome accessibility/screenshot inspection confirmed profile count/list links, author articles, connection destinations and viewer-specific controls; follow mutations were tested with mocks, not development-record writes. Mobile visual acceptance and live mutation acceptance were not performed.
- No dependencies, commits, backend source edits or new servers. Suggested frontend commit: `feat(profiles): connect followers and public member content`. Suggested backend documentation commit: `docs: record public profile connections`.


### 2026-10-10 — Community hero and article cards

- Inspected Nestar CommunityCard, TripLink public article DTOs/resolver permissions and existing ArticlesList. Redesigned only the public community catalog through `libs/components/triplink/Community.tsx`; profile/mine/admin article lists and existing moderation/editing remain intact.
- Replaced the property illustration with a full-width real Istanbul photograph from existing `public/img/homepage/istanbul.jpg` (existing source/license recorded in `public/img/homepage/SOURCES.md`). Community supplies its own desktop/mobile hero; `libs/components/layout/LayoutBasic.tsx` excludes the generic banner only for /community. No downloaded or generated assets.
- Added CommunityArticleCard with actual article images, category covers for missing/broken images, excerpt, date, author avatar/profile destination, correct like/comment pluralization and reading links. ADMIN author profiles remain unlinked; USER/AGENT authors route appropriately; unavailable authors render neutral text. Existing ARTICLE_LIKE mutation is used for authenticated card likes, with independent pending locks/error feedback and no success banner; anonymous likes link to login.
- Added category filter buttons using the existing ARTICLES inquiry and resetting pagination. Loading/error/retry, explicit empty state and existing pagination retained. Eligible AGENT authors get the existing writeArticle workspace destination. No artificial articles, counters or claims.
- Added scoped responsive styles in `scss/triplink.scss`: three/two/one-column cards, panoramic hero, readable wrapping titles, focus styles and anchored feed offset. Added English/Korean/Russian translations in common.json files.
- Added `tests/community-cards.test.cjs` covering article/author routes, cover fallback, filter Variables, pending double-click protection, like response state, failure feedback, anonymous login and unavailable authors. Validation: Yarn typecheck, focused non-fixing ESLint (no warnings), SCSS compilation, git diff --check and all 32 frontend tests passed. Native Chrome desktop screenshots confirmed real hero and two actual article-photo cards. Final title wrapping and newly added count translations were corrected after visual inspection; final refreshed/mobile screenshots were interrupted by concurrent user browser activity. No live article/like mutations were initiated.
- No architecture/dependency/backend/API changes, new servers or commits. Suggested frontend commit: `feat(community): redesign hero and article cards`. Suggested backend documentation commit: `docs: record community catalog design`.


### 2026-10-10 — Community article reading and discussion design

- Redesigned frontend `/community/detail` in `libs/components/triplink/Community.tsx` with a readable article card, category label, actual title/byline/date, uncropped uploaded photo, plain-text content, engagement footer, author sidebar/profile destination and community discovery link. Missing authors remain neutral; ADMIN authors remain unlinked; USER/AGENT authors retain their public destinations.
- Replaced the illustrated property hero with a full-width real Kyoto photograph from existing `public/img/homepage/kyoto.jpg`; existing source/license is recorded in `public/img/homepage/SOURCES.md`. LayoutBasic omits the generic banner for this route. No new downloaded/generated assets.
- Retained ARTICLE/COMMENTS inquiries, mutation documents, role-aware comment editing/moderation, pagination, loading/error/retry and invalid-ID handling. Likes retain pending locks, server refetch and error feedback while suppressing success banners. Anonymous visitors have login links for likes/comments. The discussion component remounts on article ID changes and shows an explicit empty state.
- Added scoped responsive `.triplink-journal` styles in `scss/triplink.scss` and English/Korean/Russian translations. Uploaded images fit without cropping, long titles and body text wrap, sidebar collapses at narrower widths, keyboard focus and anchored discussion offsets are visible.
- Added `tests/community-detail.test.cjs` for safe literal content, author destinations, image fallback, pending duplicate-like protection, correct mutation target, viewer liked state, failure feedback, missing authors and anonymous discussion access.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation, git diff --check and all 33 frontend tests passed. Native Chrome desktop screenshots/accessibility confirmed the real hero, article/photo/author cards, existing counters and discussion form/comment rows. Mobile visual acceptance and live mutations were not performed; mutation behavior was checked using mocks. Existing article opening retains backend view-count semantics.
- No architecture/dependency/backend/API changes, new servers or commits. Suggested frontend commit: `feat(community): redesign article detail and discussion layout`. Suggested backend documentation commit: `docs: record community article detail improvements`.


### 2026-10-10 — Help Center design

- Inspected Nestar's FAQ category/accordion and notice-list reference, plus TripLink's help-center resolver/DTOs and existing public frontend queries. Preserved HELP_ENTRIES/HELP_ENTRY and public-only published content behavior; no backend/schema/API changes.
- Redesigned frontend `pages/help-center/index.tsx` with its own full-width real Lofoten photograph from existing `public/img/homepage/lofoten.jpg` (source/license already in SOURCES.md), readable hero, anchored browse link and URL-preserving FAQ/notice tabs. `libs/components/layout/LayoutBasic.tsx` omits the generic illustrated banner for this route.
- `libs/components/cs/Faq.tsx`: seven icon/topic cards replace the dropdown, retaining the existing topic/text query and page reset. Added All topics and Clear filters, styled accordions, meaningful empty publication/search states, and existing loading/error/retry/pagination.
- `libs/components/cs/Notice.tsx`: publication cards with actual date/title/plain-text excerpt open the existing detail query/dialog. Search and pagination retained; dialog keeps loading/error/retry, adds empty handling and preserves close/focus behavior. No invented FAQs, notices or support promises.
- Added scoped responsive Help Center/card/dialog styles in `scss/triplink.scss`, and English/Korean/Russian translations. Narrow screens stack search and notice cards and use two-column topics; long titles and content wrap, content preserves whitespace, and keyboard focus remains visible.
- Added `tests/help-center.test.cjs` covering public category/topic/text filters, pagination reset, clear filters, literal safe content, notice selection Variables, dialog closing and publication empty states.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation, git diff --check and all 34 frontend tests passed. Native Chrome desktop screenshots confirmed the real hero/topic cards and both empty FAQ/notice sections; published entries are currently absent so populated rendering/dialog interactions were checked with mocks. Mobile visual acceptance not performed. No development records mutated, dependencies, new servers or Git commits.
- Suggested frontend commit: `feat(help-center): redesign hero, topics and notice cards`. Suggested backend documentation commit: `docs: record help center design improvements`.


### 2026-10-10 — About TripLink design

- Inspected Nestar's About page reference. Adapted its introduction/features structure to TripLink's tours/agent/community features without copying real-estate filler, fabricated metrics, partners or support claims.
- Redesigned frontend `pages/about/index.tsx` with a full-width real Dolomites hero, actual feature introduction alongside a real Bali coastal photograph, linked tour/agent/community cards, tour discovery invitation and the existing simulated-payment/latest-five-chat disclosure plus Help Center link.
- Reused local `public/img/homepage/dolomites.jpg` and `bali.jpg` with source/license already recorded in SOURCES.md; the inline image uses Next Image, intrinsic dimensions, responsive sizes, alt text and location caption. No downloaded/generated assets.
- Added scoped `.triplink-about` styles in `scss/triplink.scss`: readable typography, full-width hero, responsive split introduction/feature cards, wrapping long text and keyboard focus. Added English/Korean/Russian About strings in common.json files. No GraphQL/API/backend integration or architecture changes.
- Validation: Yarn typecheck, focused non-fixing ESLint (no warnings), SCSS compilation, git diff --check and all 34 existing frontend tests passed. Native Chrome screenshot confirmed the real hero image, introduction/Bali photograph, wrapping feature cards and public destinations. Final scroll-to-top/full-page review was interrupted by concurrent user browser changes/noWindowsAvailable; mobile visual acceptance was not performed. No application records mutated, dependencies, new servers or Git commits.
- Suggested frontend commit: `feat(about): add travel hero and connected feature sections`. Suggested backend documentation commit: `docs: record about page design improvements`.


### 2026-10-10 — Member workspace and profile form design

- Inspected Nestar MyMenu/MyProfile and current TripLink Workspace/ProfileForm. Reused role-specific categories/aliases, Access protection, existing child panels, account update/auth refresh and multipart uploads; no API/schema/backend changes.
- `libs/components/triplink/Workspace.tsx`: compact full-width real Cappadocia hero (existing locally licensed homepage image), account/avatar/role sidebar, native category links with current-page semantics, section heading, and responsive navigation. USER/AGENT/ADMIN choices and inaccessible-section handling retained. `libs/components/layout/LayoutBasic.tsx` omits the illustrated property banner on /mypage.
- `libs/components/triplink/Members.tsx`: profile image/upload card, grouped Personal details fieldset, optional native password disclosure, and save footer. Existing field names, values, constraints, password validation, update payload/auth handling, feedback and upload action remain intact. Initials provide a fallback for missing photos.
- Added scoped responsive workspace/profile form styles in `scss/triplink.scss` and English/Korean/Russian translations. Desktop sidebar and two-column fields collapse on narrow screens; long content wraps and current navigation/focus remain visible.
- Added `tests/workspace-profile.test.cjs` verifying role destinations, legacy aliases, inaccessible sections, grouped fields/defaults, unchanged profile update payload, destination parsing, optional password omission, invalid-password rejection and successful password/auth refresh behavior with mocks.
- Validation: Yarn typecheck, focused non-fixing ESLint, SCSS compilation, git diff --check and all 35 frontend tests passed. No live profile/password/upload mutation, dependency, new server or Git commit.
- Suggested frontend commit: `feat(workspace): redesign navigation and profile settings`. Suggested backend documentation commit: `docs: record workspace design improvements`.

- Desktop visual follow-up: native Chrome confirmed Cappadocia hero, account sidebar, grouped profile card and optional password disclosure. Corrected active navigation text contrast against a global link-color override; final SCSS compilation/diff checks passed. Mobile appearance remains unverified.

### 2026-10-10 — Admin member directory and management tools

- Frontend request: redesign `/_admin/users` and add practical admin tools while preserving Apollo, current permissions, and individual member updates. Inspected TripLink member administration and corresponding Nestar frontend table/backend update service. `skills/admin-panel/SKILL.md` exists but is empty; applied user-project and frontend-design guidance.
- Frontend files: `libs/components/layout/LayoutAdmin.tsx`, `libs/components/admin/AdminMenuList.tsx`, `libs/components/triplink/AdminMembers.tsx`, `pages/_admin/users/index.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,ru}/common.json`, `tests/admin-members.test.cjs`.
- Replaced red admin chrome with a teal account header and icon navigation, including accessible current-page links and a mobile drawer. Member directory now uses a compact responsive scrollable table, real avatars/initials, role/status labels, join dates, and activity counts. Individual editors expand on demand and support reset; save is disabled for unchanged or invalid nicknames. Own-account role/status remain disabled and omitted from update payloads.
- Added server-backed quick filters, clear filters, refresh, adjustable 12/24/48-row pagination, copy member ID, and active USER/AGENT public profile links. Summaries distinguish matching-result totals from page-only agent/pending counts. No unsupported global analytics, bulk mutations, or private account fields were added.
- Validation: Yarn typecheck, focused non-fixing ESLint (zero errors/warnings), all 36 frontend tests, Sass compilation, and diff whitespace checks passed. New mocked regression test covers filters/search/page size/reset, refresh/copy-ID, profile eligibility, edit/reset payloads and own-account protection.
- Native Chrome desktop preview confirmed directory/editor layout, disabled own-account role/status, live blocked-member filtering and clear-filter restoration. Final reload confirmed translated Blocked label. No live account mutation or role/status change was performed; mobile styles were checked in source, not visually exercised on a mobile viewport.
- Backend API/schema/security rules unchanged. This backend repository change is completion documentation only; no additional Postman verification was required.
- Suggested frontend commit: `feat(admin): redesign member management and add admin tools`. Suggested backend documentation commit: `docs: record admin member management frontend improvements`.
- Next proposed backend task remains separately authorized Postman verification; no new backend feature was implemented.

### 2026-10-10 — Fix admin Feature / Unfeature partial updates

- User reported `/_admin/tours` Feature returning `Not Allowed Request!`. The frontend already sends the correct `{tourId, tourFeatured}` payload. Reproduced the backend DTO transformation: native class fields create an own `tourStatus: undefined` even when omitted. Spreading the transformed DTO into the update overwrote the stored ACTIVE status during merged-tour validation.
- Updated `apps/trip-link/src/components/tour/tour.service.ts` to build admin updates only from explicitly supplied `tourStatus` and `tourFeatured` values. False remains a valid unfeature update; omitted fields never override stored values. Existing admin authorization, transaction/concurrency controls, publication rules and null validation remain unchanged. Empty transformed updates now correctly reject before opening a transaction.
- Reference: inspected Nestar `apps/nestar-api/src/components/property/property.service.ts` admin update and existing TripLink frontend `OwnedTours`. Nestar does not have an equivalent tour feature flag; this fix follows TripLink's existing partial-update contract.
- Tests changed: `apps/trip-link/src/components/tour/tour.service.spec.ts` (transformed DTO true/false and empty-update regressions), `apps/trip-link/test/tour.e2e-spec.ts` (real GraphQL feature/unfeature with omitted status, unchanged ACTIVE state, empty/null/non-admin rejection, stored-row verification).
- Validation: backend non-writing `yarn tsc --noEmit --incremental false`, focused non-fixing ESLint (zero errors/warnings), 10 focused unit tests, 13 tour GraphQL integration tests, and diff checks passed. Initial integration attempt was blocked by sandbox MongoDB DNS restrictions; rerun with approved network access passed. Integration suite used an exact-name-checked uniquely named disposable `tl_tour_e2e_*` database and dropped it in cleanup, closed its application, and restored the environment. No development account/tour data was changed; the user's server was left running.
- No frontend, schema, or role-policy changes. API behavior corrected for the existing admin mutation; no actual Postman request or saved live example was created.
- Suggested backend commit: `fix(tours): preserve status in admin feature updates`.
- Next proposed backend task remains separately authorized Postman verification.

#### Postman verification recipe for Feature / Unfeature

- Endpoint: POST `http://localhost:3008/graphql` on a separately started disposable test server (substitute its actual free port). Normal development endpoint is `http://localhost:3007/graphql`; do not alter development records to run this recipe.
- Prerequisites: uniquely named disposable database, ACTIVE AGENT and ADMIN fixture tokens, USER fixture token for rejection testing, and a publishable fixture tour submitted by its AGENT and approved ACTIVE by ADMIN. Keep tokens in local Postman authorization; do not put them in this guide or save them in responses.
- Operation:

```graphql
mutation AdminFeatureTour($input: TourAdminUpdate!) {
  updateTourByAdmin(input: $input) {
    _id
    tourStatus
    tourFeatured
  }
}
```

- Exact Variables JSON (replace fixture ID with the disposable ACTIVE tour ID):

```json
{"input":{"tourId":"DISPOSABLE_ACTIVE_TOUR_ID","tourFeatured":true}}
```

1. Set ADMIN Bearer token and send. Expect HTTP 200 with no GraphQL errors, original `_id`, `tourStatus: ACTIVE`, and `tourFeatured: true`; `tourStatus` must be omitted from Variables.
2. Repeat with `tourFeatured: false`; expect the same ACTIVE status and featured false. Read the fixture through existing admin/public queries to confirm persistence.
3. Use the USER token and the original true Variables; expect GraphQL FORBIDDEN and no stored change. Missing/invalid token must reject with UNAUTHENTICATED.
4. With ADMIN token, send `{"input":{"tourId":"DISPOSABLE_ACTIVE_TOUR_ID"}}` and then `{"input":{"tourId":"DISPOSABLE_ACTIVE_TOUR_ID","tourFeatured":null}}`; both reject BAD_REQUEST and preserve the fixture. Feature a DRAFT fixture using its ID and true; expect BAD_REQUEST and unchanged draft state.
5. Clean up only the exact disposable database after verifying its name; close the task-owned server/application and clear local fixture IDs/tokens. These are manual test instructions, not saved Postman examples.


### 2026-10-11 — Frontend account page visual refinement

- User requested a premium look for `/account/join` and replacement of its photo. Applied frontend `user-project` and `frontend-design` skills after inspecting current TripLink auth/form code, Nestar account reference, and TripLink signup/login contracts.
- Frontend files changed: `libs/components/triplink/Join.tsx`, `libs/components/layout/LayoutBasic.tsx`, `scss/triplink.scss`, and `public/locales/{en,kr,ru}/common.json` in `tripLInk-next`.
- Replaced the house banner and full-width generic form with a responsive split account card using the existing alpine lake photograph, optimized Next Image, TripLink local fonts, teal controls, login/register mode buttons, labeled fields, and an accessible password visibility toggle. Added translations for new copy. The banner exclusion applies only to the account route.
- Preserved Apollo authentication, phone signup, USER/AGENT role selection, input constraints, authenticated workspace access, safe-return redirects, busy state, and error handling. No backend API, schema, security policy, or dependency changes.
- Validation: `yarn typecheck`, focused non-fixing `yarn lint --file libs/components/triplink/Join.tsx --file libs/components/layout/LayoutBasic.tsx --no-cache`, SCSS compilation to a temporary file, and frontend `git diff --check` passed. Browser visual verification was unavailable because no browser was connected; desktop/mobile rendering and live authentication were not exercised.
- Suggested frontend commit: `style(account): refine login and registration experience`.


### 2026-10-11 — Seven demo agent profiles and travel content

- User authorized development content population through the existing GraphQL API at `http://localhost:3007/graphql` and multipart upload endpoints. Verified each existing account as ACTIVE AGENT before writes; verified Admin as ACTIVE ADMIN before approving only task-created tours.
- Completed Kevin (South Korea), Leo (Japan), Rayn (Italy), Khan (Uzbekistan), Adam (Norway), Ray (New Zealand), and Angel (Indonesia/Bali). Each account received its existing display name, distinct fictional demo bio, matching country, five favorite destinations, and one real licensed stock portrait. Nicknames, passwords, roles, and unrelated records were preserved.
- Created exactly five new tours and five new articles per agent: **35 ACTIVE tours and 35 ACTIVE articles**. Tours were created DRAFT, submitted PENDING as their owner, then approved ACTIVE by Admin. Original English content includes daily itineraries, relevant categories/difficulty, transport, meals/accommodation, inclusions/exclusions, and demo USD prices. Every tour has three real destination photographs, two future departures with 12 seats each, 24 total seats, and maximum group size six. Articles use RECOMMEND/FREE, plain text under 2,000 characters, and a real cover photograph.
- Validation: read back all seven profiles and all 70 records; checked ownership, exact saved content, images, dates, seat totals, and ACTIVE publication. Public filtered lists confirm five new ACTIVE tours and five new ACTIVE articles per account. All **147 uploaded image paths** returned HTTP 200 with JPEG/PNG content. Reviewed representative profile, tour, and article pages in Chrome on desktop and 390-pixel mobile emulation; content rendered correctly. A chat WebSocket warning during navigation was observed; chat behavior was not validated.
- Existing owned records were inspected before writes. Task progress and created IDs were tracked without credentials or tokens; no ratings, bookings, likes, follows, or engagement were fabricated. No application code, schema, dependencies, or API changes; no disposable test database or Postman run was used.
- Full per-agent totals, all public profile/tour/article links, created IDs, and photographer/source/license credits: [agent-demo-content-2026-10-11.md](./agent-demo-content-2026-10-11.md). Credits also appear in saved profile bios, tour descriptions, and articles.
- Suggested documentation commit: `docs: record demo agent content population`.


### 2026-10-11 — Demo user reservations, tour favorites, and article comments

- User explicitly authorized activity for existing Mark, Alex, and David accounts and selected seven one-seat unpaid reservations, seven tour likes, and seven article comments per user. Authenticated and verified all three accounts as ACTIVE USER before writes. Preserved credentials, profiles, permissions, unrelated content, and existing activity.
- Created **21 PENDING / UNPAID reservations**, **21 tour favorites** (the existing tour heart/like behavior), and **21 ACTIVE article comments** through current GraphQL APIs. Each user chose one distinct destination from each of Kevin, Leo, Rayn, Khan, Adam, Ray, and Angel: Mark used the first destination, Alex the second, and David the third. Mark/David selected May 2027 departures; Alex selected June 2027 departures. All reservations are for one person at the existing tour's demo USD price.
- Comments are original, specific to the article guidance, under 100 characters, and prefixed `[Demo]`. No completed-travel claims or booking-linked reviews were created: the tours depart in the future, and reviews require paid COMPLETED bookings after their end. No payment, agent confirmation, or tour completion was performed; seats remain unchanged until owning-agent confirmation.
- Captured existing record/counter baselines and tracked every created ID in an approved temporary runner/progress log without saving passwords or tokens. The runner recovers uniquely matching interrupted bookings/comments and checks favorites before toggling, avoiding duplicates or accidentally removing an existing favorite.
- Validation: read back all 21 reservations and favorites as their USER owner and all 21 ACTIVE comments through public lists; checked identity/ownership, selected departure IDs/start/end dates, future departures, one-person quantities, prices, statuses, exact comment text, and one increment in each selected tour favorite/article comment counter. Verified unchanged total/departure seats. All 63 actions passed; no failed steps or existing records were deleted. Temporary runner syntax and comment-content validation passed. No application source, schema, dependencies, backend/API logic, or real payment changed.
- Verified totals, reservation IDs/codes, tour/article links, public comment IDs/text, and validation details: [demo-user-activity-2026-10-11.md](./demo-user-activity-2026-10-11.md). This is user-requested development demo activity, not a disposable integration test or Postman run.
- Suggested documentation commit: `docs: record demo user reservations and engagement`.
- Next suggested backend task, requiring separate approval: verify owning-agent confirmation and simulated payment for selected demo reservations while preserving future-trip review eligibility rules.


### 2026-10-11 — Clarify booked-tour resubmission in the frontend

- User reported the misleading “This record changed. Refresh and try again.” error when clicking Pending on an ACTIVE tour with a confirmed booking, and explicitly approved this frontend correction. Inspected TripLink tour resolver/service transitions and the Nestar frontend/backend property-status reference; Nestar has no equivalent confirmed-tour-booking rule. Applied the existing frontend `user-project` skill without changing GraphQL/Apollo integration.
- Frontend files changed in `tripLInk-next`: `libs/components/triplink/TourManagement.tsx`, `libs/triplink/errors.ts`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/ru/common.json`, and `tests/tour-resubmission.test.cjs`.
- ACTIVE owner-tour Pending actions now read “Resubmit for approval.” Added explanatory copy and a confirmation explaining that resubmission hides the tour from public listings and is unavailable while confirmed bookings exist. Draft submission and admin action labels/behavior remain unchanged. The exact confirmed-booking CONFLICT message maps to a localized specific explanation; unrelated conflicts retain refresh/retry guidance. Total booking counts do not disable the action, since historical bookings do not prove current confirmed-booking eligibility.
- Preserved backend enforcement, owner/admin permissions, status transitions, existing confirmation flow, mutation inputs, and success refetches. No backend/API/schema/dependency changes; existing tours, bookings, seats, and account data were not modified during this task.
- Validation: `yarn typecheck`, focused non-fixing `yarn lint --file libs/components/triplink/TourManagement.tsx --file libs/triplink/errors.ts --file tests/tour-resubmission.test.cjs --no-cache`, two focused `yarn node --test tests/tour-resubmission.test.cjs` regression tests, and frontend diff checks passed. Initial lint detected an unnamed test helper, corrected before the passing rerun. Tests exercise real frontend error/action handling with mocked Apollo responses: confirmed-booking rejection, preserved ACTIVE display, unchanged mutation input, allowed resubmission with a historical booking count, draft/admin actions, generic conflicts/network errors, and all three translation catalogs. Chrome desktop review confirmed the updated label/explanation on Kevin’s live My tours page; no live status mutation was used for validation. Mobile rendering and actual API rejection were not exercised in this task.
- Suggested frontend commit: `fix(tours): clarify resubmission restrictions`.
- Suggested backend documentation commit: `docs: record tour resubmission frontend fix`.
- Next proposed backend task, requiring separate approval: focused disposable-fixture regression coverage for confirmed-booking rejection during ACTIVE-to-PENDING tour resubmission.


### 2026-10-11 — Redesign agent My tours cards

- User explicitly approved the full My tours redesign after reporting that plain actions were indistinguishable from text. Applied the frontend `user-project` and `frontend-design` skills; inspected current tour management, backend acceptance rules, and the Nestar reference before implementation.
- Frontend files changed in `tripLInk-next`: `libs/components/triplink/TourManagement.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,ru}/common.json`, and the existing `tests/tour-resubmission.test.cjs`.
- Agent cards now show an existing tour-photo thumbnail with a placeholder fallback, colored publication badges, prominent titles and destinations, separate seat/booking metrics, and a query-backed tour count. Filled teal primary actions and outlined red Cancel tour buttons are distinct from information. Draft submission and return actions use explicit verbs with English, Korean, and Russian translations. A pale information strip preserves the confirmed-booking restriction explanation.
- Scoped styles provide desktop, tablet, and mobile layouts, 44-pixel minimum action heights, visible keyboard focus, hover/disabled states, and reduced-motion support. The status selector retains raw enum values while translating labels. Admin cards retain their current presentation and action labels.
- Preserved Apollo queries/mutations, permissions, status transitions, confirmation prompts, error handling, and refetch behavior. No backend/API/schema/dependency changes or live tour, booking, seat, or account mutations were made for this task.
- Validation: `yarn typecheck`, focused non-fixing `yarn lint --file libs/components/triplink/TourManagement.tsx --file tests/tour-resubmission.test.cjs --no-cache`, both existing `yarn node --test tests/tour-resubmission.test.cjs` regression checks, temporary SCSS compilation, and `git diff --check` passed. An initial TypeScript complexity error in new MUI layout wrappers was corrected using native div elements before the passing rerun. Chrome visual review confirmed Kevin's cards on desktop and at 390-pixel mobile width, including real thumbnails, wrapping titles, full-width stacked mobile buttons, and restriction text. Existing chat WebSocket warnings were observed during responsive preview; chat behavior was outside this change.
- Suggested frontend commit: `style(tours): clarify agent tour actions and status`.
- Suggested backend documentation commit: `docs: record agent tour management redesign`.
- Next proposed backend task, requiring separate approval: focused disposable-fixture regression coverage for confirmed-booking rejection during ACTIVE-to-PENDING tour resubmission.


### 2026-10-11 — Refine agent articles, bookings, tour creation, and profile pages

- User explicitly approved all four workspace page redesigns and requested skills. Applied frontend `user-project` and `frontend-design` skills after reading project instructions, backend acceptance, and Nestar MyArticles/Article/MyProfile/AddNewProperty references. Nestar has no equivalent tour-booking page.
- Exact frontend files changed in `tripLInk-next`: `libs/components/triplink/Community.tsx`, `libs/components/triplink/Bookings.tsx`, `libs/components/triplink/TourManagement.tsx`, `libs/components/triplink/Members.tsx`, `scss/triplink.scss`, `public/locales/en/common.json`, `public/locales/kr/common.json`, and `public/locales/ru/common.json`.
- My articles now display existing cover thumbnails with fallback, localized category badges, distinct like/comment counts, query-backed totals, filled teal Edit buttons, and outlined red Delete buttons. Tour bookings separate booking/payment status into colored badges and label departure/return, traveler count, USD prices, booking code, and payment/refund references. Agent confirmation/completion and rejection controls have clear primary/destructive styles.
- Create tour groups existing fields into overview, pricing/group size, travel arrangements, photos, departures, and daily itinerary sections. Add/upload actions have visible outlines, remove actions use red outlines, and Save draft is filled teal. Profile upload has a visible outlined button. Scoped multiline input height overrides correct the inherited fixed-height theme defect; long profile bios now expand without overlapping other fields. New group/reference labels are translated in English, Korean, and Russian.
- Styles retain TripLink typography and teal palette, provide responsive field/card layouts, minimum 44-pixel buttons, hover/disabled states, and visible focus. Existing Apollo operations, permissions, confirmations, validation, upload targets, booking transitions, profile/password handling, and success refetches are preserved. No application architecture, backend/API/schema/dependency changes or live data mutations were made. Unsaved local departure and itinerary rows were added only for visual review; no draft was submitted.
- Validation: `yarn typecheck` after each implementation phase; focused non-fixing lint on all four TSX files; `yarn node --test tests/workspace-profile.test.cjs tests/community-cards.test.cjs tests/community-detail.test.cjs tests/tour-resubmission.test.cjs tests/migration.test.cjs` (15 passing checks); temporary SCSS compilation; and `git diff --check` passed.
- Chrome desktop visual review confirmed all four pages, including article covers/actions, booking status and financial references, grouped tour fields, and the full profile bio. At 390-pixel mobile width, visually verified the create-tour overview, multiline fields, upload button, dynamic departure date inputs, add/remove actions, itinerary fields, and full-width Save draft. My articles' upper card/title/category layout also rendered correctly. Remaining mobile article actions, profile, and booking checks could not be completed: native browser scrolling/input repeatedly stopped responding or returned `noWindowsAvailable` despite readable snapshots. These remaining mobile checks are not claimed as passed. An existing chat WebSocket warning appeared during responsive preview; chat behavior was outside this change.
- Suggested frontend commit: `style(workspace): clarify agent pages and form actions`.
- Suggested backend documentation commit: `docs: record workspace visual refinements`.
- Next proposed backend task, requiring separate approval: focused disposable-fixture regression coverage for confirmed-booking rejection during ACTIVE-to-PENDING tour resubmission.


### 2026-10-11 — Add the free Tiptap article editor

- User approved the concrete editor integration, dependencies, safe display, focused tests and this completion record. Read TripLink AGENTS.md/backend acceptance and the Nestar frontend Teditor/WriteArticle and backend article references first. Applied the frontend-design skill, keeping TripLink's existing palette, typography, Pages Router, MUI, SCSS and Apollo architecture. Tiptap's MIT-licensed open-source editor is used; no paid extension, account, hosted editor service or API key is required. The existing TOAST UI packages remain installed; their upstream repository is archived.
- Exact frontend files changed in `tripLInk-next`: `libs/components/triplink/Teditor.tsx`, `libs/components/triplink/ArticleContent.tsx`, `libs/components/triplink/articleFormat.ts`, `libs/components/triplink/Community.tsx`, `libs/components/homepage/HomeArticles.tsx`, `scss/triplink.scss`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/ru/common.json`, `package.json`, `yarn.lock`, `tests/article-editor.test.cjs`, `tests/community-cards.test.cjs`, `tests/community-detail.test.cjs`, and `tests/profile-connections.test.cjs`. Backend change: this documentation file only.
- Replaced the plain-text article field in both create/edit forms with a client-only Teditor. Toolbar includes paragraph/headings, bold/italic/underline/strike, text color/highlight, alignment, bullet/number/task lists, quotes, links, uploaded images, tables, divider, inline/block code, clear formatting and undo/redo. Selecting a table reveals row/column insertion/removal, merge/split and delete controls. Links validate HTTP/HTTPS/mailto and preserve selected text or insert the URL at an empty selection. English/Korean/Russian labels, keyboard focus, disabled states, word/storage counters and responsive tool grouping are included.
- Article content uses a versioned JSON string containing sanitized HTML inside the existing articleContent GraphQL String field. Existing unmarked plain text remains literal and is safely escaped into the editor; opening an existing article or changing its title alone does not convert the body. Public details safely render the marked format; community/home excerpts extract readable text. No backend application API, DTO/schema, permission or content-limit change. AGENT/ADMIN publishing and existing owner controls/refetch behavior remain in place.
- A strict HTML allowlist strips executable content, event attributes, unsafe URL schemes/styles, external/base64 images and non-checkbox inputs. Public task checkboxes are disabled. Links get noopener/noreferrer/nofollow attributes. Inline images use the existing authenticated GraphQL multipart upload helper with target article and the existing JPEG/PNG/file-size checks. Failed uploads preserve the body and show feedback; editing and publication lock during upload/save. Image insertion uses server-uploaded URLs and a filename-derived alt label.
- Validates at least three visible text characters and the existing maximum of 2,000 characters for the entire stored string, including markup and format metadata. Over-limit articles are rejected before mutations without truncating content. The editor is loaded without SSR to avoid hydration issues; publishing waits until the editor is ready.
- Added matching Tiptap 3.31.4 packages, sanitize-html 2.17.0 and its types using Yarn. Existing TOAST UI-related lock entries caused duplicate ProseMirror state/plugin instances during the real-editor regression test; compatible resolutions for state/view/model/transform deduplicate the engine. Retained the existing React, Next.js and TypeScript versions. Existing unrelated dependency peer warnings and the existing ignored Prettier `extends` option were observed; final typecheck/lint/tests have no failures.
- Validation: Yarn typecheck after implementation phases and on the final sources; focused non-fixing Yarn lint on all changed TS/TSX and test files (no warnings/errors); temporary SCSS compilation; git diff --check; and final whole frontend `yarn test` (43 passing tests). New checks use the real Tiptap editor for toolbar formatting, links, undo/redo, table controls, plain/rich edit loading, upload locks/failures and disabled state; mocked API form tests verify create/update Variables and pre-mutation validation. Sanitization/display tests cover script/iframe/event/style/URL/image rejection, literal legacy content, task/table formatting and storage boundaries. No live article mutation or upload was sent; mocked operations are not live backend acceptance.
- Chrome desktop visual/accessibility review confirmed the full toolbar, writing surface, typing, selected-text bold formatting, word/character counters and upload/publish controls. At 390-pixel responsive width, screenshot review confirmed wrapped toolbar groups, readable writing surface and counters, and full-width upload/publish controls. Browser automation briefly returned native capture/scroll errors; subsequent snapshots/screenshots completed the review. Existing chat WebSocket warnings appeared during responsive preview and were outside this task; an unnecessary mailto custom-scheme registration was removed to prevent the editor warning on hot reload.
- User separately approved restarting the pre-existing frontend on port 3000 to clear stale dependency paths after installation. Restarted only that frontend, confirmed the article page compiles and returns HTTP 200, restored Chrome to desktop view, and left the replacement development server running for the user. Backend port 3007 and development records were untouched. Temporary browser article text was never published and was cleared by the subsequent editor reload.
- Suggested frontend commit: `feat(articles): add free rich text editor and safe rendering`.
- Suggested backend documentation commit: `docs: record Tiptap article editor integration`.
- Next proposed backend task, requiring separate approval: evaluate a larger article-content limit for longer travel stories, accounting for serialized rich-text markup and metadata.


## 2026-10-11 — Shared travel lounge, identities, presence and typing

- User explicitly approved implementation of the group-chat plan: polished frontend, real distinct-member presence and typing, and latest-50 in-memory history. Nestar frontend Chat.tsx and backend socket gateway were inspected as architectural references; presence, authenticated typing aggregation and TripLink role/privacy checks have no corresponding implementation there.
- Exact frontend files changed: `libs/components/Chat.tsx`, `libs/triplink/useChat.ts` (new), `libs/triplink/chat.ts`, `libs/types/triplink/index.ts`, `scss/triplink.scss`, `pages/about/index.tsx`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/ru/common.json`, `tests/chat.test.cjs` (new), and `tests/migration.test.cjs`.
- Exact backend files changed: `apps/trip-link/src/socket/socket.gateway.ts`, `apps/trip-link/src/socket/socket.service.ts`, `apps/trip-link/src/socket/socket.types.ts`, `apps/trip-link/src/socket/socket.gateway.spec.ts`, `apps/trip-link/src/socket/socket.service.spec.ts`, `apps/trip-link/test/socket.e2e-spec.ts`, `docs/shared-chat.md` (new), `docs/backend-acceptance.md`, and this `docs/COMPLETED_TASKS.md`. The locally ignored `AGENTS.md` shared-chat handoff was updated to point to the current approved contract and distinguish earlier five-message history records.
- Replaced red chat chrome with TripLink teal/mint, existing Outfit/Jakarta fonts, a 420px desktop dock and expanded view, plus full-screen mobile modal with safe-area and visual-viewport sizing. Desktop remains modeless so page content stays accessible; mobile delegates focus trapping and scroll locking to MUI. Escape/close restore focus to the launcher. Reduced-motion preferences disable transitions.
- Messages show nickname, initials, Traveler/Agent/Admin badges, locale timestamps and You/self alignment. People view uses real deduplicated account IDs and separate connection counts. USER/AGENT link to their existing public profiles; ADMIN is unlinked. Added selection-aware emoji insertion, UTF-16 character counter/limit, Enter/Shift+Enter/IME handling, copy feedback/failure, scroll following and Jump to latest without unread counts. English, Korean and Russian are supported.
- Native WebSocket `/chat` preserves authenticate/message/getMessages/info/error events. Added complete `presence` snapshots and validated `typing` commands/events. Typing refreshes throttle per connection to two seconds, stop immediately or after frontend three-second inactivity, expire after five seconds, and aggregate across tabs. A generation/deadline guard prevents a queued old expiry clearing refreshed typing. Logout/token/account/unmount/disconnect clear sockets, presence and timers. Authorization failures never auto-retry; explicit reconnect preserves the unsent draft.
- Increased both backend memory retention and frontend merge limit to 50 stable-ID ordered messages. Restart clears history. No GraphQL, authentication API, database schema/migration, contact field, dependency, private chat, attachment, billing, notification or read-receipt changes. Identities remain server-derived ID/nickname/role only; current role/status checks and existing frame/queue bounds are retained.
- Validation passed: frontend Yarn typecheck after phases/final source; focused non-fixing frontend lint with zero warnings/errors; whole frontend suite 49 tests including six new React chat tests; temporary SCSS compilation and frontend/backend diff checks. Backend non-writing typecheck, focused non-fixing socket lint, 16 socket unit tests and 18 real WebSocket integration tests passed. The history integration sends 55 sequential messages to verify last-50 retention without intentionally triggering the existing 20-pending-command flood guard. Test assertions cover role/identity privacy, multiple tabs, typing refresh/expiry, invalid/forged payloads, credentials/status/role rejection and cleanup.
- Integration tests used a uniquely named disposable MongoDB database and ephemeral server port; clients, application and disposable database cleaned up. Initial sandbox DNS access failed before fixtures were created; the network-enabled rerun completed. No development messages/records/counters/uploads were used as fixtures. No existing frontend/backend server was stopped or restarted; no standalone preview server was started. Existing dependency cache/Prettier configuration and shell-profile warnings are unrelated to chat validation.
- Native Chrome screenshots confirmed the final desktop design, live connection and correct singular online-member label. Browser controls later returned native noWindowsAvailable/elementHasNoFrame errors, preventing completion of an actual responsive mobile browser review. The mobile component test verifies modal choice, visible close control, focus restoration and visual-viewport height reduction from 600px to 360px. Actual physical-device keyboard behavior remains a manual QA limit; browser development chat history was not populated for screenshots.
- [Shared chat contract and exact Postman WebSocket verification recipes](shared-chat.md) document active-role prerequisites, frame JSON, expected success/rejection, disposable fixture setup and cleanup. Automated test responses are not saved live Postman examples. This is focused chat acceptance, not a new whole-backend acceptance run.
- Suggested frontend commit: `feat(chat): add polished travel lounge and live member tools`.
- Suggested backend commit: `feat(chat): add member presence typing and 50-message history`.
- Next proposed backend task, under separate approval: add per-account chat command rate limiting across multiple tabs.


## 2026-10-11 — Show saved member photos in chat

- User requested profile photos instead of KE/AD initials. Inspected Nestar frontend Chat.tsx and backend AuthService as references; TripLink continues to obtain current-account images from MongoDB rather than copying Nestar's full-member JWT claims.
- Exact frontend files changed: `libs/components/Chat.tsx`, `libs/triplink/chat.ts`, `libs/triplink/useChat.ts`, `libs/types/triplink/index.ts`, and `tests/chat.test.cjs`. Both Messages and People display circular saved photos, with existing initials as the missing/failed-image fallback. Current online photo metadata overrides retained snapshots; new message/typing frames refresh a member's photo without altering counts. Offline messages retain captured photos; legacy offline messages without image metadata use initials. Existing uploaded paths use the API origin, frontend image paths remain local, and unsafe URL schemes are rejected.
- Exact backend files changed: `apps/trip-link/src/components/auth/auth.service.ts`, `apps/trip-link/src/components/auth/auth.service.spec.ts`, `apps/trip-link/src/socket/socket.gateway.ts`, `apps/trip-link/src/socket/socket.gateway.spec.ts`, `apps/trip-link/src/socket/socket.types.ts`, `apps/trip-link/test/socket.e2e-spec.ts`, `docs/shared-chat.md`, `docs/backend-acceptance.md`, and this completion log. The locally ignored `AGENTS.md` chat handoff was updated for the photo follow-up.
- The socket gateway opts into selecting memberImage in the existing current-account lookup and explicitly emits only ID/nickname/role/image. Default HTTP authentication lookups and generated JWT claims remain unchanged. The database photo overwrites any signed stale/forged image claim. All three active roles can show photos; ADMIN names remain unlinked and public ADMIN profiles remain private. No database schema/migration, GraphQL operation, contact field, dependency or chat-history policy changed.
- Validation: frontend Yarn typecheck after implementation phases, focused non-fixing lint, 50 frontend tests (seven chat tests), backend non-writing typecheck, focused non-fixing lint, 39 auth/socket unit tests and 19 real WebSocket integration tests passed. Diff checks passed. The real MUI Avatar is used in frontend chat tests with a dedicated Emotion cache and controlled image-load errors; initial test-harness cache/display-name issues were corrected before the passing reruns. Existing Yarn cache and Prettier configuration warnings are unrelated to the photo change.
- Integration tests used uniquely named disposable fixtures and an ephemeral server; database, clients and application were cleaned up. Photo fixtures assert saved image paths in authenticated/presence/history/message responses, including fresh database changes; they do not create image files. Existing upload regression coverage handles file serving. No development records, counters, uploads or chat messages were modified for testing, and no existing server was stopped/restarted. Native Chrome screenshot review showed the older offline Kevin messages still using initials because those messages lack photo metadata; no live photo-bearing development message was sent just for a screenshot.
- Updated [exact Postman WebSocket photo commands, success/rejection responses and cleanup](shared-chat.md#profile-photo-verification--2026-10-11). Automated integration results are not live Postman examples. This is focused validation, not a full backend acceptance run.
- Suggested frontend commit: `feat(chat): show member profile photos with initials fallback`.
- Suggested backend commit: `feat(chat): include verified member photos in socket identities`.
- Next proposed backend task, requiring separate approval: per-account chat command rate limiting across tabs.


## 2026-10-11 — Top agents royal-blue travel atlas

- Implemented the user's approved Top agents plan. Read TripLink AGENTS.md and backend acceptance, inspected the Nestar TopAgents/TopAgentCard reference and current TripLink agent contract, and applied the frontend-design skill. Nestar has portrait cards but no corresponding atlas feature. Scope is Top agents only; existing copy, translations, Apollo query, four-agent limit, follower ordering, role rules and profile navigation remain intact. No application dependency, API, GraphQL schema or database changes were made.
- Exact frontend files changed: `libs/components/homepage/HomeSections.tsx`, `libs/components/homepage/AgentsAtlas.tsx`, `scss/triplink.scss`, and `tests/home-agents.test.cjs`; assets `public/img/homepage/agents-atlas/world.svg`, `contours.svg`, `DOTTED-MAP-LICENSE.txt`, `CREDITS.md`; fonts `public/fonts/agents-atlas/Literata.woff2`, `Literata-OFL.txt`, `Manrope.woff2`, `Manrope-OFL.txt`. The only backend repository change is this completion record.
- Pale blue #eef2ff background, royal blue #2747dd map/routes/button, navy #17234d text, slate #53607e supporting text, apricot #ffc29c country badges/endpoints, white portrait cards and thin blue borders. Literata SemiBold is isolated to the statement; Manrope is isolated to this section's names/body/actions. Local WOFF2 files use font-display swap and Korean system serif/sans fallbacks. Other sections retain Outfit/Jakarta. The layout has four desktop cards, two tablet cards, compact horizontal mobile cards, and stacks the decorative map below the introduction at narrow widths.
- Credits: composition inspired by [Aceternity World Map](https://ui.aceternity.com/components/world-map). Local SVG generated with [MIT-licensed dotted-map](https://github.com/NTag/dotted-map) 3.1.0 in a temporary Yarn workspace, with height 72, diagonal grid, equirectangular projection and three-decimal coordinates. No runtime generator dependency. SVG is 248,209 bytes raw, approximately 11,366 bytes gzip. Original faint contour artwork is local. [Literata](https://github.com/google/fonts/tree/main/ofl/literata) and [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) come from official Google Fonts TTF sources, converted with FontTools to WOFF2; Literata is instantiated at weight 600/optical size 48 (89,220 bytes), Manrope retains variable weights 200–800 (53,744 bytes). Both retain Latin/Cyrillic glyphs and have full SIL OFL licenses alongside them. Asset credits and regeneration settings are recorded in `CREDITS.md`.
- Three decorative routes draw once on visibility in 2.6 seconds total; reduced-motion users and browsers without IntersectionObserver see complete static routes. Removed non-scaling stroke after desktop review exposed normalized-dash scaling gaps, and used backwards-only animation fill so finished routes return to solid strokes. Observers and media listeners clean up on unmount; queued callbacks cannot update unmounted components. Artwork is aria-hidden, noninteractive, and does not represent agent coverage or location tracking. Cards have a restrained hover lift and visible focus; reduced motion removes transitions.
- Validation passed: `yarn typecheck` after each implementation phase and the route correction; focused non-fixing `yarn lint --file libs/components/homepage/AgentsAtlas.tsx --file libs/components/homepage/HomeSections.tsx --file tests/home-agents.test.cjs` with zero warnings/errors; `yarn test` (54 passing tests, including four new atlas checks); `yarn sass --no-source-map scss/triplink.scss /private/tmp/triplink-atlas.css`; frontend/backend diff checks. Component tests use real MUI Avatar and actual locale dictionaries, covering server order/input/profile links/counts, missing countries, default/failed portraits and initials, long/Korean/Russian names, translated statements, query readiness/loading/error/retry/empty states, reduced motion, missing observer, one-time animation and cleanup. Initial test harness used only window.IntersectionObserver while the component referenced the global constructor; referencing window's constructor resolved it before all checks passed. Existing Yarn cache/global-folder and Prettier configuration warnings are unrelated.
- Source color checks: navy on pale blue 13.57:1, slate on pale blue 5.62:1, royal blue on white 6.93:1, slate on white 6.28:1, navy on apricot 9.72:1. Desktop native Chrome screenshots at the current 1512 CSS-pixel display confirmed the editorial heading, map, contour background, four saved portraits, badges, statistics and profile actions; the cards and launcher can be separated by scrolling to the section end. Exact 1440/1024/768/390 viewport screenshots, Korean/Russian browser rendering, blocked-font fallback, actual keyboard focus/hover and mobile chat overlap checks remain unverified: native browser input repeatedly returned `noWindowsAvailable` or a stale-app-state error; key shortcuts had no visible effect. No extension/CDP browser is connected, and the attempted in-app browser reported unavailable. Responsive media rules and fallback stacks were source-reviewed, not claimed as browser-verified. Final route CSS compiled successfully; a complete post-correction map screenshot was not available because the visible map was cropped above the fold.
- Generated assets in a disposable Yarn workspace; no temporary application server was started. Existing frontend port 3000/backend port 3007 were not restarted/stopped. No development records, counters, uploads or chat messages were written as fixtures. No new Postman verification is applicable to this UI-only change.
- Suggested frontend commit: `style(home): add royal-blue top agents atlas`.
- Suggested backend documentation commit: `docs: record top agents atlas design and validation`.
- Next proposed backend task, requiring separate approval: per-account shared-chat command rate limiting across tabs.


## 2026-10-12 — Featured tours golden expedition, refined after visual feedback

- Implemented the user's approved Featured tours plan and subsequent request to improve the background/styling. Read TripLink AGENTS.md/backend acceptance and inspected Nestar PopularProperties/PopularPropertyCard plus TripLink's tour query/service before editing. Applied the frontend-design skill. Retained the existing Pages Router, Apollo, MUI, SCSS and installed Swiper 8.3.1 architecture. Scope is Featured tours only; copy, English/Korean/Russian dictionaries, server data/order, favorites, discount prices, sold-out labels and tour navigation remain intact. No API, GraphQL schema, database or application dependency changes.
- Exact frontend files changed: `libs/components/homepage/HomeSections.tsx`, `libs/components/homepage/IntroGallery.tsx`, `scss/triplink.scss`, `tests/home-featured.test.cjs`; added `public/img/homepage/featured/expedition-lines.svg`, `public/fonts/featured-expedition/RobotoCondensed-Bold.woff2`, `OFL.txt`, and `SOURCES.md`. Only this completion record changed in the backend repository for this task. Existing completion records are preserved.
- Replaced the accordion with a centered, looping three-photo strip, keeping all ten existing local destination photos and their order. The central slide is 58% desktop, 72% tablet and 86% mobile, with 340/290/230px image boxes and smaller neighboring previews. Translated captions and safe image fallback remain independent of bookable tours. Autoplay uses a 5,000ms delay and 650ms transitions. There are no pause/play buttons, previous/next buttons, or clickable pagination in this strip. Existing controls in other homepage sections are untouched.
- Pointer hover, contained keyboard focus, dragging, document visibility and IntersectionObserver visibility jointly gate autoplay; it resumes only when all conditions clear. Reduced motion stops autoplay and sets transition speed to zero. Focused Left/Right/Home/End keys navigate without intercepting modified/other keys; touch and mouse dragging use Swiper. Preference/visibility listeners, observers and autoplay clean up on unmount; late intersection callbacks are ignored. Disabled Swiper's initial autoplay/visibility ownership using its runtime `enabled` option and reset its transition pause before each fresh cycle to avoid hidden-tab/interaction conflicts. Swiper 8's public AutoplayOptions omits enabled, so a stable inferred option object preserves the supported runtime setting without an unsafe cast.
- First implemented butter yellow, espresso, ochre and warm white as approved. User then said the background/design looked bad: replaced the saturated yellow band with warm ivory #faf7f0, restrained local sunrise/landscape line art, slimmer warm-white photo borders and small brown captions. Retained espresso #30251d text and ochre #93491b actions; refined warm-white #fffdf9 tour cards with fine #e4dccf borders, muted #f3eadb category badges, separated prices and underlined ochre View tour links with minimum 44px targets. Main statement uses self-hosted Roboto Condensed Bold at 40–56px desktop/32–38px mobile; supporting text and tour information reuse local Manrope. The desktop Explore tours action aligns right; mobile places it below the copy. Styling and typography are isolated to Featured tours.
- Bookable tour cards use three desktop columns, two tablet columns and one mobile column; two results use two desktop columns and one result uses a horizontal full-width card above mobile widths. Preserved Apollo input `{ page: 1, limit: 6, search: { featured: true } }`, loading/readiness/error/retry/empty handling, login-to-save links, eligible USER/AGENT controls, ADMIN exclusion, pending locks, saved-state/error feedback, original/discount prices, fallback images and profile-independent `/tour/detail?id=...` links. Section lang maps kr to ko; other sections retain their typography and design.
- Credits: frame/photo composition inspired by [Aceternity Apple Cards Carousel](https://ui.aceternity.com/components/apple-cards-carousel), implemented with existing Swiper rather than imported Aceternity code/dependencies. Original local SVG artwork is decorative and noninteractive. Retained photograph credits in frontend `public/img/homepage/SOURCES.md`. [Roboto Condensed](https://github.com/google/fonts/tree/main/ofl/robotocondensed) comes from official Google Fonts variable TTF, instantiated at weight 700 and converted to WOFF2 with existing FontTools (66,012 bytes); Latin/Cyrillic glyph coverage was checked. SIL OFL is included; CSS uses font-display swap and Korean system sans fallbacks. Font source download initially failed in the network sandbox; approved network-enabled retry succeeded. Existing Manrope license remains alongside its atlas assets. Credits are recorded in `SOURCES.md`.
- Validation passed: Yarn typecheck after implementation phases and final Swiper typing correction; focused non-fixing `yarn lint --file libs/components/homepage/HomeSections.tsx --file libs/components/homepage/IntroGallery.tsx --file tests/home-featured.test.cjs` (zero warnings/errors); `yarn node --test tests/home-featured.test.cjs` (six passing checks); final `yarn test` (60 passing tests, none skipped); `yarn sass --no-source-map scss/triplink.scss /private/tmp/triplink-golden.css`; and diff checks. Tests cover control absence, photo order, pause blockers/resumption, reduced motion, focus/keyboard loop boundaries, observer/listener cleanup, image failures, query/loading/error/retry/empty states, 1/2/6 results, long Korean/Russian titles, translated copy, prices and favorites UI. A real installed Swiper integration with controlled timers verifies the five-second boundary, full loop, reverse boundary, hide-during-transition recovery, focus pauses, reduced motion and destruction. JSDOM transform-matrix support was shimmed to model browser-computed translates; initial missing getComputedStyle/harness transform failures were resolved before passing reruns. Initial enabled excess-property typecheck and mock effect dependency lint warning were corrected. Existing Yarn cache/global-folder and Prettier config warnings are unrelated.
- Source contrast checks: espresso on ivory 13.94:1, muted brown on ivory 5.85:1, ochre on warm white 6.42:1, country/category brown on ecru 5.75:1, View tour ochre on card white 6.44:1. Native Chrome desktop screenshot after reload confirmed the revised ivory band, clear statement, restrained sunrise/lines, right-aligned Explore tours and centered strip with natural-color neighbor previews at the current desktop display. The existing live query returned one featured tour; its horizontal layout, title, original/discount pricing and navigation were inspected, without creating development fixtures. A 390px responsive preview showed the stacked introduction/action, warm treatment and vertically stacked single card; viewport capture had a blank right strip and scrolling/width edits were unreliable, so this is a partial mobile review rather than completed mobile acceptance.
- Exact 1440/1024/768 viewport screenshots, complete 390px card/footer and chat-overlap checks, actual touch/key navigation, Korean/Russian browser rendering and blocked-font fallback remain unverified. Native input repeatedly produced noWindowsAvailable/stale-app errors or no visible effect; menu-based reload/device-toolbar actions eventually worked, but subsequent width/scroll controls did not reliably respond. No extension/CDP browser is connected. Browser console showed the existing HomeSearchForm/MUI InputAdornment hydration className warning, outside Featured tours. Restored desktop mode and closed the temporary DevTools panel. Source responsive rules and fallback stacks were reviewed; automated assertions are not substitutes for those blocked browser checks.
- Existing frontend port 3000/backend port 3007 were left running; no preview/test application server was started, so no temporary server remained to stop. Existing frontend returned HTTP 200 after an approved network-enabled localhost check. No development records, counters, uploads, favorite mutations or chat messages were written as fixtures. No new Postman verification applies to this UI-only change; this is not a backend acceptance rerun.
- Suggested frontend commit: `style(home): refine featured tours expedition carousel and cards`.
- Suggested backend documentation commit: `docs: record featured tours design and validation`.
- Next proposed backend task, requiring separate approval: per-account shared-chat command rate limiting across tabs.


## 2026-10-12 — Best Rated background and premium tour cards

- Implemented the user's approved Best Rated redesign after reading both AGENTS.md files and backend acceptance, inspecting Nestar PopularProperties/PopularPropertyCard and TripLink's tour resolver, DTOs, service, typed Apollo query and existing section. Applied frontend-design and emil-design-eng. No dependency, API, GraphQL schema, domain type, database, authorization or unrelated section changes.
- Exact frontend files changed: `libs/components/homepage/HomeSections.tsx`, `scss/triplink.scss`, `next.config.js`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/ru/common.json`, and new `tests/home-rated.test.cjs`. Only this completion record changed in the backend repository.
- Best Rated uses pale teal/white/light-blue layered gradients and faint static curved contour lines behind content. Dark teal text, existing Outfit/Jakarta fonts, white 16px cards, subtle borders/shadows and 24px grid gaps stay scoped to this section. Desktop has two horizontal cards with 35% imagery; 600–1023px has one horizontal card per row; below 600px imagery stacks above content at 16:10. Kept existing introduction geometry and carousel placement. Desktop review exposed the global universal nowrap rule; overrides confined to rated cards restore two-line titles and wrapping secondary text.
- Dedicated rated-card rendering displays title, location icon, honest rating/review state, duration in days, category, locale-aware compact real views (full count accessible), agent fullname/nickname when available, and existing USD per-person pricing. Null/equal/higher discounts do not strike through prices; a genuine lower discount including zero does. Sold Out remains visible. No nights, agency information, bookings, seat claims, ratings or counts are invented. User selected Featured badges only, conditional on tourFeatured exactly true; no Top Rated, Bestseller or New business rules were introduced. Current read-only API inspection returned six unrated, unfeatured tours with real zero/one view counts and agent names.
- Stretched semantic title links retain `/tour/detail?id=...` navigation without nesting interactive controls. Existing favorites provide anonymous login links, eligible USER/AGENT saving, ADMIN exclusion, pending locks and error/retry feedback. Card hover elevation/image zoom use 240ms CSS transitions gated to fine-pointer hover; reduced motion removes movement and focus outlines stay visible. Next Image reserves image space, lazily loads responsive optimized sources and falls back to the existing local placeholder on missing/failed/unsupported paths. Image configuration permits only `/uploads/tour/**` on the configured API origin. Image state resets when the source changes.
- Preserved the six-result rating-descending query, all loading/empty/error/retry states and Featured/Top Tours rendering. `IntroCircularCarousel.tsx` and its complete SCSS block were compared to Git HEAD and are byte-for-byte unchanged, including all 13 photos, dimensions, perspective/transforms, transitions, autoplay, controls, drag, keyboard behavior and responsive rules. No carousel assets changed.
- Validation passed: Yarn typecheck after phases/final source; focused non-fixing lint for HomeSections, next.config and the new tests with zero errors/warnings; `yarn test` with all 64 tests passing (four new rated checks); SCSS compilation to `/private/tmp/triplink-best-rated.css`; frontend/backend diff checks. Tests use the real Next Image component/configuration and actual locale dictionaries, covering optimized srcset, meaningful alt text, missing/failed/replaced images, blocked non-tour upload paths, null agent/fullname fallback, zero/compact counts, reviewed/unreviewed data, Featured/Sold Out conditions, null/equal/higher/lower/zero discounts, multilingual long titles, role/pending/error/retry favorites behavior, query states, and the actual unchanged circular carousel's photo count, five-second autoplay, pointer pause/resume, keyboard wrap, dragging, reduced motion and cleanup. Initial two assertions assumed relative image URLs; Next Image normalizes DOM URLs to absolute forms, so assertions now compare URL paths. Existing Yarn cache/global-folder and ignored Prettier configuration warnings are unrelated.
- Native Chrome desktop screenshots confirmed the layered background, unchanged introduction/carousel composition, two horizontal cards, corrected two-line titles, loaded images, real metadata and aligned pricing at the current desktop display and docked desktop width. Browser AX confirms actual live content and ADMIN wishlist exclusion. Exact 1440/1024/768/390/320px screenshots, full mobile card/footer/chat overlap, actual keyboard focus/hover, translated browser rendering and physical touch remain unverified: native scroll returned noWindowsAvailable; key actions often had no effect; device width controls would not reliably accept dimensions. Chrome menu Find successfully brought cards into view. Responsive CSS was reviewed and compiled; component assertions do not replace blocked browser layout checks. Existing HomeSearchForm/MUI InputAdornment hydration warning was visible and remains outside this section's scope. Restored desktop mode, closed Find and the temporary DevTools panel.
- No development records, counters, uploads, favorites or chat messages were written as test fixtures; favorite interactions used mocks. Existing frontend/backend servers were left running and no temporary application server was started. No live Postman examples or backend acceptance rerun were performed.
- Suggested frontend commit: `style(home): redesign best rated tour cards and background`.
- Suggested backend documentation commit: `docs: record best rated redesign and validation`.
- Next proposed backend task, requiring separate approval: per-account shared-chat command rate limiting across tabs.


## 2026-10-12 — Five homepage sections adapted from the connected Stitch project

- Implemented the user's approved Events, Articles, Top Tours, Best Rated and Featured Tours scope. Read both AGENTS.md files and backend acceptance, audited Nestar frontend equivalents and TripLink contracts, and inspected actual Stitch screenshots and generated HTML before implementation. Delegated visual-source inspection, article implementation/styling and read-only QA using the same references. Applied Impeccable, Emil Design Eng and UI UX Pro Max; Impeccable context launch was unavailable and source/reference audits supplied the fallback. Preserved Pages Router, Apollo, MUI, SCSS, existing queries, favorites and detail routes. No API/schema/database or project dependency changes.
- Primary reference: Stitch project 3085274998163180645, "TripLink Best-Rated Redesign", https://stitch.withgoogle.com/projects/3085274998163180645. Actual screens inspected: Events 83b4897b8dc94974886e69beecc526fe; Articles 58537550216541d7a3af4c22ad8908f0; Top Tours a994758856fe45da9552c6b800082712; Best Rated 817c5f1ef5c14504ab7d9a697d2000fd; Featured Tours 6eb06ba18d3b4a6ea95995cd0b64f111. No separate mobile/tablet screens were available in the audited projects; responsive behavior was adapted from generated code and verified locally.
- Exact frontend files changed: libs/components/homepage/HomeSections.tsx, libs/components/homepage/HomeArticles.tsx, scss/triplink.scss, next.config.js, public/locales/en/common.json, public/locales/kr/common.json, public/locales/ru/common.json, tests/home-featured.test.cjs, tests/home-rated.test.cjs; added public/fonts/homepage-stitch/PlayfairDisplay.ttf, PlayfairDisplay-Italic.ttf and OFL.txt from official Google Fonts sources. Existing dirty changes were preserved. Only this append changed the backend repository for this task.
- Shared source typography is local Playfair Display/Jakarta with ivory #FBF9F3 and dark teal #00242A; Best Rated uses its separate Georgia/system-sans palette and #F8F6F0 base. Transferred the actual exported decorative SVG paths rather than inventing substitutes. Featured has mint/gold blurred glows, solar circles and flowing contours, a retained functioning destination photo strip and responsive live-tour collage/split-card rules. Articles has circular contour artwork, mint glow and editorial photo/author/stat cards. Events has gold rings, faint geographic contours and seasonal guide cards. Top Tours has mint/gold atmosphere, a dark teal video/copy split and ranked rows. Best Rated has source teal/gold radial glows and sweeping contour strokes around its preserved carousel. Decorative artwork is aria-hidden/noninteractive; transitions respect reduced motion and keyboard focus remains visible.
- Cards use actual tour prices/discounts, ratings/reviews, views, duration, categories, descriptions and available agent identity. Featured flags require tourFeatured exactly true; Top Rated requires an actual review and unrounded average >=4.5. Unrated tours display no invented rating. Articles use real covers/categories/author/date/counters, sanitized excerpts and explicitly estimated reading time; retained real comment queries/previews behind details disclosures. Image paths are limited to local sources or configured API /uploads/article/** and /uploads/tour/** paths with safe fallbacks. Added article image allowlist without broadening external origins. Existing favorites role/pending/error handling remains intact.
- No Events API exists. Per the user's approved fallback, retained four existing seasonal editorial guides with official external links, real seasonal labels, an operational season filter and honest empty Summer state. No invented dates, tickets, prices or availability. Omitted unsupported Stitch metrics, author roles, event booking claims, article category filters and concierge calls to action. Live Featured returned one tour, so its full-width split fallback was visually reviewed; the 1/2/6-result component harness covers richer collage cases without creating records.
- Protected carousel is unchanged: IntroCircularCarousel.tsx SHA256 5df03a2ac40389af52bbd9d754cd253511f73447bc338b971e2936e5f92b56b9; full SCSS slice from its selector through the next "Centered expedition" comment SHA256 30b2a5d6844e999ec99aef4bca6a7af8b76c3d7abfab9b7dc2748cfca9587470. Preserved all 13 images, structure, dimensions, perspective, transforms, parent grid geometry, animation, autoplay, controls, drag and keyboard behavior. IntroGallery.tsx is also unchanged.
- Validation passed: Yarn typecheck after phases and final changes; focused non-fixing ESLint (zero errors/warnings); full yarn test (67 passing, no skips), followed by focused final homepage rerun (13 passing); SCSS compilation to /private/tmp/triplink-stitch-final.css; frontend/backend diff checks. Added threshold/real-metric/order/article-fallback/comment regression coverage, retaining previous carousel/favorites/query/loading/error/empty/translation/price cases.
- Visual verification: native desktop Chrome review followed by explicitly user-approved Playwright after native noWindowsAvailable failures. Installed Playwright only in /private/tmp/triplink-stitch-qa-20261012, leaving project manifests/lockfiles unchanged. Isolated headless system Chrome captures cover all five sections at 1440,1024,768,390,320px, plus English/Korean/Russian 390px screenshots. Reviewed desktop/tablet/mobile images against the actual Stitch exports; corrected global nowrap/font inheritance, title/footer alignment, missing contour strokes, article fill-image positioning, tablet badge sizing and mobile Top Tours heading layout. Waited for image decoding to avoid blank transformed-image captures. Every viewport had document scrollWidth equal to viewport width, no failed section images, eight successful HTTP-200 GraphQL responses and successful season filtering, comment disclosures, carousel next/previous and reduced-motion assertions. Actual keyboard Left/Right carousel navigation and season-filter focus passed in all three locales. Section comparison captures temporarily hide the global fixed navigation only inside screenshot styling; separate normal viewport captures retain it. Evidence: /private/tmp/triplink-stitch-qa-20261012/captures/report.json and extra-report.json plus PNGs.
- Limits: the pre-existing HomeSearchForm/MUI InputAdornment hydration className warning remains outside scope. The running dev server caches locale resources: the final added Summer translations are correct in all three source dictionaries, but its Korean/Russian screenshots still show the cached English Summer label until the existing dev server restarts. No translation cache/config changes or user-server restart were performed. No separate Stitch mobile references, physical touch/device QA, authenticated live favorite mutations, blocked-font browser check, production build or fresh backend acceptance/Postman pass was performed. Component tests exercise roles/mutations with mocks. Detail hrefs were checked without visiting counter-writing detail APIs. Styling follows Stitch while genuine content, unavailable fields and the protected carousel necessarily differ from static reference mockups.
- Existing frontend 3000/backend 3007 servers and user Chrome session were left running. Temporary isolated browser processes were closed. No development fixtures, favorite mutations, uploads, chat messages or detail-view counter writes were created. No commit was made.
- Suggested frontend commit: style(home): reproduce Stitch homepage sections.
- Suggested backend documentation commit: docs: record Stitch homepage implementation and verification.
- Next proposed backend task, requiring separate approval: per-account shared-chat command rate limiting across tabs.


## 2026-10-12 — Universal transparent and frosted-glass navigation

- Implemented the user's universal navbar brief and attached behavior showcase. Read both AGENTS.md files and backend acceptance first, inspected the corresponding Nestar navbar/layout/SCSS and TripLink member resolver/DTO, and applied Impeccable with a read-only source fallback when its context engine was unavailable. Delegated hero coverage/source audit and focused test implementation as explicitly requested. Preserved Pages Router, Apollo, MUI, existing navbar markup/content, brand dimensions, navigation order/routes, typography, active indicators, language selector, avatar/account controls, login and mobile navigation. No dependencies, API/schema, authorization or database changes.
- Exact frontend files changed: `libs/components/Top.tsx`, `libs/hooks/useNavbarSurface.ts` (new), `libs/components/homepage/HeaderFilter.tsx`, `libs/components/layout/LayoutBasic.tsx`, `libs/components/triplink/Profiles.tsx`, `libs/components/triplink/Community.tsx`, `libs/components/triplink/Workspace.tsx`, `pages/about/index.tsx`, `pages/help-center/index.tsx`, `scss/triplink.scss`, and `tests/navbar-surface.test.cjs` (new). Only this completion-record append changes the backend repository.
- Added explicit `data-triplink-nav-hero` markers to existing homepage, tour catalog, agents, agent profile, community, article detail, Help Center, About, authenticated workspace and desktop member-banner heroes. No-hero routes such as login and the existing title/gallery tour detail use glass by default. The separate existing admin topbar shares the same glass material without adding another public navbar. No unrelated section was redesigned.
- Shared IntersectionObserver watches a one-pixel viewport strip at the navbar lower edge. Synchronous initial geometry, route-scoped state, MutationObserver for conditional heroes, ResizeObserver/viewport resize, pageshow restoration and full cleanup handle direct/nested navigation, refreshed/restored positions and access/loading states. Queued observer work cannot update an unmounted route. A passive, requestAnimationFrame-throttled scroll listener is installed only when IntersectionObserver is unavailable. Repeated same-state observations do not change React state. CSS auto state uses existing hero markup before browser geometry is available.
- Clear mode has transparent background, zero blur, no border/shadow, and a restrained 24%-to-transparent readability gradient. Glass uses dark teal `rgba(7,48,55,.68)`, 18px backdrop blur with 160% saturation, a subtle highlight/border and soft shadow; backdrop-filter includes the WebKit prefix and an 86%-translucent fallback for unsupported blur. Material transitions last 350ms and are disabled for reduced motion. Controls use translucent fills. Fixed/sticky positioning and header dimensions are preserved (89px desktop/tablet, 81px below 600px). Hero backgrounds extend behind the navbar with measured-height offsets independently of surface state, avoiding transition layout shifts. Fixed an existing selector-specificity issue that made the white skip-link surface inherit white text; keyboard focus now has dark teal text.
- Validation passed: Yarn non-writing typecheck after implementation and final hook changes; focused non-fixing ESLint; full `yarn test` (74 passing, no failures/skips), including seven new observer/route/restoration/dynamic-hero/resize/fallback/SSR regression tests; focused final seven-test rerun; SCSS compilation into `/private/tmp`; frontend diff whitespace checks. Final `yarn build` passed, generating all 65 static pages, in a temporary source copy at `/private/tmp/triplink-navbar-build-20261012` so the running dev server's `.next` files were not replaced. Project package/configuration/lockfiles were unchanged. Yarn reported non-writable preferred cache/global-folder warnings but commands passed.
- Browser verification used explicitly user-approved Playwright after native Chrome screenshot/scroll failed with `noWindowsAvailable`. Isolated headless system Chrome tested 12 route cases at 1440, 1024, 768, 390 and 320px (60 cases): clear/glass state, actual hero overlap, unchanged header height, no horizontal overflow, scrolling upward, reachable scroll boundaries, refresh against the browser's actual restored position, client-side navigation, mobile drawer and reduced motion. Short invalid-ID pages that cannot scroll past their hero correctly remain clear. Separate isolated responses tested USER/AGENT/ADMIN menus at 1440/768/390px, ArrowDown/Escape and focus return, authenticated workspace heroes, admin glass, and populated agent/article nested-page transitions. Final checks confirmed readable skip-link focus, keyboard skip behavior, stable document geometry during the material transition, translucent deep-scroll background and resizing one mounted navbar across 1024/768/600/599/390/320/1440px. Reviewed desktop/mobile top/scrolled and drawer captures. Route-matrix page-error reports were empty. Evidence: `/private/tmp/triplink-navbar-captures/report.json`, `controls-report.json` and PNG captures; QA scripts live only in `/private/tmp`.
- Limits: verification used desktop Chrome with emulated responsive viewports; physical touch devices and Safari/Firefox were not exercised. Existing hero image shading and content remain intact. Role/menu, populated-detail and workspace/admin checks used mocked GraphQL responses, not live account mutations. Anonymous live list reads and invalid-ID detail routes avoided development view/counter writes. No fixtures, tokens/accounts, uploads, favorite/follow/chat mutations or saved Postman examples were created. Existing frontend/backend servers and the user's Chrome session were left running; isolated test browser processes closed.
- Suggested frontend commit: `style(nav): add universal hero-aware glass navigation`.
- Suggested backend documentation commit: `docs: record universal navbar implementation and validation`.
- Next proposed backend task, requiring separate approval: per-account shared-chat command rate limiting across tabs.


## 2026-10-13 — Complete authentication system upgrade

- Implemented the user-approved upgrade after the read-only audit, both AGENTS files/backend acceptance and Nestar references. Preserved existing NestJS/GraphQL/Apollo architecture and USER/AGENT/ADMIN business rules; no app rewrite, role migration or payment change.
- Added distinct typed access/refresh JWTs (15m/7d), fixed 30d refreshSessions, hashed credentials, atomic rotation, bounded same-operation lost-response recovery and unrelated-replay revocation. HTTP-only host-only persistent cookies, exact-origin CSRF/CORS, shared MongoDB auth rate buckets and configurable proxy trust enforce the new entry points.
- Added refresh/current logout/all logout, owned safe session listing and individual revocation. Protected HTTP/GraphQL/WebSocket activity verifies session/account status. Password changes revoke other existing sessions while retaining the current one.
- Frontend credentials are memory-only; bootstrap/activity restoration, single-flight refresh, versioned cross-tab synchronization, Web Locks and SharedWorker fallback coordinate cookie changes without idle polling. Apollo/upload requests retry explicit expiry once; account/form/permission failures are distinguished. Shared-chat drafts/history and Gemini conversation state survive same-session access renewal.
- Added translated active-session controls for all roles with localized dates, current-device marking, selected-session confirmations, pending locks and recovery. Impeccable fresh review scored its two requested fixes resolved. Documenter preserved the incumbent system; pre-existing global/local MUI theme drift was recorded without rewriting it.
- Exact backend/frontend files, deployment configuration and Postman endpoints/operations/Variables are recorded in [authentication.md](authentication.md), including the ignored local .env secret configuration with no values disclosed. Added additive auth index setup; no development/production data migration or index command was executed.
- Validation: 141 backend unit tests/16 suites, 203 API integration tests/16 suites, 17 batch tests/3 suites, 93 frontend tests; both typechecks, non-fixing lint, diff checks and GraphQL contracts (63 documents/15 fixtures/0 errors). Real disposable HTTP/WS/Mongo fixtures covered the auth lifecycle and existing feature regressions. An intermediate article ownership assertion failure was followed by passing isolated and full reruns; retained in the guide.
- Browser validation uses isolated Chrome and emulated mobile, disposable accounts/database and consistent test time; it does not establish Safari/Firefox/physical-device/load/production or live Gemini-provider acceptance. Existing user servers and development records were preserved; task-owned fixtures/servers are cleaned. No live Postman examples or Git commits were created.
- Suggested backend commit: `feat(auth): add rotating database-backed device sessions`. Suggested frontend commit: `feat(auth): add coordinated refresh and session management`.
- Next proposed backend task: choose production HTTPS origins/proxy topology and validate cookie/session behavior in the intended hosting environment before rollout; do not implement unapproved new features.


## 2026-10-13 — Unified authentication and account security implementation

Implemented optional-contact USER-only local signup, case-insensitive username enforcement, Argon2id with compatible bcrypt rehash, Google/Telegram/Kakao OIDC adapters, safe pending onboarding, explicit owned identity linking/unlinking, five-minute sensitive-operation reauthentication, optional verified recovery email, one-time recovery codes, password reset/session revocation and safe audit events. Integrated existing Next.js/Apollo runtime and account settings with English/Korean/Russian copy. No SMS or automatic merge. Existing member IDs, roles and business relationships are retained.

Validation: 230 API tests, 17 batch tests, 161 unit tests in the applied backend, 103 frontend tests and contract validation passed. Detailed file manifest, deployment steps and limitations: [account-security.md](account-security.md). Provider/SMTP credentials and final domain setup are pending; production dependency audit has one critical advisory among 32 inherited advisories. Implementation completion is not production/live-provider acceptance. The final session-list freshness fix passed five two-device regressions and the independent finish reviewer scored it resolved; temporary QA servers and the disposable fixture database were removed. No commit or destructive member migration was performed.


## 2026-10-14 — Local Google/Kakao authentication acceptance

- Genuine Google and Kakao signup and repeat login passed on frontend localhost:3000 and backend localhost:3007. The user completed provider authentication/consent and username onboarding. Browser and read-only MongoDB checks confirmed USER-only creation, no generated passwords, stable member/profile/provider identity across repeat login, unique records and hashed refresh sessions. Real Kakao page reload rotated its refresh hash without moving that session's fixed absolute deadline; browser logout revoked both providers' current sessions. Authorized live accounts were retained.
- Fixed the ignored local .env configuration: enabled the existing GOOGLE_ENABLED/KAKAO_ENABLED flags, explicitly kept TELEGRAM_ENABLED=false, and renamed the user-confirmed Kakao REST key setting to KAKAO_REST_API_KEY without changing its value. No credentials were disclosed, console settings changed, Telegram OAuth flow exercised or production infrastructure modified. The user restarted the existing backend; existing servers were not stopped by the agent.
- Frontend changes: libs/components/triplink/Session.tsx preserves a validated protected-route return destination; tests/security-auth.test.cjs covers that behavior, role restrictions and both enabled provider buttons, and corrects a test-hook name. Backend changes: apps/trip-link/test/refresh-session.e2e-spec.ts anchors its controlled clock to stored issuance, removing a one-second timing race; new apps/trip-link/test/local-provider.e2e-spec.ts adds eighteen scoped provider/session/linkage/duplicate/state/lifetime cases. No backend runtime API/schema or dependency changed. Existing uncommitted work was preserved.
- Scoped validation passed: 99 frontend tests, 44 backend unit tests and 62 API integration tests (205 distinct tests); frontend/backend non-writing typechecks, focused non-fixing lint, both diff checks and GraphQL validation (63 documents/15 fixtures/zero errors). Final Yarn build passed in an isolated temporary source copy with 74 generated static pages; existing page-data size warnings remain. The initial sandboxed integration attempt was DNS-blocked, the existing refresh test exposed the fixed clock race, and new test expectation/rate-bucket issues were corrected before their passing final run. No application rate limit or validation was weakened.
- Provider exchange in automated API tests is mocked; unit token validation uses offline signed RSA tokens/local JWKS. Genuine browser login evidence is separate. Real linking/unlinking of the user's identities, manual username/password browser signup, SMTP, Telegram, whole-backend/batch acceptance, production hosting/load/security audit and live Postman examples were not claimed. Fixture writes/cleanup used exact-name-guarded disposable databases; development records were not altered to simulate failures and no development database was dropped/reset.
- Complete ten-part report, commands, exact changed-file list, console guidance and production limitations: [frontend local authentication verification](../../tripLInk-next/docs/local-auth-verification.md). This supersedes earlier "no live provider acceptance" statements only for Google/Kakao localhost signup/login, not production or other providers.
- Suggested commits (not created): backend `test(auth): verify local social flows and stabilize refresh expiry checks`; frontend `fix(auth): preserve protected login destinations and cover local providers`.
- Next backend validation suggestion: separately exercise genuine provider linking/unlinking with a dedicated authorized test member, then validate the selected HTTPS hosting/cookie topology before production rollout. Keep Telegram disabled until its own configuration phase.


## 2026-10-14 — Public browsing memory and scroll restoration

- Implemented the user's approved incremental plan in `tripLInk-next`, after both AGENTS files, backend acceptance and Nestar navigation/component inspection. Preserved Next.js 14 Pages Router, existing routes/design/animations, Apollo/GraphQL and URL-driven tour filters. No dependencies, backend runtime API/schema, database or authorization changes. Only this documentation append changes the backend repository.
- One persistent provider coordinates genuine history-entry identity (merged into Next history fields), in-memory state and versioned tab-scoped sessionStorage (50 entries, 30-minute expiry). Public homepage/tour/agent/community listings and their detail returns restore item/section viewport offsets, with clamped coordinates as fallback. Home/logo restore a valid public homepage chain; repeated homepage clicks scroll top. Unrelated private/help/about routes end explicit context. Detail links use Back when the saved source is immediately previous, otherwise restore the source URL, retaining existing fallback and translated homepage labels.
- Preserved homepage inputs/season, hero/carousel positions and explicit pause choices, tour gallery image identity, agent search/page and community category/page. Public community cached results remain visible while refreshing; admin/owner policies and detail freshness remain intact. Reload and back-forward-cache scroll remain native; fresh visits/new tabs ignore old contexts. No API payloads, account data or credentials are persisted by browsing memory.
- Query/layout readiness, scoped mutation/resize/image/font signals and client layout effects drive bounded restoration; no fixed-delay trigger or polling loop. Five-second maximum, missing-item/error fallback, responsive navbar offsets, input/navigation cancellation and Strict Mode cleanup are covered. Fixed an existing anonymous readiness race discovered in browser QA: local session identity clears immediately, Apollo cache cleanup finishes before anonymous queries start, and a newer sign-in wins over stale cleanup.
- Exact frontend file manifest and full A–J root-cause/strategy/behavior/check/limitation/manual-testing report: [browsing-memory.md](../../tripLInk-next/docs/browsing-memory.md). New core files: `libs/triplink/browsingMemoryStore.ts`, `libs/triplink/BrowsingMemoryProvider.tsx`; integration: `pages/_app.tsx`, `libs/components/Top.tsx`, homepage `HeaderFilter.tsx`, `HomeSearchForm.tsx`, `HomeSections.tsx`, `HomeArticles.tsx`, `IntroGallery.tsx`, `IntroCircularCarousel.tsx`, `IntroMedia.tsx`, triplink `Common.tsx`, `TourSearch.tsx`, `Tours.tsx`, `Profiles.tsx`, `Community.tsx`, `TourDetail.tsx`, `libs/auth/index.ts`, all three `public/locales/{en,kr,ru}/common.json`. New tests: `tests/navigation-memory.test.cjs`, `tests/auth-public-readiness.test.cjs`, `tests/helpers/browsing-memory.cjs`. Updated existing harnesses: `agents-directory`, `article-editor`, `community-cards`, `community-detail`, `home-agents`, `home-featured`, `home-rated`, `profile-connections`, `tour-card-gallery` `.test.cjs` files. Added frontend report; package/configuration/lockfiles unchanged.
- Executed validation passed: Yarn typecheck after phases/final changes, focused non-fixing lint with zero errors/warnings, focused behavior tests, full `yarn test` (126 passing, zero failures/skips), isolated production `yarn build` (74 generated static pages), frontend/backend diff checks. Actual provider/store and rendered agent directory verify first-return query variables, independent entries, expiry/storage failures, reload namespace loss, locale Back, async readiness, fallback, manual cancellation, responsive changes and cleanup. Separate auth regression protects asynchronous clearStore/login concurrency.
- User explicitly authorized installed Playwright after native visible-Chrome click/scroll failures. Isolated system Chrome passed 39 main and 2 edge cases: Back/Forward/Home/logo/explicit return/repeat Home at 1440/1280/768/390px, desktop-to-mobile, delayed cold homepage after detail reload, search/hero pause/Swiper/circular state, catalog URL filters/page/gallery, agent search/page, community page, repeated items, independent tabs, anonymous/authenticated USER, wheel interruption, default-locale Back and partial hero. Maximum measured anchor drift 0.078125px; no page errors or horizontal overflow; desktop/mobile captures reviewed. Final evidence: `/private/tmp/triplink-scroll-captures/report.json`, `edge-report.json` and PNGs; script `/private/tmp/triplink-scroll-qa.cjs`; test/build logs `/private/tmp/triplink-browsing-tests.log`, `/private/tmp/triplink-scroll-build.log`.
- Limits: browser data/auth/chat were mocked with GraphQL mutation rejection, not live backend/provider acceptance. Safari/Firefox, physical devices, real network/production and a new whole-backend/Postman pass were not performed. The existing MUI date-picker hydration class warning and inherited page-data/cache/config warnings remain outside scope. Exact item restoration can fall back when content disappears/layout fundamentally changes or the deadline expires. Existing user servers and development records/counters were preserved; test browser processes closed. No Git commit was made.
- Suggested frontend commit: `feat(navigation): preserve browsing state and scroll restoration`.
- Suggested backend documentation commit: `docs: record browsing memory implementation and verification`.
- Next proposed backend task, requiring separate scope approval: validate the intended production HTTPS origins/proxy/cookie-session topology before rollout.


## 2026-10-14 — Unified homepage restoration correction

- Completed the user's explicitly approved incremental correction after reading both AGENTS files/backend acceptance, inspecting the current shared provider/store, homepage/card/navbar/detail navigation, all scroll calls, Nestar references and the installed Next.js router lifecycle. Kept the existing manager and Pages Router/Apollo/GraphQL architecture. No new dependency, UI redesign, backend runtime API/schema, authentication or development-data change.
- Reproduced section-link capture selecting a previously visible Best Rated card instead of Agents and the five-second deadline overwriting item-relative positioning with older pixels. An additional baseline-provider regression reproduced an older rejected Home request clearing a newer Logo intent to the same homepage. Immediate click capture now survives layout/scroll changes before route start; snapshots match origin/destination/locale, section links cannot inherit another section's card, and item lookup is scoped to its saved section.
- The existing coordinator now consistently applies original item -> compatible saved pixels -> original section -> normal positioning, including at the bounded deadline. Loading content in/above the correct target must settle; existing mutation/resize/image/font signals drive corrections. Navigation generations, per-return request identities and local cleanup prevent stale callbacks/rejections from cancelling newer work. Existing manual-input cancellation, history identities, tab persistence, expiry, UI controls and normal direct/modified/unrelated navigation remain intact.
- Exact frontend files changed: `libs/triplink/browsingMemoryStore.ts`, `libs/triplink/BrowsingMemoryProvider.tsx`, `tests/navigation-memory.test.cjs`, and `docs/browsing-memory.md`. Only this append changes the backend repository. A separate `_app.tsx` SCSS-import suppression edit appeared during the task and was preserved without alteration. No package/configuration/lockfile or homepage/card/CSS source was modified by this correction.
- Validation passed: Yarn non-writing typechecks after source phases/final identity changes, focused non-fixing ESLint with zero errors/warnings, final full `yarn test` (133 tests passed, zero failures/skips), including 27 navigation tests, and frontend/backend documentation diff whitespace checks. The read-only baseline diagnostics failed as expected before correction and the corrected regressions passed.
- Final isolated system Chrome passed 74 homepage/navigation checks at 1440/390px and 39 existing browsing-regression checks at 1440/1280/768/390px. Covered Featured/Best Rated/Agents/Top/Articles, exact clicked-card offsets, browser Back/Forward, Home/logo/detail Back, successive sections, All agents links, cold delayed Agents after detail reload, manual wheel cancellation, independent tabs, fresh/unrelated visits, remembered forms/carousels, catalog/gallery/list controls and an authenticated USER fixture. Events retain their actual external-new-tab behavior: mocked official-site popups leave the opener's position and season unchanged. Desktop/mobile Agents captures were inspected; no page errors or tested overflow occurred.
- Evidence and full ten-part report: [browsing memory correction](../../tripLInk-next/docs/browsing-memory.md#k-unified-homepage-restoration-correction--2026-10-14). Browser scripts/captures/reports: `/private/tmp/triplink-unified-scroll-qa.cjs`, `/private/tmp/triplink-unified-scroll-captures/`, `/private/tmp/triplink-unified-scroll-regression-qa.cjs`, `/private/tmp/triplink-unified-scroll-regression-captures/`. Responses were mocked and GraphQL mutations rejected; no development views/accounts/records/counters were changed. The sandbox blocked the first Chrome launch; approved isolated execution outside it passed. Existing user servers/browser session were preserved, task browser processes closed, and no Git commit was made.
- Limits: the exact user's live-session failure was not independently reproduced before modification; the confirmed failure mechanisms and resulting fixture routes were tested. Physical devices, Safari/Firefox, real network/backend/provider/Postman acceptance and a production build were not claimed. Missing content/changed viewport/deadline may require fallback; earlier miscaptured snapshots cannot recover a lost origin, while new navigation records the correct one without clearing working state globally.
- Suggested frontend commit: `fix(navigation): preserve the latest homepage origin during restoration`.
- Suggested backend documentation commit: `docs: record unified homepage restoration correction`.
- Next proposed backend task, requiring separate scope approval: validate the intended production HTTPS origins/proxy/cookie-session topology before rollout.


## 2026-10-14 — Uzbek interface localization

- Implemented the user's full Uzbek localization request using the existing next-i18next common namespace and Next.js Pages Router. Added `uz` / O‘zbekcha (Latin script), retaining `en`, inherited Korean route code `kr`, and `ru`, with English as default/fallback. The Uzbek dictionary has 1,043 keys, covering every English key and extra Russian plural forms. Existing English/Korean/Russian values are preserved; additions include previously uncovered controls, errors, calendar/pagination accessibility and seven prior Korean gaps.
- Locale changes preserve route/query/hash and scroll behavior, use the existing Next locale cookie and routing, and restore the preference before SSR on root visits and fixed account callback paths. Browsing history accepts Uzbek and copies current-page controls/anchors during locale changes without mixing language-specific explicit return chains. Document language is `uz` (Korean maps to `ko`); supported metadata, dates, calendars and USD pricing are localized. No currency conversion, second localization library, dependency installation, member preference field, database migration, user-content translation or new feature was added.
- The AI input has an optional validated `locale` (`en`, `kr`, `ru`, `uz`); existing callers remain valid. The current provider receives fixed language guidance, including Uzbek Latin and respect for explicit user language requests. Uzbek retrieval keywords extend the existing bounded search; user text/history are not overwritten. Nestar has no matching AI implementation. Exact backend code files: `apps/trip-link/src/libs/dto/ai/ai-chat.input.ts`, `apps/trip-link/src/components/ai/ai.service.ts`, `ai.service.spec.ts`, `gemini.provider.ts`, and `gemini.provider.spec.ts` in that AI directory.
- Validation passed: frontend Yarn typechecks, focused non-fixing lint, full 143-test run (zero failures/skips), dictionary audit (zero missing/empty/interpolation/Cyrillic/unexpected-English errors), 63 GraphQL documents and 16 Variables fixtures (zero errors). Backend non-writing typecheck, focused non-fixing lint and all 26 focused AI unit tests passed after formatting. Provider calls in tests are mocked, not real Gemini acceptance. No MongoDB integration or live Postman requests were run for this change.
- A separately started temporary frontend passed 88 SSR checks (22 pages x four locales) and three cookie-preference redirects. Its requested /private/tmp build-directory override was ignored by Next; shared .next webpack cache warnings were observed and the existing cache was left intact. The task-owned port-3011 server was stopped afterward. Native Chrome review checked Uzbek desktop and emulated 393x852 homepage copy and layout. Live authenticated browser validation on port 3011 was limited by the existing backend origin allowlist, which was preserved. The already recorded MUI picker hydration class warning remains; native UI click limitations prevented a complete interactive browser matrix. Existing user frontend/backend servers were not stopped; development records/counters were not intentionally changed.
- Exact frontend file manifest, coverage/glossary, audit, manual verification steps, API Postman operation/Variables and remaining limits: [Uzbek localization report](../../tripLInk-next/docs/uzbek-localization.md). Emails remain the existing English-only templates because there is no multilingual email infrastructure to extend; original tours/articles/biographies/comments/messages are preserved. Notifications and other absent features were not invented.
- Suggested frontend commit: `feat(i18n): add complete Uzbek interface support`.
- Suggested backend commit: `feat(ai): support Uzbek locale context and retrieval`.
- Next proposed backend task, requiring separate scope approval: verify production HTTPS origins and cookie-session topology, followed by live provider acceptance on the configured deployment origin.


## 2026-10-15 — Help Center content publication

- Implemented the user's approved content-only plan in the existing development/demo Help Center. Created 28 English FAQs (four per topic) and four English notices through the current authorized Admin session at `/_admin/cs/faq` and `/_admin/cs/notice`. Used the existing `createHelpEntry` and `updateHelpEntry` workflow: HOLD draft creation, exact saved-content/category checks through the Edit form, then ACTIVE publication. No credentials were requested, extracted or disclosed, and no direct database write, schema/API/service/frontend/dependency/localization change or Git commit was made.
- Published 25 FAQs and all four notices. Retained three HOLD drafts: “How can I become a travel agent?” (no public enrollment procedure), “How can I report inappropriate content?” (no member-facing reporting workflow), and “How can I get additional help?” (no confirmed dedicated support channel). All three were re-opened to verify their full saved content and Draft status; anonymous API and browser searches confirmed they remain hidden.
- Created FAQ coverage: Tours 4, Bookings 4, Payments 4, Accounts 4, Agents 4, Community 4 and Other 4. Published coverage: 4/4/4/4/3/3/3 respectively. Preserved supplied question order through sequential creation; used existing createdAt/_id ascending FAQ sorting and descending notice sorting. Notice order is Account and Login Options, Discover Tours and Travel Agents, Explore the TripLink Help Center, then Welcome to TripLink. Public dates display October 15, 2026 and are derived from actual stored creation timestamps; no publication-date or manual-order field was invented.
- Content uses verified booking eligibility and simulated payment behavior. Recovery guidance qualifies email verification/delivery requirements and includes saved recovery codes. Provider names were omitted as specified in the approved plan. The model has single-language title/content fields, so English authored content is preserved on the English, Korean (`kr`), Russian and Uzbek (`uz`, Latin-script interface) routes. No translations were overwritten or added to database records.
- Duplicate audit: both Admin lists were empty before creation; no existing records were edited or deleted and zero duplicates were skipped. The final public inventory has 29 unique IDs and 29 unique normalized titles. Published IDs are recorded below; draft IDs are not exposed by the Admin editor and were not collected through credential extraction. Drafts were verified by exact question/topic/content/status through the existing Admin system.
- Anonymous read-only GraphQL checks passed: 25 FAQ/4 notice totals; all seven topic filters; page sizes 12/12/1 with stable ordering and no overlap; all 29 full-detail reads matching list text and timestamps; case-insensitive question search, answer search, literal/no-result search and notice search; all three held titles absent from public search. No business mutations were run for verification. Local network checks initially hit sandbox restrictions and passed with approved network access. Evidence: `/private/tmp/triplink-help-center-public.json`, `/private/tmp/triplink-help-center-public-qa.py` and `/private/tmp/triplink-help-center-public-qa.json` (local temporary artifacts, not Postman examples).
- Incognito Chrome acceptance passed: anonymous access, FAQ accordion text, all seven category controls, three-page navigation, question/answer search, held-draft empty states, notice ordering/date display, all four complete notice dialogs and notice search. Both FAQ and Notice tabs were checked on all eight en/kr/ru/uz routes with English authored content visible. The notice layout was visually inspected. Native capture/navigation failures were worked around with a fresh window/current state; no working frontend functionality was modified. Existing Admin console aria-hidden/focus warnings and a cancelled route-load message were observed. This is focused content acceptance, not a complete accessibility/mobile/cross-browser/production audit. No code tests or typecheck were run because no implementation/configuration changed, as the approved plan specified. Existing servers and development business records were not used as rejection fixtures.
- Only this completion-log append changes a repository file. Suggested backend documentation commit: `docs: record Help Center content publication`. No frontend commit is suggested because frontend files were unchanged. Next proposed backend task: confirm real agent-enrollment, content-reporting and additional-support procedures before separately approving publication of the three held FAQs.

### Verified published record IDs

| Kind/topic | Title | ID |
| --- | --- | --- |
| FAQ/TOURS | What is TripLink? | `6acffa2cb95e6899f1215551` |
| FAQ/TOURS | How can I find tours on TripLink? | `6acffae9b95e6899f1215568` |
| FAQ/TOURS | Where can I find detailed information about a tour? | `6acffb4bb95e6899f121556f` |
| FAQ/TOURS | How can I find tours that match my interests? | `6acffb93b95e6899f121557d` |
| FAQ/BOOKINGS | How can I book a tour on TripLink? | `6acffbbfb95e6899f1215587` |
| FAQ/BOOKINGS | Where can I view my bookings? | `6acffbe4b95e6899f1215591` |
| FAQ/BOOKINGS | Can I change my booking details? | `6acffc00b95e6899f121559b` |
| FAQ/BOOKINGS | How can I cancel a booking? | `6acffc44b95e6899f12155a5` |
| FAQ/PAYMENTS | What payment methods does TripLink support? | `6acffc52b95e6899f12155af` |
| FAQ/PAYMENTS | Is payment required when booking a tour? | `6acffc6cb95e6899f12155b9` |
| FAQ/PAYMENTS | Where can I check my payment status? | `6acffc7eb95e6899f12155c3` |
| FAQ/PAYMENTS | What should I do if a payment fails? | `6acffc81b95e6899f12155cd` |
| FAQ/ACCOUNTS | How do I create a TripLink account? | `6acffc85b95e6899f12155d7` |
| FAQ/ACCOUNTS | How can I log in to TripLink? | `6acffc88b95e6899f12155e1` |
| FAQ/ACCOUNTS | What should I do if I forget my password? | `6acffc8fb95e6899f12155eb` |
| FAQ/ACCOUNTS | How can I update my profile information? | `6acffc93b95e6899f12155f5` |
| FAQ/AGENTS | Who are the travel agents on TripLink? | `6acffc96b95e6899f12155ff` |
| FAQ/AGENTS | How can I find a travel agent? | `6acffc9ab95e6899f1215609` |
| FAQ/AGENTS | How can I contact a travel agent? | `6acffca2b95e6899f1215613` |
| FAQ/COMMUNITY | What is the TripLink Community? | `6acffca8b95e6899f1215627` |
| FAQ/COMMUNITY | How can I share my travel experiences? | `6acffcabb95e6899f1215631` |
| FAQ/COMMUNITY | Can I interact with other members? | `6acffcb4b95e6899f121563b` |
| FAQ/OTHER | Is TripLink free to use? | `6acffcbab95e6899f121564f` |
| FAQ/OTHER | Which languages does TripLink support? | `6acffcbeb95e6899f1215659` |
| FAQ/OTHER | Where can I find travel articles and events? | `6acffcc7b95e6899f1215663` |
| NOTICE | TripLink Account and Login Options | `6acffe19b95e6899f12157b7` |
| NOTICE | Discover Tours and Travel Agents | `6acffe13b95e6899f12157a6` |
| NOTICE | Explore the TripLink Help Center | `6acffe0eb95e6899f1215795` |
| NOTICE | Welcome to TripLink | `6acffe06b95e6899f1215784` |

## 2026-10-15 — Featured Tours FlexCarousel

- Replaced the Featured Tours photo Swiper with the user-supplied React Bits JavaScript FlexCarousel and OGL 1.0.11. Retained the ten local destination photos, translated labels, existing `home:featured-slide` browsing-memory key and surrounding heading, illustration, tour cards and GraphQL queries. Uses the supplied liquid preset, rise introduction, click-to-focus, captions and drag/keyboard looping; autoplay remains off as in the supplied usage. Horizontal wheel input operates the gallery while vertical wheel input scrolls the page.
- Added SSR/no-WebGL photo buttons with keyboard navigation and image fallback. WebGL context loss restores that strip. Reduced motion skips the introduction and uses immediate selection/focus updates. Rendering stops while hidden/offscreen; unmount releases frame callbacks, listeners, observers, textures, geometry, shader programs, framebuffer and context. Canvas content is decorative to assistive technology; translated region labeling and focused live announcements expose the selected destination.
- Exact frontend files: `libs/components/homepage/IntroGallery.tsx`, new `libs/components/homepage/FlexCarousel.jsx` and `FlexCarousel.d.ts`, new `scss/_flex-carousel.scss`, `scss/triplink.scss`, `package.json`, `yarn.lock` and `tests/home-featured.test.cjs`. Global SCSS imports preserve the Pages Router stylesheet workflow; the supplied JavaScript implementation has a typed public interface. The dependency/lockfile change adds only OGL. Removed obsolete gallery Swiper styling and tests; retained the existing tour-card query/layout/links/pricing regression test. Other carousels and Swiper consumers remain intact. No API, schema, security, business mutation or localization dictionary changes.
- Validation passed: baseline, dependency-phase and integration-phase Yarn non-writing typechecks; scoped non-fixing ESLint with zero errors/warnings; `git diff --check`; full `yarn test` (140 passed, zero failures/skips). New focused checks exercise translated local images, saved-index restoration, looping keyboard navigation, click selection, one-time image fallback, reduced-motion WebGL selection/focus, visibility pauses, vertical-wheel pass-through, context-loss fallback and resource cleanup. GPU calls are mocked in these lifecycle tests; actual shader output was checked in Chrome.
- Native Chrome acceptance at `http://localhost:3000/` checked desktop liquid rendering, readable captions/counter, keyboard selection, Enter/Escape focus expansion, and emulated iPhone 16 393x852 layout plus drag changing the active destination. Existing MUI InputAdornment date-picker hydration warning remains. Physical-device touch, all browsers/locales, production build and GPU-driver stress testing were not run. Native Chrome capture became blank during the optional route-return check, so browser return acceptance is limited; component restoration and the existing navigation-memory suite pass. Existing user servers were left running and no application data was mutated.
- Suggested frontend commit: `feat(home): replace featured photo Swiper with FlexCarousel`.
- Suggested backend documentation commit: `docs: record Featured Tours FlexCarousel integration`.
- Next proposed backend task, requiring separate scope approval: confirm real agent-enrollment, content-reporting and additional-support procedures before publishing the held Help Center FAQs.

## 2026-10-15 — Featured tour cards use the previous Swiper

- Applied the user's screenshot-specific request only to the Featured Tours card section below the photo gallery. Reused the previous centered Swiper 8 composition: 58% desktop slides with smaller neighboring cards, 72% tablet and 86% phone slides, looping, drag and keyboard navigation, 650 ms transitions and five-second autoplay. Added previous/next and persistent pause controls. Autoplay pauses during focus, pointer hover, drag, hidden/offscreen states and reduced motion; a single result stays static and two results use rewind without loop clones.
- Reused the existing `HomeTourCard`, public `TOURS` query, featured filter, order and six-result limit. Titles, prices/discounts, image fallback, reviews, metadata, descriptions, agent names, detail links and independent save controls are preserved. Removed the mixed-width grid and first-three image-overlay layout for these cards; uniform cards keep their text below the image. The photo FlexCarousel, section introduction, all other homepage sections, API/schema/data, translations, package manifest and lockfile were unchanged.
- Exact frontend files: `libs/components/homepage/HomeSections.tsx`, new `libs/components/homepage/FeaturedTourSwiper.tsx`, `scss/triplink.scss`, `tests/home-featured.test.cjs`, new `tests/home-featured-swiper.test.cjs`, and one import-mock addition each in `tests/home-rated.test.cjs` and `tests/home-agents.test.cjs`. References inspected: previous TripLink IntroGallery from commit `2dcb8a2` and Nestar `PopularProperties.tsx`; no architectural or dependency migration.
- Validation passed: phase and final non-writing Yarn typechecks; scoped non-fixing ESLint with zero errors/warnings; `git diff --check`; 15 focused homepage tests; full `yarn test` (141 passed, zero failures/skips). The new test uses the installed Swiper with fake time and JSDOM geometry to verify actual five-second advancement, loop boundaries, keyboard/buttons, pointer/focus/hidden/offscreen/manual pauses, reduced motion, single/two-tour handling and cleanup. Existing component tests retain query/card/favorite/error behavior and unchanged rated/agent outputs.
- Native Chrome fresh reads show the Featured Tours card carousel, controls and actual tour links under the retained photo FlexCarousel. Full desktop/mobile visual acceptance was limited by native control failures (`user changed application`, delayed captures and `noWindowsAvailable`); no physical-device or production-build validation was performed. Existing servers were left running; no application data or business mutation was used for verification.
- Suggested frontend commit: `feat(home): use centered Swiper for featured tour cards`.
- Suggested backend documentation commit: `docs: record featured tour card Swiper change`.
- Next proposed backend task, under separate approval: confirm the procedures behind the three held Help Center FAQs.

## 2026-10-15 — Approved frontend/backend source cleanup

### Approval and scope

- Completed the requested read-only audit first, presented exact deletion/code/dependency candidates, then received explicit user approval (`yes`) before Stage 2. Every entire-file deletion below was included in that approved list. No additional existing repository file was deleted.
- Preserved the pre-existing 11-line Featured tour cards completion-log addition byte for byte before appending this entry. No Git commit or push was created.
- Preserved architecture, GraphQL documents/operation bodies, HTTP/WebSocket contracts, roles, business rules, auth providers/session/security logic, all schemas/indexes, assets/uploads, locale dictionaries, routes/redirects, navigation memory, active visual effects, and operational scripts/logging. No API/schema migration or development-data cleanup was performed.

### Exact file deletions and evidence

| Repository | Deleted file | Evidence | Risk |
| --- | --- | --- | --- |
| Frontend | `libs/components/common/FiberContainer.tsx` | Unreachable legacy 3D gallery; no route or loader mounts it. | Low |
| Frontend | `libs/components/common/ScrollControls.tsx` | Only consumed by the deleted unreachable 3D gallery; unrelated to active browsing-memory restoration. | Low |
| Frontend | `libs/components/layout/LayoutFull.tsx` | No page/component/test/dynamic consumer. Active layouts retain their own Swiper CSS imports. | Low |
| Frontend | `libs/config.ts` | Unused API-origin constant; no importer/loader. Active endpoint configuration is preserved. | Low |
| Frontend | `libs/types/customJwtPayload.ts` | Unused type-only legacy JWT interface; current token helpers and member types remain. | Low |
| Frontend | `scss/MaterialTheme/styled.ts` | No consumers of its six exported styled components; active theme files are preserved. | Low |
| Frontend | `scss/mobile/general.scss` | Empty, zero-byte and unimported stylesheet. | Low |
| Backend | `apps/trip-link/src/libs/types/common.ts` | Unreferenced T interface only; no runtime registration or public contract. | Low |

Reference checks covered literal imports/re-exports/dynamic imports, string references, Pages Router entry points, tests/scripts/configuration, Sass imports and Nest module/provider registration. Nestar references were inspected; the 3D pair and styled-component file match the inherited Nestar implementation. No configured external consumer of these internal source files was found. Public endpoints and uncertain assets were preserved.

### Exact modified-file manifest

Frontend:

- `apollo/admin/triplink.ts`
- `apollo/store.ts`
- `apollo/user/triplink.ts`
- `libs/components/homepage/IntroMedia.tsx`
- `libs/components/triplink/Bookings.tsx`
- `libs/components/triplink/Common.tsx`
- `libs/components/triplink/Community.tsx`
- `libs/components/triplink/Members.tsx`
- `libs/components/triplink/Reviews.tsx`
- `libs/components/triplink/Tours.tsx`
- `package.json`
- `pages/_app.tsx`
- `yarn.lock`

Backend:

- `docs/COMPLETED_TASKS.md`
- `package-lock.json`
- `package.json`

### Code removed

- Removed 15 unused import bindings in retained frontend files: 11 domain types from `apollo/admin/triplink.ts`; `Role`/`MemberStatus` from `apollo/user/triplink.ts`; `Box` from `Common.tsx`; `Frame` from `Community.tsx`.
- Removed unused local bindings in `BookingsPanel`, `Frame`, `SavedTours`, `ReviewsPanel`, `TourList` and `_app.tsx`; retained translation-hook calls and theme-state initialization to preserve behavior.
- Removed unused `themeVar` and the unconsumed `IntroSlider`/`introductionPhotos` implementation with its exclusive imports. Preserved `IntroVideo`, active galleries/carousels and all translation keys/media.
- No active duplicate implementation was consolidated, no nonempty stylesheet was pruned, and no auth compatibility wrapper/parameter was removed.

### Dependency changes

- Frontend `dependencies` removed (36): `@apollo/react-components`, `@cahil/utils`, `@mui/lab`, `@mui/styles`, `@pmndrs/branding`, `@react-three/drei`, `@react-three/fiber`, `@toast-ui/editor-plugin-color-syntax`, `@toast-ui/editor-plugin-table-merged-cell`, `@toast-ui/react-editor`, `@types/three`, `animate.css`, `assert`, `axios`, `browser-image-compression`, `chart.js`, `js-cookie`, `jwt-decode`, `material-ui-pickers`, `material-ui-popup-state`, `next-images`, `notistack`, `nouislider-react`, `numeral`, `phosphor-react`, `react-cookie`, `react-moment`, `react-scrollable-feed`, `react-slick`, `react-spring`, `react-tree`, `slick-carousel`, `sweetalert2`, `three`, `valtio`, `view`.
- Frontend `devDependencies` removed (7): `@types/assert`, `@types/axios`, `@types/js-cookie`, `@types/numeral`, `@types/react-beautiful-dnd`, `@types/react-icons`, `@types/react-slick`.
- Backend `dependencies` removed (2): `@nestjs/axios`, `moment`.

- Frontend direct dependency declarations: 97 -> 54 (runtime 77 -> 41; development 20 -> 13). Backend: 53 -> 51 (runtime 28 -> 26; development 25 unchanged). Total direct declarations removed: 45.
- Yarn regenerated `yarn.lock`; npm regenerated the existing backend `package-lock.json`. No package-manager change, dependency addition or retained direct-version change. Frontend lock entries: 2,080 -> 1,836 (244 fewer); no retained selector version change or newly introduced tarball. Backend lock removed seven installed package entries with no added entries or retained-version changes.
- Intentionally preserved the proposed `styled-components` and `@types/styled-components` removals because the retained Babel plugin declares the runtime package as a peer. Also preserved all manual-review items, including `react-scripts` (currently supplies undeclared JSDOM to 23 tests), Babel tooling, Sass loader, Telegram wrapper, date-picker/editor/framework peers, backend Socket.IO adapter, reserved schemas/enums, uncertain media and nonempty legacy SCSS. Installed peer warnings remain; no unrelated dependency modernization was attempted.
- Frontend installation first attempted offline and found a missing cached ProseMirror archive; approved network access completed installation. The final clean, empty-node_modules verification used `yarn install --frozen-lockfile --offline --ignore-scripts --non-interactive`. Install lifecycle scripts were suppressed. Backend npm install synchronized the pruned installation with scripts/audit disabled.

### Validation actually performed

| Check | Result |
| --- | --- |
| Frontend phase/final `yarn typecheck` | Passed |
| Frontend `yarn -s tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters` | Passed |
| Frontend uncached, non-fixing ESLint over pages/libs/apollo/theme/config/middleware | 0 errors, 2 pre-existing anonymous-default-export theme warnings; baseline was 4 errors/8 warnings |
| Frontend `yarn test` | 141 passed, zero failures/skips; also 141 passed after the separate frozen clean install |
| Frontend `yarn validate:contracts` | 63 documents and 16 variable fixtures, zero errors |
| Frontend `yarn audit:i18n` | Passed; four dictionaries preserved |
| Backend `./node_modules/.bin/tsc --noEmit --incremental false` | Passed |
| Backend `./node_modules/.bin/eslint 'apps/**/*.ts'` | Passed, no fixes |
| Backend `./node_modules/.bin/jest --runInBand --no-cache --silent` | All 164 tests / 18 suites passed, including uploads |
| API `node -r dotenv/config ./node_modules/jest/bin/jest.js --config apps/trip-link/test/jest-e2e.json --runInBand --no-cache --silent` | All 248 tests / 18 suites passed |
| Batch equivalent with `apps/batch/test/jest-e2e.json` | All 17 tests / 3 suites passed |
| Frontend `NEXT_TELEMETRY_DISABLED=1 yarn build` | Passed after the frozen clean install; all 98 static pages generated |
| Backend `nest build trip-link` and `nest build batch` | Both Webpack builds passed |
| Git diff whitespace and approved-file checks | Passed |

- Tests total 570 passing: 141 frontend + 164 unit + 248 API + 17 batch. No configured backend suite was excluded in Stage 2. Expected rejection, injected rollback and oversized-WebSocket error logs accompanied passing assertions.
- Integration suites used their guarded uniquely named disposable databases, performed their exact-name cleanup and closed task-owned applications/clients. Existing development members, counters, uploads and business records were not used as fixtures. Real Google/Kakao/Telegram provider exchanges, SMTP delivery, Gemini provider traffic and saved live Postman examples were not performed; provider/SMTP/AI paths use the existing mocks where configured.
- Production builds ran in temporary source snapshots to avoid overwriting the running development build directories. The frontend snapshot had a fresh independent dependency installation; the backend snapshot used the synchronized backend installation. No build output or generated source file was added to either repository.
- Read-only production HTTP smoke checks on task-owned 127.0.0.1:3017 verified homepage, tours/detail, agents, community, Help Center, join/recovery, member/admin shells, Korean/Russian/Uzbek routes, legacy property/help/admin redirects and the intentionally unsupported inquiry 404. An initial expectation for `/uz/` was corrected: its existing canonical redirect is 308 to `/uz`, which returned 200 with Uzbek markup; this required no code change.
- Native Chrome verified the production homepage shell/media/navigation and navigation to the rendered tour filter controls. The temporary origin is not allowlisted by the existing backend, so session restoration reported an error and live query data remained loading; full browser role/data acceptance is not claimed. Automated component and API suites cover the protected flows. The task-owned browser tab and production server were closed.

### Measurements, preserved uncertainties and remaining limits

- Exactly eight approved files deleted (seven frontend, one backend), totaling 17,217 source bytes. Frontend TypeScript file count: 112 -> 106; backend: 179 -> 178. No media/translation/database file was removed. These counts do not establish runtime performance gains.
- After-only frontend production build: 28.11 seconds reported by Yarn; homepage First Load JS 503 kB; shared First Load JS 257 kB. No comparable before-cleanup production build was collected, so no bundle or speed improvement is claimed.
- Remaining build/runtime warnings: approximately 132 kB localized page data exceeds Next's 128 kB threshold; optional production image optimizer `sharp` is absent. Existing dependency peer warnings and the two active theme lint warnings remain outside the approved cleanup. The backend's audit-only stricter unused-parameter finding in OAuth `start(req)` was intentionally preserved.
- Relinking node_modules left the user's already-running frontend dev compiler holding a stale nested Emotion module path and showing ENOENT. Requested permission to restart; the user explicitly chose **leave it running; I will restart it**. The existing dev process was not stopped/restarted. The independent clean install/build/tests pass. Restarting the frontend dev server is the user's outstanding local action.
- Cleanup is complete within the approved safe scope; manual-review candidates are retained. No real-provider, production hosting, all-browser/mobile or load acceptance is claimed.
- Suggested frontend commit: `chore: remove unused frontend code and dependencies`.
- Suggested backend commit: `chore: remove unused backend type and dependencies`.
- Next proposed backend task, requiring separate scope approval: review the retained dependency/peer relationships and explicitly declare existing operational imports before further dependency pruning.


## Optional tour search bounds — 2026-10-15

- Request: allow From or Until alone, minimum or maximum days alone, and minimum or maximum price alone. Both endpoints remain supported. Nestar uses mandatory paired ranges; its property filter/query structure is retained as the reference, with TripLink-specific date overlap and effective-price rules.
- GraphQL `PriceRangeInput`, `DurationRangeInput`, and `DateRangeInput` now expose nullable/optional `start` and `end`. Queries compare only supplied endpoints; no artificial date, price or duration limits are inserted. Explicit null means absent. Empty range objects and inverted paired ranges are rejected. Price still uses the discount when present (including zero); date overlap and minimum seats stay in the same departure `$elemMatch`. Roles, auth, output DTOs and database schemas are unchanged; no migration is needed.
- Frontend parsing/types, readable and JSON URLs, draft application, summary labels, homepage departure search, and EN/KR/UZ instructions support either endpoint. Clearing the only endpoint removes that filter; clearing one endpoint of a paired range retains the other. Calendar selections include the whole local day, and untouched ISO/DST endpoints keep their original instants.
- Backend files changed: `apps/trip-link/src/libs/dto/tour/tour.input.ts`, `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/src/components/tour/tour.service.spec.ts`, and this task log.
- Frontend files changed: `libs/components/triplink/TourSearch.tsx`, `libs/triplink/tourSearchUrl.ts`, `libs/triplink/homeSearch.ts`, `libs/types/triplink/index.ts`, `public/locales/en/common.json`, `public/locales/kr/common.json`, `public/locales/uz/common.json`, `scripts/contract-fixtures.cjs`, `tests/tour-search-url.test.cjs`, `tests/tour-search-hydration.test.cjs`, and `tests/home-search.test.cjs`.
- Validation in a temporary backend source copy before application: non-writing backend typecheck, focused non-fixing lint, and 14 tour-service/DTO tests passed. Frontend non-writing Yarn typecheck, focused non-fixing lint, translation audit, and 16 focused URL/form/home-search tests passed. Database-free GraphQL validation: 63 documents and 22 input fixtures, zero errors, including all six single-bound forms. No database fixtures, counters, uploads or existing servers were changed by these checks. These results are not a whole-backend integration pass or saved live Postman responses.

### Postman verification (read only)

Endpoint: POST `http://localhost:3007/graphql`. Use the updated backend process. Public reads need no token; if supplying a token, use an ACTIVE USER/AGENT/ADMIN account with a valid current access token. No disposable fixtures or cleanup are required for public list reads. Do not use detail reads to test list filters because authenticated details can record visits.

Operation:

```graphql
query OptionalTourBounds($input: ToursInquiry!) {
  getTours(input: $input) {
    list {
      _id
      tourPrice
      tourDiscountPrice
      tourDurationDays
      tourAvailableDates { startDate endDate availableSeats }
    }
    metaCounter { total }
  }
}
```

Send each exact Variables JSON independently:

```json
{"input":{"page":1,"limit":10,"search":{"priceRange":{"start":0}}}}
{"input":{"page":1,"limit":10,"search":{"priceRange":{"end":250}}}}
{"input":{"page":1,"limit":10,"search":{"durationRange":{"start":3}}}}
{"input":{"page":1,"limit":10,"search":{"durationRange":{"end":20}}}}
{"input":{"page":1,"limit":10,"search":{"availableDateRange":{"start":"2027-03-12T00:00:00.000Z"}}}}
{"input":{"page":1,"limit":10,"search":{"availableDateRange":{"end":"2027-03-12T23:59:59.999Z"}}}}
```

Expected: HTTP 200 without GraphQL errors, possibly an empty list when no public tour matches. Check effective price (`tourDiscountPrice ?? tourPrice`), duration or date overlap against the supplied endpoint only. From requires a departure ending at or after the chosen lower bound; Until requires one starting at or before the chosen upper bound. Add `minimumAvailableSeats` to verify that same departure also has enough seats. UI-generated calendar bounds use local midnight/end of day rather than necessarily the UTC examples above.

Rejections: use the same operation with `{"input":{"page":1,"limit":10,"search":{"priceRange":{"start":300,"end":100}}}}` or `{"input":{"page":1,"limit":10,"search":{"durationRange":{}}}}`; expect a GraphQL `BAD_REQUEST` error and no list. Negative price, fractional/out-of-range duration and malformed dates are rejected by input validation/coercion. No development records need changing, and no response is a saved live example unless separately captured in Postman.

Suggested commits: frontend `feat: allow either endpoint in tour search filters`; backend `feat: support optional tour search bounds`.
Next proposed backend task: expand disposable-database integration coverage of combined optional bounds and seat filters; this was not run as part of the focused checks above.

## Deployment connection and refresh investigation — 2026-10-18

Implemented the approved targeted patch in the existing backend and frontend. Public reads of confirmed VPS 72.60.192.189 found a frontend bundle embedding localhost:4001, API CORS allowing localhost:4000 but not the screenshot's 127.0.0.1:4000/public-IP origin, and an unsuccessful IP HTTPS handshake. This confirms deployed URL/origin problems; it does not establish a refresh-rotation defect. The screenshot already generated a request UUID, so a separate reproduced missing-crypto startup failure is not claimed as its cause.

Frontend now validates public production HTTPS endpoints and matching GraphQL/WebSocket URLs, provides a restricted explicit loopback build-preview option, and reports insecure/unsupported/mismatched local browser contexts through existing session error handling. Separately approved Session.tsx fallbacks preserve actionable messages while retaining known translations; the final regression, typecheck/lint and production build passed. Backend/frontend Compose binds host ports to loopback; API/batch use production mode. Deployment scripts preserve Git state/branch, require reviewed clean trees and recreate the selected service so changed source/env is rebuilt. Added a placeholder single-host HTTPS Nginx example and comprehensive evidence/configuration/deployment guide. Test callback-origin setup is isolated from private environment settings. No runtime API/schema/dependency/session-lifetime/OAuth/recovery implementation changed.

Validation: 156 frontend tests, 181 backend unit tests, 82 API integration tests (419 total); both non-writing typechecks; non-fixing lint; 63 GraphQL documents/22 fixtures; both isolated production builds (74 frontend static pages); Compose parsing, shell syntax and diff checks passed. Native Chrome verified anonymous no-session, local login, cookie rotation/reload/current member and protected Security/session reads. Six real HTTP checks additionally verified controlled expiry/retry, origin rejection, concurrency, separate API process restart and logout. Provider exchange/SMTP were mocked; production HTTPS cookies, real provider consoles and server deployment remain unverified. Harness/build-copy failures were corrected and distinguished from application defects.

Exact changed files, commands, redacted VPS evidence, configuration placeholders, deployment/post-deployment steps and limits are recorded in [deployment-auth.md](deployment-auth.md). Task-owned fixture databases/processes/tab were cleaned and the QA cookie removed. Development/production records, existing user servers/tabs, private env files and Git history were left intact. No deployment, production restart, Postman request/live example or commit occurred.

Suggested commits: backend `fix(deploy): prepare secure TripLink API hosting and auth verification`; frontend `fix(auth): validate deployment endpoints and handle browser initialization failures`.
Next proposed backend task: configure the selected trusted HTTPS origin/provider callbacks on the confirmed VPS and verify browser sessions through its actual proxy, under separate deployment authorization.

## Frontend unused build-tooling dependency removal — 2026-12-16

Approved in two steps after a read-only review of the `yarn install` peer-dependency warnings. Frontend only; no source, API, schema, GraphQL, configuration, Docker or backend change.

- Step 1 removed from `tripLInk-next/package.json` and `yarn.lock`: `@babel/plugin-proposal-private-methods`, `sass-loader`, `styled-components` (dependencies); `@types/styled-components`, `babel-plugin-import`, `babel-plugin-styled-components` (devDependencies). Evidence: no `.babelrc`/Babel config (Next 14 compiles with SWC and bundles its own Sass loader), and no source, test or script imports `styled-components` or the Babel plugins. This resolves the earlier reason for keeping `styled-components`, because its plugin peer is removed too.
- Step 2 declared the previously implicit test dependency `jsdom` as an exact devDependency at the already-installed `16.7.0`, so no version changed. It then removed `react-scripts@4.0.3`, the unused Create React App toolchain that had been the only provider of `jsdom` for 23 tests. All other test/script imports are declared directly or come through retained packages.
- Original `package.json` key order preserved (Yarn's alphabetical re-sort reverted); the diff is 7 removed lines and 1 added. `yarn.lock` lost about 9,500 net lines. Local `node_modules` went from 1.1 GB to 737 MB. Install warnings went from 11 to 5. The remaining ones are the `@mui/system` and `@floating-ui/dom` peers, which are already installed transitively, plus the real `next-i18next@14` mismatch with `i18next@21`/`react-i18next@11`. That upgrade needs its own proposal.
- Validation after both steps: `yarn install --frozen-lockfile` up to date; `yarn typecheck` passed; `yarn test` 156/156 passed (same as the pre-change baseline); `yarn lint` no warnings/errors; `yarn audit:i18n` no errors; `yarn validate:contracts` 63 documents/22 fixtures, 0 errors; `NEXT_TELEMETRY_DISABLED=1 TRIPLINK_LOCAL_PREVIEW=true REACT_APP_API_URL=http://localhost:3007 yarn build` passed in a deleted scratch copy (74/74 static pages, shared First Load JS 258 kB). No dev server was running; no commit, deployment or container rebuild occurred. The compose frontend's `yarn install --frozen-lockfile --production=false` will pick up the pruned lockfile on its next rebuild.

Suggested frontend commit: `chore: remove unused build tooling and declare jsdom for tests`.

## Integration test reliability — 2026-12-17

Backend test-only work, approved step by step. No API, schema, security, GraphQL, frontend or Postman change. Nestar's tests are starter tests with no fixture-database cleanup, so there was no corresponding reference. Details, rules for new suites and validation: [backend acceptance](backend-acceptance.md#integration-test-reliability--2026-12-17).

- Leftover databases: integration suites dropped their disposable database while Mongoose was still building collections/indexes, and a running build recreated it. Added `dropTestDatabase()` in `apps/trip-link/test/test-database.ts`: it waits up to 10 s for builds, then drops anyway, so a stalled cluster leaves at most one database instead of failing cleanup. Used by agent-profile, ranking, follow, upload, help-center, local-provider and both smoke tests. local-provider now drops its uniquely named database after its exact-name guard instead of only emptying it.
- Requests answered by another local program: supertest listened on a random port on all interfaces per request, then sent to `127.0.0.1`, where another program (editor/agent helper) could hold the same port and receive the request. Added `listenOnLoopback()` in `apps/trip-link/test/test-server.ts`, called once after `init()` in 17 API suites and the batch `app` and `booking-expiry` suites.
- One-time cleanup: 23 leftover test databases dropped after an exact-name dry run that excluded the configured databases. Cluster: 33 → 14 databases, 372 → 78 collections. No development records changed.
- Changed files: `apps/trip-link/test/test-database.ts`, `apps/trip-link/test/test-server.ts` (new); the 17 API suites `account-security`, `agent-profile`, `ai`, `app`, `auth`, `board-article`, `booking`, `comment`, `follow`, `help-center`, `local-provider`, `ranking`, `refresh-session`, `review`, `tour-interactions`, `tour`, `upload` (`.e2e-spec.ts`); batch `app.e2e-spec.ts` and `booking-expiry.e2e-spec.ts`; `docs/backend-acceptance.md` (new section, and the stale statement that article comments and refresh sessions were absent corrected); this log. Commits created by the user: `44caba2`, `24e19a3`, `89f0615`, `d0d053d`, `fb4d26b`.
- Validation: type check, non-fixing lint, diff check; each changed suite run 3 times with leftover checks; help-center 12/12 after the loopback fix (about 1 run in 4 failed before); full API 249/249 in 18 suites; full batch 17/17 in 3 suites; 0 leftover databases. Unit suites were not rerun (test-only change). Earlier full runs during the work failed, as recorded in backend acceptance; the MongoDB stalls of the first run and one socket authentication timeout remain unexplained and did not recur.

Suggested backend commit for this documentation: `docs: record integration test reliability fixes and results`.

## Postman recipes aligned and live verification — 2026-12-17

Documentation and live checks only; no API, schema, security, GraphQL or frontend change. Each step was approved separately.

- Recipes aligned with the source: `docs/backend-acceptance.md` signup/login recipe now uses the required `Origin`/`X-TripLink-Auth` headers, USER-only signup Variables, the 12–1024 password rule, rate limits, AGENT promotion through `UpdateMemberByAdmin`, `authCode` values and the 15-minute token lifetime. `docs/shared-chat.md` now documents `reauthenticate` and `ACCESS_TOKEN_EXPIRED`, with a Postman step. `docs/authentication.md` session table now lists `expiresAt` and `absoluteExpiresAt`.
- `AGENTS.md` handoff updated for current auth, signup, chat, ranking, Help Center and AI assistant behaviour. It is git-ignored, so these edits are local only.
- Live verification: a task-owned API ran from source on `127.0.0.1:3017` against the disposable database `tl_pmlive_6b22eae060b915565c23373a`, with throwaway JWT secrets. 26 HTTP checks and 7 WebSocket checks passed; the chat expiry/re-authentication step used a fault-injected 2-second token. The server was stopped and the database dropped after an exact-name check; 0 leftover test databases. No development records changed.
- Files: `docs/postman/triplink-auth-sessions-live-2026-12-17.postman_collection.json` and `docs/postman/README.md` (new); `docs/backend-acceptance.md`, `docs/shared-chat.md`, `docs/authentication.md`; this log. Requests were sent by a Node script, not the Postman app; tokens and cookies are redacted in saved examples.
- Validation: `git diff --check`; every JSON Variables block and chat frame parses; all links and anchors resolve; collection scanned for tokens, cookies and connection strings (none).

Committed by the user as `fdd8894` (recipes, chat contract, live collection and README). The session-field fix in `docs/authentication.md`, the live-results pointer in `docs/backend-acceptance.md` and this entry followed; suggested commit: `docs: list session deadline fields and link live Postman results`.

## Dependency and security upgrades — 2026-12-16 to 2026-12-17

Recorded after the fact from the user's commits; those commits carry no validation notes of their own. The later full runs recorded under [integration test reliability](backend-acceptance.md#integration-test-reliability--2026-12-17) (API 249/249 in 18 suites, batch 17/17 in 3 suites) ran on top of all four, and the full unit suite (181 tests, 19 suites) passed on 2026-12-17 during the documentation sweep.

- `4ba5da1` fix(deps): Mongoose `^8.0.0` → `^9.13.6`, `@nestjs/mongoose` `^10.0.2` → `^11.0.4`, nodemailer `10.1.0` → `10.6.7`, with the service and spec adjustments Mongoose 9 required (27 files).
- `fb3b841` chore(lint): removed two redundant ObjectId casts left by the upgrade.
- `ca8e017` fix(security): graphql-upload `^13.0.0` → `^15.0.2`, imported through its `GraphQLUpload.js` and `graphqlUploadExpress.js` entry points. Because version 15 rejects a file of exactly `maxFileSize` bytes, `main.ts` sets 15,000,001 so the documented 15,000,000-byte limit still holds. Added `overrides` pinning body-parser 1.20.9 (under `@nestjs/platform-express`), ws 8.23.3 (under `@nestjs/platform-ws`) and qs 6.16.3. Upload integration test updated.
- `838bdbe` fix(auth): the shared rate limiter matched on bucket ID plus `count < maximum`, so two concurrent first requests could collide on the upsert and one received a false 429. It now increments by ID alone and rejects when the returned count exceeds the limit. Regression test added in `refresh-session.e2e-spec.ts`.
- Advisory status after these commits (`npm audit`, 2026-12-17): 22 production advisories (11 high, 11 moderate, 0 critical); 54 including development tooling (15 high, 36 moderate, 3 low). Before them the record was 32 production advisories including one critical (proxy-addr). Most remaining fixes need major NestJS/Apollo GraphQL upgrades; see [account security](account-security.md#i-executed-validation).

## Documentation sweep — 2026-12-17

Documentation only; no code, API, schema or dependency change. All 15 Markdown files were checked against the source and git history; dated records (older log entries, demo-content records, dated test results) were left as history.

- `docs/account-security.md`: Mongoose 9 noted; current advisory status added; release-blocker wording updated (no critical remains); database variables clarified.
- `docs/backend-acceptance.md`: advisory status pointer; warning that the API and batch apps use `MONGO_PROD` unless `NODE_ENV=test`, so a local `npm run start:dev` uses the production database.
- `docs/ai-assistant.md`: unused `SECRET_TOKEN` replaced by the JWT secrets; optional `locale` input (`en`/`kr`/`ru`/`uz`) documented.
- `docs/deployment-auth.md`: its version line marked as of 2026-10-18.
- `README.md`: NestJS starter template replaced with a TripLink README.
- `AGENTS.md` (git-ignored, local only): database warning, pointer to the latest test results, and the remaining live Postman scope.
- This log: the dependency/security entry above and this entry.

Validation: `git diff --check`; JSON blocks parse; links and anchors resolve; each new statement checked against the source and the `npm audit` output.

Suggested backend commit: `docs: record dependency upgrades, advisory status and database warning; add project README`.

## File-type override and semver update — 2026-12-17

Dependency-only fix; no source code, API, schema or UI change. Corrects the earlier note that `@nestjs/common`, `file-type` and `semver` all had non-breaking fixes: only `semver` did.

- `semver` 7.8.5 → 7.8.6 (ReDoS in range parsing, GHSA-rfgr-cjwv-66j6), through a plain `npm audit fix`; it reaches production via `@nestjs/jwt` → `jsonwebtoken`.
- `file-type` 20.4.1 → 21.3.2 (ASF parser infinite loop, GHSA-5v7r-6r5c-r473; ZIP decompression bomb, GHSA-j47w-4g3g-c36v). `@nestjs/common` 10.4.22, the last 10.x release, pins 20.4.1 exactly and has no advisory of its own, so `package.json` `overrides` now sets `"@nestjs/common": { "file-type": "21.3.2" }`. `@nestjs/common` loads `file-type` only through `FileTypeValidator`, which TripLink does not use (uploads go through graphql-upload and TripLink's own signature checks). Version 21.3.2 needs Node 20 or newer; the deploy image is `node:22`.
- Files: `package.json`, `package-lock.json`; advisory figures updated in `README.md`, `docs/account-security.md`, `docs/backend-acceptance.md`; this entry.
- Validation: `npm ls` shows `file-type@21.3.2 overridden` and `semver@7.8.6`. A scratch check showed `FileTypeValidator` still loads `file-type` 21, accepting a PNG and rejecting text. argon2 still hashes (npm did not re-run install scripts). `./node_modules/.bin/tsc --noEmit --incremental false` passed. Full unit run 181 tests/19 suites, API integration 249/18 and batch integration 17/3 passed, on disposable databases with 0 leftover test databases before and after.
- Advisory status (`npm audit`): production 22 → 19 (11 high, 8 moderate, 0 critical); including development tooling 54 → 51 (15 high, 33 moderate, 3 low). The remaining production advisories (Apollo Server, `@graphql-tools/*`, NestJS core/platform/GraphQL/config/schedule/websockets, multer, lodash, uuid, ws) need the major NestJS/Apollo GraphQL upgrade.

Suggested backend commit: `fix(deps): override file-type to 21.3.2 and update semver to 7.8.6`.

## NestJS 11 and Apollo Server 5 upgrade — 2026-12-17

Stage 1 of the staged dependency upgrade. A planning-only audit came first; it read the NestJS 11/12, `@nestjs/graphql` 13/14, Apollo Server 5/6 and graphql-upload 16–18 release notes. Nestar has no corresponding implementation: it is still on NestJS 10, Apollo Server 4, graphql-upload 13 and Mongoose 8.

- Packages: `@nestjs/common`, `core`, `platform-express`, `platform-ws`, `platform-socket.io`, `websockets` and `testing` 10.4.22 → 11.2.14; `@nestjs/graphql` and `@nestjs/apollo` 12.2.2 → 13.4.5; `@apollo/server` 4.13.0 → 5.5.4 plus the new `@as-integrations/express5` 1.1.2 (Apollo 5 moved the Express integration out of core); `@nestjs/config` 3 → 4.0.4, `@nestjs/jwt` 10 → 11.0.2, `@nestjs/schedule` 4 → 6.1.3 (cron 3 → 4); `@nestjs/cli` 11.0.24, `@nestjs/schematics` 11.1.0, `@types/express` 5.0.6; `graphql` range raised to ^16.11.0 (16.15.0 installed). Express 4 → 5.3.0 arrives through `@nestjs/platform-express`. Unchanged: `graphql-upload` 15.0.2 (16+ is ESM-only `.mjs`), `@nestjs/mongoose` 11.0.4, `mongoose` 9.13.6.
- Overrides: removed `@nestjs/common` → `file-type` (it would downgrade the 21.3.4 that `@nestjs/common` 11 ships) and `@nestjs/platform-express` → `body-parser` (Express 5 uses body-parser 2). Kept `qs` and `ws` 8.23.3, now also under `@nestjs/graphql`. Added `@graphql-tools/utils` 12.0.1 under `@nestjs/graphql` (which pins 12.0.0). Added two peer overrides that npm needs to resolve: `graphql-upload` → `@types/express` (it declares ^4 as an optional peer) and `@apollo/server-plugin-landing-page-graphql-playground` → `@apollo/server` (its peer is ^4; `@nestjs/apollo` 13 loads it at startup, but TripLink no longer uses it).
- `package-lock.json` was regenerated: npm could not move the NestJS peer set on top of the old lockfile. Result: 83 packages added, 143 removed, 159 version changes, all of them majors expected from the upgrade or minor/patch updates, mostly to dev tooling.
- `apps/trip-link/src/app.module.ts`: `playground: true` → `graphiql: process.env.NODE_ENV !== 'production', playground: false`. GraphiQL is served outside production; production serves no landing page (previously Playground was served in production too).
- `apps/batch/test/booking-expiry.e2e-spec.ts`, `apps/batch/test/ranking.e2e-spec.ts`: `await` on `CronJob.stop()`, which returns a Promise in cron 4.
- No change was needed in the bootstrap, guards, chat gateway, error formatter, upload resolver or REST controllers: no wildcard or optional route paths, only string query parameters, `unwrapResolverError` still exported by Apollo 5, Nest still converts HttpException before TripLink's formatter, and the gateway parses frames itself.
- `@nestjs/platform-socket.io` was first removed as unused; that made 17 API suites exit at `app.init()`, because test apps that do not install `WsAdapter` fall back to Nest's default Socket.IO adapter. It was kept and upgraded instead.
- API change: Variables that do not match the schema now return HTTP 400 with `BAD_USER_INPUT` (was HTTP 200, Apollo 5 `status400ForVariableCoercionErrors` default). Resolver errors stay HTTP 200. Recorded in [backend acceptance](backend-acceptance.md#nestjs-11-and-apollo-server-5-upgrade--2026-12-17), with a Postman check.
- Validation: type check, non-fixing lint (0/0), unit 181/19, API integration 249/18, batch 17/3, identical printed schema, HTTP-status comparison of old and new packages. See [backend acceptance](backend-acceptance.md#nestjs-11-and-apollo-server-5-upgrade--2026-12-17).
- Advisory status (`npm audit`): production 19 → 1 (GHSA-c4qx-w738-7hr3 in `@graphql-tools/utils`, listed against 4 packages); including development tooling 51 → 25 (4 high, 21 moderate). The remaining production advisory cannot be cleared while Apollo Server 5 pins `@graphql-tools/utils` below 12.0.2; see [account security](account-security.md#i-executed-validation).
- Remaining stages: NestJS 12 / `@nestjs/graphql` 14 / `@nestjs/mongoose` 12 (ESM-only packages, TypeScript 6, Jest 30); Apollo Server 6 and graphql 17 are deferred until `@nestjs/apollo` supports them (14.2.2 requires `@apollo/server` ^5).
- Also noticed: npm marks the pinned `argon2` 0.45.1 as deprecated for a hash-encoding bug fixed in 0.45.2. Not changed here; it needs its own investigation.

## argon2 0.45.3 and hash format normalization — 2026-12-17

npm marks the pinned `argon2` 0.45.1 as deprecated: "a bug in hash encoding and generates invalid hashes". The only code change in 0.45.2 is the parameter order in the encoded string: 0.45.1 writes `$argon2id$v=19$m=65536,p=1,t=3$…`, while the PHC format requires `m,t,p`. Salt and hash bytes are unaffected, so this is not a strength weakness. A scratch check with TripLink's options showed that 0.45.3 verifies 0.45.1 hashes and 0.45.1 verifies 0.45.3 hashes (wrong passwords rejected both ways), and that reordering a 0.45.1 string is lossless. Stricter PHC decoders outside Node may reject the old order; none was tested. Affected: every argon2 hash written since argon2 was adopted in `f4222c4` (2026-10-14). Nestar has no corresponding implementation (bcrypt only).

- `package.json`, `package-lock.json`: `argon2` 0.45.1 → 0.45.3 (exact pin). npm's script allowlist skips its install script; the bundled prebuilt binary loads (darwin-arm64 locally, linux-x64 for the `node:22` image).
- `apps/trip-link/src/components/auth/auth.service.ts`: `needsRehash(hash)`, true unless the hash starts with the current `hashPassword()` prefix `$argon2id$v=19$m=65536,t=3,p=1$`. `argon2.needsRehash()` compares parameter values only, so it cannot detect the order problem.
- `apps/trip-link/src/components/member/member.service.ts`: the existing compare-and-swap rehash after a successful login now uses `needsRehash()` instead of `startsWith('$2')`, so bcrypt hashes and 0.45.1-order argon2 hashes are both rewritten once. Members who never log in keep the old string, which still verifies.
- `apps/trip-link/test/account-security.e2e-spec.ts`: the bcrypt-login test now asserts the exact current prefix; a new test stores a 0.45.1-order hash, logs in, checks that the stored hash is rewritten to the standard order and still verifies, and that a second login leaves it unchanged. With the old `startsWith('$2')` condition the new test fails.
- No API, schema, role or UI change; no database migration. Postman: the existing login and signup recipes in [docs/postman](postman/README.md) apply unchanged.
- Validation: non-writing type check, non-fixing lint (0/0), unit 181/19, account-security integration 28/28, full API integration 250 tests/18 suites (518 s) on disposable databases, with no new leftover test databases. Batch integration was not rerun: the batch app does not hash or verify passwords.

## NestJS 12 and @nestjs/graphql 14 upgrade — 2026-12-17

Stage 2 of the staged dependency upgrade, tried first on a throwaway copy. Nestar has no corresponding implementation (it is still on NestJS 10). No TripLink source file changed; the work is dependencies, TypeScript 6 configuration, the Jest runtime flag and the webpack toolchain.

- Packages: `@nestjs/common`, `core`, `platform-express`, `platform-socket.io`, `platform-ws`, `websockets` and `testing` 11.2.14 → 12.7.2; `@nestjs/graphql` and `@nestjs/apollo` 13.4.5 → 14.2.2; `@nestjs/mongoose` 11.0.4 → 12.0.2; `@nestjs/config` 4 → 12.1.1, `@nestjs/jwt` 11 → 12.0.5, `@nestjs/schedule` 6 → 12.0.4; `@nestjs/cli` 12.0.15, `@nestjs/schematics` 12.0.17; TypeScript 5.9 → 6.0.3; Jest 29 → 30.5.2 with `jest-util` 30 and `@types/jest` 30; ts-jest 29.4.15 (accepts Jest 30 and TypeScript 6); typescript-eslint 8.76.0. Unchanged: `@apollo/server` 5.5.4, `graphql` 16, `graphql-upload` 15.0.2, `mongoose` 9.13.6.
- Webpack toolchain added as devDependencies, because CLI 12 no longer bundles it: `webpack`, `webpack-node-externals`, `tsconfig-paths-webpack-plugin`, `fork-ts-checker-webpack-plugin`. CLI 12 marks the webpack compiler as deprecated in favour of rspack; moving to rspack is a separate task.
- Overrides removed: `@nestjs/graphql` → `ws`/`@graphql-tools/utils` (version 14 ships `ws` 8.23.0 and `@graphql-tools/utils` 12.1.0) and the playground plugin peer override (`@nestjs/apollo` 14 no longer depends on it). Kept: `ws` under `@nestjs/platform-ws`, `qs`, and `graphql-upload` → `@types/express`.
- `package-lock.json` regenerated: 116 packages added, 107 removed, 131 version changes.
- `tsconfig.json`: removed the deprecated `baseUrl` and the empty `paths` (no import relied on them); added `"types": ["node", "jest"]` (TypeScript 6 no longer loads `@types/*` automatically) and `"rootDir": "./"` (TypeScript 6 requires it with `outDir`). The app `tsconfig.app.json` files are unchanged: a `./src` root breaks the batch app, which imports `apps/trip-link/src`, and webpack writes one `main.js` per app either way.
- `package.json` scripts: `test`, `test:watch`, `test:cov` and `test:e2e` set `NODE_OPTIONS=--experimental-vm-modules`, and `test:debug` passes `--experimental-vm-modules` to node. The NestJS 12 packages are ESM-only; Jest 30 loads them through Node's `require(esm)` only with this flag (Node 24.9 or later), and prints one ExperimentalWarning per run.
- Runtime: the CommonJS build loads the ESM-only packages through `require(esm)`, which needs Node 20.19+ or 22.12+. The `node:22-bookworm-slim` deploy image resolves to a newer 22.x.
- NestJS 12 changes checked against the source with no effect on TripLink: structured logger parameters (no log call passes an object), `@Optional()` inheritance (no subclass relies on it), the stricter `@nestjs/graphql` 14.2 schema checks (the schema builds without errors), exact `/graphql` path matching and graphql-ws changes (no subscriptions). Lifecycle hooks now run by module hierarchy; the shutdown specs and integration suites passed.
- Docs: Jest commands in `README.md` and `docs/backend-acceptance.md` gained the flag; `README.md` states the Node versions; advisory notes in `README.md` and `docs/account-security.md`; the NestJS 10 version notes in `docs/account-security.md` and `docs/deployment-auth.md` marked as historical.
- Validation: type check, non-fixing lint (0/0), unit 181/19, API integration 250/18, batch integration 17/3, both webpack builds, identical printed schema, unchanged HTTP status and landing-page behaviour, no new leftover test databases. See [backend acceptance](backend-acceptance.md#nestjs-12-and-nestjsgraphql-14-upgrade--2026-12-17).
- Advisory status (`npm audit`): production still 1 (GHSA-c4qx-w738-7hr3), now listed against 1 package, the `@graphql-tools/utils` copy required by `@apollo/server` 5.5.4; including development tooling 25 → 21 (1 high, 19 moderate, 1 low).
- Remaining stage: Apollo Server 6 and graphql 17 (with graphql-upload 18) wait until `@nestjs/apollo` supports Apollo Server 6; 14.2.2 requires `@apollo/server` ^5.

## Development database for local runs — 2026-12-17

`npm run start:dev` connected to the production database: `getDatabaseOptions()` chose `MONGO_DEV` only when `NODE_ENV=test`, and `.env` sets no `NODE_ENV`. It now follows Nestar's database module and TripLink's own `scripts/auth-*-indexes.cjs`: `MONGO_PROD` only when `NODE_ENV=production`, otherwise `MONGO_DEV`.

- `apps/trip-link/src/database/database.module.ts`: the selection rule. Unchanged: Jest still requires `NODE_ENV=test`, integration suites still replace the `MONGO_DEV` database name with a disposable one, and a missing variable still stops startup with no fallback to the other database.
- `apps/trip-link/src/database/database.module.spec.ts`: `MONGO_DEV` for unset, empty and `development` `NODE_ENV`; `MONGO_PROD` only for `production`; missing `MONGO_DEV` in development and missing `MONGO_PROD` in production both rejected without fallback; the test-isolation, Jest-guard and logging tests kept.
- Production is unaffected: `docker-compose.yml` sets `NODE_ENV: production` for the API and batch services, and the `start:prod` scripts set it. A built app started without `NODE_ENV` now uses the development database instead of production.
- Both variables point to the same cluster: `MONGO_DEV` names database `TripLink`, `MONGO_PROD` names `TripLinkProd`. A read-only count showed `TripLink` already holds the demo content (for example 18 members, 36 tours, 38 articles, 32 notices) but no refresh sessions, and 6 fewer members than `TripLinkProd`; accounts created while `start:dev` used production exist only there, and local sign-ins must be repeated.
- No API, schema or frontend change; no data was copied or changed.
- Docs: database notes in `README.md`, `docs/backend-acceptance.md`, `docs/account-security.md`, `docs/ai-assistant.md` and the local `AGENTS.md`.
- Validation: non-writing type check, non-fixing lint (0/0), full unit run 185 tests/19 suites (4 new database cases), API smoke integration suite (asserts its disposable `tl_app_e2e_…` database), no leftover test databases. A check that does not connect, using the real `.env`, showed `NODE_ENV` unset or `development` selecting `MONGO_DEV` (`TripLink`) and `production` selecting `MONGO_PROD` (`TripLinkProd`). `npm run start:dev` itself was not started for this task.

## Clear upload size and multipart errors — 2026-12-17

Fixes findings 1 and 2 of the [marketplace live run](postman/README.md#findings). A file over 15,000,000 bytes returned `INTERNAL_SERVER_ERROR` "Upload failed!", because `UploadService` reported every stream failure that way. More than ten files, or a malformed multipart request, returned Nest's `{statusCode, message}` body with no GraphQL `errors`. Nestar has no corresponding handling: it reports every upload failure as a plain `Error(UPLOAD_FAILED)` and leaves middleware errors to the default handler.

- `apps/trip-link/src/components/upload/upload.service.ts`: the `graphql-upload` size-limit error (an http-errors 413) now becomes `PayloadTooLargeException` "Each image must be 15,000,000 bytes or smaller!". Other stream or disk failures still return `UPLOAD_FAILED`; temporary files and earlier files in a batch are still removed.
- `apps/trip-link/src/libs/enums/common.enum.ts`: `Message.UPLOAD_TOO_LARGE`. `apps/trip-link/src/libs/utils/graphql-error.ts`: HTTP 413 maps to the code `PAYLOAD_TOO_LARGE`.
- New `apps/trip-link/src/libs/utils/graphql-upload.ts`: the multipart middleware with the existing limits (15,000,001 bytes for busboy, ten files). Requests the upload library rejects keep their HTTP status (413 or 400) and get `{"errors":[{"message","extensions":{"code":"PAYLOAD_TOO_LARGE"|"BAD_REQUEST"}}]}`; any other error goes to Nest's handler unchanged. `main.ts` and the upload integration suite both use it, so the test no longer mirrors a copy.
- API: no schema change. Over-size uploads now return HTTP 200 `PAYLOAD_TOO_LARGE` instead of `INTERNAL_SERVER_ERROR`; multipart rejections keep their status with a GraphQL-shaped body. Limits, roles and file checks are unchanged. No frontend change is required; Apollo Client 3 attaches the new body to the network error.
- Tests: `upload.service.spec.ts` (size error during the stream and when opening it, single and batch, no leftover files), `graphql-error.spec.ts` (413 mapping), `upload.e2e-spec.ts` (exactly 15,000,000 bytes accepted; 15,000,001 bytes → HTTP 200 `PAYLOAD_TOO_LARGE` with the message, single and batch, no files kept; 11 files → 413 with the GraphQL body; malformed `map` → 400 `BAD_REQUEST`).
- Validation: non-writing type check, non-fixing lint on the changed files (0/0), unit 187 tests/19 suites, upload integration 11/11 on a disposable `tl_up_e2e_…` database that the suite dropped. No server, Postman run, development data or repository `uploads/` was used.

## Clear booking state errors — 2026-12-22

Follow-up to finding 3 of the [marketplace live run](postman/README.md#findings). Booking actions looked up ID, owner and required state in one query, so a missing booking, someone else's booking and the caller's own booking in the wrong state all returned `NOT_FOUND` "No data found!". Nestar has no booking feature; its failed updates return a generic `UPDATE_FAILED`.

- `apps/trip-link/src/components/booking/booking.service.ts`: when `confirmBooking`, `rejectBooking`, `completeBooking`, `cancelBooking` or `payBooking` finds no eligible booking, a second lookup by ID and owner decides the error: `CONFLICT` for the caller's own booking, otherwise `NOT_FOUND`. `rejectBooking` now passes `ConflictException` through its error handling.
- `apps/trip-link/src/libs/enums/common.enum.ts`: `Message.BOOKING_ACTION_UNAVAILABLE`.
- Decision: "not yours" stays `NOT_FOUND`, identical to a missing record, so the API does not confirm that another member's booking exists. Tours already separate the two cases. Reviews, articles and comments are unchanged (their wrong state is deleted or hidden), as are admin expiry/refund and review creation.
- API: no schema or database change. The frontend already handles `CONFLICT` ("This record changed. Refresh and try again.").
- Tests: `booking.e2e-spec.ts` covers seven own-booking state conflicts, `NOT_FOUND` for foreign and missing bookings on all five actions, and unchanged bookings and seats after the rejections.
- Validation: non-writing type check, non-fixing lint on the changed files (0/0), unit 187 tests/19 suites, booking integration 47/47 on a disposable `tl_bk_e2e_…` database that the suite dropped. A later full run the same day passed 251 API integration tests/18 suites and 17 batch tests/3 suites ([backend acceptance](backend-acceptance.md#upload-and-booking-error-changes--2026-12-22)). No live Postman request was run.

## Emailed verification and reset links, live check — 2026-12-23

Live check and documentation only; no code, API, schema, permission or frontend change. Nestar has no email, verification or password reset implementation.

- The API sent real SMTP messages over TLS to a temporary store-only mail server on the same computer (ports 587 and 465). All 59 API requests matched the expected result. Both links also worked on the frontend page in a desktop-size window, checked in headless Chrome with a production build of a temporary copy. Phone size was not checked then, and both links failed there; see the next entry.
- Five findings, reported and not fixed in this task: the link token stays in the address bar, used links show only "Something went wrong!", an immediate submit on the recovery page can fail, a verification request returns a generic 500 when the mail server is off, and forgot-password response times may differ for eligible accounts (needs measuring). Details: [live results](postman/README.md#email-links-run-findings).
- Files: `docs/postman/triplink-email-links-live-2026-12-23.postman_collection.json` (new), `docs/postman/README.md`, `docs/account-security.md`, this log, and the local `AGENTS.md`.
- Validation: collection JSON parsed and scanned for tokens, cookies and connection strings (none); links and anchors resolve; `git diff --check`. Unit and integration suites were not run because no code changed.
- Cleanup: started processes stopped, disposable databases dropped after exact-name checks, temporary files deleted, `uploads/` unchanged.

## Recovery page fixes for emailed links — 2026-12-23

Frontend fix in `tripLInk-next`, plus documentation here. No backend code, API, schema or permission change. Nestar has no recovery page; the two separate phone and desktop layouts came from Nestar's frontend.

- **Phone links:** `LayoutBasic` now keeps one page tree for both sizes. Before, detecting a phone rebuilt the page, so both emailed links lost their token at 767px and narrower. The rebuild also made `/account/complete`, the page that finishes a social sign-in, send its request twice on phones; it now sends it once.
- **Address bar:** a script in `pages/_document.tsx` moves the one-time token into page memory before Next.js starts. `AccountRecovery` reads it once and deletes it.
- **Messages and early submit:** used links show the API's "expired" message in English, Korean and Uzbek. The buttons stay disabled until the signed-in check finishes, and the extra "Saved" message is gone.
- Frontend files: `libs/components/layout/LayoutBasic.tsx`, `libs/components/triplink/AccountRecovery.tsx`, `pages/_document.tsx`, `public/locales/{en,kr,uz}/common.json`, `tests/account-recovery.test.cjs` (new). Backend files: `docs/postman/README.md`, `docs/account-security.md`, this log, and the local `AGENTS.md`.
- Validation: the five new tests failed before the fix; afterwards all 161 frontend tests, the type check, non-fixing lint, the translation check and a production build in a temporary copy passed. Of the 14 pages that use this layout, 13 matched the previous build at 390px and 1280px, apart from generated element IDs; they were compared signed out, with a stub API that returned no data. `/account/complete` redirects to the homepage in that setup, so only its request count was checked. All 50 live checks with real emails passed at 390px and 1100px ([results](postman/README.md#email-links-run-frontend-page-results)).
- Not run: `yarn validate:contracts` stops before reading any frontend file, because its script sets a compiler option that the backend's TypeScript 6 rejects. No GraphQL document changed. Backend suites were not run because no backend code changed.
- Not tested: a real Google, Kakao or Telegram sign-in, real mail providers, physical phones and production HTTPS.
- Still open (backend): the generic 500 when the mail server is off, and the forgot-password timing measurement.
- Cleanup: started processes stopped, the disposable database dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Clear message when a verification email cannot be sent — 2026-12-23

Backend error-handling fix with translations in `tripLInk-next`. No schema, permission or GraphQL change. Nestar has no email feature.

- **API:** when sending fails, `POST /auth/email/verification/request` returns 503 "Unable to send the verification email. Check the address and try again later." instead of a generic 500. The same reply covers every mail failure, because a mail server can refuse a message for its own reasons. Database errors still return 500. Forgot-password keeps its identical reply.
- **Log:** one warning with only the error code. The mail library's error text can contain the address, so it is not logged.
- **Unused link:** kept until it expires (30 minutes), because an email can still arrive after a lost connection.
- **Page:** the new message and the existing "Too many authentication requests. Please try again later." message are translated into English, Korean and Uzbek. Both previously showed "Something went wrong!".
- Backend files: `apps/trip-link/src/components/auth/account-security.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/postman/README.md`, `docs/postman/triplink-email-links-live-2026-12-23.postman_collection.json`, `docs/account-security.md`, this log, and the local `AGENTS.md`. Frontend files: `public/locales/{en,kr,uz}/common.json`, `tests/account-recovery.test.cjs`.
- Validation: the new tests failed before the change. Afterwards the type checks, non-fixing lint, 188 backend unit tests, 17 batch integration tests, 161 frontend tests and the translation check passed. All 19 live checks passed ([results](postman/README.md#email-links-run-mail-server-failure-after-the-fix)).
- API integration: 259 of 260 tests passed with `--maxWorkers=2`. The other one, "enforces exactly six requests per member per minute" in `ai.e2e-spec.ts`, fails when it runs across a clock-minute boundary; its suite then passed three times in a row. It is unrelated and was not changed in this task; see the next entry.
- **Integration tests at full parallelism timed out.** Two runs with the default worker count failed 98 and 158 tests, almost all on setup time limits, and left 16 test databases, which were dropped by exact name. Many suites starting together overload the shared test cluster. Fixed in the next entry, which sets four at a time.
- Still open (backend): the forgot-password timing measurement.
- Cleanup: started processes stopped, all disposable databases dropped, temporary files deleted, `uploads/` unchanged.

## Reliable API integration tests — 2026-12-23

Test configuration, two tests and documentation only. No application code, API, schema, permission or frontend change. Nestar has only starter tests.

- **Four suites at a time:** `apps/trip-link/test/jest-e2e.json` sets `"maxWorkers": 4`. The previous default, 11 on this computer, overloaded the shared test cluster.
- **Clock tests:** one test in `ai.e2e-spec.ts` and one in `refresh-session.e2e-spec.ts` could fail when they ran across a clock minute. They now hold the clock.
- Files: `apps/trip-link/test/jest-e2e.json`, `apps/trip-link/test/ai.e2e-spec.ts`, `apps/trip-link/test/refresh-session.e2e-spec.ts`, `docs/backend-acceptance.md`, this log, and the local `AGENTS.md`.
- Validation: three full API runs in a row passed 260 of 260 tests, and the batch suite passed 17 of 17 alongside the third. The type check and non-fixing lint passed. The full runs left no test database behind. Three single-test runs with `-t` left empty ones, which were dropped by exact name; the next entry fixes that. Details: [backend acceptance](backend-acceptance.md#integration-test-workers-and-clock-tests--2026-12-23).

## Test database cleanup in every suite — 2026-12-23

Integration test cleanup and documentation only. No application code, API, schema, permission, Postman or frontend change. Nestar's tests have no database cleanup.

- **Problem:** twelve suites dropped their database while index builds were still running. A quick run, such as a single test with `-t`, could leave an empty database on the shared test cluster.
- **Fix:** all twelve use the existing `dropTestDatabase` helper. `booking-expiry` has two connections to its database, so it also waits for the second one first; the helper alone was not enough there.
- Files: `apps/trip-link/test/` `account-security`, `ai`, `auth`, `board-article`, `booking`, `comment`, `refresh-session`, `review`, `tour-interactions` and `tour` (`.e2e-spec.ts`); `apps/batch/test/` `booking-expiry` and `ranking` (`.e2e-spec.ts`); `docs/backend-acceptance.md`; this log.
- Validation: one quick test per suite left 3 or 4 databases per round before the change and none in three rounds after it. Full runs passed: API 260 of 260 and batch 17 of 17, with no database left behind. The type check and non-fixing lint passed. Details: [backend acceptance](backend-acceptance.md#test-database-cleanup-in-every-suite--2026-12-23).
- Limit: if the cluster stalls for more than 10 seconds during cleanup, one empty database can still be left.

## Forgot-password timing measurement — 2026-12-23

Measurement and documentation only. No application code, API, schema, permission, test or frontend change. Nestar has no password reset.

- **Result: the leak is real. The next entry fixes it.** `POST /auth/password/forgot` gives everyone the same reply, but it takes about 105 ms longer for accounts with a verified email. One request is enough to guess right 93–97% of the time; the limit set before measuring was 60%.
- **Cause:** for these accounts the API does two more database steps before it replies: a second account lookup and saving the reset link. They took 51 and 53 ms, which explains the whole gap.
- **Method:** two runs of 60 requests for each of six kinds, one at a time in random order. All 720 replies were identical. Control pairs that should look the same were guessed right 47–59% of the time, within what chance gives. Tables, limits and an estimate for a nearby database: [live results](postman/README.md#email-links-run-forgot-password-timing).
- Files: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Test suites were not run, because no code changed.
- Cleanup: the temporary API and mail server stopped, both disposable databases dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Forgot-password reply no longer depends on the account — 2026-12-23

Backend security fix, tests and documentation. The request, reply text, status and request limit are unchanged. No schema, permission or frontend change. Nestar has no password reset.

- **Fix:** `POST /auth/password/forgot` replies right after the request-limit check. Looking up the account, saving the link and sending the email now happen in the background, so response time no longer shows which accounts have a verified email.
- **Failures:** the person always sees the usual reply. The API logs one warning, "Password reset email was not sent", with only the error's code or type. Before, a database failure at this point returned a 500, and a failed email was not logged. The warning for verification emails also shows the type now when an error has no code.
- **Trade-off:** if the API stops just after replying, the email is lost. This was already true for sending; it now includes the lookup and the link. The person can ask again.
- **Measured:** all six kinds of request take 51–56 ms (before: 157–268 ms). A guess from one reply is right 40–52% of the time (before: 86–97%), which is what chance gives.
- **What remains:** someone who sends thousands of small requests from the same computer right after a reply can still get a weak hint from the work of sending the email. This is not new. Tables and limits: [live results](postman/README.md#email-links-run-forgot-password-timing).
- Files: `apps/trip-link/src/components/auth/account-security.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/account-security.md`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the three new test cases failed before the change. Afterwards the type check, non-fixing lint, 188 unit tests, 263 API integration tests and 17 batch integration tests passed. In the live check, an emailed link reset the password and the new password signed in; the API log held no warnings, addresses, usernames or links.
- Not tested: a real mail provider, and timing over the internet.
- Cleanup: every temporary API and mail server stopped, all disposable databases dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Limit on reset emails per account — 2026-12-23

Backend security change, tests and documentation. The request, reply text and status are unchanged. No schema, permission or frontend change. Nestar has no password reset or request limiter.

- **Before:** only the IP address was limited, to five requests every 15 minutes. All five emails could go to one person, and more IP addresses meant more emails.
- **Rule:** an account gets at most three reset emails in each 15-minute window (starting at :00, :15, :30 and :45), counting username and email requests from every IP address together. At the limit the reply is the same, no link or email is created, and the API logs one line without the username or address.
- **No lockout:** a reset link lasts 15 minutes too, so an unused link still works when the next window starts.
- **Trade-offs:** a persistent attacker can still cause 12 emails an hour to one person. A stricter limit, such as three an hour, would let them leave the owner without a working link for most of that hour. Failed sends count, so after three failures the owner waits up to 15 minutes.
- **Code:** `allow()` in the request limiter counts one use and answers yes or no. `consume()` now uses it and still returns 429. The new check runs in the background after the reply, so it does not delay the reply.
- Files: `apps/trip-link/src/components/auth/auth-rate-limit.service.ts`, `apps/trip-link/src/components/auth/account-security.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/account-security.md`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the two new tests failed before the change. Afterwards the type check, non-fixing lint, 188 unit tests, 265 API integration tests and 17 batch integration tests passed. The [live check](postman/README.md#email-links-run-limit-on-reset-emails) with real emails passed all 10 checks.
- Not changed: verification emails are still limited only per IP address, and a signed-in member can send them to any address.
- Not tested: a real mail provider. Response time was not measured again.
- Cleanup: the temporary API and mail server stopped, the disposable database dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Limits on verification emails — 2026-12-23

Backend security change, tests and documentation. No schema, permission or frontend change. Nestar has no emails or request limiter.

- **Before:** `POST /auth/email/verification/request` was limited only per IP address, to five requests every 15 minutes. A signed-in member of any role could send emails to any address, even a stranger's, and more IP addresses meant more emails.
- **Rule:** in each 15-minute window (starting at :00, :15, :30 and :45) a member can send at most three verification emails, to any addresses together, and an address can receive at most six, from all members together. For the address limit `name+tag@host` counts as `name@host`, but the email still goes to the address as typed (in lower case). The IP limit is unchanged.
- **Counting:** the new checks run after the recent sign-in check, so a request refused for an old sign-in does not count towards them. The member is checked first, so a request over the member limit does not use up the address limit. Failed sends count.
- **What the member sees:** over any of these limits, 429 `AUTH_RATE_LIMITED` "Too many authentication requests. Please try again later." No link or email is created. The security page already shows this message in English, Korean and Uzbek.
- **No lockout by one member:** the address limit is six and not three, so one member cannot use it up and keep the owner from verifying the address. An attacker needs at least two accounts and two IP addresses for that. A link lasts 30 minutes, longer than a window, so a link that already arrived still works.
- **Trade-offs:** an attacker with several accounts and IP addresses can still send one person 24 emails an hour, and can keep that person from verifying the address while the attack lasts (recovery codes still work). Other spellings of one mailbox, such as extra dots in a Gmail address, count as separate addresses.
- **Code:** `requestEmail()` in `account-security.service.ts` calls the request limiter twice more, for the member and for the address.
- Files: `apps/trip-link/src/components/auth/account-security.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/account-security.md`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the two new tests failed before the change, and each of seven deliberate mistakes in the code was caught by at least one of them. Afterwards the type check, non-fixing lint, 188 unit tests, 267 API integration tests and 17 batch integration tests passed. The [live check](postman/README.md#email-links-run-limits-on-verification-emails) with real emails passed all 18 checks.
- Not tested: a real mail provider, and the security page in a browser after this change.
- Cleanup: the temporary API and mail server stopped, the disposable database dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Limit on current-password checks — 2026-12-23

Backend security change, tests and documentation. No schema, permission or frontend change. Nestar has no current-password check or request limiter.

- **Before:** a password change (`updateMember`) had no limit on wrong current passwords, and the identity check (`/auth/security/reauthenticate`) was limited only per IP address. Someone using a stolen session could keep guessing until they found the password.
- **Rule:** a session can check the current password at most ten times in each 15-minute window (starting at :00, :15, :30 and :45). Both operations share the limit, and right and wrong passwords count. Other profile changes do not count. The IP limit of the identity check is unchanged.
- **What the member sees:** `AUTH_RATE_LIMITED` "Too many authentication requests. Please try again later.", as HTTP 200 with a GraphQL error for `updateMember` and as HTTP 429 for the identity check. They stay signed in.
- **Per session, not per member:** someone using a stolen session cannot use up the limit for the owner. The owner can use another session or sign in again.
- **Trade-offs:** a stolen session still allows 40 guesses an hour. After ten checks even the right password is refused in that session until the next window.
- **Also found:** one GraphQL request can hold only one wrong guess, because the server stops at the first failed `updateMember`. A test now covers this.
- **Code:** `passwordCheck()` in the request limiter holds the rule. The password change and the identity check call it just before they check the password.
- Files: `apps/trip-link/src/components/auth/auth-rate-limit.service.ts`, `apps/trip-link/src/components/auth/account-security.service.ts`, `apps/trip-link/src/components/member/member.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/account-security.md`, `docs/authentication.md`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the two new tests failed before the change, and they caught six deliberate mistakes in the code. They also cover a normal password change, which had no integration test. Afterwards the type check, non-fixing lint, 188 unit tests, 269 API integration tests and 17 batch integration tests passed. The [live check](postman/README.md#current-password-checks--live-run-2026-12-23) passed all 13 checks.
- Not tested: the two pages in a browser after this change.
- Cleanup: the temporary API stopped, the disposable database dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Messages for wrong passwords and taken usernames — 2026-12-23

Backend error code, frontend messages, tests and documentation. No schema or permission change. Nestar has no current-password check.

- **Before:** after a wrong current password the profile page said "Please login again." and the security page said "Something went wrong!". A wrong password on the sign-in page also said "Please login again.", and a taken username said "This record changed. Refresh and try again."
- **Cause:** the API returned `UNAUTHENTICATED` for a wrong current password, although the member was still signed in. The frontend chose the text from the error code alone, and the API messages had no translations.
- **API change:** `updateMember` returns `BAD_REQUEST` for a wrong current password. The message "Current password is incorrect!" and HTTP 200 are unchanged. A failed sign-in is still `UNAUTHENTICATED`, and so is an ended session.
- **Frontend change:** `errorMessage()` shows the API message for a failed sign-in and for a taken username, email or phone. Five messages have English, Korean and Uzbek texts: wrong current password, unchanged password, very common password, failed sign-in and taken account.
- **Release both together:** with only one of the two changes, the profile page still shows a wrong message for a wrong current password.
- **Found, not fixed:** the sign-up, profile and security forms show messages at the top, outside the visible area after the button is pressed. The member has to scroll up to see them. Fixed later that day, see [the next entry](#form-messages-next-to-the-pressed-button--2026-12-23).
- Backend files: `apps/trip-link/src/components/member/member.service.ts`, `apps/trip-link/test/account-security.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/triplink/errors.ts`, `public/locales/{en,kr,uz}/common.json` and the new `tests/form-errors.test.cjs`.
- Validation: the two changed API tests and nine of the ten new frontend tests failed before the change; the tenth protects texts that must stay the same. Afterwards all 171 frontend tests, 188 unit tests, 269 API integration tests and 17 batch integration tests passed, and so did both type checks, non-fixing lint in both repositories and the translation check. The [live check](postman/README.md#current-password-checks-run-messages-in-the-forms) passed all 79 checks.
- Not tested: other browsers and real phones, a taken email address in a browser, and the password reset page's new common-password text.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable database dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Form messages next to the pressed button — 2026-12-23

Frontend change, tests and documentation. No API, schema or permission change. Nestar shows form results in pop-ups, not in the page.

- **Before:** the long forms showed their message at the top. After pressing a button further down, the member did not see whether it worked.
- **Placement:** on the sign-in, sign-up, profile, security, tour and article forms the message is now directly above the pressed button. On the security page each section shows its own messages. Photo uploads on the profile, tour and article forms have a separate message above the upload button.
- **Scroll:** if the new message is not fully visible, the page scrolls just enough to show it, clear of the fixed header and the chat buttons. If it is already visible, the page does not move. The first plan had only the placement. Tests then showed that the message could still be hidden when the button was at the edge of the screen, or when the member pressed Enter in a field further up.
- **Other pages:** `useAction()` in `Common.tsx` scrolls only with `{ reveal: true }`, which these forms set (the security page has its own code). Lists such as followers, my tours and the admin pages work as before, with one message at the top.
- **Saving and uploading:** on the profile, tour and article forms, saving is disabled during an upload and uploading is disabled during a save, as before.
- **Also fixed:** on the security page "Unable to load account security" stayed visible after a successful Retry.
- **Found, not fixed:** a rejected image (a file with an image name but other content) and an article title that is too short show only "Something went wrong!" (fixed later that day, see [the next entry](#clear-messages-for-rejected-images-and-article-titles--2026-12-23)). After an image upload the form says "Saved" before the form itself is saved. An old sign-in message stays when switching to "Register".
- Frontend files (`tripLInk-next`): `libs/components/triplink/Common.tsx`, `Join.tsx`, `Members.tsx`, `SecuritySettings.tsx`, `TourManagement.tsx` and `Community.tsx` in the same folder, `scss/triplink.scss` and `tests/form-errors.test.cjs`.
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the new tests failed before the change, except the one that protects lists from scrolling, and together they caught 20 deliberate mistakes in the code. Afterwards all 178 frontend tests, the type check, non-fixing lint, the translation check and a production build of a temporary copy passed. The [live check](postman/README.md#form-messages-next-to-the-pressed-button) passed all 240 checks. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers, real phones and on-screen keyboards; the email and connected-account sections in a browser (automated tests only); short forms such as booking and account recovery.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted, `uploads/` unchanged.

## Clear messages for rejected images and article titles — 2026-12-23

Frontend change, tests and documentation. No API, schema or permission change: the same files and titles are refused as before. Nestar has no equivalent; it shows errors in pop-ups and only checks that an article title and text are not empty.

- **Before:** the API named the problem, but the frontend had no translation for its text. The photo buttons and the article form showed "Something went wrong!". "Insert image" in the article editor showed the English API text in every language, or "Failed to fetch" when the server could not be reached.
- **Images:** a file that is not a real JPEG or PNG, or whose name has the wrong ending (such as a PNG or WebP picture named `.jpg`), now gets its own message in English, Korean and Uzbek. If one of several tour images is refused, none of them is stored, as before.
- **Titles:** an article title with fewer than 3 or more than 50 characters gets its own message. The usual cause is a short title with spaces: the browser counts the spaces, but the API removes them first.
- **Other upload problems:** `uploadImages()` now uses `errorMessage()` like all other requests. An unreachable server gives "Unable to reach the server. Please retry.", an ended session "Please login again." and a blocked account "You do not have permission for this action."
- **Missed in the previous task:** messages below the article editor (missing text, refused image) did not scroll into view. They do now, also when the same mistake is repeated.
- **Found, not fixed:** a username of only spaces and a one-letter full name followed by a space, both on the profile form, still show "Something went wrong!". Corrected on 2026-12-24: this entry first named the sign-up form for the username, but that form already had a clear message. Both were fixed in the next entry.
- Frontend files (`tripLInk-next`): `libs/triplink/errors.ts`, `libs/uploads/index.ts`, `libs/components/triplink/Community.tsx`, `public/locales/{en,kr,uz}/common.json` and `tests/form-errors.test.cjs`.
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the eight new tests failed before the change, and they caught all eleven deliberate mistakes in the code. Afterwards all 186 frontend tests, the type check, non-fixing lint, the translation check and a production build of a temporary copy passed. The [live check](postman/README.md#clear-messages-for-rejected-images-and-article-titles) passed all 213 checks. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers, real phones, and an ended session or a blocked account during an upload in a browser (automated tests only).
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files and test images deleted. The temporary API stored its uploads in a temporary folder, so `uploads/` was not used.

## Clear texts for the remaining API errors — 2026-12-24

One API message changed; everything else is frontend, tests and documentation. No schema or permission change: the same requests are refused as before. Nestar has no equivalent; it has no bookings and shows the API text in pop-ups.

- **Before:** many API answers had no text of their own in the frontend, so members saw "Something went wrong!" for things they could correct themselves. A blocked member who signed in saw "You do not have permission for this action."
- **API:** `createBooking` and `confirmBooking` answer `BAD_REQUEST` "This departure does not have enough seats left or can no longer be booked." when seats are missing or the departure has started. It was "Not Allowed Request!". A group larger than `tourMaxGroupSize` still gets "Not Allowed Request!", because seats are not the problem there.
- **Frontend texts:** `errorMessage()` has one list that turns API answers into clear texts in English, Korean and Uzbek. It covers incomplete email addresses, full names, usernames, favorite destinations, itinerary days, tour lists, actions that are no longer possible and blocked accounts. Any other refused field gives "Some details are missing or not valid. Check them and try again." The two reasons why an admin cannot complete a tour are now shown instead of "This record changed. Refresh and try again." A taken username during social sign-up has a translation.
- **Account pages:** the security page uses `errorMessage()` too. When the server cannot be reached or does not answer with JSON, account requests give "Unable to reach the server. Please retry." The member stays signed in, as before.
- **Found by the live check and fixed:** the `/auth` REST endpoints send refused fields as a list (`"message": ["email must be an email"]`). `authResponse()` only read plain text, so the field message was lost.
- **Found, not fixed:** on the agent's booking cards and the admin tour list the message appears at the top of the card or list. It is often above the visible part of the page, so it can look as if the button did nothing. After a refused booking the tour page still shows the old number of seats until it is reloaded. Both were fixed in the next entry.
- Backend files: `booking.service.ts`, `common.enum.ts` and `booking.e2e-spec.ts`; `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/triplink/errors.ts`, `libs/auth/runtime.ts`, `libs/components/triplink/SecuritySettings.tsx`, `public/locales/{en,kr,uz}/common.json`, and the tests `form-errors`, `auth-refresh` and `security-auth`.
- Validation, backend: unit 188 tests in 19 suites, API integration 270 in 19 and batch 17 in 3, type check and non-fixing lint. After the full API run the new booking test got one more case; the whole booking suite (48 tests) was run again and passed.
- Validation, frontend: all 194 tests, the type check, non-fixing lint, the translation check and a production build of a temporary copy. The tests caught all 28 deliberate mistakes (23 frontend, 5 backend; one backend mistake only after that extra case). The [live check](postman/README.md#clear-texts-for-the-remaining-api-errors) passed all 151 checks.
- Not tested: Google, Kakao and Telegram sign-up in a browser (automated tests only), other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Visible messages for bookings and tour lists — 2026-12-24

Frontend change, tests and documentation. No API, schema or permission change. Nestar has no bookings, and its other pages show errors in pop-ups; TripLink keeps its messages on the page.

- **Before:** booking cards and the agent and admin tour lists showed messages at the top, often outside the visible page. After a successful booking action there was no message at all: the list was replaced by a loading circle, which removed the card and its "Saved". Pressing Cancel in the question before a payment, refund or tour status change showed "Saved", although nothing was sent. After a refusal the page kept old statuses and seats.
- **Cards and lists:** the message appears below the buttons of the card that was used, and the page scrolls just enough to show it. If the card leaves the list, for example because of a filter, the message appears above the list. It goes away when the page or filter changes, or when a tour is opened for editing. While a list reloads after an action, its cards stay in place.
- **Questions:** Cancel sends nothing and shows no message.
- **After a refusal:** the list or tour is loaded again, so the current status, buttons and seats are shown next to the message. This only happens when the API answered. Without an answer the reload would fail too and replace the page with an error.
- **Booking form:** messages appear directly above "Request booking". A saved booking shows only the message with its booking code; the extra "Saved" is gone. A departure without seats is no longer selected.
- **Text:** the English status "CONFIRMED" is now "Confirmed".
- **How it works:** `useCardActions()` in `Common.tsx` runs the actions of a list of cards and shows the message in the right place. `reloadIfRefused()` loads the data again after a refusal.
- **Translation check:** `scripts/audit-translations.cjs` compares English and Korean texts with the last commit. It therefore reports "existing translation changed CONFIRMED", and one test fails, until this change is committed.
- **Found, not fixed:** reviews, articles and comments also show "Saved" after Cancel in the question before a removal. Reviews, articles, comments, members and the Help Center still show messages at the top of a card or list. Reviews, articles and comments were fixed later that day, see the next entry; members and the Help Center too, see [the entry after it](#visible-messages-for-members-profiles-and-the-help-center--2026-12-24).
- Frontend files (`tripLInk-next`): `libs/components/triplink/Common.tsx`, `Bookings.tsx` and `TourManagement.tsx`, `public/locales/en/common.json`, the new `tests/booking-messages.test.cjs`, and `tests/tour-resubmission.test.cjs` (it now expects a reload after a refusal).
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the 21 new tests failed before the change and caught all 27 deliberate mistakes. The type check, non-fixing lint and a production build of a temporary copy passed. In a temporary Git copy with the change committed, all 215 frontend tests and the translation check passed. The [live check](postman/README.md#visible-messages-for-bookings-and-tour-lists) passed all 459 checks, and a second run with the buttons at the bottom edge of the screen passed all 156. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Visible messages for reviews, articles and comments — 2026-12-24

Frontend change, tests and documentation. No API, schema or permission change. Nestar shows its messages in pop-ups, asks before it removes an article or comment, and has no booking reviews; TripLink keeps its messages on the page.

- **Before:** pressing Cancel in the question before removing a review, article or comment showed "Saved", although nothing was sent. Other messages appeared at the top of the card (reviews, comments) or list (articles), often outside the visible page. Removing a comment and saving an edited article or tour draft showed no message at all. Posting a comment and then editing another one could show two "Saved" messages at once. After a refusal the page kept the old card and its buttons.
- **Cards and lists:** reviews, articles and comments now use `useCardActions()`, as bookings and tours already did. The message appears below the buttons of the card that was used, or above the list when that card is gone, and the page scrolls just enough to show it.
- **Comments:** the form and the list show one message at a time. After posting, it appears directly below "Post comment", also when the comment was posted from another page of comments.
- **Edited articles and tour drafts:** the form closes, and "Saved" appears on that card.
- **Questions:** Cancel sends nothing and shows no message. An older message goes away too, because it would look like the answer. This also applies to payments, refunds and tour status changes.
- **After a refusal:** the list is loaded again. A record that was hidden or removed in the meantime shows its current status or disappears, and the reason stays visible.
- **Likes:** when a like fails, the page scrolls to the message below the button, in the community list and on the article page. A successful like still shows no message.
- **Text:** the English status "DELETE" is now "Deleted".
- **How it works:** `ask(question, work)` in `useCardActions()` shows the question and runs the action only after OK.
- **Translation check:** `scripts/audit-translations.cjs` compares English and Korean texts with the last commit. It therefore reports "existing translation changed DELETE", and one test fails, until this change is committed.
- **Found, not fixed** (the first two points and the last one were fixed later that day, see [the next entry](#visible-messages-for-members-profiles-and-the-help-center--2026-12-24)):
  - After an edited article or tour draft is saved, the page scrolls only as far as the message, so the title of that card can be above the visible part.
  - "Moderate comments" in the admin article list opens the comments below the whole list, so it can look as if nothing happened.
  - Deleting a comment asks no question first.
  - Publishing an article or creating a tour opens the list without a message.
  - Member lists, admin members, the Help Center and profile buttons still show messages at the top.
- Frontend files (`tripLInk-next`): `libs/components/triplink/Reviews.tsx`, `Community.tsx`, `Common.tsx`, `Bookings.tsx` and `TourManagement.tsx`, `public/locales/en/common.json`, the new `tests/community-messages.test.cjs` and `tests/helpers/message-page.cjs` (shared by both message test files), `tests/booking-messages.test.cjs`, and `tests/profile-connections.test.cjs` (its stand-in for `Common.tsx` now has `useCardActions`).
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: the 29 new tests for reviews, articles and comments failed before the change, and so did four booking and tour tests (one new, three with added checks). The tests caught all 41 deliberate mistakes. The type check, non-fixing lint and a production build of a temporary copy passed. In a temporary Git copy with the change committed, all 245 frontend tests and the translation check passed. The [live check](postman/README.md#visible-messages-for-reviews-articles-and-comments) passed all 765 checks. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Visible messages for members, profiles and the Help Center — 2026-12-24

Frontend change, tests and documentation. No API, schema or permission change. Nestar shows short pop-ups for follows and likes, and only errors for admin members; its Help Center admin pages are placeholders that send nothing. TripLink keeps its messages on the page.

- **Before:** follower lists, the agents page, admin members and the Help Center showed messages above the whole list, often outside the visible page. Follower lists disappeared while they reloaded. "Save member" showed nothing when it worked. The favorite button said "Saved" even after a removal, and "Failed to fetch" in every language when the favorites could not be loaded. The Help Center window could open with an old error and showed new errors twice. After publishing an entry on page 2, page 1 opened.
- **Follower lists and agents:** the message appears on the card of that person, below the button, and the list stays in place while it reloads. Agents are sorted by followers, so a card can move after a follow; the page scrolls to it. If the card is on another page now, the message appears above the list.
- **Profiles:** follow and like show only failures, directly below the two buttons and one at a time.
- **Favorites:** the message below the button is "Added to favorites" or "Removed from favorites". It follows the answer of the API, also when the tour was saved in another window in the meantime. A loading error is translated and has a Retry button.
- **Admin members:** "Saved" or the reason appears below "Save member", also on a phone, where only a part of the table is visible. "Copy ID" has its message below that member. If the browser refuses the copy, the message says what to do; before, it was "Something went wrong!" in the selected language. "Refresh" without a connection shows the reason once instead of twice.
- **Help Center:** the window for creating and editing opens without a message and shows errors above its buttons. "Saved" appears on the entry. The page with a new entry opens: the last page for a FAQ (oldest first), the first page for a notice (newest first). Publishing and unpublishing keep the page. The window for deleting closes immediately, and the answer appears on the entry, or above the list when the entry is gone.
- **Admin articles:** "Moderate comments" opens the comments inside that article instead of below all articles, and the same button ("Close comments") closes them.
- **Edited articles and tour drafts:** after saving, the title of the card and the message are both visible if the card fits on the screen.
- **Two bugs fixed:**
  - "Save member" stayed disabled for members whose nickname has fewer than 3 or more than 20 characters. The form now follows the API: a new nickname needs 3–30 characters, and an older one with another length can stay. The nickname is sent only when the admin changed it.
  - Unfollowing the last person on page 2 showed "Not following anyone yet." without page buttons, although 12 people were still followed. The list now goes back one page. The Help Center does the same.
- **After a refusal:** the current data is loaded again and the reason stays visible.
- **How it works:** actions in `useCardActions()` accept a success text, which can depend on the answer of the API, and `whole`, which scrolls the whole card into view before its message. `useMessage()` is one place for the messages of several actions. `useExistingPage()` goes back to the last page that still exists.
- **Scrolling:** the Uzbek header is 110px high on screens from 1200px, higher than in the other languages. Messages therefore stop 120px below the top of the screen (before: 104px).
- **Found, not fixed** (the first two points were fixed later that day, see [outdated member edits](#outdated-member-edits-by-admins--2026-12-24) and [text fields](#text-fields-that-grow-with-their-text--2026-12-24)):
  - "Save member" always sends the role and status, so it can undo a change that another admin made in the meantime.
  - In the Help Center window, the text of "Content" covers a part of "Title", because the theme gives every text field a height of 48px. A longer text covers more: at 320px, three sentences covered the middle of "Title", so it could not be pressed there. With about 1,000 characters this also happened at 1100px. Comments, reviews, booking reasons, the shared chat and the AI assistant had the same problem.
  - The member page `/member` has no side margins.
  - If the connection breaks exactly between an action and the reload after it, follower lists, the agents page, profiles and the favorite button say "Unable to reach the server. Please retry.", although the action was saved. After "Retry" the button shows the right state. The lists for bookings, tours, reviews, articles and comments work the same way; admin members and the Help Center say "Saved".
- Frontend files (`tripLInk-next`): `libs/components/triplink/Common.tsx`, `Members.tsx`, `Profiles.tsx`, `AdminMembers.tsx`, `Community.tsx` and `TourManagement.tsx`, `libs/components/admin/cs/HelpCenterManager.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,uz}/common.json` (four new texts each), the new `tests/member-messages.test.cjs`, and the tests `admin-members`, `booking-messages`, `community-messages`, `form-errors`, `navigation-memory` and `helpers/message-page.cjs`.
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: 37 of the 38 new or changed frontend tests fail with the old components, and so do two older tests with added checks; the other one guards against a mistake made during this work. The tests caught all 85 deliberate mistakes. All 282 frontend tests, the type check, non-fixing lint, the translation check and a production build of a temporary copy passed. The [live check](postman/README.md#visible-messages-for-members-profiles-and-the-help-center) passed all 4,395 checks. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontends and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Text fields that grow with their text — 2026-12-24

Frontend change, tests and documentation. No API, schema or permission change. Nestar's theme has the same fixed height of 48px, but Nestar has no MUI fields with several lines and no working Help Center form.

- **Before:** the theme gave every outlined text field a height of 48px, also fields with several lines. Longer text spilled out above and below the field. It covered the label and the fields or buttons next to it, and the beginning of a long text could be hidden. An earlier fix covered only the workspace forms (profile, tours, articles, agent bookings).
- **Help Center:** "Content" shows 6 to 12 lines and then scrolls inside, so "Title" and "Save" stay free. Without the limit, a text with 10,000 characters would make the window about 7,300px high on a phone.
- **Comments, reviews and the reasons for cancelling or refunding a booking:** the field grows with the whole text.
- **Shared chat and AI assistant:** the field grows up to 4 lines and then scrolls inside. After sending a chat message it has one line again.
- **Unchanged:** fields with one line are still 48px high, and the workspace forms have the same heights as before.
- **How it works:** `multiline` in `MuiOutlinedInput` of the theme sets an automatic height with a minimum of 48px. New fields with several lines need no style of their own. Set `maxRows` when a button below the field must stay near.
- Frontend files (`tripLInk-next`): `scss/MaterialTheme/index.ts`, `libs/components/admin/cs/HelpCenterManager.tsx`, `scss/triplink.scss` (the part of the earlier fix that is no longer needed was removed), and the new `tests/multiline-fields.test.cjs`.
- Backend repository: `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: both new tests failed before the change and caught all six deliberate mistakes. All 284 frontend tests, the type check, non-fixing lint, the translation check and a production build of a temporary copy passed. The [live check](postman/README.md#text-fields-that-grow-with-their-text) passed all 232 checks in English and all 232 in Uzbek. Backend tests were not run again, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontends and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Outdated member edits by admins — 2026-12-24

API and frontend change, tests and documentation. Two new optional input fields and one new error message. No database schema or permission change. Nestar's `updateMemberByAdmin` overwrites without any check, so it had no example for this.

- **Before:** "Save member" always sent the role and the status that the page showed. If another admin had blocked the member in the meantime, saving a new role unblocked them without any message. With two saves at the same moment, the last one won. Renaming a deleted member stored a new deletion date.
- **API:** `MemberAdminUpdate` accepts `expectedMemberType` and `expectedMemberStatus`, the values that the admin saw. If the member has others by now, `updateMemberByAdmin` changes nothing and returns `CONFLICT` "The role or status of this member has changed. Check the current values and save again." A missing member is still `NOT_FOUND`.
- **Older requests:** both fields are optional. Requests without them work as before, but without this protection.
- **Frontend:** "Save member" sends only what the admin changed. With a new role or status it also sends both expected values. After a refusal the current values are loaded, and the reason is below the button, or above the table when the member left the filtered table.
- **How it works:** the expected values are part of the filter of `findOneAndUpdate`. The check and the save are one database step, so nothing can happen between them.
- **Why not `updatedAt`:** bookings, reviews and profile edits also change it. Saves would be refused for no reason, and a member could avoid being blocked by editing the profile again and again. Only admins can change the role and the status.
- **Not compared:** nicknames. If two admins rename the same member, the last one wins.
- **Order when deploying:** the API first, then the frontend. An older API refuses the new fields.
- **Found, not fixed:**
  - On a phone the member editor is as wide as the table (840px). While "Save member" is visible, the current role and status are outside the screen, so the admin has to swipe sideways to read them.
  - `yarn validate:contracts` in `tripLInk-next` stops at the start, because TypeScript 6 refuses the setting `moduleResolution: 'node'` in `scripts/validate-contracts.cjs`. A corrected temporary copy found no error in the 63 requests of the frontend.
- Backend files: `apps/trip-link/src/libs/dto/member/member.update.ts`, `apps/trip-link/src/components/member/member.service.ts`, `apps/trip-link/src/libs/enums/common.enum.ts`, `apps/trip-link/test/auth.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/components/triplink/AdminMembers.tsx`, `libs/types/triplink/index.ts`, `libs/triplink/errors.ts`, `public/locales/{en,kr,uz}/common.json` (one new text each), and the tests `admin-members`, `member-messages` and `form-errors`.
- Validation: unit 188/19, API 274/19 (four new tests) and batch 17/3; 286 frontend tests (two new, three changed). With only the two input fields added, the tests for an outdated edit and for two saves at the same moment failed; the five frontend tests failed before the change. The tests caught all 17 deliberate mistakes. Type checks and non-fixing lint in both repositories, the translation check and a production build of temporary copies passed. The [live check](postman/README.md#outdated-member-edits-by-admins) passed all 144 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontends and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Outdated edits of Help Center entries — 2026-12-24

API and frontend change, tests and documentation. One new optional input field and one new error message. No database schema or permission change. Nestar's Help Center administration is a placeholder without an API, so it had no example for this.

- **Before:** the editing window always sent all fields, including the publication status. If another admin had changed the entry in the meantime, their text was overwritten without any message, and an entry that they had taken offline was published again. With two saves at the same moment, the last one won.
- **API:** `HelpEntryUpdate` accepts `expectedUpdatedAt`, the `updatedAt` that the admin saw. If the entry has changed since then, `updateHelpEntry` saves nothing and returns `CONFLICT` "This entry has changed. Load the current version and try again." A deleted entry is still `NOT_FOUND`.
- **Older requests:** the field is optional. Requests without it work as before, but without this protection.
- **Frontend:** the editing window sends the time of the version that it shows. After a refusal it stays open with the typed text. The reason is above the buttons: "This entry has changed since you opened it. Copy your text, close this window and open the entry again." The list behind loads the current version, also when the entry was deleted.
- **How it works:** the expected time is part of the filter of `findOneAndUpdate`. The check and the save are one database step, so nothing can happen between them. The time works here because only admins change entries. For members it did not, see [the entry above](#outdated-member-edits-by-admins--2026-12-24).
- **Not compared:** "Publish", "Unpublish" and "Delete permanently" in the list. The first two send only the status, so they cannot overwrite a text. An admin can still publish or delete an entry without noticing that its text has just changed.
- **After a lost answer:** if an edit was saved but its answer did not arrive, a second "Save" shows the same reason. The admin's own text is already saved then.
- **Order when deploying:** the API first, then the frontend. An older API refuses the new field.
- **Found, not fixed:** in Chrome, dates on the Uzbek pages look like "2026 M12 24 03:22", because Chrome has no Uzbek month names.
- Backend files: `apps/trip-link/src/libs/dto/help-center/help-center.update.ts`, `apps/trip-link/src/components/help-center/help-center.service.ts` and `help-center.service.spec.ts`, `apps/trip-link/test/help-center.e2e-spec.ts`, `docs/help-center.md`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/components/admin/cs/HelpCenterManager.tsx`, `libs/types/triplink/index.ts`, `libs/triplink/errors.ts`, `public/locales/{en,kr,uz}/common.json` (one new text each), and the tests `member-messages` and `form-errors`.
- Validation: unit 189/19 (one new test), API 278/19 (four new tests) and batch 17/3; 288 frontend tests (two new). With only the input field added, the API tests for an outdated edit and for two saves at the same moment failed; both new frontend tests and the one for the new text failed before the change. The tests caught 13 of 14 deliberate mistakes. The other one changes nothing, because the API refuses `null` before that line. Type checks and non-fixing lint in both repositories, the translation check, the comparison of the frontend requests with the API (63 requests, with the corrected temporary copy of the script) and a production build of temporary copies passed. The [live check](postman/README.md#outdated-edits-of-help-center-entries) passed all 324 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontends and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Tour approval: only the version that the admin saw — 2026-12-24

API and frontend change, tests and documentation. One new optional input field and two new error messages. No database schema or role change. Nestar has no approval step for its listings, so it had no example for this.

- **Before:** the admin list showed only title, status, seats and bookings, so an admin published a tour without seeing its description, price or photos. If the agent changed the tour after the admin had looked at the list, the unseen version was published. And through the API, an agent could change the title, price or photos of a published tour without a new approval. The website never offered that.
- **API, approval:** `TourAdminUpdate` accepts `expectedUpdatedAt`, the `updatedAt` that the admin saw. If the tour has changed since then, `updateTourByAdmin` saves nothing and returns `CONFLICT` "This tour has changed. Check the current version and try again."
- **API, published tours:** `updateTour` refuses every change of the content of an `ACTIVE` or `SOLD_OUT` tour with `FORBIDDEN` "Published tours cannot be edited. Only their status can be changed." Cancelling still works. A resubmission (`ACTIVE` to `PENDING`) can still contain new content, because an admin checks it again.
- **Changed rule:** until now, a test explicitly allowed an agent to change the description of a published tour. That test now expects the refusal.
- **Older requests:** `expectedUpdatedAt` is optional. Approvals without it work as before, but without this protection.
- **Frontend, admin:** every tour has a "View tour" button. It shows the whole tour with the same content as the public page, and the decisions next to it (on phones below it). A waiting tour can only be published there, not in the list. If the agent has changed it in the meantime, it is not published. The current version appears with "This tour has changed since you opened it. Check the current version before you publish it."
- **Frontend, agent:** an agent who saves an edit after the approval sees "This tour is published, so it can no longer be edited." The typed text stays in the form.
- **How it works:** the time is compared inside the transaction that saves the approval. If the agent's change arrives between the check and the save, the transaction starts again and sees the new version. The website sends the time only when publishing. Returning a tour to draft or cancelling it must also work while an agent keeps editing.
- **Limits:** nobody can correct a typo in a sold-out tour or in a tour with confirmed bookings. The website had no button for that before either. A new review of a resubmitted tour also changes `updatedAt`, so an approval can be refused once although the content is the same.
- **Order when deploying:** the API first, then the frontend. An older API refuses the new field.
- **Found, not fixed:** (1) `updateTour` with only a `tourId` is accepted. It changes nothing except `updatedAt`, although the API has a message for empty updates. (2) On the public tour page, the headings "Included", "Excluded", "Transportation" and "Meals" are in English in all languages, because their translations are missing. (3) The admin tour list has no side margins.
- Backend files: `apps/trip-link/src/libs/dto/tour/tour.update.ts`, `apps/trip-link/src/libs/enums/common.enum.ts`, `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/test/tour.e2e-spec.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/components/triplink/TourManagement.tsx`, `libs/components/triplink/TourDetail.tsx` (the content became a component that both pages use), `apollo/admin/triplink.ts`, `libs/triplink/errors.ts`, `scss/triplink.scss`, `public/locales/{en,kr,uz}/common.json` (two new texts each), the new test `tour-approval`, and the tests `form-errors`, `booking-messages` and `tour-resubmission`.
- Validation: unit 189/19, API 284/19 (six new tests) and batch 17/3; 297 frontend tests (nine new). With only the input field added, four of the API tests failed. The API tests caught 9 of 10 deliberate mistakes and the frontend tests all 14. The one that was not caught changes nothing, because the service refuses `null` as well. Type checks and non-fixing lint in both repositories, the translation check, the comparison of the frontend requests with the API (63 requests, with the corrected temporary copy of the script) and a production build of temporary copies passed. The [live check](postman/README.md#tour-approval) passed all 198 checks, and the public tour page is the same as before, pixel by pixel.
- **Error found by the live check:** in the first version, the page crashed when the tour view closed. `scrollIntoView` returns a promise in current Chrome, and the effect passed it on to React. The simulated browser of the tests returns nothing there. The new tests now behave like Chrome; they failed with the same error before the correction.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontends and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Empty tour updates and incomplete waiting tours — 2026-12-24

API and frontend fix, tests and documentation. No change to the GraphQL schema, the database schema or the roles. Nestar's `updateProperty` has no such check, so it had no example for this.

- **Before:** `updateTour` with only a `tourId` was accepted and changed only `updatedAt`. After that, the approval of an admin could be refused although the tour looked the same. An agent could also remove all photos, departures or the itinerary of a tour that was waiting for approval. The tour did not become public, but the admin saw only a general message when publishing it.
- **Cause of both:** the transformed input always contains the field `tourStatus`, with the value `undefined` when it was not sent. The check for empty updates counted this field, and the check for the required content took it for the new status.
- **API:** only fields that were really sent count as changes. An empty update returns `BAD_REQUEST` "Provide at least one field to update!" A `PENDING` tour keeps at least one photo, one departure and one itinerary day; otherwise the API returns `BAD_REQUEST` "Bad Request" and saves nothing.
- **Frontend:** the tour form checks this before it sends anything: "A tour that is waiting for approval needs photos, departures and an itinerary. Return it to draft if you want to remove them."
- **Unchanged:** drafts can be incomplete, a waiting tour can be returned to draft or cancelled, and an incomplete waiting tour from before can be completed.
- **Not covered:** saving the form without a change still renews `updatedAt`, because the form always sends all fields.
- **Order when deploying:** any.
- **Found, fixed later that day** ([see below](#departures-keep-their-ids-when-a-tour-is-edited--2026-12-24)): saving a tour gives its departures new IDs, even when the dates stay the same. If an active tour with an open booking is resubmitted, edited in the form and published again, the agent can no longer confirm this booking: "This departure does not have enough seats left or can no longer be booked." Reproduced in a temporary copy with a disposable database.
- Backend files: `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/test/tour.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/components/triplink/TourManagement.tsx`, `public/locales/{en,kr,uz}/common.json` (one new text each) and `tests/tour-approval.test.cjs`.
- Validation: unit 189/19, API 286/19 (two new tests) and batch 17/3; 300 frontend tests (three new). All five new tests failed before the change, and the tests caught all 11 deliberate mistakes. Type checks and non-fixing lint in both repositories, the translation check and a production build of temporary copies passed. The [live check](postman/README.md#empty-tour-updates-and-incomplete-waiting-tours) passed all 90 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Departures keep their IDs when a tour is edited — 2026-12-24

API fix, tests and documentation. No change to the GraphQL schema, the database schema, the roles or the frontend. Nestar has no departures, so it had no example for this.

- **Before:** the tour form sends all departures without their IDs, so every save gave them new ones. If an active tour with an open booking was resubmitted, edited and published again, the agent could no longer confirm the booking, although seats were free. A traveler who still had the old tour page open could not book either.
- **API:** when `updateTour` saves departures, one with the same start and end keeps its ID. The number of seats and the order do not matter. If two departures have the same dates, each ID is used only once.
- **Moved departures stay new on purpose:** the traveler booked the old date and has not agreed to the new one. Such a booking still cannot be confirmed. The agent can reject it, and the traveler can cancel it.
- **Not covered:** a departure that is removed, saved and added again later gets a new ID.
- **Existing data:** the development database had no affected bookings. All 20 open bookings still found their departure, so nothing had to be repaired.
- **Order when deploying:** the API can be deployed alone.
- Backend files: `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: unit 189/19, API 293/19 (seven new tests) and batch 17/3; the 300 frontend tests also passed, without a change there. The four tests for kept departures failed before the change. The three tests for moved and replaced departures passed before as well; they make sure that the API does not keep too much. The tests caught all six deliberate mistakes. Type check, non-fixing lint and a production build of temporary copies passed. The [live check](postman/README.md#departures-keep-their-ids) passed all 24 checks, and the same script showed the error with the previous API.
- Not tested: other browsers and real phones.
- Cleanup: the temporary APIs, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## A separate message when the booked departure no longer exists — 2026-12-24

One new API message with its translations, tests and documentation. No change to the GraphQL schema, the database schema or the roles. Nestar has no bookings, so it had no example for this.

- **Before:** when an agent confirmed a booking whose departure was moved or removed, the API answered "This departure does not have enough seats left or can no longer be booked." That is also the answer for missing seats, so the agent could not see that adding seats or waiting would not help.
- **API:** `confirmBooking` answers `BAD_REQUEST` "The booked departure was moved or removed, so this booking can only be rejected." This does not depend on the tour status, because a moved or removed departure never gets its ID back.
- **Unchanged:** missing seats, a departure that has started and a tour that is not active keep the old text while the booked departure still exists. A tour that waits for approval can become active again.
- **How it works:** only after a failed confirmation, the API looks in the same transaction whether the tour still has the booked departure.
- **Frontend:** the new text in English, Korean and Uzbek. It appears on the card of the booking, below the buttons. No code change was needed.
- **Not covered:** the agent sees the message only after pressing "Confirm and reserve seats", and the traveler is not told that the departure was moved.
- **Order when deploying:** the frontend first or together with the API. An older frontend shows the new text in English in every language.
- Backend files: `apps/trip-link/src/libs/enums/common.enum.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `public/locales/{en,kr,uz}/common.json` (one new text each) and the tests `booking-messages` and `form-errors`.
- Validation: unit 189/19, API 295/19 (two new tests, three changed) and batch 17/3; 301 frontend tests (one new, one with a new case). The new and changed tests for a missing departure failed before the change. The test for the old text passed before as well; it makes sure that the new text does not appear too often. The API tests caught all four deliberate mistakes. Type checks and non-fixing lint in both repositories, the translation check and a production build of temporary copies passed. The [live check](postman/README.md#bookings-without-their-departure) passed all 40 checks.
- **One failed run before that:** in the first full API run, the chat test for the last 50 messages exceeded its limit of 30 seconds. The chat was not changed. Its suite passed alone, and in the second full run all 295 tests passed. The test sends 55 messages one after another and took 16.8 seconds there, so it can fail again when the shared test cluster is slow.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## A clear message when a traveler books a departure that no longer exists — 2026-12-24

One new API message, one frontend rule with translations, tests and documentation. No change to the GraphQL schema, the database schema or the roles. Nestar has no bookings, so it had no example for this.

- **Before:** if a departure was moved or removed while a traveler had the tour page open, `createBooking` answered "No data found!" and the page showed "This record is unavailable." That sounded as if the whole tour was gone, although the form had already loaded the current dates.
- **API:** if the tour is active but does not have the departure, `createBooking` answers `NOT_FOUND` "This departure was moved or removed. Check the current dates." The error code is the same as before.
- **Unchanged:** a tour that is not active or does not exist still answers "No data found!", so nothing is said about the departures of hidden tours. Missing seats and a departure that has started keep their own text.
- **Frontend:** `NOT_FOUND` normally shows one general text. This message is now shown instead, in English, Korean and Uzbek. The form already loaded the current dates after a refusal.
- **Order when deploying:** any. Until both parts are deployed, travelers see the old text.
- **Not covered:** travelers who have already booked are not told that their departure was moved.
- **Found, not fixed:** (1) the "Request booking" button on the tour page stays green when it is turned off, because the style of the booking box also applies to disabled buttons. (2) The tour page has no side margins at a width of 1100px.
- Backend files: `apps/trip-link/src/libs/enums/common.enum.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/triplink/errors.ts`, `public/locales/{en,kr,uz}/common.json` (one new text each) and the tests `booking-messages` and `form-errors`.
- Validation: unit 189/19, API 296/19 (one new test) and batch 17/3; 302 frontend tests (one new, one with new cases). The new and extended tests failed before the change, and the API test caught all three deliberate mistakes. Type checks and non-fixing lint in both repositories, the translation check and a production build of temporary copies passed. The [live check](postman/README.md#bookings-of-a-departure-that-no-longer-exists) passed all 40 checks, three times in a row.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Travelers see in My bookings that their departure no longer exists — 2026-12-24

Frontend change with translations, tests and documentation. In the backend, only a test and the documentation changed. Nestar has no bookings, so it had no example for this.

- **Before:** when an agent moved or removed a departure, "My bookings" still showed an open booking with the old date as if nothing had happened. The agent could no longer confirm it, but the traveler did not know that.
- **Frontend:** the booking shows "The booked departure was moved or removed, so the agent can no longer confirm this booking. You can cancel it below." above the reason and the cancel button, in English, Korean and Uzbek.
- **When it appears:** only for travelers, and only while the booking is `PENDING`, unpaid and before its departure date, so it can still be cancelled. It does not depend on the tour status, because a moved or removed departure never gets its ID back. A booking without tour data does not show it.
- **API:** no change. `getMyBookings` already sends the booked `tourDateId` and the current departures of the tour. A new test makes sure that it keeps doing so.
- **Limits:** the hint appears when the list is loaded, not while the page stays open. There is no notification. The agent still learns it only after pressing "Confirm and reserve seats".
- **Order when deploying:** the frontend can be deployed alone.
- **Found, not fixed:** `getMyBookings` sends the current content of the tour even while the agent is editing it or it waits for approval. In the live check, a traveler saw the new title of a tour that no admin had approved yet. Fixed later that day, see [the next entry](#travelers-no-longer-see-unapproved-tour-content--2026-12-24).
- Frontend files (`tripLInk-next`): `libs/triplink/rules.ts`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (one new text each) and the tests `booking-messages` and `migration`.
- Backend files: `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: 306 frontend tests (four new) and all 60 tests of the booking suite (two new). Three of the new frontend tests failed before the change; the fourth makes sure that agents and admins do not get the hint. The two new API tests passed before as well, because the API was not changed. The frontend tests caught all six deliberate mistakes. The other API suites and the unit and batch tests were not rerun, because no backend code changed. Type checks and non-fixing lint in both repositories, the translation check and a production build of temporary copies passed. The [live check](postman/README.md#hint-in-my-bookings-for-a-missing-departure) passed all 27 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Travelers no longer see unapproved tour content — 2026-12-24

Backend change with tests and documentation. No change to the GraphQL schema or the roles, and no frontend change. The database schema of tours has one new internal field. Nestar has no bookings and no tour approval, so it had no example for this.

- **Before:** a resubmission overwrote the approved content of a tour. `getMyBookings` and `getMyReviews` then sent travelers the new content before an admin had approved it. This affected all 21 fields that an agent can edit, not only the title that the website shows. If the tour was cancelled before the approval, the unapproved content stayed there for good.
- **API:** travelers get the content that was approved last, until an admin approves the new version. This also applies while the tour is back in draft and after it was cancelled. `tourStatus`, `updatedAt`, ratings and counters are still the current ones.
- **Departures:** travelers get only the approved departures that still exist. The hint for a missing departure in "My bookings" therefore still works, and new departures stay hidden until the approval.
- **Unchanged:** the four lists of agents and admins send the current content. All public lists, favorites and visited tours already contained only published tours.
- **How it works:** the resubmission stores the approved content in `approvedVersion` of the tour, in the same transaction. The approval deletes it. The field is not part of the API. A new tour field does not compile until it is added to the list in `approved-tour.ts`.
- **Tours resubmitted before this change:** they have no stored version. While such a tour is `DRAFT` or `PENDING`, travelers get `tourData: null`, so the website shows "Tour unavailable" and no hint until the approval. The development database had no such tour with a booking or review; production was not checked. A tour that was cancelled before this change still shows its last content, because the approved content is no longer known.
- **Order when deploying:** the API can be deployed alone. No migration is needed.
- **Found, not fixed:** when a tour is cancelled, its open bookings stay `PENDING` or `CONFIRMED`, and the website does not tell the traveler that the tour was cancelled. Fixed later that day, see [the next entry](#cancelling-a-tour-closes-its-open-bookings--2026-12-24).
- Backend files: `apps/trip-link/src/libs/utils/approved-tour.ts` (new), `apps/trip-link/src/schemas/Tour.model.ts`, `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/src/components/review/review.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: unit 189/19, API 302/19 (four new tests) and batch 17/3. The four new tests failed before the change and caught all eight deliberate mistakes. The test for the missing departure now changes the tour status through the API instead of writing it into the database. Type check, non-fixing lint and a production build of temporary copies passed. The frontend tests were not rerun, because no frontend code changed. The [live check](postman/README.md#unapproved-tour-content-stays-hidden) passed all 72 checks.
- Not tested: other browsers, real phones and the admin pages in the browser. The admin lists were checked through the API.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Cancelling a tour closes its open bookings — 2026-12-24

Backend and frontend change with translations, tests and documentation. No change to the GraphQL schema, the database schema or the roles. Nestar has no bookings, so it had no example for this.

- **Before:** when an agent or admin cancelled a tour, its open bookings stayed as they were. Nobody could confirm or pay them any more, a paid booking kept its money until an admin noticed it, and the website did not tell the traveler anything.
- **API:** the cancellation now closes the open bookings in the same transaction, so either everything is saved or nothing:

  | Booking | Result |
  | --- | --- |
  | `UNPAID`, `PENDING` or `CONFIRMED` | `CANCELLED`, with the `cancellationReason` "The tour was cancelled." |
  | `PAID`, and the trip has not begun | `CANCELLED` and `REFUNDED`, with a `refundReference` and the `refundReason` "The tour was cancelled." |
  | `PAID`, and the trip has begun | No change. An admin decides about the refund. |
  | `COMPLETED`, or closed earlier | No change |

- **Seats:** the seats of confirmed bookings return to their departure, and `tourBookingCount` goes down.
- **Bookings at the same moment:** `createBooking` now also writes the tour (only its internal version). Before, 2 of 108 bookings in a test were saved on a tour that had just been cancelled. A payment at the same moment is either saved first and then refunded, or refused with `CONFLICT`.
- **Speed:** bookings of the same tour now wait for each other. A single booking took 126 ms instead of 102 ms. With 10 travelers at once the slowest took about 2 s (before: up to 0.9 s), with 20 about 4.5 s (before: up to 1.9 s). All bookings succeeded.
- **Frontend:** before a tour is cancelled, the agent or admin reads what happens to the bookings. The two reasons that the API writes itself ("The tour was cancelled." and "Expired unpaid booking after departure.") are translated; reasons of members stay as they were written. A paid booking that stays open shows "The tour was cancelled. An admin decides about the refund." to the traveler, the agent and the admin. All texts exist in English, Korean and Uzbek.
- **Tours cancelled before this change:** their open bookings stay open. An admin can close them by sending `updateTourByAdmin` with `CANCELLED` again through the API; the website has no button for it. The development database had no such booking; production was not checked.
- **Limits:** there is no notification. The traveler sees the change when the list is loaded. Refunds are simulated, like all payments.
- **Order when deploying:** deploy the API first, or both together. The new question describes what the new API does.
- Backend files: `apps/trip-link/src/components/tour/tour.service.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/src/libs/utils/refund-reference.ts` (new), `apps/trip-link/src/libs/enums/common.enum.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/triplink/rules.ts`, `libs/components/triplink/Bookings.tsx`, `libs/components/triplink/TourManagement.tsx`, `public/locales/{en,kr,uz}/common.json` (four new texts each), the tests `booking-messages` and `migration`, and `tests/helpers/message-page.cjs`.
- Validation: unit 189/19, API 310/19 (eight new tests), batch 17/3 and 311 frontend tests (five new). Seven of the eight new API tests and all five new frontend tests failed before the change; the eighth makes sure that a failed cancellation changes nothing. Three older API tests and two older frontend fixtures were adapted, because they used open bookings on a cancelled tour. The API tests caught all eight deliberate mistakes and the frontend tests all ten. Type checks and non-fixing lint in both repositories, the translation check and production builds of temporary copies passed. The [live check](postman/README.md#bookings-of-a-cancelled-tour) passed all 74 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Admins can filter bookings by tour status — 2026-12-24

Backend and frontend change with translations, tests and documentation. The GraphQL schema has one new optional input field. No change to the database schema or the roles. Nestar has no bookings; its admin property list filters by the status of the property, and this filter follows the same structure.

- **Before:** a paid trip that has begun stays open when its tour is cancelled, because an admin has to decide about the refund. The admin list could only filter by booking status and payment status, so these bookings were mixed with all other paid ones.
- **API:** `AdminBookingSearch` accepts the optional `tourStatus`. It works together with all other filters. `CONFIRMED`, `PAID` and tour status `CANCELLED` find exactly the bookings that wait for a refund decision.
- **Speed:** the API first finds the tours with this status and then their bookings. With 20,000 bookings and 2,000 tours this took about 0.05 s. Joining the tour of every booking took 2.2 s and found the same bookings.
- **Frontend:** the admin list has a third filter, "Tour status", and the button "Show open refund decisions", which sets all three filters. After a refund the booking leaves the list, and "Saved" stays visible. The texts exist in English, Korean and Uzbek. The three filters now share one component.
- **Unchanged:** travelers and agents have the same two filters as before. Their inputs refuse the new field.
- **Limits:** a booking whose tour no longer exists is not found with a tour status. The number of open decisions is not shown. Added later that day, see [the entry below](#admins-see-how-many-refund-decisions-are-open--2026-12-24).
- **Order when deploying:** deploy the API first. With the old API, the new filter and the button show an error; the rest of the page works.
- **Found, not fixed:** an admin can only decide for a refund. If there is none, nobody can close the booking: after the trip, `completeBooking` returns `BAD_REQUEST` "Not Allowed Request!", because the tour is cancelled. The booking stays in this list. Fixed later that day, see [the next entry](#admins-can-decline-a-refund--2026-12-24).
- Backend files: `apps/trip-link/src/libs/dto/booking/booking.input.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `apollo/admin/triplink.ts`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (two new texts each) and the test `booking-messages`.
- Validation: unit 189/19, API 312/19 (two new tests, one extended), batch 17/3 and 313 frontend tests (two new, one extended). All of them failed before the change. The API tests caught all six deliberate mistakes and the frontend tests all twelve; two of these were missed at first, so a check was added that every filter keeps the choices of the others. Type checks and non-fixing lint in both repositories, the translation check and production builds of temporary copies passed. The [live check](postman/README.md#admin-bookings-by-tour-status) passed all 63 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable databases dropped after an exact-name check, temporary files deleted. `uploads/` was not used.

## Admins can decline a refund — 2026-12-24

Backend and frontend change with translations, tests and documentation. The GraphQL schema has one new mutation, one new input type and two new optional booking fields; the database schema has the same two fields. No change to the roles and no migration. Nestar has no bookings, so it had no example for this.

- **Before:** a paid booking whose trip had begun when its tour was cancelled could only be closed with a refund. This also affected trips that ended normally, if the agent cancelled the tour before completing them.
- **API:** `declineRefundByAdmin` takes the booking and a reason (3–500 characters). It works for a `CONFIRMED`, `PAID` booking of a `CANCELLED` tour after the trip has ended. The booking becomes `COMPLETED` and stays `PAID`. The reason and the time are saved in `refundDeclineReason` and `refundDeclinedAt`.
- **Refusals:** `BAD_REQUEST` before the trip has ended or if the tour is not cancelled, `CONFLICT` for a booking in another state, `NOT_FOUND` for an unknown booking, `FORBIDDEN` for travelers and agents.
- **Seats:** the seats and the booking count of the tour do not change, because the trip took place.
- **Afterwards:** the traveler can write a review. It is not public, because public reviews only show active and sold-out tours. An admin can still refund the booking later; it then stays `COMPLETED`.
- **Two admins at the same moment:** if the refund is saved first, declining returns `CONFLICT`. If declining is saved first, the refund still succeeds, with the same result as a later refund. If both decline, one is saved and the other gets `CONFLICT`.
- **How it works:** `completeBooking` of the agent and the new mutation share one function, so their rules cannot drift apart.
- **Frontend:** the admin sees "Decline refund" next to "Simulate refund" once the trip has ended. Both use the same reason field, and a question comes first. The traveler, agent and admin then see "Refund declined:" with the reason. After a later refund only the refund is shown. The texts exist in English, Korean and Uzbek.
- **Limits:** there is no notification. A refund cannot be undone.
- **Order when deploying:** deploy the API first. The new website asks for the new fields, so with the old API the booking lists do not load.
- **Found, not fixed:** `npm run validate:contracts` in `tripLInk-next` stops with the TypeScript error TS5107 (`moduleResolution=node10` is deprecated). It did so before this change as well.
- Backend files: `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/src/components/booking/booking.resolver.ts`, `apps/trip-link/src/libs/dto/booking/booking.input.ts`, `apps/trip-link/src/libs/dto/booking/booking.ts`, `apps/trip-link/src/schemas/Booking.model.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `apollo/admin/triplink.ts`, `apollo/user/triplink.ts`, `libs/types/triplink/index.ts`, `libs/triplink/rules.ts`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (three new texts each), `scripts/contract-fixtures.cjs` and the tests `booking-messages` and `migration`.
- Validation: unit 189/19, API 318/19 (six new tests), batch 17/3 and 316 frontend tests (three new, two extended). All of the new and extended tests failed before the change. The API tests caught all nine deliberate mistakes and the frontend tests all twelve. Type checks and non-fixing lint in both repositories, the translation check and production builds of temporary copies passed. A temporary copy of the contract check with the TypeScript error silenced found no errors in 64 documents and 23 inputs. The [live check](postman/README.md#declined-refunds) passed all 95 checks.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable database dropped after an exact-name check. `uploads/` was not used.

## Admins see how many refund decisions are open — 2026-12-24

Frontend change with translations, tests and documentation. No change to the API, the database or the roles. Nestar uses the same totals for the pages of its admin lists, but its menu has no number, so it had no example for this.

- **Before:** an admin had to open the bookings and press "Show open refund decisions" to find out whether there were any.
- **Admin menu:** "Bookings" shows the number on every admin page, on phones after opening the menu. Screen readers read "Open refund decisions: 3". The text exists in English, Korean and Uzbek.
- **Bookings page:** the button shows the same number, for example "Show open refund decisions (3)".
- **What is counted:** the `CONFIRMED`, `PAID` bookings of `CANCELLED` tours, the same filter as the list behind the button. This includes trips that are still running: they can be refunded, but not declined yet.
- **How it works:** `getAllBookingsByAdmin` already returned the total. The new query asks for one booking per page and reads only the total.
- **When it updates:** when an admin page opens, after every booking action, also a refused one, and when the button is pressed.
- **Without a number:** if there are no open decisions or the number cannot be loaded, nothing is shown and the page works as before.
- **Limits:** the number does not update while a page stays open. After cancelling a tour, it is only correct on the next page.
- **Order when deploying:** the frontend can be deployed alone, if the API already has the tour status filter.
- **Found, not fixed:** in Uzbek the menu entry "Yordam markazi: savol-javoblar" (Help Center: FAQs) is wider than the admin menu and is cut off.
- Frontend files (`tripLInk-next`): `apollo/admin/triplink.ts`, `libs/components/admin/AdminMenuList.tsx`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (one new text each), the tests `booking-messages` and `admin-menu` (new), and `tests/helpers/message-page.cjs`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: 324 frontend tests (eight new, one extended). They caught all twelve deliberate mistakes. Type check, non-fixing lint, the translation check and a production build of a temporary copy passed. The backend tests were not rerun, because no backend code changed. The live check with the real API, a disposable database and headless Chrome passed all 35 checks: admins in English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px, and a traveler and an agent in English at 1100px, whose pages never ask for the number.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable database dropped after an exact-name check. `uploads/` was not used.

## Statistics for admins — 2026-12-24

Backend change with tests and documentation. The GraphQL schema has one new query and one new output type. No change to the database or the roles, and no frontend change. Nestar has no statistics, dashboard or bookings, so only its module structure served as an example.

- **Before:** no API returned totals of the platform, so an admin dashboard could not show real numbers.
- **API:** `getStatisticsByAdmin` takes no input and returns nine totals:

  | Field | Meaning |
  | --- | --- |
  | `memberCount` | All accounts except deleted ones, including admins |
  | `userCount`, `agentCount` | Travelers and agents among them |
  | `tourCount` | Tours of every status |
  | `publicTourCount` | `ACTIVE` and `SOLD_OUT` tours |
  | `pendingTourCount` | Tours that wait for approval |
  | `bookingCount` | Bookings of every status |
  | `paidAmount` | Total price of the bookings that are paid and not refunded |
  | `refundedAmount` | Total price of the refunded bookings |

- **Not called revenue:** TripLink has no commission, so `paidAmount` is what travelers paid in simulated payments, not income of the platform.
- **Security:** only active admins. The query returns totals, no names or records.
- **Speed:** three queries that only read, one each for members, tours and bookings. With 20,001 bookings, 5,003 members and 2,001 tours the whole request took 168 ms (median of 20), compared with 145 ms for `getCurrentMember`.
- **Limits:** the three queries do not share one moment, so the totals can differ slightly if something is saved in between. There are no figures per month or per agent.
- **Order when deploying:** the API can be deployed alone. No migration is needed.
- **Found, not fixed:** the booking test "are never left behind by bookings, confirmations and payments at the same moment" needs 28–30 s, and its limit is 30 s. It timed out in the full run and passed alone twice. The committed version without this change took just as long and also timed out in one of two runs.
- Backend files: `apps/trip-link/src/components/statistics/statistics.{module,resolver,service}.ts` (new), `apps/trip-link/src/libs/dto/statistics/statistics.ts` (new), `apps/trip-link/src/components/components.module.ts`, `apps/trip-link/test/statistics.e2e-spec.ts` (new), `docs/postman/README.md`, this log, and the local `AGENTS.md`.
- Validation: unit 189/19, API 323 of 324 in 20 suites (six new tests; the one timeout is described above) and batch 17/3. The new tests failed before the change and caught all ten deliberate mistakes. Type check, non-fixing lint and a production build of a temporary copy passed. The [live check](postman/README.md#admin-statistics) passed all 8 checks.
- Cleanup: the temporary API stopped, the disposable database dropped after an exact-name check. `uploads/` was not used.

## Split of the slow booking test — 2026-12-24

Test change with documentation. No change to the API, the database, the roles or the frontend. Nestar has no bookings, so it has no matching test.

- **Before:** the booking test "are never left behind by bookings, confirmations and payments at the same moment" ran six rounds, one for each delay before the cancellation. Together they needed 28–30 s, and the limit for one test is 30 s, so full runs sometimes timed out.
- **Now:** every delay (0, 10, 20, 30, 40 and 50 ms) is its own test with the same checks. In the full run each took 3.9–4.5 s. A failure now also names the delay. The limit of 30 s is unchanged.
- **Other slow tests:** the slowest test in the full run took 19.1 s. It is the chat test for the last 50 messages, which exceeded the limit once before.
- Backend files: `apps/trip-link/test/booking.e2e-spec.ts`, this log, and the local `AGENTS.md`.
- Validation: API 329/20 in one full run. In a temporary copy where `createBooking` only read the tour instead of writing to it, all six tests failed because open bookings were left behind. Type check and non-fixing lint passed. Unit, batch and frontend tests were not rerun, because none of their code changed.

## Admin dashboard — 2026-12-24

Frontend change with tests and documentation. It uses the existing queries `getStatisticsByAdmin` and `getAllBookingsByAdmin`. No change to the API, the database or the roles. Nestar's admin start page only forwards to the members list, as TripLink's did before, so there was no example.

- **Before:** `/_admin` forwarded to the members list, and no page showed the totals of the platform.
- **Now:** `/_admin` is a dashboard with two parts:
  - **Needs a decision:** the number of tours waiting for approval and of open refund decisions. Each links to its list, which opens already filtered (`/_admin/tours?status=PENDING` and `/_admin/bookings?decisions=open`). The entries in the menu open the whole lists.
  - **Totals:** members, tours, bookings, paid and refunded amounts, with a note that payments are simulated and the amounts are not income of the platform.
- **Errors:** if the totals cannot be loaded, the page shows the error and "Retry". If only the number of refund decisions fails, the totals stay and "—" with a hint replaces that number, because an old number would look like the current one.
- **Links:** "Dashboard" is the first entry of the admin menu. The admin logo and "Admin management" open the dashboard instead of the members list.
- **Security:** only active admins. Travelers and agents see "You do not have access to this page.", and their pages never ask for the numbers.
- **Contract check repaired:** `npm run validate:contracts` stopped with the TypeScript error TS5107. It now accepts the old module setting (`ignoreDeprecations: '6.0'`) and knows the statistics query: 66 documents, 23 variable fixtures, 0 errors.
- **Order when deploying:** the API with `getStatisticsByAdmin` first, then the frontend.
- **Found, not fixed:** the new texts add about 0.9 kB to each translation file. Korean and Uzbek pages now have about 129 kB of page data, just over the 128 kB from which `next build` prints a warning. These pages also carry the English texts; the home page already avoids this with `libs/triplink/serverSideTranslations.ts`. At 320px in Uzbek, "Chiqish" (Logout) in the admin header is cut off; the header was not changed.
- Frontend files: `pages/_admin/index.tsx`, `pages/_admin/{tours,bookings}/index.tsx`, `libs/components/admin/Dashboard.tsx` (new), `libs/components/admin/AdminMenuList.tsx`, `libs/components/layout/LayoutAdmin.tsx`, `libs/components/Top.tsx`, `libs/components/triplink/{Bookings,TourManagement,Workspace}.tsx`, `apollo/admin/triplink.ts`, `libs/types/triplink/index.ts`, `scss/triplink.scss`, the three `common.json`, `scripts/validate-contracts.cjs`, `tests/admin-dashboard.test.cjs` (new), `tests/{admin-menu,workspace-profile}.test.cjs` and `tests/helpers/message-page.cjs`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: 334 frontend tests (ten new, five changed). All 27 deliberate mistakes were caught. Type check, non-fixing lint, the translation check, the contract check and a production build of a temporary copy passed. The backend tests were not rerun, because no backend code changed. The live check with the real API, a disposable database and headless Chrome passed all 45 checks: admins in English at 390px and 1100px, Korean at 390px, and Uzbek at 320px and 1100px, and a traveler, an agent and a visitor who is not signed in. Its first run showed that the Uzbek links did not wrap at 320px, which was fixed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, the disposable database dropped after an exact-name check. `uploads/` was not used.

## Smaller Korean and Uzbek pages — 2026-12-24

Frontend change with tests and documentation. No change to the API, the database, the roles or the visible texts. Nestar loads its texts the standard way on every page, so there was no example.

- **Before:** 22 pages sent every English text along with the Korean or Uzbek ones. Their page data had 128–129 kB, and `next build` printed 44 warnings about it.
- **Now:** they use the helper `libs/triplink/serverSideTranslations.ts`, as the home page already did. It sends an English text only when its translation is missing. Today none is missing.
- **Result per Korean or Uzbek page:** page data 68 kB instead of 128 kB, compressed about 22 kB instead of 36 kB. English pages keep their size. `next build` prints no warning about page data.
- **Unchanged:** a missing translation still shows the English text.
- **For new pages:** import `serverSideTranslations` from the helper, not from `next-i18next`. A test checks every page and allows at most 100 kB.
- **Found, not fixed:** in Uzbek, the admin menu entry "Yordam markazi: savol-javoblar" is cut off, and at 320px so is "Chiqish" (Logout) in the admin header.
- Frontend files: the import in 22 files in `pages/` (all pages with texts except the home page), `tests/localization.test.cjs` and `tests/helpers/message-page.cjs`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: all 334 frontend tests. The size test for About and Help Center now covers every page; it failed before the change and caught all nine deliberate mistakes. Type check, non-fixing lint, the translation check and a production build of a temporary copy passed. In that build all 75 generated pages were identical to the previous ones apart from the embedded texts. The backend tests were not rerun, because no backend code changed. The live check with the real API, a disposable database and headless Chrome passed all 65 checks: 19 pages in three languages, as a visitor or an admin, showed the same text as the previous build, and switching the language or following a link showed the same text as a full load.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, both frontends and Chrome stopped, the disposable database dropped after an exact-name check. `uploads/` was not used.

## Cut-off Uzbek labels in the admin area — 2026-12-26

Frontend style change with documentation. No change to the API, the database, the roles or the texts. Nestar's admin area has the same global style for links, so there was no example.

- **Before:** in Uzbek, the menu entry "Yordam markazi: savol-javoblar" was cut off at every width, because a global style (`scss/app.scss`) keeps every link on one line. In the header, "Chiqish" (Logout) was cut off at 320 and 344px, and at 360px its button stuck out by 5px.
- **Now:** entries in the admin menu may wrap; in Uzbek this one takes two lines. At 360px and narrower, the admin header hides the profile picture and its two buttons have less side padding. This applies to all three languages.
- **For new links with long texts:** set `white-space: normal`, because of the global style.
- Frontend file: `scss/triplink.scss`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: all 334 frontend tests, type check, non-fixing lint, the translation check and a production build of a temporary copy passed. There is no new automated test, because the test environment has no layout. Instead, the header and the menu were measured in headless Chrome with the real API and a disposable database, at 12 widths from 320 to 1100px in three languages. Before the change all 12 Uzbek measurements failed; afterwards all 36 passed, and undoing any of the three rules was noticed. The wrapped entry opens its page, and "Chiqish" signs out. The backend tests were not rerun, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, frontend and Chrome stopped, both disposable databases dropped after an exact-name check. `uploads/` was not used.

## Chat messages no longer slow down with more people online — 2026-12-26

Change in the chat server with tests and documentation. No change to the frames, the database, the roles or the website. Nestar's gateway sends messages without checking the accounts, so there was no example.

- **Before:** before every broadcast the server checked the account and session of each connected person one after another. All messages wait in one queue, so with 20 people online one message took about 1.8 seconds.
- **Now:** it checks them all at the same time and sends the message after the last check.

| People online | Before | Now |
| --- | --- | --- |
| 1 | 178 ms | 171 ms |
| 2 | 265 ms | 170 ms |
| 5 | 533 ms | 177 ms |
| 10 | 968 ms | 180 ms |
| 20 | 1835 ms | 199 ms |

- These are medians of six messages each, measured with real connections and the shared test database. Another database gives other times.
- **Unchanged:** the same checks before every broadcast, the order of the messages, and who gets them. A blocked member is disconnected. A member whose access token has expired stays connected but gets no room data.
- **For later changes:** `validRecipients` must leave out members with an expired token itself, because their connection stays open. The first draft forgot this and none of the existing chat tests noticed, so there is now a test for it.
- **Slow test:** "retains the last 50 messages in stable broadcast order and returns them on reconnect" took 15 to 19 seconds of its 30 and now takes 0.8. It still sends 55 real messages, but checks each account in the database only once; other tests cover the check before every message.
- Files: `apps/trip-link/src/socket/socket.gateway.ts`, `socket.gateway.spec.ts` in the same folder, `apps/trip-link/test/socket.e2e-spec.ts`, `docs/shared-chat.md`, this log and the local `AGENTS.md`.
- Validation: 191 unit tests in 19 suites (two new), 329 API tests in 20 suites and 17 batch tests in 3 suites. Type check, whole-repository non-fixing lint and a production build of a temporary copy passed. Seven of eight deliberate mistakes were caught. The eighth, leaving out the check for closed connections in `validRecipients`, changes nothing, because `broadcast` checks this again. The frontend tests were not rerun, because no frontend code changed.
- Not tested: more than 20 people at once, and real Postman requests.
- Cleanup: the temporary copies were deleted, and the tests dropped their disposable databases. `uploads/` was not used.

## Live check of the shared chat — 2026-12-26

Check of the running API with documentation. No change to the code, the API, the database, the roles or the website. Nestar's chat has no sign-in, so there was no example.

- **Why:** the first live run of the chat never tested a blocked member and used a specially made 2-second token. The chat server has also changed since then.
- **Result:** all 30 checks passed with two USERs, an AGENT and an ADMIN.
  - A blocked or signed-out member gets no further messages and is disconnected at the next activity in the room.
  - After the real 15 minutes, a member stays connected but gets no messages until the token is renewed. The history then contains the missed ones.
- **Found, not fixed:** when a member renews the token, the room gets `info` with `joined`, although the member never left. The website ignores these frames.
- **No Postman examples:** Postman collection files cannot hold WebSocket requests. The frames, results and steps for repeating them are in [docs/postman](postman/README.md#shared-chat--live-run-2026-12-26). A script sent them, not the Postman app.
- Files: `docs/postman/README.md`, `docs/shared-chat.md`, this log and the local `AGENTS.md`.
- Validation: `git diff --check` and a search for tokens in the documents. The automated tests were not rerun, because no code changed.
- Not tested: the Postman app itself and more than one server.
- Cleanup: the temporary API stopped, the disposable database dropped after an exact-name check, and the temporary copy deleted. `uploads/` was not used.

## No "joined" notice when a member renews the token — 2026-12-26

Change in the chat server with a test and documentation. No change to GraphQL, the database, the roles or the website. Nestar's chat cannot renew a token, so there was no example.

- **Before:** when a connected member renewed the access token, about every 15 minutes, the room got `info` with `joined`, although the member never left. The live check of the chat found this.
- **Now:** the room gets `joined` only for a new connection, also for another tab of the same member. After a renewal it gets only `presence`, which brings the current name and photo.
- **Website:** no change needed, because it ignores `info` frames.
- Files: `apps/trip-link/src/socket/socket.gateway.ts`, `socket.gateway.spec.ts` in the same folder, `docs/shared-chat.md`, `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: 192 unit tests in 19 suites (one new), 329 API tests in 20 suites and 17 batch tests in 3 suites. Type check and whole-repository non-fixing lint passed. The new test failed before the change and caught all four deliberate mistakes. The frontend tests were not rerun, because no frontend code changed.
- Not tested: another live run and real Postman requests.
- Cleanup: the temporary copy was deleted, and the tests dropped their disposable databases. `uploads/` was not used.

## Blocked members leave the chat at once — 2026-12-26

Change in the API with tests and documentation. No change to GraphQL, the database, the permissions or the website code. Nestar's chat has no account checks, so there was no example.

- **Before:** a member who was blocked while connected stayed in the chat until the next activity in the room. They received no messages, but appeared online.
- **Now:** when an admin saves another status or role, the chat checks all connections of that member at once, with the same account check as before. Blocked and suspended members get `FORBIDDEN`, deleted members and those with another role `UNAUTHENTICATED`; all are disconnected with code 1008. Other changes, such as a name, keep the connection.
- **Effect on the website:** it is connected to the chat on all normal pages and signs people out when the chat refuses them. A blocked member is therefore signed out in all tabs at once, not at the next activity.
- **Expired token:** the member first gets `ACCESS_TOKEN_EXPIRED`. The website then fails to renew the token and signs out. Another client could stay connected, but without room data, as before.
- **Not included:** signing out other devices. Their chat connections are still closed at the next activity.
- **For later changes:** call `recheckMember` in `socket.gateway.ts` after every new way to take access away from a member.
- **Found, not fixed:** the website signs a blocked member out without saying why.
- Files: `apps/trip-link/src/socket/socket.gateway.ts`, `socket.module.ts` and `socket.gateway.spec.ts`, `apps/trip-link/src/components/member/member.service.ts` and `member.module.ts`, `apps/trip-link/test/socket.e2e-spec.ts`, `docs/shared-chat.md`, `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: 193 unit tests in 19 suites (one new), 333 API tests in 20 suites (four new) and 17 batch tests in 3 suites. Type check, whole-repository non-fixing lint and production builds of temporary copies passed. The new unit test caught all four deliberate mistakes, and without the new call the test for a blocked member failed. The live check with the real API, a disposable database and headless Chrome passed all 15 checks ([results](postman/README.md#blocked-members-leave-the-chat-at-once)). The frontend tests were not rerun, because no frontend code changed.
- Not tested: real Postman requests, other browsers and more than one server.
- Cleanup: the temporary API, website and Chrome stopped, the disposable database dropped after an exact-name check, and the temporary copies deleted. `uploads/` was not used.

## Website says why it signed a member out — 2026-12-26

Change in the website with tests and documentation. No change to the API, the database, the roles or the permissions. Nestar's website has no such message, so there was no example.

- **Before:** the website signed a blocked member out without saying why. The same happened after a new role or when the session was ended on another device.
- **Now:** a message appears at the bottom left, on phones across the bottom, in English, Korean and Uzbek. Below "You were signed out." it says one of two things:
  - "This account is not available." for blocked and suspended members.
  - "Your session is unavailable. Please sign in again." in all other cases, with a link to the login page that leads back to the same page.
- **All tabs:** every open tab shows the same message. The reason is part of the sign-out version in `localStorage` that the tabs already shared.
- **When it disappears:** when the member closes it, clicks its login link, signs in again or reloads the page.
- **No message:** after the member's own logout or password reset, and for visitors who were not signed in.
- **Limit:** a member who is blocked while the website is closed sees no message on the next visit. The reason then appears when they try to sign in.
- **For later changes:** pass a reason to `clearAuthentication` for every sign-out that the member did not ask for.
- **Found, not fixed:** the older test "Apollo never refreshes permission errors and never retries expiry twice" in `tests/auth-refresh.test.cjs` can fail when a new second begins while it runs. It did so before this change as well.
- Frontend files (`tripLInk-next`): `libs/auth/runtime.ts`, `libs/auth/index.ts`, `apollo/store.ts`, `apollo/client.ts`, `libs/triplink/useChat.ts`, `libs/uploads/index.ts`, `libs/components/triplink/Session.tsx`, `pages/_app.tsx`, `scss/triplink.scss`, `public/locales/{en,kr,uz}/common.json` (one new text each), the new test `signed-out` and the test `chat`.
- Backend files: `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: 345 frontend tests (11 new). Type check, non-fixing lint and a production build of a temporary copy passed. The tests caught 17 of 18 deliberate mistakes; the other one has no effect, because the reason is already saved at that point. The check with the real API, a disposable database and headless Chrome passed all 33 checks, in all three languages at 320, 390 and 1100px ([results](postman/README.md#blocked-members-leave-the-chat-at-once)). The backend tests were not rerun, because no backend code changed.
- Not tested: other browsers and real phones.
- Cleanup: the temporary API, website and Chrome stopped, the disposable database dropped after an exact-name check, and the temporary copies deleted. `uploads/` was not used.

## Sign-in test no longer fails by chance — 2026-12-26

Change in one test file of the website with documentation. No change to the website itself, the API, the database, the roles or the permissions. Nestar's website has no tests, so there was no example.

- **Before:** the test "Apollo never refreshes permission errors and never retries expiry twice" sometimes failed. Its stand-in created a new token on every read. When a new second began between two reads, the tokens differed, and the website correctly assumed that another request had already renewed the token.
- **Now:** the stand-in keeps one token until it is renewed, as the website does.
- **New test:** if another request has already renewed the token, the website uses that token and does not renew it again. No sign-in test checked this before.
- **For later changes:** a stand-in for `getJwtToken` must return the same token until the test renews it.
- **Found, not fixed:** after its tests finish, `tests/auth-refresh.test.cjs` stays open for about 10 more seconds because of a timer in Apollo Client. This makes the full run slower, but no result is wrong.
- Frontend file (`tripLInk-next`): `tests/auth-refresh.test.cjs`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: 346 frontend tests (one new), type check and format check passed. A new second was made to begin at every point where the file reads the clock: before, a test failed at 2 of 104 points, now at none of 93. The tests caught all seven deliberate mistakes in `apollo/client.ts`. The backend tests were not rerun, because no backend code changed.
- Cleanup: the temporary copies were deleted. No server or database was used.

## Website tests are faster and no longer depend on a free computer — 2026-12-26

Change in the tests of the website with documentation. No change to the website itself, the API, the database, the roles or the permissions. Nestar's website has no tests, so there was no example.

- **Leftover timer:** `auth-refresh` and `signed-out` stayed open for about 10 seconds after their tests, because Apollo Client waited to suggest its browser extension. Both now turn this off. Alone they take about 1 and 3 seconds instead of 11 each.
- **Compiling once:** the helper `browsing-memory.cjs` compiled the same website files again for every test. Now it does so once for each test file. The three slowest files need 8.8 seconds of processor time instead of 15.4.
- **Failures by chance:** the tests for the messages on bookings, members and articles waited a fixed 80 milliseconds. On a busy computer the page was sometimes not ready by then. Now they wait for 16 short rounds. When the computer is slow, the rounds take longer too.
- **Full run:** only a little faster, because the slowest file mostly waits on purpose. With another program using most of the processor, it took 35 seconds instead of 38.
- **For later changes:** in the message tests, use `page.message` or `until` for something that should appear, and `page.settle` when nothing should change. Do not wait a fixed time.
- **Found, not fixed:** no test notices when the lock against sending twice in `useAction` (`Common.tsx`) is missing. This was so before as well.
- Frontend files (`tripLInk-next`): `tests/auth-refresh.test.cjs`, `tests/signed-out.test.cjs`, `tests/helpers/browsing-memory.cjs` and `tests/helpers/message-page.cjs`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: 346 frontend tests, type check and format check passed. In 12 runs with artificial pauses, 13 tests failed before the change and none after it; six more runs of the final files also passed. The tests caught 13 of 14 deliberate mistakes in the website; the other one is the gap above. The backend tests were not rerun, because no backend code changed.
- Not included: splitting the slowest files so that their parts run at the same time.
- Cleanup: the temporary copies were deleted. No server or database was used.

## Tests for double clicks — 2026-12-26

Change in the tests of the website with documentation. No change to the website itself, the API, the database, the roles or the permissions. Nestar has no protection against double sending, so there was no example.

- **Before:** the website already sent only one request on a double click, but the tests did not notice when a lock was missing. This was so for the shared lock in `useAction` (`Common.tsx`) and for the locks of the chat, the security settings and the active sessions.
- **How the website prevents it:** a lock stops a second click in the same instant, and the disabled button stops later clicks until the answer arrives. In the chat, Enter does not use the button, so the lock matters most there.
- **Now:** existing tests click twice and expect one request, for nine booking actions, three tour actions, the actions on articles, comments and reviews, follows, favorites, new recovery codes and signing out another device. The chat test presses Enter twice.
- **New test:** a double click on "Request booking" sends one booking, and another booking is possible afterwards.
- **For later changes:** use `page.doubleClick` in the message tests for every new button that sends something, and check the number of requests. It also checks that the button is disabled while sending.
- **Limit:** the tests cover one browser tab. The same action in two tabs depends on the rules of the API.
- Frontend files (`tripLInk-next`): `tests/helpers/message-page.cjs` and the tests `booking-messages`, `community-messages`, `member-messages`, `chat`, `security-auth` and `auth-sessions-ui`.
- Backend files: this log and the local `AGENTS.md`.
- Validation: 347 frontend tests (one new), type check and format check passed. Before the change, a trial turned every click in the message tests into a double click: 335 requests of 30 different actions, none doubled. Each protection was then removed once in a temporary copy, and the tests noticed all seven changes. Six runs with artificial pauses passed. The backend tests were not rerun, because no backend code changed.
- Cleanup: the temporary copies were deleted. No server or database was used.

## Hint for a second open booking of the same departure — 2026-12-26

Change in the API and the website with tests and documentation. No change to the database, the roles or the permissions. Nestar has no bookings, so there was no example.

- **Before:** a traveler could book the same departure again, for example in a second tab, and the website said nothing about the earlier booking. If the agent confirmed both, both took seats.
- **Now:** the booking form shows "You already have an open booking for this departure." with the code, people and status of each open booking, and a link to My bookings. It is translated into Korean and Uzbek.
- **Only a hint:** a second booking stays possible, because travelers cannot add people to a booking. If the bookings cannot be loaded, the form works as before.
- **What it lists:** `PENDING` and `CONFIRMED` bookings of the chosen departure. A booking that was just made has its own message, so it is left out there.
- **When it loads:** when the form opens, after each new booking and when the traveler comes back to the tab. Only a USER on an `ACTIVE` tour loads it.
- **API:** `getMyBookings` accepts the optional search field `tourId`, as `getAgentBookings` already did.
- **Order:** update the API before the website. With the old API the hint does not appear, but booking works.
- **For later changes:** in the website tests, compare the text of an element and not the element itself. When such a check fails, Node describes the whole page, which took 106 seconds here.
- **Limits:** the hint looks at the 100 newest bookings of the traveler for this tour. For one person, the English text says "1 people", as My bookings already does.
- Backend files: `apps/trip-link/src/libs/dto/booking/booking.input.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `apollo/user/triplink.ts`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (two new texts each) and `tests/booking-messages.test.cjs`.
- Validation: 193 unit, 334 API (one new), 17 batch and 352 frontend tests (five new). Type checks, non-fixing lint, the contract check and a production build of a temporary copy passed. The tests caught all four deliberate mistakes in the API and 15 of 16 in the website; the other one has no effect, because Apollo Client already handles that error itself. The hint tests also passed in 12 runs under load. The check with the real API, a disposable database and headless Chrome passed all 45 checks ([results](postman/README.md#hint-for-a-second-open-booking)).
- Not included: a notice for agents that two requests come from the same traveler.
- Cleanup: the temporary API, website and Chrome stopped, the disposable database dropped after an exact-name check, and the temporary copies deleted. `uploads/` was not used.

## Notice for agents about other open bookings of a traveler — 2026-12-26

Change in the API and the website with tests and documentation. No change to the database, the roles or the permissions. Nestar has no bookings, so there was no example.

- **Before:** an agent could not see that two requests came from the same traveler, because the booking card does not show who booked. If the agent confirmed both, both took seats.
- **Now:** a request that the agent can confirm shows the traveler's other open bookings for the same departure, with code, people and status. The notice is translated into Korean and Uzbek.
- **Only a notice:** the agent can still confirm both, because travelers cannot add people to a booking and may need a second one.
- **Always complete:** the API finds the other bookings, so a filter or another page of the list does not hide them.
- **API:** each booking in `getAgentBookings` has the new field `otherOpenBookings` with the traveler's other `PENDING` and `CONFIRMED` bookings at this agent for this departure. In the lists of travelers and admins it is `null`.
- **Order:** update the API before the website. The old API refuses the new field, so agents could not load their bookings at all.
- **Limit:** when a traveler books again while the agent's list is open, the notice appears after the list loads again. This also happens after every action.
- Backend files: `apps/trip-link/src/libs/dto/booking/booking.ts`, `apps/trip-link/src/components/booking/booking.service.ts`, `apps/trip-link/test/booking.e2e-spec.ts`, `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Frontend files (`tripLInk-next`): `libs/types/triplink/index.ts`, `apollo/user/triplink.ts`, `libs/components/triplink/Bookings.tsx`, `public/locales/{en,kr,uz}/common.json` (two new texts each) and `tests/booking-messages.test.cjs`.
- Validation: 193 unit, 335 API (one new), 17 batch and 356 frontend tests (four new). Type checks, non-fixing lint, the contract check and a production build of a temporary copy passed. The tests caught all nine deliberate mistakes in the API and all eleven in the website; one of these only after a check was made stricter. The check with the real API, a disposable database and headless Chrome passed all 33 checks ([results](postman/README.md#notice-for-agents-about-other-open-bookings)).
- Not included: a notice for admins, and the name of the traveler on the card.
- Cleanup: the temporary API, website and Chrome stopped, the disposable database dropped after an exact-name check, and the temporary copies deleted. `uploads/` was not used.

## Booking tests split into four files — 2026-12-26

Change in the API tests with documentation. No change to the app, the API, the database, the roles, the permissions or the website. Nestar has only the default test file, so there was no example.

- **Before:** `booking.e2e-spec.ts` had 2,476 lines and took 254 of the 255 seconds of a full API run. All other files were finished after 137 seconds, so three of the four workers waited for it.
- **Now:** the same 87 tests are in four files that run at the same time. Each takes 60 to 75 seconds, and a full run takes about three minutes.

| File in `apps/trip-link/test/` | Content | Tests |
| --- | --- | --- |
| `booking.e2e-spec.ts` | Booking, seats, payment, expiry and lists | 30 |
| `booking-tour-edits.e2e-spec.ts` | Bookings of tours that are edited or approved again | 24 |
| `booking-cancelled-tours.e2e-spec.ts` | Bookings of cancelled tours | 14 |
| `booking-refunds.e2e-spec.ts` | Completed trips and refunds | 19 |
| `booking-test-support.ts` | Shared setup and helpers, no tests | – |

- **Only moved:** a line-by-line comparison found no missing or changed test.
- **Own database:** each file starts its own app with its own disposable database and removes it afterward.
- **Same load:** still at most four files at a time. More splitting would gain almost nothing, because all four workers are now busy until the end.
- **For later changes:** `jest booking` runs all four files, `jest booking.e2e` only the first one. Put a new booking test into the file of its topic, and a helper that several files need into `booking-test-support.ts`. A new test file calls `useBookingApp()` once in its `describe`.
- **Limit:** in Git, the moved tests appear as new lines in the new files.
- Backend files: the five files above, this log and the local `AGENTS.md`.
- Validation: 335 API tests in 23 suites passed in 179 seconds. Two earlier runs of the same files in a temporary copy took 189 and 174 seconds; the first one was slower because Jest did not know the times of the new files yet. Type check and non-fixing lint passed. One deliberate mistake in the API for each of the four files was caught. The unit, batch and frontend tests were not rerun, because none of their code changed.
- Cleanup: the temporary copies were deleted, and no test database was left behind.

## Apollo Server 6 and GraphQL 17 — 2026-12-27

Dependency upgrade of the API with small code changes, tests and documentation. No change to the GraphQL schema, the database, the roles or the permissions.

- **Why:** Apollo Server 5 required a version of `@graphql-tools/utils` with a known weakness (GHSA-c4qx-w738-7hr3). Production packages now have no known advisory.
- **Packages:** `@apollo/server` 5.5.4 → 6.0.1, `graphql` 16.15.0 → 17.1.0, `@as-integrations/express5` 1.1.2 → 2.0.0, `@nestjs/apollo` and `@nestjs/graphql` 14.2.2 → 14.3.0, `graphql-upload` 15.0.2 → 18.0.3.
- **Override:** `@nestjs/apollo` 14.3.0 officially supports only Apollo Server 5. The override in `package.json` lets it use version 6. Remove it when `@nestjs/apollo` names version 6 itself. The old override for `graphql-upload` is gone.
- **Uploads:** `graphql-upload` 18 also fixes two weaknesses that `npm audit` did not list (GHSA-5vm7-vc2x-p3w2 and GHSA-qwwm-252j-9whw). Its files are now imported as `.mjs`.
- **Visitors who leave:** Apollo Server 6 reports `REQUEST_ABORTED` when a client leaves before the answer. The website cancels requests when a visitor changes the page, so the log would have filled with false errors. The API does not log this code. Started actions still finish completely.
- **Error texts:** only GraphQL's own English texts changed ([list](backend-acceptance.md#apollo-server-6-and-graphql-17--2026-12-27)).
- **Node:** the apps need Node 22.18 or later. The server image `node:22-bookworm-slim` may be cached in an older version; run `docker compose pull` before the deployment. Later that day the containers [moved to Node 24](#node-24-in-docker-and-the-contract-check--2026-12-27).
- **Jest:** the three Jest configurations load `graphql/index.mjs` first (`setupFiles`). Without it, most test files fail with "Cannot require() ES Module in a cycle".
- **Lock file:** `npm install` with npm 11 removes `node_modules/mongoose/node_modules/gcp-metadata` from `package-lock.json`, and `npm ci` with npm 10, as on the server, then fails with "Missing: gcp-metadata@7.0.1 from lock file". This was already so before the upgrade. The entry was put back by hand; do this after every `npm install`, or install with npm 10. No longer needed [since the move to Node 24](#node-24-in-docker-and-the-contract-check--2026-12-27).
- **Website:** `npm run validate:contracts` in `tripLInk-next` failed with the new API; it was [adapted later that day](#node-24-in-docker-and-the-contract-check--2026-12-27). The website itself is not affected.
- Backend files: `package.json`, `package-lock.json`, `apps/trip-link/src/app.module.ts`, `apps/trip-link/src/components/member/member.resolver.ts`, `apps/trip-link/src/libs/utils/graphql-upload.ts`, `apps/trip-link/test/app.e2e-spec.ts` (two new tests), `apps/trip-link/test/jest-e2e.json`, `apps/batch/test/jest-e2e.json`, `README.md`, `docs/account-security.md`, `docs/backend-acceptance.md`, this log and the local `AGENTS.md`.
- Validation: 193 unit, 337 API and 17 batch tests, and the checks in [backend acceptance](backend-acceptance.md#apollo-server-6-and-graphql-17--2026-12-27). The frontend tests were not rerun, because no website code changed.
- Cleanup: the temporary servers stopped and the disposable databases dropped after an exact-name check.

## Node 24 in Docker and the contract check — 2026-12-27

Configuration change for the three containers, a fix in one development script of the website, and documentation. No change to the API, the GraphQL schema, the database, the roles or the pages.

- **Why:** Node 22 gets no more security updates after 30 April 2027. Node 24 gets them until 30 April 2028 and is the version used for development.
- **Containers:** the API, the batch app and the website now use `node:24-bookworm-slim`.
- **Why not Node 26:** its image no longer contains Yarn, which the website container needs. Move to it before April 2028 and install Yarn in the container first.
- **Lock file:** the containers now have npm 11, like the development computer. It accepts `package-lock.json` with and without the entry for `gcp-metadata`, so nothing has to be put back after `npm install`.
- **Contract check:** `npm run validate:contracts` in `tripLInk-next` stopped, because it loaded another copy of GraphQL 17 than the Nest packages. It now loads GraphQL by name. In GraphQL 17, `coerceInputValue` also no longer reports errors, so some wrong inputs, such as `direction: 1` instead of `"ASC"`, would have passed unnoticed; the script now uses `validateInputValue`. Result: 67 documents, 23 inputs, 0 errors.
- **On the server:** pull the new commits, then run in each repository `docker compose pull` and `bash deploy.sh`. `deploy.sh` does not renew the batch container; run `docker compose up -d --force-recreate triplink-batch` for it. Do not leave it on Node 22: its npm 10 refuses the lock file after the next `npm install` with npm 11.
- **Limit:** not tested in the Docker image itself, because Docker was not running. All checks used the Node and npm versions of the image (24.24.0 and 11.21.3) on macOS.
- Backend files: `docker-compose.yml`, `README.md`, this log and the local `AGENTS.md`. Frontend files: `docker-compose.yml`, `scripts/validate-contracts.cjs`.

| Check on Node 24.24.0 | Result |
| --- | --- |
| Backend tests | 193 unit, 337 API and 17 batch tests passed |
| Frontend tests, type check, lint | 356 tests passed, no errors |
| Contract check with four deliberate mistakes | All found |
| The containers' own install and build commands, in new folders | Passed |
| The same commands in folders installed and built with Node 22, as on the server | Passed; packages and API build identical to the new folders |
| Built website and built API in a browser | 46 pages as visitor, USER, AGENT and ADMIN; sign-in, photo upload, booking, confirmation, payment and chat without errors |

- Cleanup: the temporary servers and Chrome stopped, the disposable databases dropped after an exact-name check, and the temporary copies deleted.

## Profile updates with null — 2026-12-27

Fix in the API with tests and documentation. No change to the GraphQL schema, the database, the roles or the website.

- **Before:** `updateMember` with `null` for the nickname, full name, photo, country, description or favorite destinations ended in `INTERNAL_SERVER_ERROR`. The input accepted `null`, but the code expected a text or a list. Nothing was saved. The website never sends `null`, so only other clients saw this.
- **Now:** the API returns `BAD_REQUEST` and names the field, as `updateMemberByAdmin` does. All other update requests already refused `null`.
- **Unchanged:** an empty text or list clears the photo, country, description and destinations. `passwordChange: null` means no password change.
- **Found, not changed:** nine search filters treat `null` as a value and then return an empty list: `featured` in `getTours` and `getAllToursByAdmin`, `minimumRating` and `minimumAvailableSeats` in `getTours`, and `reviewRating` in the five review lists. The website never sends `null` there. Fixed later that day, see [the entry](#null-in-search-filters--2026-12-27).
- **Found, not changed:** after an unexpected error, the API sends its internal text to the client, in production too (fixed later that day, see [the next entry](#internal-error-texts--2026-12-27)).
- Backend files: `apps/trip-link/src/libs/dto/member/member.update.ts`, `apps/trip-link/test/auth.e2e-spec.ts` (two new tests), `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: the new test for `null` failed before the change and passes now. 193 unit, 339 API and 17 batch tests, type check and non-fixing lint passed. A script sent `null` for each of the 203 optional fields in 34 GraphQL requests to the real API, before and after the change: only the six profile fields changed ([live results](postman/README.md#profile-updates-with-null)). The frontend tests were not rerun, because no website code changed.
- Cleanup: the temporary server stopped, the disposable databases dropped after an exact-name check, and the temporary copies deleted.

## Internal error texts — 2026-12-27

Fix in the API with tests and documentation. No change to the GraphQL schema, the error codes, the HTTP status, the database, the roles or the website.

- **Before:** when a GraphQL request failed unexpectedly, the client got the internal text of the error, in production too. When the API could not reach the database, this was the address of the database server. The website never showed these texts, because it has its own text for `INTERNAL_SERVER_ERROR`.
- **Now:** clients get "Something went wrong!". The API log keeps the full text. This is also so during development: when a request fails in Postman, look into the log.
- **Unchanged:** every text that the API sends on purpose, from an `HttpException` or from a `GraphQLError` with its own code. REST requests and the chat already hid internal texts.
- **Rule:** throw an `HttpException` for every text that clients should see. The text of a plain `Error` appears only in the log.
- Backend files: `apps/trip-link/src/libs/utils/graphql-error.ts`, `apps/trip-link/src/app.module.ts`, `apps/trip-link/src/libs/utils/graphql-error.spec.ts` (three new tests), `apps/trip-link/test/app.e2e-spec.ts` (one new test), `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: the two new tests for hidden texts failed without the fix. The other two check that intended texts stay. Together they found three deliberate mistakes in the fix. 196 unit, 340 API and 17 batch tests, type check and non-fixing lint passed. The versions before and after the change got the same requests at the same time: only the texts of the five unexpected errors differ, and both logs contain the same errors ([live results](postman/README.md#internal-error-texts-stay-in-the-log)). The frontend tests were not rerun, because no website code changed.
- Cleanup: the temporary servers stopped, the disposable databases dropped after an exact-name check, and the temporary copies deleted.

## Null in search filters — 2026-12-27

Fix in the API with tests and documentation. No change to the GraphQL schema, the database, the roles or the website.

- **Before:** nine search filters returned an empty list when a client sent `null`: `featured` in `getTours` and `getAllToursByAdmin`, `minimumRating` and `minimumAvailableSeats` in `getTours`, and `reviewRating` in the five review lists. The code only checked whether the filter was left out, so it searched for the value `null`. The website never sends `null` there.
- **Now:** `null` means "no filter", as in the other searches. The AI assistant uses the same tour search, so it finds tours again when a client sends `null` in its `search`.
- **Unchanged:** real values, including `false` and `0`, and the refusal of invalid values. The seven ID filters of `getAllBookingsByAdmin` and `getAllReviewsByAdmin` still refuse `null`, so that a missing ID never shows every record.
- **Found, not changed:** `commentStatus` in `getAllCommentsByAdmin` also refuses `null`, although the status filters of the other lists accept it. Changed later that day, see [the next entry](#null-for-the-comment-status--2026-12-27).
- **Rule:** check optional search filters with `!= null`, not `!== undefined`.
- Backend files: `apps/trip-link/src/components/tour/tour.service.ts` and `apps/trip-link/src/components/review/review.service.ts` (five conditions each), `apps/trip-link/test/tour.e2e-spec.ts` and `apps/trip-link/test/review.e2e-spec.ts` (five new tests each), `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: all ten new tests failed without the fix. With one condition reverted at a time, exactly the test for that condition failed. 196 unit, 350 API and 17 batch tests, type check and non-fixing lint passed. A script sent `null` for each of the 203 optional fields in 34 GraphQL requests to the versions before and after the change: only the nine filters changed ([live results](postman/README.md#null-in-search-filters)). The assistant was checked with a temporary test, because a real answer needs a Gemini key. The frontend tests were not rerun, because no website code changed.
- Cleanup: the temporary servers stopped, the disposable databases dropped after an exact-name check, and the temporary copies deleted.

## Null for the comment status — 2026-12-27

Fix in the API with a test and documentation. No change to the GraphQL schema, the database, the roles or the website.

- **Before:** `getAllCommentsByAdmin` returned `BAD_REQUEST` for `commentStatus: null`, although the status filters of the other lists treat `null` as "no filter". The website never sends this filter.
- **Now:** `null` lists active and deleted comments, as if the filter was left out. Only the seven ID filters of `getAllBookingsByAdmin` and `getAllReviewsByAdmin` still refuse `null`.
- Backend files: `apps/trip-link/src/components/comment/comment.service.ts` (one condition), `apps/trip-link/test/comment.e2e-spec.ts` (one new test), `docs/article-comments.md`, `docs/postman/README.md`, this log and the local `AGENTS.md`.
- Validation: the new test failed before the change and passes now. It also checks that `ACTIVE` and `DELETE` list only the matching comments; the older test had just one comment in its article, so it could not show this. 196 unit, 351 API and 17 batch tests, type check and non-fixing lint passed. The versions before and after the change got the same requests at the same time: only the answer to `null` differs ([live results](postman/README.md#null-for-the-comment-status)). The frontend tests were not rerun, because no website code changed.
- Cleanup: the temporary servers stopped, the disposable databases dropped after an exact-name check, and the temporary copies deleted.

## Tests for the admin member and review lists — 2026-12-27

Tests and documentation only. No change to the API, the GraphQL schema, the database, the roles or the website.

- **Before:** no test noticed when one of eight filters in these lists stopped working: `memberType`, `memberStatus` and `text` in `getAllMembersByAdmin`; `reviewStatus`, `reviewRating`, `bookingId`, `userId` and `agentId` in `getAllReviewsByAdmin`. There was also no test that only admins can open the review list, which contains hidden and deleted reviews too. All of this worked correctly.
- **Now:** six tests for the member list and eight for the review list check every filter, the order, the pages and the total. One of them checks that the review list refuses everyone but admins.
- **Rule:** a test for a filter needs at least one record that the filter has to leave out. Otherwise it also passes without the filter.
- **Found, not changed:** ten filters in other lists have no test either: `text` in `getAgents`, `getAgentTours` and `getAllToursByAdmin`, `categories` in `getAllToursByAdmin`, `agentId` in `getAllBookingsByAdmin`, `reviewRating` in `getTourReviews`, `getMyReviews` and `getAgentReviews`, `reviewStatus` in `getMyReviews`, and `noticeStatus` in `getAllHelpEntriesByAdmin`.
- Backend files: `apps/trip-link/test/auth.e2e-spec.ts` (six new tests; its helper `listMembers` now accepts filters), `apps/trip-link/test/review.e2e-spec.ts` (eight new tests), this log and the local `AGENTS.md`.
- Validation: the new tests pass with the unchanged API. In a temporary copy, 28 details were broken one at a time, such as a filter, the order, the page or the role check; each time at least one new test failed. To find the filters without a test, a temporary probe repeated every list call of the API tests without each of its filters. Which of the remaining filters the unit tests cover was checked by breaking them one at a time. 196 unit, 365 API and 17 batch tests, type check and non-fixing lint passed. The frontend tests were not rerun, because no website code changed.
- Cleanup: the disposable databases dropped after an exact-name check, and the temporary copies deleted.
