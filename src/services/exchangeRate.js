const {
  getExchangeRates,
  getExchangeRateByPair,
} = require('./cms/exchangeRates.api');
const { getCoinPrices } = require('./cms/coins.api');

/**
 * Exchange Rate Service (CMS-only)
 * All rates/prices are fetched via CMS public APIs:
 *   - GET /api/coins/prices
 *   - GET /api/exchange-rates
 */

// ========================================
// CUSTOM ERROR
// ========================================
class RateUnavailableError extends Error {
  constructor(message = 'RATE_UNAVAILABLE') {
    super(message);
    this.name = 'RateUnavailableError';
    this.code = 'RATE_UNAVAILABLE';
  }
}

const CRYPTO_TO_COINGECKO = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  USDT: 'tether',
};

/**
 * Validate a price value — must be a finite number > 0
 */
function isValidPrice(val) {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

/**
 * Fetch crypto prices from CMS /coins/prices API
 * Returns { BTC: number, ETH: number, USDT: number } in USD
 * Throws RateUnavailableError on failure
 */
async function fetchCryptoPrices() {
  try {
    const payload = await getCoinPrices({
      ids: 'bitcoin,ethereum,tether',
      vs_currencies: 'usd',
    });

    const rows = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : [];

    const prices = {};
    for (const [code, geckoId] of Object.entries(CRYPTO_TO_COINGECKO)) {
      const row = rows.find(
        (item) => String(item?.id || '').toLowerCase() === geckoId,
      );
      const val = Number(row?.usd);
      if (!isValidPrice(val)) {
        throw new Error(`Invalid CMS coin price for ${code}: ${row?.usd}`);
      }
      prices[code] = val;
    }

    return prices;
  } catch (error) {
    throw new RateUnavailableError(
      `CMS /coins/prices unavailable: ${error.message}`,
    );
  }
}

// ========================================
// 2) CMS exchange-rates — USD → Fiat
// ========================================

/**
 * Fetch USD → Fiat conversion rates from CMS /exchange-rates
 * Returns a map: { USD: 1, VND: ..., JPY: ... }
 * Throws RateUnavailableError on failure
 */
async function fetchFiatRates() {
  try {
    const payload = await getExchangeRates({ base: 'USD' });
    const rows = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : [];

    const rates = { USD: 1 };
    rows.forEach((item) => {
      const code = String(item?.currency || '')
        .trim()
        .toUpperCase();
      const rate = Number(item?.rate);
      if (code && Number.isFinite(rate) && rate > 0) {
        rates[code] = rate;
      }
    });

    return rates;
  } catch (error) {
    throw new RateUnavailableError(
      `CMS /exchange-rates unavailable: ${error.message}`,
    );
  }
}

// ========================================
// PUBLIC API
// ========================================

/**
 * Initialize exchange rates on startup (via CMS APIs)
 * @returns {Promise<Object>} Initial crypto prices
 */
async function fetchExchangeRates() {
  const [cryptoPrices] = await Promise.all([
    fetchCryptoPrices(),
    fetchFiatRates(),
  ]);
  return cryptoPrices;
}

/**
 * Get the current price of a crypto in USD (from CMS /coins/prices)
 * @param {string} cryptoCode - Crypto code (USDT, BTC, ETH)
 * @returns {Promise<number>} Price in USD
 * @throws {RateUnavailableError} If rate cannot be determined
 */
async function getCryptoPriceUSD(cryptoCode) {
  const prices = await fetchCryptoPrices();
  const price = prices[cryptoCode];

  if (!isValidPrice(price)) {
    throw new RateUnavailableError(
      `No valid USD price for ${cryptoCode}: ${price}`,
    );
  }

  return price;
}

/**
 * Get USD → Fiat conversion rate
 * @param {string} fiatCode - Fiat currency code (e.g. 'USD', 'VND', 'JPY')
 * @returns {Promise<number>} 1 USD = ? fiatCode
 * @throws {RateUnavailableError} If rate cannot be determined
 */
async function getUsdToFiatRate(fiatCode) {
  // Short-circuit for USD — no API call needed
  if (fiatCode === 'USD') return 1;

  const rates = await fetchFiatRates();
  const rate = rates[fiatCode];

  if (!isValidPrice(rate)) {
    throw new RateUnavailableError(
      `No valid rate for USD→${fiatCode}: ${rate}`,
    );
  }

  return rate;
}

/**
 * Get exchange rate: 1 CRYPTO = ? FIAT
 * Uses CMS API helper (/exchange-rates + /coins/prices via CMS backend)
 *
 * @param {string} cryptoCode - Crypto code (USDT, BTC, ETH)
 * @param {string} fiatCode - Fiat currency code (USD, VND, JPY, etc.)
 * @returns {Promise<number>} Exchange rate (1 CRYPTO = ? FIAT)
 * @throws {RateUnavailableError}
 */
async function getCryptoExchangeRate(cryptoCode, fiatCode) {
  const rate = await getExchangeRateByPair(cryptoCode, fiatCode);

  if (!isValidPrice(rate)) {
    throw new RateUnavailableError(
      `No valid CMS rate for ${cryptoCode}→${fiatCode}: ${rate}`,
    );
  }

  return rate;
}

/**
 * Get all crypto exchange rates (in USD)
 * @returns {Promise<Object>} { BTC: number, ETH: number, USDT: number }
 */
async function getAllCryptoPrices() {
  return await fetchCryptoPrices();
}

module.exports = {
  fetchExchangeRates,
  fetchCryptoPrices,
  fetchFiatRates,
  getCryptoPriceUSD,
  getUsdToFiatRate,
  getCryptoExchangeRate,
  getAllCryptoPrices,
  RateUnavailableError,
  isValidPrice,
};
