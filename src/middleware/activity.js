const { updateUserActivity } = require('../services/cms/telegramUsers.api');

// Cache đơn giản để giới hạn số lần gọi API (ví dụ: 5 phút cập nhật 1 lần)
const activityCache = new Map();
const ACTIVITY_UPDATE_INTERVAL = 5 * 60 * 1000; // 5 minutes

/**
 * Middleware theo dõi hoạt động người dùng
 * @param {import('grammy').Context} ctx 
 * @param {Function} next 
 */
async function trackActivity(ctx, next) {
    const userId = ctx.from?.id;
    if (!userId) return next();

    const now = Date.now();
    const lastUpdate = activityCache.get(userId);

    // Nếu chưa có trong cache hoặc đã quá thời gian interval thì mới gọi API
    if (!lastUpdate || now - lastUpdate > ACTIVITY_UPDATE_INTERVAL) {
        activityCache.set(userId, now);
        
        // Gọi API cập nhật activity (chạy background, không đợi phản hồi để tránh delay user)
        updateUserActivity(userId).catch((err) => {
            console.warn(`⚠️ Failed to update activity for user ${userId}:`, err.message);
        });
    }

    return next();
}

module.exports = { trackActivity };
