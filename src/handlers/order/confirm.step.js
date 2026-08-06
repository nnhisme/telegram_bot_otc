const { InlineKeyboard } = require('grammy');
const {
  config,
  getCountryByCode,
  getCryptoByCode,
  getNetworkByCode,
  getLocationByCode,
  formatCurrency,
  formatRate,
} = require('../../config');
const { formatCryptoAmount } = require('../../utils/calculator');
const { formatTimestamp } = require('../../utils/generator');
const {
  createOrder,
  findCachedCountryByCode,
  getCountries,
} = require('../../services/cmsApi');
const { t } = require('../../utils/i18n');
const {
  getLang,
  getCountryFlag,
  getCountryName,
  getLocationName,
  getSessionCountry,
  getSessionLocation,
  createCancelButton,
} = require('./helpers');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Step 6: Order Confirmation + CMS Submit + Admin Forwarder
 * Shows order summary, posts order to CMS, then sends to admin group
 */

/**
 * Show order confirmation with full summary
 */
async function showOrderConfirmation(ctx) {
  const lng = getLang(ctx);
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const crypto = getCryptoByCode(ctx.session.crypto || '');
  const txType = ctx.session.txType;
  const txTypeText =
    txType === 'BUY' ? t('step6.txTypeBuy', lng) : t('step6.txTypeSell', lng);
  const paymentText =
    ctx.session.paymentMethod === 'BANK'
      ? t('step6.paymentBank', lng)
      : t('step6.paymentCash', lng);

  // Build payment details section
  let paymentDetails = '';

  if (ctx.session.paymentMethod === 'BANK') {
    if (txType === 'BUY') {
      const network = getNetworkByCode(
        ctx.session.crypto || '',
        ctx.session.network || '',
      );
      paymentDetails = `
${t('step6.walletInfo', lng)}
├ ${t('step6.walletNetwork', lng, { network: network?.name || ctx.session.network })}
└ ${t('step6.walletAddress', lng, { address: ctx.session.walletAddress })}`;
    } else {
      paymentDetails = `
${t('step6.bankInfo', lng)}
├ ${t('step6.bankName', lng, { bank: ctx.session.bankInfo?.bankName })}
├ ${t('step6.bankAccount', lng, { account: ctx.session.bankInfo?.accountNumber })}
└ ${t('step6.bankHolder', lng, { holder: ctx.session.bankInfo?.accountHolder })}`;
    }
  } else {
    paymentDetails = `
${t('step6.contactInfo', lng)}
├ ${t('step6.contactValue', lng, { contact: ctx.session.contactInfo?.contact })}
└ ${t('step6.depositCodeValue', lng, { code: ctx.session.orderCode })}
`;
  }

  const keyboard = new InlineKeyboard()
    .text(t('step6.confirmButton', lng), 'order:confirm')
    .row()
    .text(t('step6.editButton', lng), 'order:edit')
    .add(createCancelButton(lng));

  const message = `
${t('step6.title', lng)}
━━━━━━━━━━━━━━━━━━━━

${t('step6.time', lng, { time: formatTimestamp(Date.now()) })}

${t('step6.txInfo', lng)}
├ ${t('step6.country', lng, { country: `${getCountryFlag(country)} ${getCountryName(country, lng)}` })}
├ ${t('step6.location', lng, { location: getLocationName(location, lng) })}
├ ${t('step6.txType', lng, { txType: txTypeText })}
├ ${t('step6.crypto', lng, { crypto: `${crypto?.emoji} ${crypto?.code}` })}
├ ${t('step6.currency', lng, { fiat: ctx.session.fiat })}
└ ${t('step6.paymentMethod', lng, { method: paymentText })}

${t('step6.paymentDetails', lng)}
├ ${t('step6.exchangeRate', lng, {
    crypto: ctx.session.crypto,
    rate: formatRate(ctx.session.exchangeRate || 0),
    fiat: ctx.session.fiat,
  })}
${
  txType === 'BUY'
    ? `├ ${t('step6.amountPay', lng, {
        amount: formatCurrency(ctx.session.amount || 0, ctx.session.fiat || ''),
        fiat: ctx.session.fiat,
      })}
├ ${t('step6.fee', lng, {
        percent: ctx.session.feePercent,
        fee: formatCurrency(ctx.session.feeAmount || 0, ctx.session.fiat || ''),
        fiat: ctx.session.fiat,
      })}
└ ${t('step6.cryptoReceive', lng, {
        crypto: crypto?.code,
        amount: formatCryptoAmount(
          ctx.session.cryptoAmount || 0,
          ctx.session.crypto || 'USDT',
        ),
      })}`
    : `├ ${t('step6.cryptoSell', lng, {
        crypto: crypto?.code,
        amount: formatCryptoAmount(
          ctx.session.cryptoAmount || 0,
          ctx.session.crypto || 'USDT',
        ),
      })}
├ ${t('step6.fiatValue', lng, {
        amount: formatCurrency(ctx.session.amount || 0, ctx.session.fiat || ''),
        fiat: ctx.session.fiat,
      })}
├ ${t('step6.fee', lng, {
        percent: ctx.session.feePercent,
        fee: formatCurrency(ctx.session.feeAmount || 0, ctx.session.fiat || ''),
        fiat: ctx.session.fiat,
      })}
└ ${t('step6.totalReceive', lng, {
        total: formatCurrency(
          ctx.session.totalFiat || 0,
          ctx.session.fiat || '',
        ),
        fiat: ctx.session.fiat,
      })}`
}
${paymentDetails}

━━━━━━━━━━━━━━━━━━━━
${t('step6.confirmWarning', lng)}
  `;

  await ctx.reply(message, {
    parse_mode: 'HTML',
    reply_markup: keyboard,
  });
}

