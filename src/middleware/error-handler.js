const logger = require('../utils/logger');

function notFound(req, res, next) {
  next(Object.assign(new Error('Route not found.'), { status: 404, code: 'NOT_FOUND' }));
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    logger.error({ err: error, requestId: req.id }, 'Request failed');
  }

  res.status(status).json({
    error: {
      code: error.code || 'INTERNAL_SERVER_ERROR',
      message: status >= 500 ? 'An unexpected error occurred.' : error.message,
      requestId: req.id,
    },
  });
}

module.exports = { notFound, errorHandler };
