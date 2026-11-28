# FestiQO Project Workflow

This document describes how the current codebase runs, how its users move through the product, and how to develop, verify, and deploy it. The repository is split into a React/Vite frontend (`frontend/`) and an Express 5/Mongoose API (`backend/`). MongoDB is the system of record.

## Project at a glance

FestiQO is a college-fest operations platform. It connects public event discovery and participant registration to organizer administration, QR ticket check-in, quizzes and competitions, certificates, and participant communications. It has three authenticated roles—student, volunteer, and admin—plus public visitor and certificate verification experiences.

**Core journey:** Organizers configure the fest and publish events → students register and receive tickets → volunteers scan tickets at entry → organizers run quizzes and publish results → participants receive notifications and certificates.

The frontend is a presentation and interaction layer; business rules, eligibility, state transitions, scoring, persistence, and protected file delivery are enforced by the API. This file is a workflow and system overview rather than a line-by-line code reference; endpoint schemas and detailed security behavior remain in the linked backend docs.

## 1. System flow

```text
Browser (React, Vite)
  ├─ public pages and role-specific workspaces
  ├─ domain API clients in frontend/src/api/services/
  └─ HTTP requests to /api/v1 (access JWT + refresh cookie)
          │
          ▼
Express API (backend/src/app.ts)
  ├─ CORS, security headers, request ID
  ├─ public health checks; database readiness gate
  ├─ session authentication and role authorization
  ├─ route → controller → validator → service
  ├─ MongoDB via Mongoose; Socket.IO for private live notices
  └─ Gmail API and Cloudinary when configured
```

The frontend keeps route composition in `frontend/src/App.tsx`, shared authentication in `AuthContext.tsx`, endpoint calls in `src/api/services/`, and request/token handling in `src/api/client.ts`. `src/api.ts` is the frontend API facade. Feature UI is grouped under `src/features/`; shared components are under `src/shared/`. Global styles load in the order declared in `src/main.tsx`.

The backend starts at `backend/src/server.ts`. `src/app.ts` applies middleware and mounts the `/api/v1` routes. Domain routes call controllers; controllers parse request input and delegate to services; services enforce workflow rules and read/write Mongoose models. Shared middleware handles authentication, authorization, CSRF origin checks, database availability, request IDs, and errors.

Successful API responses use `{ success: true, data }`; errors use `{ success: false, message, error: { code }, requestId }`. Protected requests send `Authorization: Bearer <access token>`; browser requests also include credentials for the HTTP-only refresh cookie.

## 2. Startup and sign-in

