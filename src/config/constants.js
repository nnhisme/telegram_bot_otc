/**
 * Constants Configuration
 * Chứa dữ liệu tĩnh cho Countries, Cryptos với fee/limits/exchange rates
 */

/**
 * Available Countries with fee, limits
 * Exchange rates sẽ được lấy động từ API
 */
const COUNTRIES = [
  {
    code: 'JP',
    name: 'Nhật Bản',
    nameEn: 'Japan',
    nameJa: '日本',
    flag: '🇯🇵',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'TOKYO', name: 'Tokyo', nameVi: 'Tokyo', nameJa: '東京' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'KR',
    name: 'Hàn Quốc',
    nameEn: 'South Korea',
    nameJa: '韓国',
    flag: '🇰🇷',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'SEOUL', name: 'Seoul', nameVi: 'Seoul', nameJa: 'ソウル' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'VN',
    name: 'Việt Nam',
    nameEn: 'Vietnam',
    nameJa: 'ベトナム',
    flag: '🇻🇳',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      {
        code: 'HCM',
        name: 'Ho Chi Minh City',
        nameVi: 'TP. Hồ Chí Minh',
        nameJa: 'ホーチミン市',
      },
      { code: 'DN', name: 'Da Nang', nameVi: 'Đà Nẵng', nameJa: 'ダナン' },
      { code: 'HN', name: 'Hanoi', nameVi: 'Hà Nội', nameJa: 'ハノイ' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'US',
    name: 'Hoa Kỳ',
    nameEn: 'United States',
    nameJa: 'アメリカ',
    flag: '🇺🇸',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      {
        code: 'CA',
        name: 'California',
        nameVi: 'California',
        nameJa: 'カリフォルニア',
      },
      {
        code: 'LA',
        name: 'Los Angeles',
        nameVi: 'Los Angeles',
        nameJa: 'ロサンゼルス',
      },
      {
        code: 'WM',
        name: 'Westminster',
        nameVi: 'Westminster',
        nameJa: 'ウェストミンスター',
      },
      {
        code: 'NY',
        name: 'New York',
        nameVi: 'New York',
        nameJa: 'ニューヨーク',
      },
    ],
    minAmount: 10000, // Min $10,000 (USA specific)
    maxAmount: 500000, // Max $500,000
  },
  {
    code: 'CA',
    name: 'Canada',
    nameEn: 'Canada',
    nameJa: 'カナダ',
    flag: '🇨🇦',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'TOR', name: 'Toronto', nameVi: 'Toronto', nameJa: 'トロント' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'SG',
    name: 'Singapore',
    nameEn: 'Singapore',
    nameJa: 'シンガポール',
    flag: '🇸🇬',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      {
        code: 'SG',
        name: 'Singapore',
        nameVi: 'Singapore',
        nameJa: 'シンガポール',
      },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'MY',
    name: 'Malaysia',
    nameEn: 'Malaysia',
    nameJa: 'マレーシア',
    flag: '🇲🇾',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'PEN', name: 'Penang', nameVi: 'Penang', nameJa: 'ペナン' },
      {
        code: 'KL',
        name: 'Kuala Lumpur',
        nameVi: 'Kuala Lumpur',
        nameJa: 'クアラルンプール',
      },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'ID',
    name: 'Indonesia',
    nameEn: 'Indonesia',
    nameJa: 'インドネシア',
    flag: '🇮🇩',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'JKT', name: 'Jakarta', nameVi: 'Jakarta', nameJa: 'ジャカルタ' },
      { code: 'BALI', name: 'Bali', nameVi: 'Bali', nameJa: 'バリ' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'PK',
    name: 'Pakistan',
    nameEn: 'Pakistan',
    nameJa: 'パキスタン',
    flag: '🇵🇰',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      {
        code: 'PK',
        name: 'Pakistan',
        nameVi: 'Pakistan',
        nameJa: 'パキスタン',
      },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
  {
    code: 'AE',
    name: 'Các Tiểu vương quốc Ả Rập Thống nhất',
    nameEn: 'United Arab Emirates',
    nameJa: 'アラブ首長国連邦',
    flag: '🇦🇪',
    fiat: 'USD',
    fiatSymbol: '$',
    locations: [
      { code: 'DXB', name: 'Dubai', nameVi: 'Dubai', nameJa: 'ドバイ' },
    ],
    minAmount: 2000, // Min $2,000
    maxAmount: 100000, // Max $100,000
  },
];

/**
 * Fee Rules Configuration
 * Priority: city > country > default
 * Key format for city: "COUNTRY_CODE:LOCATION_CODE"
 */
const FEE_RULES = {
  default: { BUY: 3, SELL: 3 },
  country: {
    US: { BUY: 5, SELL: 3 },
    JP: { BUY: 5, SELL: 5 },
  },
  city: {
    'US:NY': { BUY: 8, SELL: 3 },
  },
};

/**
 * Available Cryptocurrencies with network configurations
 */
