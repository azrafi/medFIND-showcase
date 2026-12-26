const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

for (const key of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable ${key}. Copy .env.example to .env and fill it in.`);
  }
}

const int = (key, fallback) => {
  const value = parseInt(process.env[key], 10);
  return Number.isNaN(value) ? fallback : value;
};

const noSlash = (url) => url.replace(/\/+$/, '');
// Render sets this to the public address of the API, e.g. https://<name>.onrender.com
const hostedUrl = process.env.RENDER_EXTERNAL_URL || '';

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: int('BCRYPT_SALT_ROUNDS', 10),
  ports: {
    all: int('PORT', int('PORT_ALL', 5000)), // hosting services choose the port and pass it as PORT
    member1: int('PORT_MEMBER1', 9421),
    member2: int('PORT_MEMBER2', 9050),
    member3: int('PORT_MEMBER3', 1783),
    member4: int('PORT_MEMBER4', 1274),
  },
  publicBaseUrl: noSlash(process.env.PUBLIC_BASE_URL || hostedUrl),
  // Number of proxies in front of the API, so rate limits count each visitor and not the proxy. 0 = none (local).
  trustProxy: int('TRUST_PROXY', process.env.RENDER ? 1 : 0),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  // Member 2 - Email Notifications: real sending needs mode "emailjs" and all four EmailJS values, otherwise emails are logged
  email: {
    mode: process.env.EMAIL_MODE || 'log',
    serviceId: process.env.EMAILJS_SERVICE_ID || '',
    templateId: process.env.EMAILJS_TEMPLATE_ID || '',
    publicKey: process.env.EMAILJS_PUBLIC_KEY || '',
    privateKey: process.env.EMAILJS_PRIVATE_KEY || '',
    stockAlerts: process.env.EMAIL_STOCK_ALERTS === 'true',
    appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  },
  timezoneOffset: process.env.TIMEZONE_OFFSET || '+06:00',
  reservation: {
    graceMinutes: int('RESERVATION_PICKUP_GRACE_MINUTES', 120),
    minLeadMinutes: int('RESERVATION_MIN_LEAD_MINUTES', 30),
    maxDaysAhead: int('RESERVATION_MAX_DAYS_AHEAD', 7),
  },
  suspension: {
    minValidComplaints: int('SUSPENSION_MIN_VALID_COMPLAINTS', 3),
    windowDays: int('SUSPENSION_WINDOW_DAYS', 30),
  },
  // Member 4 - Low-Stock & Expiry Alerts: a batch is "near expiry" within this many days
  alerts: {
    nearExpiryDays: int('ALERT_NEAR_EXPIRY_DAYS', 30),
  },
  // Member 4 - AI Medicine Information: empty key = demo generator (no network call)
  ai: {
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    timeoutMs: int('AI_TIMEOUT_MS', 20000),
  },
  // Member 1 - Online Payment (Stripe test mode)
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  // where the gateway sends the browser back to (backend) and where we then send it (frontend)
  backendUrl: noSlash(process.env.BACKEND_URL || hostedUrl || `http://localhost:${int('PORT_ALL', 5000)}`),
  frontendUrl: noSlash(process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:5173'),
  cronEnabled: process.env.CRON_ENABLED !== 'false',
};
