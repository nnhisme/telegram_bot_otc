const { InlineKeyboard } = require('grammy');
const { findCountryByCode, getLocationByCode } = require('../../config');
const { getCitiesByCountryCode, getFeeRule } = require('../../services/cmsApi');
const { t } = require('../../utils/i18n');
const {
  getLang,
  getCountryFlag,
  getCountryName,
  getLocationName,
  getSessionCountry,
  createBackButton,
  createCancelButton,
} = require('./helpers');

/**
 * Step 1.1: City/Location Selection
 * User selects a city/location within the chosen country
 */

async function loadLocations(countryCode) {
  try {
    const locations = await getCitiesByCountryCode(countryCode);
    if (locations.length > 0) {
      return locations;
    }
  } catch (error) {
    console.error('⚠️ Failed to fetch cities from CMS API:', error.message);
  }

  const constantCountry = findCountryByCode(countryCode || '');
  return constantCountry?.locations || [];
}

async function showCitySelection(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const keyboard = new InlineKeyboard();
  const locations = await loadLocations(ctx.session.country || '');

  // If no locations found, show error and go back to country selection
  if (!locations || locations.length === 0) {
    console.warn(
      '[city.step] No locations found for country',
      JSON.stringify({ countryCode: ctx.session.country }),
    );
    await ctx.reply(
      `❌ ${t('step1_1.noLocations', lng, { country: getCountryName(country, lng) })}\n\n${t('step1_1.goBackCountry', lng)}`,
      {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().add(
          createBackButton('back:country', lng),
        ),
      },
    );
    return;
  }

  locations.forEach((location, index) => {
    keyboard.text(
      `📍 ${getLocationName(location, lng)}`,
      `location:${location.code}`,
    );
    if (index % 2 === 1) keyboard.row();
  });

  keyboard
    .row()
    .add(createBackButton('back:country', lng))
    .add(createCancelButton(lng));

  const message = `
${t('step1_1.title', lng)}

${t('step1_1.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}

${t('step1_1.prompt', lng)}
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

function register(composer, steps) {
  composer.callbackQuery(/^location:(.+)$/, async (ctx) => {
    const locationCode = ctx.match[1];
    const lng = getLang(ctx);
    const locations = await loadLocations(ctx.session.country || '');
    let location = locations.find((item) => item.code === locationCode) || null;

    if (!location) {
      location = getLocationByCode(ctx.session.country || '', locationCode);
    }

    if (!location) {
      await ctx.answerCallbackQuery(t('step1_1.invalid', lng));
      return;
    }

    const feeRule = await getFeeRule(ctx.session.country || '', locationCode);

    ctx.session.location = location.code;
    ctx.session.locationData = {
      _id: location._id || null,
      code: location.code,
      name: location.name || location.nameVi || location.nameEn,
      nameVi: location.nameVi || location.name,
      nameEn: location.nameEn || location.name,
      nameJa: location.nameJa,
      countryCode:
        location.countryCode || location.country?.code || ctx.session.country,
    };
    ctx.session.feeRuleData = feeRule;
    ctx.session.buyFeePercent = feeRule.buyFeePercent;
    ctx.session.sellFeePercent = feeRule.sellFeePercent;
    ctx.session.step = 'SELECT_TX_TYPE';

    await ctx.answerCallbackQuery(
      t('step1_1.selected', lng, {
        location: getLocationName(location, lng),
      }),
    );
    await steps.showTransactionTypeSelection(ctx, true);
  });
}

module.exports = {
  showCitySelection,
  register,
};
