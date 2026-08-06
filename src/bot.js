const { Bot, session, InlineKeyboard } = require('grammy');
const { config, validateConfig, formatCurrency } = require('./config');
const { initial, createRedisAdapter } = require('./types');
const { t } = require('./utils/i18n');
const { formatTimestamp } = require('./utils/generator');
const {
  handleStart,
  handleCancel,
  handleHelp,
  handleOrder,
  handleDefaultMessage,
  handleMyRef,
  handleMyRefMenu,
  handleMyCommissions,
  buildCommissionListMessage,
  orderComposer,
  startOrderFlow,
  adminComposer,
  handleAdminStats,
  handleFindOrder,
  handleAdminDashboard,
  handleAdminPending,
  handleAdminMenu,
  handleAdminUserCommand,
} = require('./handlers');
const { requireAdmin } = require('./middleware/admin');
const { trackActivity } = require('./middleware/activity');
const { connectMongoDB, closeMongoDB } = require('./services/mongodb');
const { fetchExchangeRates } = require('./services/exchangeRate');
const { initI18n } = require('./utils/i18n');
const { getCountries } = require('./services/cms/countries.api');
const { getReferrerCommissions } = require('./services/cms/telegramUsers.api');

// Global cache for admin group IDs from countries
let adminGroupIds = new Set();

/**
 * Initialize and start the Telegram Bot
 */
