
require('dotenv').config();

const bcrypt = require('bcryptjs');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const { createDatabase } = require('../src/config/database');

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const db = createDatabase();

  try {
    const name = (await rl.question('Admin name: ')).trim();
    const email = (await rl.question('Admin email: ')).trim().toLowerCase();
    const password = await rl.question('Admin password: ');
    const confirmation = await rl.question('Confirm password: ');

    if (!name || !email || !password) {
      throw new Error('All fields are required.');
    }

    if (password.length < 8) {
      throw new Error('Password must contain at least 8 characters.');
    }

    if (password !== confirmation) {
      throw new Error('Passwords do not match.');
    }

    const existingUser = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email);

    if (existingUser) {
      throw new Error('This email is already registered. Choose another email.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, 'ADMIN')
    `).run(name, email, passwordHash);

    console.log(`Admin account created successfully. User ID: ${result.lastInsertRowid}`);
  } finally {
    db.close();
    rl.close();
  }
}

main().catch((error) => {
  console.error('Admin setup failed:', error.message);
  process.exitCode = 1;
});
