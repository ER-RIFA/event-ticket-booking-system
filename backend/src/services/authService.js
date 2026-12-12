const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const HttpError = require('../utils/httpError');

function createAuthService(db) {
  return {
    async register({ name, email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      if (db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)) throw new HttpError(409, 'An account with this email already exists');
      const passwordHash = await bcrypt.hash(password, 10);
      const result = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)').run(name.trim(), normalizedEmail, passwordHash, 'USER');
      return db.prepare('SELECT id,name,email,role,created_at FROM users WHERE id = ?').get(result.lastInsertRowid);
    },
    async login({ email, password }) {
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
      if (!user || !(await bcrypt.compare(password, user.password_hash))) throw new HttpError(401, 'Invalid email or password');
      const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, process.env.JWT_SECRET || 'development-only-change-me', { expiresIn: '12h' });
      return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
    }
  };
}
module.exports = { createAuthService };
