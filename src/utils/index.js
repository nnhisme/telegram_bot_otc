const {
  calculateOrder,
  calculateBuyOrder,
  calculateSellOrder,
  validateAmount,
  getLimitInfo,
  validateWalletAddress,
  validateBankInfo,
  validateContactInfo,
  floorFiat,
  floorCrypto,
  formatCryptoAmount,
} = require('./calculator');

const {
  generateOrderCode,
  generateOrderNumber,
  generateTransactionRef,
  generateVerificationHash,
  formatTimestamp,
  generateDepositCode,
} = require('./generator');

const logger = require('./logger');

const {
  initI18n,
  t,
  getT,
  changeLanguage,
  getCurrentLanguage,
  isLanguageSupported,
  i18next,
} = require('./i18n');

module.exports = {
  calculateOrder,
  calculateBuyOrder,
  calculateSellOrder,
  validateAmount,
  getLimitInfo,
  validateWalletAddress,
  validateBankInfo,
  validateContactInfo,
  floorFiat,
  floorCrypto,
  formatCryptoAmount,
  generateOrderCode,
  generateOrderNumber,
  generateTransactionRef,
  generateVerificationHash,
  formatTimestamp,
  generateDepositCode,
  logger,
  initI18n,
  t,
  getT,
  changeLanguage,
  getCurrentLanguage,
  isLanguageSupported,
  i18next,
};
