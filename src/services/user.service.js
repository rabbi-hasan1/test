const User = require('../models/user.model');
const HttpError = require('../utils/http-error');

async function findOrCreateGoogleUser(profile) {
  const normalizedEmail = profile.email.trim().toLowerCase();
  const update = {
    email: normalizedEmail,
    name: profile.name.trim().slice(0, 200) || normalizedEmail,
    picture: profile.picture.slice(0, 2048),
    emailVerified: true,
  };

  const existingGoogleUser = await User.findOne({ googleId: profile.googleId });
  if (existingGoogleUser) {
    Object.assign(existingGoogleUser, update);
    return existingGoogleUser.save();
  }

  const existingEmailUser = await User.findOne({ email: normalizedEmail });
  if (existingEmailUser) {
    if (existingEmailUser.googleId !== profile.googleId) {
      throw new HttpError(409, 'This email is already linked to another Google account.', 'ACCOUNT_CONFLICT');
    }
    Object.assign(existingEmailUser, update);
    return existingEmailUser.save();
  }

  try {
    return await User.create({ googleId: profile.googleId, ...update });
  } catch (error) {
    if (error.code !== 11000) throw error;

    const racedUser = await User.findOne({ googleId: profile.googleId });
    if (racedUser) {
      Object.assign(racedUser, update);
      return racedUser.save();
    }

    throw new HttpError(409, 'Unable to link this Google account.', 'ACCOUNT_CONFLICT');
  }
}

module.exports = { findOrCreateGoogleUser };
