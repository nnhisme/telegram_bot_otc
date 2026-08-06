const { InlineKeyboard } = require('grammy');
const { getCryptoByCode, getNetworkByCode } = require('../../config');
const { validateWalletAddress } = require('../../utils/calculator');
const { t } = require('../../utils/i18n');
const { getLang, createBackButton, createCancelButton } = require('./helpers');

/**
 * Step 5A: Network Selection + Wallet Address Input (BUY + BANK)
 * User selects crypto network and enters wallet address
 */

/**
 * Show wallet address input prompt (first shows network selection)
 */
async function showWalletAddressInput(ctx) {
  const lng = getLang(ctx);
  const crypto = getCryptoByCode(ctx.session.crypto || '');

  // Create network selection keyboard
  const keyboard = new InlineKeyboard();

  crypto?.networks.forEach((network) => {
    keyboard.text(`🔗 ${network.name}`, `network:${network.code}`);
    keyboard.row();
  });

  keyboard
    .add(createBackButton('back:payment', lng))
    .add(createCancelButton(lng));

  const message = `
${t('network.title', lng)}

${t('network.description', lng, { crypto: `${crypto?.emoji} ${crypto?.code}` })}

${t('network.prompt', lng, { crypto: ctx.session.crypto })}

${t('network.warning', lng)}
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Handle wallet address text input
 */
async function handleWalletAddressInput(ctx) {
  const lng = getLang(ctx);
  const address = ctx.message?.text?.trim() || '';
  const network = getNetworkByCode(
    ctx.session.crypto || '',
    ctx.session.network || '',
  );

  // Validate wallet address
  const validation = validateWalletAddress(
    address,
    network?.minAddressLength || 10,
    network?.maxAddressLength || 100,
  );

  if (!validation.isValid) {
    await ctx.reply(validation.errorMessage || t('wallet.invalid', lng), {
      parse_mode: 'HTML',
    });
    return;
  }

  // Save wallet address
  ctx.session.walletAddress = address;
  ctx.session.step = 'CONFIRM_ORDER';

  // Signal to show order confirmation
  ctx._nextStep = 'showOrderConfirmation';
}

/**
 * Register network selection callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^network:(.+)$/, async (ctx) => {
    const networkCode = ctx.match[1];
    const network = getNetworkByCode(ctx.session.crypto || '', networkCode);
    const lng = getLang(ctx);

    if (!network) {
      await ctx.answerCallbackQuery(t('network.invalid', lng));
      return;
    }

    ctx.session.network = network.code;

    await ctx.answerCallbackQuery(
      t('network.selected', lng, { network: network.name }),
    );

    const keyboard = new InlineKeyboard()
      .add(createBackButton('back:payment', lng))
      .add(createCancelButton(lng));

    const message = `
${t('wallet.title', lng)}

${t('wallet.network', lng, { network: network.name })}

${t('wallet.prompt', lng, { crypto: ctx.session.crypto })}

${t('wallet.warning', lng)}
    `;

    await ctx.reply(message, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  });
}

module.exports = {
  showWalletAddressInput,
  handleWalletAddressInput,
  register,
};
