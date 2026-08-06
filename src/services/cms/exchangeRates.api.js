const { cmsClient, isCacheValid, setCache, getCache } = require('./_client');

/**
 * Exchange Rates API — GET /api/exchange-rates
 * Fetches USD -> fiat rates from CMS backend.
 * Pair rate (crypto -> fiat) is computed by:
 *   coinUSD( /api/coins/prices ) * usdToFiat( /api/exchange-rates )
 */

const CACHE_KEY = 'exchange-rates';
const COIN_PRICE_CACHE_KEY = 'coin-prices-usd';

const CRYPTO_TO_COINGECKO = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  USDT: 'tether',
};

function normalizeCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase();
}

function normalizeId(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function toCoinId(cryptoCodeOrId) {
  const code = normalizeCode(cryptoCodeOrId);
  return CRYPTO_TO_COINGECKO[code] || normalizeId(cryptoCodeOrId);
}

function extractExchangeRates(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

function extractCoinPrices(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

/**
 * Fetch all exchange rates from CMS
 * Uses in-memory cache (5-min TTL) for default request.
 * @param {Object} params - Optional query params (base, currencies)
 * @returns {Promise<Object>} API response data
 */
async function getExchangeRates(params = {}) {
  const hasCustomParams = Object.keys(params).length > 0;

  if (!hasCustomParams && isCacheValid(CACHE_KEY)) {
    return getCache(CACHE_KEY);
  }

  const response = await cmsClient.get('/exchange-rates', {
    params: { base: 'USD', ...params },
  });

  if (!hasCustomParams) {
    setCache(CACHE_KEY, response.data);
  }

  return response.data;
}

/**
 * Fetch the exchange rate for a specific crypto/fiat pair from CMS
 * @param {string} cryptoCode - Crypto code (e.g. 'BTC', 'ETH', 'USDT')
 * @param {string} fiatCode   - Fiat currency code (e.g. 'VND', 'USD', 'JPY')
 * @returns {Promise<number|null>} Rate value (1 crypto = ? fiat) or null if not found
 */
async function getExchangeRateByPair(cryptoCode, fiatCode) {
  try {
    const fiat = normalizeCode(fiatCode);
    const cryptoId = toCoinId(cryptoCode);

    let usdToFiatRate = 1;
    if (fiat !== 'USD') {
      const fiatPayload = await getExchangeRates({
        base: 'USD',
        currencies: fiat,
      });
      const fiatRates = extractExchangeRates(fiatPayload);
      const fiatMatch = fiatRates.find(
        (item) => normalizeCode(item?.currency) === fiat,
      );
      usdToFiatRate = Number(fiatMatch?.rate);
    }

    if (!Number.isFinite(usdToFiatRate) || usdToFiatRate <= 0) {
      return null;
    }

    let coinPayload;
    const coinCacheKey = `${COIN_PRICE_CACHE_KEY}:${cryptoId}`;
    if (isCacheValid(coinCacheKey)) {
      coinPayload = getCache(coinCacheKey);
    } else {
      const response = await cmsClient.get('/coins/prices', {
        params: { ids: cryptoId, vs_currencies: 'usd' },
      });
      coinPayload = response.data;
      setCache(coinCacheKey, coinPayload);
    }

    const coinPrices = extractCoinPrices(coinPayload);
    const coinMatch = coinPrices.find(
      (item) => normalizeId(item?.id) === normalizeId(cryptoId),
    );
    const coinUsd = Number(coinMatch?.usd);

    if (!Number.isFinite(coinUsd) || coinUsd <= 0) {
      return null;
    }

    return coinUsd * usdToFiatRate;
  } catch (error) {
    return null;
  }
}

/**
 * Find an exchange rate from the cached list
 * @param {string} cryptoCode - Crypto code
 * @param {string} fiatCode   - Fiat code
 * @returns {Object|null} Rate object or null
 */
function findCachedExchangeRate(cryptoCode, fiatCode) {
  if (!isCacheValid(CACHE_KEY)) return null;
  const cached = getCache(CACHE_KEY);
  const results = extractExchangeRates(cached);
  const fiat = normalizeCode(fiatCode);
  const match = results.find((r) => normalizeCode(r?.currency) === fiat);

  if (!match) return null;

  const rate = Number(match.rate);
  if (!Number.isFinite(rate) || rate <= 0) return null;

  return {
    currency: fiat,
    rate,
    base: 'USD',
    note: `USD->${fiat} only. For full ${normalizeCode(cryptoCode)}->${fiat}, use getExchangeRateByPair().`,
  };
}

module.exports = {
  getExchangeRates,
  getExchangeRateByPair,
  findCachedExchangeRate,
};
