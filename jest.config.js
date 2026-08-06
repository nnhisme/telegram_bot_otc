module.exports = {
    testEnvironment: 'node',
    testMatch: ['**/__tests__/**/*.test.js'],
    collectCoverageFrom: [
        'src/services/cms/telegramUsers.api.js',
        'src/handlers/command.handler.js',
        'src/handlers/admin.handler.js',
        'src/handlers/order/confirm.step.js',
    ],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov'],
    // Prevent dotenv/config loading from crashing
    setupFiles: ['<rootDir>/__tests__/setup.js'],
};
