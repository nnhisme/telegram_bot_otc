/**
 * Unit tests for handleMyRef, handleMyCommissions, buildCommissionListMessage
 * in src/handlers/command.handler.js
 */

// ── Mock all heavy dependencies BEFORE require ──────────────

jest.mock('../../src/services/cmsApi', () => ({
    getOrderByCodeFromCms: jest.fn(),
    getOrdersFromCms: jest.fn(),
    getUserByReferralCode: jest.fn(),
    getOrCreateTelegramUser: jest.fn(),
    getTelegramUser: jest.fn(),
    getReferrerCommissions: jest.fn(),
}));

jest.mock('../../src/config', () => ({
    findCountryByCode: jest.fn(),
    getCryptoByCode: jest.fn(),
    formatCurrency: jest.fn((v) => String(v)),
    formatRate: jest.fn((v) => String(v)),
}));

jest.mock('../../src/utils/generator', () => ({
    formatTimestamp: jest.fn(() => '2026-04-02 10:00'),
}));

jest.mock('../../src/utils/i18n', () => ({
    t: jest.fn((key, lng, opts) => {
        // Return a deterministic string so we can assert on it
        const optsStr = opts ? JSON.stringify(opts) : '';
        return `[${key}:${lng}${optsStr ? ':' + optsStr : ''}]`;
    }),
}));

jest.mock('../../src/types', () => ({
    initial: () => ({ step: 'IDLE' }),
}));

jest.mock('../../src/handlers/order', () => ({
    startOrderFlow: jest.fn(),
}));

// ── Require modules under test ──────────────────────────────
const {
    handleMyRef,
    handleMyCommissions,
    buildCommissionListMessage,
} = require('../../src/handlers/command.handler');

const { getTelegramUser, getReferrerCommissions } = require('../../src/services/cmsApi');
const { t } = require('../../src/utils/i18n');

// ── Helper: build a minimal grammy-like ctx ─────────────────
function createCtx(overrides = {}) {
    return {
        from: { id: 12345, username: 'testuser', first_name: 'Test' },
        session: { language: 'en', step: 'IDLE' },
        me: { username: 'TestBot' },
        message: { text: '' },
        match: null,
        reply: jest.fn(),
        ...overrides,
    };
}

// ─────────────────────────────────────────────────────────────
// handleMyRef
// ─────────────────────────────────────────────────────────────
describe('handleMyRef', () => {
    beforeEach(() => jest.clearAllMocks());

    it('should display referral info when user is registered', async () => {
        getTelegramUser.mockResolvedValue({
            data: {
                userId: 12345,
                referralCode: 'ABCD1234',
                commissionPercent: 10,
                totalReferrals: 5,
                totalCommissionEarned: 25.5,
                totalCommissionPending: 3.0,
            },
        });

        const ctx = createCtx();
        await handleMyRef(ctx);

        expect(getTelegramUser).toHaveBeenCalledWith(12345);
        expect(ctx.reply).toHaveBeenCalledTimes(1);

        const replyText = ctx.reply.mock.calls[0][0];
        expect(replyText).toContain('https://t.me/TestBot?start=ABCD1234');
        expect(replyText).toContain('ABCD1234');
    });

    it('should reply notRegistered when user not found', async () => {
        getTelegramUser.mockResolvedValue({ data: null });

        const ctx = createCtx();
        await handleMyRef(ctx);

        expect(ctx.reply).toHaveBeenCalledWith(
            expect.stringContaining('myref.notRegistered'),
            { parse_mode: 'HTML' },
        );
    });

    it('should reply error on API failure', async () => {
        getTelegramUser.mockRejectedValue(new Error('API down'));

        const ctx = createCtx();
        await handleMyRef(ctx);

        expect(ctx.reply).toHaveBeenCalledWith(
            expect.stringContaining('myref.error'),
            { parse_mode: 'HTML' },
        );
    });

    it('should not crash when ctx.from is missing', async () => {
        const ctx = createCtx({ from: undefined });
        await handleMyRef(ctx);

        expect(getTelegramUser).not.toHaveBeenCalled();
        expect(ctx.reply).not.toHaveBeenCalled();
    });

    it('should use ja locale when session language is ja', async () => {
        getTelegramUser.mockResolvedValue({
            data: {
                userId: 12345,
                referralCode: 'JA123456',
                commissionPercent: 15,
                totalReferrals: 0,
                totalCommissionEarned: 0,
                totalCommissionPending: 0,
            },
        });

        const ctx = createCtx({ session: { language: 'ja', step: 'IDLE' } });
        await handleMyRef(ctx);

        // Verify t() was called with 'ja' as the language
        const tCalls = t.mock.calls;
        const titleCall = tCalls.find((c) => c[0] === 'myref.title');
        expect(titleCall[1]).toBe('ja');
    });
});

