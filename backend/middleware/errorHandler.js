class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // SQLite constraint errors
  if (err && typeof err.message === 'string') {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A record with that unique value already exists.' });
    }
    if (err.message.includes('FOREIGN KEY constraint failed')) {
      return res.status(400).json({ error: 'Referenced record does not exist.' });
    }
    if (err.message.includes('CHECK constraint failed')) {
      return res.status(400).json({ error: 'Invalid field value.' });
    }
  }

  console.error('[Server Error]', err);
  return res.status(500).json({ error: 'Internal server error' });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { AppError, errorHandler, notFoundHandler };
