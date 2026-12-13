# Event Ticket Booking System

A full-stack event discovery and ticket booking application built for the Incubyte TDD Kata assessment.

## Features

- User registration and JWT-based login.
- Admin-only event creation, updating, deletion and seat additions.
- Upcoming event listing and search by name, venue, category, date range and price range.
- Authenticated ticket booking with input validation and inventory protection.
- Booking history and owner-only cancellation before the event starts.
- Idempotency protection for retried booking requests.
- SQLite persistence for local development and Neon PostgreSQL for production.
- React single-page application with responsive event discovery, authentication, booking and admin screens.

## Technology Stack

| Component | Technologies |
|---|---|
| Backend | Node.js, Express 5 |
| Frontend | React 18, Vite |
| Databases | SQLite (`better-sqlite3`), PostgreSQL (`pg`) |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| Security | Helmet, CORS, express-rate-limit |
| Testing | Vitest, Supertest |

## Requirements

- Node.js 24.x
- npm

## Getting Started

Clone the repository:

```bash
git clone https://github.com/ER-RIFA/event-ticket-booking-system.git
cd event-ticket-booking-system
```

The application has separate backend and frontend projects. Run them in two terminals.

### 1. Backend Setup

```bash
cd backend
npm install
```

Copy `.env.example` to `.env` and configure the required environment variables, including a unique `JWT_SECRET`.

Start the development server:

```bash
npm run dev
```

The backend API runs at:

```text
http://localhost:4000
```

Health check endpoint:

```text
GET http://localhost:4000/api/health
```

By default, local development uses SQLite. The database is created at:

```text
backend/data/app.sqlite
```

You can override the database file location using `DATABASE_FILE`.

### 2. Frontend Setup

Open another terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open the application at:

```text
http://localhost:5173
```

If your backend API runs at a different address, configure the frontend API URL using the appropriate environment variable. Refer to `frontend/.env.example`.

## Production Database Configuration

The application supports both SQLite and PostgreSQL.

- **Development:** SQLite is used by default.
- **Production:** When `NODE_ENV=production`, the backend connects to PostgreSQL using `DATABASE_URL`.

The production server connects to the database, verifies the connection and initializes the schema using:

```text
backend/src/config/postgresSchema.sql
```

For deployment, configure the following environment variables in the backend hosting service:

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Set to `production` |
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `JWT_SECRET` | Strong, unique JWT signing secret |
| `CLIENT_URL` | Deployed frontend origin |
| `PORT` | Port supplied by the hosting platform, if applicable |

Never commit actual database credentials or production secrets to GitHub.

## Running Tests

Run backend tests:

```bash
cd backend
npm test
```

Run tests with coverage:

```bash
npm run test:coverage
```

Build the frontend for production:

```bash
cd frontend
npm install
npm run build
```

