const { InlineKeyboard } = require('grammy');
const { t } = require('../../utils/i18n');

/**
 * Step 0: Language Selection
 * User selects their preferred language (English / Japanese)
 */

/**
 * Show language selection menu
 */
async function showLanguageSelection(ctx) {
  const keyboard = new InlineKeyboard()
    .text(t('language.english', 'en'), 'lang:en')
    .text(t('language.japanese', 'ja'), 'lang:ja');

  const message = `
${t('language.introduction', 'en')}

━━━━━━━━━━━━━━━━━━━━━━

${t('language.selectTitle', 'en')}

${t('language.selectPrompt', 'en')}
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Register language selection callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^lang:(en|ja)$/, async (ctx) => {
    const language = ctx.match[1];

    // Save language to session
    ctx.session.language = language;
    // After selecting language, return user to main menu (idle)
    ctx.session.step = 'IDLE';

    await ctx.answerCallbackQuery(t('language.selected', language));

    // Show welcome message in selected language
    const lng = language;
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

    // Edit the original message into the welcome text and attach the main
    // menu keyboard in a single operation to avoid double-edit race
    try {
      const { showMainMenu } = require('../command.handler');
      await showMainMenu(ctx, welcomeMessage, true);
      return;
    } catch (err) {
      console.warn('⚠️ Could not show main menu after language selection:', err.message);
      await steps.showCountrySelection(ctx, false);
    }
  });
}

module.exports = {
  showLanguageSelection,
  register,
};
