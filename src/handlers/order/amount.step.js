const { InlineKeyboard } = require('grammy');
const { getCryptoByCode, formatCurrency, formatRate } = require('../../config');
const {
  calculateOrder,
  validateAmount,
  getLimitInfo,
  formatCryptoAmount,
} = require('../../utils/calculator');
const {
  getCryptoExchangeRate,
  RateUnavailableError,
} = require('../../services/exchangeRate');
const { t } = require('../../utils/i18n');
const {
  getLang,
  getCountryFlag,
  getCountryName,
  getLocationName,
  getSessionCountry,
  getSessionLocation,
  getSessionFeePercent,
  createBackButton,
  createCancelButton,
} = require('./helpers');

/**
 * Step 4: Amount Input
 * BUY: user enters fiat amount
 * SELL: user enters crypto amount
 */

async function showAmountInput(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const crypto = getCryptoByCode(ctx.session.crypto || '');
  const txType = ctx.session.txType;
  const txTypeText =
    txType === 'BUY' ? t('step3.txTypeBuy', lng) : t('step3.txTypeSell', lng);
  const limitInfo = getLimitInfo(ctx.session.country || '', lng, country);

  // Respect user's preferred input type if set in session; default to CRYPTO
  const inputType = ctx.session.inputType || 'CRYPTO';
  ctx.session.inputType = inputType;

  // Build keyboard labels with a visual marker for the selected input type
  const fiatLabel = inputType === 'FIAT'
    ? `✅ ${t('step4.inputByFiat', lng, { fiat: ctx.session.fiat })}`
    : t('step4.inputByFiat', lng, { fiat: ctx.session.fiat });
  const cryptoLabel = inputType === 'CRYPTO'
    ? `✅ ${t('step4.inputByCrypto', lng, { crypto: ctx.session.crypto })}`
    : t('step4.inputByCrypto', lng, { crypto: ctx.session.crypto });

  const keyboard = new InlineKeyboard()
    .text(cryptoLabel, 'amount:inputType:CRYPTO')
    .text(fiatLabel, 'amount:inputType:FIAT')
    .row()
    .add(createBackButton('back:crypto', lng))
    .add(createCancelButton(lng));

  let exchangeRateDisplay;
  let rateValue = null;
  // sanitize fiat code for display/requests: prefer session fiat, fallback to country.fiat, then USD
  const fiatCodeCandidate = (ctx.session.fiat || country?.fiat || 'USD').toString().toUpperCase();
  const displayFiat = /^[A-Z]{3}$/.test(fiatCodeCandidate) ? fiatCodeCandidate : (country?.fiat || 'USD');
  try {
    const rate = await getCryptoExchangeRate(
      ctx.session.crypto || 'USDT',
      displayFiat,
    );
    rateValue = rate;
    exchangeRateDisplay = t('step4.exchangeRate', lng, {
      crypto: ctx.session.crypto,
      rate: formatRate(rate),
      fiat: displayFiat,
    });
  } catch (error) {
    exchangeRateDisplay = t('step4.exchangeRateLoading', lng);
  }

  const currentFeePercent = getSessionFeePercent(ctx, txType) ?? 0;

  let promptText;
  let exampleText;

  // Build a displayable limit info based on input type
  let limitInfoDisplay = limitInfo;
  if (inputType === 'CRYPTO' && rateValue && country?.minAmount && country?.maxAmount) {
    try {
      const minCrypto = country.minAmount / rateValue;
      const maxCrypto = country.maxAmount / rateValue;
      const fmtCryptoFriendly = (v) => {
        if (v < 0.01) return v.toFixed(6);
        if (v < 1) return v.toFixed(4);
        return v.toFixed(2);
      };
      const minCryptoFmt = fmtCryptoFriendly(minCrypto);
      const maxCryptoFmt = fmtCryptoFriendly(maxCrypto);
      limitInfoDisplay = `📊 Limit: ${minCryptoFmt} - ${maxCryptoFmt} ${ctx.session.crypto}`;
    } catch (e) {
      // ignore and keep fiat-only limitInfo
    }
  }

  if (txType === 'BUY') {
    const exampleFiatValue = country?.minAmount ? country.minAmount * 2 : 4000;
    if (inputType === 'CRYPTO') {
      promptText = t('step4.promptBuyCrypto', lng, { crypto: ctx.session.crypto });
      // compute crypto example if rate available
      let exampleCrypto = '—';
      if (rateValue) {
        const raw = exampleFiatValue / rateValue;
        // format with appropriate decimals
        exampleCrypto = formatCryptoAmount(raw, ctx.session.crypto || 'USDT');
      }
      exampleText = t('step4.exampleBuyCrypto', lng, {
        example: exampleCrypto,
        crypto: ctx.session.crypto,
      });
    } else {
      promptText = t('step4.promptBuy', lng, { fiat: displayFiat });
      const exampleAmount = formatCurrency(exampleFiatValue, country?.fiat || displayFiat);
      exampleText = t('step4.exampleBuy', lng, {
        example: exampleAmount,
        fiat: displayFiat,
      });
    }
  } else {
    promptText = t('step4.promptSell', lng, { crypto: ctx.session.crypto });

    const roundCryptoExample = (amount) => {
      if (amount >= 10000) return Math.ceil(amount / 100) * 100;
      if (amount >= 1000) return Math.ceil(amount / 10) * 10;
      if (amount >= 100) return Math.ceil(amount);
      return Math.ceil(amount * 10) / 10;
    };

    let exampleCrypto = '5,000';
    let minExampleCrypto = '2,500';

    try {
      const rate = await getCryptoExchangeRate(
        ctx.session.crypto || 'USDT',
        ctx.session.fiat || 'USD',
      );
      if (rate && country?.minAmount) {
        const minCryptoNeeded = country.minAmount / rate;
        const exampleCryptoNeeded = minCryptoNeeded * 2;

        minExampleCrypto = formatCurrency(
          roundCryptoExample(minCryptoNeeded),
          '',
        );
        exampleCrypto = formatCurrency(
          roundCryptoExample(exampleCryptoNeeded),
          '',
        );
      }
    } catch (error) {
      // Use fallback example values
    }

    exampleText = t('step4.exampleSell', lng, {
      crypto: ctx.session.crypto,
      example: exampleCrypto,
      minExample: minExampleCrypto,
    });
  }

  const inputModeHint = inputType === 'CRYPTO'
    ? `You are entering amounts in ${ctx.session.crypto}. Tap 'Enter in ${displayFiat}' to switch.`
    : `You are entering amounts in ${displayFiat}. Tap 'Enter in ${ctx.session.crypto}' to switch.`;

  const message = `
${t('step4.title', lng)}

${t('step4.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}
${t('step4.location', lng, { location: getLocationName(location, lng) })}
${t('step4.txType', lng, { txType: txTypeText })}
${t('step4.crypto', lng, { crypto: `${crypto?.emoji} ${crypto?.code}` })}
  ${t('step4.currency', lng, { fiat: displayFiat })}
  ${exchangeRateDisplay}
  ${t('step4.feeInfo', lng, { percent: currentFeePercent })}

${limitInfoDisplay}

${inputModeHint}

${promptText}

<i>${exampleText}</i>
  `;

  if (isEdit && ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(message, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    } catch (error) {
      const isMessageNotModified =
        error?.error_code === 400 &&
        String(error?.description || '').includes('message is not modified');

      if (!isMessageNotModified) {
        throw error;
      }
    }
  } else {
    await ctx.reply(message, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  }
}

/**
 * Register callback handlers for amount step
 */
function register(composer, steps) {
  composer.callbackQuery(/^amount:inputType:(FIAT|CRYPTO)$/, async (ctx) => {
    const chosen = ctx.match[1];
    const lng = getLang(ctx);

    // Debug log to help diagnose unresponsive button presses
    try {
      console.log('[callback] amount:inputType pressed', {
        user: ctx.from?.id,
        username: ctx.from?.username,
        data: ctx.callbackQuery?.data,
        sessionStep: ctx.session?.step,
      });
    } catch (e) {
      // ignore logging errors
    }

    // Store user's preferred input type for this session
    ctx.session.inputType = chosen;
    ctx.session.step = 'INPUT_AMOUNT';

    await ctx.answerCallbackQuery();
    // Re-render amount input message to reflect chosen type
    await steps.showAmountInput(ctx, true);
  });
}

async function handleAmountInput(ctx) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const inputText = ctx.message?.text?.trim() || '';
  const txType = ctx.session.txType || 'BUY';
  const cleanedInput = inputText.replace(/[,\s]/g, '');
  const inputAmount = parseFloat(cleanedInput);

  if (isNaN(inputAmount) || !isFinite(inputAmount) || inputAmount <= 0) {
    await ctx.reply(t('step4.invalidAmount', lng), { parse_mode: 'HTML' });
    return;
  }

  let amountForValidation;
  // Determine amountForValidation in fiat terms for limit checking
  const inputType = ctx.session.inputType || 'CRYPTO';

  // rate used for validation when converting crypto->fiat
  let rateForValidation = null;

  if (txType === 'SELL') {
    try {
      const rate = await getCryptoExchangeRate(
        ctx.session.crypto || 'USDT',
        ctx.session.fiat || country?.fiat || 'USD',
      );
      amountForValidation = inputAmount * rate;
    } catch (error) {
      if (
        error instanceof RateUnavailableError ||
        error?.code === 'RATE_UNAVAILABLE'
      ) {
        await ctx.reply(
          t('step4.rateUnavailable', lng) || t('step4.calculationError', lng),
          { parse_mode: 'HTML' },
        );
      } else {
        await ctx.reply(t('step4.calculationError', lng), {
          parse_mode: 'HTML',
        });
      }
      return;
    }
  } else {
    // BUY flow: if user entered crypto amount, convert to fiat for validation
    if (inputType === 'CRYPTO') {
      try {
        rateForValidation = await getCryptoExchangeRate(
          ctx.session.crypto || 'USDT',
          ctx.session.fiat || country?.fiat || 'USD',
        );
        amountForValidation = inputAmount * rateForValidation;
      } catch (error) {
        if (
          error instanceof RateUnavailableError ||
          error?.code === 'RATE_UNAVAILABLE'
        ) {
          await ctx.reply(
            t('step4.rateUnavailable', lng) || t('step4.calculationError', lng),
            { parse_mode: 'HTML' },
          );
        } else {
          await ctx.reply(t('step4.calculationError', lng), {
            parse_mode: 'HTML',
          });
        }
        return;
      }
    } else {
      amountForValidation = inputAmount;
    }
  }

  const validation = validateAmount(
    ctx.session.country || '',
    amountForValidation,
    ctx.session.countryData,
  );

  if (!validation.isValid) {
    const limitInfo = getLimitInfo(ctx.session.country || '', lng, country);

    if (txType === 'SELL') {
      const fiatDisplay = formatCurrency(
        amountForValidation,
        ctx.session.fiat || country?.fiat || 'USD',
      );
      await ctx.reply(
        `${validation.errorMessage}\n\n${t('step4.sellEquivalent', lng, { amount: fiatDisplay, fiat: ctx.session.fiat })}\n\n${limitInfo}`,
        { parse_mode: 'HTML' },
      );
    } else {
      if (inputType === 'CRYPTO' && rateForValidation && country?.minAmount && country?.maxAmount) {
        try {
          const minCrypto = country.minAmount / rateForValidation;
          const maxCrypto = country.maxAmount / rateForValidation;
          const fmtCryptoFriendlyLocal = (v) => {
            if (v < 0.01) return v.toFixed(6);
            if (v < 1) return v.toFixed(4);
            return v.toFixed(2);
          };
          const minCryptoFmt = fmtCryptoFriendlyLocal(minCrypto);
          const maxCryptoFmt = fmtCryptoFriendlyLocal(maxCrypto);
          await ctx.reply(`${validation.errorMessage}\n\n${limitInfo}\n(${minCryptoFmt} - ${maxCryptoFmt} ${ctx.session.crypto})`, { parse_mode: 'HTML' });
        } catch (e) {
          await ctx.reply(`${validation.errorMessage}\n\n${limitInfo}`, { parse_mode: 'HTML' });
        }
      } else {
        await ctx.reply(`${validation.errorMessage}\n\n${limitInfo}`, {
          parse_mode: 'HTML',
        });
      }
    }
    return;
  }

  let calculation;
  try {
    calculation = await calculateOrder({
      countryCode: ctx.session.country || '',
      locationCode: ctx.session.location || '',
      cryptoCode: ctx.session.crypto || '',
      txType,
      inputAmount,
      inputType,
      feePercent: getSessionFeePercent(ctx, txType),
      countryData: ctx.session.countryData,
    });
  } catch (error) {
    if (
      error instanceof RateUnavailableError ||
      error?.code === 'RATE_UNAVAILABLE'
    ) {
      await ctx.reply(
        t('step4.rateUnavailable', lng) || t('step4.calculationError', lng),
        { parse_mode: 'HTML' },
      );
    } else {
      console.error('❌ Error calculating order:', error);
      await ctx.reply(t('step4.calculationError', lng), {
        parse_mode: 'HTML',
      });
    }
    return;
  }

  if (!calculation) {
    await ctx.reply(t('step4.calculationError', lng), {
      parse_mode: 'HTML',
    });
    return;
  }

  ctx.session.amount = calculation.fiatAmount;
  ctx.session.inputAmount = inputAmount;
  ctx.session.exchangeRate = calculation.exchangeRate;
  ctx.session.feePercent = calculation.feePercent;
  // Ensure feeAmount stored in session is in local fiat (used for display)
  ctx.session.feeAmount =
    calculation.feeAmountFiat !== undefined && calculation.feeAmountFiat !== null
      ? calculation.feeAmountFiat
      : calculation.feeAmount;
  ctx.session.cryptoAmount = calculation.cryptoAmount;
  ctx.session.totalFiat = calculation.totalFiat;
  ctx.session.step = 'SELECT_PAYMENT_METHOD';
  ctx.session.createdAt = Date.now();

  ctx._nextStep = 'showPaymentMethodSelection';
}

module.exports = {
  showAmountInput,
  handleAmountInput,
  register,
};
