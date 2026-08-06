const { getFeePercent } = require('../../config');
const { cmsClient, isCacheValid, setCache, getCache } = require('./_client');

/**
 * Fee Rules API - GET /api/fee-rules
 */

function buildCacheKey(countryCode, cityCode) {
  return `fee-rules:${countryCode || 'unknown'}:${cityCode || 'default'}`;
}

function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeFeeRule(raw, countryCode, cityCode) {
  if (!raw || typeof raw !== 'object') return null;

  const buyFeePercent = toNumber(
    raw.buyFeePercent ?? raw.buyFee ?? raw.buy_fee_percent ?? raw.buy_fee,
  );
  const sellFeePercent = toNumber(
    raw.sellFeePercent ?? raw.sellFee ?? raw.sell_fee_percent ?? raw.sell_fee,
  );

  if (buyFeePercent == null || sellFeePercent == null) {
    return null;
  }

  return {
    countryCode: raw.countryCode || raw.country?.code || countryCode,
    cityCode:
      raw.cityCode ||
      raw.locationCode ||
      raw.city?.code ||
      raw.location?.code ||
      cityCode ||
      null,
    buyFeePercent,
    sellFeePercent,
    source: 'cms',
    raw,
  };
}

function extractCandidates(payload) {
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload)) return payload;

  const single =
    payload?.data?.result || payload?.data || payload?.result || payload;
  return single ? [single] : [];
}

function buildFallbackFeeRule(countryCode, cityCode) {
  const fallback = getFeePercent(countryCode, cityCode);
  return {
    countryCode,
    cityCode: cityCode || null,
    buyFeePercent: fallback.BUY,
    sellFeePercent: fallback.SELL,
    source: 'fallback',
  };
}

async function getFeeRules(params = {}) {
  const cacheKey = buildCacheKey(params.countryCode, params.cityCode);

  if (params.countryCode && isCacheValid(cacheKey)) {
    return getCache(cacheKey);
  }

  const response = await cmsClient.get('/fee-rules', { params });
  const payload = response.data;

  if (params.countryCode) {
    setCache(cacheKey, payload);
  }

  return payload;
}

async function getFeeRule(countryCode, cityCode) {
  try {
    const payload = await cmsClient.get('/fee-rules/by-location', {
      params: { countryCode, cityCode },
    });
    const data = payload?.data;
    const candidates = extractCandidates(data);

    for (const candidate of candidates) {
      const normalized = normalizeFeeRule(candidate, countryCode, cityCode);
      if (normalized) {
        return normalized;
      }
    }

    console.warn(
      `⚠️ No fee rule returned by CMS for ${countryCode}/${cityCode}, using fallback`,
    );
    return buildFallbackFeeRule(countryCode, cityCode);
  } catch (error) {
    console.error(
      `⚠️ Failed to fetch fee rules for ${countryCode}/${cityCode}:`,
      error.message,
    );
    return buildFallbackFeeRule(countryCode, cityCode);
  }
}

module.exports = {
  getFeeRules,
  getFeeRule,
};
