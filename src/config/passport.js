const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const env = require('./env');
const { findOrCreateGoogleUser } = require('../services/user.service');

passport.use(
  new GoogleStrategy(
    {
      clientID: env.googleClientId,
      clientSecret: env.googleClientSecret,
      callbackURL: env.googleCallbackUrl,
      passReqToCallback: false,
      state: true,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value;
        const emailVerified =
          profile._json?.email_verified === true ||
          profile._json?.verified_email === true;

        if (!email || !emailVerified) {
          return done(null, false, { message: 'A verified Google email is required.' });
        }

        const user = await findOrCreateGoogleUser({
          googleId: profile.id,
          email,
          name: profile.displayName || '',
          picture: profile.photos?.[0]?.value || '',
        });

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    },
  ),
);

module.exports = passport;
