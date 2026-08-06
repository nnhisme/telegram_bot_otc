const {
  findCountryByCode,
  getCryptoByCode,
  getFeePercent,
  formatCurrency,
  formatRate,
  CRYPTO_PRECISION,
} = require('../config/constants');
const {
  getCryptoPriceUSD,
  getUsdToFiatRate,
  RateUnavailableError,
  isValidPrice,
} = require('../services/exchangeRate');

function floorFiat(value) {
  return Math.floor(value * 100) / 100;
}

function floorCrypto(value, cryptoCode) {
  const decimals = CRYPTO_PRECISION[cryptoCode] || 6;
  const factor = Math.pow(10, decimals);
  return Math.floor(value * factor) / factor;
}

function formatCryptoAmount(value, cryptoCode) {
  const decimals = CRYPTO_PRECISION[cryptoCode] || 6;
  return value.toFixed(decimals);
}

function resolveCountry(countryCode, countryData = null) {
  // If countryData is provided and has required fields, use it
  if (
    countryData &&
    countryData.minAmount !== undefined &&
    countryData.maxAmount !== undefined &&
    countryData.fiat
  ) {
    return countryData;
  }

  // Otherwise, try to find from CMS or fallback to constants
  const country = findCountryByCode(countryCode);

  // If countryData is provided but missing fields, merge with found data
  if (countryData && country) {
    return {
      ...country,
      ...countryData,
      // Ensure critical fields from found data if not in API data
      minAmount:
        countryData.minAmount !== undefined
          ? countryData.minAmount
          : country.minAmount,
      maxAmount:
        countryData.maxAmount !== undefined
          ? countryData.maxAmount
          : country.maxAmount,
      fiat: countryData.fiat || country.fiat,
    };
  }

  return country;
}

