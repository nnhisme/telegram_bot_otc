const { cmsClient, clearCache } = require('./_client');
const countriesApi = require('./countries.api');
const coinsApi = require('./coins.api');
const exchangeRatesApi = require('./exchangeRates.api');
const ordersApi = require('./orders.api');
const citiesApi = require('./cities.api');
const feeRulesApi = require('./feeRules.api');
const telegramUsersApi = require('./telegramUsers.api');

/**
 * CMS API — barrel export
 *
 * Structure:
 *   _client.js            — shared axios instance + cache utilities
 *   countries.api.js      — GET /api/countries
 *   cities.api.js         — GET /api/cities
 *   feeRules.api.js       — GET /api/fee-rules/by-location (+ list)
 *   exchangeRates.api.js  — GET /api/exchange-rates
 *   coins.api.js          — GET /api/coins/prices
 *   orders.api.js         — POST /api/orders
 *   telegramUsers.api.js  — /api/telegram-users + /api/referral-commissions
 */

module.exports = {
  cmsClient,
  clearCache,
  ...countriesApi,
  ...coinsApi,
  ...exchangeRatesApi,
  ...ordersApi,
  ...citiesApi,
  ...feeRulesApi,
  ...telegramUsersApi,
};
