const jwt = require('jsonwebtoken');
const HttpError = require('../utils/httpError');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new HttpError(401, 'Authentication required'));
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'development-only-change-me');
    return next();
  } catch { return next(new HttpError(401, 'Invalid or expired token')); }
}
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') return next(new HttpError(403, 'Administrator access required'));
  return next();
}
module.exports = { authenticate, requireAdmin };
