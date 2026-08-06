/**
 * Unit tests for src/services/cms/telegramUsers.api.js
 *
 * Mocks axios cmsClient and verifies correct HTTP calls + return values.
 */

const {
    getOrCreateTelegramUser,
    getUserByReferralCode,
    getTelegramUser,
    createReferralCommission,
    getReferrerCommissions,
} = require('../../src/services/cms/telegramUsers.api');

// ── Mock the _client module ─────────────────────────────────
jest.mock('../../src/services/cms/_client', () => {
    const mockClient = {
        get: jest.fn(),
        post: jest.fn(),
    };
    return { cmsClient: mockClient };
});

const { cmsClient } = require('../../src/services/cms/_client');

// ── Helpers ─────────────────────────────────────────────────
beforeEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────
// getOrCreateTelegramUser
// ─────────────────────────────────────────────────────────────
describe('getOrCreateTelegramUser', () => {
    it('should POST /telegram-users and return response data', async () => {
        const payload = {
            userId: 12345,
            username: 'alice',
            firstName: 'Alice',
            lastName: 'W',
            referredBy: 99999,
        };
        const mockResponse = { data: { data: { userId: 12345, referralCode: 'ABCD1234' } } };
        cmsClient.post.mockResolvedValue(mockResponse);

        const result = await getOrCreateTelegramUser(payload);

        expect(cmsClient.post).toHaveBeenCalledWith('/telegram-users', payload);
        expect(result).toEqual(mockResponse.data);
    });

    it('should propagate errors from cmsClient', async () => {
        cmsClient.post.mockRejectedValue(new Error('Network Error'));

        await expect(getOrCreateTelegramUser({ userId: 1 })).rejects.toThrow('Network Error');
    });
});

// ─────────────────────────────────────────────────────────────
// getUserByReferralCode
// ─────────────────────────────────────────────────────────────
describe('getUserByReferralCode', () => {
    it('should GET /telegram-users/by-code/:code', async () => {
        const mockResponse = { data: { data: { userId: 99999, referralCode: 'REF12345' } } };
        cmsClient.get.mockResolvedValue(mockResponse);

        const result = await getUserByReferralCode('REF12345');

        expect(cmsClient.get).toHaveBeenCalledWith('/telegram-users/by-code/REF12345');
        expect(result).toEqual(mockResponse.data);
    });

    it('should encode special characters in the code', async () => {
        cmsClient.get.mockResolvedValue({ data: {} });

        await getUserByReferralCode('A B/C');

        expect(cmsClient.get).toHaveBeenCalledWith('/telegram-users/by-code/A%20B%2FC');
    });

    it('should propagate 404 errors', async () => {
        const err = new Error('Not Found');
        err.response = { status: 404 };
        cmsClient.get.mockRejectedValue(err);

        await expect(getUserByReferralCode('INVALID')).rejects.toThrow('Not Found');
    });
});

// ─────────────────────────────────────────────────────────────
// getTelegramUser
// ─────────────────────────────────────────────────────────────
describe('getTelegramUser', () => {
    it('should GET /telegram-users/:userId', async () => {
        const mockData = {
            data: {
                data: {
                    userId: 12345,
                    referralCode: 'ABCD1234',
                    commissionPercent: 10,
                    totalReferrals: 3,
                    totalCommissionEarned: 25.5,
                    totalCommissionPending: 5.0,
                },
            },
        };
        cmsClient.get.mockResolvedValue(mockData);

        const result = await getTelegramUser(12345);

        expect(cmsClient.get).toHaveBeenCalledWith('/telegram-users/12345');
        expect(result).toEqual(mockData.data);
    });
});

// ─────────────────────────────────────────────────────────────
// createReferralCommission
// ─────────────────────────────────────────────────────────────
describe('createReferralCommission', () => {
    it('should POST /referral-commissions with payload', async () => {
        const payload = {
            orderId: 'order123',
            orderCode: '#OTC-001',
            referrerId: 99999,
            referrerUsername: 'referrer_user',
            referredUserId: 12345,
            referredUsername: 'referred_user',
            orderFeeAmount: 10,
            commissionPercent: 10,
            commissionAmount: 1,
            currency: 'USD',
            status: 'PENDING',
        };
        const mockResponse = { data: { data: { _id: 'comm1', ...payload } } };
        cmsClient.post.mockResolvedValue(mockResponse);

        const result = await createReferralCommission(payload);

        expect(cmsClient.post).toHaveBeenCalledWith('/referral-commissions', payload);
        expect(result).toEqual(mockResponse.data);
    });
});

// ─────────────────────────────────────────────────────────────
// getReferrerCommissions
// ─────────────────────────────────────────────────────────────
describe('getReferrerCommissions', () => {
    it('should GET /referral-commissions/by-referrer/:userId without params', async () => {
        const mockData = { data: { data: { results: [], page: 1, totalPages: 0 } } };
        cmsClient.get.mockResolvedValue(mockData);

        const result = await getReferrerCommissions(12345);

        expect(cmsClient.get).toHaveBeenCalledWith('/referral-commissions/by-referrer/12345');
        expect(result).toEqual(mockData.data);
    });

    it('should append page, limit, status as query string', async () => {
        const mockData = { data: { data: { results: [], page: 2, totalPages: 3 } } };
        cmsClient.get.mockResolvedValue(mockData);

        const result = await getReferrerCommissions(12345, { page: 2, limit: 5, status: 'PENDING' });

        const calledUrl = cmsClient.get.mock.calls[0][0];
        expect(calledUrl).toContain('/referral-commissions/by-referrer/12345?');
        expect(calledUrl).toContain('page=2');
        expect(calledUrl).toContain('limit=5');
        expect(calledUrl).toContain('status=PENDING');
    });

    it('should omit empty params from query string', async () => {
        cmsClient.get.mockResolvedValue({ data: {} });

        await getReferrerCommissions(999, { page: 1 });

        const calledUrl = cmsClient.get.mock.calls[0][0];
        expect(calledUrl).toContain('page=1');
        expect(calledUrl).not.toContain('limit=');
        expect(calledUrl).not.toContain('status=');
    });

    it('should call without query string when params are empty', async () => {
        cmsClient.get.mockResolvedValue({ data: {} });

        await getReferrerCommissions(999, {});

        expect(cmsClient.get).toHaveBeenCalledWith('/referral-commissions/by-referrer/999');
    });
});
