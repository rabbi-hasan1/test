const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const hpp = require('hpp');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const pinoHttp = require('pino-http');
const passport = require('./config/passport');
const env = require('./config/env');
const logger = require('./utils/logger');
const authRoutes = require('./routes/auth.routes');
const healthRoutes = require('./routes/health.routes');
const { notFound, errorHandler } = require('./middleware/error-handler');
const HttpError = require('./utils/http-error');

const app = express();

app.set('trust proxy', env.trustProxy);
app.disable('x-powered-by');
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url.split('?')[0],
          remoteAddress: req.remoteAddress,
          remotePort: req.remotePort,
        };
      },
    },
  }),
);
app.use(helmet());
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
      return callback(new HttpError(403, 'Origin is not allowed by CORS.', 'CORS_ORIGIN_DENIED'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }),
);
app.use(express.json({ limit: '16kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));
app.use((req, res, next) => {
  if (req.body) mongoSanitize.sanitize(req.body);
  next();
});
app.use(hpp());
const oauthSession = session({
  name: 'oauth.sid',
  secret: env.sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: env.mongoUri,
    collectionName: 'sessions',
    ttl: 5 * 60,
    autoRemove: 'native',
  }),
  cookie: {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    maxAge: 5 * 60 * 1000,
  },
});
app.use('/health', healthRoutes);
app.use(
  '/api/v1',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests.' } },
  }),
);
app.use(
  '/api/v1/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication requests.' } },
  }),
);
app.use((req, res, next) => {
  const browserOAuthPath =
    req.method === 'GET' &&
    (req.path === '/api/v1/auth/google' ||
      req.path === '/api/v1/auth/google/callback');
  if (browserOAuthPath) return oauthSession(req, res, next);
  return next();
});
app.use(passport.initialize());
app.use('/api/v1/auth', authRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
