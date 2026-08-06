const { initial } = require('../types');
const { InlineKeyboard } = require('grammy');
const {
  getOrderByCodeFromCms,
  getOrdersFromCms,
  getUserByReferralCode,
  getOrCreateTelegramUser,
  getTelegramUser,
  getReferrerCommissions,
} = require('../services/cmsApi');
const {
  findCountryByCode,
  getCryptoByCode,
  formatCurrency,
  formatRate,
} = require('../config');
const { formatTimestamp } = require('../utils/generator');
const { t } = require('../utils/i18n');

/**
 * Get user language from session, default to 'en'
 * @param {Object} ctx - Context object
 * @returns {string} Language code
 */
function getLang(ctx) {
  return ctx.session?.language === 'ja' ? 'ja' : 'en';
}

function getMainMenuKeyboard(lng, hasOrderCode = false) {
  const startLabel = lng === 'ja' ? '🚀 注文を作成' : '🚀 New Order';
  const ordersLabel = lng === 'ja' ? '📋 注文履歴' : '📋 Orders';
  const referralLabel = lng === 'ja' ? '🔗 紹介' : '🔗 Referral';
  const commissionsLabel = lng === 'ja' ? '💰 手数料' : '💰 Commissions';
  const helpLabel = lng === 'ja' ? '❓ ヘルプ' : '❓ Help';
  const viewOrderLabel = lng === 'ja' ? '📄 注文詳細' : '📄 View Order';

  const keyboard = new InlineKeyboard()
    .text(startLabel, 'main:start_order')
    .row()
    .text(ordersLabel, 'main:order_history')
    .text(referralLabel, 'main:my_ref')
    .row()
    .text(commissionsLabel, 'main:my_commissions')
    .text(helpLabel, 'main:help');

  // Add "View Order" button if there's an order code in session
  if (hasOrderCode) {
    keyboard.row().text(viewOrderLabel, 'order:view_current');
  }

  return keyboard;
}

function getMainMenuKeyboardWithCancel(lng) {
  const kb = getMainMenuKeyboard(lng);
  kb.row().text(lng === 'ja' ? 'キャンセル' : 'Cancel', 'main:cancel');
  return kb;
}

async function showMainMenu(ctx, additionalText = null, appendTitle = true) {
  const lng = getLang(ctx);
  const hasOrderCode = !!ctx.session?.orderCode;
  const title =
    lng === 'ja'
      ? '🌟 メインメニューにようこそ。下のボタンから操作を選択してください。'
      : '🌟 Welcome to the main menu. Tap a button below to choose an action.';

  ctx.session.step = 'IDLE';

  let message;
  if (additionalText) {
    message = appendTitle ? `${additionalText}\n\n${title}` : additionalText;
  } else {
    message = title;
  }

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: getMainMenuKeyboard(lng, hasOrderCode),
  });
}

/**
 * Parse /order command argument robustly
 * Supports: /order, /order <code>, /order@bot <code>
 * @param {string} text
 * @returns {string|null}
 */
