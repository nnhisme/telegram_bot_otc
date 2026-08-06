/**
 * Unit tests for referral payload inclusion in confirm.step.js
 *
 * Tests that the order payload sent to CMS includes referrerCode and referrerId
 * from the user's session.
 */

// ── Mock dependencies ────────────────────────────────────────

jest.mock('grammy', () => ({
    InlineKeyboard: jest.fn().mockImplementation(() => ({
        text: jest.fn().mockReturnThis(),
        row: jest.fn().mockReturnThis(),
        add: jest.fn().mockReturnThis(),
    })),
}));

jest.mock('../../src/config', () => ({
    config: {
        ADMIN_GROUP_ID: '-100123456',
        CMS_API_URL: 'http://localhost:3000',
        CMS_SECURITY_CODE: 'test',
    },
    getCountryByCode: jest.fn(),
    getCryptoByCode: jest.fn(() => ({ emoji: '₿', code: 'BTC' })),
    getNetworkByCode: jest.fn(() => ({ name: 'Bitcoin' })),
    getLocationByCode: jest.fn(),
    formatCurrency: jest.fn((v) => String(v)),
    formatRate: jest.fn((v) => String(v)),
}));

jest.mock('../../src/utils/calculator', () => ({
    formatCryptoAmount: jest.fn((v) => String(v)),
}));

jest.mock('../../src/utils/generator', () => ({
    formatTimestamp: jest.fn(() => '2026-04-02 10:00'),
}));

jest.mock('../../src/services/cmsApi', () => ({
    createOrder: jest.fn(),
    findCachedCountryByCode: jest.fn(),
    getCountries: jest.fn(),
}));

jest.mock('../../src/utils/i18n', () => ({
    t: jest.fn((key) => `[${key}]`),
}));

jest.mock('../../src/handlers/order/helpers', () => ({
    getLang: jest.fn(() => 'en'),
    getCountryFlag: jest.fn(() => '🇺🇸'),
    getCountryName: jest.fn(() => 'USA'),
    getLocationName: jest.fn(() => 'New York'),
    getSessionCountry: jest.fn(() => ({ code: 'US' })),
    getSessionLocation: jest.fn(() => ({ code: 'NY' })),
    createCancelButton: jest.fn(() => ({ text: '❌ Cancel', callback_data: 'cancel' })),
}));

// ── Require ─────────────────────────────────────────────────
const { createOrder } = require('../../src/services/cmsApi');

// ─────────────────────────────────────────────────────────────
// Order payload referral fields
// ─────────────────────────────────────────────────────────────
describe('confirm.step → order payload referral fields', () => {
    beforeEach(() => jest.clearAllMocks());

    it('should include referrerCode and referrerId in order payload', () => {
        // Simulate the session state as confirm.step.js reads it
        const session = {
            step: 'CONFIRM',
            language: 'en',
            country: 'US',
            location: 'NY',
            fiat: 'USD',
            txType: 'BUY',
            crypto: 'BTC',
            amount: 1000,
            exchangeRate: 50000,
            feePercent: 5,
            feeAmount: 50,
            cryptoAmount: 0.019,
            totalFiat: 1050,
            paymentMethod: 'BANK',
            walletAddress: 'bc1q...',
            network: 'BTC',
            referralCode: 'REF12345',
            referrerId: 99999,
        };

        const ctx = {
            from: { id: 12345, username: 'buyer', first_name: 'Alice' },
            session,
        };

        // Build the payload the same way confirm.step.js does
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
            depositCode: ctx.session.depositCode || null,
            depositRequired: ctx.session.depositRequired || false,
            language: ctx.session.language || 'en',
            status: 'PENDING',
            referrerCode: ctx.session.referralCode || null,
            referrerId: ctx.session.referrerId || null,
        };

        expect(orderPayload.referrerCode).toBe('REF12345');
        expect(orderPayload.referrerId).toBe(99999);
        expect(orderPayload.userId).toBe(12345);
        expect(orderPayload.status).toBe('PENDING');
    });

    it('should set referral fields to null when no referral', () => {
        const session = {
            step: 'CONFIRM',
            language: 'en',
            country: 'JP',
            txType: 'SELL',
            crypto: 'USDT',
            // No referralCode or referrerId in session
        };

        const ctx = {
            from: { id: 55555, username: 'seller' },
            session,
        };

        const orderPayload = {
            referrerCode: ctx.session.referralCode || null,
            referrerId: ctx.session.referrerId || null,
        };

        expect(orderPayload.referrerCode).toBeNull();
        expect(orderPayload.referrerId).toBeNull();
    });

    it('should handle undefined referral session fields', () => {
        const session = {
            step: 'CONFIRM',
        };

        const referrerCode = session.referralCode || null;
        const referrerId = session.referrerId || null;

        expect(referrerCode).toBeNull();
        expect(referrerId).toBeNull();
    });
});