// ========================================
// ADMIN FORWARDER
// ========================================

/**
 * Send order details to Admin Group
 * IMPORTANT: Use English for admin messages
 */
async function resolveAdminGroupId(ctx) {
  const fromSessionField = String(ctx.session?.adminGroupId || '').trim();
  if (fromSessionField) {
    return fromSessionField;
  }

  const fromSession = String(
    ctx.session?.countryData?.adminGroupId || '',
  ).trim();
  if (fromSession) {
    ctx.session.adminGroupId = fromSession;
    return fromSession;
  }

  const countryCode = String(ctx.session?.country || '')
    .trim()
    .toUpperCase();

  if (countryCode) {
    const cachedCountry = findCachedCountryByCode(countryCode);
    const fromCache = String(cachedCountry?.adminGroupId || '').trim();

    if (fromCache) {
      ctx.session.adminGroupId = fromCache;
      ctx.session.countryData = {
        ...(ctx.session.countryData || {}),
        adminGroupId: fromCache,
      };
      return fromCache;
    }

    try {
      const response = await getCountries({
        code: countryCode,
        isActive: true,
        limit: 1,
      });
      const country = response?.data?.results?.[0];
      const fromApi = String(country?.adminGroupId || '').trim();

      if (fromApi) {
        ctx.session.adminGroupId = fromApi;
        ctx.session.countryData = {
          ...(ctx.session.countryData || {}),
          adminGroupId: fromApi,
        };
        return fromApi;
      }
    } catch (error) {
      console.warn(
        '[confirm.step] failed to resolve country adminGroupId from CMS',
        JSON.stringify({
          countryCode,
          message: error?.message,
        }),
      );
    }
  }

  return String(config.ADMIN_GROUP_ID || '').trim();
}