function parseOrderCodeArg(text = '') {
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
 * Resolve order code from CMS row/detail with safe fallback
 * @param {Object} order
 * @param {string} lng
 * @returns {string}
 */
function getDisplayOrderCode(order = {}, lng = 'en') {
  return order.orderCode || order.code || 'Not assigned yet';
}

function getStatusDisplay(status, lng = 'en') {
  if (status === 'COMPLETED') {
    return { emoji: '✅', text: 'COMPLETED' };
  }
  if (status === 'CANCELLED') {
    return { emoji: '❌', text: 'CANCELLED' };
  }
  return { emoji: '🟡', text: 'PENDING' };
}

/**
 * Format crypto amount for display (readable, no unnecessary trailing zeros)
 * @param {number|string} amount
 * @returns {string}
 */
function formatCryptoAmount(amount) {
  const value = Number(amount || 0);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(value);
}

/**
 * Convert country code to flag emoji
 * @param {string} code - Country code (e.g., "VN", "US")
 * @returns {string} Flag emoji
 */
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

/**
 * Build country display with safe fallback
 * Uses country code to generate flag emoji instead of URL flag field
 * @param {Object} order
 * @returns {string}
 */
function getCountryDisplay(order = {}) {
  const country = findCountryByCode(order.country);
  if (country) {
    const flagEmoji = getFlagEmojiFromCountryCode(order.country);
    const countryName = country.name || country.nameEn || 'Unknown';
    return `${flagEmoji} ${countryName}`.trim();
  }
  return order.country || 'N/A';
}

/**
 * Build crypto display with safe fallback
 * @param {Object} order
 * @returns {string}
 */
function getCryptoDisplay(order = {}) {
  const crypto = getCryptoByCode(order.crypto);
  if (crypto) return `${crypto.emoji} ${crypto.code}`;
  return order.crypto || 'N/A';
}

/**
 * Fetch customer orders from CMS and include all statuses
 * (because CMS list may default to PENDING when status is omitted)
 * @param {number} userId
 * @param {number} limit
 * @returns {Promise<Array<Object>>}
 */
async function getCustomerRecentOrdersFromCms(userId, limit = 5) {
  const statuses = ['PENDING', 'COMPLETED', 'CANCELLED'];

  const responses = await Promise.allSettled(
    statuses.map((status) =>
      getOrdersFromCms({
        userId,
        status,
        page: 1,
        limit,
        sort: '-createdAt',
      }),
    ),
  );

  const fulfilled = responses.filter((r) => r.status === 'fulfilled');

  if (fulfilled.length === 0) {
    const firstRejected = responses.find((r) => r.status === 'rejected');
    throw firstRejected?.reason || new Error('Failed to fetch orders from CMS');
  }

  const orderMap = new Map();

  fulfilled.forEach((item) => {
    const cmsData = item.value?.data;
    const rows = Array.isArray(cmsData?.results)
      ? cmsData.results
      : Array.isArray(cmsData)
        ? cmsData
        : [];

    rows.forEach((order) => {
      const key = order.orderCode || String(order._id || '');
      if (key && !orderMap.has(key)) {
        orderMap.set(key, order);
      }
    });
  });

  return Array.from(orderMap.values())
    .sort((a, b) => {
      const timeA = new Date(a.submittedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.submittedAt || b.createdAt || 0).getTime();
      return timeB - timeA;
    })
    .slice(0, limit);
}

/**
 * Handler for /start command
 * Resets session and welcomes the user, then starts order flow
 * Supports deep link referral: /start <referralCode>
 */
async function handleStart(ctx) {
  // Import dynamic để tránh circular dependency
  const { startOrderFlow } = require('./order');

  // Always reset session to ensure language selection is shown on /start
  ctx.session = initial();

  // Check deep link referral code (grammY parses /start payload into ctx.match)
  const payload = ctx.match;
  if (payload && typeof payload === 'string' && payload.length >= 6) {
    try {
      const referrerRes = await getUserByReferralCode(payload);
      const referrer = referrerRes?.data;

      if (referrer && referrer.userId !== ctx.from?.id) {
        ctx.session.referralCode = payload;
        ctx.session.referrerId = referrer.userId;
        ctx.session.referrerFirstName = referrer.firstName || null;
        ctx.session.referrerLastName = referrer.lastName || null;
        ctx.session.referrerUsername = referrer.username || null;
        console.log(
          `🔗 Referral: user ${ctx.from?.id} referred by ${referrer.userId} (code: ${payload})`,
        );
      }
    } catch (err) {
      // Invalid/expired referral code — continue normally
      console.warn('⚠️ Invalid referral code:', payload, err.message);
    }
  }

  // Register current user in CMS (get or create)
  try {
    await getOrCreateTelegramUser({
      userId: ctx.from?.id,
      username: ctx.from?.username || null,
      firstName: ctx.from?.first_name || null,
      lastName: ctx.from?.last_name || null,
      referredBy: ctx.session.referrerId || null,
    });
  } catch (err) {
    console.warn('⚠️ Failed to register telegram user:', err.message);
  }

  console.log(`✅ User ${ctx.from?.id} started the bot`);

  // Start the order flow (which will show language selection when needed)
  try {
    const { startOrderFlow } = require('./order');
    await startOrderFlow(ctx);
    return;
  } catch (err) {
    console.warn('⚠️ Failed to start order flow on /start:', err.message);
  }

  // Fallback: show compact main menu
  await showMainMenu(ctx, null, false);
}

/**
 * Handler for /cancel command
 * Cancels the current transaction and resets session
 */
async function handleCancel(ctx) {
  const lng = getLang(ctx);
  const currentStep = ctx.session.step;
  const currentLanguage = ctx.session.language;

  // Reset session to IDLE state but keep language
  ctx.session = initial();
  ctx.session.language = currentLanguage;

  // Just show main menu without cancel message
  await showMainMenu(ctx);

  console.log(
    `🚫 User ${ctx.from?.id} cancelled transaction (was at step: ${currentStep})`,
  );
}

/**
 * Handler for /help command
 * Displays help information to the user
 */
async function handleHelp(ctx) {
  const lng = getLang(ctx);

  const helpMessage = `
${t('help.title', lng)}

${t('help.commands', lng)}
${t('help.cmdStart', lng)}
${t('help.cmdCancel', lng)}
${t('help.cmdHelp', lng)}
${t('help.cmdOrder', lng)}
${t('help.cmdMyRef', lng)}
${t('help.cmdMyRefMenu', lng)}

${t('help.process', lng)}
${t('help.step1', lng)}
${t('help.step2', lng)}
${t('help.step3', lng)}
${t('help.step4', lng)}
${t('help.step5', lng)}
${t('help.step6', lng)}
${t('help.step7', lng)}

${t('help.notes', lng)}
${t('help.note1', lng)}
${t('help.note2', lng)}
${t('help.note3', lng)}

${t('help.support', lng)}
  `;

  // Attach main menu keyboard plus a Cancel button so user can use command or tap
  try {
    await ctx.reply(helpMessage, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: t('common.back', lng), callback_data: 'main:cancel' },
            { text: t('btnMainMenu', lng), callback_data: 'main:cancel' },
          ],
        ],
      },
    });
  } catch (err) {
    // Fallback to plain reply if keyboard fails
    console.warn('⚠️ Failed to attach keyboard to help message:', err.message);
    await ctx.reply(helpMessage, { parse_mode: 'HTML' });
  }
}

