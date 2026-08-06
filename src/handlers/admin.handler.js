const { Composer, InlineKeyboard } = require('grammy');
const { isAdmin, isAdminGroup } = require('../middleware/admin');
const { getOrderByCode } = require('../services/mongodb');
const {
  getOrderByCodeFromCms,
  getOrdersFromCms,
  getOrderStatsFromCms,
  updateOrderStatusInCms,
} = require('../services/cmsApi');
const { getAllCryptoPrices } = require('../services/exchangeRate');
const {
  findCountryByCode,
  getCryptoByCode,
  getLocationByCode,
  formatCurrency,
  formatRate,
  COUNTRIES,
  CRYPTOS,
  FEE_RULES,
  getFeePercent,
} = require('../config');
const { formatTimestamp } = require('../utils/generator');

/**
 * Admin Handler Composer
 */
const adminComposer = new Composer();

/**
 * CMS-first order read by code.
 * Fallback local MongoDB only when CMS returns 401 (GET-only fallback policy).
 * @param {string} orderCode
 * @returns {Promise<Object|null>}
 */
async function getOrderByCodeForRead(orderCode) {
  try {
    const cmsResult = await getOrderByCodeFromCms(orderCode);
    return cmsResult?.data || null;
  } catch (error) {
    if (error?.response?.status === 401) {
      console.warn('⚠️ CMS /orders/by-code requires auth, fallback to MongoDB');
      return getOrderByCode(orderCode);
    }
    throw error;
  }
}

function getFlagEmojiFromCountryCode(code) {
  try {
    const normalizedCode = String(code || '')
      .trim()
      .toUpperCase();

    if (!/^[A-Z]{2}$/.test(normalizedCode)) return '';

    return String.fromCodePoint(
      ...[...normalizedCode].map((char) => 127397 + char.charCodeAt(0)),
    );
  } catch {
    return '';
  }
}

function getPreferredTelegramDisplayName({
  firstName,
  lastName,
  username,
  userId,
}) {
  const fullName = [firstName, lastName]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
    .join(' ');

  if (fullName) return fullName;

  const safeUsername =
    typeof username === 'string' ? username.trim().replace(/^@/, '') : '';
  if (safeUsername) return `@${safeUsername}`;

  if (userId) return `User #${userId}`;

  return 'N/A';
}

/**
 * Parse /find_order argument robustly
 * Supports: /find_order <code>, /find_order@bot <code>
 * @param {string} text
 * @returns {string|null}
 */
function parseFindOrderCodeArg(text = '') {
  const tokens = String(text).trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;
  return tokens.slice(1).join(' ').trim() || null;
}

/**
 * Normalize order code input for CMS by-code endpoint
 * @param {string} raw
 * @returns {string}
 */
function normalizeOrderCode(raw = '') {
  const input = String(raw || '')
    .trim()
    .toUpperCase();

  if (!input) return '';
  if (input.startsWith('#')) return input;
  if (input.startsWith('OTC-')) return `#${input}`;
  return input;
}

/**
 * Reply order detail for admin and attach approve/reject if pending
 * @param {Object} ctx
 * @param {string} inputCode
 * @returns {Promise<boolean>} true if found
 */