// ─────────────────────────────────────────────────────────────
// buildCommissionListMessage
// ─────────────────────────────────────────────────────────────
describe('buildCommissionListMessage', () => {
    beforeEach(() => jest.clearAllMocks());

    const sampleCommissions = [
        {
            orderCode: '#OTC-001',
            orderFeeAmount: 10,
            commissionPercent: 10,
            commissionAmount: 1.0,
            status: 'PENDING',
            createdAt: '2026-01-15T10:00:00Z',
        },
        {
            orderCode: '#OTC-002',
            orderFeeAmount: 20,
            commissionPercent: 10,
            commissionAmount: 2.0,
            status: 'APPROVED',
            createdAt: '2026-02-20T12:00:00Z',
        },
    ];

    it('should build a message with commission items', () => {
        const pagination = { page: 1, totalPages: 1, limit: 5 };

        const { text, keyboard } = buildCommissionListMessage(
            sampleCommissions,
            pagination,
            null,
            'en',
        );

        expect(text).toContain('#OTC-001');
        expect(text).toContain('#OTC-002');
        expect(text).toContain('$1.00');
        expect(text).toContain('$2.00');
        expect(text).toContain('⏳'); // PENDING emoji
        expect(text).toContain('✅'); // APPROVED emoji
    });

    it('should show correct item numbering on page 2', () => {
        const pagination = { page: 2, totalPages: 3, limit: 5 };
        const { text } = buildCommissionListMessage(sampleCommissions, pagination, null, 'en');

        // Page 2, limit 5 → first item is #6
        expect(text).toContain('6.');
        expect(text).toContain('7.');
    });

    it('should include status filter label when provided', () => {
        const pagination = { page: 1, totalPages: 1, limit: 5 };
        const { text } = buildCommissionListMessage(sampleCommissions, pagination, 'PENDING', 'en');

        expect(text).toContain('PENDING');
    });

    it('should generate prev/next pagination buttons', () => {
        const pagination = { page: 2, totalPages: 4, limit: 5 };
        const { keyboard } = buildCommissionListMessage(sampleCommissions, pagination, 'APPROVED', 'en');

        const buttons = keyboard.inline_keyboard[0];

        // Prev button
        const prev = buttons.find((b) => b.callback_data.startsWith('mycomm:1:'));
        expect(prev).toBeDefined();
        expect(prev.callback_data).toBe('mycomm:1:APPROVED');

        // Page indicator
        const pageBtn = buttons.find((b) => b.callback_data === 'noop');
        expect(pageBtn).toBeDefined();

        // Next button
        const next = buttons.find((b) => b.callback_data.startsWith('mycomm:3:'));
        expect(next).toBeDefined();
        expect(next.callback_data).toBe('mycomm:3:APPROVED');
    });

    it('should not show prev button on page 1', () => {
        const pagination = { page: 1, totalPages: 3, limit: 5 };
        const { keyboard } = buildCommissionListMessage(sampleCommissions, pagination, null, 'en');

        const buttons = keyboard.inline_keyboard[0];
        const prev = buttons.find((b) => b.callback_data.includes('mycomm:0:'));
        expect(prev).toBeUndefined();
    });

    it('should not show next button on last page', () => {
        const pagination = { page: 3, totalPages: 3, limit: 5 };
        const { keyboard } = buildCommissionListMessage(sampleCommissions, pagination, null, 'en');

        const buttons = keyboard.inline_keyboard[0];
        const next = buttons.find((b) => b.callback_data.includes('mycomm:4:'));
        expect(next).toBeUndefined();
    });

    it('should handle all commission statuses', () => {
        const allStatuses = [
            { orderCode: '#A', orderFeeAmount: 1, commissionPercent: 10, commissionAmount: 0.1, status: 'PENDING', createdAt: '2026-01-01T00:00:00Z' },
            { orderCode: '#B', orderFeeAmount: 2, commissionPercent: 10, commissionAmount: 0.2, status: 'APPROVED', createdAt: '2026-01-01T00:00:00Z' },
            { orderCode: '#C', orderFeeAmount: 3, commissionPercent: 10, commissionAmount: 0.3, status: 'PAID', createdAt: '2026-01-01T00:00:00Z' },
            { orderCode: '#D', orderFeeAmount: 4, commissionPercent: 10, commissionAmount: 0.4, status: 'CANCELLED', createdAt: '2026-01-01T00:00:00Z' },
        ];
        const { text } = buildCommissionListMessage(allStatuses, { page: 1, totalPages: 1, limit: 10 }, null, 'en');

        expect(text).toContain('⏳'); // PENDING
        expect(text).toContain('✅'); // APPROVED
        expect(text).toContain('💰'); // PAID
        expect(text).toContain('❌'); // CANCELLED
    });
});

