const { Composer } = require('grammy');
const { t } = require('../../utils/i18n');

/**
 * Order Flow - Main Composer
 * Wires all step modules together using a shared `steps` object
 * to avoid circular dependencies between step files.
 *
 * Each step file exports:
 *   - show*(ctx, isEdit) — display function
 *   - register(composer, steps) — registers callbackQuery handlers
 *   - handle*(ctx) — text input handler (for input steps)
 *
 * ARCHITECTURE NOTE (for team of 3):
 * ─────────────────────────────────
 * Each step is in its own file. When adding new API integrations:
 *   1. Edit ONLY the relevant step file (e.g., city.step.js for cities API)
 *   2. If adding a new step, create a new file and register it here
 *   3. Shared helpers go in helpers.js
 *   4. API calls go in src/services/cmsApi.js
 *
 * This minimizes merge conflicts when multiple people work simultaneously.
 */

// ========================================
// IMPORT STEP MODULES
// ========================================

const languageStep = require('./language.step');
const countryStep = require('./country.step');
const cityStep = require('./city.step');
const txTypeStep = require('./txType.step');
const cryptoStep = require('./crypto.step');
const exchangeRateStep = require('./exchangeRate.step');
const amountStep = require('./amount.step');
const paymentStep = require('./payment.step');
const walletStep = require('./wallet.step');
const bankStep = require('./bank.step');
const contactStep = require('./contact.step');
const confirmStep = require('./confirm.step');
const navigation = require('./navigation');

// ========================================
// CREATE COMPOSER
// ========================================

const orderComposer = new Composer();
const CALLBACK_SPAM_COOLDOWN_MS = 700;

// Prevent rapid multi-tap spam on inline buttons in order flow
orderComposer.on('callback_query:data', async (ctx, next) => {
  const now = Date.now();
  const lock = ctx.session._callbackLock || { ts: 0, data: '' };
  const currentData = ctx.callbackQuery?.data || '';

  if (now - lock.ts < CALLBACK_SPAM_COOLDOWN_MS) {
    await ctx
      .answerCallbackQuery('⏳ Đang xử lý, vui lòng chờ...')
      .catch(() => { });
    return;
  }

  ctx.session._callbackLock = {
    ts: now,
    data: currentData,
  };

  return next();
});

// ========================================
// BUILD STEPS REGISTRY
// ========================================
// All show/handle functions are collected here so step files
// can reference each other without circular imports.

const steps = {
  // Display functions
  showLanguageSelection: languageStep.showLanguageSelection,
  showCountrySelection: countryStep.showCountrySelection,
  showCitySelection: cityStep.showCitySelection,
  showTransactionTypeSelection: txTypeStep.showTransactionTypeSelection,
  showCryptoSelection: cryptoStep.showCryptoSelection,
  showExchangeRateInfo: exchangeRateStep.showExchangeRateInfo,
  showAmountInput: amountStep.showAmountInput,
  showPaymentMethodSelection: paymentStep.showPaymentMethodSelection,
  showWalletAddressInput: walletStep.showWalletAddressInput,
  showBankInfoInput: bankStep.showBankInfoInput,
  showContactInfoInput: contactStep.showContactInfoInput,
  showOrderConfirmation: confirmStep.showOrderConfirmation,

  // Text input handlers
  handleAmountInput: amountStep.handleAmountInput,
  handleWalletAddressInput: walletStep.handleWalletAddressInput,
  handleBankInfoInput: bankStep.handleBankInfoInput,
  handleContactInfoInput: contactStep.handleContactInfoInput,

  // Admin
  sendOrderToAdmin: confirmStep.sendOrderToAdmin,
};

// ========================================
// REGISTER ALL CALLBACK HANDLERS
// ========================================

languageStep.register(orderComposer, steps);
countryStep.register(orderComposer, steps);
cityStep.register(orderComposer, steps);
txTypeStep.register(orderComposer, steps);
cryptoStep.register(orderComposer, steps);
exchangeRateStep.register(orderComposer, steps);
amountStep.register(orderComposer, steps);
paymentStep.register(orderComposer, steps);
walletStep.register(orderComposer, steps);
confirmStep.register(orderComposer, steps);
navigation.register(orderComposer, steps);

// ========================================
// TEXT MESSAGE ROUTER
// ========================================
// Routes text input to the correct handler based on session step.
// After handling, checks ctx._nextStep for the next display function to call.

orderComposer.on('message:text', async (ctx, next) => {
  const step = ctx.session.step;

  switch (step) {
    case 'INPUT_AMOUNT':
      await steps.handleAmountInput(ctx);
      break;
    case 'INPUT_WALLET_ADDRESS':
      await steps.handleWalletAddressInput(ctx);
      break;
    case 'INPUT_BANK_INFO':
      await steps.handleBankInfoInput(ctx);
      break;
    case 'INPUT_CONTACT_INFO':
      await steps.handleContactInfoInput(ctx);
      break;
    default:
      return next();
  }

  // After text input handlers, check if there's a next step to display
  if (ctx._nextStep && steps[ctx._nextStep]) {
    await steps[ctx._nextStep](ctx);
    delete ctx._nextStep;
  }
});

// ========================================
// START ORDER FLOW
// ========================================

/**
 * Start the order flow from language selection (Step 0)
 * Called from /start command
 */
async function startOrderFlow(ctx, skipWelcome = false) {
  if (ctx.session.language) {
    // Language already selected, show welcome and go to country selection
    const lng = ctx.session.language;
    const welcomeMessage = `
${t('welcome.title', lng)}

${t('welcome.description', lng)}

${t('welcome.guide', lng)}
${t('welcome.guideStart', lng)}
${t('welcome.guideCancel', lng)}
${t('welcome.guideHelp', lng)}
${t('welcome.guideMyRef', lng)}
${t('welcome.guideOrder', lng)}

${t('welcome.letsStart', lng)}
    `;

    if (!skipWelcome) {
      await ctx.reply(welcomeMessage, { parse_mode: 'HTML' });
    }

    ctx.session.step = 'SELECT_COUNTRY';
    await steps.showCountrySelection(ctx, false);
  } else {
    // No language selected yet - show language selection first
    await steps.showLanguageSelection(ctx);
  }
}

// ========================================
// EXPORTS
// ========================================

module.exports = {
  orderComposer,
  startOrderFlow,
  showLanguageSelection: languageStep.showLanguageSelection,
};
