const { RedisAdapter } = require('@grammyjs/storage-redis');
const { createClient } = require('redis');
const { config } = require('../config');

/**
 * Initial session data factory
 * Returns a fresh session state
 */
function initial() {
  return {
    step: 'IDLE',
    // language will be set after user selects it
    // dynamic CMS state is attached during the order flow:
    // countryData, locationData, feeRuleData, buyFeePercent, sellFeePercent, adminGroupId
  };
}

/**
 * Wrapper around RedisAdapter that renews TTL on every read.
 * Prevents sessions from expiring while the user is still active.
 */
class RenewingRedisAdapter {
  constructor(adapter, client, ttl) {
    this.adapter = adapter;
    this.client = client;
    this.ttl = ttl;
  }

  async read(key) {
    const value = await this.adapter.read(key);
    if (value !== undefined) {
      try {
        await this.client.expire(key, this.ttl);
      } catch (_) {
        // Non-fatal: TTL renewal failed, session still valid until original expiry
      }
    }
    return value;
  }

  async write(key, value) {
    return this.adapter.write(key, value);
  }

  async delete(key) {
    return this.adapter.delete(key);
  }
}

/**
 * Create and initialize Redis client
 * Returns configured RedisAdapter for session storage
 */
async function createRedisAdapter() {
  const client = createClient({
    url: config.REDIS_URL,
  });

  // Handle Redis connection errors
  client.on('error', (err) => {
    console.error('❌ Redis Client Error:', err);
  });

  client.on('connect', () => {
    console.log('🔗 Connecting to Redis...');
  });

  client.on('ready', () => {
    console.log('✅ Redis client ready');
  });

  // Connect to Redis
  await client.connect();

  // Create RedisAdapter with TTL (24 hours)
  const baseAdapter = new RedisAdapter({
    instance: client,
    ttl: config.SESSION_TTL,
  });

  // Wrap with TTL-renewing adapter so reads also extend session lifetime
  const adapter = new RenewingRedisAdapter(
    baseAdapter,
    client,
    config.SESSION_TTL,
  );

  return adapter;
}

module.exports = {
  initial,
  createRedisAdapter,
};
