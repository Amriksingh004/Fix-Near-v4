import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawClientUrl = process.env.CLIENT_URL || 'http://18.234.31.235:5173,http://localhost:5173';
const parsedClientUrls = rawClientUrl
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedClientUrls = Array.from(
  new Set([...parsedClientUrls, 'http://18.234.31.235:5173', 'http://localhost:5173'])
);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fixnear',
  clientUrl: parsedClientUrls[0] || 'http://18.234.31.235:5173',
  clientUrls: allowedClientUrls,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev_fixnear_access_secret_change_in_prod_32c',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_fixnear_refresh_secret_change_in_prod_32c',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB) || 5,
  slaCheckIntervalMinutes: Number(process.env.SLA_CHECK_INTERVAL_MINUTES) || 5,
};

export function corsOriginValidator(origin, callback) {
  if (!origin) {
    return callback(null, true);
  }
  const normalized = origin.trim().replace(/\/+$/, '');
  if (env.clientUrls.includes(normalized)) {
    return callback(null, true);
  }
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
}