async function replyAdminOrderDetail(ctx, inputCode) {
  const orderCode = normalizeOrderCode(inputCode);

  if (!orderCode) {
    await ctx.reply(
      '❌ Invalid order code.\n\nExample: <code>#OTC-58ECCE1B</code>',
      { parse_mode: 'HTML' },
    );
    return false;
  }

  const order = await getOrderByCodeForRead(orderCode);

  if (!order) {
    await ctx.reply(`❌ Order not found: <code>${orderCode}</code>`, {
      parse_mode: 'HTML',
    });
    return false;
  }

  // Determine status display
  let statusEmoji = '🟡';
  let statusText = 'PENDING';
  if (order.status === 'COMPLETED') {
    statusEmoji = '✅';
    statusText = 'COMPLETED';
  } else if (order.status === 'CANCELLED') {
    statusEmoji = '❌';
    statusText = 'CANCELLED';
  }

  const orderMessage = buildFullOrderMessage(order, orderCode, {
    statusEmoji,
    statusText,
    headerTitle: '🔍 <b>ORDER DETAILS</b>',
  });

  if (order.status === 'PENDING') {
    const keyboard = new InlineKeyboard()
      .text('✅ Approve', `admin:approve:${orderCode}`)
      .text('❌ Reject', `admin:reject:${orderCode}`);

    await ctx.reply(orderMessage, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  } else {
    await ctx.reply(orderMessage, { parse_mode: 'HTML' });
  }

  return true;
}

function getAdminMenuKeyboard() {
  return new InlineKeyboard()
    .text('🟡 Pending Orders', 'admin:menu:pending')
    .text('🔎 Order Detail', 'admin:order_detail_prompt')
    .row()
    .text('📊 Stats (24h)', 'admin:menu:stats')
    .text('📋 Dashboard', 'admin:menu:dashboard')
    .row()
    .text('👥 User Stats', 'admin:userstats');
}

// ========================================
// CALLBACK QUERY HANDLERS - APPROVE/REJECT
// ========================================

/**
 * Handle Admin Approve Order
 */
adminComposer.callbackQuery(/^admin:approve:(.+)$/, async (ctx) => {
  const orderCode = ctx.match[1];
  const adminId = ctx.from?.id;
  const adminName = ctx.from?.first_name || 'Admin';

  // Check if user is admin (by ADMIN_IDS or member of admin group)
  if (!isAdmin(adminId) && !isAdminGroup(ctx)) {
    await ctx.answerCallbackQuery(
      '⛔️ Bạn không có quyền thực hiện thao tác này!',
    );
    return;
  }

  try {
    // Get order (CMS first, fallback local on 401)
    const order = await getOrderByCodeForRead(orderCode);

    if (!order) {
      await ctx.answerCallbackQuery('❌ Không tìm thấy đơn hàng!');
      return;
    }

    // Check if already processed
    if (order.status !== 'PENDING') {
      await ctx.answerCallbackQuery(
        `⚠️ Đơn hàng đã được xử lý (${order.status})`,
      );
      return;
    }

    // Update order status via CMS API only
    const patchResult = await updateOrderStatusInCms(
      String(order._id),
      'COMPLETED',
    );
    const updatedOrder = patchResult?.data || {
      ...order,
      status: 'COMPLETED',
    };

    // Build full order detail — safe fallbacks
    const updatedMessage = buildFullOrderMessage(updatedOrder, orderCode, {
      statusEmoji: '✅',
      statusText: 'APPROVED',
      headerTitle: '✅ <b>ORDER APPROVED</b>',
      footerNote: `✅ Order was approved by <b>${adminName}</b>`,
    });

    await ctx.editMessageText(updatedMessage, { parse_mode: 'HTML' });
    await ctx.answerCallbackQuery('✅ Order approved!');

    // Notify user
    try {
      const crypto = getCryptoByCode(updatedOrder.crypto);
      const cryptoDisplay = crypto
        ? `${crypto.emoji} ${crypto.code}`
        : updatedOrder.crypto || 'N/A';
      const txTypeText = updatedOrder.txType === 'BUY' ? '🟢 BUY' : '🔴 SELL';
      const fiat = updatedOrder.fiat || 'USD';
      const cryptoAmt =
        updatedOrder.cryptoAmount != null
          ? updatedOrder.cryptoAmount.toFixed(6)
          : '0';

      const userMessage = `
✅ <b>YOUR ORDER HAS BEEN APPROVED!</b>
━━━━━━━━━━━━━━━━━━━━

🔖 Order: <code>${orderCode}</code>
⏰ Time: ${formatTimestamp(new Date())}

📋 <b>Transaction details:</b>
├ 💱 Type: ${txTypeText}
├ 💰 Crypto: ${cryptoDisplay}
├ 🪙 Amount: ${cryptoAmt} ${updatedOrder.crypto || ''}
└ 💵 Total: ${formatCurrency(updatedOrder.totalFiat || 0, fiat)} ${fiat}

━━━━━━━━━━━━━━━━━━━━
✨ Admin will contact you to complete the transaction.

Thank you for using our service! 🙏
      `;

      await ctx.api.sendMessage(updatedOrder.userId, userMessage, {
        parse_mode: 'HTML',
      });

      console.log(
        `✅ Order ${orderCode} approved by ${adminName}, user notified`,
      );
    } catch (error) {
      console.error(
        `⚠️ Could not notify user ${updatedOrder.userId}:`,
        error.message,
      );
    }

    // Notify referrer when CMS returns referral + commission data
    const referrerId =
      updatedOrder?.referrerInfo?.userId || updatedOrder?.referrerId;
    const commissionInfo = updatedOrder?.commissionInfo || null;

    if (referrerId && commissionInfo) {
      try {
        const feeAmount = Number(commissionInfo.orderFeeAmount || 0);
        const commissionPercent = Number(commissionInfo.commissionPercent || 0);
        const commissionAmount = Number(commissionInfo.commissionAmount || 0);
        const commissionCurrency = commissionInfo.currency || 'USD';
        const referredName = getPreferredTelegramDisplayName({
          firstName: updatedOrder?.firstName || updatedOrder?.first_name,
          lastName: updatedOrder?.lastName || updatedOrder?.last_name,
          username:
            updatedOrder?.username ||
            updatedOrder?.customerUsername ||
            updatedOrder?.referredUsername ||
            updatedOrder?.commissionInfo?.referredUsername,
          userId: updatedOrder?.userId,
        });
        const referrerDisplayName = getPreferredTelegramDisplayName({
          firstName:
            updatedOrder?.referrerInfo?.firstName ||
            updatedOrder?.referrerInfo?.first_name,
          lastName:
            updatedOrder?.referrerInfo?.lastName ||
            updatedOrder?.referrerInfo?.last_name,
          username:
            updatedOrder?.referrerInfo?.username ||
            updatedOrder?.referrerUsername ||
            updatedOrder?.commissionInfo?.referrerUsername,
          userId: referrerId,
        });

        const commissionMsg = `
💰 <b>REFERRAL COMMISSION</b>
━━━━━━━━━━━━━━━━━━━━

🔖 Order: <code>${orderCode}</code>
👤 Customer: ${referredName}
👤 Referrer: ${referrerDisplayName}

💵 Order fee: ${feeAmount.toFixed(2)} ${commissionCurrency}
📊 Commission rate: ${commissionPercent}%
✅ <b>Your commission: ${commissionAmount.toFixed(2)} ${commissionCurrency}</b>

━━━━━━━━━━━━━━━━━━━━
The order you referred has been processed.
Admin will contact you and pay your commission after completion.

💡 If you don't receive a response after a long time, please contact support:
• Telegram: @GlobalCryptosOfficial
• WhatsApp: +1(657)7721367

📱 Join our support group:
https://t.me/+r4NRlOIOf10xMmM1

🌍 Information Channels:
🇬🇧 English: https://t.me/GlobalCryptosTrade
🇯🇵 Japanese: https://t.me/GlobalCryptosTradeJapan

Thank you for using our service! 🙏
          `;

        await ctx.api.sendMessage(referrerId, commissionMsg, {
          parse_mode: 'HTML',
        });

        console.log(
          `💰 Commission ${commissionAmount.toFixed(2)} ${commissionCurrency} → user ${referrerId} for order ${orderCode}`,
        );
      } catch (commErr) {
        // Non-fatal: order already approved, only commission notification failed
        console.error(
          `⚠️ Failed to notify referrer for order ${orderCode}:`,
          commErr.message,
        );
      }
    }
  } catch (error) {
    console.error('❌ Error approving order:', error);
    await ctx.answerCallbackQuery('❌ Lỗi khi duyệt đơn hàng!');
  }
});

/**
 * Handle Admin Reject Order
 */
adminComposer.callbackQuery(/^admin:reject:(.+)$/, async (ctx) => {
  const orderCode = ctx.match[1];
  const adminId = ctx.from?.id;
  const adminName = ctx.from?.first_name || 'Admin';

  // Check if user is admin (by ADMIN_IDS or member of admin group)
  if (!isAdmin(adminId) && !isAdminGroup(ctx)) {
    await ctx.answerCallbackQuery(
      '⛔️ Bạn không có quyền thực hiện thao tác này!',
    );
    return;
  }

  try {
    // Get order (CMS first, fallback local on 401)
    const order = await getOrderByCodeForRead(orderCode);

    if (!order) {
      await ctx.answerCallbackQuery('❌ Không tìm thấy đơn hàng!');
      return;
    }

    // Check if already processed
    if (order.status !== 'PENDING') {
      await ctx.answerCallbackQuery(
        `⚠️ Đơn hàng đã được xử lý (${order.status})`,
      );
      return;
    }

    // Update order status via CMS API only
    const patchResult = await updateOrderStatusInCms(
      String(order._id),
      'CANCELLED',
    );
    const updatedOrder = patchResult?.data || {
      ...order,
      status: 'CANCELLED',
    };

    // Build full order detail — safe fallbacks
    const updatedMessage = buildFullOrderMessage(updatedOrder, orderCode, {
      statusEmoji: '❌',
      statusText: 'REJECTED',
      headerTitle: '❌ <b>ORDER REJECTED</b>',
      footerNote: `❌ Order was rejected by <b>${adminName}</b>`,
    });

    await ctx.editMessageText(updatedMessage, { parse_mode: 'HTML' });
    await ctx.answerCallbackQuery('❌ Order rejected!');

    // Notify user
    try {
      const userMessage = `
    ❌ <b>YOUR ORDER HAS BEEN REJECTED</b>
━━━━━━━━━━━━━━━━━━━━

    🔖 Order: <code>${orderCode}</code>
    ⏰ Time: ${formatTimestamp(new Date())}

    📋 Your order has been rejected by admin.

    💬 If you have questions, please contact support.

    Tap the <b>New Order</b> button in the main menu or use /start
      `;

      await ctx.api.sendMessage(updatedOrder.userId, userMessage, {
        parse_mode: 'HTML',
      });

      console.log(
        `❌ Order ${orderCode} rejected by ${adminName}, user notified`,
      );
    } catch (error) {
      console.error(
        `⚠️ Could not notify user ${updatedOrder.userId}:`,
        error.message,
      );
    }
  } catch (error) {
    console.error('❌ Error rejecting order:', error);
    await ctx.answerCallbackQuery('❌ Lỗi khi hủy đơn hàng!');
  }
});

/**
 * Prompt admin to input order code for detail lookup
 */
adminComposer.callbackQuery('admin:order_detail_prompt', async (ctx) => {
  const adminId = ctx.from?.id;
  if (!isAdmin(adminId) && !isAdminGroup(ctx)) {
    await ctx.answerCallbackQuery('⛔️ You are not allowed to do this.');
    return;
  }

  await ctx.answerCallbackQuery();
  ctx.session.step = 'AWAITING_ADMIN_ORDER_CODE_FOR_DETAIL';
  ctx.session.adminOrderDetailRequesterId = adminId;
  ctx.session.adminOrderDetailRequestChatId = ctx.chat?.id || null;

  const promptText =
    '📝 <b>Enter order code to view details</b>\n\n📋 Format:\n• <code>#OTC-58ECCE1B</code>\n\n✏️ Please type the order code below.\n\n💡 In admin groups, please <b>reply directly to this message</b>.\n💡 If your group has privacy mode enabled, use: <code>/find_order #OTC-58ECCE1B</code>';

  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    reply_markup: {
      force_reply: true,
      input_field_placeholder: '#OTC-58ECCE1B',
    },
  });
});