async function sendOrderToAdmin(ctx) {
  const resolvedAdminGroupId = await resolveAdminGroupId(ctx);
  const envAdminGroupId = String(config.ADMIN_GROUP_ID || '').trim();

  // Build retry chain: primary → ENV fallback → all other CMS country groups
  const adminTargetIds = [];
  const seenIds = new Set();

  // 1. Primary: country-specific admin group
  if (resolvedAdminGroupId) {
    adminTargetIds.push(resolvedAdminGroupId);
    seenIds.add(resolvedAdminGroupId);
  }

  // 2. Secondary: ENV fallback
  if (envAdminGroupId && !seenIds.has(envAdminGroupId)) {
    adminTargetIds.push(envAdminGroupId);
    seenIds.add(envAdminGroupId);
  }

  // 3. Tertiary: All other admin groups from CMS countries
  try {
    const countryResponse = await getCountries({ isActive: true, limit: 100 });
    const countries = countryResponse?.data?.results || [];
    const cmsAdminGroups = countries
      .map((c) => String(c.adminGroupId || '').trim())
      .filter((id) => id && !seenIds.has(id));

    adminTargetIds.push(...cmsAdminGroups);
    cmsAdminGroups.forEach((id) => seenIds.add(id));

    if (cmsAdminGroups.length > 0) {
      console.log(
        `[sendOrderToAdmin] Added ${cmsAdminGroups.length} alternative admin groups from CMS:`,
        cmsAdminGroups,
      );
    }
  } catch (error) {
    console.warn(
      '[sendOrderToAdmin] Failed to fetch fallback admin groups from CMS:',
      error.message,
    );
  }

  if (!adminTargetIds.length) {
    console.error(
      '❌ No admin group configured. Missing country adminGroupId, ADMIN_GROUP_ID fallback, and CMS country admin groups.',
    );
    return false;
  }

  const isInaccessibleAdminChatError = (error) => {
    const tgDescription = String(
      error?.response?.description || error?.description || '',
    ).toLowerCase();
    const tgErrorCode = error?.response?.error_code || error?.error_code;

    if (![400, 403].includes(tgErrorCode)) {
      return false;
    }

    return (
      tgDescription.includes('chat not found') ||
      tgDescription.includes('forbidden') ||
      tgDescription.includes('chat write forbidden') ||
      tgDescription.includes('bot was kicked') ||
      tgDescription.includes('have no rights to send a message')
    );
  };

  const adminLng = 'en';
  const country = getSessionCountry(ctx);
  const location = getSessionLocation(ctx);
  const crypto = getCryptoByCode(ctx.session.crypto || '');
  const txType = ctx.session.txType;
  const txTypeText =
    txType === 'BUY'
      ? t('admin.txTypeBuy', adminLng)
      : t('admin.txTypeSell', adminLng);
  const paymentText =
    ctx.session.paymentMethod === 'BANK'
      ? t('admin.paymentBank', adminLng)
      : t('admin.paymentCash', adminLng);

  // Build user info
  const user = ctx.from;
  const userFirstName = escapeHtml(user?.first_name || 'User');
  const userLastName = escapeHtml(user?.last_name || '');
  const userDisplayName = `${userFirstName} ${userLastName}`.trim();
  const userLink = user?.username
    ? `@${escapeHtml(user.username)}`
    : `<a href="tg://user?id=${user?.id}">${userDisplayName}</a>`;

  const referrerId = ctx.session?.referrerId || null;
  const referralCode = ctx.session?.referralCode || null;
  const referrerFirstName = String(ctx.session?.referrerFirstName || '').trim();
  const referrerLastName = String(ctx.session?.referrerLastName || '').trim();
  const referrerUsername = String(ctx.session?.referrerUsername || '').trim();
  const referrerDisplayName =
    `${referrerFirstName} ${referrerLastName}`.trim() ||
    (referrerUsername ? `@${referrerUsername}` : 'N/A');
  const referrerInfoBlock = referrerId
    ? `
🤝 <b>REFERRER INFO</b>
├ Referrer: ${escapeHtml(referrerDisplayName)}
├ Referral Code: <code>${escapeHtml(referralCode || 'N/A')}</code>
├ Referrer ID: <code>${escapeHtml(String(referrerId))}</code>
└ Link: <a href="tg://user?id=${referrerId}">Click to chat</a>
`
    : '';

  const countryDisplay =
    `${getCountryFlag(country)} ${getCountryName(country, 'en')}`.trim();
  const locationDisplay = location ? getLocationName(location, 'en') : 'N/A';
  const networkDisplay =
    getNetworkByCode(ctx.session.crypto || '', ctx.session.network || '')
      ?.name || ctx.session.network;

  // Build payment details
  let paymentDetails = '';

  if (ctx.session.paymentMethod === 'BANK') {
    if (txType === 'BUY') {
      paymentDetails = `
${t('admin.walletInfo', adminLng)}
├ ${t('admin.walletNetwork', adminLng, { network: escapeHtml(networkDisplay || 'N/A') })}
└ ${t('admin.walletAddress', adminLng, { address: escapeHtml(ctx.session.walletAddress || 'N/A') })}`;
    } else {
      paymentDetails = `
${t('admin.bankInfo', adminLng)}
├ ${t('admin.bankName', adminLng, { bank: escapeHtml(ctx.session.bankInfo?.bankName || 'N/A') })}
├ ${t('admin.bankAccount', adminLng, { account: escapeHtml(ctx.session.bankInfo?.accountNumber || 'N/A') })}
└ ${t('admin.bankHolder', adminLng, { holder: escapeHtml(ctx.session.bankInfo?.accountHolder || 'N/A') })}`;
    }
  } else {
    paymentDetails = `
${t('admin.contactInfo', adminLng)}
├ ${t('admin.contactValue', adminLng, { contact: escapeHtml(ctx.session.contactInfo?.contact || 'N/A') })}
└${t('admin.depositCode', adminLng, { code: escapeHtml(ctx.session.orderCode || 'N/A') })}
`;
  }

  const adminMessage = `
${t('admin.newOrder', adminLng)}
━━━━━━━━━━━━━━━━━━━━━━

${t('admin.orderCode', adminLng, { code: ctx.session.orderCode })}
${t('admin.time', adminLng, { time: formatTimestamp(ctx.session.submittedAt || Date.now()) })}
${t('admin.status', adminLng)}

${t('admin.customerInfo', adminLng)}
├ ${t('admin.customerName', adminLng, { name: userDisplayName || 'N/A' })}
├ ${t('admin.customerUsername', adminLng, { username: userLink })}
├ ${t('admin.customerId', adminLng, { id: user?.id })}
└ ${t('admin.customerLink', adminLng, { id: user?.id })}
${referrerInfoBlock}

${t('admin.txDetails', adminLng)}
├ ${t('admin.country', adminLng, { country: escapeHtml(countryDisplay || 'N/A') })}
├ ${t('admin.location', adminLng, { location: escapeHtml(locationDisplay) })}
├ ${t('admin.txType', adminLng, { txType: txTypeText })}
├ ${t('admin.crypto', adminLng, { crypto: `${crypto?.emoji} ${crypto?.code}` })}
├ ${t('admin.currency', adminLng, { fiat: escapeHtml(ctx.session.fiat || 'USD') })}
└ ${t('admin.paymentMethod', adminLng, { method: paymentText })}

${t('admin.paymentDetails', adminLng)}
├ ${t('admin.exchangeRate', adminLng, {
    crypto: ctx.session.crypto,
    rate: formatRate(ctx.session.exchangeRate || 0),
    fiat: escapeHtml(ctx.session.fiat || 'USD'),
  })}
${
  txType === 'BUY'
    ? `├ ${t('admin.amountPay', adminLng, {
        amount: formatCurrency(ctx.session.amount || 0, ctx.session.fiat || ''),
        fiat: escapeHtml(ctx.session.fiat || 'USD'),
      })}
├ ${t('admin.fee', adminLng, {
        percent: ctx.session.feePercent,
        fee: formatCurrency(ctx.session.feeAmount || 0, ctx.session.fiat || ''),
        fiat: escapeHtml(ctx.session.fiat || 'USD'),
      })}
└ ${t('admin.cryptoReceive', adminLng, {
        crypto: crypto?.code,
        amount: formatCryptoAmount(
          ctx.session.cryptoAmount || 0,
          ctx.session.crypto || 'USDT',
        ),
      })}`
    : `├ ${t('admin.cryptoSell', adminLng, {
        crypto: crypto?.code,
        amount: formatCryptoAmount(
          ctx.session.cryptoAmount || 0,
          ctx.session.crypto || 'USDT',
        ),
      })}
├ ${t('admin.fiatValue', adminLng, {
        amount: formatCurrency(ctx.session.amount || 0, ctx.session.fiat || ''),
        fiat: escapeHtml(ctx.session.fiat || 'USD'),
      })}
├ ${t('admin.fee', adminLng, {
        percent: ctx.session.feePercent,
        fee: formatCurrency(ctx.session.feeAmount || 0, ctx.session.fiat || ''),
        fiat: escapeHtml(ctx.session.fiat || 'USD'),
      })}
└ ${t('admin.totalReceive', adminLng, {
        total: formatCurrency(
          ctx.session.totalFiat || 0,
          ctx.session.fiat || '',
        ),
        fiat: escapeHtml(ctx.session.fiat || 'USD'),
      })}`
}
${paymentDetails}

━━━━━━━━━━━━━━━━━━━━━━
${t('admin.actionPrompt', adminLng)}
    `;

  const adminKeyboard = new InlineKeyboard()
    .text(
      t('admin.approveButton', adminLng),
      `admin:approve:${ctx.session.orderCode}`,
    )
    .text(
      t('admin.rejectButton', adminLng),
      `admin:reject:${ctx.session.orderCode}`,
    );

  const fallbackText = [
    '🔔 NEW ORDER',
    `Order: ${ctx.session.orderCode || 'N/A'}`,
    `User ID: ${ctx.from?.id || 'N/A'}`,
    `Country: ${ctx.session.country || 'N/A'}`,
    `City: ${ctx.session.location || 'N/A'}`,
    `Type: ${ctx.session.txType || 'N/A'}`,
    `Crypto: ${ctx.session.crypto || 'N/A'}`,
    `Amount: ${formatCurrency(ctx.session.amount || 0, ctx.session.fiat || '')} ${ctx.session.fiat || 'USD'}`,
  ].join('\n');

  for (let i = 0; i < adminTargetIds.length; i += 1) {
    const currentAdminChatId = adminTargetIds[i];
    const isLastTarget = i === adminTargetIds.length - 1;

    try {
      await ctx.api.sendMessage(currentAdminChatId, adminMessage, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: adminKeyboard,
      });

      const targetType =
        i === 0 ? 'primary' : i === 1 ? 'ENV fallback' : 'alternative CMS';

      if (i > 0) {
        console.warn(
          `⚠️ Earlier admin group(s) failed. Sent order ${ctx.session.orderCode} to ${targetType} (${currentAdminChatId}).`,
        );
      } else {
        console.log(
          `📤 Order ${ctx.session.orderCode} sent to primary admin group (${currentAdminChatId})`,
        );
      }

      return true;
    } catch (error) {
      const tgDescription = error?.response?.description || error?.description;
      const tgErrorCode = error?.response?.error_code || error?.error_code;

      console.error(
        `❌ Failed to send order to admin (chat: ${currentAdminChatId}, attempt ${i + 1}/${adminTargetIds.length})`,
        tgErrorCode || '',
        tgDescription || '',
      );

      if (
        tgErrorCode === 400 &&
        String(tgDescription || '').includes('chat not found')
      ) {
        const looksLikeUserOrChannelId = /^\d+$/.test(currentAdminChatId);
        console.error(
          `  → ADMIN_GROUP_ID invalid or inaccessible: "${currentAdminChatId}"`,
        );
        if (looksLikeUserOrChannelId) {
          console.error(
            '  → Hint: Telegram group/supergroup id usually starts with "-".',
          );
        }
      }

      // If not the last target and this is an inaccessible error, try next group
      if (!isLastTarget && isInaccessibleAdminChatError(error)) {
        console.warn(
          `⚠️ Skipping inaccessible group ${currentAdminChatId}, trying next admin group...`,
        );
        continue;
      }

      // Otherwise, try fallback plain text message on current chat
      try {
        await ctx.api.sendMessage(currentAdminChatId, fallbackText, {
          link_preview_options: { is_disabled: true },
        });

        console.log(
          `📤 Fallback plain text message sent for order ${ctx.session.orderCode} to ${currentAdminChatId}`,
        );
        return true;
      } catch (fallbackError) {
        console.error(
          `❌ Fallback plain text also failed for ${currentAdminChatId}:`,
          fallbackError?.response?.description || fallbackError.message,
        );

        // If fallback also fails and there's a next target, continue to next group
        if (!isLastTarget && isInaccessibleAdminChatError(fallbackError)) {
          console.warn(`⚠️ Trying next admin group...`);
          continue;
        }

        // If this is the last target, stop retrying
        if (isLastTarget) {
          console.error(
            `❌ All admin groups exhausted. Final attempt on ${currentAdminChatId} failed.`,
          );
          return false;
        }
      }
    }
  }

  console.error('❌ Failed to send order to all configured admin groups');
  return false;
}

