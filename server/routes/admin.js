const express = require('express');
const { queryAll, queryOne, execute } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Public contact form submission
router.post('/contact', (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }

  const result = execute(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [
      String(name).trim(),
      String(email).trim(),
      String(subject || 'Student Query').trim(),
      String(message).trim(),
    ]
  );

  return res.status(201).json({
    message: 'Thank you for reaching out to Udyan Vigyan! Harsh will respond shortly.',
    id: result.lastInsertRowid,
  });
});

// Public site summary stats
router.get('/stats', (_req, res) => {
  const resources = queryOne('SELECT COUNT(*) AS c, COALESCE(SUM(download_count), 0) AS dl FROM resources');
  const mcqs = queryOne('SELECT COUNT(*) AS c FROM mcqs');
  const tests = queryOne('SELECT COUNT(*) AS c FROM mock_tests WHERE is_published = 1');
  const students = queryOne("SELECT COUNT(*) AS c FROM users WHERE role = 'student'");

  res.json({
    total_resources: resources ? resources.c : 0,
    total_downloads: resources ? resources.dl : 0,
    total_mcqs: mcqs ? mcqs.c : 0,
    total_mock_tests: tests ? tests.c : 0,
    total_students: students ? students.c : 0,
  });
});

// Logged-in student dashboard data
router.get('/student/dashboard', requireAuth, (req, res) => {
  const bookmarks = queryAll(
    `SELECT r.*, s.name AS subject_name, s.slug AS subject_slug, s.code AS subject_code
     FROM bookmarks b
     JOIN resources r ON r.id = b.resource_id
     JOIN subjects s ON s.id = r.subject_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id]
  );

  const attempts = queryAll(
    `SELECT ta.*, mt.title AS test_title, mt.exam_type
     FROM test_attempts ta
     JOIN mock_tests mt ON mt.id = ta.mock_test_id
     WHERE ta.user_id = ?
     ORDER BY ta.completed_at DESC`,
    [req.user.id]
  );

  res.json({ bookmarks, attempts });
});

// Admin overview analytics
router.get('/analytics', requireAdmin, (_req, res) => {
  const resources = queryOne('SELECT COUNT(*) AS count, COALESCE(SUM(download_count), 0) AS downloads, COALESCE(SUM(view_count), 0) AS views FROM resources');
  const students = queryOne("SELECT COUNT(*) AS count FROM users WHERE role = 'student'");
  const mcqs = queryOne('SELECT COUNT(*) AS count FROM mcqs');
  const tests = queryOne('SELECT COUNT(*) AS count FROM mock_tests');
  const attempts = queryOne('SELECT COUNT(*) AS count FROM test_attempts');
  const unreadMessages = queryOne("SELECT COUNT(*) AS count FROM contact_messages WHERE status = 'unread'");

  const bySubject = queryAll(`
    SELECT s.id, s.code, s.name,
      (SELECT COUNT(*) FROM resources r WHERE r.subject_id = s.id) AS resources,
      (SELECT COALESCE(SUM(r.download_count), 0) FROM resources r WHERE r.subject_id = s.id) AS downloads,
      (SELECT COUNT(*) FROM mcqs m WHERE m.subject_id = s.id) AS mcqs
    FROM subjects s
    ORDER BY s.sort_order ASC
  `);

  res.json({
    totals: {
      resources: resources ? resources.count : 0,
      downloads: resources ? resources.downloads : 0,
      views: resources ? resources.views : 0,
      students: students ? students.count : 0,
      mcqs: mcqs ? mcqs.count : 0,
      mock_tests: tests ? tests.count : 0,
      attempts: attempts ? attempts.count : 0,
      unread_messages: unreadMessages ? unreadMessages.count : 0,
    },
    by_subject: bySubject,
  });
});

router.get('/students', requireAdmin, (_req, res) => {
  const students = queryAll(`
    SELECT u.id, u.name, u.email, u.target_exam, u.college, u.created_at,
      (SELECT COUNT(*) FROM test_attempts ta WHERE ta.user_id = u.id) AS attempts_count,
      (SELECT COUNT(*) FROM bookmarks b WHERE b.user_id = u.id) AS bookmarks_count
    FROM users u
    WHERE u.role = 'student'
    ORDER BY u.created_at DESC
  `);
  res.json({ students });
});

router.get('/messages', requireAdmin, (_req, res) => {
  const messages = queryAll('SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC');
  res.json({ messages });
});

router.patch('/messages/:id', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!['unread', 'read', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  execute('UPDATE contact_messages SET status = ? WHERE id = ?', [status, Number(req.params.id)]);
  return res.json({ updated: true });
});

module.exports = router;
