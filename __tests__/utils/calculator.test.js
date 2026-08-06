const { calculateBuyOrder, calculateSellOrder } = require('../../src/utils/calculator');

jest.mock('../../src/services/exchangeRate', () => ({
    getCryptoPriceUSD: jest.fn(),
    getUsdToFiatRate: jest.fn(),
    RateUnavailableError: class RateUnavailableError extends Error { },
    isValidPrice: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
}));

const exchange = require('../../src/services/exchangeRate');

describe('calculator buy/sell calculations', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('BUY: input crypto 10000 USDT -> JPY with 3% fee (1 USDT = 1 USD, 1 USD = 158 JPY)', async () => {
        exchange.getCryptoPriceUSD.mockResolvedValue(1); // USDT = 1 USD
        exchange.getUsdToFiatRate.mockResolvedValue(158); // 1 USD = 158 JPY

        const countryData = { fiat: 'JPY', minAmount: 1, maxAmount: 100000000 };

        const res = await calculateBuyOrder({
            countryCode: 'JP',
            locationCode: '',
            cryptoCode: 'USDT',
            inputAmount: 10000,
            inputType: 'CRYPTO',
            feePercent: 3,
            countryData,
        });

        // Expected: fiat = 10000 * 1 * 158 * 1.03 = 1,627,400 JPY
        expect(res).toBeDefined();
        expect(res.fiatAmount).toBeCloseTo(1627400);
        expect(res.feePercent).toBe(3);
        expect(res.cryptoAmount).toBe(10000);
    });

    test('SELL: input crypto 10000 USDT -> JPY with 3% fee (receive after fee)', async () => {
        exchange.getCryptoPriceUSD.mockResolvedValue(1);
        exchange.getUsdToFiatRate.mockResolvedValue(158);

        const countryData = { fiat: 'JPY', minAmount: 1, maxAmount: 100000000 };

        const res = await calculateSellOrder({
            countryCode: 'JP',
            locationCode: '',
            cryptoCode: 'USDT',
            inputAmount: 10000,
            inputType: 'CRYPTO',
            feePercent: 3,
            countryData,
        });

        // Expected receive: floor((10000 * 1 USD - fee) * 158) = floor(9700 * 158) = 1,532,600 JPY
        expect(res).toBeDefined();
        expect(res.totalFiat).toBe(1532600);
        expect(res.feePercent).toBe(3);
        expect(res.cryptoAmount).toBe(10000);
    });
});
