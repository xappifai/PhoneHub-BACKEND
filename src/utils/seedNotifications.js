const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const Notification = require('../models/Notification.model');
const User = require('../models/User.model');

// Load env vars from backend directory
dotenv.config({ path: path.join(__dirname, '../../.env') });

const connectDB = async () => {
  try {
    const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
    
    if (!MONGO_URI) {
      console.error('❌ MONGO_URI or MONGODB_URI environment variable is not set');
      console.log('Please create a .env file in the backend directory with MONGO_URI');
      process.exit(1);
    }
    
    await mongoose.connect(MONGO_URI);
    console.log('✅ MongoDB connected...');
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  }
};

const seedNotifications = async () => {
  try {
    await connectDB();

    // Get all vendor users
    const vendors = await User.find({ role: 'vendor' }).limit(10);

    if (vendors.length === 0) {
      console.log('No vendors found. Please create vendor users first.');
      process.exit(0);
    }

    // Clear existing notifications for these vendors
    await Notification.deleteMany({ user: { $in: vendors.map(v => v._id) } });
    console.log('Cleared existing notifications...');

    const notificationTemplates = [
      {
        type: 'warning',
        category: 'inventory',
        title: 'Low Stock Alert',
        message: 'iPhone 15 Pro Max has reached minimum stock level. Current quantity: 2',
        actionUrl: '/vendor/dashboard/inventory'
      },
      {
        type: 'info',
        category: 'inquiry',
        title: 'New Customer Inquiry',
        message: 'You have a new inquiry about Samsung Galaxy S24 Ultra',
        actionUrl: '/vendor/dashboard/inquiries'
      },
      {
        type: 'success',
        category: 'sales',
        title: 'Daily Sales Summary',
        message: 'You made Rs. 125,000 in sales today with 8 transactions'
      },
      {
        type: 'warning',
        category: 'subscription',
        title: 'Subscription Renewal Reminder',
        message: 'Your Pro subscription will expire in 3 days. Renew now to continue accessing premium features.',
        actionUrl: '/vendor/dashboard/subscriptions'
      },
      {
        type: 'info',
        category: 'system',
        title: 'New Feature Available',
        message: 'Check out our new Advanced Reports feature with PDF export capability!'
      },
      {
        type: 'warning',
        category: 'inventory',
        title: 'Out of Stock',
        message: 'AirPods Pro 2nd Gen is now out of stock. Restock soon to avoid losing sales.',
        actionUrl: '/vendor/dashboard/inventory'
      },
      {
        type: 'success',
        category: 'sales',
        title: 'Payment Received',
        message: 'Payment of Rs. 45,000 received for order #12345'
      },
      {
        type: 'info',
        category: 'inquiry',
        title: 'Inquiry Response Needed',
        message: 'Customer is waiting for your response about MacBook Air M2',
        actionUrl: '/vendor/dashboard/inquiries'
      },
      {
        type: 'error',
        category: 'system',
        title: 'Failed Payment',
        message: 'Your subscription payment failed. Please update your payment method.',
        actionUrl: '/vendor/dashboard/subscriptions'
      },
      {
        type: 'success',
        category: 'sales',
        title: 'Weekly Sales Report',
        message: 'Your weekly sales report is ready. Total revenue: Rs. 450,000'
      }
    ];

    const notifications = [];
    
    // Create notifications for each vendor
    for (const vendor of vendors) {
      // Add random notifications for each vendor
      const numNotifications = Math.floor(Math.random() * 5) + 3; // 3-7 notifications per vendor
      
      for (let i = 0; i < numNotifications; i++) {
        const template = notificationTemplates[Math.floor(Math.random() * notificationTemplates.length)];
        const hoursAgo = Math.random() * 168; // Random time within last 7 days
        const isRead = Math.random() > 0.5; // 50% chance of being read
        
        notifications.push({
          user: vendor._id,
          type: template.type,
          category: template.category,
          title: template.title,
          message: template.message,
          actionUrl: template.actionUrl,
          isRead: isRead,
          createdAt: new Date(Date.now() - hoursAgo * 60 * 60 * 1000)
        });
      }
    }

    // Insert all notifications
    await Notification.insertMany(notifications);

    console.log(`✅ Successfully seeded ${notifications.length} notifications for ${vendors.length} vendors`);
    console.log('Sample breakdown:');
    console.log(`  - Unread: ${notifications.filter(n => !n.isRead).length}`);
    console.log(`  - Read: ${notifications.filter(n => n.isRead).length}`);
    console.log(`  - Categories:`);
    console.log(`    - Inventory: ${notifications.filter(n => n.category === 'inventory').length}`);
    console.log(`    - Inquiries: ${notifications.filter(n => n.category === 'inquiry').length}`);
    console.log(`    - Sales: ${notifications.filter(n => n.category === 'sales').length}`);
    console.log(`    - Subscription: ${notifications.filter(n => n.category === 'subscription').length}`);
    console.log(`    - System: ${notifications.filter(n => n.category === 'system').length}`);

    process.exit(0);
  } catch (error) {
    console.error('Error seeding notifications:', error);
    process.exit(1);
  }
};

// Run seeder if this file is executed directly
if (require.main === module) {
  seedNotifications();
}

module.exports = seedNotifications;

