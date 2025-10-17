const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      // Mongoose 6+ doesn't need these options anymore
      // useNewUrlParser: true,
      // useUnifiedTopology: true,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);

    // Hotfix: drop legacy unique index on invoices.invoiceNumber if it exists
    try {
      const coll = conn.connection.db.collection('subscriptions');
      const indexes = await coll.indexes();
      const legacy = indexes.find(i => i.name === 'invoices.invoiceNumber_1');
      if (legacy && legacy.unique) {
        await coll.dropIndex('invoices.invoiceNumber_1');
        // Recreate as non-unique index to avoid the duplicate error going forward
        await coll.createIndex({ 'invoices.invoiceNumber': 1 }, { name: 'invoices.invoiceNumber_1' });
        console.log('🧹 Fixed legacy unique index invoices.invoiceNumber_1 (recreated as non-unique)');
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('Index check skipped:', e?.message || e);
    }

    // Listen for connection events
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected');
    });

    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err);
    });

    mongoose.connection.on('reconnected', () => {
      console.log('✅ MongoDB reconnected');
    });

  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;

