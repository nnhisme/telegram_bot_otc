const { InlineKeyboard } = require('grammy');
const {
  findCachedCountryByCode,
  getCountries,
} = require('../../services/cmsApi');
const { t } = require('../../utils/i18n');
const {
  getLang,
  getCountryName,
  getCountryFlag,
  createCancelButton,
} = require('./helpers');

/**
 * Step 1: Country Selection
 * Fetches countries from CMS Backend API (GET /api/countries)
 * Only countries with cityCount > 0 are shown
 */

/**
 * Show country selection menu
 * Calls CMS API to get active countries
 */
async function showCountrySelection(ctx, isEdit = false) {
  const lng = getLang(ctx);
  const keyboard = new InlineKeyboard();

  let countries = [];

  try {
    // Fetch countries from CMS Backend API cache/default query
    const response = await getCountries();
    const allCountries = response?.data?.results || [];
    countries = allCountries.filter(
      (country) => Number(country?.cityCount || 0) > 0,
    );
    console.log(
      '[country.step] fetched countries from CMS',
      JSON.stringify({
        totalCount: allCountries.length,
        eligibleCount: countries.length,
        sampleCodes: countries.slice(0, 5).map((c) => c?.code),
      }),
    );
  } catch (error) {
    console.error('⚠️  Failed to fetch countries from CMS API:', error.message);
  }

  // CMS-only country source: if no countries from CMS, show message
  if (countries.length === 0) {
    const message = `
${t('step1.title', lng)}

${t('step1.noCountries', lng)}
    `;

    await ctx.reply(message, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().add(createCancelButton(lng)),
    });
    return;
  }

  const countriesMissingFlag = countries
    .filter((country) => !getCountryFlag(country))
    .map((country) => country?.code)
    .filter(Boolean);

  if (countriesMissingFlag.length > 0) {
    console.warn(
      '[country.step] empty flag emoji detected',
      JSON.stringify({
        missingFlagCodes: countriesMissingFlag,
        nodeVersion: process.version,
      }),
    );
  }

  // Add country buttons (2 per row)
  countries.forEach((country, index) => {
    const flag = getCountryFlag(country);
    const name = getCountryName(country, lng);
    keyboard.text(flag ? `${flag} ${name}` : name, `country:${country.code}`);
    if (index % 2 === 1) keyboard.row();
  });

  // Add cancel button
  keyboard.row().add(createCancelButton(lng));

  const message = `
${t('step1.title', lng)}

${t('step1.prompt', lng)}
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
 * Register country selection callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  composer.callbackQuery(/^country:(.+)$/, async (ctx) => {
    const countryCode = ctx.match[1];
    const lng = getLang(ctx);

    // CMS-only country source (cache from getCountries)
    const country = findCachedCountryByCode(countryCode);

    if (!country || Number(country?.cityCount || 0) <= 0) {
      console.warn(
        '[country.step] selected country invalid or has no cities',
        JSON.stringify({ countryCode, cityCount: country?.cityCount }),
      );
      await ctx.answerCallbackQuery(t('step1.invalid', lng));
      return;
    }

    const selectedFlag = getCountryFlag(country);
    console.log(
      '[country.step] country selected',
      JSON.stringify({
        userId: ctx.from?.id,
        countryCode,
        countryId: country._id,
        hasFlag: Boolean(selectedFlag),
        flag: selectedFlag || null,
      }),
    );

    // Update session with country data
    ctx.session.country = country.code;
    ctx.session.fiat = country.fiat || 'USD';
    ctx.session.adminGroupId = country.adminGroupId || null;

    // Store full country data from API for use in subsequent steps
    ctx.session.countryData = {
      _id: country._id || null,
      code: country.code,
      flag: selectedFlag,
      name: country.name || country.nameVi,
      nameVi: country.nameVi || country.name,
      nameEn: country.nameEn,
      nameJa: country.nameJa,
      fiat: country.fiat,
      fiatSymbol: country.fiatSymbol,
      minAmount: country.minAmount,
      maxAmount: country.maxAmount,
      adminGroupId: country.adminGroupId || null,
    };

    ctx.session.step = 'SELECT_CITY';

    await ctx.answerCallbackQuery(
      t('step1.selected', lng, {
        country: `${getCountryFlag(country)} ${getCountryName(country, lng)}`,
      }),
    );
    await steps.showCitySelection(ctx, true);
  });
}

module.exports = {
  showCountrySelection,
  register,
};