1. On page load, `AuthProvider` calls `/auth/refresh` to restore the session. The refresh token is in an HTTP-only cookie; the short-lived access token stays in frontend memory.
2. If refresh succeeds, the user and role determine the workspace. If it fails, the user remains signed out. Protected routes send unauthenticated users to sign-in and prevent cross-role access.
3. Login checks the account and password, creates a hashed refresh session, and returns an access token. Refresh rotates the session token; reuse of a revoked token revokes the user's sessions. Logout revokes the current session.
4. Student sign-up requests an email OTP at `/auth/signup/request-otp`; verification at `/auth/signup/verify-otp` creates a student account and signs the user in. Public sign-up cannot create admins or volunteers.
5. Password reset uses a one-time email code. Password reset and OTP email require the Gmail API credentials described in [Configuration](#configuration-and-integrations).
6. Admin accounts are provisioned with `npm run admin:create` from `backend/`. Before running it, set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (16–128 characters), and optionally `ADMIN_NAME` in `backend/.env`; the script is non-interactive. Admins create volunteer accounts from the workspace; the generated password is shown once, and activation is managed by an admin.

The access token includes the user role and is checked against the active account. Admin-only and volunteer-only actions are enforced by backend middleware as well as frontend routing.

## 3. Product workflows by role

### Public visitor

- The landing page reads published event data and fest dates from the API. Event details and fest dates have public read routes.
- Visitors can browse the public event list and open account registration or sign-in. Registration for events requires a student account.
- Certificate verification is public and checks the certificate's public ID and current status.

### Student participant

1. Sign up and verify email, then sign in. The workspace loads the student's eligible quizzes, tickets, notifications, and dashboard data from the API.
2. Browse published events, search/filter the list, and open an event. Registration is available only while the event is published, before its start time and registration deadline, and while capacity remains.
3. Register individually or as a team, according to the event's participation rules. Team members must be active student accounts and meet the configured size/leader rules. The backend rechecks capacity and eligibility inside a MongoDB transaction.
4. Successful registration persists the registration and ticket together, reserves capacity, and creates a registration notification. The QR credential is signed and encrypted at rest. The ticket page fetches the participant's real tickets and supports ticket download/share; cancelled registrations remain in ticket history.
5. A student can cancel an eligible registration. The backend changes the registration/ticket lifecycle and releases capacity transactionally; event cancellation also changes the event lifecycle and associated tickets.
6. If registered for an event with a published quiz, the student can start one attempt. Answers are saved through the API; the server owns the deadline and scoring. A reconnect restores the saved attempt state. Correct answers are not sent to students.
7. Quiz results and leaderboards stay hidden until organizers publish them. Once available, participants can view their own results and competition rounds. Published announcements create in-app notifications and can send email.
8. Published certificates appear in the student's certificate area. The owner can download a certificate PDF, and anyone can scan its QR code or use its public ID to verify validity. Revoked certificates no longer verify as valid.
9. Notifications are stored per user, delivered live to that user's Socket.IO room when connected, and marked read per notification or in bulk.

### Volunteer

- An admin creates the volunteer account and controls whether it is active. Volunteers sign in with the provided account credentials.
- The scanner submits the QR credential to the API. The API validates its signature and digest, ticket status, registration, and event, then atomically records one successful check-in. Repeated scans cannot check in the same ticket twice.
- Volunteers can view their own scan history and summary. Admins can access volunteer management and scan data according to their role.

### Admin / organizer

1. Configure fest dates and title. These values appear on public and workspace pages.
2. Create events, set event dates, registration deadlines, capacity, participation type/team rules, venue, and optional poster. Save drafts, publish them for public discovery, update them, cancel them, archive them, or remove them. Image upload and deletion use Cloudinary when configured.
3. Review registrations and participant records. Dashboard and admin lists read counts and records from MongoDB; created records are ordered newest first where the service defines that sort.
4. Create event-linked quizzes, questions, timing and scoring rules. Drafts can be edited; published quizzes are available only to eligible registered students. Close a quiz normally or end it early; unfinished attempts are finalized from persisted answers.
5. Review quiz result summaries/rows and publish results. Result publication unlocks participant results and leaderboards; organizers can announce or resend results, which writes notifications and attempts email delivery.
6. For competition quizzes, prepare Round 1 candidates from finalized scores (top ten, including ties at the cutoff) and publish qualifiers. Changing the default qualification list requires a reason. Save and publish a complete Round 2 ranking, choose the Round 3 advancement limit, then save and publish the final ranking. Corrections to published rankings require a reason and may be blocked after the next round or winner confirmation. Confirm the unique first-place winner after Round 3; round notices are delivered to event registrants. The winner can receive a certificate from a template.
7. Create certificate templates, including text and optional logo/signature URLs. For participation certificates, wait until the event ends; eligibility is based on checked-in registrations. For winner certificates, first publish Round 3 and confirm the winner. Generate a batch, inspect certificate records, then publish. Certificates are unique per recipient/category, downloadable by their owner, publicly verifiable, and revocable by an admin.
8. Broadcast announcements to students, volunteers, or both. Notifications persist for each recipient and are sent over private Socket.IO connections; Gmail email delivery is reported separately and may partially fail without undoing the in-app announcement.
9. Create/deactivate volunteers, review dashboard metrics, and inspect paginated audit logs of administrative actions.

### Screens and feature areas

| Area | Main UI | What it covers |
| --- | --- | --- |
| Public | Landing, sign-in, sign-up, certificate verification | Fest/event discovery, OTP registration, login, and public certificate status |
| Student | Overview, explore events, event detail, tickets, quizzes, leaderboard, notifications, certificates, profile | Registration, QR ticket ownership, quiz participation/results, alerts, and profile/password actions |
| Volunteer | Shift overview, entry scanner, scan history | Ticket validation/check-in and personal scan activity |
| Admin | Overview, events, participants, quizzes/competition, volunteers, certificates, announcements, fest dates, audit logs, profile | Fest configuration and operational management across the lifecycle |

## 4. End-to-end record lifecycle

This is the central project workflow from setup through participant outcomes:

```text
Admin setup
  → fest dates + event draft
  → event published and discoverable
  → student registration (capacity + eligibility checked)
  → registration + ticket + notification committed
  → QR presented at event entry
  → volunteer scan validates and atomically checks ticket in
  → quiz published for registered participants
  → attempt answers saved and scored by backend
  → results / competition rounds published
  → notification and optional email sent
  → eligible certificates generated, published, downloaded, verified
```

Each arrow that changes persistent state is an API request. The API validates the caller and input, enforces role/ownership and allowed state transitions, then updates MongoDB. Database transactions protect workflows that need multiple records to succeed together. UI success messages follow completed API responses; list pages reload or update from backend data. Emails are an external delivery channel and do not roll back persisted in-app announcements if delivery fails.

## 5. Main data records

| Record | Purpose | Important relationship/state |
| --- | --- | --- |
| User | Student, volunteer, or admin account | Role, active status, password hash, token version |
| Session | Refresh-session lifecycle | User-owned; stores token hash, expiry, and revocation state |
| Event | Fest activity and registration rules | Draft/published/cancelled/archived; capacity, timing, and participation rules |
| Registration | Individual or team entry | Tied to event and registering user; confirmed/cancelled |
| Ticket | QR credential and entry state | One per registration; active/checked-in/cancelled/revoked |
| Scan log | Entry validation history | Ticket, volunteer, outcome, and event/participant display data |
| Quiz / attempt | Quiz setup, competition state, and participant answers | Quiz belongs to event; one attempt per eligible student; server-managed score/deadline |
| Notification | Persistent in-app message | Owned by recipient; unread/read; optionally also emailed |
| Certificate template / certificate | Design configuration and issued award | Event/template/registration; unpublished/published/revoked/stale; public verification ID |
| Audit log | Admin action history | Actor, action, target, and safe metadata |

Schema definitions and indexes are in `backend/src/modules/models.ts` and the domain model files. This summary omits field-by-field DTO details; use the API contract/OpenAPI for those.

## 6. Data and state transitions

MongoDB stores users, sessions, events, registrations, tickets, scan logs, quizzes, attempts, notifications, certificate templates/issuances, and audit logs. Services and schema indexes enforce uniqueness and ownership in addition to request validation.

- Registration and ticket issuance/cancellation, event cancellation, and certificate issuance use transactions. The database must be a replica set or sharded cluster; standalone MongoDB is insufficient.
- Ticket QR IDs are random, signed, stored as a digest plus encrypted credential material, and reconstructed only for an authorized owner/admin. `JWT_REFRESH_SECRET` also protects QR credentials; do not rotate it without the documented migration plan.
- A successful scan is an atomic ticket transition plus a scan record. A unique index prevents duplicate successful check-ins.
- Quiz attempts are unique per quiz/student and store answers and server-calculated scores. Quiz reads, starts, and leaderboards require registration for the quiz's event.
- Certificate public IDs are globally unique; issuance is unique per registration/template. Verification is public; download checks ownership and publication status.
- Notifications are user-owned records. Socket.IO connections authenticate using the current access token and cannot choose another user's room.
- Mutations using the refresh cookie require an allowlisted `Origin`. Keep production CORS origins exact and use HTTPS. The API returns a database-unavailable response for database-backed routes until MongoDB is ready.

## 7. Local development

Requirements: Node.js 22 or newer, npm, and Docker for the local MongoDB replica set.

1. Start MongoDB from `backend/`:

   ```powershell
   cd backend
   docker compose up -d mongo
   ```

2. Create `backend/.env` from `backend/.env.example`. Keep the replica-set URI (`mongodb://127.0.0.1:27017/festiqo?replicaSet=rs0`) and use two different random secrets of at least 32 characters for the JWT settings. Set `FRONTEND_URL=http://localhost:5173` for local development. Gmail and Cloudinary credentials are optional unless exercising those integrations.

3. Install and start the backend in one terminal:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

4. Install and start the frontend in another terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   The Vite client uses `http://localhost:4000/api/v1` by default. Set `VITE_API_URL` only when the API is hosted elsewhere. Open the Vite URL shown in the terminal.

5. Add `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 16 characters), and optionally `ADMIN_NAME` to `backend/.env`, then create the first admin from `backend/` after MongoDB is ready:

   ```powershell
   npm run admin:create
   ```

   The script reads the admin values from `.env`. Admins can then create volunteers and configure the fest.

The frontend and backend have separate `package.json` files; there is no root npm workspace script. Frontend development uses Vite. Backend development runs TypeScript through `tsx --watch`; production runs the compiled `backend/dist/server.js`.

## 8. Build and verification

Run commands from the folder shown:

| Folder | Command | Purpose |
| --- | --- | --- |
| `frontend/` | `npm run build` | TypeScript project checks and Vite production build |
| `frontend/` | `npm run lint` | ESLint frontend source |
| `frontend/` | `npm run test:scanner` | Ticket QR scanner/credential validation checks |
| `frontend/` | `npm run test:certificate-pdf` | Certificate PDF smoke check (requires backend dependencies) |
| `backend/` | `npm run build` | Clean and compile the TypeScript API |
| `backend/` | `npm run lint` | ESLint source, tests, and scripts |
| `backend/` | `npm test` | Build, security/health checks, and local authenticated-email integration |
| `backend/` | `npm run test:e2e` | Mongo-backed workflow and concurrency coverage |
| `backend/` | `npm run test:browser` | Chromium student registration/ticket and volunteer-summary flows |

Mongo-backed E2E tests require `TEST_MONGODB_URI` pointing to a disposable replica-set or sharded database. The runner creates a uniquely named test database and drops that test database at cleanup; never use a production database credential or database. Browser E2E also uses the configured test database. See `backend/docs/testing.md` for detailed coverage and platform-specific browser setup.

## 9. Configuration and integrations

The backend validates settings at startup in `backend/src/config/env.ts`; the template is `backend/.env.example`.

- **MongoDB:** `MONGODB_URI` must reach a replica set or sharded cluster for transactional workflows. `/health/live` reports process liveness; `/health/ready` reports database readiness.
- **Sessions and cookies:** Set distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values (at least 32 characters), issuer/audience, cookie settings, and exact frontend/CORS web origins. For cross-site production frontend/API domains, use secure cookies and `SameSite=None`.
- **Gmail API:** Set all of `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `EMAIL_FROM` to enable OTP, reset, announcement, and result emails. Partial configuration is rejected. Without credentials, email-dependent OTP sign-up is unavailable; in-app announcements still persist while their email counts report failure.
- **Cloudinary:** Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` together to enable event poster upload/deletion. Certificate logo and signature images are template URLs.
- **Socket.IO:** It runs in the API process. A multi-instance API deployment needs a shared Socket.IO adapter for cross-instance notification delivery.

## 10. Production deployment

- Deploy `backend/` as a Node 22+ service. For Render, set root directory to `backend`, build command to `npm install --include=dev && npm run build`, and start command to `npm start`.
- Configure production environment values from `.env.example`; use a production MongoDB replica set (such as Atlas), dedicated database credentials, HTTPS, and a narrow frontend origin/CORS allowlist. Do not expose backend secrets or the MongoDB URI to Vite/client variables.
- Deploy `frontend/` as a static Vite site (for example, Vercel) and set `VITE_API_URL` to the API's `/api/v1` base URL. `frontend/vercel.json` rewrites client routes to `index.html`.
- Check `/health/live` and `/health/ready` after deployment, then exercise real workflows. A live response alone does not prove MongoDB readiness or transaction permissions.
- If an existing database has legacy plaintext ticket credentials, back it up and run `npm run tickets:migrate-credentials` from `backend/` with the intended environment before changing credential secrets. See `backend/docs/deployment.md` for the full rollout and migration notes.

## 11. Current scope and operational limits

- API-backed product domains in this checkout are authentication/users, fest configuration, events/images, registrations, tickets, scans, quizzes/attempts/competition, leaderboards, notifications, certificates/PDFs, volunteers, dashboard, and audit logs.
- Gmail API and Cloudinary are optional integrations. Their live provider configuration and delivery are environment-dependent; local test coverage does not establish production inbox placement or Cloudinary availability.
- Notifications are persisted and sent to connected users through Socket.IO. A multi-instance API needs a shared Socket.IO adapter; the current server is single-process for socket delivery.
- Email delivery is synchronous and batched by the Gmail integration; broadcasts and certificate work have synchronous audience limits. The project does not include a background job queue.
- Participant and volunteer scan screens currently request at most the latest 100 records; they do not provide broad-history pagination controls.
- Request rate limiting is currently disabled. Deployment must keep the API behind suitable platform/network controls and use the authentication, origin, and role protections already in the API.
- The browser E2E suite covers important student and volunteer paths, not every admin screen or every browser/device. Real email-provider delivery and inbox placement require a live authorized account test.
- No default administrator exists. No production deployment or production data migration is performed by the project startup commands.

For a seminar deck, the concise narrative is: **problem** (fest operations span disconnected steps) → **platform** (one role-based workflow) → **journey** (publish, register, check in, compete, award) → **architecture** (React client, secure Express API, MongoDB, optional integrations) → **controls** (eligibility, transactions, signed QR, server-side scoring, auditability) → **limits/next steps** (provider setup, deployment readiness, broader pagination and load controls).

## 12. Main code locations

| Concern | Location |
| --- | --- |
| Frontend route/workspace composition | `frontend/src/App.tsx` |
| Session and role state | `frontend/src/AuthContext.tsx` |
| API transport and refresh | `frontend/src/api/client.ts` |
| Domain API methods | `frontend/src/api/services/` |
| Role and feature pages | `frontend/src/features/` |
| Shared UI and global CSS | `frontend/src/shared/`, `frontend/src/styles/` |
| Backend app middleware and route mounts | `backend/src/app.ts` |
| Backend startup and Socket.IO attachment | `backend/src/server.ts`, `backend/src/sockets/` |
| Request validation, errors, auth, authorization | `backend/src/common/`, `backend/src/middleware/` |
| Domain routes/controllers/validators/services/models | `backend/src/modules/` |
| Runtime configuration and database connection | `backend/src/config/` |
| Email provider integration | `backend/src/integrations/email/` |
| API, architecture, security, database, deployment, testing docs | `backend/docs/` |

For endpoint-level details, consult `backend/docs/openapi.yaml` and `backend/docs/api-contract.md`; for security and schema/index constraints, consult `backend/docs/security.md` and `backend/docs/database-design.md`.