const CRYPTOS = [
  {
    code: 'USDT',
    name: 'USDT (Tether)',
    emoji: '💵',
    networks: [
      {
        code: 'TRC20',
        name: 'Tron (TRC20)',
        minAddressLength: 30,
        maxAddressLength: 42,
      },
      {
        code: 'ERC20',
        name: 'Ethereum (ERC20)',
        minAddressLength: 40,
        maxAddressLength: 44,
      },
      {
        code: 'BEP20',
        name: 'BSC (BEP20)',
        minAddressLength: 40,
        maxAddressLength: 44,
      },
    ],
  },
  {
    code: 'BTC',
    name: 'Bitcoin',
    emoji: '₿',
    networks: [
      {
        code: 'BTC',
        name: 'Bitcoin Network',
        minAddressLength: 26,
        maxAddressLength: 62,
      },
      {
        code: 'LIGHTNING',
        name: 'Lightning Network',
        minAddressLength: 10,
        maxAddressLength: 200,
      },
    ],
  },
  {
    code: 'ETH',
    name: 'Ethereum',
    emoji: '⟠',
    networks: [
      {
        code: 'ERC20',
        name: 'Ethereum Network',
        minAddressLength: 40,
        maxAddressLength: 44,
      },
      {
        code: 'ARBITRUM',
        name: 'Arbitrum One',
        minAddressLength: 40,
        maxAddressLength: 44,
      },
    ],
  },
];

/**
 * Crypto precision (decimal places) for floor rounding
 * Used only at the final step when returning crypto amount to user
 */
const CRYPTO_PRECISION = {
  USDT: 6, // 6 decimal places
  BTC: 8, // 8 decimal places
  ETH: 6, // 6 decimal places
};

/**
 * Payment methods configuration
 */
const PAYMENT_METHODS = [
  {
    code: 'BANK',
    name: 'Ngân hàng',
    emoji: '🏦',
    description: 'Chuyển khoản ngân hàng',
  },
  {
    code: 'CASH',
    name: 'Tiền mặt',
    emoji: '💵',
    description: 'Giao dịch tiền mặt (có phí ship)',
  },
];

// ========================================
// HELPER FUNCTIONS
// ========================================

/**
 * Get country by code
 * Note: This function only searches in static COUNTRIES array (fallback only)
 * For production, prefer findCountryByCode() which checks CMS cache first
 */
function getCountryByCode(code) {
  return COUNTRIES.find((c) => c.code === code);
}

/**
 * Find country by code - checks CMS cache first, then falls back to static COUNTRIES
 * This is the recommended function to use in production
 */
function findCountryByCode(code) {
  // Try to get from CMS cache first
  try {
    const { findCachedCountryByCode } = require('../services/cmsApi');
    const cached = findCachedCountryByCode(code);
    if (cached) {
      // Merge with static data to ensure critical fields exist
      const staticCountry = getCountryByCode(code);
      if (staticCountry) {
        return {
          ...staticCountry,
          ...cached,
          minAmount:
            cached.minAmount !== undefined
              ? cached.minAmount
              : staticCountry.minAmount,
          maxAmount:
            cached.maxAmount !== undefined
              ? cached.maxAmount
              : staticCountry.maxAmount,
          fiat: cached.fiat || staticCountry.fiat,
        };
      }
      return cached;
    }
  } catch (error) {
    // If CMS service not available, continue to fallback
  }

  // Fallback to static COUNTRIES
  return getCountryByCode(code);
}

/**
 * Get crypto by code
 */
function getCryptoByCode(code) {
  return CRYPTOS.find((c) => c.code === code);
}

/**
 * Get network by code for a specific crypto
 */
function getNetworkByCode(cryptoCode, networkCode) {
  const crypto = getCryptoByCode(cryptoCode);
  return crypto?.networks.find((n) => n.code === networkCode);
}

/**
 * Format currency with proper locale (2 decimal places max)
 * Used for fiat amounts: fee, total, etc.
 */
function formatCurrency(amount, fiat) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format exchange rate with appropriate precision
 * Shows enough decimals so the rate is meaningful:
 *  - >= 1000 (BTC): 2 dp  → "100,234.56"
 *  - >= 1 (ETH, USDT): 4 dp → "0.9994"
 *  - < 1: 6 dp
 */
function formatRate(amount) {
  if (amount >= 1000) {
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(amount);
  } else if (amount >= 1) {
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 4,
      minimumFractionDigits: 2,
    }).format(amount);
  } else {
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 6,
      minimumFractionDigits: 4,
    }).format(amount);
  }
}

/**
 * Get location by code for a specific country
 */
function getLocationByCode(countryCode, locationCode) {
  const country = getCountryByCode(countryCode);
  return country?.locations?.find((l) => l.code === locationCode);
}

/**
 * Get fee percentage based on country and location
 * Priority: city > country > default
 * @param {string} countryCode - Country code
 * @param {string} locationCode - Location code
 * @returns {Object} Fee percentages { BUY: number, SELL: number }
 */
function getFeePercent(countryCode, locationCode) {
  const cityKey = `${countryCode}:${locationCode}`;
  if (FEE_RULES.city[cityKey]) return FEE_RULES.city[cityKey];
  if (FEE_RULES.country[countryCode]) return FEE_RULES.country[countryCode];
  return FEE_RULES.default;
}

/**
 * Get fiat symbol by code
 */
function getFiatSymbol(fiat) {
  const country = COUNTRIES.find((c) => c.fiat === fiat);
  return country?.fiatSymbol || fiat;
}

module.exports = {
  COUNTRIES,
  CRYPTOS,
  PAYMENT_METHODS,
  FEE_RULES,
  CRYPTO_PRECISION,
  getCountryByCode,
  findCountryByCode,
  getCryptoByCode,
  getNetworkByCode,
  getLocationByCode,
  getFeePercent,
  formatCurrency,
  formatRate,
  getFiatSymbol,
};