/**
 * Handler for /order command
 * Shows user's order history or specific order details
 */
async function handleOrder(ctx) {
  const lng = getLang(ctx);
  const userId = ctx.from?.id;
  const commandText = ctx.message?.text || '';
  const codeArg = parseOrderCodeArg(commandText);

  try {
    // Case 1: /order <orderCode> - Show specific order
    if (codeArg) {
      const orderCode = normalizeOrderCode(codeArg);
      const cmsResult = await getOrderByCodeFromCms(orderCode);
      const order = cmsResult?.data || null;

      if (!order) {
        const notFoundMsg =
          lng === 'vi'
            ? `❌ Không tìm thấy đơn hàng: <code>${orderCode}</code>\n\n💡 Nhấn nút <b>Orders</b> để xem danh sách đơn gần nhất.`
            : `❌ Order not found: <code>${orderCode}</code>\n\n💡 Tap <b>Orders</b> to view your recent orders.`;
        await ctx.reply(notFoundMsg, { parse_mode: 'HTML' });
        return;
      }

      // Check if order belongs to this user
      if (Number(order.userId) !== Number(userId)) {
        const noAccessMsg =
          lng === 'vi'
            ? '❌ Không tìm thấy đơn hàng phù hợp với tài khoản của bạn.'
            : '❌ No matching order was found for your account.';
        await ctx.reply(noAccessMsg, { parse_mode: 'HTML' });
        return;
      }

      // Build order details
      const countryDisplay = getCountryDisplay(order);
      const cryptoDisplay = getCryptoDisplay(order);
      const txTypeText =
        order.txType === 'BUY'
          ? t('step6.txTypeBuy', lng)
          : t('step6.txTypeSell', lng);
      const fiatCode = order.fiat || 'USD';
      const cryptoCode = order.crypto || 'N/A';
      const paymentText =
        order.paymentMethod === 'BANK'
          ? t('step6.paymentBank', lng)
          : t('step6.paymentCash', lng);

      const { emoji: statusEmoji, text: statusText } = getStatusDisplay(
        order.status,
        lng,
      );

      // Build payment details
      let paymentDetails = '';

      if (order.paymentMethod === 'BANK') {
        if (order.txType === 'BUY') {
          paymentDetails = `
${t('step6.walletInfo', lng)}
├ ${t('step6.walletNetwork', lng, { network: order.network })}
└ ${t('step6.walletAddress', lng, { address: order.walletAddress })}`;
        } else {
          paymentDetails = `
${t('step6.bankInfo', lng)}
├ ${t('step6.bankName', lng, { bank: order.bankInfo?.bankName })}
├ ${t('step6.bankAccount', lng, { account: order.bankInfo?.accountNumber })}
└ ${t('step6.bankHolder', lng, { holder: order.bankInfo?.accountHolder })}`;
        }
      } else {
        paymentDetails = `
${t('step6.contactInfo', lng)}
├ ${t('step6.contactValue', lng, { contact: order.contactInfo?.contact })}
└ ${t('step6.depositCodeValue', lng, { code: order.depositCode })}`;
      }

      const orderTitleText =
        lng === 'vi'
          ? '📋 <b>CHI TIẾT ĐƠN HÀNG</b>'
          : '📋 <b>ORDER DETAILS</b>';
      const statusLabel =
        lng === 'vi' ? '📊 <b>Trạng thái:</b>' : '📊 <b>Status:</b>';
      const timeLabel =
        lng === 'vi' ? '⏰ <b>Thời gian:</b>' : '⏰ <b>Time:</b>';

      const txLines =
        order.txType === 'BUY'
          ? `├ ${t('step6.amountPay', lng, {
            amount: formatCurrency(order.amount || 0, fiatCode),
            fiat: fiatCode,
          })}
├ ${t('step6.fee', lng, {
            percent: order.feePercent || 0,
            fee: formatCurrency(order.feeAmount || 0, fiatCode),
            fiat: fiatCode,
          })}
└ ${t('step6.cryptoReceive', lng, {
            crypto: cryptoCode,
            amount: formatCryptoAmount(order.cryptoAmount),
          })}`
          : `├ ${t('step6.cryptoSell', lng, {
            crypto: cryptoCode,
            amount: formatCryptoAmount(order.cryptoAmount),
          })}
├ ${t('step6.fee', lng, {
            percent: order.feePercent || 0,
            fee: formatCurrency(order.feeAmount || 0, fiatCode),
            fiat: fiatCode,
          })}
└ ${t('step6.totalReceive', lng, {
            total: formatCurrency(order.totalFiat || 0, fiatCode),
            fiat: fiatCode,
          })}`;

      const orderMessage = `
${orderTitleText}
━━━━━━━━━━━━━━━━━━━━━━

${t('step6.orderCode', lng, { code: order.orderCode || orderCode })}
${statusLabel} ${statusEmoji} ${statusText}
${timeLabel} ${formatTimestamp(order.submittedAt || order.createdAt)}

${t('step6.txInfo', lng)}
├ ${t('step6.country', lng, { country: countryDisplay })}
├ ${t('step6.txType', lng, { txType: txTypeText })}
├ ${t('step6.crypto', lng, { crypto: cryptoDisplay })}
├ ${t('step6.currency', lng, { fiat: fiatCode })}
└ ${t('step6.paymentMethod', lng, { method: paymentText })}

${t('step6.paymentDetails', lng)}
├ ${t('step6.exchangeRate', lng, {
        crypto: cryptoCode,
        rate: formatRate(order.exchangeRate || 0),
        fiat: fiatCode,
      })}
${txLines}
${paymentDetails}

━━━━━━━━━━━━━━━━━━━━━━
      `;

      await ctx.reply(orderMessage, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: t('common.back', lng), callback_data: 'main:order_history' },
              { text: t('btnMainMenu', lng), callback_data: 'main:cancel' },
            ],
          ],
        },
      });
      return;
    }

    // Case 2: /order - Show last 5 orders
    const orders = await getCustomerRecentOrdersFromCms(userId, 5);

    if (orders.length === 0) {
      await ctx.reply(t('order.noOrders', lng), { parse_mode: 'HTML' });
      return;
    }

    // Build order list
    const historyTitle = t('order.historyTitle', lng);
    let orderList = `${historyTitle}\n━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    orders.forEach((order, index) => {
      const crypto = getCryptoByCode(order.crypto);
      const orderCodeDisplay = getDisplayOrderCode(order, lng);
      const txTypeText =
        order.txType === 'BUY'
          ? t('step6.txTypeBuy', lng)
          : t('step6.txTypeSell', lng);
      const { emoji: statusEmoji, text: statusText } = getStatusDisplay(
        order.status,
        lng,
      );

      const cryptoDisplay = crypto
        ? `${crypto.emoji} ${order.crypto}`
        : order.crypto || 'N/A';
      const fiatCode = order.fiat || 'USD';

      orderList += `${index + 1}. ${statusEmoji} ${t('order.orderLabel', lng)} <code>${orderCodeDisplay}</code>\n`;
      orderList += `   ├ ${t('order.statusLabel', lng)} ${statusEmoji} ${statusText}\n`;
      orderList += `   ├ ${t('order.typeLabel', lng)} ${txTypeText} ${cryptoDisplay}\n`;
      orderList += `   ├ ${t('order.totalLabel', lng)} ${formatCurrency(order.totalFiat || 0, fiatCode)} ${fiatCode}\n`;
      orderList += `   └ ${t('order.timeLabel', lng)} ${formatTimestamp(order.submittedAt || order.createdAt)}\n\n`;
    });

    orderList += '━━━━━━━━━━━━━━━━━━━━━━\n';
    orderList += t('order.tipViewDetail', lng);

    await ctx.reply(orderList, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: t('order.btnViewDetail', lng), callback_data: 'order:detail_prompt' },
          ],
          [
            { text: t('common.back', lng), callback_data: 'main:cancel' },
            { text: t('btnMainMenu', lng), callback_data: 'main:cancel' },
          ],
        ],
      },
    });
  } catch (error) {
    console.error('❌ Error handling /order command:', error);
    const status = error?.response?.status;
    if (status === 404 && codeArg) {
      const orderCode = normalizeOrderCode(codeArg);
      const notFoundMsg =
        lng === 'vi'
          ? `❌ Không tìm thấy đơn hàng: <code>${orderCode}</code>\n\n💡 Nhấn nút <b>Orders</b> để xem danh sách đơn gần nhất.`
          : `❌ Order not found: <code>${orderCode}</code>\n\n💡 Tap <b>Orders</b> to view your recent orders.`;
      await ctx.reply(notFoundMsg, { parse_mode: 'HTML' });
      return;
    }

    if (status === 401 || status === 403) {
      const authMsg =
        lng === 'vi'
          ? '⚠️ Hệ thống đang bảo trì dữ liệu đơn hàng. Vui lòng thử lại sau ít phút.'
          : '⚠️ Order service is temporarily unavailable. Please try again in a few minutes.';
      await ctx.reply(authMsg);
      return;
    }

    const errorMsg =
      lng === 'vi'
        ? '❌ Lỗi khi lấy thông tin đơn hàng!'
        : '❌ Error fetching order information!';
    await ctx.reply(errorMsg);
  }
}

/**
 * Handler for default messages
 * Handles messages when bot is in IDLE state
 * Skips reply in admin groups
 */
async function handleDefaultMessage(ctx) {
  const lng = getLang(ctx);
  const currentStep = ctx.session.step;
  const chat = ctx.chat;

  // Skip in group chats (both admin and customer groups)
  if (chat.type === 'group' || chat.type === 'supergroup') {
    console.log(
      `ℹ️  Skipping default message handler for group chat ${chat.title} (ID: ${chat.id})`,
    );
    return;
  }

  // Skip in admin groups (they should use admin commands, not user commands)
  if (ctx.adminGroupIds && ctx.adminGroupIds.has(String(chat.id))) {
    console.log(
      `ℹ️  Skipping default message handler for admin group ${chat.title} (ID: ${chat.id})`,
    );
    return;
  }

  // Handle awaiting order code for detail view
  if (currentStep === 'AWAITING_ORDER_CODE_FOR_DETAIL') {
    const userInput = ctx.message?.text || '';
    const orderCode = normalizeOrderCode(userInput);

    if (!orderCode) {
      const invalidMsg =
        lng === 'ja'
          ? '❌ 無効な注文コードです。もう一度入力してください。'
          : '❌ Invalid order code. Please try again.';
      await ctx.reply(invalidMsg, { parse_mode: 'HTML' });
      return;
    }

    try {
      const cmsResult = await getOrderByCodeFromCms(orderCode);
      const order = cmsResult?.data || null;

      if (!order) {
        const notFoundMsg =
          lng === 'ja'
            ? `❌ 注文が見つかりません: <code>${orderCode}</code>`
            : `❌ Order not found: <code>${orderCode}</code>`;
        await ctx.reply(notFoundMsg, { parse_mode: 'HTML' });
        ctx.session.step = 'IDLE';
        return;
      }

      const userId = ctx.from?.id;
      if (Number(order.userId) !== Number(userId)) {
        const noAccessMsg =
          lng === 'ja'
            ? '❌ この注文にアクセスする権限がありません。'
            : '❌ You do not have access to this order.';
        await ctx.reply(noAccessMsg, { parse_mode: 'HTML' });
        ctx.session.step = 'IDLE';
        return;
      }

      // Build order details message (reuse existing logic)
      const countryDisplay = getCountryDisplay(order);
      const cryptoDisplay = getCryptoDisplay(order);
      const txTypeText =
        order.txType === 'BUY'
          ? t('step6.txTypeBuy', lng)
          : t('step6.txTypeSell', lng);
      const fiatCode = order.fiat || 'USD';
      const cryptoCode = order.crypto || 'N/A';
      const paymentText =
        order.paymentMethod === 'BANK'
          ? t('step6.paymentBank', lng)
          : t('step6.paymentCash', lng);

      const { emoji: statusEmoji, text: statusText } = getStatusDisplay(
        order.status,
        lng,
      );

      let paymentDetails = '';
      if (order.paymentMethod === 'BANK') {
        if (order.txType === 'BUY') {
          paymentDetails = `