/**
 * Admin inline menu callbacks
 */
adminComposer.callbackQuery(
  /^admin:menu:(pending|stats|dashboard)$/,
  async (ctx) => {
    const action = ctx.match[1];
    const adminId = ctx.from?.id;

    if (!isAdmin(adminId) && !isAdminGroup(ctx)) {
      await ctx.answerCallbackQuery('⛔️ You are not allowed to do this.');
      return;
    }

    try {
      await ctx.answerCallbackQuery();

      if (action === 'pending') {
        await handleAdminPending(ctx);
        return;
      }

      if (action === 'stats') {
        await handleAdminStats(ctx);
        return;
      }

      await handleAdminDashboard(ctx);
    } catch (err) {
      console.error('❌ Error in admin menu callback:', err);
      await ctx.answerCallbackQuery('❌ Failed to execute action.');
    }
  },
);

/**
 * Handle admin waiting state for order detail code input
 */
adminComposer.on('message:text', async (ctx, next) => {
  if (ctx.session?.step !== 'AWAITING_ADMIN_ORDER_CODE_FOR_DETAIL') {
    return next();
  }

  const adminId = ctx.from?.id;
  const requesterId = Number(ctx.session?.adminOrderDetailRequesterId || 0);
  const isRequester = Number(adminId || 0) === requesterId;
  const canUseAdminFlow = isAdmin(adminId) || isAdminGroup(ctx) || isRequester;

  if (!canUseAdminFlow) {
    await ctx.reply('⛔️ You are not allowed to do this command.');
    ctx.session.step = 'IDLE';
    delete ctx.session.adminOrderDetailRequesterId;
    delete ctx.session.adminOrderDetailRequestChatId;
    return;
  }

  const userInput = ctx.message?.text || '';

  try {
    await replyAdminOrderDetail(ctx, userInput);
  } catch (err) {
    console.error('❌ Error while resolving admin order detail:', err);
    await ctx.reply('❌ Failed to find order. Please try again later.');
  } finally {
    ctx.session.step = 'IDLE';
    delete ctx.session.adminOrderDetailRequesterId;
    delete ctx.session.adminOrderDetailRequestChatId;
  }
});