async function calculateBuyOrder({
  countryCode,
  locationCode,
  cryptoCode,
  // inputAmount: numeric value entered by user
  // when inputType === 'FIAT' this is an amount in local fiat currency
  // when inputType === 'CRYPTO' this is an amount in crypto units (eg USDT)
  inputAmount,
  // 'FIAT' | 'CRYPTO'
  inputType = 'FIAT',
  feePercent: feePercentOverride,
  countryData,
}) {
  const country = resolveCountry(countryCode, countryData);
  const crypto = getCryptoByCode(cryptoCode);
  if (!country || !crypto) return null;

  const cryptoUsdRate = await getCryptoPriceUSD(cryptoCode);
  const usdToFiatRate = await getUsdToFiatRate(country.fiat);

  if (!isValidPrice(cryptoUsdRate) || !isValidPrice(usdToFiatRate)) {
    throw new RateUnavailableError(
      `Invalid rates: cryptoUsdRate=${cryptoUsdRate}, usdToFiatRate=${usdToFiatRate}`,
    );
  }

  const fallbackFeeRules = getFeePercent(countryCode, locationCode);
  const feePercent =
    feePercentOverride != null ? feePercentOverride : fallbackFeeRules.BUY;

  const fiat = country.fiat;
  const exchangeRateDisplay = cryptoUsdRate * usdToFiatRate;

  let cryptoAmount = 0;
  let totalFiat = 0; // amount customer pays (includes fee)
  let feeAmountFiat = 0;

  if (inputType === 'CRYPTO') {
    // User entered crypto amount (e.g., 10000 USDT)
    cryptoAmount = inputAmount;
    const baseUsd = cryptoAmount * cryptoUsdRate; // USD value before fee
    const baseFiat = baseUsd * usdToFiatRate; // fiat value before fee
    feeAmountFiat = baseFiat * (feePercent / 100); // fee in fiat
    totalFiat = baseFiat + feeAmountFiat; // customer pays this fiat
  } else {
    // inputType === 'FIAT' (default)
    // Interpret inputAmount as the total fiat customer will pay (includes fee)
    totalFiat = inputAmount;
    // Convert fiat to USD then strip fee: baseUsd = (totalFiat / usdToFiatRate) / (1 + fee)
    const totalUsd = totalFiat / usdToFiatRate;
    const baseUsd = totalUsd / (1 + feePercent / 100);
    cryptoAmount = floorCrypto(baseUsd / cryptoUsdRate, cryptoCode);

    // After flooring crypto, compute its fiat equivalent and adjust fee so
    // the customer still pays the exact amount they entered. This avoids
    // showing a different "You pay" amount due to crypto rounding.
    const fiatForFlooredCrypto = (cryptoAmount * cryptoUsdRate) * usdToFiatRate;
    // fee is the remainder: totalFiat - fiatForFlooredCrypto (rounded to 2dp)
    feeAmountFiat = Math.round((totalFiat - fiatForFlooredCrypto) * 100) / 100;
    if (feeAmountFiat < 0) feeAmountFiat = 0;
    // Keep totalFiat as the user's entered value
    // netFiat (amount that converts to crypto) is fiatForFlooredCrypto (floored to 2dp)

  }

  return {
    txType: 'BUY',
    inputAmount,
    inputType,
    fiatAmount: totalFiat,
    cryptoAmount: floorCrypto(cryptoAmount, cryptoCode),
    cryptoPriceUSD: cryptoUsdRate,
    usdToFiatRate,
    exchangeRate: exchangeRateDisplay,
    feePercent,
    feeAmount: feeAmountFiat / usdToFiatRate, // fee in USD
    feeAmountFiat,
    netFiat: floorFiat(totalFiat - feeAmountFiat),
    totalFiat,
    totalCrypto: floorCrypto(cryptoAmount, cryptoCode),
    display: {
      inputAmount:
        inputType === 'CRYPTO'
          ? `${formatCryptoAmount(inputAmount, cryptoCode)} ${cryptoCode}`
          : `${formatCurrency(inputAmount, fiat)} ${fiat}`,
      fiatAmount: `${formatCurrency(totalFiat, fiat)} ${fiat}`,
      cryptoAmount: `${formatCryptoAmount(floorCrypto(cryptoAmount, cryptoCode), cryptoCode)} ${cryptoCode}`,
      exchangeRate: `1 ${cryptoCode} = ${formatRate(exchangeRateDisplay)} ${fiat}`,
      feePercent: `${feePercent}%`,
      feeAmount: `${formatCurrency(feeAmountFiat, fiat)} ${fiat}`,
      netFiat: `${formatCurrency(floorFiat(totalFiat - feeAmountFiat), fiat)} ${fiat}`,
      totalFiat: `${formatCurrency(totalFiat, fiat)} ${fiat}`,
      totalCrypto: `${formatCryptoAmount(floorCrypto(cryptoAmount, cryptoCode), cryptoCode)} ${cryptoCode}`,
    },
  };
}