${t('step6.walletInfo', lng)}
├ ${t('step6.walletNetwork', lng, { network: order.network })}
└ ${t('step6.walletAddress', lng, { address: order.walletAddress })}`;
        } else {
          paymentDetails = `
${t('step6.bankInfo', lng)}
├ ${t('step6.bankName', lng, { bank: order.bankInfo?.bankName })}
├ ${t('step6.bankAccount', lng, { account: order.bankInfo?.accountNumber })}
└ ${t('step6.bankHolder', lng, { holder: order.bankInfo?.accountHolder })}`;
        }
      } else {
        paymentDetails = `
${t('step6.contactInfo', lng)}
├ ${t('step6.contactValue', lng, { contact: order.contactInfo?.contact })}
└ ${t('step6.depositCodeValue', lng, { code: order.depositCode })}`;
      }

      const orderTitleText =
        lng === 'ja' ? '📋 <b>注文詳細</b>' : '📋 <b>ORDER DETAILS</b>';
      const statusLabel =
        lng === 'ja' ? '📊 <b>ステータス:</b>' : '📊 <b>Status:</b>';
      const timeLabel = lng === 'ja' ? '⏰ <b>時間:</b>' : '⏰ <b>Time:</b>';

      const txLines =
        order.txType === 'BUY'
          ? `├ ${t('step6.amountPay', lng, {
            amount: formatCurrency(order.amount || 0, fiatCode),
            fiat: fiatCode,
          })}