// ========================================
// SHARED HELPER: Build full order detail message
// ========================================

/**
 * Build a complete order detail message (used by approve/reject callbacks and /find_order)
 * @param {Object} order - Order document from MongoDB
 * @param {string} orderCode - Order code string
 * @param {Object} opts - Display options
 * @param {string} opts.statusEmoji - Status emoji (🟡/✅/❌)
 * @param {string} opts.statusText - Status text (CHỜ DUYỆT/ĐÃ DUYỆT/ĐÃ HỦY)
 * @param {string} opts.headerTitle - Title line for the message header
 * @param {string} [opts.footerNote] - Optional footer note
 * @returns {string} Formatted HTML message
 */
function buildFullOrderMessage(order, orderCode, opts) {
  const country = findCountryByCode(order.country);
  const crypto = getCryptoByCode(order.crypto);
  const location = order.location
    ? getLocationByCode(order.country, order.location)
    : null;

  const flagByCode = getFlagEmojiFromCountryCode(order.country);
  const countryName =
    country?.nameEn ||
    country?.name ||
    order.countryNameEn ||
    order.countryName ||
    order.country ||
    'N/A';
  const countryDisplay =
    `${flagByCode ? `${flagByCode} ` : ''}${countryName}`.trim();
  const locationDisplay = location ? location.name : order.location || '—';
  const cryptoDisplay = crypto
    ? `${crypto.emoji} ${crypto.code}`
    : order.crypto || 'N/A';
  const txTypeText = order.txType === 'BUY' ? '🟢 BUY' : '🔴 SELL';
  const paymentText =
    order.paymentMethod === 'BANK' ? '🏦 Bank Transfer' : '💵 Cash';
  const fiat = order.fiat || 'USD';
  const cryptoAmt =
    order.cryptoAmount != null ? order.cryptoAmount.toFixed(6) : '0';
  const customerName = getPreferredTelegramDisplayName({
    firstName: order.firstName || order.first_name,
    lastName: order.lastName || order.last_name,
    username: order.username,
    userId: order.userId,
  });
  const customerUsername = order.username ? `@${order.username}` : 'N/A';

  const referrerId = order?.referrerInfo?.userId || order?.referrerId || null;
  const referrerPreferredName = getPreferredTelegramDisplayName({
    firstName:
      order?.referrerInfo?.firstName || order?.referrerInfo?.first_name,
    lastName: order?.referrerInfo?.lastName || order?.referrerInfo?.last_name,
    username:
      order?.referrerInfo?.username ||
      order?.referrerUsername ||
      order?.commissionInfo?.referrerUsername,
    userId: referrerId,
  });
  const referralCode =
    order?.referrerInfo?.referralCode || order?.referralCode || 'N/A';
  const commission = order?.commissionInfo || null;

  const referrerBlock = referrerId
    ? `

<b>🤝 REFERRER:</b>
├ Username: ${referrerPreferredName}
├ User ID: <code>${referrerId}</code>
├ Referral Code: <code>${referralCode}</code>
└ Chat: <a href="tg://user?id=${referrerId}">Click to chat</a>`
    : '';

  const commissionBlock = commission
    ? `

<b>💸 REFERRAL COMMISSION:</b>
├ Order Fee: ${Number(commission.orderFeeAmount || 0).toFixed(2)} ${commission.currency || 'USD'}
├ Rate: ${Number(commission.commissionPercent || 0)}%
├ Amount: <b>${Number(commission.commissionAmount || 0).toFixed(2)} ${commission.currency || 'USD'}</b>
└ Status: ${commission.status || 'PENDING'}`
    : '';

  // Build receiving/payment info
  let receivingInfo = '';
  if (order.paymentMethod === 'BANK') {
    if (order.txType === 'BUY') {
      receivingInfo = `
<b>🔗 RECEIVING WALLET:</b>
├ Network: ${order.network || 'N/A'}
└ Address: <code>${order.walletAddress || 'N/A'}</code>`;
    } else {
      receivingInfo = `
<b>🏦 BANK DETAILS:</b>
├ Bank: ${order.bankInfo?.bankName || 'N/A'}
├ Account Number: <code>${order.bankInfo?.accountNumber || 'N/A'}</code>
└ Account Holder: ${order.bankInfo?.accountHolder || 'N/A'}`;
    }
  } else if (order.paymentMethod === 'CASH') {
    receivingInfo = `
<b>📞 CASH CONTACT INFO:</b>
├ Contact: ${order.contactInfo?.contact || 'N/A'}
└ Deposit Code: <code>${order.depositCode || 'N/A'}</code>`;
  }

  // Build BUY/SELL specific calculation details
  let txDetails = '';
  if (order.txType === 'BUY') {
    txDetails = `
<b>💹 PAYMENT DETAILS:</b>
├ 📈 Rate: 1 ${order.crypto || '?'} = ${formatRate(order.exchangeRate || 0)} ${fiat}
├ 💰 Customer Pays: ${formatCurrency(order.amount || 0, fiat)} ${fiat}
├ 📊 Fee (${order.feePercent || 0}%): ${formatCurrency(order.feeAmount || 0, fiat)} ${fiat}
└ 🪙 <b>Receive: ${cryptoAmt} ${order.crypto || ''}</b>`;
  } else {
    txDetails = `
<b>💹 PAYMENT DETAILS:</b>
├ 📈 Rate: 1 ${order.crypto || '?'} = ${formatRate(order.exchangeRate || 0)} ${fiat}
├ 🪙 Customer Sells: ${cryptoAmt} ${order.crypto || ''}
├ 📊 Fee (${order.feePercent || 0}%): ${formatCurrency(order.feeAmount || 0, fiat)} ${fiat}
└ 💵 <b>Receive: ${formatCurrency(order.totalFiat || 0, fiat)} ${fiat}</b>`;
  }

  return `
${opts.headerTitle}
━━━━━━━━━━━━━━━━━━━━━━

🔖 <b>Order Code:</b> <code>${orderCode}</code>
📊 <b>Status:</b> ${opts.statusEmoji} ${opts.statusText}
⏰ <b>Time:</b> ${formatTimestamp(order.submittedAt || order.createdAt)}

<b>👤 CUSTOMER:</b>
├ Name: ${customerName}
├ Username: ${customerUsername}
├ User ID: <code>${order.userId}</code>
└ Chat: <a href="tg://user?id=${order.userId}">Click to chat</a>

<b>📊 TRANSACTION:</b>
├ 📍 Country: ${countryDisplay}
├ 📍 City: ${locationDisplay}
├ 💱 Type: ${txTypeText}
├ 💰 Crypto: ${cryptoDisplay}
├ 💵 Fiat: ${fiat}
└ 💳 Payment: ${paymentText}
${txDetails}
${receivingInfo}
${referrerBlock}
${commissionBlock}

━━━━━━━━━━━━━━━━━━━━━━
${opts.footerNote || ''}
  `;
}

