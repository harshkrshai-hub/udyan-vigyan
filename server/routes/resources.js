const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { queryAll, queryOne, execute } = require('../db');
const { optionalAuth, requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.png', '.jpg', '.jpeg']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_ROOT);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'resource';
    const unique = crypto.randomBytes(6).toString('hex');
    cb(null, `${Date.now()}-${unique}-${base}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Unsupported file type (${ext}). Allowed: PDF, DOC, DOCX, PPT, PPTX, TXT, PNG, JPG.`));
    }
    return cb(null, true);
  },
});

/**
 * Resolve a stored relative file path safely inside UPLOAD_ROOT.
 */
function resolveSafeUploadPath(relPath) {
  const safeName = path.basename(relPath);
  const fullPath = path.resolve(UPLOAD_ROOT, safeName);
  if (!fullPath.startsWith(path.resolve(UPLOAD_ROOT))) {
    return null;
  }
  return fullPath;
}

router.get('/subjects', (_req, res) => {
  const subjects = queryAll(`
    SELECT s.*,
      (SELECT COUNT(*) FROM resources r WHERE r.subject_id = s.id) AS resource_count,
      (SELECT COUNT(*) FROM mcqs m WHERE m.subject_id = s.id) AS mcq_count
    FROM subjects s
    ORDER BY s.sort_order ASC, s.id ASC
  `);
  const formatted = subjects.map((s) => ({
    ...s,
    topics: (() => {
      try {
        return JSON.parse(s.topics_json || '[]');
      } catch {
        return [];
      }
    })(),
  }));
  res.json({ subjects: formatted });
});