├ ${t('step6.fee', lng, {
            percent: order.feePercent || 0,
            fee: formatCurrency(order.feeAmount || 0, fiatCode),
            fiat: fiatCode,
          })}
└ ${t('step6.cryptoReceive', lng, {
            crypto: cryptoCode,
            amount: formatCryptoAmount(order.cryptoAmount),
          })}`
          : `├ ${t('step6.cryptoSell', lng, {
            crypto: cryptoCode,
            amount: formatCryptoAmount(order.cryptoAmount),
          })}
├ ${t('step6.fee', lng, {
            percent: order.feePercent || 0,
            fee: formatCurrency(order.feeAmount || 0, fiatCode),
            fiat: fiatCode,
          })}
└ ${t('step6.totalReceive', lng, {
            total: formatCurrency(order.totalFiat || 0, fiatCode),
            fiat: fiatCode,
          })}`;

      const orderMessage = `
${orderTitleText}
━━━━━━━━━━━━━━━━━━━━━━

${t('step6.orderCode', lng, { code: order.orderCode || orderCode })}
${statusLabel} ${statusEmoji} ${statusText}
${timeLabel} ${formatTimestamp(order.submittedAt || order.createdAt)}

${t('step6.txInfo', lng)}
├ ${t('step6.country', lng, { country: countryDisplay })}
├ ${t('step6.txType', lng, { txType: txTypeText })}
├ ${t('step6.crypto', lng, { crypto: cryptoDisplay })}
├ ${t('step6.currency', lng, { fiat: fiatCode })}
└ ${t('step6.paymentMethod', lng, { method: paymentText })}

