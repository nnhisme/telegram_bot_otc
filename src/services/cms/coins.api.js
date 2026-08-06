const { cmsClient, isCacheValid, setCache, getCache } = require('./_client');

/**
 * Coins API — GET /api/coins/prices
 * Fetches live coin prices from CMS backend
 */

const CACHE_KEY = 'coin-prices';

const CRYPTO_TO_COINGECKO = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  USDT: 'tether',
};

function extractPriceList(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

function normalizeCoinId(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function normalizeCoinCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase();
}

function toCoinGeckoId(cryptoCodeOrId) {
  const code = normalizeCoinCode(cryptoCodeOrId);
  return CRYPTO_TO_COINGECKO[code] || normalizeCoinId(cryptoCodeOrId);
}

function buildCacheKey(ids, vsCurrencies) {
  return `${CACHE_KEY}:${ids || 'bitcoin,ethereum,tether'}:${vsCurrencies || 'usd'}`;
}

/**
 * Fetch live coin prices from CMS
 * Uses in-memory cache to avoid repeated API calls
 * @param {Object} params - Optional query params (ids, vs_currencies)
 * @returns {Promise<Object>} API response data
 */
async function getCoinPrices(params = {}) {
  const mergedParams = {
    ids: 'bitcoin,ethereum,tether',
    vs_currencies: 'usd',
    ...params,
  };
  const cacheKey = buildCacheKey(mergedParams.ids, mergedParams.vs_currencies);

  if (isCacheValid(cacheKey)) {
    return getCache(cacheKey);
  }

  const response = await cmsClient.get('/coins/prices', {
    params: mergedParams,
  });

  setCache(cacheKey, response.data);

  return response.data;
}

/**
 * Fetch USD price for a single coin by crypto code (BTC/ETH/USDT)
 * @param {string} cryptoCode - Crypto code
 * @returns {Promise<number|null>} coin price in USD
 */
async function getCoinPriceByCode(cryptoCode) {
  const id = toCoinGeckoId(cryptoCode);
  const payload = await getCoinPrices({ ids: id, vs_currencies: 'usd' });
  const results = extractPriceList(payload);
  const match = results.find((coin) => normalizeCoinId(coin?.id) === id);
  const price = Number(match?.usd);
  return Number.isFinite(price) && price > 0 ? price : null;
}

/**
 * Find cached coin price object by coin code
 * @param {string} code - Crypto code (e.g. BTC, ETH, USDT)
 * @returns {Object|null} Price object or null
 */
function findCachedCoinPriceByCode(code) {
  const id = toCoinGeckoId(code);
  const usdCacheKey = buildCacheKey(id, 'usd');

  if (!isCacheValid(usdCacheKey)) return null;
  const cached = getCache(usdCacheKey);
  const results = extractPriceList(cached);
  return results.find((c) => normalizeCoinId(c?.id) === id) || null;
}

module.exports = {
  getCoinPrices,
  getCoinPriceByCode,
  findCachedCoinPriceByCode,
  // Backward-compatible aliases
  getCoins: getCoinPrices,
  getCoinById: getCoinPriceByCode,
  findCachedCoinByCode: findCachedCoinPriceByCode,
};