// ========================================
// ADMIN COMMAND: /admin_stats
// ========================================

/**
 * Get statistics for admin dashboard
 * Shows ONLY orders from the last 24 hours (pending + completed + cancelled)
 */
async function handleAdminStats(ctx) {
  const userId = ctx.from?.id;

  // Check admin permission (by ADMIN_IDS or member of admin group)
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    await ctx.reply('⛔️ You are not allowed to use this command.');
    return;
  }

  try {
    const statsResult = await getOrderStatsFromCms();
    const stats24h = statsResult?.data?.last24h || {};

    const total = Number(stats24h.total || 0);
    const pending = Number(stats24h.pending || 0);
    const completed = Number(stats24h.completed || 0);
    const cancelled = Number(stats24h.cancelled || 0);
    const totalValue = Number(stats24h.totalValue || 0);
    const profit = Number(stats24h.profit || 0);
    const totalCustomers = Number(stats24h.totalCustomers || 0);

    const statsMessage = `
  📊 <b>LAST 24 HOURS STATS</b>
━━━━━━━━━━━━━━━━━━━━━━

  📋 <b>Orders (24h):</b>
  ├ 📦 Total Orders: <b>${total}</b>
  ├ 🟡 Pending: <b>${pending}</b>
  ├ ✅ Completed: <b>${completed}</b>
  └ ❌ Cancelled: <b>${cancelled}</b>

  💰 <b>Total Value (24h):</b>
└ <b>${formatCurrency(totalValue, 'USD')} USD</b>

  💵 <b>Profit/Fee (24h):</b>
└ <b>${formatCurrency(profit, 'USD')} USD</b>

  👥 <b>Total Customers (24h):</b>
└ <b>${totalCustomers}</b>

━━━━━━━━━━━━━━━━━━━━━━
  💡 <i>View all pending orders:</i> /admin_pending
  💡 <i>Find order:</i> <code>/find_order order_code</code>
    `;

    await ctx.reply(statsMessage, { parse_mode: 'HTML' });
  } catch (error) {
    console.error('❌ Error getting admin stats:', error);
    await ctx.reply('❌ Failed to get stats. Please try again later.');
  }
}

