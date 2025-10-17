const mongoose = require('mongoose');

const inventoryHistorySchema = new mongoose.Schema({
  // References
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  
  // Event Type
  type: {
    type: String,
    enum: ['add', 'update', 'delete', 'sale', 'adjustment', 'return'],
    required: true,
    index: true
  },
  
  // Changes
  quantityChange: {
    type: Number,
    default: 0
  },
  previousQuantity: Number,
  newQuantity: Number,
  
  // Details
  changes: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  
  // Context
  note: {
    type: String,
    maxlength: [500, 'Note cannot be more than 500 characters']
  },
  
  // Related transaction (if type is 'sale')
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  },
  
  // Who made the change
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Timestamp
  timestamp: {
    type: Date,
    default: Date.now,
    required: true,
    index: true
  }
  
}, {
  timestamps: false // Using custom timestamp field
});

// Compound indexes for better query performance
inventoryHistorySchema.index({ user: 1, timestamp: -1 });
inventoryHistorySchema.index({ product: 1, timestamp: -1 });
inventoryHistorySchema.index({ user: 1, type: 1, timestamp: -1 });

// Static method to log inventory change
inventoryHistorySchema.statics.logChange = async function(data) {
  const {
    user,
    product,
    type,
    quantityChange,
    previousQuantity,
    newQuantity,
    changes,
    note,
    transaction,
    performedBy
  } = data;
  
  return await this.create({
    user,
    product,
    type,
    quantityChange,
    previousQuantity,
    newQuantity,
    changes,
    note,
    transaction,
    performedBy: performedBy || user,
    timestamp: new Date()
  });
};

// Static method to get history for a product
inventoryHistorySchema.statics.getProductHistory = function(productId, limit = 50) {
  return this.find({ product: productId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .populate('performedBy', 'name email')
    .populate('transaction', 'invoiceNumber amount');
};

// Static method to get history for a user
inventoryHistorySchema.statics.getUserHistory = function(userId, filters = {}) {
  const query = { user: userId, ...filters };
  
  return this.find(query)
    .sort({ timestamp: -1 })
    .populate('product', 'name brand model sku')
    .populate('transaction', 'invoiceNumber amount');
};

module.exports = mongoose.model('InventoryHistory', inventoryHistorySchema);

