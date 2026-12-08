const path = require('path');
const os = require('node:os');
const { randomBytes } = require('node:crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const isProduction = isVercel || process.env.NODE_ENV === 'production';

const configuredJwtSecret = process.env.JWT_SECRET?.trim();
const jwtSecretIsValid = Boolean(configuredJwtSecret
  && !configuredJwtSecret.startsWith('dev_only_')
  && configuredJwtSecret !== 'replace_with_secure_random_secret'
  && (!isProduction || configuredJwtSecret.length >= 32));

const env = {
  isProduction,
  isVercel,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || process.env.BACKEND_PORT || '5000', 10),
  mongodbUri: process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gramaforge',
  jwtSecret: jwtSecretIsValid ? configuredJwtSecret : (isProduction ? null : randomBytes(32).toString('hex')),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || '10', 10),
  corsOrigin: process.env.CLIENT_URL || process.env.CORS_ORIGIN || 'http://localhost:5173',
  aiServiceUrl: process.env.AI_SERVICE_URL || (isProduction ? 'https://ai-service-mu-gules.vercel.app' : 'http://127.0.0.1:8000'),
  aiTimeoutMs: isVercel ? 10000 : 15000,
  aiServiceApiKey: process.env.AI_SERVICE_API_KEY?.trim() || null,
  uploadDir: process.env.UPLOAD_DIR || (isVercel ? path.join(os.tmpdir(), 'gramaforge-uploads') : path.resolve(__dirname, '..', 'uploads')),
  maxUploadSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10),
};

module.exports = env;
