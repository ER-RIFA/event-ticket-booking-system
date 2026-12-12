
const request = require('supertest');
const { createDatabase } = require('../src/config/database');
const { createApp } = require('../src/app');

let db;
let app;
let adminToken;
let userToken;
let eventId;

const future = () => new Date(Date.now() + 86400000).toISOString();

async function registerAndLogin(role = 'USER', email = 'user@example.com') {
  const r = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Test User',
      email,
      password: 'password123',
    });

  expect(r.status).toBe(201);

  if (role === 'ADMIN') {
    db.prepare("UPDATE users SET role='ADMIN' WHERE email=?").run(email);
  }

  const l = await request(app)
    .post('/api/auth/login')
    .send({
      email,
      password: 'password123',
    });

  expect(l.status).toBe(200);
  return l.body.token;
}

beforeEach(async () => {
  db = createDatabase(':memory:');
  app = createApp(db);

  userToken = await registerAndLogin();
  adminToken = await registerAndLogin('ADMIN', 'admin@example.com');

  const e = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: 'ROCK-01',
      name: 'Rock Festival',
      venue: 'Arena',
      category: 'concert',
      startsAt: future(),
      ticketPrice: 500,
      seatsAvailable: 5,
    });

  expect(e.status).toBe(201);
  eventId = e.body.event.id;
});

afterEach(() => {
  db.close();
});

// ==========================================
// AUTHENTICATION TESTS
// ==========================================

describe('authentication', () => {
  it('rejects duplicate email registrations', async () => {
    const r = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Other User',
        email: 'user@example.com',
        password: 'password123',
      });

    expect(r.status).toBe(409);
  });

  it('rejects invalid credentials', async () => {
    const r = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'user@example.com',
        password: 'wrongpass',
      });

    expect(r.status).toBe(401);
  });

  it('protects admin routes', async () => {
    const r = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});

    expect(r.status).toBe(403);
  });
});

// ==========================================
// EVENT TESTS
// ==========================================

describe('events', () => {
  it('lists upcoming events', async () => {
    const r = await request(app).get('/api/events');

    expect(r.status).toBe(200);
    expect(r.body.events).toHaveLength(1);
  });

  it('rejects duplicate event codes', async () => {
    const r = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'rock-01',
        name: 'Duplicate',
        venue: 'Arena',
        category: 'concert',
        startsAt: future(),
        ticketPrice: 10,
        seatsAvailable: 2,
      });

    expect(r.status).toBe(409);
  });

  it('searches events by name', async () => {
    const r = await request(app).get('/api/events/search?q=Rock');

    expect(r.body.events).toHaveLength(1);
  });
});

// ==========================================
// BOOKING TESTS
// ==========================================

describe('bookings', () => {
  it('books tickets, calculates total and decrements inventory', async () => {
    const r = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-001')
      .send({ tickets: 2 });

    expect(r.status).toBe(201);
    expect(r.body.booking.total_price).toBe(1000);

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(3);
  });

  it('rejects invalid ticket counts without changing seats', async () => {
    const r = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-002')
      .send({ tickets: 0 });

    expect(r.status).toBe(400);

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(5);
  });

  it('rejects overbooking without changing seats', async () => {
    const r = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-003')
      .send({ tickets: 6 });

    expect(r.status).toBe(409);

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(5);
  });

  it('allows the owner to cancel once and restores seats', async () => {
    const b = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-004')
      .send({ tickets: 2 });

    expect(b.status).toBe(201);

    const c = await request(app)
      .post(`/api/bookings/${b.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(c.status).toBe(200);
    expect(c.body.booking.status).toBe('CANCELLED');

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(5);
  });

  it('does not allow another user to cancel a booking', async () => {
    const b = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-005')
      .send({ tickets: 1 });

    expect(b.status).toBe(201);

    const other = await registerAndLogin('USER', 'other@example.com');

    const c = await request(app)
      .post(`/api/bookings/${b.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${other}`);

    expect(c.status).toBe(403);
  });

  it('does not allow a booking to be cancelled twice', async () => {
    const b = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'test-booking-006')
      .send({ tickets: 1 });

    expect(b.status).toBe(201);

    await request(app)
      .post(`/api/bookings/${b.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);

    const c = await request(app)
      .post(`/api/bookings/${b.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(c.status).toBe(409);
  });
});

// ==========================================
// ADDITIONAL BACKEND EDGE CASE TESTS
// ==========================================

describe('additional backend edge cases', () => {
  it('returns the same booking for an identical idempotency retry', async () => {
    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'retry-test-001')
      .send({ tickets: 2 });

    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'retry-test-001')
      .send({ tickets: 2 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.booking.id).toBe(first.body.booking.id);

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(3);
  });

  it('rejects a conflicting idempotency retry', async () => {
    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'retry-test-002')
      .send({ tickets: 1 });

    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'retry-test-002')
      .send({ tickets: 2 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);

    const event = db
      .prepare('SELECT seats_available FROM events WHERE id=?')
      .get(eventId);

    expect(event.seats_available).toBe(4);
  });

  it('rejects an invalid event ID', async () => {
    const r = await request(app)
      .post('/api/events/invalid/book')
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'invalid-id-001')
      .send({ tickets: 1 });

    expect(r.status).toBe(400);
  });

  it('rejects an invalid search category', async () => {
    const r = await request(app)
      .get('/api/events/search?category=gaming');

    expect(r.status).toBe(400);
  });

  it('rejects an invalid price range', async () => {
    const r = await request(app)
      .get('/api/events/search?minPrice=1000&maxPrice=100');

    expect(r.status).toBe(400);
  });

  it('rejects an invalid date range', async () => {
    const r = await request(app)
      .get('/api/events/search?from=2027-12-31T00:00:00.000Z&to=2027-01-01T00:00:00.000Z');

    expect(r.status).toBe(400);
  });

  it('allows an admin to add seats to an event', async () => {
    const r = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });

    expect(r.status).toBe(200);
    expect(r.body.event.seats_available).toBe(15);
  });

  it('allows an admin to update an event', async () => {
    const r = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'ROCK-01',
        name: 'Updated Rock Festival',
        venue: 'New Arena',
        category: 'concert',
        startsAt: future(),
        ticketPrice: 600,
        seatsAvailable: 5,
      });

    expect(r.status).toBe(200);
    expect(r.body.event.name).toBe('Updated Rock Festival');
    expect(r.body.event.ticket_price).toBe(600);
  });

  it('prevents deleting an event with booking history', async () => {
    const booking = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'delete-test-001')
      .send({ tickets: 1 });

    expect(booking.status).toBe(201);

    const r = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(r.status).toBe(409);
  });

  it('allows an admin to delete an event without booking history', async () => {
    const e = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'DELETE-01',
        name: 'Temporary Event',
        venue: 'Test Venue',
        category: 'other',
        startsAt: future(),
        ticketPrice: 100,
        seatsAvailable: 10,
      });

    expect(e.status).toBe(201);

    const r = await request(app)
      .delete(`/api/events/${e.body.event.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(r.status).toBe(200);
  });
});
