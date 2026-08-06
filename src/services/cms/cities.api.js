const { cmsClient, isCacheValid, setCache, getCache } = require('./_client');

/**
 * Cities API - GET /api/cities
 */

function getResults(payload) {
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload)) return payload;
  return [];
}

function buildCacheKey(countryCode) {
  return `cities:${countryCode || 'all'}`;
}

async function getCities(params = {}) {
  const cacheKey = buildCacheKey(params.countryCode);
  const hasCountryCode = Boolean(params.countryCode);

  if (hasCountryCode && isCacheValid(cacheKey)) {
    return getCache(cacheKey);
  }

  const response = await cmsClient.get('/cities', {
    params: { limit: 100, ...params },
  });

  const payload = response.data;

  if (hasCountryCode) {
    setCache(cacheKey, payload);
  }

  return payload;
}

async function getCitiesByCountryCode(countryCode) {
  const payload = await getCities({ countryCode });
  return getResults(payload);
}

module.exports = {
  getCities,
  getCitiesByCountryCode,
};
