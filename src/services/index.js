const exchangeRateService = require('./exchangeRate');
const mongodbService = require('./mongodb');
const cmsApiService = require('./cmsApi');

module.exports = {
  ...exchangeRateService,
  ...mongodbService,
  ...cmsApiService,
};
