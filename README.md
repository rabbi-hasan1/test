# Google Authentication API

Express and MongoDB API for email/password and Google sign-in from browser and native mobile clients. All sign-in methods receive the same short-lived bearer access token and a rotating opaque refresh token.

## Requirements

- Node.js 20+
- MongoDB 6+
- A Google Cloud project with OAuth credentials configured for your web, iOS, and Android applications

## Run locally

1. Copy `.env.example` to `.env` and set the values. Use separate random secrets (at least 32 characters) for `SESSION_SECRET` and `JWT_SECRET`.
2. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, the OAuth callback URL, accepted mobile client IDs, and the exact web callback URL.
3. Ensure Google OAuth redirects to `GOOGLE_CALLBACK_URL` and configure the listed origins in `CORS_ORIGINS`.
4. Install and start:

   ```sh
   npm install
   npm run dev
   ```

The API listens on `PORT` (default `3000`). Readiness and liveness are at `/health/ready` and `/health/live`.

## Sign-in flows

### Email and password

Create a password-backed account with `POST /api/v1/auth/register`:

```json
{ "email": "user@example.com", "password": "a-long-unique-password", "name": "User" }
```

Passwords must be 12–128 characters. The API stores a scrypt hash, normalizes email addresses to lowercase, and returns the same access/refresh token pair as the other sign-in methods. `name` is optional.

Sign in with `POST /api/v1/auth/login`:

```json
{ "email": "user@example.com", "password": "a-long-unique-password" }
```

Email/password accounts are not email-verified (`emailVerified` is `false`); this API does not yet send verification or password-reset emails. Google accounts are not automatically linked to password accounts with the same email.

### Browser

1. Navigate the browser to `GET /api/v1/auth/google`.
2. Google returns to `GOOGLE_CALLBACK_URL`. The API creates a one-time authorization code and redirects to the configured `WEB_AUTH_CALLBACK_URL` with `?code=...`.
3. Exchange that code immediately with `POST /api/v1/auth/exchange` and JSON `{ "code": "..." }`.
4. Keep the access token in memory where possible. Send it as `Authorization: Bearer <accessToken>`.

The authorization code is random, expires in five minutes, is stored hashed, and can only be used once. Never put tokens in the callback URL.

### Native mobile

Use the native Google SDK with the appropriate platform OAuth client ID. Send its Google ID token to `POST /api/v1/auth/google/mobile`:

```json
{ "idToken": "<google-id-token>" }
```

The API verifies the token signature, expiry, issuer, and audience with Google. The web and native client IDs must be included in `GOOGLE_ALLOWED_CLIENT_IDS`.

### Token lifecycle

- `POST /api/v1/auth/refresh` with `{ "refreshToken": "..." }` rotates the refresh token. The previous token is immediately invalidated.
- `POST /api/v1/auth/logout` with `{ "refreshToken": "..." }` revokes that refresh token.
- `GET /api/v1/auth/me` returns the authenticated user.

Tokens and sensitive authentication responses use `Cache-Control: no-store`. Refresh tokens should be stored in platform-secure storage on mobile; browser applications should keep them out of URLs and persistent JavaScript storage where possible.

## Production checklist

- Use HTTPS for the API, Google callback, and browser callback.
- Set a strong, unique `SESSION_SECRET` and `JWT_SECRET`; store secrets in a managed secret store.
- Set `TRUST_PROXY` to the exact trusted reverse-proxy hop count, never a broader value than the deployment requires.
- Set explicit browser `CORS_ORIGINS`, Google OAuth client IDs, database access controls, and network restrictions.
- Use a MongoDB replica set/managed service with TLS, backups, and monitoring. Required model indexes are explicitly ensured at startup; automatic index builds are disabled.
- The built-in rate limits are per process; use an API gateway or shared rate-limit store when deploying multiple instances.
- Keep dependencies patched; terminate TLS at a trusted proxy and set deployment-level request/time limits.

## API summary

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Create an email/password account |
| POST | `/api/v1/auth/login` | Sign in with email/password |
| GET | `/api/v1/auth/google` | Start browser Google OAuth |
| GET | `/api/v1/auth/google/callback` | Handle Google callback |
| POST | `/api/v1/auth/exchange` | Exchange one-time code for tokens |
| POST | `/api/v1/auth/google/mobile` | Verify native Google ID token |
| POST | `/api/v1/auth/refresh` | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Revoke refresh token |
| GET | `/api/v1/auth/me` | Get current user (Bearer token) |
| GET | `/health/live` | Liveness probe |
| GET | `/health/ready` | MongoDB readiness probe |
# test