${t('step6.paymentDetails', lng)}
├ ${t('step6.exchangeRate', lng, {
        crypto: cryptoCode,
        rate: formatRate(order.exchangeRate || 0),
        fiat: fiatCode,
      })}
${txLines}
${paymentDetails}

━━━━━━━━━━━━━━━━━━━━━━
      `;

      await ctx.reply(orderMessage, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: t('common.back', lng), callback_data: 'main:order_history' },
              { text: t('btnMainMenu', lng), callback_data: 'main:cancel' },
            ],
          ],
        },
      });
      ctx.session.step = 'IDLE';
    } catch (err) {
      console.error('⚠️ Failed to fetch order detail:', err.message);
      const errorMsg =
        lng === 'ja'
          ? '❌ エラーが発生しました。もう一度お試しください。'
          : '❌ Error fetching order. Please try again.';
      await ctx.reply(errorMsg, { parse_mode: 'HTML' });
      ctx.session.step = 'IDLE';
    }
    return;
  }

  if (currentStep === 'IDLE') {
    try {
      await showMainMenu(ctx);
    } catch (error) {
      // Skip error if bot was kicked from the group
      if (
        error?.error_code === 403 &&
        error?.description?.includes('bot was kicked')
      ) {
        console.log('ℹ️  Skipping reply - bot was kicked from the group');
        return;
      }
      throw error; // Re-throw other errors to be caught by bot.catch
    }
  }
}

/**
 * Handler for /myref command
 * Shows referral link, code, commission %, and stats
 */
async function handleMyRef(ctx) {
  const lng = getLang(ctx);
  const userId = ctx.from?.id;
  if (!userId) return;

  try {
    const result = await getTelegramUser(userId);
    const user = normalizeMyRefUser(result);

    if (!user || !user.referralCode) {
      await ctx.reply(t('myref.notRegistered', lng), { parse_mode: 'HTML' });
      return;
    }

    const botUsername = ctx.me?.username || 'Bot';
    const referralLink = `https://t.me/${botUsername}?start=${user.referralCode}`;

    const msg = `
${t('myref.title', lng)}
━━━━━━━━━━━━━━━━━━━━

🔗 ${t('myref.link', lng)}
<a href="${referralLink}">${referralLink}</a>

🔑 ${t('myref.code', lng, { code: user.referralCode })}
📊 ${t('myref.commission', lng, { percent: user.commissionPercent })}

${t('myref.stats', lng)}
├ 👥 ${t('myref.totalReferrals', lng, { count: user.totalOrdersReferredByMe })}
├ 💰 ${t('myref.totalEarned', lng, { amount: (user.totalCommissionEarned || 0).toFixed(2) })}
└ ⏳ ${t('myref.totalPending', lng, { amount: (user.totalCommissionPending || 0).toFixed(2) })}

━━━━━━━━━━━━━━━━━━━━
${t('myref.hint', lng)}
    `;

    await ctx.reply(msg, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: t('myref.btnViewCommissions', lng),
              callback_data: 'refmenu:mycommissions',
            },
          ],
          [
            {
              text: t('common.back', lng),
              callback_data: 'refmenu:myref',
            },
            {
              text: t('btnMainMenu', lng),
              callback_data: 'main:cancel',
            },
          ],
        ],
      },
    });
  } catch (err) {
    console.error('⚠️ Failed to get referral info:', err.message);
    await ctx.reply(t('myref.error', lng), { parse_mode: 'HTML' });
  }
}