// ========================================
// ADMIN COMMAND: /admin_pending
// ========================================

/**
 * Show ALL pending orders across all dates
 */
async function handleAdminPending(ctx) {
  const userId = ctx.from?.id;

  // Check admin permission (by ADMIN_IDS or member of admin group)
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    await ctx.reply('⛔️ You are not allowed to use this command.');
    return;
  }

  try {
    // Get ALL pending orders from CMS API (paginate until all pages are loaded)
    const allPendingOrders = [];
    let page = 1;
    let totalPages = 1;

    do {
      const result = await getOrdersFromCms({
        status: 'PENDING',
        page,
        limit: 100,
        sort: '-createdAt',
      });

      const data = result?.data || {};
      const results = data?.results || [];
      totalPages = Number(data?.totalPages || 1);

      allPendingOrders.push(...results);
      page += 1;
    } while (page <= totalPages);

    if (allPendingOrders.length === 0) {
      await ctx.reply(
        '✅ <b>No pending orders found.</b>\n\n🎉 All orders have been processed.',
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().text(
            '🔎 Order Detail',
            'admin:order_detail_prompt',
          ),
        },
      );
      return;
    }

    // Group orders by date
    const ordersByDate = {};
    allPendingOrders.forEach((order) => {
      const date = new Date(order.createdAt || order.submittedAt);
      const dateKey = date.toLocaleDateString('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      if (!ordersByDate[dateKey]) {
        ordersByDate[dateKey] = [];
      }
      ordersByDate[dateKey].push(order);
    });

    // Build message
    let listText = '';
    let globalIndex = 1;

    for (const [dateKey, orders] of Object.entries(ordersByDate)) {
      listText += `\n📅 <b>${dateKey}</b> (${orders.length} orders)\n`;
      listText += '─────────────────────\n';

      for (const order of orders) {
        const crypto = getCryptoByCode(order.crypto);
        const country = findCountryByCode(order.country);
        const txType = order.txType === 'BUY' ? '🟢 BUY' : '🔴 SELL';
        const emoji = crypto?.emoji || '💰';
        const fiat = order.fiat || 'USD';
        const flag = country?.flag || '🌍';
        const customerName = order.username
          ? `@${order.username}`
          : order.firstName || `ID:${order.userId}`;
        const time = new Date(
          order.createdAt || order.submittedAt,
        ).toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          minute: '2-digit',
        });

        listText += `${globalIndex}. <code>${order.orderCode}</code>\n`;
        listText += `   ${txType} ${emoji} ${order.crypto || '?'} — ${formatCurrency(order.totalFiat || 0, fiat)} ${fiat}\n`;
        listText += `   ${flag} ${country?.nameEn || order.country || '?'} — ${customerName} — ⏰ ${time}\n`;
        globalIndex++;
      }
    }

    const message = `
  🟡 <b>ALL PENDING ORDERS</b>
━━━━━━━━━━━━━━━━━━━━━━

  📦 <b>Total:</b> ${allPendingOrders.length} pending orders
${listText}
━━━━━━━━━━━━━━━━━━━━━━
  💡 <i>Use:</i> <code>/find_order order_code</code> <i>to view details and approve/reject</i>
    `;

    await ctx.reply(message, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text(
        '🔎 Order Detail',
        'admin:order_detail_prompt',
      ),
    });
  } catch (error) {
    console.error('❌ Error getting pending orders:', error);
    await ctx.reply(
      '❌ Failed to load pending orders. Please try again later.',
    );
  }
}

