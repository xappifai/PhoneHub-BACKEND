const Wishlist = require('../models/Wishlist.model');
const Product = require('../models/Product.model');

// Resilient email sender
const emailService = (() => {
  try {
    return require('./emailService');
  } catch (e) {
    console.warn('Email service not configured');
    return { sendEmail: async () => ({}) };
  }
})();

/**
 * Check wishlist items for price drops and send notifications
 * This function should be called by a scheduled job (cron)
 */
async function checkWishlistPriceDrops() {
  try {
    console.log('[Notification Service] Checking wishlist items for price drops...');
    
    // Find all wishlist items that need checking
    const wishlistItems = await Wishlist.findItemsNeedingPriceCheck();
    
    console.log(`[Notification Service] Found ${wishlistItems.length} wishlist items to check`);
    
    let notificationsSent = 0;
    
    for (const item of wishlistItems) {
      try {
        // Skip if product or buyer is missing
        if (!item.product || !item.buyer) {
          continue;
        }
        
        const currentPrice = item.product.sellingPrice;
        const previousPrice = item.lastNotifiedPrice || item.priceWhenAdded;
        
        // Update last checked timestamp
        item.lastCheckedAt = new Date();
        
        // Add to price history
        if (!item.priceHistory) {
          item.priceHistory = [];
        }
        item.priceHistory.push({
          price: currentPrice,
          checkedAt: new Date()
        });
        
        // Keep only last 30 price checks
        if (item.priceHistory.length > 30) {
          item.priceHistory = item.priceHistory.slice(-30);
        }
        
        await item.save();
        
        // Check for price drop (at least 5% drop or product is now on sale)
        const priceDropPercentage = ((previousPrice - currentPrice) / previousPrice) * 100;
        const isOnSale = item.product.onSale === true;
        
        if ((priceDropPercentage >= 5 || isOnSale) && item.notifyOnPriceDrop) {
          // Send notification
          const emailSent = await sendPriceDropNotification(item, currentPrice, previousPrice, isOnSale);
          
          if (emailSent) {
            // Update last notified price
            item.lastNotifiedPrice = currentPrice;
            await item.save();
            notificationsSent++;
          }
        }
      } catch (itemError) {
        console.error(`[Notification Service] Error processing wishlist item ${item._id}:`, itemError);
      }
    }
    
    console.log(`[Notification Service] Sent ${notificationsSent} price drop notifications`);
    
    return { checked: wishlistItems.length, notificationsSent };
  } catch (error) {
    console.error('[Notification Service] Error in checkWishlistPriceDrops:', error);
    throw error;
  }
}

/**
 * Send price drop notification email to buyer
 */
async function sendPriceDropNotification(wishlistItem, currentPrice, previousPrice, isOnSale) {
  try {
    const product = wishlistItem.product;
    const buyer = wishlistItem.buyer;
    
    if (!buyer || !buyer.email) {
      console.warn(`[Notification Service] Buyer email not found for wishlist item ${wishlistItem._id}`);
      return false;
    }
    
    const priceDropAmount = previousPrice - currentPrice;
    const priceDropPercentage = ((priceDropAmount / previousPrice) * 100).toFixed(1);
    
    const subject = isOnSale 
      ? `🔥 Sale Alert: ${product.name} is now on sale!`
      : `💰 Price Drop Alert: ${product.name}`;
    
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">
            ${isOnSale ? '🔥 Sale Alert!' : '💰 Price Drop!'}
          </h1>
        </div>
        
        <div style="background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #1f2937; margin-top: 0;">
            Great news, ${buyer.name}!
          </h2>
          
          <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
            A product in your wishlist has ${isOnSale ? 'gone on sale' : 'dropped in price'}:
          </p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border: 2px solid #e5e7eb;">
            <h3 style="margin: 0 0 10px 0; color: #1f2937; font-size: 20px;">
              ${product.name}
            </h3>
            <p style="color: #6b7280; margin: 0 0 15px 0;">
              ${product.brand} ${product.model}
            </p>
            
            <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
              <div>
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">Previous Price</p>
                <p style="color: #ef4444; text-decoration: line-through; font-size: 18px; margin: 5px 0;">
                  Rs. ${previousPrice.toLocaleString('en-PK')}
                </p>
              </div>
              
              <div style="font-size: 24px; color: #10b981;">→</div>
              
              <div>
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">Current Price</p>
                <p style="color: #10b981; font-size: 24px; font-weight: bold; margin: 5px 0;">
                  Rs. ${currentPrice.toLocaleString('en-PK')}
                </p>
              </div>
            </div>
            
            <div style="background: #ecfdf5; border: 2px solid #10b981; padding: 15px; border-radius: 6px; margin-top: 15px;">
              <p style="color: #065f46; font-weight: bold; margin: 0; font-size: 18px;">
                💰 You save: Rs. ${priceDropAmount.toLocaleString('en-PK')} (${priceDropPercentage}% off)
              </p>
            </div>
            
            ${isOnSale ? `
              <div style="background: #fef3c7; border: 2px solid #f59e0b; padding: 15px; border-radius: 6px; margin-top: 10px;">
                <p style="color: #92400e; font-weight: bold; margin: 0;">
                  🔥 This product is marked as ON SALE!
                </p>
              </div>
            ` : ''}
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/buyer/dashboard/wishlist" 
               style="background: #3b82f6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; font-size: 16px;">
              View in Wishlist
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
            This notification was sent because you added this product to your wishlist. 
            You can manage your notification preferences in your account settings.
          </p>
        </div>
      </div>
    `;
    
    await emailService.sendEmail({
      email: buyer.email,
      subject,
      html
    });
    
    console.log(`[Notification Service] Price drop notification sent to ${buyer.email} for ${product.name}`);
    return true;
  } catch (error) {
    console.error('[Notification Service] Error sending price drop notification:', error);
    return false;
  }
}

/**
 * Scheduled job to check for price drops
 * Should be called by a cron job (e.g., daily at 9 AM)
 */
async function runDailyPriceCheck() {
  console.log('[Notification Service] Starting daily price check job...');
  
  try {
    const result = await checkWishlistPriceDrops();
    console.log(`[Notification Service] Daily price check completed. Checked: ${result.checked}, Notified: ${result.notificationsSent}`);
    return result;
  } catch (error) {
    console.error('[Notification Service] Daily price check failed:', error);
    throw error;
  }
}

module.exports = {
  checkWishlistPriceDrops,
  runDailyPriceCheck,
  sendPriceDropNotification
};

