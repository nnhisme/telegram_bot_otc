/**
 * Unit tests for handleStart deep link referral detection
 * in src/handlers/command.handler.js
 *
 * Tests the /start <referralCode> flow that detects referrer and stores
 * referralCode + referrerId in session.
 */

// ── Mock dependencies ────────────────────────────────────────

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
    t: jest.fn((key) => `[${key}]`),
}));

jest.mock('../../src/types', () => ({
    initial: () => ({ step: 'IDLE' }),
}));

jest.mock('../../src/handlers/order', () => ({
    startOrderFlow: jest.fn(),
}));

// ── Require ─────────────────────────────────────────────────
const { handleStart } = require('../../src/handlers/command.handler');
const {
    getUserByReferralCode,
    getOrCreateTelegramUser,
} = require('../../src/services/cmsApi');
const { startOrderFlow } = require('../../src/handlers/order');

// ── Helpers ─────────────────────────────────────────────────
function createCtx(overrides = {}) {
    return {
        from: { id: 12345, username: 'testuser', first_name: 'Test' },
        session: { step: 'IDLE' },
        me: { username: 'TestBot' },
        match: null,
        reply: jest.fn(),
        ...overrides,
    };
}

// ─────────────────────────────────────────────────────────────
// handleStart - deep link referral
// ─────────────────────────────────────────────────────────────
describe('handleStart - deep link referral', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        getOrCreateTelegramUser.mockResolvedValue({ data: {} });
        startOrderFlow.mockResolvedValue(undefined);
    });

    it('should detect valid referral code and set session fields', async () => {
        getUserByReferralCode.mockResolvedValue({
            data: { userId: 99999, referralCode: 'REF12345' },
        });

        const ctx = createCtx({ match: 'REF12345' });
        await handleStart(ctx);

        expect(getUserByReferralCode).toHaveBeenCalledWith('REF12345');
        expect(ctx.session.referralCode).toBe('REF12345');
        expect(ctx.session.referrerId).toBe(99999);
    });

    it('should prevent self-referral', async () => {
        getUserByReferralCode.mockResolvedValue({
            data: { userId: 12345, referralCode: 'MYCODE' }, // same as ctx.from.id
        });

        const ctx = createCtx({ match: 'MYCODE' });
        await handleStart(ctx);

        expect(getUserByReferralCode).toHaveBeenCalledWith('MYCODE');
        // Session should NOT have referral info
        expect(ctx.session.referralCode).toBeUndefined();
        expect(ctx.session.referrerId).toBeUndefined();
    });

    it('should ignore codes shorter than 6 characters', async () => {
        const ctx = createCtx({ match: 'SHORT' }); // 5 chars
        await handleStart(ctx);

        expect(getUserByReferralCode).not.toHaveBeenCalled();
        expect(ctx.session.referralCode).toBeUndefined();
    });

    it('should handle invalid referral code gracefully', async () => {
        getUserByReferralCode.mockRejectedValue(new Error('Not Found'));

        const ctx = createCtx({ match: 'INVALID1' });
        await handleStart(ctx);

        // Should continue normally despite error
        expect(startOrderFlow).toHaveBeenCalledWith(ctx);
        expect(ctx.session.referralCode).toBeUndefined();
    });

    it('should skip referral check when no payload', async () => {
        const ctx = createCtx({ match: null });
        await handleStart(ctx);

        expect(getUserByReferralCode).not.toHaveBeenCalled();
        expect(startOrderFlow).toHaveBeenCalledWith(ctx);
    });

    it('should register user in CMS with referrerId', async () => {
        getUserByReferralCode.mockResolvedValue({
            data: { userId: 99999, referralCode: 'REF12345' },
        });

        const ctx = createCtx({ match: 'REF12345' });
        await handleStart(ctx);

        expect(getOrCreateTelegramUser).toHaveBeenCalledWith({
            userId: 12345,
            username: 'testuser',
            firstName: 'Test',
            lastName: null,
            referredBy: 99999,
        });
    });

    it('should register user without referrerId when no referral', async () => {
        const ctx = createCtx({ match: null });
        await handleStart(ctx);

        expect(getOrCreateTelegramUser).toHaveBeenCalledWith({
            userId: 12345,
            username: 'testuser',
            firstName: 'Test',
            lastName: null,
            referredBy: null,
        });
    });

    it('should continue even if CMS user registration fails', async () => {
        getOrCreateTelegramUser.mockRejectedValue(new Error('CMS down'));

        const ctx = createCtx({ match: null });
        await handleStart(ctx);

        // Should still call startOrderFlow
        expect(startOrderFlow).toHaveBeenCalledWith(ctx);
    });
});
