# Event Ticket Booking System

A full-stack event discovery and ticket booking application built for the Incubyte TDD Kata assessment.

## Features

- User registration and JWT-based login.
- Admin-only event creation, update, deletion and seat additions.
- Upcoming event listing and search by name, venue, category, date range and price range.
- Authenticated ticket booking with integer validation and inventory protection.
- Booking history and owner-only cancellation before the event starts.
- SQLite persistence, relational constraints and transactional booking/cancellation operations.
- React single-page application with responsive event discovery, authentication, booking and admin screens.

## Technology

- Backend: Node.js, Express 5, SQLite (`better-sqlite3`), Zod, bcryptjs, JWT.
- Frontend: React 18, Vite, Tailwind CSS.
- Tests: Vitest and Supertest.

## Requirements

Node.js 20 or later and npm.

## Run locally

Open two terminals from the repository root.

### Backend

```bash
cd backend
npm install
# Copy .env.example to .env and set a unique JWT_SECRET
npm run dev
```

API runs at `http://localhost:4000`. Health check: `GET /api/health`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Tests

```bash
cd backend
npm test
npm run test:coverage
```

## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a user |
| POST | `/api/auth/login` | Public | Login and receive JWT |
| GET | `/api/events` | Public | List upcoming events |
| GET | `/api/events/search` | Public | Search/filter upcoming events |
| POST | `/api/events` | Admin | Create event |
| PUT | `/api/events/:id` | Admin | Update event |
| DELETE | `/api/events/:id` | Admin | Delete event without booking history |
| POST | `/api/events/:id/add-seats` | Admin | Add inventory |
| POST | `/api/events/:id/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | List own bookings |
| POST | `/api/bookings/:id/cancel` | Booking owner | Cancel before event starts |

Send protected requests with `Authorization: Bearer <token>`.

## Admin setup

Registration always creates a normal `USER` account. For local assessment/demo setup, promote a registered account using SQLite:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

Then sign in again to receive a token containing the ADMIN role. Never expose an admin-promotion endpoint in production.

## Engineering decisions

- **Testing:** Backend integration tests are provided with Vitest and Supertest. Because this scaffold was generated under a compressed deadline, the initial implementation and tests were drafted together rather than demonstrating a complete Red-Green-Refactor history. Review the tests, run them, and continue feature work test-first; do not claim a historical TDD cycle that the Git history does not show.
- **Atomic inventory:** Booking and cancellation run in SQLite transactions. The seat decrement also has a conditional inventory predicate, preventing negative inventory. SQLite serializes writes; the transaction makes the booking record and inventory change succeed or roll back together.
- **Price snapshot:** `total_price` is calculated from the event's ticket price at booking time and stored on the booking.
- **Authorization:** JWT authentication identifies the caller; role middleware protects admin operations; cancellation checks booking ownership.
- **Validation:** Zod validates request bodies and query parameters before service operations.
- **Persistence:** SQLite database is stored at `backend/data/app.sqlite` by default and is excluded from Git.

## My AI Usage

AI assistance was used as a development aid for planning, explaining concepts, generating implementation drafts, reviewing edge cases, and debugging. The developer is responsible for reviewing, running, testing, and understanding the submitted code. The exact AI conversation history used for this assessment must be placed in `prompts/` unedited, as required by the assessment instructions. Do not submit a summary in place of the original exported history.

## Test report

The test suite has not been executed in this environment because package installation could not complete. Run `cd backend && npm install && npm test` locally, fix any failures, and record the actual terminal output in `TEST_REPORT.md`. Do not treat an unrun test suite as passing.

## Screenshots

Add screenshots of the running application to `docs/screenshots/` before submission.
