const mongoose = require('mongoose');
const env = require('./env');

let isConnected = false;

const connectDB = async (uriOverride, { dbName } = {}) => {
  const uri = uriOverride || env.mongodbUri;
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (mongoose.connection.readyState === 2) return mongoose.connection.asPromise();

  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(uri, {
      dbName,
      autoIndex: true,
      serverSelectionTimeoutMS: 5000,
    });

    isConnected = true;
    if (env.nodeEnv !== 'test') {
      console.log(`[MongoDB] Connected: ${conn.connection.host}/${conn.connection.name}`);
    }
    return conn.connection;
  } catch (err) {
    console.error('[MongoDB] Connection failed:', err.name);
    console.error('[MongoDB] Ensure local MongoDB service is running on 127.0.0.1:27017 or set a valid MongoDB Atlas MONGO_URI in backend/.env.');
    throw err;
  }
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
  }
};

module.exports = { connectDB, disconnectDB };
