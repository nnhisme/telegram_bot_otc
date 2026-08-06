const { cmsClient } = require('./_client');

/**
 * Create or get TelegramUser (called on /start)
 * @param {{ userId: number, username?: string, firstName?: string, lastName?: string, referredBy?: number }} payload
 * @returns {Promise<Object>}
 */
async function getOrCreateTelegramUser(payload) {
    const response = await cmsClient.post('/telegram-users', payload);
    return response.data;
}

/**
 * Get user by referral code (validate deep link)
 * @param {string} code - Referral code (8 chars)
 * @returns {Promise<Object>}
 */
async function getUserByReferralCode(code) {
    const response = await cmsClient.get(
        `/telegram-users/by-code/${encodeURIComponent(code)}`,
    );
    return response.data;
}

/**
 * Get user by Telegram userId
 * @param {number} userId
 * @returns {Promise<Object>}
 */
async function getTelegramUser(userId) {
    const response = await cmsClient.get(`/telegram-users/${userId}`);
    return response.data;
}

/**
 * Create referral commission record (called when order COMPLETED)
 * @param {Object} payload
 * @returns {Promise<Object>}
 */
async function createReferralCommission(payload) {
    const response = await cmsClient.post('/referral-commissions', payload);
    return response.data;
}

/**
 * Get commissions for a specific referrer (used by /mycommissions)
 * @param {number} userId - Referrer's Telegram userId
 * @param {{ page?: number, limit?: number, status?: string }} params
 * @returns {Promise<Object>}
 */
async function getReferrerCommissions(userId, params = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.status) query.set('status', params.status);
    const qs = query.toString();
    const url = qs
        ? `/referral-commissions/by-referrer/${userId}?${qs}`
        : `/referral-commissions/by-referrer/${userId}`;
    const response = await cmsClient.get(url);
    return response.data;
}

/**
 * Get user statistics (bot called)
 * @param {string} startDate
 * @param {string} endDate
 * @returns {Promise<Object>}
 */
async function getUserStats(startDate, endDate) {
    const query = new URLSearchParams();
    if (startDate) query.set('startDate', startDate);
    if (endDate) query.set('endDate', endDate);
    
    const qs = query.toString();
    const url = qs ? `/telegram-users/stats?${qs}` : `/telegram-users/stats`;
    const response = await cmsClient.get(url);
    return response.data;
}

/**
 * Update user last active timestamp in CMS
 * @param {number} userId
 * @returns {Promise<Object>}
 */
async function updateUserActivity(userId) {
    const response = await cmsClient.patch(`/telegram-users/${userId}/last-active`);
    return response.data;
}

module.exports = {
    getOrCreateTelegramUser,
    getUserByReferralCode,
    getTelegramUser,
    createReferralCommission,
    getReferrerCommissions,
    getUserStats,
    updateUserActivity,
};
