const mongoose = require('mongoose');

const wishlistSchema = new mongoose.Schema({
  // Buyer reference
  buyer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Product reference
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  
  // Price tracking for sale alerts
  priceWhenAdded: {
    type: Number,
    required: true
  },
  
  lastNotifiedPrice: {
    type: Number
  },
  
  // Notification preferences
  notifyOnPriceDrop: {
    type: Boolean,
    default: true
  },
  
  notifyOnSale: {
    type: Boolean,
    default: true
  },
  
  // Metadata
  addedAt: {
    type: Date,
    default: Date.now
  },
  
  lastCheckedAt: Date,
  
  priceHistory: [{
    price: Number,
    checkedAt: Date
  }]
  
}, {
  timestamps: true
});

// Compound unique index to prevent duplicate wishlist entries
wishlistSchema.index({ buyer: 1, product: 1 }, { unique: true });

// Index for efficient queries
wishlistSchema.index({ buyer: 1, createdAt: -1 });
wishlistSchema.index({ product: 1 });

// Virtual for price drop percentage
wishlistSchema.virtual('priceDropPercentage').get(function() {
  if (!this.priceWhenAdded || !this.lastNotifiedPrice) return 0;
  return ((this.priceWhenAdded - this.lastNotifiedPrice) / this.priceWhenAdded) * 100;
});

// Method to check if price has dropped
wishlistSchema.methods.hasPriceDropped = function(currentPrice) {
  return currentPrice < this.priceWhenAdded;
};

// Method to check if product is now on sale
wishlistSchema.methods.isOnSale = async function() {
  const product = await mongoose.model('Product').findById(this.product);
  return product && product.onSale === true;
};

// Static method to find items needing price check
wishlistSchema.statics.findItemsNeedingPriceCheck = function() {
  const oneDayAgo = new Date();
  oneDayAgo.setDate(oneDayAgo.getDate() - 1);
  
  return this.find({
    $or: [
      { lastCheckedAt: { $exists: false } },
      { lastCheckedAt: { $lt: oneDayAgo } }
    ]
  }).populate('product').populate('buyer', 'email name');
};

// Static method to get buyer's wishlist with product details
wishlistSchema.statics.getBuyerWishlist = function(buyerId) {
  return this.find({ buyer: buyerId })
    .populate({
      path: 'product',
      populate: {
        path: 'user',
        select: 'businessName location phone email'
      }
    })
    .sort({ createdAt: -1 });
};

module.exports = mongoose.model('Wishlist', wishlistSchema);

