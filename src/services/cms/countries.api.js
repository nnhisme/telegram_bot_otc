const { cmsClient, isCacheValid, setCache, getCache } = require('./_client');

/**
 * Countries API — GET /api/countries
 * Docs: BOT_API_DOCS.txt section 1 & 2
 */

const CACHE_KEY = 'countries';

/**
 * Fetch all active countries from CMS
 * Uses in-memory cache to avoid repeated API calls
 * @param {Object} params - Optional query params (page, limit, search, isActive, sort)
 * @returns {Promise<Object>} API response data
 */
async function getCountries(params = {}) {
  const hasCustomParams = Object.keys(params).length > 0;

  if (!hasCustomParams && isCacheValid(CACHE_KEY)) {
    return getCache(CACHE_KEY);
  }

  const response = await cmsClient.get('/countries', {
    params: { isActive: true, limit: 100, ...params },
  });

  // Log country codes for debugging
  const countryCodes = response.data?.data?.results?.map((c) => c.code) || [];
  console.log('[getCountries] Fetched countries from CMS:', {
    count: countryCodes.length,
    codes: countryCodes,
  });

  if (!hasCustomParams) {
    setCache(CACHE_KEY, response.data);
  }

  return response.data;
}

/**
 * Fetch a single country by MongoDB ID
 * @param {string} countryId - MongoDB ObjectId
 * @returns {Promise<Object>} API response data
 */
async function getCountryById(countryId) {
  const response = await cmsClient.get(`/countries/${countryId}`);
  return response.data;
}

/**
 * Find country from cached list by country code
 * @param {string} code - Country code (e.g. 'VN', 'JP')
 * @returns {Object|null} Country object or null
 */
function findCachedCountryByCode(code) {
  if (!isCacheValid(CACHE_KEY)) return null;
  const cached = getCache(CACHE_KEY);
  const results = cached?.data?.results || [];
  return results.find((c) => c.code === code) || null;
}

module.exports = {
  getCountries,
  getCountryById,
  findCachedCountryByCode,
};