router.get('/', optionalAuth, (req, res) => {
  const { subject, category, search, popular, latest, year, limit } = req.query;

  const conditions = [];
  const params = [];

  if (subject && subject !== 'all') {
    conditions.push('(s.slug = ? OR CAST(s.id AS TEXT) = ?)');
    params.push(String(subject), String(subject));
  }
  if (category && category !== 'all') {
    conditions.push('r.category = ?');
    params.push(String(category));
  }
  if (year && year !== 'all') {
    conditions.push('r.year = ?');
    params.push(Number(year));
  }
  if (popular === '1' || popular === 'true') {
    conditions.push('r.is_popular = 1');
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    conditions.push('(LOWER(r.title) LIKE ? OR LOWER(r.description) LIKE ? OR LOWER(r.exam_tag) LIKE ? OR LOWER(s.name) LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderClause =
    popular === '1' || popular === 'true'
      ? 'ORDER BY r.is_popular DESC, r.download_count DESC, r.created_at DESC'
      : latest === '1' || latest === 'true'
      ? 'ORDER BY r.created_at DESC, r.id DESC'
      : 'ORDER BY r.created_at DESC, r.id DESC';

  const limitNum = limit ? Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100) : 100;

  const rows = queryAll(
    `SELECT r.*, s.name AS subject_name, s.slug AS subject_slug, s.code AS subject_code,
            s.accent_color AS subject_color, u.name AS author_name
     FROM resources r
     JOIN subjects s ON s.id = r.subject_id
     LEFT JOIN users u ON u.id = r.uploaded_by
     ${whereClause}
     ${orderClause}
     LIMIT ?`,
    [...params, limitNum]
  );

  let bookmarkedIds = new Set();
  if (req.user) {
    const bms = queryAll('SELECT resource_id FROM bookmarks WHERE user_id = ?', [req.user.id]);
    bookmarkedIds = new Set(bms.map((b) => b.resource_id));
  }

  const resources = rows.map((row) => ({
    ...row,
    is_bookmarked: bookmarkedIds.has(row.id),
  }));

  res.json({ resources });
});

router.get('/:id/download', (req, res) => {
  const resource = queryOne('SELECT * FROM resources WHERE id = ?', [Number(req.params.id)]);
  if (!resource) {
    return res.status(404).json({ error: 'Resource not found.' });
  }

  const filePath = resolveSafeUploadPath(resource.file_path);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File no longer exists on server.' });
  }

  const inline = req.query.inline === '1' || req.query.inline === 'true';
  if (inline) {
    execute('UPDATE resources SET view_count = view_count + 1 WHERE id = ?', [resource.id]);
    res.setHeader('Content-Type', resource.mime_type || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${resource.original_name.replace(/"/g, '')}"`);
    return res.sendFile(filePath);
  }

  execute('UPDATE resources SET download_count = download_count + 1 WHERE id = ?', [resource.id]);
  return res.download(filePath, resource.original_name);
});

router.post('/', requireAdmin, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    const { title, description, subject_id, category, exam_tag, year, is_popular } = req.body || {};
    if (!title || !subject_id || !category) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Title, subject, and category are required.' });
    }

    const subjectRow = queryOne('SELECT id FROM subjects WHERE id = ?', [Number(subject_id)]);
    if (!subjectRow) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Invalid subject selected.' });
    }

    const result = execute(
      `INSERT INTO resources (
        title, description, subject_id, category, exam_tag, year,
        file_name, original_name, file_path, file_size, mime_type,
        is_popular, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(title).trim(),
        String(description || '').trim(),
        Number(subject_id),
        String(category).trim(),
        String(exam_tag || 'ICAR AIEEA PG').trim(),
        year ? Number(year) : null,
        req.file.filename,
        req.file.originalname,
        req.file.filename,
        req.file.size,
        req.file.mimetype || 'application/pdf',
        is_popular === '1' || is_popular === 'true' || is_popular === true ? 1 : 0,
        req.user.id,
      ]
    );

    const created = queryOne(
      `SELECT r.*, s.name AS subject_name, s.slug AS subject_slug, s.code AS subject_code
       FROM resources r JOIN subjects s ON s.id = r.subject_id WHERE r.id = ?`,
      [result.lastInsertRowid]
    );
    return res.status(201).json({ resource: created });
  });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT * FROM resources WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'Resource not found.' });
  }

  const { title, description, subject_id, category, exam_tag, year, is_popular } = req.body || {};
  execute(
    `UPDATE resources
     SET title = ?, description = ?, subject_id = ?, category = ?, exam_tag = ?, year = ?, is_popular = ?
     WHERE id = ?`,
    [
      title !== undefined ? String(title).trim() : existing.title,
      description !== undefined ? String(description).trim() : existing.description,
      subject_id !== undefined ? Number(subject_id) : existing.subject_id,
      category !== undefined ? String(category).trim() : existing.category,
      exam_tag !== undefined ? String(exam_tag).trim() : existing.exam_tag,
      year !== undefined ? (year ? Number(year) : null) : existing.year,
      is_popular !== undefined ? (is_popular ? 1 : 0) : existing.is_popular,
      existing.id,
    ]
  );

  const updated = queryOne(
    `SELECT r.*, s.name AS subject_name, s.slug AS subject_slug, s.code AS subject_code
     FROM resources r JOIN subjects s ON s.id = r.subject_id WHERE r.id = ?`,
    [existing.id]
  );
  return res.json({ resource: updated });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const existing = queryOne('SELECT * FROM resources WHERE id = ?', [Number(req.params.id)]);
  if (!existing) {
    return res.status(404).json({ error: 'Resource not found.' });
  }

  const filePath = resolveSafeUploadPath(existing.file_path);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlink(filePath, () => {});
  }

  execute('DELETE FROM resources WHERE id = ?', [existing.id]);
  return res.json({ deleted: true, id: existing.id });
});

router.post('/:id/bookmark', requireAuth, (req, res) => {
  const resourceId = Number(req.params.id);
  const resource = queryOne('SELECT id FROM resources WHERE id = ?', [resourceId]);
  if (!resource) {
    return res.status(404).json({ error: 'Resource not found.' });
  }

  const existing = queryOne(
    'SELECT id FROM bookmarks WHERE user_id = ? AND resource_id = ?',
    [req.user.id, resourceId]
  );
  if (existing) {
    execute('DELETE FROM bookmarks WHERE id = ?', [existing.id]);
    return res.json({ bookmarked: false });
  }

  execute('INSERT INTO bookmarks (user_id, resource_id) VALUES (?, ?)', [req.user.id, resourceId]);
  return res.json({ bookmarked: true });
});

module.exports = router;
