const { InlineKeyboard } = require('grammy');
const { CRYPTOS, getCryptoByCode } = require('../../config');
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
 * Step 3: Crypto Asset Selection
 * User selects which cryptocurrency to buy/sell
 */

/**
 * Show crypto selection menu
 */
async function showCryptoSelection(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const txTypeText =
    ctx.session.txType === 'BUY'
      ? t('step3.txTypeBuy', lng)
      : t('step3.txTypeSell', lng);

  const keyboard = new InlineKeyboard();

  // Add crypto buttons
  CRYPTOS.forEach((crypto) => {
    keyboard.text(`${crypto.emoji} ${crypto.name}`, `crypto:${crypto.code}`);
    keyboard.row();
  });

  // Add back and cancel buttons
  keyboard
    .add(createBackButton('back:txtype', lng))
    .add(createCancelButton(lng));

  const message = `
${t('step3.title', lng)}

${t('step3.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}
${t('step3.location', lng, { location: getLocationName(location, lng) })}
${t('step3.txType', lng, { txType: txTypeText })}
${t('step3.currency', lng, { fiat: ctx.session.fiat })}

${t('step3.prompt', lng)}
  `;

  if (isEdit && ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(message, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    } catch (error) {
      const isNotModified =
        error?.error_code === 400 &&
        String(error?.description || '').includes('message is not modified');

      if (!isNotModified) {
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
 * Register crypto selection callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^crypto:(.+)$/, async (ctx) => {
    const cryptoCode = ctx.match[1];
    const crypto = getCryptoByCode(cryptoCode);
    const lng = getLang(ctx);

    if (!crypto) {
      await ctx.answerCallbackQuery(t('step3.invalid', lng));
      return;
    }

    // Update session
    ctx.session.crypto = crypto.code;
    ctx.session.step = 'INPUT_AMOUNT';

    await ctx.answerCallbackQuery(
      t('step3.selected', lng, { crypto: `${crypto.emoji} ${crypto.name}` }),
    );
    await steps.showAmountInput(ctx, true);
  });
}

module.exports = {
  showCryptoSelection,
  register,
};
