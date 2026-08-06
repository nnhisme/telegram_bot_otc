const i18next = require('i18next');
const path = require('path');
const fs = require('fs');

/**
 * i18n Configuration Module
 * Sử dụng i18next để quản lý đa ngôn ngữ (en, ja)
 */

// Đường dẫn tới folder locales
const localesDir = path.join(__dirname, '..', 'locales');

/**
 * Load translations from JSON files
 */
function loadTranslations() {
  const resources = {};

  const languages = ['en', 'ja'];

  languages.forEach((lng) => {
    const filePath = path.join(localesDir, `${lng}.json`);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      resources[lng] = {
        translation: JSON.parse(content),
      };
      console.log(`✅ Loaded locale: ${lng}`);
    } else {
      console.warn(`⚠️ Locale file not found: ${filePath}`);
    }
  });

  return resources;
}

/**
 * Initialize i18next
 * @returns {Promise<void>}
 */
async function initI18n() {
  const resources = loadTranslations();

  await i18next.init({
    lng: 'en', // Default language
    fallbackLng: 'en', // Fallback to English if not found
    debug: false, // Bật debug trong dev nếu cần
    resources,
    interpolation: {
      escapeValue: false, // Không escape HTML (đã xử lý bởi Telegram)
    },
    returnEmptyString: false,
    returnNull: false,
  });

  console.log('✅ i18next initialized successfully');
}

/**
 * Get translation function for specific language
 * @param {string} lng - Language code ('en' or 'ja')
 * @returns {Function} Translation function
 */
function getT(lng = 'en') {
  return (key, options = {}) => {
    return i18next.t(key, { ...options, lng });
  };
}

/**
 * Translate with specific language
 * @param {string} key - Translation key
 * @param {string} lng - Language code
 * @param {Object} options - Interpolation options
 * @returns {string} Translated string
 */
function t(key, lng = 'en', options = {}) {
  return i18next.t(key, { ...options, lng });
}

/**
 * Change language
 * @param {string} lng - Language code
 */
async function changeLanguage(lng) {
  await i18next.changeLanguage(lng);
}

/**
 * Get current language
 * @returns {string} Current language code
 */
function getCurrentLanguage() {
  return i18next.language;
}

/**
 * Check if language is supported
 * @param {string} lng - Language code to check
 * @returns {boolean}
 */
function isLanguageSupported(lng) {
  return ['en', 'ja'].includes(lng);
}

module.exports = {
  initI18n,
  t,
  getT,
  changeLanguage,
  getCurrentLanguage,
  isLanguageSupported,
  i18next,
};
