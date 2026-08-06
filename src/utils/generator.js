/**
 * Generator Module
 * Handles order ID generation and unique code creation
 */

/**
 * Generate a unique Order Code
 * Format: #OTC-XXXX where XXXX is a random 4-digit number
 *
 * @returns {string} Unique order code string
 */
function generateOrderCode() {
  const randomNum = Math.floor(1000 + Math.random() * 9000); // 4-digit random number
  const timestamp = Date.now().toString(36).toUpperCase().slice(-4); // Last 4 chars of timestamp in base36

  return `#OTC-${randomNum}${timestamp}`;
}

/**
 * Generate a simple 6-digit order number
 *
 * @returns {string} 6-digit order number
 */
function generateOrderNumber() {
  const num = Math.floor(100000 + Math.random() * 900000);
  return num.toString();
}

/**
 * Generate a transaction reference ID
 * Format: TXN-YYYYMMDD-XXXXXX
 *
 * @returns {string} Transaction reference string
 */
function generateTransactionRef() {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();

  return `TXN-${dateStr}-${random}`;
}

/**
 * Generate a secure hash for verification
 * Uses simple hash based on order data
 *
 * @param {string} orderId - Order ID
 * @param {number} amount - Order amount
 * @param {number} userId - User's Telegram ID
 * @returns {string} Hash string
 */
function generateVerificationHash(orderId, amount, userId) {
  const data = `${orderId}:${amount}:${userId}:${Date.now()}`;

  // Simple hash function (for demo purposes)
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }

  return Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
}

/**
 * Format timestamp for display
 *
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @param {string} timezone - Timezone string (default: Asia/Ho_Chi_Minh)
 * @returns {string} Formatted date string
 */
function formatTimestamp(timestamp, timezone = 'Asia/Ho_Chi_Minh') {
  return new Date(timestamp).toLocaleString('vi-VN', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Generate deposit code for CASH transactions
 * Format: DEP-XXXX
 *
 * @returns {string} Deposit code string
 */
function generateDepositCode() {
  const random = Math.floor(1000 + Math.random() * 9000);
  return `DEP-${random}`;
}

module.exports = {
  generateOrderCode,
  generateOrderNumber,
  generateTransactionRef,
  generateVerificationHash,
  formatTimestamp,
  generateDepositCode,
};