## API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a user |
| POST | `/api/auth/login` | Public | Login and receive JWT |
| GET | `/api/events` | Public | List upcoming events |
| GET | `/api/events/search` | Public | Search and filter events |
| POST | `/api/events` | Admin | Create an event |
| PUT | `/api/events/:id` | Admin | Update an event |
| DELETE | `/api/events/:id` | Admin | Delete an event without booking history |
| POST | `/api/events/:id/add-seats` | Admin | Add event inventory |
| POST | `/api/events/:id/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | View personal bookings |
| POST | `/api/bookings/:id/cancel` | Booking owner | Cancel a booking before the event starts |

Protected endpoints require:

```text
Authorization: Bearer <token>
```

Booking requests also use an `Idempotency-Key` header to protect against duplicate booking operations.

## Admin Setup

Registration creates a normal `USER` account by default.

For local assessment or demonstration purposes, an existing account can be promoted to admin using SQLite:

```sql
UPDATE users
SET role = 'ADMIN'
WHERE email = 'admin@example.com';
```

Sign in again after changing the role to receive a JWT containing the updated role.

For a production PostgreSQL database, perform the equivalent role update through a trusted database administration session. Never expose a public admin-promotion endpoint.

## Engineering Decisions

### Modular Backend Architecture

The backend separates routes, controllers, services, middleware and database configuration to keep responsibilities organized and maintainable.

### Atomic Booking and Inventory Management

Booking operations protect event inventory against overselling.

- SQLite booking and cancellation operations use transactions and conditional inventory updates.
- PostgreSQL booking operations use transactions and row-level locking with `FOR UPDATE`.
- Booking creation and inventory changes are handled together to maintain consistency.

### Idempotency

Booking requests use an `Idempotency-Key` associated with the authenticated user. This helps prevent duplicate bookings when a request is retried.

### Price Snapshot

The total booking price is calculated using the event's ticket price at booking time and stored with the booking record.

### Authentication and Authorization

JWT authentication identifies the user making a request. Role-based middleware protects admin operations, while booking ownership is checked before cancellation.

### Request Validation

Zod validates request bodies and query parameters before business logic is executed.

### Persistence

SQLite is used for local development, while production uses the configured Neon PostgreSQL database.

## My AI Usage

AI tools were used as development assistants throughout this project, primarily for technical discussions, implementation support, debugging, test-case exploration and documentation.

The development process involved iterative collaboration between the developer and AI tools. I made the project-level decisions, worked through requirements, reviewed implementation suggestions, executed the application locally, investigated errors and validated functionality through automated and manual testing.

AI assistance was particularly useful for exploring backend design considerations such as transactional inventory updates, booking idempotency, authentication, authorization and concurrency-related edge cases.

The final implementation was reviewed and tested locally. I take responsibility for the submitted code, its design decisions and the ability to explain the implementation and its trade-offs.

## Test Report

The backend test suite was executed successfully.

| Metric | Result |
|---|---:|
| Test files passed | 3/3 |
| Tests passed | 31/31 |
| Statement coverage | 82.9% |
| Branch coverage | 75.59% |
| Function coverage | 93.33% |
| Line coverage | 82.9% |

The frontend production build was also completed successfully using Vite 6.4.6.

For further details, refer to [`TEST_REPORT.md`](./TEST_REPORT.md).

## Application Screenshots

All seven application screenshots are stored in the repository under:

```text
docs/screenshots/
```

You can browse or view the original image files directly in the [GitHub screenshots folder](https://github.com/ER-RIFA/event-ticket-booking-system/tree/main/docs/screenshots).

### 1. Homepage

![Homepage](./docs/screenshots/01_homepage.png)

### 2. Event Listing

![Event Listing](./docs/screenshots/02-event-listing.png)

### 3. Login

![Login](./docs/screenshots/03-login.png)

### 4. Booking Review

![Booking Review](./docs/screenshots/04-booking-review.png)

### 5. Admin - Create Event

![Admin Create Event](./docs/screenshots/05-admin-create-event.png)

### 6. Admin - Event Management

![Admin Event Management](./docs/screenshots/06-admin-event-management.png)

### 7. My Bookings

![My Bookings](./docs/screenshots/07-my-bookings.png)

## Deployment

## Deployment

The Event Ticket Booking System is deployed using a three-tier architecture consisting of a frontend application, backend REST API and cloud-hosted PostgreSQL database.

| Component | Technology | Deployment |
|---|---|---|
| Frontend | React + Vite | Vercel |
| Backend | Node.js + Express 5 | Render |
| Database | PostgreSQL | Neon |

### Frontend
The React application is deployed on Vercel.

**Live Application:** [Event Ticket Booking System](https://gather-event-booking-kappa.vercel.app/)

### Backend
The Express REST API is deployed on Render and handles authentication, event management, ticket booking and cancellation.

**Backend API:** [https://event-ticket-booking-api-jqso.onrender.com](https://event-ticket-booking-api-jqso.onrender.com)

**Health Check:** `/api/health`

### Database
The production database is hosted on Neon PostgreSQL. The backend connects to it using the `DATABASE_URL` environment variable.

Production configuration uses environment variables for database connectivity, JWT authentication and frontend origin. Sensitive credentials are not stored in the repository.