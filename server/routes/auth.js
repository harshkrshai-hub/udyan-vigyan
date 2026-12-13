const express = require('express');
const bcrypt = require('bcryptjs');
const { queryOne, execute } = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { name, email, password, target_exam, college } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = queryOne('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(String(password), 10);
  const result = execute(
    `INSERT INTO users (name, email, password_hash, role, target_exam, college)
     VALUES (?, ?, ?, 'student', ?, ?)`,
    [
      String(name).trim(),
      normalizedEmail,
      passwordHash,
      String(target_exam || 'ICAR AIEEA PG Horticulture').trim(),
      String(college || '').trim(),
    ]
  );

  const user = queryOne(
    'SELECT id, name, email, role, target_exam, college, created_at FROM users WHERE id = ?',
    [result.lastInsertRowid]
  );
  const token = signToken(user);
  return res.status(201).json({ token, user });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const userRow = queryOne('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
  if (!userRow || !bcrypt.compareSync(String(password), userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    target_exam: userRow.target_exam,
    college: userRow.college,
    created_at: userRow.created_at,
  };
  const token = signToken(user);
  return res.json({ token, user });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

router.patch('/me', requireAuth, (req, res) => {
  const { name, target_exam, college } = req.body || {};
  const nextName = name ? String(name).trim() : req.user.name;
  const nextTarget = target_exam !== undefined ? String(target_exam).trim() : req.user.target_exam;
  const nextCollege = college !== undefined ? String(college).trim() : req.user.college;

  execute(
    'UPDATE users SET name = ?, target_exam = ?, college = ? WHERE id = ?',
    [nextName, nextTarget, nextCollege, req.user.id]
  );

  const updated = queryOne(
    'SELECT id, name, email, role, target_exam, college, created_at FROM users WHERE id = ?',
    [req.user.id]
  );
  return res.json({ user: updated });
});

module.exports = router;
