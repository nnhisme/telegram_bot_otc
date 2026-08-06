const { MongoClient } = require('mongodb');
const { config } = require('../config');

/**
 * MongoDB Service
 * Quản lý kết nối và các thao tác với MongoDB
 */

let client = null;
let db = null;

/**
 * Connect to MongoDB
 */
async function connectMongoDB() {
  try {
    if (db) {
      return db; // Already connected
    }

    console.log('🔧 Connecting to MongoDB...');
    client = new MongoClient(config.MONGODB_URL, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      heartbeatFrequencyMS: 10000,
      retryWrites: true,
      retryReads: true,
    });
    await client.connect();

    db = client.db();

    // Handle connection events for auto-reconnect awareness
    client.on('close', () => {
      console.warn('⚠️ MongoDB connection closed, will reconnect on next operation');
      db = null;
    });

    client.on('topologyOpening', () => {
      console.log('🔄 MongoDB reconnecting...');
    });

    console.log('✅ MongoDB connected successfully');

    // Create indexes
    await createIndexes();

    return db;
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    throw error;
  }
}

/**
 * Create indexes for collections
 */
async function createIndexes() {
  try {
    const ordersCollection = db.collection('orders');

    // Index on orderCode for fast lookup
    await ordersCollection.createIndex({ orderCode: 1 }, { unique: true });

    // Index on userId for user's order history
    await ordersCollection.createIndex({ userId: 1 });

    // Index on createdAt for time-based queries
    await ordersCollection.createIndex({ createdAt: -1 });

    // Index on status for filtering
    await ordersCollection.createIndex({ status: 1 });

    console.log('✅ MongoDB indexes created');
  } catch (error) {
    console.error('⚠️ Error creating indexes:', error.message);
  }
}

/**
 * Get database instance
 */
function getDatabase() {
  if (!db) {
    throw new Error('MongoDB not connected. Call connectMongoDB() first.');
  }
  return db;
}

/**
 * Save order to MongoDB
 * @param {Object} orderData - Order data to save
 * @returns {Object} Saved order
 */
async function saveOrder(orderData) {
  try {
    const database = getDatabase();
    const ordersCollection = database.collection('orders');

    const order = {
      ...orderData,
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'PENDING', // Đơn hàng chờ duyệt
    };

    const result = await ordersCollection.insertOne(order);
    console.log(`✅ Order saved to MongoDB: ${orderData.orderCode}`);

    return { ...order, _id: result.insertedId };
  } catch (error) {
    console.error('❌ Error saving order:', error);
    throw error;
  }
}

/**
 * Get order by order code
 * @param {string} orderCode - Order code
 * @returns {Object|null} Order data
 */
async function getOrderByCode(orderCode) {
  try {
    const database = getDatabase();
    const ordersCollection = database.collection('orders');

    const order = await ordersCollection.findOne({ orderCode });
    return order;
  } catch (error) {
    console.error('❌ Error getting order:', error);
    throw error;
  }
}

/**
 * Get user's orders
 * @param {number} userId - User's Telegram ID
 * @param {number} limit - Number of orders to return
 * @returns {Array} Array of orders
 */
async function getUserOrders(userId, limit = 10) {
  try {
    const database = getDatabase();
    const ordersCollection = database.collection('orders');

    const orders = await ordersCollection
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return orders;
  } catch (error) {
    console.error('❌ Error getting user orders:', error);
    throw error;
  }
}

/**
 * Get all orders (for admin)
 * @param {Object} filter - Filter options
 * @param {number} limit - Number of orders to return
 * @returns {Array} Array of orders
 */
async function getAllOrders(filter = {}, limit = 100) {
  try {
    const database = getDatabase();
    const ordersCollection = database.collection('orders');

    const orders = await ordersCollection
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return orders;
  } catch (error) {
    console.error('❌ Error getting all orders:', error);
    throw error;
  }
}

/**
 * Update order status
 * @param {string} orderCode - Order code
 * @param {string} status - New status
 * @returns {Object} Updated order
 */
async function updateOrderStatus(orderCode, status) {
  try {
    const database = getDatabase();
    const ordersCollection = database.collection('orders');

    const result = await ordersCollection.findOneAndUpdate(
      { orderCode },
      {
        $set: {
          status,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );

    console.log(`✅ Order ${orderCode} status updated to: ${status}`);
    return result.value;
  } catch (error) {
    console.error('❌ Error updating order status:', error);
    throw error;
  }
}

/**
 * Close MongoDB connection
 */
async function closeMongoDB() {
  try {
    if (client) {
      await client.close();
      client = null;
      db = null;
      console.log('✅ MongoDB connection closed');
    }
  } catch (error) {
    console.error('❌ Error closing MongoDB:', error);
  }
}

module.exports = {
  connectMongoDB,
  getDatabase,
  saveOrder,
  getOrderByCode,
  getUserOrders,
  getAllOrders,
  updateOrderStatus,
  closeMongoDB,
};