/**
 * Handler for /myrefmenu command
 * Shows keyboard shortcuts for /myref and /mycommissions
 */
async function handleMyRefMenu(ctx) {
  const lng = getLang(ctx);

  await ctx.reply(
    `${t('myrefmenu.title', lng)}\n\n${t('myrefmenu.prompt', lng)}`,
    {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: t('myrefmenu.btnMyRef', lng),
              callback_data: 'refmenu:myref',
            },
            {
              text: t('myrefmenu.btnMyCommissions', lng),
              callback_data: 'refmenu:mycommissions',
            },
          ],
        ],
      },
    },
  );
}

/**
 * Normalize /telegram-users response from CMS.
 * Accepts both standard shape ({ success, data }) and legacy ({ data }).
 * @param {Object} result
 * @returns {Object|null}
 */
function normalizeMyRefUser(result) {
  const rawUser = result?.data?.data || result?.data || null;
  if (!rawUser || typeof rawUser !== 'object') return null;

  return {
    userId: rawUser.userId,
    referralCode: rawUser.referralCode,
    commissionPercent: Number(rawUser.commissionPercent || 0),
    totalReferrals: Number(rawUser.totalReferrals || 0),
    totalOrdersReferredByMe: Number(
      rawUser.totalOrdersReferredByMe || rawUser.totalReferrals || 0,
    ),
    totalCommissionEarned: Number(rawUser.totalCommissionEarned || 0),
    totalCommissionPending: Number(rawUser.totalCommissionPending || 0),
  };
}

/**
 * Normalize /referral-commissions response from CMS.
 * Accepts both standard shape ({ success, data }) and legacy ({ data }).
 * @param {Object} result
 * @returns {{results: Array, page: number, totalPages: number, limit: number}}
 */
function normalizeMyCommissionsResponse(result) {
  const payload = result?.data?.data || result?.data || {};
  const results = Array.isArray(payload.results) ? payload.results : [];

  return {
    results,
    page: Number(payload.page || 1),
    totalPages: Number(payload.totalPages || 1),
    limit: Number(payload.limit || 5),
  };
}

/**
 * Build commission list message (shared by command and pagination callback)
 * @param {Array} commissions
 * @param {Object} pagination - {page, totalPages, limit}
 * @param {string|null} statusFilter
 * @param {string} lng
 * @returns {{ text: string, keyboard: Object }}
 */
