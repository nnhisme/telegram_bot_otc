const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

/**
 * Configuration object - Centralized management of environment variables
 */
const config = {
  // Telegram Bot Token (required)
  BOT_TOKEN: process.env.BOT_TOKEN || '',

  // Redis connection URL
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',

  // MongoDB connection URL
  // Optional: only used for read-only fallback paths when CMS auth is unavailable
  MONGODB_URL: process.env.MONGODB_URL || '',

  // Admin Group ID for forwarding orders
  ADMIN_GROUP_ID: process.env.ADMIN_GROUP_ID || '',

  // Admin User IDs (comma-separated)
  ADMIN_IDS: process.env.ADMIN_IDS
    ? process.env.ADMIN_IDS.split(',').map((id) => id.trim())
    : [],

  // CMS Backend API URL (for countries, cities, fee-rules, etc.)
  CMS_API_URL: process.env.CMS_API_URL || 'http://localhost:3000',

  // Shared secret code for CMS internal bot calls
  CMS_SECURITY_CODE: process.env.CMS_SECURITY_CODE || '',

  // ExchangeRate-API Key (for USD → fiat conversion)
  EXCHANGERATE_API_KEY: process.env.EXCHANGERATE_API_KEY || '',

  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',

  // Session TTL (24 hours in seconds)
  SESSION_TTL: 86400,
};

/**
 * Validate required configuration
 * Throws error if critical config is missing
 */
function validateConfig() {
  if (!config.BOT_TOKEN) {
    throw new Error('BOT_TOKEN is required in .env file');
  }

  if (!config.REDIS_URL) {
    throw new Error('REDIS_URL is required in .env file');
  }

  console.log('✅ Configuration validated successfully');
}

module.exports = { config, validateConfig };
