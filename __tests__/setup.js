// Set dummy env vars BEFORE any require() pulls in dotenv
process.env.BOT_TOKEN = 'test-bot-token';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.CMS_API_URL = 'http://localhost:3000';
process.env.CMS_SECURITY_CODE = 'test-security-code';
process.env.ADMIN_GROUP_ID = '-100123456';
process.env.ADMIN_IDS = '111,222';
process.env.EXCHANGERATE_API_KEY = 'test-key';
process.env.NODE_ENV = 'test';
