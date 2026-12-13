const express = require('express');
const { queryAll, queryOne, execute } = require('../db');
const { optionalAuth, requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  const isAdmin = req.user && req.user.role === 'admin';
  const where = isAdmin ? '' : 'WHERE mt.is_published = 1';

  const tests = queryAll(`
    SELECT mt.*, s.name AS subject_name, s.slug AS subject_slug,
      (SELECT COUNT(*) FROM mock_test_questions mtq WHERE mtq.mock_test_id = mt.id) AS question_count,
      (SELECT COUNT(*) FROM test_attempts ta WHERE ta.mock_test_id = mt.id) AS attempt_count
    FROM mock_tests mt
    LEFT JOIN subjects s ON s.id = mt.subject_id
    ${where}
    ORDER BY mt.id ASC
  `);

  res.json({ mock_tests: tests });
});

router.get('/:id', optionalAuth, (req, res) => {
  const test = queryOne(
    `SELECT mt.*, s.name AS subject_name, s.slug AS subject_slug
     FROM mock_tests mt
     LEFT JOIN subjects s ON s.id = mt.subject_id
     WHERE mt.id = ?`,
    [Number(req.params.id)]
  );
  if (!test) {
    return res.status(404).json({ error: 'Mock test not found.' });
  }
  if (!test.is_published && (!req.user || req.user.role !== 'admin')) {
    return res.status(403).json({ error: 'This mock test is not published yet.' });
  }

  const questions = queryAll(
    `SELECT m.id, m.subject_id, m.question, m.option_a, m.option_b, m.option_c, m.option_d,
            m.difficulty, m.exam_reference, s.name AS subject_name, mtq.question_order
     FROM mock_test_questions mtq
     JOIN mcqs m ON m.id = mtq.mcq_id
     JOIN subjects s ON s.id = m.subject_id
     WHERE mtq.mock_test_id = ?
     ORDER BY mtq.question_order ASC, mtq.id ASC`,
    [test.id]
  );

  return res.json({ mock_test: test, questions });
});

router.post('/:id/submit', optionalAuth, (req, res) => {
  const test = queryOne('SELECT * FROM mock_tests WHERE id = ?', [Number(req.params.id)]);
  if (!test) {
    return res.status(404).json({ error: 'Mock test not found.' });
  }

  const { answers = {}, time_taken_seconds = 0 } = req.body || {};
  const questions = queryAll(
    `SELECT m.*, s.name AS subject_name
     FROM mock_test_questions mtq
     JOIN mcqs m ON m.id = mtq.mcq_id
     JOIN subjects s ON s.id = m.subject_id
     WHERE mtq.mock_test_id = ?
     ORDER BY mtq.question_order ASC`,
    [test.id]
  );

  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const review = questions.map((q) => {
    const selected = answers[String(q.id)] ? String(answers[String(q.id)]).toUpperCase() : null;
    const isCorrect = selected && selected === q.correct_option;
    if (!selected) {
      unattemptedCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
    return {
      id: q.id,
      question: q.question,
      subject_name: q.subject_name,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      selected_option: selected,
      correct_option: q.correct_option,
      is_correct: Boolean(isCorrect),
      explanation: q.explanation,
    };
  });

  const totalMarks = questions.length * test.marks_per_question;
  const score = Number(
    (correctCount * test.marks_per_question - wrongCount * test.negative_marks).toFixed(2)
  );
  const accuracy =
    correctCount + wrongCount > 0
      ? Math.round((correctCount / (correctCount + wrongCount)) * 100)
      : 0;

  let attemptId = null;
  if (req.user) {
    const insert = execute(
      `INSERT INTO test_attempts (
        user_id, mock_test_id, score, total_marks,
        correct_count, wrong_count, unattempted_count,
        answers_json, time_taken_seconds
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        test.id,
        score,
        totalMarks,
        correctCount,
        wrongCount,
        unattemptedCount,
        JSON.stringify(answers),
        Number(time_taken_seconds) || 0,
      ]
    );
    attemptId = insert.lastInsertRowid;
  }

  return res.json({
    attempt_id: attemptId,
    saved: Boolean(req.user),
    mock_test: test,
    summary: {
      score,
      total_marks: totalMarks,
      correct_count: correctCount,
      wrong_count: wrongCount,
      unattempted_count: unattemptedCount,
      accuracy,
      time_taken_seconds: Number(time_taken_seconds) || 0,
    },
    review,
  });
});

router.get('/student/history', requireAuth, (req, res) => {
  const attempts = queryAll(
    `SELECT ta.*, mt.title AS test_title, mt.exam_type, mt.duration_minutes
     FROM test_attempts ta
     JOIN mock_tests mt ON mt.id = ta.mock_test_id
     WHERE ta.user_id = ?
     ORDER BY ta.completed_at DESC`,
    [req.user.id]
  );
  res.json({ attempts });
});

router.post('/', requireAdmin, (req, res) => {
  const {
    title,
    description,
    subject_id,
    exam_type,
    duration_minutes,
    marks_per_question,
    negative_marks,
    mcq_ids,
    is_published,
  } = req.body || {};

  if (!title || !Array.isArray(mcq_ids) || mcq_ids.length === 0) {
    return res.status(400).json({ error: 'Test title and at least one MCQ are required.' });
  }

  const insert = execute(
    `INSERT INTO mock_tests (
      title, description, subject_id, exam_type, duration_minutes,
      marks_per_question, negative_marks, is_published
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(title).trim(),
      String(description || '').trim(),
      subject_id ? Number(subject_id) : null,
      String(exam_type || 'ICAR AIEEA PG Horticulture').trim(),
      Number(duration_minutes) || 30,
      Number(marks_per_question) || 4,
      negative_marks !== undefined ? Number(negative_marks) : 1,
      is_published === false ? 0 : 1,
    ]
  );

  mcq_ids.forEach((mcqId, idx) => {
    execute(
      'INSERT OR IGNORE INTO mock_test_questions (mock_test_id, mcq_id, question_order) VALUES (?, ?, ?)',
      [insert.lastInsertRowid, Number(mcqId), idx + 1],
      { persist: false }
    );
  });

  const { saveDatabase } = require('../db');
  saveDatabase();

  const created = queryOne('SELECT * FROM mock_tests WHERE id = ?', [insert.lastInsertRowid]);
  return res.status(201).json({ mock_test: created });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT id FROM mock_tests WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'Mock test not found.' });
  }
  execute('DELETE FROM mock_tests WHERE id = ?', [existing.id]);
  return res.json({ deleted: true, id: existing.id });
});

module.exports = router;
