# Live Postman verification — auth, signup, sessions and chat (2026-12-17)

These are **live** results: real requests to a running TripLink API, not mocks or automated-test responses. They were sent by a Node script over HTTP and WebSocket, not from the Postman app, because no Postman CLI or API access was available. The HTTP results are saved as Postman examples in an importable collection. Postman collection files cannot hold WebSocket requests, so the chat results are recorded below.

- Collection: [triplink-auth-sessions-live-2026-12-17.postman_collection.json](triplink-auth-sessions-live-2026-12-17.postman_collection.json): 28 requests, 26 saved examples, each named `… (live)`.
- Scope: the recipes in [backend acceptance](../backend-acceptance.md#signup-login-and-authentication), [authentication](../authentication.md#api-and-postman-recipes) and [shared chat](../shared-chat.md#postman-websocket-verification).

## How the run was made

- A task-owned API was started from source (`apps/trip-link/src/main.ts`, no build) on `127.0.0.1:3017`. It used `NODE_ENV=test` and the uniquely named database `tl_pmlive_6b22eae060b915565c23373a`, and the run confirmed the server connected to exactly that database. Throwaway JWT secrets were generated for the run, so its tokens are useless against any other server. `FRONTEND_ORIGINS` was `http://localhost:3000`. AI, SMTP and social providers were off.
- Fixtures, all nicknames starting `pmlive-`:
  - USER: created by signup.
  - ADMIN: created by signup, then its `memberType` was set to ADMIN directly in the disposable database. Public signup and the API cannot create the first ADMIN.
  - AGENT: created by signup, then promoted with `UpdateMemberByAdmin`.
- Afterwards the server was stopped and the database was dropped after an exact-name check; a cluster check found 0 leftover test databases. No development records, counters, uploads or existing servers were touched.
- Access tokens, refresh cookies and connection strings were never printed or saved. In the examples they appear as `<redacted access token>` and `triplink_refresh=<redacted refresh token>`. IDs and nicknames in the examples belong to deleted fixtures; do not reuse them.

## Results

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

## Chat (WebSocket) results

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

6. **Expiry and re-authentication (fault-injected).** Waiting 15 minutes was impractical, so this step used a 2-second token for the USER's real session, signed with the test server's throwaway secret. This is the same method `apps/trip-link/test/socket.e2e-spec.ts` uses. After expiry, `getMessages` returned the error below and the socket stayed open:

   ```json
   {"event":"error","data":{"code":"ACCESS_TOKEN_EXPIRED","message":"Access token expired"}}
   ```

   Sending `{"event":"reauthenticate","data":{"token":"<fresh access token, same member>"}}` returned `authenticated` for the same `_id`, then history.
7. **Different member.** `reauthenticate` with another member's token returned `UNAUTHENTICATED`, and the socket closed with code 1008.

## Re-running in Postman

1. Start your own TripLink API on a free port against a new, uniquely named disposable database. Use [the test suites](../../apps/trip-link/test/) as the reference for creating it and verifying its name. Do not use port 3007 or development records.
2. Import the collection. Create a Postman environment, for example `TripLink disposable`, and select it. The login and signup scripts store `userToken`, `adminToken`, `agentToken`, `staleAgentToken`, `userMemberId` and `agentMemberId` there. Environment values stay on your machine; do not share or export them.
3. Set the collection variables: `baseUrl` to your test server, and fresh values for `userNick`, `adminNick` and `agentNick` on every run. `origin` must be listed in that server's `FRONTEND_ORIGINS`.
4. Run folder 1 in order. After "Setup — Signup ADMIN candidate", set that member's `memberType` to `ADMIN` directly in the disposable database, then run "Login — ADMIN fixture". Run folders 2 and 3 in order. The refresh and logout requests use Postman's cookie jar for that host.
5. For chat, open a Postman WebSocket request to `ws://<host>:<port>/chat` and send the frames above, using the tokens from your environment.
6. Clean up: close WebSocket clients, stop your server, verify the disposable database's exact name before dropping it, delete the task-owned environment values, and clear the host's cookies in Postman.

Rate limits apply to signup and login: 30 per IP per minute, and 10 per nickname per 15 minutes.
