
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (secret && secret.trim().length > 0) {
    return secret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET must be configured in production'
    );
  }

  return 'development-only-change-me';
}

module.exports = { getJwtSecret };
