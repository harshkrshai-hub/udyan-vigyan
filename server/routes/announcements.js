const express = require('express');
const { queryAll, queryOne, execute } = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', (_req, res) => {
  const announcements = queryAll(
    'SELECT * FROM announcements ORDER BY is_pinned DESC, created_at DESC, id DESC'
  );
  res.json({ announcements });
});

router.post('/', requireAdmin, (req, res) => {
  const { title, body, badge, is_pinned } = req.body || {};
  if (!title || !body) {
    return res.status(400).json({ error: 'Title and message body are required.' });
  }
  const result = execute(
    'INSERT INTO announcements (title, body, badge, is_pinned) VALUES (?, ?, ?, ?)',
    [
      String(title).trim(),
      String(body).trim(),
      String(badge || 'Update').trim(),
      is_pinned ? 1 : 0,
    ]
  );
  const created = queryOne('SELECT * FROM announcements WHERE id = ?', [result.lastInsertRowid]);
  return res.status(201).json({ announcement: created });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT * FROM announcements WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'Announcement not found.' });
  }
  const { title, body, badge, is_pinned } = req.body || {};
  execute(
    'UPDATE announcements SET title = ?, body = ?, badge = ?, is_pinned = ? WHERE id = ?',
    [
      title !== undefined ? String(title).trim() : existing.title,
      body !== undefined ? String(body).trim() : existing.body,
      badge !== undefined ? String(badge).trim() : existing.badge,
      is_pinned !== undefined ? (is_pinned ? 1 : 0) : existing.is_pinned,
      existing.id,
    ]
  );
  const updated = queryOne('SELECT * FROM announcements WHERE id = ?', [existing.id]);
  return res.json({ announcement: updated });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT id FROM announcements WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'Announcement not found.' });
  }
  execute('DELETE FROM announcements WHERE id = ?', [existing.id]);
  return res.json({ deleted: true, id: existing.id });
});

module.exports = router;
