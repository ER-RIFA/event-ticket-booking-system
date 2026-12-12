
const jwt = require('jsonwebtoken');
const HttpError = require('../utils/httpError');
const { getJwtSecret } = require('../utils/jwtSecret');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';

  const match = header.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return next(
      new HttpError(401, 'Authentication required')
    );
  }

  try {
    req.user = jwt.verify(match[1], getJwtSecret());
    return next();
  } catch (error) {
    if (
      error.message ===
      'JWT_SECRET must be configured in production'
    ) {
      return next(error);
    }

    return next(
      new HttpError(401, 'Invalid or expired token')
    );
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') {
    return next(
      new HttpError(403, 'Administrator access required')
    );
  }

  return next();
}

module.exports = {
  authenticate,
  requireAdmin,
};
