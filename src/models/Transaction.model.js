const mongoose = require('mongoose');

const transactionProductSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productId: String, // Keep ID for reference even if product is deleted
  name: {
    type: String,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  unitPrice: {
    type: Number,
    required: true,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  }
}, { _id: false });

const transactionSchema = new mongoose.Schema({
  // Owner
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Transaction Type
  type: {
    type: String,
    enum: ['sale', 'expense'],
    required: true,
    index: true
  },
  
  // Date (can be backdated)
  date: {
    type: Date,
    required: true,
    default: Date.now,
    index: true
  },
  
  // Sale-specific fields
  products: [transactionProductSchema],
  customerName: {
    type: String,
    trim: true
  },
  customerPhone: {
    type: String,
    trim: true
  },
  customerEmail: {
    type: String,
    trim: true,
    lowercase: true
  },
  customerCnic: {
    type: String,
    trim: true
  },
  
  // Sale details for inventory tracking
  soldImeiNumbers: [{
    type: String,
    trim: true
  }],
  soldColors: [{
    type: String,
    trim: true
  }],
  purchaseFromName: {
    type: String,
    trim: true
  },
  purchaseFromAddress: {
    type: String,
    trim: true
  },
  profitAmount: {
    type: Number,
    default: 0
  },
  purchaseCost: {
    type: Number,
    default: 0
  },
  
  // Expense-specific fields
  expenseCategory: {
    type: String,
    enum: [
      'Rent',
      'Utilities',
      'Salaries',
      'Marketing',
      'Transportation',
      'Supplies',
      'Taxes',
      'Custom'
    ]
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot be more than 500 characters']
  },
  
  // Common fields
  amount: {
    type: Number,
    required: [true, 'Please provide transaction amount'],
    min: [0, 'Amount cannot be negative']
  },
  
  paymentMethod: {
    type: String,
    enum: ['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer', 'Card Payment', 'Custom'],
    required: true,
    default: 'Cash'
  },
  
  // Status
  status: {
    type: String,
    enum: ['completed', 'pending', 'cancelled', 'refunded'],
    default: 'completed',
    index: true
  },
  
  // Invoice
  invoiceNumber: {
    type: String,
    unique: true,
    sparse: true
  },
  
  // Notes
  notes: {
    type: String,
    maxlength: [1000, 'Notes cannot be more than 1000 characters']
  },
  
  // Metadata
  deleted: {
    type: Boolean,
    default: false,
    index: true
  },
  deleteRequestedByAdmin: {
    type: Boolean,
    default: false
  },
  editedAt: Date,
  editCount: {
    type: Number,
    default: 0
  },
  
  // Taxes and fees
  taxAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  taxPercentage: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes for better query performance
transactionSchema.index({ user: 1, type: 1, date: -1 });
transactionSchema.index({ user: 1, type: 1, status: 1 });
transactionSchema.index({ user: 1, date: -1 });
transactionSchema.index({ invoiceNumber: 1 });

// Virtual for net amount (after tax)
transactionSchema.virtual('netAmount').get(function() {
  return this.amount + this.taxAmount;
});

// Virtual to check if transaction can be edited (within 24 hours)
transactionSchema.virtual('isEditable').get(function() {
  const hoursSinceCreation = (Date.now() - this.createdAt.getTime()) / (1000 * 60 * 60);
  return hoursSinceCreation < 24 && this.status === 'completed' && !this.deleted;
});

// Pre-save middleware to generate invoice number for sales
transactionSchema.pre('save', async function(next) {
  if (this.isNew && this.type === 'sale' && !this.invoiceNumber) {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    this.invoiceNumber = `INV-${year}${month}-${random}`;
  }
  next();
});

// Method to calculate total from products
transactionSchema.methods.calculateTotal = function() {
  if (this.type === 'sale' && this.products.length > 0) {
    return this.products.reduce((sum, item) => sum + item.total, 0);
  }
  return this.amount;
};

// Static method to get totals for a time period
transactionSchema.statics.getTotals = async function(userId, startDate, endDate) {
  const pipeline = [
    {
      $match: {
        user: new mongoose.Types.ObjectId(userId),
        date: { $gte: startDate, $lte: endDate },
        deleted: false,
        status: 'completed'
      }
    },
    {
      $group: {
        _id: '$type',
        total: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    }
  ];
  
  const results = await this.aggregate(pipeline);
  
  const totals = {
    sales: 0,
    salesCount: 0,
    expenses: 0,
    expensesCount: 0,
    profit: 0
  };
  
  results.forEach(result => {
    if (result._id === 'sale') {
      totals.sales = result.total;
      totals.salesCount = result.count;
    } else if (result._id === 'expense') {
      totals.expenses = result.total;
      totals.expensesCount = result.count;
    }
  });
  
  totals.profit = totals.sales - totals.expenses;
  
  return totals;
};

// Static method to get top selling products
transactionSchema.statics.getTopSellingProducts = async function(userId, limit = 10) {
  return this.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(userId),
        type: 'sale',
        deleted: false,
        status: 'completed'
      }
    },
    { $unwind: '$products' },
    {
      $group: {
        _id: '$products.productId',
        name: { $first: '$products.name' },
        totalQuantity: { $sum: '$products.quantity' },
        totalRevenue: { $sum: '$products.total' }
      }
    },
    { $sort: { totalQuantity: -1 } },
    { $limit: limit }
  ]);
};

module.exports = mongoose.model('Transaction', transactionSchema);

