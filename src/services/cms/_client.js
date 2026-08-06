const axios = require('axios');
const { config } = require('../../config/config');

/**
 * Shared CMS HTTP client and in-memory cache utilities
 * Used by all CMS API modules
 */

// Normalize base URL: strip trailing slash
const CMS_BASE_URL = config.CMS_API_URL.replace(/\/+$/, '');

const cmsClient = axios.create({
  baseURL: CMS_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    ...(config.CMS_SECURITY_CODE
      ? { 'x-cms-security-code': config.CMS_SECURITY_CODE }
      : {}),
  },
});

// ========================================
// IN-MEMORY CACHE
// ========================================

const cache = {};

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function isCacheValid(key) {
  return cache[key]?.data && Date.now() - cache[key].timestamp < CACHE_TTL;
}

function setCache(key, data) {
  cache[key] = { data, timestamp: Date.now() };
}

/**
 * Clear cache by key, or all if no key provided
 * @param {string} [key]
 */
function clearCache(key) {
  if (key) {
    cache[key] = { data: null, timestamp: 0 };
  } else {
    Object.keys(cache).forEach((k) => {
      cache[k] = { data: null, timestamp: 0 };
    });
  }
}

/**
 * Get cached data by key
 * @param {string} key
 * @returns {*} cached data or null
 */
function getCache(key) {
  return cache[key]?.data || null;
}

module.exports = {
  cmsClient,
  isCacheValid,
  setCache,
  getCache,
  clearCache,
};
