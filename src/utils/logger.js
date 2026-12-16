const pino = require('pino');
const env = require('../config/env');

const logger = pino({
  level: env.isProduction ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.idToken',
      'req.body.refreshToken',
      'req.body.code',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