// ─────────────────────────────────────────────────────────────
// handleMyCommissions
// ─────────────────────────────────────────────────────────────
describe('handleMyCommissions', () => {
    beforeEach(() => jest.clearAllMocks());

    it('should fetch commissions and reply with list', async () => {
        getReferrerCommissions.mockResolvedValue({
            data: {
                results: [
                    {
                        orderCode: '#OTC-010',
                        orderFeeAmount: 50,
                        commissionPercent: 10,
                        commissionAmount: 5,
                        status: 'PENDING',
                        createdAt: '2026-03-01T00:00:00Z',
                    },
                ],
                page: 1,
                totalPages: 1,
                limit: 5,
            },
        });

        const ctx = createCtx({ message: { text: '/mycommissions' } });
        await handleMyCommissions(ctx);

        expect(getReferrerCommissions).toHaveBeenCalledWith(12345, { page: 1, limit: 5 });
        expect(ctx.reply).toHaveBeenCalledTimes(1);
        expect(ctx.reply.mock.calls[0][1]).toEqual(
            expect.objectContaining({ parse_mode: 'HTML' }),
        );
    });

    it('should pass status filter when provided', async () => {
        getReferrerCommissions.mockResolvedValue({
            data: { results: [], page: 1, totalPages: 0, limit: 5 },
        });

        const ctx = createCtx({ message: { text: '/mycommissions pending' } });
        await handleMyCommissions(ctx);

        expect(getReferrerCommissions).toHaveBeenCalledWith(12345, {
            page: 1,
            limit: 5,
            status: 'PENDING',
        });
    });

    it('should ignore invalid status filter', async () => {
        getReferrerCommissions.mockResolvedValue({
            data: { results: [], page: 1, totalPages: 0, limit: 5 },
        });

        const ctx = createCtx({ message: { text: '/mycommissions invalid' } });
        await handleMyCommissions(ctx);

        expect(getReferrerCommissions).toHaveBeenCalledWith(12345, {
            page: 1,
            limit: 5,
        });
    });

    it('should show empty message when no commissions', async () => {
        getReferrerCommissions.mockResolvedValue({
            data: { results: [], page: 1, totalPages: 0, limit: 5 },
        });

        const ctx = createCtx({ message: { text: '/mycommissions' } });
        await handleMyCommissions(ctx);

        expect(ctx.reply).toHaveBeenCalledWith(
            expect.stringContaining('mycommissions.empty'),
            { parse_mode: 'HTML' },
        );
    });

    it('should show empty filtered message when filter has no results', async () => {
        getReferrerCommissions.mockResolvedValue({
            data: { results: [], page: 1, totalPages: 0, limit: 5 },
        });

        const ctx = createCtx({ message: { text: '/mycommissions approved' } });
        await handleMyCommissions(ctx);

        expect(ctx.reply).toHaveBeenCalledWith(
            expect.stringContaining('mycommissions.emptyFiltered'),
            { parse_mode: 'HTML' },
        );
    });

    it('should reply error on API failure', async () => {
        getReferrerCommissions.mockRejectedValue(new Error('timeout'));

        const ctx = createCtx({ message: { text: '/mycommissions' } });
        await handleMyCommissions(ctx);

        expect(ctx.reply).toHaveBeenCalledWith(
            expect.stringContaining('mycommissions.error'),
            { parse_mode: 'HTML' },
        );
    });

    it('should not crash when ctx.from is missing', async () => {
        const ctx = createCtx({ from: undefined });
        await handleMyCommissions(ctx);

        expect(getReferrerCommissions).not.toHaveBeenCalled();
        expect(ctx.reply).not.toHaveBeenCalled();
    });
});
