const express = require('express');
const { queryAll, queryOne, execute } = require('../db');
const { optionalAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  const { subject, difficulty, daily, limit, includeAnswers } = req.query;
  const conditions = [];
  const params = [];

  if (subject && subject !== 'all') {
    conditions.push('(s.slug = ? OR CAST(s.id AS TEXT) = ?)');
    params.push(String(subject), String(subject));
  }
  if (difficulty && difficulty !== 'all') {
    conditions.push('m.difficulty = ?');
    params.push(String(difficulty));
  }
  if (daily === '1' || daily === 'true') {
    conditions.push('m.is_daily = 1');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitNum = limit ? Math.min(Math.max(parseInt(limit, 10) || 30, 1), 200) : 100;

  const isAdmin = req.user && req.user.role === 'admin';
  const revealAnswers = includeAnswers === '1' || isAdmin;

  const rows = queryAll(
    `SELECT m.*, s.name AS subject_name, s.slug AS subject_slug, s.code AS subject_code
     FROM mcqs m
     JOIN subjects s ON s.id = m.subject_id
     ${whereClause}
     ORDER BY m.id DESC
     LIMIT ?`,
    [...params, limitNum]
  );

  const mcqs = rows.map((m) => {
    if (revealAnswers) return m;
    const { correct_option, explanation, ...safe } = m;
    return safe;
  });

  res.json({ mcqs });
});

router.post('/:id/check', (req, res) => {
  const mcq = queryOne('SELECT * FROM mcqs WHERE id = ?', [Number(req.params.id)]);
  if (!mcq) {
    return res.status(404).json({ error: 'Question not found.' });
  }
  const selected = String((req.body && req.body.selected_option) || '').toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(selected)) {
    return res.status(400).json({ error: 'Please select option A, B, C, or D.' });
  }

  const isCorrect = selected === mcq.correct_option;
  return res.json({
    id: mcq.id,
    selected_option: selected,
    correct_option: mcq.correct_option,
    is_correct: isCorrect,
    explanation: mcq.explanation,
  });
});

router.post('/', requireAdmin, (req, res) => {
  const {
    subject_id,
    question,
    option_a,
    option_b,
    option_c,
    option_d,
    correct_option,
    explanation,
    difficulty,
    exam_reference,
    is_daily,
  } = req.body || {};

  if (!subject_id || !question || !option_a || !option_b || !option_c || !option_d || !correct_option) {
    return res.status(400).json({ error: 'Subject, question, all 4 options, and correct option are required.' });
  }

  const correct = String(correct_option).toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(correct)) {
    return res.status(400).json({ error: 'Correct option must be A, B, C, or D.' });
  }

  const result = execute(
    `INSERT INTO mcqs (
      subject_id, question, option_a, option_b, option_c, option_d,
      correct_option, explanation, difficulty, exam_reference, is_daily
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(subject_id),
      String(question).trim(),
      String(option_a).trim(),
      String(option_b).trim(),
      String(option_c).trim(),
      String(option_d).trim(),
      correct,
      String(explanation || '').trim(),
      ['Easy', 'Medium', 'Hard'].includes(difficulty) ? difficulty : 'Medium',
      String(exam_reference || 'ICAR AIEEA PG').trim(),
      is_daily === false || is_daily === 0 || is_daily === '0' ? 0 : 1,
    ]
  );

  const created = queryOne(
    `SELECT m.*, s.name AS subject_name, s.slug AS subject_slug
     FROM mcqs m JOIN subjects s ON s.id = m.subject_id WHERE m.id = ?`,
    [result.lastInsertRowid]
  );
  return res.status(201).json({ mcq: created });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT id FROM mcqs WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'MCQ not found.' });
  }
  execute('DELETE FROM mcqs WHERE id = ?', [existing.id]);
  return res.json({ deleted: true, id: existing.id });
});

module.exports = router;