function buildCommissionListMessage(
  commissions,
  pagination,
  statusFilter,
  lng,
) {
  const statusEmoji = {
    PENDING: '⏳',
    APPROVED: '✅',
    PAID: '💰',
    CANCELLED: '❌',
  };

  let msg = `📋 <b>${t('mycommissions.title', lng)}</b>`;
  if (statusFilter) msg += ` (${statusFilter})`;
  msg += ` <i>${t('mycommissions.page', lng, { page: pagination.page, total: pagination.totalPages })}</i>\n`;
  msg += '━━━━━━━━━━━━━━━━━━━━\n';

  commissions.forEach((c, i) => {
    const num = (pagination.page - 1) * pagination.limit + i + 1;
    const emoji = statusEmoji[c.status] || '❓';
    const orderFeeAmount = Number(c.orderFeeAmount || 0);
    const commissionPercent = Number(c.commissionPercent || 0);
    const commissionAmount = Number(c.commissionAmount || 0);
    msg += `${num}. <code>${c.orderCode}</code>\n`;
    msg += `   💵 ${t('mycommissions.fee', lng, { fee: orderFeeAmount.toFixed(2) })} → `;
    msg += `${commissionPercent}%: <b>$${commissionAmount.toFixed(2)}</b> ${emoji} ${c.status}\n`;
    msg += `   📅 ${new Date(c.createdAt).toLocaleDateString('vi-VN')}\n`;
  });

  msg += '━━━━━━━━━━━━━━━━━━━━';

  // Pagination buttons
  const buttons = [];
  if (pagination.page > 1) {
    buttons.push({
      text: '◀️ ' + t('mycommissions.prev', lng),
      callback_data: `mycomm:${pagination.page - 1}:${statusFilter || ''}`,
    });
  }
  buttons.push({
    text: `📄 ${pagination.page}/${pagination.totalPages}`,
    callback_data: 'noop',
  });
  if (pagination.page < pagination.totalPages) {
    buttons.push({
      text: t('mycommissions.next', lng) + ' ▶️',
      callback_data: `mycomm:${pagination.page + 1}:${statusFilter || ''}`,
    });
  }

  return {
    text: msg,
    keyboard: {
      inline_keyboard: [buttons, [
        { text: t('common.back', lng), callback_data: 'refmenu:myref' },
        { text: t('btnMainMenu', lng), callback_data: 'main:cancel' },
      ]]
    },
  };
}

/**
 * Handler for /mycommissions command
 * Shows detailed commission list with pagination and optional status filter
 * Usage: /mycommissions [pending|approved|paid|cancelled]
 */
async function handleMyCommissions(ctx) {
  const lng = getLang(ctx);
  const userId = ctx.from?.id;
  if (!userId) return;

  // Parse optional status filter from command text
  const commandText = ctx.message?.text || '';
  const args = commandText.split(/\s+/).slice(1).join(' ').trim().toUpperCase();
  const validStatuses = ['PENDING', 'APPROVED', 'PAID', 'CANCELLED'];
  const statusFilter = validStatuses.includes(args) ? args : null;

  try {
    const params = { page: 1, limit: 5 };
    if (statusFilter) params.status = statusFilter;

    const result = await getReferrerCommissions(userId, params);
    const normalized = normalizeMyCommissionsResponse(result);
    const commissions = normalized.results;
    const pagination = {
      page: normalized.page,
      totalPages: normalized.totalPages,
      limit: normalized.limit,
    };

    if (!commissions || commissions.length === 0) {
      const emptyMsg = statusFilter
        ? t('mycommissions.emptyFiltered', lng, { status: statusFilter })
        : t('mycommissions.empty', lng);
      await ctx.reply(emptyMsg, { parse_mode: 'HTML' });
      return;
    }

    const { text, keyboard } = buildCommissionListMessage(
      commissions,
      pagination,
      statusFilter,
      lng,
    );

    await ctx.reply(text, {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });
  } catch (err) {
    console.error('⚠️ Failed to get commissions:', err.message);
    await ctx.reply(t('mycommissions.error', lng), { parse_mode: 'HTML' });
  }
}

module.exports = {
  handleStart,
  handleCancel,
  handleHelp,
  handleOrder,
  handleDefaultMessage,
  handleMyRef,
  handleMyRefMenu,
  handleMyCommissions,
  buildCommissionListMessage,
  showMainMenu,
  getCountryDisplay,
  getCryptoDisplay,
  getStatusDisplay,
  formatCryptoAmount,
};
