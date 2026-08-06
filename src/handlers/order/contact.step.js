const { InlineKeyboard } = require('grammy');
const { validateContactInfo } = require('../../utils/calculator');
const { t } = require('../../utils/i18n');
const { getLang, createBackButton, createCancelButton } = require('./helpers');

/**
 * Step 5C: Phone Number Input (CASH)
 * User enters phone number for cash transactions
 */

/**
 * Show phone number input prompt for CASH transactions
 */
async function showContactInfoInput(ctx) {
  const lng = getLang(ctx);
  const keyboard = new InlineKeyboard()
    .add(createBackButton('back:payment', lng))
    .add(createCancelButton(lng));

  const message = `
${t('contact.title', lng)}

${t('contact.paymentMethod', lng)}

${t('contact.depositNote', lng)}
${t('contact.depositCode', lng, { code: ctx.session.orderCode })}

${t('contact.countryCodeNote', lng)}

${t('contact.prompt', lng)}

<i>${t('contact.example1', lng)}</i>
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Handle phone number text input
 */
async function handleContactInfoInput(ctx) {
  const lng = getLang(ctx);
  const contactText = ctx.message?.text?.trim() || '';

  // Validate phone number
  const validation = validateContactInfo(contactText);

  if (!validation.isValid) {
    await ctx.reply(t('contact.invalidPhone', lng), {
      parse_mode: 'HTML',
    });
    return;
  }

  // Save phone contact info
  ctx.session.contactInfo = {
    contact: validation.parsed?.normalized || contactText,
    type: 'phone',
  };
  ctx.session.step = 'CONFIRM_ORDER';

  // Signal to show order confirmation
  ctx._nextStep = 'showOrderConfirmation';
}

module.exports = {
  showContactInfoInput,
  handleContactInfoInput,
};