async function calculateSellOrder({
  countryCode,
  locationCode,
  cryptoCode,
  // inputAmount can be crypto units or fiat depending on inputType
  inputAmount,
  inputType = 'CRYPTO',
  feePercent: feePercentOverride,
  countryData,
}) {
  const country = resolveCountry(countryCode, countryData);
  const crypto = getCryptoByCode(cryptoCode);
  if (!country || !crypto) return null;

  const cryptoUsdRate = await getCryptoPriceUSD(cryptoCode);
  const usdToFiatRate = await getUsdToFiatRate(country.fiat);

  if (!isValidPrice(cryptoUsdRate) || !isValidPrice(usdToFiatRate)) {
    throw new RateUnavailableError(
      `Invalid rates: cryptoUsdRate=${cryptoUsdRate}, usdToFiatRate=${usdToFiatRate}`,
    );
  }

  const fallbackFeeRules = getFeePercent(countryCode, locationCode);
  const feePercent =
    feePercentOverride != null ? feePercentOverride : fallbackFeeRules.SELL;

  const exchangeRateDisplay = cryptoUsdRate * usdToFiatRate;
  const fiat = country.fiat;

  let cryptoAmount = 0;
  let totalFiatBeforeFee = 0; // fiat equivalent before fee
  let feeAmountFiat = 0;
  let totalFiat = 0; // final fiat customer receives after fee

  if (inputType === 'FIAT') {
    // User provided fiat amount they want to receive BEFORE fee? We interpret
    // inputAmount as fiat value of crypto before fee (common case is crypto input)
    totalFiatBeforeFee = inputAmount;
    // convert fiat to USD then to crypto
    const usdValue = totalFiatBeforeFee / usdToFiatRate;
    cryptoAmount = usdValue / cryptoUsdRate;
    const feeInFiat = totalFiatBeforeFee * (feePercent / 100);
    feeAmountFiat = feeInFiat;
    totalFiat = floorFiat(totalFiatBeforeFee - feeAmountFiat);
  } else {
    // inputType === 'CRYPTO'
    cryptoAmount = inputAmount;
    const usdValue = cryptoAmount * cryptoUsdRate;
    totalFiatBeforeFee = usdValue * usdToFiatRate;
    const feeUsd = usdValue * (feePercent / 100);
    feeAmountFiat = feeUsd * usdToFiatRate;
    totalFiat = floorFiat((usdValue - feeUsd) * usdToFiatRate);
  }

  return {
    txType: 'SELL',
    inputAmount,
    inputType,
    fiatAmount: floorFiat(totalFiatBeforeFee),
    cryptoAmount: floorCrypto(cryptoAmount, cryptoCode),
    cryptoPriceUSD: cryptoUsdRate,
    usdToFiatRate,
    exchangeRate: exchangeRateDisplay,
    feePercent,
    feeAmount: (feeAmountFiat / usdToFiatRate) || 0,
    feeAmountFiat: floorFiat(feeAmountFiat),
    totalFiat: floorFiat(totalFiat),
    totalCrypto: floorCrypto(cryptoAmount, cryptoCode),
    usdValue: cryptoAmount * cryptoUsdRate,
    display: {
      inputAmount:
        inputType === 'CRYPTO'
          ? `${formatCryptoAmount(inputAmount, cryptoCode)} ${cryptoCode}`
          : `${formatCurrency(inputAmount, fiat)} ${fiat}`,
      fiatAmount: `${formatCurrency(floorFiat(totalFiatBeforeFee), fiat)} ${fiat}`,
      cryptoAmount: `${formatCryptoAmount(floorCrypto(cryptoAmount, cryptoCode), cryptoCode)} ${cryptoCode}`,
      exchangeRate: `1 ${cryptoCode} = ${formatRate(exchangeRateDisplay)} ${fiat}`,
      feePercent: `${feePercent}%`,
      feeAmount: `${formatCurrency(floorFiat(feeAmountFiat), fiat)} ${fiat}`,
      totalFiat: `${formatCurrency(floorFiat(totalFiat), fiat)} ${fiat}`,
      totalCrypto: `${formatCryptoAmount(floorCrypto(cryptoAmount, cryptoCode), cryptoCode)} ${cryptoCode}`,
    },
  };
}

async function calculateOrder({
  countryCode,
  locationCode,
  cryptoCode,
  txType,
  inputAmount,
  // 'FIAT' or 'CRYPTO'
  inputType = 'FIAT',
  feePercent,
  countryData,
}) {
  if (txType === 'BUY') {
    return calculateBuyOrder({
      countryCode,
      locationCode,
      cryptoCode,
      inputAmount,
      inputType,
      feePercent,
      countryData,
    });
  }

  return calculateSellOrder({
    countryCode,
    locationCode,
    cryptoCode,
    inputAmount,
    inputType: inputType === 'FIAT' ? 'FIAT' : 'CRYPTO',
    feePercent,
    countryData,
  });
}

function validateAmount(countryCode, amountForValidation, countryData = null) {
  const country = resolveCountry(countryCode, countryData);

  if (!country) {
    console.warn(
      '[validateAmount] Country not found',
      JSON.stringify({
        countryCode,
        hasCountryData: Boolean(countryData),
        countryDataKeys: countryData ? Object.keys(countryData) : null,
      }),
    );
    return {
      isValid: false,
      errorMessage: '❌ Invalid country!',
    };
  }

  const { minAmount, maxAmount, fiat } = country;

  if (amountForValidation < minAmount) {
    return {
      isValid: false,
      errorMessage: `❌ Minimum amount is <b>${formatCurrency(minAmount, fiat)} ${fiat}</b>`,
      minAmount,
      maxAmount,
    };
  }

  if (amountForValidation > maxAmount) {
    return {
      isValid: false,
      errorMessage: `❌ Maximum amount is <b>${formatCurrency(maxAmount, fiat)} ${fiat}</b>`,
      minAmount,
      maxAmount,
    };
  }

  return {
    isValid: true,
    minAmount,
    maxAmount,
  };
}