// ========================================
// ADMIN COMMAND: /find_order <orderCode>
// ========================================

/**
 * Find order by code (Admin only)
 * Shows full order details with safe fallbacks for all fields
 */
async function handleFindOrder(ctx) {
  const userId = ctx.from?.id;

  // Check admin permission (by ADMIN_IDS or member of admin group)
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    await ctx.reply('⛔️ You are not allowed to use this command.');
    return;
  }

  // Get order code from command
  const commandText = ctx.message?.text || '';
  const orderCode = parseFindOrderCodeArg(commandText);

  if (!orderCode) {
    await ctx.reply(
      '❌ Please provide an order code.\n\n<i>Example:</i> <code>/find_order #OTC-58ECCE1B</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  try {
    await replyAdminOrderDetail(ctx, orderCode);
  } catch (error) {
    console.error('❌ Error finding order:', error);
    await ctx.reply('❌ Failed to find order. Please try again later.');
  }
}

/**
 * Admin menu command
 * Allows admins to trigger admin tools via buttons
 */
async function handleAdminMenu(ctx) {
  const userId = ctx.from?.id;

  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    await ctx.reply('⛔️ You are not allowed to use this command.');
    return;
  }

  const menuMessage = `
🛠️ <b>ADMIN MENU</b>
━━━━━━━━━━━━━━━━━━━━━━

Choose an action:
• View all pending orders
• Find order detail by code
• Show last 24h stats
• Show admin dashboard
• Show user stats

💡 You can still use commands directly:
<code>/admin_pending</code>
<code>/find_order #OTC-58ECCE1B</code>
<code>/admin_stats</code>
<code>/admin_dashboard</code>
  `;

  await ctx.reply(menuMessage, {
    parse_mode: 'HTML',
    reply_markup: getAdminMenuKeyboard(),
  });
}

/**
 * Handle /admin_rates command
 * Shows current CoinGecko prices, countries, cities, and fee schedule
 */
async function handleAdminDashboard(ctx) {
  const userId = ctx.from?.id;
  // Check admin permission (by ADMIN_IDS or member of admin group)
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    return ctx.reply('⛔️ You are not allowed to use this command.');
  }

  try {
    // ── 1. CoinGecko Crypto Prices ──
    let priceSection = '';
    try {
      const prices = await getAllCryptoPrices();
      priceSection += '💰 <b>Giá CoinGecko hiện tại (USD)</b>\n';
      priceSection += '─────────────────────────\n';
      for (const crypto of CRYPTOS) {
        const price = prices[crypto.code];
        if (price !== undefined && price !== null) {
          priceSection += `${crypto.emoji} <b>${crypto.code}</b>: $${formatRate(price)}\n`;
        } else {
          priceSection += `${crypto.emoji} <b>${crypto.code}</b>: ⚠️ Không có dữ liệu\n`;
        }
      }
    } catch (err) {
      priceSection += '💰 <b>Giá CoinGecko</b>: ⚠️ Không thể lấy dữ liệu\n';
    }

    // ── 2. Fee Rules Summary ──
    let feeSection = '\n📊 <b>Bảng phí mặc định</b>\n';
    feeSection += '─────────────────────────\n';
    feeSection += `🔹 Mặc định: MUA ${FEE_RULES.default.BUY}% | BÁN ${FEE_RULES.default.SELL}%\n`;

    if (Object.keys(FEE_RULES.country).length > 0) {
      feeSection += '\n🌍 <b>Phí theo quốc gia:</b>\n';
      for (const [code, fees] of Object.entries(FEE_RULES.country)) {
        const country = findCountryByCode(code);
        const flagEmoji = getFlagEmojiFromCountryCode(code);
        const name = country ? `${flagEmoji} ${country.nameEn}` : code;
        feeSection += `  ${name}: MUA ${fees.BUY}% | BÁN ${fees.SELL}%\n`;
      }
    }

    if (Object.keys(FEE_RULES.city).length > 0) {
      feeSection += '\n🏙️ <b>Phí theo thành phố:</b>\n';
      for (const [key, fees] of Object.entries(FEE_RULES.city)) {
        const [countryCode, locationCode] = key.split(':');
        const country = findCountryByCode(countryCode);
        const location = country?.locations?.find(
          (l) => l.code === locationCode,
        );
        const flagEmoji = getFlagEmojiFromCountryCode(countryCode);
        const label = location
          ? `${flagEmoji} ${location.name} (${countryCode})`
          : key;
        feeSection += `  ${label}: MUA ${fees.BUY}% | BÁN ${fees.SELL}%\n`;
      }
    }

    // ── 3. Countries & Cities Detail ──
    let countrySection = '\n🗺️ <b>Danh sách quốc gia & thành phố</b>\n';
    countrySection += '─────────────────────────\n';

    for (const country of COUNTRIES) {
      const countryFee = getFeePercent(country.code, null);
      const flagEmoji = getFlagEmojiFromCountryCode(country.code);
      countrySection += `\n${flagEmoji} <b>${country.nameEn}</b> (${country.code})`;
      countrySection += ` — ${country.fiatSymbol} ${country.fiat}`;
      countrySection += `\n   Hạn mức: $${formatCurrency(country.minAmount)} – $${formatCurrency(country.maxAmount)}`;
      countrySection += `\n   Phí chung: MUA ${countryFee.BUY}% | BÁN ${countryFee.SELL}%`;
      countrySection += '\n   Thành phố:';

      if (country.locations && country.locations.length > 0) {
        for (const loc of country.locations) {
          const cityFee = getFeePercent(country.code, loc.code);
          const isOverride =
            cityFee.BUY !== countryFee.BUY || cityFee.SELL !== countryFee.SELL;
          const overrideTag = isOverride ? ' ⚡' : '';
          countrySection += `\n     • ${loc.name} (${loc.code}): MUA ${cityFee.BUY}% | BÁN ${cityFee.SELL}%${overrideTag}`;
        }
      } else {
        countrySection += '\n     (không có thành phố)';
      }
      countrySection += '\n';
    }

    // ── 4. Crypto Networks ──
    let cryptoSection = '\n🪙 <b>Crypto & Mạng hỗ trợ</b>\n';
    cryptoSection += '─────────────────────────\n';
    for (const crypto of CRYPTOS) {
      const networks = crypto.networks.map((n) => n.name).join(', ');
      cryptoSection += `${crypto.emoji} <b>${crypto.code}</b>: ${networks}\n`;
    }

    // ── Combine all ──
    const header =
      '📋 <b>BẢNG TỔNG KÊ HỆ THỐNG</b>\n═══════════════════════════\n\n';
    const footer = '\n⚡ = Phí thành phố khác với phí quốc gia';
    const now = new Date().toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    const timestamp = `\n\n🕒 Cập nhật: ${now}`;

    const fullMessage =
      header +
      priceSection +
      feeSection +
      countrySection +
      cryptoSection +
      footer +
      timestamp;

    await ctx.reply(fullMessage, { parse_mode: 'HTML' });
  } catch (error) {
    console.error('❌ Error in admin_rates:', error);
    await ctx.reply('❌ Lỗi khi lấy thông tin tỷ giá! Vui lòng thử lại sau.');
  }
}

