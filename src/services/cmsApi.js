/**
 * CMS API Service — backward-compatible re-export
 * All logic has been moved to src/services/cms/
 *
 * To add new APIs, edit the relevant file in src/services/cms/:
 *   countries.api.js  — /api/countries
 *   cities.api.js     — /api/cities
 *   feeRules.api.js   — /api/fee-rules/by-location (+ /api/fee-rules)
 *   rates.api.js      — /api/exchange-rates + /api/coins/prices
 *   coins.api.js      — /api/coins/prices
 *   orders.api.js     — /api/orders
 */
module.exports = require('./cms');
