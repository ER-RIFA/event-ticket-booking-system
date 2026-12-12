# Test and Build Report

## 1. Backend Automated Tests

**Command:** `npm test`

**Result:** All tests passed.

- Test files: 3 passed
- Total tests: 31 passed
- Failed tests: 0
- Execution time: 21.32 seconds

## 2. Backend Test Coverage

**Command:** `npm run test:coverage`

**Result:** All tests passed.

| Coverage Metric | Result |
|---|---:|
| Statements | 82.9% |
| Branches | 75.59% |
| Functions | 93.33% |
| Lines | 82.9% |

- Test files: 3 passed
- Total tests: 31 passed
- Failed tests: 0
- Execution time: 21.76 seconds

## 3. Important Test Scenarios

- User registration and authentication.
- Duplicate email registration prevention.
- Invalid login credentials.
- Admin route authorization.
- Event listing and searching.
- Duplicate event code prevention.
- Ticket booking and inventory updates.
- Invalid ticket quantity and overbooking prevention.
- Concurrent booking attempts for the final available seat.
- Booking cancellation and seat restoration.
- Booking ownership validation.
- Prevention of duplicate cancellations.
- Idempotent booking retries.
- Event date and search filter validation.
- Admin event updates, seat additions and deletion restrictions.
- Production startup without a configured JWT secret.

## 4. Frontend Production Build

**Command:** `npm run build`

**Result:** Successful.

- Build tool: Vite 6.4.6
- Modules transformed: 1,578
- Build duration: 2.07 seconds

### Generated Assets

| Asset | Size |
|---|---:|
| HTML | 0.49 kB |
| CSS | 16.82 kB |
| JavaScript | 171.40 kB |

Note: The build displayed a Tailwind warning indicating that no utility classes were detected. Despite this warning, the production build completed successfully.

## 5. Verification Scope

This report records the successful backend automated test execution and frontend production build. It does not claim automated end-to-end browser testing or 100% code coverage.