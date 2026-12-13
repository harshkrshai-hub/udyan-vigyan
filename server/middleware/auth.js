const jwt = require('jsonwebtoken');
const { queryOne } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'udyan-vigyan-harsh-dev-secret-2026';

/**
 * Generate a signed JWT token for a user.
 */
function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Extract bearer token from Authorization header or query string (?token=...).
 */
function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

/**
 * Attach req.user if a valid JWT is provided, otherwise leave req.user null.
 */
function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = queryOne(
      'SELECT id, name, email, role, target_exam, college, created_at FROM users WHERE id = ?',
      [decoded.id]
    );
    req.user = user || null;
  } catch {
    req.user = null;
  }
  return next();
}

/**
 * Require a valid authenticated user.
 */
function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    return next();
  });
}

/**
 * Require an authenticated Admin user.
 */
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin privileges required.' });
    }
    return next();
  });
}

module.exports = {
  JWT_SECRET,
  signToken,
  optionalAuth,
  requireAuth,
  requireAdmin,
};