async function startBot() {
  try {
    // Validate configuration
    validateConfig();

    // Optional connect to MongoDB
    if (config.MONGODB_URL) {
      console.log('🔧 Connecting to MongoDB...');
      try {
        await connectMongoDB();
      } catch (mongoError) {
        console.warn(
          '⚠️  MongoDB unavailable. Bot will continue in CMS-only mode.',
        );
        console.warn('⚠️  MongoDB error:', mongoError.message);
      }
    } else {
      console.log('ℹ️  MONGODB_URL is not set. Running in CMS-only mode.');
    }

    // Fetch initial exchange rates (non-fatal: if API is rate-limited, bot still starts)
    console.log('🌐 Fetching initial exchange rates...');
    try {
      await fetchExchangeRates();
    } catch (rateErr) {
      console.warn(
        '⚠️  Could not pre-warm exchange rate cache:',
        rateErr.message,
      );
      console.warn('⚠️  Rates will be fetched on first user request.');
    }

    // Initialize i18n
    console.log('🌍 Initializing i18n...');
    await initI18n();

    // Load admin group IDs from countries
    console.log('📋 Loading admin group IDs from countries...');
    try {
      const countriesResponse = await getCountries({
        isActive: true,
        limit: 100,
      });
      if (countriesResponse.data && countriesResponse.data.results) {
        countriesResponse.data.results.forEach((country) => {
          if (country.adminGroupId) {
            adminGroupIds.add(String(country.adminGroupId));
            console.log(
              `  ✅ Added admin group for ${country.code}: ${country.adminGroupId}`,
            );
          }
        });
      }

      // Add ADMIN_GROUP_ID from env as fallback if provided
      if (config.ADMIN_GROUP_ID) {
        adminGroupIds.add(String(config.ADMIN_GROUP_ID));
        console.log(
          `  ✅ Added fallback admin group from env: ${config.ADMIN_GROUP_ID}`,
        );
      }

      console.log(`✅ Loaded ${adminGroupIds.size} admin group(s)`);
    } catch (error) {
      console.warn('⚠️  Could not load admin groups from API:', error.message);

      // Still use ADMIN_GROUP_ID from env as fallback
      if (config.ADMIN_GROUP_ID) {
        adminGroupIds.add(String(config.ADMIN_GROUP_ID));
        console.log(
          `  ✅ Using fallback admin group from env: ${config.ADMIN_GROUP_ID}`,
        );
      } else {
        console.warn(
          '⚠️  No admin group configured. Bot will treat all groups as customer groups.',
        );
      }
    }

    // Create Bot instance
    const bot = new Bot(config.BOT_TOKEN);

    // Initialize Redis adapter for session storage
    console.log('🔧 Initializing Redis adapter...');
    const storage = await createRedisAdapter();

    // Install session middleware
    bot.use(
      session({
        initial,
        storage,
      }),
    );

    console.log('✅ Session middleware installed');

    // ========================================
    // MIDDLEWARE: Attach adminGroupIds to context
    // ========================================
    bot.use((ctx, next) => {
      ctx.adminGroupIds = adminGroupIds;
      return next();
    });

    // Activity tracking middleware
    bot.use(trackActivity);

    // ========================================
    // GLOBAL ERROR HANDLER
    // ========================================
    bot.catch((err) => {
      const ctx = err.ctx;
      const errorCode = err?.error?.error_code;
      const description = String(err?.error?.description || '');

      // Harmless Telegram API case when user taps fast and content is unchanged
      if (
        errorCode === 400 &&
        description.includes('message is not modified')
      ) {
        return;
      }

      console.error(`❌ Error while handling update ${ctx.update.update_id}:`);
      console.error('Error details:', err.error);

      // Skip error reply if bot was kicked from the group
      if (errorCode === 403 && description.includes('bot was kicked')) {
        console.log('ℹ️  Skipping error reply - bot was kicked from the group');
        return;
      }

      // Notify user about the error (without exposing sensitive details)
      ctx
        .reply(
          '⚠️ Đã xảy ra lỗi. Vui lòng thử lại sau hoặc sử dụng /cancel để bắt đầu lại.',
        )
        .catch((e) => console.error('Failed to send error message:', e));
    });

    // ========================================
    // COMMAND HANDLERS
    // ========================================
    bot.command('start', handleStart);
    bot.command('cancel', handleCancel);
    bot.command('help', handleHelp);
    bot.command('order', handleOrder);
    bot.command('myref', handleMyRef);
    bot.command('myrefmenu', handleMyRefMenu);
    bot.command('mycommissions', handleMyCommissions);
    bot.command('admin_user', requireAdmin, handleAdminUserCommand);

    // MAIN MENU CALLBACKS
    bot.callbackQuery(/^main:(start_order|order_history|my_ref|my_commissions|help|cancel)$/, async (ctx) => {
      const action = ctx.match[1];
      try {
        await ctx.answerCallbackQuery();

        switch (action) {
          case 'start_order':
            await startOrderFlow(ctx, true);
            break;
          case 'order_history':
            await handleOrder(ctx);
            break;
          case 'my_ref':
            await handleMyRef(ctx);
            break;
          case 'my_commissions':
            await handleMyCommissions(ctx);
            break;
          case 'help':
            await handleHelp(ctx);
            break;
          case 'cancel':
            await handleCancel(ctx);
            break;
          default:
            await ctx.answerCallbackQuery({ text: '❌ Unknown action' });
        }
      } catch (err) {
        console.error('⚠️ Failed to process main menu action:', err.message);
        await ctx.answerCallbackQuery({ text: '❌ Error processing action' });
      }
    });

    // MYREF MENU CALLBACK
    bot.callbackQuery(/^refmenu:(myref|mycommissions)$/, async (ctx) => {
      const action = ctx.match[1];

      try {
        await ctx.answerCallbackQuery();

        if (action === 'myref') {
          await handleMyRef(ctx);
          return;
        }

        await handleMyCommissions(ctx);
      } catch (err) {
        console.error(
          '⚠️ Failed to process referral menu action:',
          err.message,
        );
        await ctx.answerCallbackQuery({ text: '❌ Error loading data' });
      }
    });

    // ORDER DETAIL CALLBACK
    bot.callbackQuery('order:detail_prompt', async (ctx) => {
      const lng = ctx.session?.language === 'ja' ? 'ja' : 'en';

      try {
        await ctx.answerCallbackQuery();
        const promptText =
          lng === 'ja'
            ? '📝 <b>注文詳細を表示するには、注文コードを入力してください</b>\n\n📋 形式:\n• <code>#OTC-001</code> (注文ID形式)\n• <code>FWYGMHFK</code> (略語コード形式)\n\n✏️ 下記に注文コードを入力してください：'
            : '📝 <b>Enter your order code to view order details</b>\n\n📋 Accepted formats:\n• <code>#OTC-17053CB6</code> (Order ID format)\n\n✏️ Please type your order code below:';

        // Store conversation state to handle next message as order code
        ctx.session.step = 'AWAITING_ORDER_CODE_FOR_DETAIL';

        await ctx.reply(promptText, { parse_mode: 'HTML' });
      } catch (err) {
        console.error(
          '⚠️ Failed to process order detail request:',
          err.message,
        );
        await ctx.answerCallbackQuery({ text: '❌ Error' });
      }
    });

    // VIEW CURRENT ORDER DETAIL CALLBACK
    bot.callbackQuery('order:view_current', async (ctx) => {
      const lng = ctx.session?.language === 'ja' ? 'ja' : 'en';
      const userId = ctx.from?.id;
      const orderCode = ctx.session?.orderCode;

      try {
        await ctx.answerCallbackQuery();

        if (!orderCode) {
          const errorMsg =
            lng === 'ja'
              ? '❌ 注文コードが見つかりません。'
              : '❌ Order code not found.';
          await ctx.reply(errorMsg, { parse_mode: 'HTML' });
          return;
        }

        // Fetch orders by user ID and filter by depositCode
        const { getOrdersFromCms } = require('./services/cmsApi');
        const cmsResult = await getOrdersFromCms({ userId: String(userId), limit: 10 });
        const orders = Array.isArray(cmsResult?.data?.results) ? cmsResult.data.results : [];

        // Find the order matching the depositCode
        const order = orders.find(o => o.depositCode === orderCode);

        if (!order) {
          const notFoundMsg =
            lng === 'ja'
              ? `❌ 注文が見つかりません: <code>${orderCode}</code>`
              : `❌ Order not found: <code>${orderCode}</code>`;
          await ctx.reply(notFoundMsg, { parse_mode: 'HTML' });
          return;
        }

        // Build order detail message (detailed format matching Order -> View Order Detail)
        const { getCountryDisplay, getCryptoDisplay, getStatusDisplay, formatCryptoAmount } = require('./handlers/command.handler');
        const countryDisplay = getCountryDisplay(order);
        const cryptoDisplay = getCryptoDisplay(order);
        const txTypeText = order.txType === 'BUY' ? t('step6.txTypeBuy', lng) : t('step6.txTypeSell', lng);
        const fiatCode = order.fiat || 'USD';
        const cryptoCode = order.crypto || 'N/A';
        const paymentText = order.paymentMethod === 'BANK' ? t('step6.paymentBank', lng) : t('step6.paymentCash', lng);
        const { emoji: statusEmoji, text: statusText } = getStatusDisplay(order.status, lng);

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
└ ${t('step6.bankAccountName', lng, { name: order.bankInfo?.accountName })}`;
          }
        } else {
          paymentDetails = `
${t('step6.contactInfo', lng)}
├ ${t('step6.contactValue', lng, { contact: order.contactInfo?.contact })}
└ ${t('step6.depositCodeValue', lng, { code: order.depositCode })}`;
        }

        const orderTitleText = lng === 'ja' ? '📋 <b>注文詳細</b>' : '📋 <b>ORDER DETAILS</b>';
        const statusLabel = lng === 'ja' ? '📊 <b>ステータス:</b>' : '📊 <b>Status:</b>';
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

        const detailMessage = `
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
├ ${t('step6.exchangeRate', lng, { crypto: cryptoCode, rate: order.exchangeRate, fiat: fiatCode })}
${txLines}

${paymentDetails}

━━━━━━━━━━━━━━━━━━━━━━
        `;

        const keyboard = new InlineKeyboard()
          .text(t('btnMainMenu', lng), 'main:cancel');

        await ctx.reply(detailMessage, {
          parse_mode: 'HTML',
          reply_markup: keyboard,
        });
      } catch (err) {
        console.error('⚠️ Failed to process view current order:', err.message);
        await ctx.answerCallbackQuery({ text: '❌ Error' });
      }
    });

    // Admin commands (double-check admin permission via middleware)
    bot.command('admin_stats', requireAdmin, handleAdminStats);
    bot.command('find_order', requireAdmin, handleFindOrder);
    bot.command('admin_dashboard', requireAdmin, handleAdminDashboard);
    bot.command('admin_pending', requireAdmin, handleAdminPending);
    bot.command('admin_menu', requireAdmin, handleAdminMenu);
    bot.command('admin', requireAdmin, handleAdminMenu);

    // ========================================
    // MYCOMMISSIONS PAGINATION CALLBACK
    // ========================================
    bot.callbackQuery(/^mycomm:(\d+):(.*)$/, async (ctx) => {
      const page = parseInt(ctx.match[1]);
      const statusFilter = ctx.match[2] || null;
      const userId = ctx.from?.id;
      const lng = ctx.session?.language === 'ja' ? 'ja' : 'en';

      try {
        const params = { page, limit: 5 };
        if (statusFilter) params.status = statusFilter;

        const result = await getReferrerCommissions(userId, params);
        const payload = result?.data?.data || result?.data || {};
        const commissions = Array.isArray(payload.results)
          ? payload.results
          : [];
        const pagination = {
          page: Number(payload.page || 1),
          totalPages: Number(payload.totalPages || 1),
          limit: Number(payload.limit || 5),
        };

        if (!commissions || commissions.length === 0) {
          await ctx.answerCallbackQuery({ text: '📋 No more data' });
          return;
        }

        const { text, keyboard } = buildCommissionListMessage(
          commissions,
          pagination,
          statusFilter,
          lng,
        );

        await ctx.editMessageText(text, {
          parse_mode: 'HTML',
          reply_markup: keyboard,
        });
        await ctx.answerCallbackQuery();
      } catch (err) {
        console.error('⚠️ Failed to paginate commissions:', err.message);
        await ctx.answerCallbackQuery({ text: '❌ Error loading data' });
      }
    });

    // Ignore noop callbacks (pagination page indicator)
    bot.callbackQuery('noop', async (ctx) => {
      await ctx.answerCallbackQuery();
    });

    // ========================================
    // GROUP CHAT EVENT HANDLER
    // ========================================
    // Handle when bot is added to a group chat
    bot.on('my_chat_member', async (ctx) => {
      const status = ctx.update.my_chat_member.new_chat_member.status;
      const chat = ctx.chat;

      // Check if bot is being added to the group (status = 'member' or 'administrator')
      if (status === 'member' || status === 'administrator') {
        let message;

        // Check if this is an admin group for any country
        if (adminGroupIds.has(String(chat.id))) {
          // Admin group message
          message = `✅ Bot connected to admin group!\n\n📱 Group ID: <code>${chat.id}</code>\n📛 Group Name: ${chat.title || 'N/A'}\n\n🤖 I am a bot for processing orders and sending notifications.\n📋 Order messages will be forwarded here.`;
        } else {
          // Regular customer group message
          message = `✅ Bot added to group!\n\n📱 Group ID: <code>${chat.id}</code>\n📛 Group Name: ${chat.title || 'N/A'}\n\nI am GlobalCryptosBot supporting cryptocurrency trading.`;
        }

        await ctx.reply(message, { parse_mode: 'HTML' });
        console.log(`✅ Bot added to group: ${chat.title} (ID: ${chat.id})`);
      }

      // Check if bot is being removed from the group
      if (status === 'left' || status === 'kicked') {
        console.log(
          `❌ Bot removed from group: ${chat.title} (ID: ${chat.id})`,
        );
      }
    });

    // ========================================
    // REGISTER COMPOSERS
    // ========================================
    bot.use(adminComposer); // Admin callback handlers (approve/reject)
    bot.use(orderComposer); // Order flow handlers

    // ========================================
    // DEFAULT MESSAGE HANDLER
    // ========================================
    bot.on('message', handleDefaultMessage);

    // ========================================
    // START POLLING
    // ========================================
    console.log('🚀 Starting bot...');
    await bot.start({
      onStart: (botInfo) => {
        console.log(`✅ Bot @${botInfo.username} is running!`);
        console.log(`📊 Environment: ${config.NODE_ENV}`);
      },
    });
  } catch (error) {
    console.error('💥 Failed to start bot:', error);
    process.exit(1);
  }
}

// ========================================
// GRACEFUL SHUTDOWN
// ========================================
process.once('SIGINT', async () => {
  console.log('\n⚠️  Received SIGINT, shutting down gracefully...');
  await closeMongoDB();
  process.exit(0);
});

process.once('SIGTERM', async () => {
  console.log('\n⚠️  Received SIGTERM, shutting down gracefully...');
  await closeMongoDB();
  process.exit(0);
});

// Start the bot
startBot();
