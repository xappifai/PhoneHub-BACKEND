const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: {
    type: String,
    required: false,
    index: true
  },
  plan: {
    type: String,
    enum: ['Free', 'Basic', 'Pro', 'Premium'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  cycle: {
    type: String,
    enum: ['monthly', 'annual'],
    required: true
  },
  date: {
    type: Date,
    required: true,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['paid', 'failed', 'refunded', 'pending'],
    default: 'pending'
  },
  paymentMethod: String,
  transactionId: String
}, { _id: true });

const subscriptionSchema = new mongoose.Schema({
  // Owner
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  
  // Plan Details
  plan: {
    type: String,
    enum: ['Free', 'Basic', 'Pro', 'Premium'],
    default: 'Free',
    required: true
  },
  
  cycle: {
    type: String,
    enum: ['monthly', 'annual'],
    default: 'monthly'
  },
  
  // Status
  status: {
    type: String,
    enum: ['active', 'cancelled', 'expired', 'suspended'],
    default: 'active',
    index: true
  },
  
  // Dates
  startDate: {
    type: Date,
    default: Date.now
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  cancelledAt: Date,
  graceUntil: Date,
  
  // Auto-renewal
  autoRenew: {
    type: Boolean,
    default: true
  },
  
  // Payment
  stripeCustomerId: String,
  stripeSubscriptionId: String,
  
  // Limits (based on plan)
  limits: {
    maxProducts: {
      type: Number,
      default: 50
    },
    maxTransactionsPerMonth: {
      type: Number,
      default: 100
    },
    customDomain: {
      type: Boolean,
      default: false
    },
    themes: {
      type: Boolean,
      default: false
    },
    analytics: {
      type: Boolean,
      default: false
    },
    apiAccess: {
      type: Boolean,
      default: false
    },
    whiteLabel: {
      type: Boolean,
      default: false
    }
  },
  
  // Usage tracking
  usage: {
    productsCount: {
      type: Number,
      default: 0
    },
    transactionsThisMonth: {
      type: Number,
      default: 0
    },
    lastResetDate: {
      type: Date,
      default: Date.now
    }
  },
  
  // Invoices
  invoices: [invoiceSchema],
  
  // Trial
  trialEndsAt: Date,
  isOnTrial: {
    type: Boolean,
    default: false
  }
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
subscriptionSchema.index({ user: 1, status: 1 });
subscriptionSchema.index({ expiresAt: 1, status: 1 });

// Virtual for days remaining
subscriptionSchema.virtual('daysRemaining').get(function() {
  if (!this.expiresAt) return 0;
  const today = new Date();
  const diff = this.expiresAt.getTime() - today.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Virtual for is expired
subscriptionSchema.virtual('isExpired').get(function() {
  return this.expiresAt < new Date();
});

// Virtual for is active
subscriptionSchema.virtual('isActiveStatus').get(function() {
  return this.status === 'active' && !this.isExpired;
});

// Plan limits configuration
const PLAN_LIMITS = {
  Free: {
    maxProducts: 50,
    maxTransactionsPerMonth: 100,
    customDomain: false,
    themes: false,
    analytics: false,
    apiAccess: false,
    whiteLabel: false
  },
  Basic: {
    maxProducts: 200,
    maxTransactionsPerMonth: 500,
    customDomain: false,
    themes: true,
    analytics: false,
    apiAccess: false,
    whiteLabel: false
  },
  Pro: {
    maxProducts: 1000,
    maxTransactionsPerMonth: -1, // unlimited
    customDomain: true,
    themes: true,
    analytics: true,
    apiAccess: false,
    whiteLabel: false
  },
  Premium: {
    maxProducts: -1, // unlimited
    maxTransactionsPerMonth: -1, // unlimited
    customDomain: true,
    themes: true,
    analytics: true,
    apiAccess: true,
    whiteLabel: true
  }
};

// Method to check if feature is available
subscriptionSchema.methods.hasFeature = function(feature) {
  if (this.status !== 'active' || this.isExpired) {
    return false;
  }
  return this.limits[feature] === true;
};

// Method to check if within product limit
subscriptionSchema.methods.canAddProducts = function(count = 1) {
  if (this.limits.maxProducts === -1) return true; // unlimited
  return (this.usage.productsCount + count) <= this.limits.maxProducts;
};

// Method to check if within transaction limit
subscriptionSchema.methods.canAddTransactions = function(count = 1) {
  if (this.limits.maxTransactionsPerMonth === -1) return true; // unlimited
  return (this.usage.transactionsThisMonth + count) <= this.limits.maxTransactionsPerMonth;
};

// Method to update plan
subscriptionSchema.methods.updatePlan = function(newPlan, cycle = 'monthly') {
  this.plan = newPlan;
  this.cycle = cycle;
  this.limits = PLAN_LIMITS[newPlan];
  
  // Calculate new expiry date
  const months = cycle === 'annual' ? 12 : 1;
  const expiryDate = new Date();
  expiryDate.setMonth(expiryDate.getMonth() + months);
  this.expiresAt = expiryDate;
  
  this.status = 'active';
};

// Method to reset monthly usage
subscriptionSchema.methods.resetMonthlyUsage = function() {
  this.usage.transactionsThisMonth = 0;
  this.usage.lastResetDate = new Date();
};

// Static method to check and reset monthly usage for all subscriptions
subscriptionSchema.statics.resetMonthlyUsageForAll = async function() {
  const today = new Date();
  const subscriptions = await this.find({
    'usage.lastResetDate': { 
      $lt: new Date(today.getFullYear(), today.getMonth(), 1) 
    }
  });
  
  for (const subscription of subscriptions) {
    subscription.resetMonthlyUsage();
    await subscription.save();
  }
};

// Pre-save middleware to set limits based on plan
subscriptionSchema.pre('save', function(next) {
  if (this.isModified('plan')) {
    this.limits = PLAN_LIMITS[this.plan];
  }
  next();
});

// Pre-save middleware to generate invoice number
subscriptionSchema.pre('save', function(next) {
  if (this.isModified('invoices')) {
    this.invoices.forEach(invoice => {
      if (!invoice.invoiceNumber) {
        const date = new Date();
        const year = date.getFullYear().toString().slice(-2);
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const random = Math.random().toString(36).substring(2, 8).toUpperCase();
        invoice.invoiceNumber = `SUB-${year}${month}-${random}`;
      }
    });
  }
  next();
});

module.exports = mongoose.model('Subscription', subscriptionSchema);