function getLimitInfo(countryCode, lng = 'en', countryData = null) {
  const country = resolveCountry(countryCode, countryData);

  if (!country) {
    return '';
  }

  const { minAmount, maxAmount, fiat } = country;
  const { t } = require('./i18n');

  return t('step4.limit', lng, {
    min: formatCurrency(minAmount, fiat),
    max: formatCurrency(maxAmount, fiat),
    fiat,
  });
}

function validateWalletAddress(address, minLength = 10, maxLength = 100) {
  const trimmed = address.trim();

  if (trimmed.length < minLength) {
    return {
      isValid: false,
      errorMessage: `❌ Wallet address too short! Minimum ${minLength} characters.`,
    };
  }

  if (trimmed.length > maxLength) {
    return {
      isValid: false,
      errorMessage: `❌ Wallet address too long! Maximum ${maxLength} characters.`,
    };
  }

  const validPattern = /^[a-zA-Z0-9]+$/;
  if (!validPattern.test(trimmed)) {
    return {
      isValid: false,
      errorMessage: '❌ Wallet address contains invalid characters!',
    };
  }

  return { isValid: true };
}

function validateBankInfo(bankInfo) {
  const trimmed = bankInfo.trim();
  const parts = trimmed
    .split(/[-–—]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  if (parts.length < 3) {
    return {
      isValid: false,
      errorMessage:
        '❌ Please enter in the correct format:\n<code>Bank Name - Account Number - Account Holder</code>\n\n<i>Example: Vietcombank - 1234567890 - NGUYEN VAN A</i>',
    };
  }

  const [bankName, accountNumber, ...holderParts] = parts;
  const accountHolder = holderParts.join(' ');

  if (accountNumber.length < 6) {
    return {
      isValid: false,
      errorMessage: '❌ Invalid account number! Must be at least 6 characters.',
    };
  }

  if (accountHolder.length < 2) {
    return {
      isValid: false,
      errorMessage: '❌ Invalid account holder name!',
    };
  }

  return {
    isValid: true,
    parsed: {
      bankName: bankName.toUpperCase(),
      accountNumber: accountNumber.replace(/\s/g, ''),
      accountHolder: accountHolder.toUpperCase(),
    },
  };
}

function validateContactInfo(contact) {
  const trimmed = contact.trim();

  if (!trimmed) {
    return {
      isValid: false,
      errorMessage: '❌ Please enter a valid phone number or Telegram username!',
    };
  }

  // Allow Telegram username (starts with @)
  if (trimmed.startsWith('@')) {
    const telegramPattern = /^@[a-zA-Z0-9_]{5,32}$/;
    if (!telegramPattern.test(trimmed)) {
      return {
        isValid: false,
        errorMessage: '❌ Invalid Telegram username! Must start with @ and contain 5-32 characters (letters, numbers, underscore).',
      };
    }
    return {
      isValid: true,
      parsed: {
        normalized: trimmed,
      },
    };
  }

  // Phone number validation
  const allowedCharsPattern = /^\+?[\d\s()-]+$/;
  if (!allowedCharsPattern.test(trimmed)) {
    return {
      isValid: false,
      errorMessage: '❌ Please enter a valid phone number!',
    };
  }

  const plusSigns = (trimmed.match(/\+/g) || []).length;
  if (plusSigns > 1 || (plusSigns === 1 && !trimmed.startsWith('+'))) {
    return {
      isValid: false,
      errorMessage: '❌ Please enter a valid phone number!',
    };
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) {
    return {
      isValid: false,
      errorMessage: '❌ Invalid phone number! Please enter a valid number with country code (8-15 digits).',
    };
  }

  const normalized = trimmed.startsWith('+') ? `+${digits}` : digits;

  return {
    isValid: true,
    parsed: {
      normalized,
    },
  };
}

module.exports = {
  calculateOrder,
  calculateBuyOrder,
  calculateSellOrder,
  validateAmount,
  getLimitInfo,
  validateWalletAddress,
  validateBankInfo,
  validateContactInfo,
  floorFiat,
  floorCrypto,
  formatCryptoAmount,
};
