const { cmsClient } = require('./_client');

/**
 * Orders API — POST /api/orders
 * Docs: BOT_API_DOCS.txt section 10
 */

/**
 * Create a new order in CMS
 * @param {Object} payload - Order payload
 * @returns {Promise<import('axios').AxiosResponse>} Full axios response
 */
async function createOrder(payload) {
  return cmsClient.post('/orders', payload);
}

/**
 * Get order detail by order code from CMS
 * @param {string} orderCode - Order code (e.g. #OTC-XXXXXXX)
 * @returns {Promise<Object>} API response data
 */
async function getOrderByCodeFromCms(orderCode) {
  const response = await cmsClient.get(
    `/orders/by-code/${encodeURIComponent(orderCode)}`,
  );
  return response.data;
}

/**
 * Get orders list from CMS with filters/pagination
 * @param {Object} params - Query params
 * @returns {Promise<Object>} API response data
 */
async function getOrdersFromCms(params = {}) {
  const response = await cmsClient.get('/orders', { params });
  return response.data;
}

/**
 * Get order statistics from CMS (overview includes last24h)
 * @returns {Promise<Object>} API response data
 */
async function getOrderStatsFromCms() {
  const response = await cmsClient.get('/orders/stats');
  return response.data;
}

/**
 * Update order status in CMS by order id
 * Docs: BOT_API_DOCS.txt section 14
 * @param {string} orderId - MongoDB ObjectId of order
 * @param {'PENDING'|'COMPLETED'|'CANCELLED'} status - New status
 * @returns {Promise<Object>} API response data
 */
async function updateOrderStatusInCms(orderId, status) {
  const response = await cmsClient.patch(`/orders/${orderId}`, { status });
  return response.data;
}

module.exports = {
  createOrder,
  getOrderByCodeFromCms,
  getOrdersFromCms,
  getOrderStatsFromCms,
  updateOrderStatusInCms,
};
