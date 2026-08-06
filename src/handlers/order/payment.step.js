const { InlineKeyboard } = require('grammy');
const {
  PAYMENT_METHODS,
  getCryptoByCode,
  formatCurrency,
  formatRate,
} = require('../../config');
const { formatCryptoAmount } = require('../../utils/calculator');
const { generateOrderCode } = require('../../utils/generator');
const { t } = require('../../utils/i18n');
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
 * Step 5: Payment Method Selection
 * User selects BANK or CASH payment method
 */

/**
 * Show payment method selection with calculation summary
 */
async function showPaymentMethodSelection(ctx) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const crypto = getCryptoByCode(ctx.session.crypto || '');
  const txType = ctx.session.txType;
  const txTypeText =
    txType === 'BUY' ? t('step5.txTypeBuy', lng) : t('step5.txTypeSell', lng);

  const keyboard = new InlineKeyboard();

  // Add payment method buttons
  PAYMENT_METHODS.forEach((method) => {
    const buttonText =
      method.code === 'BANK'
        ? t('step5.bankButton', lng)
        : t('step5.cashButton', lng);
    keyboard.text(`${method.emoji} ${buttonText}`, `payment:${method.code}`);
  });

  keyboard
    .row()
    .add(createBackButton('back:crypto', lng))
    .add(createCancelButton(lng));

  // Build calculation details based on txType
  let calculationSection;

  if (txType === 'BUY') {
    // Show original entered fiat when user input type was FIAT to avoid confusion
    const fiatCodeCandidate = (ctx.session.fiat || (country && country.fiat) || 'USD').toString().toUpperCase();
    const displayFiat = /^[A-Z]{3}$/.test(fiatCodeCandidate) ? fiatCodeCandidate : ((country && country.fiat) || 'USD');

    const amountPayValue =
      ctx.session.inputType === 'FIAT' && ctx.session.inputAmount
        ? ctx.session.inputAmount
        : ctx.session.amount;

    calculationSection = `${t('step5.calculation', lng)}
├ ${t('step5.exchangeRate', lng, {
      crypto: ctx.session.crypto,
      rate: formatRate(ctx.session.exchangeRate || 0),
      fiat: displayFiat,
    })}
├ ${t('step5.amountPay', lng, {
      amount: formatCurrency(amountPayValue || 0, displayFiat || ''),
      fiat: displayFiat,
    })}
├ ${t('step5.fee', lng, {
      percent: ctx.session.feePercent,
      fee: formatCurrency(ctx.session.feeAmount || 0, displayFiat || ''),
      fiat: displayFiat,
    })}
└ ${t('step5.cryptoReceive', lng, {
      amount: formatCryptoAmount(
        ctx.session.cryptoAmount || 0,
        ctx.session.crypto || 'USDT',
      ),
      crypto: ctx.session.crypto,
    })}`;
  } else {
    calculationSection = `${t('step5.calculation', lng)}
├ ${t('step5.exchangeRate', lng, {
      crypto: ctx.session.crypto,
      rate: formatRate(ctx.session.exchangeRate || 0),
      fiat: ctx.session.fiat,
    })}
├ ${t('step5.cryptoSell', lng, {
      amount: formatCryptoAmount(
        ctx.session.cryptoAmount || 0,
        ctx.session.crypto || 'USDT',
      ),
      crypto: ctx.session.crypto,
    })}
├ ${t('step5.fiatValue', lng, {
      amount: formatCurrency(ctx.session.amount || 0, ctx.session.fiat || ''),
      fiat: ctx.session.fiat,
    })}
├ ${t('step5.fee', lng, {
      percent: ctx.session.feePercent,
      fee: formatCurrency(ctx.session.feeAmount || 0, ctx.session.fiat || ''),
      fiat: ctx.session.fiat,
    })}
└ ${t('step5.totalReceive', lng, {
      total: formatCurrency(ctx.session.totalFiat || 0, ctx.session.fiat || ''),
      fiat: ctx.session.fiat,
    })}`;
  }

  const message = `
${t('step5.title', lng)}

${t('step5.txInfo', lng)}
├ ${t('step5.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}
├ ${t('step5.location', lng, { location: getLocationName(location, lng) })}
├ ${t('step5.txType', lng, { txType: txTypeText })}
├ ${t('step5.crypto', lng, { crypto: `${crypto?.emoji} ${crypto?.code}` })}
└ ${t('step5.currency', lng, { fiat: ctx.session.fiat })}

${calculationSection}

${t('step5.prompt', lng)}
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Register payment method callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^payment:(BANK|CASH)$/, async (ctx) => {
    const paymentMethod = ctx.match[1];
    const lng = getLang(ctx);

    ctx.session.paymentMethod = paymentMethod;

    const selectedMsg =
      paymentMethod === 'BANK'
        ? t('step5.selectedBank', lng)
        : t('step5.selectedCash', lng);
    await ctx.answerCallbackQuery(selectedMsg);

    if (paymentMethod === 'BANK') {
      if (ctx.session.txType === 'BUY') {
        // BUY + BANK → need wallet address
        ctx.session.step = 'INPUT_WALLET_ADDRESS';
        await steps.showWalletAddressInput(ctx);
      } else {
        // SELL + BANK → need bank info
        ctx.session.step = 'INPUT_BANK_INFO';
        await steps.showBankInfoInput(ctx);
      }
    } else {
      // CASH → need phone number info + deposit
      ctx.session.step = 'INPUT_CONTACT_INFO';
      ctx.session.depositRequired = true;
      ctx.session.orderCode = generateOrderCode();
      await steps.showContactInfoInput(ctx);
    }
  });
}

module.exports = {
  showPaymentMethodSelection,
  register,
};
