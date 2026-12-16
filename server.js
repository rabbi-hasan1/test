const mongoose = require('mongoose');
const app = require('./src/app');
const env = require('./src/config/env');
const logger = require('./src/utils/logger');
const User = require('./src/models/user.model');
const AuthCode = require('./src/models/auth-code.model');
const RefreshToken = require('./src/models/refresh-token.model');

let server;

async function migrateGoogleIdIndex() {
  let indexes;
  try {
    indexes = await User.collection.indexes();
  } catch (error) {
    if (error.codeName === 'NamespaceNotFound') return;
    throw error;
  }

  const legacyIndex = indexes.find(
    (index) =>
      Object.keys(index.key).length === 1 &&
      index.key.googleId === 1 &&
      index.unique === true &&
      index.sparse !== true,
  );
  if (legacyIndex) {
    await User.collection.dropIndex(legacyIndex.name);
    logger.info({ index: legacyIndex.name }, 'Updated Google account index for password accounts');
  }
}

async function start() {
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 20,
    minPoolSize: 2,
    autoIndex: false,
  });
  await migrateGoogleIdIndex();
  await Promise.all([
    User.createIndexes(),
    AuthCode.createIndexes(),
    RefreshToken.createIndexes(),
  ]);

  server = app.listen(env.port, () => {
    logger.info({ port: env.port, environment: env.nodeEnv }, 'API server listening');
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;

  server.on('error', (error) => {
    logger.fatal({ err: error }, 'HTTP server failed');
    process.exitCode = 1;
  });
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((error) => {
  logger.fatal({ err: error }, 'Failed to start API server');
  process.exit(1);
});
