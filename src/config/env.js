const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY: z.string().default('0'),
  MONGODB_URI: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().url(),
  JWT_AUDIENCE: z.string().min(1),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_CALLBACK_URL: z.string().url(),
  GOOGLE_ALLOWED_CLIENT_IDS: z.string().min(1),
  WEB_AUTH_CALLBACK_URL: z.string().url(),
  CORS_ORIGINS: z.string().default(''),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const env = parsed.data;
const trustProxy = env.TRUST_PROXY.trim();
const accessTokenTtl = env.ACCESS_TOKEN_TTL.match(/^([1-9]\d*)(s|m|h)$/);

for (const name of ['SESSION_SECRET', 'JWT_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']) {
  if (/^(replace-with|your-)/i.test(env[name])) {
    throw new Error(`${name} still contains a placeholder value.`);
  }
}

if (
  !accessTokenTtl ||
  Number(accessTokenTtl[1]) * { s: 1, m: 60, h: 3600 }[accessTokenTtl[2]] > 3600
) {
  throw new Error('ACCESS_TOKEN_TTL must be a duration of at most one hour (for example, 15m).');
}

if (!/^(0|[1-9]\d*)$/.test(trustProxy)) {
  throw new Error('TRUST_PROXY must be a non-negative integer hop count.');
}

if (env.NODE_ENV === 'production') {
  if (!env.JWT_ISSUER.startsWith('https://')) {
    throw new Error('JWT_ISSUER must use HTTPS in production.');
  }

  for (const [name, value] of [
    ['GOOGLE_CALLBACK_URL', env.GOOGLE_CALLBACK_URL],
    ['WEB_AUTH_CALLBACK_URL', env.WEB_AUTH_CALLBACK_URL],
  ]) {
    if (!value.startsWith('https://')) {
      throw new Error(`${name} must use HTTPS in production.`);
    }
  }
}

const allowedGoogleClientIds = [
  ...new Set([
    env.GOOGLE_CLIENT_ID,
    ...env.GOOGLE_ALLOWED_CLIENT_IDS.split(',')
      .map((clientId) => clientId.trim())
      .filter(Boolean),
  ]),
];

module.exports = {
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  port: env.PORT,
  trustProxy: Number(trustProxy),
  mongoUri: env.MONGODB_URI,
  sessionSecret: env.SESSION_SECRET,
  jwtSecret: env.JWT_SECRET,
  jwtIssuer: env.JWT_ISSUER,
  jwtAudience: env.JWT_AUDIENCE,
  accessTokenTtl: env.ACCESS_TOKEN_TTL,
  refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
  googleClientId: env.GOOGLE_CLIENT_ID,
  googleClientSecret: env.GOOGLE_CLIENT_SECRET,
  googleCallbackUrl: env.GOOGLE_CALLBACK_URL,
  allowedGoogleClientIds,
  webAuthCallbackUrl: env.WEB_AUTH_CALLBACK_URL,
  corsOrigins: env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
