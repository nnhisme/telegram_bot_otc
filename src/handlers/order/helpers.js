const { InlineKeyboard } = require('grammy');
const { findCountryByCode, getLocationByCode } = require('../../config');
const { t } = require('../../utils/i18n');

/**
 * Shared helper functions for order flow steps
 * Used across all step files to avoid duplication
 */

function getLang(ctx) {
  return ctx.session?.language || 'en';
}

function getCountryName(country, lng = 'en') {
  if (!country) return 'Unknown';
  if (lng === 'ja' && country.nameJa) return country.nameJa;
  return country.nameEn || country.name || 'Unknown';
}

function getFlagEmojiFromCountryCode(code) {
  try {
    const normalizedCode = String(code || '')
      .trim()
      .toUpperCase();
    if (!/^[A-Z]{2}$/.test(normalizedCode)) return '';

    return String.fromCodePoint(
      ...[...normalizedCode].map((char) => 127397 + char.charCodeAt(0)),
    );
  } catch {
    return '';
  }
}

function getCountryFlag(country) {
  if (!country) return '';

  // Always derive icon from country code to avoid showing URL values from CMS `flag` field
  return getFlagEmojiFromCountryCode(country.code);
}

function getLocationName(location, lng = 'en') {
  if (!location) return 'Unknown';
  if (lng === 'ja' && location.nameJa) return location.nameJa;
  return location.nameEn || location.name || 'Unknown';
}

function createBackButton(callbackData, lng = 'en') {
  return InlineKeyboard.text(t('common.back', lng), callbackData);
}

function createCancelButton(lng = 'en') {
  return InlineKeyboard.text(t('common.cancel', lng), 'action:cancel');
}

function getSessionCountry(ctx) {
  if (ctx.session.countryData) return ctx.session.countryData;
  return findCountryByCode(ctx.session.country || '');
}

function getSessionLocation(ctx) {
  if (ctx.session.locationData) return ctx.session.locationData;
  return getLocationByCode(
    ctx.session.country || '',
    ctx.session.location || '',
  );
}

function getSessionFeePercent(ctx, txType) {
  if (txType === 'BUY') {
    return ctx.session.buyFeePercent ?? ctx.session.feeRuleData?.buyFeePercent;
  }

  return ctx.session.sellFeePercent ?? ctx.session.feeRuleData?.sellFeePercent;
}

module.exports = {
  getLang,
  getCountryFlag,
  getCountryName,
  getLocationName,
  createBackButton,
  createCancelButton,
  getSessionCountry,
  getSessionLocation,
  getSessionFeePercent,
};
