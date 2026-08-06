const { config } = require('../config');

/**
 * Middleware to check if user is admin
 * @param {number|string} userId - User's Telegram ID
 * @returns {boolean} - True if user is admin
 */
function isAdmin(userId) {
  if (!userId) return false;

  const userIdStr = userId.toString();
  return config.ADMIN_IDS.includes(userIdStr);
}

/**
 * Check if chat is an admin group
 * @param {Object} ctx - Gramm context
 * @returns {boolean} - True if chat is admin group
 */
function isAdminGroup(ctx) {
  const chat = ctx.chat;
  if (!chat || !chat.id) return false;

  // Check if this group is in adminGroupIds
  if (ctx.adminGroupIds && ctx.adminGroupIds.has(String(chat.id))) {
    return true;
  }

  return false;
}

/**
 * Middleware function for Grammy
 * Allows access if:
 * 1. User is in ADMIN_IDS from env, OR
 * 2. User is member of an admin group
 */
async function requireAdmin(ctx, next) {
  const userId = ctx.from?.id;
  const chatId = ctx.chat?.id;

  // Check 1: User is admin by ID
  if (isAdmin(userId)) {
    return next();
  }

  // Check 2: User is in admin group (only for group chats)
  if (isAdminGroup(ctx)) {
    console.log(
      `✅ Admin access granted: user ${userId} in admin group ${ctx.chat.title}`,
    );
    return next();
  }

  // Access denied - Debug info
  console.warn(
    `⛔️ Admin access denied: userId=${userId}, chatId=${chatId}, isInAdminGroupIds=${ctx.adminGroupIds?.has(String(chatId))}`,
  );
  await ctx.reply('⛔️ You are not allowed to use this command.');
}

module.exports = {
  isAdmin,
  isAdminGroup,
  requireAdmin,
};
