const mongoose = require('mongoose');

module.exports = async () => {
  if (mongoose.connection.readyState === 1) return;
  if (!global.mongoPromise) {
    mongoose.set('strictQuery', true);
    global.mongoPromise = mongoose.connect(process.env.MONGO_URI).catch((err) => {
      global.mongoPromise = null;
      throw err;
    });
  }
  await global.mongoPromise;
  console.log('MongoDB connected');
};
