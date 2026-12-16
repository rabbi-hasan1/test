const User = require('../models/user.model');
const { verifyAccessToken } = require('../services/auth.service');
const HttpError = require('../utils/http-error');

async function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!match) return next(new HttpError(401, 'Bearer access token is required.', 'AUTHENTICATION_REQUIRED'));

  try {
    const payload = verifyAccessToken(match[1]);
    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new HttpError(401, 'Account no longer exists.', 'USER_NOT_FOUND'));
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = authenticate;
