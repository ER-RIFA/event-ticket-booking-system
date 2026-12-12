
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { spawnSync } = require('node:child_process');

const { createDatabase } = require('../src/config/database');
const { createApp } = require('../src/app');

let db;
let app;
let userToken;

const jwtSecret =
  process.env.JWT_SECRET || 'development-only-change-me';

beforeEach(async () => {
  db = createDatabase(':memory:');
  app = createApp(db);

  const registration = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Security Test User',
      email: 'security@example.com',
      password: 'password123',
    });

  expect(registration.status).toBe(201);

  const login = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'security@example.com',
      password: 'password123',
    });

  expect(login.status).toBe(200);
  userToken = login.body.token;
});

afterEach(() => {
  db.close();
});

describe('security edge cases', () => {
  it('rejects duplicate registration with different email casing', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Another User',
        email: 'SECURITY@EXAMPLE.COM',
        password: 'password123',
      });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe(
      'An account with this email already exists'
    );

    const users = db.prepare(
      'SELECT COUNT(*) AS count FROM users'
    ).get();

    expect(users.count).toBe(1);
  });

  it('rejects invalid booking cancellation IDs', async () => {
    const invalidIds = [
      'abc',
      '1.5',
      '0',
      '-1',
      '9007199254740992',
    ];

    for (const id of invalidIds) {
      const response = await request(app)
        .post(`/api/bookings/${id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid booking ID');
    }
  });

  it('rejects invalid JWT tokens', async () => {
    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', 'Bearer invalid.token.value');

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Invalid or expired token');
  });

  it('rejects expired JWT tokens', async () => {
    const expiredToken = jwt.sign(
      { id: 1, role: 'USER' },
      jwtSecret,
      { expiresIn: '-1s' }
    );

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Invalid or expired token');
  });

  it('refuses production startup without JWT_SECRET', () => {
    const result = spawnSync(
      process.execPath,
      [
        '-e',
        "process.env.NODE_ENV='production'; process.env.JWT_SECRET=''; require('./src/server');",
      ],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'production',
          JWT_SECRET: '',
        },
        timeout: 10000,
      }
    );

    expect(result.status).not.toBe(0);

    expect(
      result.stderr
    ).toContain('JWT_SECRET must be configured in production');
  });
});
