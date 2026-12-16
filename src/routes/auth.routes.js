const express = require('express');
const passport = require('../config/passport');
const authenticate = require('../middleware/authenticate');
const validateBody = require('../middleware/validate');
const authController = require('../controllers/auth.controller');
const HttpError = require('../utils/http-error');

const router = express.Router();

router.get('/google', authController.startGoogle, (req, res, next) =>
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next),
);

router.get('/google/callback', (req, res, next) =>
  passport.authenticate('google', { session: false }, (error, user) => {
    if (error) return next(error);
    if (!user) return next(new HttpError(401, 'Google sign-in was not successful.', 'GOOGLE_AUTH_FAILED'));
    req.user = user;
    return authController.googleCallback(req, res);
  })(req, res, next),
);

router.post('/google/mobile', validateBody(authController.schemas.mobileGoogle), authController.mobileGoogle);
router.post('/register', validateBody(authController.schemas.register), authController.register);
router.post('/login', validateBody(authController.schemas.login), authController.login);
router.post('/exchange', validateBody(authController.schemas.exchange), authController.exchange);
router.post('/refresh', validateBody(authController.schemas.refresh), authController.refresh);
router.post('/logout', validateBody(authController.schemas.logout), authController.logout);
router.get('/me', authenticate, authController.me);

module.exports = router;
