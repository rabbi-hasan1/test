const { z } = require('zod');
const {
  authenticateGoogleIdToken,
  authenticateEmailPassword,
  createAuthorizationCode,
  exchangeAuthorizationCode,
  issueTokenPair,
  registerWithEmailPassword,
  revokeRefreshToken,
  rotateRefreshToken,
} = require('../services/auth.service');
const env = require('../config/env');
const serializeUser = require('../utils/serialize-user');

const schemas = {
  mobileGoogle: z.object({ idToken: z.string().min(1).max(8192) }).strict(),
  register: z.object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(12).max(128),
    name: z.string().trim().min(1).max(200).optional(),
  }).strict(),
  login: z.object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(1).max(128),
  }).strict(),
  exchange: z.object({ code: z.string().min(1).max(256) }).strict(),
  refresh: z.object({ refreshToken: z.string().min(1).max(256) }).strict(),
  logout: z.object({ refreshToken: z.string().min(1).max(256) }).strict(),
};

function preventCaching(res) {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
}

async function mobileGoogle(req, res) {
  const user = await authenticateGoogleIdToken(req.body.idToken);
  const tokens = await issueTokenPair(user);
  preventCaching(res);
  res.status(200).json({ user: serializeUser(user), ...tokens });
}

async function register(req, res) {
  const { user, tokens } = await registerWithEmailPassword(req.body);
  preventCaching(res);
  res.status(201).json({ user: serializeUser(user), ...tokens });
}

async function login(req, res) {
  const { user, tokens } = await authenticateEmailPassword(req.body);
  preventCaching(res);
  res.status(200).json({ user: serializeUser(user), ...tokens });
}

function startGoogle(req, res, next) {
  preventCaching(res);
  return next();
}

async function googleCallback(req, res) {
  preventCaching(res);
  try {
    const code = await createAuthorizationCode(req.user.id);
    const callback = new URL(env.webAuthCallbackUrl);
    callback.searchParams.set('code', code);
    res.set('Referrer-Policy', 'no-referrer');
    res.redirect(303, callback.toString());
  } catch (error) {
    req.log.error({ err: error }, 'Could not create OAuth authorization code');
    res.status(500).json({
      error: {
        code: 'AUTHORIZATION_CODE_CREATION_FAILED',
        message: 'Could not complete sign-in.',
        requestId: req.id,
      },
    });
  }
}

async function exchange(req, res) {
  const tokens = await exchangeAuthorizationCode(req.body.code);
  preventCaching(res);
  res.status(200).json(tokens);
}

async function refresh(req, res) {
  const tokens = await rotateRefreshToken(req.body.refreshToken);
  preventCaching(res);
  res.status(200).json(tokens);
}

async function logout(req, res) {
  await revokeRefreshToken(req.body.refreshToken);
  preventCaching(res);
  res.status(204).end();
}

function me(req, res) {
  res.status(200).json({ user: serializeUser(req.user) });
}

module.exports = {
  schemas,
  startGoogle,
  googleCallback,
  mobileGoogle,
  register,
  login,
  exchange,
  refresh,
  logout,
  me,
};
