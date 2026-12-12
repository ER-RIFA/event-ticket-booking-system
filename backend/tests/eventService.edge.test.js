
const request = require('supertest');
const { createDatabase } = require('../src/config/database');
const { createApp } = require('../src/app');

let db;
let app;
let adminToken;
let userToken;
let eventId;

const future = () =>
  new Date(Date.now() + 86400000).toISOString();

const past = () =>
  new Date(Date.now() - 86400000).toISOString();

async function registerAndLogin(
  role = 'USER',
  email = 'user@example.com'
) {
  const registration = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Test User',
      email,
      password: 'password123',
    });

  expect(registration.status).toBe(201);

  if (role === 'ADMIN') {
    db.prepare(
      "UPDATE users SET role='ADMIN' WHERE email=?"
    ).run(email);
  }

  const login = await request(app)
    .post('/api/auth/login')
    .send({
      email,
      password: 'password123',
    });

  expect(login.status).toBe(200);

  return login.body.token;
}

beforeEach(async () => {
  db = createDatabase(':memory:');
  app = createApp(db);

  userToken = await registerAndLogin();
  adminToken = await registerAndLogin(
    'ADMIN',
    'admin@example.com'
  );

  const event = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: 'EDGE-01',
      name: 'Edge Case Event',
      venue: 'Test Arena',
      category: 'concert',
      startsAt: future(),
      ticketPrice: 500,
      seatsAvailable: 5,
    });

  expect(event.status).toBe(201);
  eventId = event.body.event.id;
});

afterEach(() => {
  db.close();
});

describe('event service edge cases', () => {
  it('prevents admins from reducing seats below confirmed bookings', async () => {
    const booking = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'inventory-test-001')
      .send({ tickets: 2 });

    expect(booking.status).toBe(201);

    const update = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EDGE-01',
        name: 'Updated Edge Event',
        venue: 'Test Arena',
        category: 'concert',
        startsAt: future(),
        ticketPrice: 500,
        seatsAvailable: 1,
      });

    expect(update.status).toBe(409);

    const event = db.prepare(
      'SELECT seats_available FROM events WHERE id=?'
    ).get(eventId);

    expect(event.seats_available).toBe(3);
  });

  it('rejects creating an event in the past', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAST-01',
        name: 'Past Event',
        venue: 'Old Arena',
        category: 'concert',
        startsAt: past(),
        ticketPrice: 300,
        seatsAvailable: 10,
      });

    expect(response.status).toBe(400);
  });

  it('rejects updating an event to a past date', async () => {
    const response = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EDGE-01',
        name: 'Past Updated Event',
        venue: 'Test Arena',
        category: 'concert',
        startsAt: past(),
        ticketPrice: 500,
        seatsAvailable: 5,
      });

    expect(response.status).toBe(400);

    const event = db.prepare(
      'SELECT name, starts_at FROM events WHERE id=?'
    ).get(eventId);

    expect(event.name).toBe('Edge Case Event');
    expect(new Date(event.starts_at).getTime()).toBeGreaterThan(
      Date.now()
    );
  });

  it('allows only one customer to book the final available seat', async () => {
    // Set inventory to one seat for this test.
    db.prepare(
      'UPDATE events SET seats_available = 1 WHERE id = ?'
    ).run(eventId);

    const secondUserToken = await registerAndLogin(
      'USER',
      'second@example.com'
    );

    // Both customers attempt to book at nearly the same time.
    const [firstResponse, secondResponse] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .set('Idempotency-Key', 'concurrent-test-001')
        .send({ tickets: 1 }),

      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${secondUserToken}`)
        .set('Idempotency-Key', 'concurrent-test-002')
        .send({ tickets: 1 }),
    ]);

    const statuses = [
      firstResponse.status,
      secondResponse.status,
    ].sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409]);

    const event = db.prepare(
      'SELECT seats_available FROM events WHERE id=?'
    ).get(eventId);

    expect(event.seats_available).toBe(0);

    const bookings = db.prepare(
      'SELECT COUNT(*) AS count FROM bookings WHERE event_id=?'
    ).get(eventId);

    expect(bookings.count).toBe(1);
  });
});
