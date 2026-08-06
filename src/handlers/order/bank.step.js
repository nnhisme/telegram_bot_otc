const { InlineKeyboard } = require('grammy');
const { validateBankInfo } = require('../../utils/calculator');
const { t } = require('../../utils/i18n');
const { getLang, createBackButton, createCancelButton } = require('./helpers');

/**
 * Step 5B: Bank Info Input (SELL + BANK)
 * User enters bank account information to receive fiat
 */

/**
 * Show bank info input prompt
 */
async function showBankInfoInput(ctx) {
  const lng = getLang(ctx);
  const keyboard = new InlineKeyboard()
    .add(createBackButton('back:payment', lng))
    .add(createCancelButton(lng));

  const message = `
${t('bank.title', lng)}

${t('bank.description', lng)}

${t('bank.format', lng)}

<i>${t('bank.example1', lng)}</i>
<i>${t('bank.example2', lng)}</i>
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Handle bank info text input
 */
async function handleBankInfoInput(ctx) {
  const lng = getLang(ctx);
  const bankInfoText = ctx.message?.text?.trim() || '';

  // Validate bank info
  const validation = validateBankInfo(bankInfoText);

  if (!validation.isValid) {
    await ctx.reply(validation.errorMessage || t('bank.invalid', lng), {
      parse_mode: 'HTML',
    });
    return;
  }

  // Save bank info
  ctx.session.bankInfo = validation.parsed;
  ctx.session.step = 'CONFIRM_ORDER';

  // Signal to show order confirmation
  ctx._nextStep = 'showOrderConfirmation';
}

module.exports = {
  showBankInfoInput,
  handleBankInfoInput,
};
