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
 * Step 3 (API-driven): Crypto/Coin Selection
 * Uses static CRYPTOS constants for selection UI.
 * Live prices are fetched in exchange-rate step via CMS APIs.
 */

/**
 * Show coin selection menu
 * Uses static CRYPTOS list
 */
async function showCoinSelection(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const txTypeText =
    ctx.session.txType === 'BUY'
      ? t('step3.txTypeBuy', lng)
      : t('step3.txTypeSell', lng);

  const keyboard = new InlineKeyboard();
  const coins = CRYPTOS;

  // Add coin buttons (one per row)
  coins.forEach((coin) => {
    keyboard.text(`${coin.emoji} ${coin.name}`, `coin:${coin.code}`);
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
 * Register coin selection callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^coin:(.+)$/, async (ctx) => {
    const coinCode = ctx.match[1];
    const lng = getLang(ctx);

    const coin = getCryptoByCode(coinCode);

    if (!coin) {
      await ctx.answerCallbackQuery(t('step3.invalid', lng));
      return;
    }

    // Update session
    ctx.session.crypto = coin.code;
    ctx.session.step = 'INPUT_AMOUNT';

    await ctx.answerCallbackQuery(
      t('step3.selected', lng, { crypto: `${coin.emoji} ${coin.name}` }),
    );
    await steps.showAmountInput(ctx, true);
  });
}

module.exports = {
  showCoinSelection,
  register,
};
