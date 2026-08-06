const { InlineKeyboard } = require('grammy');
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
 * Step 2: Transaction Type Selection
 * User selects BUY or SELL
 */

/**
 * Show transaction type selection (BUY/SELL)
 */
async function showTransactionTypeSelection(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const countryDisplay = country
    ? `${getCountryFlag(country)} ${getCountryName(country, lng)}`
    : 'Unknown';
  const locationDisplay = location ? getLocationName(location, lng) : 'Unknown';

  const keyboard = new InlineKeyboard()
    .text(t('step2.buyButton', lng), 'txtype:BUY')
    .text(t('step2.sellButton', lng), 'txtype:SELL')
    .row()
    .add(createBackButton('back:city', lng))
    .add(createCancelButton(lng));

  const message = `
${t('step2.title', lng)}

${t('step2.country', lng, { country: countryDisplay })}
${t('step2.location', lng, { location: locationDisplay })}

${t('step2.buyDescription', lng, { fiat: country?.fiat })}
${t('step2.sellDescription', lng, { fiat: country?.fiat })}

${t('step2.prompt', lng)}
  `;

  if (isEdit && ctx.callbackQuery?.message) {
    await ctx.editMessageText(message, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  } else {
    await ctx.reply(message, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  }
}

/**
 * Register transaction type callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^txtype:(BUY|SELL)$/, async (ctx) => {
    const txType = ctx.match[1];
    const lng = getLang(ctx);

    // Update session
    ctx.session.txType = txType;
    ctx.session.step = 'SELECT_CRYPTO';

    const selectedMsg =
      txType === 'BUY'
        ? t('step2.selectedBuy', lng)
        : t('step2.selectedSell', lng);
    await ctx.answerCallbackQuery(selectedMsg);
    await steps.showCryptoSelection(ctx, true);
  });
}

module.exports = {
  showTransactionTypeSelection,
  register,
};
