const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const AuthCode = require('../models/auth-code.model');
const RefreshToken = require('../models/refresh-token.model');
const User = require('../models/user.model');
const env = require('../config/env');
const { createOpaqueToken, hashToken } = require('../utils/crypto');
const { hashPassword, verifyPassword } = require('../utils/password');
const HttpError = require('../utils/http-error');
const { findOrCreateGoogleUser } = require('./user.service');

const googleClient = new OAuth2Client();
const AUTH_CODE_TTL_MS = 5 * 60 * 1000;

async function authenticateGoogleIdToken(idToken) {
  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.allowedGoogleClientIds,
    });
  } catch {
    throw new HttpError(401, 'Invalid Google ID token.', 'INVALID_GOOGLE_TOKEN');
  }

  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new HttpError(401, 'Google account must have a verified email.', 'UNVERIFIED_GOOGLE_EMAIL');
  }

  return findOrCreateGoogleUser({
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email,
    picture: payload.picture || '',
  });
}

async function registerWithEmailPassword({ email, password, name }) {
  const normalizedEmail = email.trim().toLowerCase();
  const userName = name?.trim() || normalizedEmail.split('@')[0];

  try {
    const user = await User.create({
      email: normalizedEmail,
      name: userName.slice(0, 200),
      passwordHash: await hashPassword(password),
      emailVerified: false,
    });
    return { user, tokens: await issueTokenPair(user) };
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      throw new HttpError(409, 'An account with this email already exists.', 'ACCOUNT_EXISTS');
    }
    throw error;
  }
}

async function authenticateEmailPassword({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user?.passwordHash) {
    await hashPassword(password);
    throw new HttpError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new HttpError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  return { user, tokens: await issueTokenPair(user) };
}

async function createAuthorizationCode(userId) {
  const code = createOpaqueToken();
  await AuthCode.create({
    codeHash: hashToken(code),
    userId,
    expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
  });
  return code;
}

async function exchangeAuthorizationCode(code) {
  const record = await AuthCode.findOneAndDelete({
    codeHash: hashToken(code),
    expiresAt: { $gt: new Date() },
  });
  if (!record) {
    throw new HttpError(400, 'Authorization code is invalid or expired.', 'INVALID_AUTH_CODE');
  }

  const user = await User.findById(record.userId);
  if (!user) throw new HttpError(401, 'Account no longer exists.', 'USER_NOT_FOUND');
  return issueTokenPair(user);
}

async function issueTokenPair(user) {
  const accessToken = jwt.sign(
    { sub: user.id, typ: 'access' },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: env.accessTokenTtl,
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
    },
  );
  const refreshToken = createOpaqueToken();
  const refreshExpiresAt = new Date(
    Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );

  await RefreshToken.create({
    tokenHash: hashToken(refreshToken),
    userId: user.id,
    expiresAt: refreshExpiresAt,
  });

  return {
    tokenType: 'Bearer',
    accessToken,
    expiresIn: env.accessTokenTtl,
    refreshToken,
    refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
  };
}

async function rotateRefreshToken(token) {
  const current = await RefreshToken.findOneAndUpdate(
    {
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { revokedAt: new Date() } },
    { new: false },
  );

  if (!current) {
    throw new HttpError(401, 'Refresh token is invalid or expired.', 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(current.userId);
  if (!user) throw new HttpError(401, 'Account no longer exists.', 'USER_NOT_FOUND');
  return issueTokenPair(user);
}

async function revokeRefreshToken(token) {
  await RefreshToken.updateOne(
    { tokenHash: hashToken(token), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
    });
    if (typeof payload === 'string' || payload.typ !== 'access' || !payload.sub) {
      throw new Error('Invalid access-token claims.');
    }
    return payload;
  } catch {
    throw new HttpError(401, 'Access token is invalid or expired.', 'INVALID_ACCESS_TOKEN');
  }
}

module.exports = {
  authenticateGoogleIdToken,
  registerWithEmailPassword,
  authenticateEmailPassword,
  createAuthorizationCode,
  exchangeAuthorizationCode,
  issueTokenPair,
  rotateRefreshToken,
  revokeRefreshToken,
  verifyAccessToken,
};
