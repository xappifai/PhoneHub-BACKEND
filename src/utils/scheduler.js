const cron = require('node-cron');
const { runDailyPriceCheck } = require('./notificationService');
const Subscription = require('../models/Subscription.model');

/**
 * Initialize scheduled jobs
 */
function initializeScheduledJobs() {
  console.log('[Scheduler] Initializing scheduled jobs...');
  
  // Daily price check for wishlist items - runs at 9:00 AM PKT every day
  cron.schedule('0 9 * * *', async () => {
    console.log('[Scheduler] Running daily wishlist price check...');
    try {
      await runDailyPriceCheck();
      console.log('[Scheduler] Daily price check completed successfully');
    } catch (error) {
      console.error('[Scheduler] Daily price check failed:', error);
    }
  }, {
    timezone: 'Asia/Karachi'
  });
  
  console.log('[Scheduler] ✓ Daily price check scheduled for 9:00 AM PKT');
  
  // Monthly subscription usage reset - runs at midnight on 1st of each month
  cron.schedule('0 0 1 * *', async () => {
    console.log('[Scheduler] Running monthly subscription usage reset...');
    try {
      await Subscription.resetMonthlyUsageForAll();
      console.log('[Scheduler] Monthly usage reset completed successfully');
    } catch (error) {
      console.error('[Scheduler] Monthly usage reset failed:', error);
    }
  }, {
    timezone: 'Asia/Karachi'
  });
  
  console.log('[Scheduler] ✓ Monthly usage reset scheduled for midnight on 1st of each month');
  
  // Subscription expiry check - runs daily at 6:00 AM PKT
  cron.schedule('0 6 * * *', async () => {
    console.log('[Scheduler] Checking for expired subscriptions...');
    try {
      const Subscription = require('../models/Subscription.model');
      
      // Find subscriptions that expired yesterday
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const expiredSubscriptions = await Subscription.find({
        expiresAt: { $gte: yesterday, $lt: today },
        status: 'active'
      }).populate('user', 'email name businessName');
      
      console.log(`[Scheduler] Found ${expiredSubscriptions.length} expired subscriptions`);
      
      // Set grace period and send notification
      for (const subscription of expiredSubscriptions) {
        const graceDate = new Date();
        graceDate.setDate(graceDate.getDate() + 7); // 7-day grace period
        
        subscription.graceUntil = graceDate;
        await subscription.save();
        
        // Send expiry notification email
        // (Email service implementation would go here)
        console.log(`[Scheduler] Set grace period for subscription ${subscription._id} until ${graceDate.toISOString()}`);
      }
      
      console.log('[Scheduler] Subscription expiry check completed');
    } catch (error) {
      console.error('[Scheduler] Subscription expiry check failed:', error);
    }
  }, {
    timezone: 'Asia/Karachi'
  });
  
  console.log('[Scheduler] ✓ Subscription expiry check scheduled for 6:00 AM PKT daily');
  
  console.log('[Scheduler] All scheduled jobs initialized successfully ✓');
}

/**
 * Manual trigger for price check (for testing)
 */
async function manualPriceCheck() {
  console.log('[Scheduler] Manual price check triggered');
  return await runDailyPriceCheck();
}

module.exports = {
  initializeScheduledJobs,
  manualPriceCheck
};

