const { InlineKeyboard } = require('grammy');
const { t } = require('../../utils/i18n');
const { formatRate } = require('../../config');
const {
  getExchangeRates,
  getExchangeRateByPair,
} = require('../../services/cms/exchangeRates.api');
const {
  getCryptoExchangeRate,
  RateUnavailableError,
} = require('../../services/exchangeRate');
const {
  getLang,
  getCountryFlag,
  getCountryName,
  getLocationName,
  getSessionCountry,
  getSessionLocation,
  createBackButton,
  createCancelButton,
} = require('./helpers');

/**
 * Exchange Rate Step
 *
 * Displays the current exchange rate from CMS before
 * the user proceeds to amount input.
 *
 * Source:
 *   - CMS rate from GET /api/exchange-rates + GET /api/coins/prices
 */

// ============================================================
// Helpers
// ============================================================

/**
 * Resolve the exchange rate for a crypto/fiat pair.
 * Uses CMS service only.
 *
 * @param {string} cryptoCode
 * @param {string} fiatCode
 * @returns {Promise<{ rate: number, source: 'cms' }>}
 * @throws {RateUnavailableError} when CMS fetch fails
 */
async function resolveExchangeRate(cryptoCode, fiatCode) {
  const cmsRate = await getExchangeRateByPair(cryptoCode, fiatCode);
  if (cmsRate != null && Number.isFinite(cmsRate) && cmsRate > 0) {
    return { rate: cmsRate, source: 'cms' };
  }

  const rate = await getCryptoExchangeRate(cryptoCode, fiatCode);
  return { rate, source: 'cms' };
}

// ============================================================
// Display
// ============================================================

/**
 * Show a summary screen with the current exchange rate and a
 * "Continue" button that advances to amount input.
 *
 * @param {import('grammy').Context} ctx
 * @param {boolean} isEdit - Whether to edit the existing message
 */
async function showExchangeRateInfo(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const cryptoCode = ctx.session.crypto || 'USDT';
  const fiatCode = ctx.session.fiat || 'USD';
  const txType = ctx.session.txType;
  const txTypeText =
    txType === 'BUY' ? t('step3.txTypeBuy', lng) : t('step3.txTypeSell', lng);
  const tr = (key, fallback, options = {}) => {
    const text = t(key, lng, options);
    return text === key ? fallback : text;
  };

  // Resolve exchange rate
  let rateDisplay;
  let cryptoAmountNote = '';

  try {
    const { rate, source } = await resolveExchangeRate(cryptoCode, fiatCode);
    ctx.session.exchangeRate = rate; // Pre-populate session for amount step

    const formattedRate = formatRate(rate);
    const sourceLabel = '📋';

    rateDisplay = `${sourceLabel} <b>1 ${cryptoCode} = ${formattedRate} ${fiatCode}</b>`;

    // Helper note: how much crypto per 1 fiat unit
    const cryptoPerUnit = rate > 0 ? 1 / rate : null;
    if (cryptoPerUnit != null) {
      cryptoAmountNote = `💡 1 ${fiatCode} ≈ ${cryptoPerUnit.toFixed(6)} ${cryptoCode}`;
    }
  } catch (err) {
    if (
      err instanceof RateUnavailableError ||
      err?.code === 'RATE_UNAVAILABLE'
    ) {
      rateDisplay = t('step4.exchangeRateLoading', lng);
    } else {
      console.error('❌ Unexpected error resolving exchange rate:', err);
      rateDisplay = t('step4.exchangeRateLoading', lng);
    }
  }

  const keyboard = new InlineKeyboard()
    .text(`✅ ${tr('common.continue', 'Continue')}`, 'rate:confirm')
    .row()
    .add(createBackButton('back:crypto', lng))
    .add(createCancelButton(lng));

  const message = [
    `📊 <b>${tr('exchangeRate.title', 'Current Exchange Rate')}</b>`,
    '',
    `${t('step4.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}`,
    `${t('step4.location', lng, { location: getLocationName(location, lng) })}`,
    `${t('step4.txType', lng, { txType: txTypeText })}`,
    `${t('step4.crypto', lng, { crypto: `🪙 ${cryptoCode}` })}`,
    `${t('step4.currency', lng, { fiat: fiatCode })}`,
    '',
    rateDisplay,
    cryptoAmountNote ? cryptoAmountNote : '',
    '',
    `<i>${tr('exchangeRate.prompt', 'Press Continue to enter the amount you want to trade.')}</i>`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const options = { parse_mode: 'HTML', reply_markup: keyboard };

  if (isEdit && ctx.callbackQuery?.message) {
    await ctx.editMessageText(message, options);
  } else {
    await ctx.reply(message, options);
  }
}

// ============================================================
// Registration
// ============================================================

/**
 * Register exchange-rate callback handlers on the given composer.
 *
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  // User confirmed the rate → advance to amount input
  composer.callbackQuery('rate:confirm', async (ctx) => {
    await ctx.answerCallbackQuery();
    ctx.session.step = 'INPUT_AMOUNT';
    await steps.showAmountInput(ctx, true);
  });
}

// ============================================================
// Utility (re-exported for use in amount.step.js / confirm.step.js)
// ============================================================

/**
 * Fetch all CMS exchange rates (raw response)
 * Useful for the confirm step to display a detailed rate table.
 * @returns {Promise<Object>} CMS API response
 */
async function fetchAllCmsRates() {
  return getExchangeRates();
}

module.exports = {
  showExchangeRateInfo,
  register,
  resolveExchangeRate,
  fetchAllCmsRates,
};
