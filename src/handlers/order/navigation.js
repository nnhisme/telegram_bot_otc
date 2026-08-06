const { t } = require('../../utils/i18n');
const { getLang } = require('./helpers');

/**
 * Back Navigation + Cancel Handlers
 * Handles all back:* and action:cancel callbacks
 */

function register(composer, steps) {
  composer.callbackQuery('back:country', async (ctx) => {
    const lng = getLang(ctx);
    ctx.session.step = 'SELECT_COUNTRY';
    ctx.session.country = undefined;
    ctx.session.fiat = undefined;
    ctx.session.location = undefined;
    ctx.session.locationData = undefined;
    ctx.session.txType = undefined;
    ctx.session.countryData = undefined;
    ctx.session.adminGroupId = undefined;
    ctx.session.feeRuleData = undefined;
    ctx.session.buyFeePercent = undefined;
    ctx.session.sellFeePercent = undefined;

    await ctx.answerCallbackQuery(t('back.country', lng));
    await steps.showCountrySelection(ctx, true);
  });

  composer.callbackQuery('back:city', async (ctx) => {
    const lng = getLang(ctx);
    ctx.session.step = 'SELECT_CITY';
    ctx.session.location = undefined;
    ctx.session.locationData = undefined;
    ctx.session.txType = undefined;
    ctx.session.feeRuleData = undefined;
    ctx.session.buyFeePercent = undefined;
    ctx.session.sellFeePercent = undefined;

    await ctx.answerCallbackQuery(t('back.city', lng));
    await steps.showCitySelection(ctx, true);
  });

  composer.callbackQuery('back:txtype', async (ctx) => {
    const lng = getLang(ctx);
    ctx.session.step = 'SELECT_TX_TYPE';
    ctx.session.txType = undefined;
    ctx.session.crypto = undefined;

    await ctx.answerCallbackQuery(t('back.txType', lng));
    await steps.showTransactionTypeSelection(ctx, true);
  });

  composer.callbackQuery('back:crypto', async (ctx) => {
    const lng = getLang(ctx);
    ctx.session.step = 'SELECT_CRYPTO';
    ctx.session.crypto = undefined;
    ctx.session.amount = undefined;
    ctx.session.exchangeRate = undefined;
    ctx.session.feePercent = undefined;
    ctx.session.feeAmount = undefined;
    ctx.session.cryptoAmount = undefined;
    ctx.session.totalFiat = undefined;

    await ctx.answerCallbackQuery(t('back.crypto', lng));
    await steps.showCryptoSelection(ctx, true);
  });

  composer.callbackQuery('back:payment', async (ctx) => {
    const lng = getLang(ctx);
    ctx.session.step = 'SELECT_PAYMENT_METHOD';
    ctx.session.paymentMethod = undefined;
    ctx.session.walletAddress = undefined;
    ctx.session.network = undefined;
    ctx.session.bankInfo = undefined;
    ctx.session.contactInfo = undefined;

    await ctx.answerCallbackQuery(t('back.payment', lng));
    await steps.showPaymentMethodSelection(ctx);
  });

  composer.callbackQuery('action:cancel', async (ctx) => {
    const lng = getLang(ctx);
    const currentStep = ctx.session.step;
    const language = ctx.session.language;

    ctx.session = { step: 'IDLE', language };

    await ctx.answerCallbackQuery(t('cancel.button', lng));

    const cancelMessage = `
${t('cancel.title', lng)}

${t('cancel.message', lng)}
    `;

    if (ctx.callbackQuery?.message) {
      await ctx.editMessageText(cancelMessage, { parse_mode: 'HTML' });
    } else {
      await ctx.reply(cancelMessage, { parse_mode: 'HTML' });
    }

    console.log(
      `🚫 User ${ctx.from?.id} cancelled transaction via button (was at step: ${currentStep})`,
    );
  });
}

module.exports = {
  register,
};