// ========================================
// ADMIN COMMAND: /admin_user
// ========================================

/**
 * Handle /admin_user command
 * Show Statistics button if user is admin
 */
async function handleAdminUserCommand(ctx) {
  const userId = ctx.from?.id;

  // Check admin permission (by ADMIN_IDS or member of admin group)
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    // If normal user, ignore or send nothing to hide the feature
    return;
  }

  const keyboard = new InlineKeyboard()
    .text('📊 Statistics', 'admin:userstats');

  await ctx.reply('👤 <b>User Management</b>\n\nClick the button below to view user statistics.', {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

/**
 * Handle admin:userstats callback
 */
adminComposer.callbackQuery('admin:userstats', async (ctx) => {
  const userId = ctx.from?.id;

  // Check admin permission
  if (!isAdmin(userId) && !isAdminGroup(ctx)) {
    await ctx.answerCallbackQuery('⛔️ You are not allowed to do this.');
    return;
  }

  await ctx.answerCallbackQuery('Loading statistics...');

  try {
    const { getUserStats } = require('../services/cmsApi');
    
    // Default to last 30 days for new and active users
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - 30);

    const response = await getUserStats(startDate.toISOString(), endDate.toISOString());
    const stats = response?.data || {};

    const statsMsg = `
📊 <b>USER STATISTICS</b>
━━━━━━━━━━━━━━━━━━━━━━

👥 <b>Total Users:</b> ${stats.total || 0}
✅ <b>Active Users (30d):</b> ${stats.activeUsers || 0}

🆕 <b>New Users:</b>
├ Today: <b>${stats.newUsersToday || 0}</b>
├ This Week: <b>${stats.newUsersThisWeek || 0}</b>
├ This Month: <b>${stats.newUsersThisMonth || 0}</b>
└ Last 30 Days: <b>${stats.newUsers || 0}</b>

━━━━━━━━━━━━━━━━━━━━━━
<i>Last updated: ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })}</i>
    `;

    await ctx.editMessageText(statsMsg, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text('🔄 Refresh', 'admin:userstats'),
    });
  } catch (error) {
    console.error('❌ Error fetching user stats:', error);
    await ctx.reply('❌ Failed to fetch user statistics.');
  }
});

module.exports = {
  adminComposer,
  handleAdminStats,
  handleFindOrder,
  handleAdminDashboard,
  handleAdminPending,
  handleAdminMenu,
  handleAdminUserCommand,
};
