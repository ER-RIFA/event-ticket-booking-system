
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const HttpError = require('../utils/httpError');
const { getJwtSecret } = require('../utils/jwtSecret');

function createAuthService(db) {
  return {
    async register({ name, email, password }) {
      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = db.prepare(
        'SELECT id FROM users WHERE email = ?'
      ).get(normalizedEmail);

      if (existingUser) {
        throw new HttpError(
          409,
          'An account with this email already exists'
        );
      }

      const passwordHash = await bcrypt.hash(password, 10);

      try {
        const result = db.prepare(`
          INSERT INTO users (
            name,
            email,
            password_hash,
            role
          )
          VALUES (?, ?, ?, ?)
        `).run(
          name.trim(),
          normalizedEmail,
          passwordHash,
          'USER'
        );

        return db.prepare(`
          SELECT id, name, email, role, created_at
          FROM users
          WHERE id = ?
        `).get(result.lastInsertRowid);

      } catch (error) {
        if (
          error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
          String(error.message).includes('UNIQUE constraint failed')
        ) {
          throw new HttpError(
            409,
            'An account with this email already exists'
          );
        }

        throw error;
      }
    },

    async login({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();

      const user = db.prepare(
        'SELECT * FROM users WHERE email = ?'
      ).get(normalizedEmail);

      if (
        !user ||
        !(await bcrypt.compare(password, user.password_hash))
      ) {
        throw new HttpError(
          401,
          'Invalid email or password'
        );
      }

      const token = jwt.sign(
        {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        getJwtSecret(),
        { expiresIn: '12h' }
      );

      return {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      };
    },
  };
}

module.exports = { createAuthService };