/**
 * Register confirmation callback handlers
 * @param {import('grammy').Composer} composer
 * @param {Object} steps - References to other step functions
 */
function register(composer, steps) {
  // Handle order confirmation
  composer.callbackQuery('order:confirm', async (ctx) => {
    const lng = getLang(ctx);
    await ctx.answerCallbackQuery(t('common.processing', lng));

    ctx.session.submittedAt = Date.now();

    try {
      // Validate required calculation fields before creating order
      if (!ctx.session.amount || !ctx.session.exchangeRate || !ctx.session.feePercent ||
          !ctx.session.feeAmount || !ctx.session.cryptoAmount || !ctx.session.totalFiat) {
        console.error('❌ Missing required calculation fields:', {
          amount: ctx.session.amount,
          exchangeRate: ctx.session.exchangeRate,
          feePercent: ctx.session.feePercent,
          feeAmount: ctx.session.feeAmount,
          cryptoAmount: ctx.session.cryptoAmount,
          totalFiat: ctx.session.totalFiat,
        });
        throw new Error('Missing required calculation fields. Please enter amount again.');
      }

      const orderPayload = {
        userId: ctx.from?.id,
        username: ctx.from?.username || null,
        firstName: ctx.from?.first_name || null,
        lastName: ctx.from?.last_name || null,
        country: ctx.session.country,
        location: ctx.session.location || null,
        fiat: ctx.session.fiat,
        txType: ctx.session.txType,
        crypto: ctx.session.crypto,
        amount: ctx.session.amount,
        exchangeRate: ctx.session.exchangeRate,
        feePercent: ctx.session.feePercent,
        feeAmount: ctx.session.feeAmount,
        cryptoAmount: ctx.session.cryptoAmount,
        totalFiat: ctx.session.totalFiat,
        paymentMethod: ctx.session.paymentMethod,
        walletAddress: ctx.session.walletAddress || null,
        network: ctx.session.network || null,
        bankInfo: ctx.session.bankInfo || null,
        contactInfo: ctx.session.contactInfo || null,
        depositCode: ctx.session.orderCode || null,
        depositRequired: ctx.session.depositRequired || false,
        language: ctx.session.language || 'en',
        status: 'PENDING',
        referrerCode: ctx.session.referralCode || null,
        referrerId: ctx.session.referrerId || null,
      };

      const cmsResponse = await createOrder(orderPayload);

      if (cmsResponse?.status !== 201) {
        throw new Error(`Unexpected status: ${cmsResponse?.status}`);
      }

      const cmsOrder = cmsResponse.data?.data;
      // Use existing orderCode if already generated, otherwise use CMS-generated one
      if (!ctx.session.orderCode && cmsOrder?.orderCode) {
        ctx.session.orderCode = cmsOrder.orderCode;
      }
      if (cmsOrder?.submittedAt) {
        ctx.session.submittedAt = new Date(cmsOrder.submittedAt).getTime();
      }

      console.log(`✅ Order ${ctx.session.orderCode} posted to CMS`);

      const adminSent = await sendOrderToAdmin(ctx);

      const successMessage = `
${t('success.title', lng)}
━━━━━━━━━━━━━━━━━━━━

${t('success.orderCode', lng, { code: ctx.session.orderCode })}
${t('success.time', lng, { time: formatTimestamp(ctx.session.submittedAt) })}

${t('success.notification', lng)}

${t('success.noResponse', lng)}

${t('success.supportGroup', lng)}

${t('success.channels', lng)}

${t('success.thanks', lng)}
      `;

      // Build inline keyboard for success message
      const kb = [];
      kb.push([
        {
          text: t('order.btnViewDetail', lng),
          callback_data: 'order:view_current',
        },
        {
          text: lng === 'ja' ? '🚀 新規注文' : '🆕 New Order',
          callback_data: 'main:start_order',
        },
      ]);

      kb.push([
        {
          text: '📱 Contact Support',
          url: 'https://t.me/GlobalCryptosOfficial',
        },
        {
          text: t('btnMainMenu', lng) || '🏠 Main Menu',
          callback_data: 'main:cancel',
        },
      ]);

      const replyOptions = {
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: kb },
      };

      if (ctx.callbackQuery?.message) {
        await ctx.editMessageText(successMessage, replyOptions);
      } else {
        await ctx.reply(successMessage, replyOptions);
      }

      console.log(
        `✅ Order ${ctx.session.orderCode} submitted by user ${ctx.from?.id}`,
      );

      const language = ctx.session.language;
      const orderCode = ctx.session.orderCode;
      ctx.session = { step: 'IDLE', language, orderCode };
    } catch (error) {
      const cmsMessage = error?.response?.data?.message;
      if (cmsMessage) {
        console.error('❌ CMS validation error:', cmsMessage);
      }
      console.error('❌ Error creating order on CMS:', error);
      
      // Clear orderCode from session since order failed
      delete ctx.session.orderCode;
      
      await ctx.reply(t('error.sendOrder', lng), { parse_mode: 'HTML' });
    }
  });

  // Handle order edit request
  composer.callbackQuery('order:edit', async (ctx) => {
    const lng = getLang(ctx);
    await ctx.answerCallbackQuery(t('back.payment', lng));
    ctx.session.step = 'SELECT_PAYMENT_METHOD';
    await steps.showPaymentMethodSelection(ctx);
  });
}

module.exports = {
  showOrderConfirmation,
  sendOrderToAdmin,
  register,
};
