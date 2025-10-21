const mongoose = require('mongoose');

const productImageSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true
  },
  public_id: String,
  name: String,
  size: Number
}, { _id: true });

const productVariantSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  sku: String,
  price: Number,
  quantity: {
    type: Number,
    default: 0
  }
}, { _id: true });

const productSchema = new mongoose.Schema({
  // Owner
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Basic Information
  name: {
    type: String,
    required: [true, 'Please provide a product name'],
    trim: true,
    maxlength: [200, 'Product name cannot be more than 200 characters']
  },
  brand: {
    type: String,
    required: [true, 'Please provide a brand name'],
    trim: true,
    index: true
  },
  model: {
    type: String,
    required: [true, 'Please provide a model name'],
    trim: true
  },
  
  // Category
  category: {
    type: String,
    required: [true, 'Please select a category'],
    enum: [
      'Mobile Phones',
      'Accessories',
      'Smartwatches',
      'Audio Devices',
      'Tablets',
      'Laptops',
      'Custom'
    ],
    index: true
  },
  subcategory: {
    type: String,
    trim: true
  },
  
  // Identification
  sku: {
    type: String,
    required: [true, 'Please provide a SKU'],
    unique: true,
    trim: true,
    uppercase: true,
    index: true
  },
  barcode: {
    type: String,
    trim: true
  },
  
  // Mobile Phone Specific
  imeiNumbers: [{
    type: String,
    trim: true,
    match: [/^\d{15}$/, 'IMEI must be 15 digits']
  }],
  colors: [{
    type: String,
    trim: true
  }],
  individualSellingPrices: [{
    type: Number,
    min: 0
  }],
  individualPurchasePrices: [{
    type: Number,
    min: 0
  }],
  colorVariant: {
    type: String,
    enum: ['same', 'different']
  },
  priceVariant: {
    type: String,
    enum: ['same', 'different']
  },
  purchasePriceVariant: {
    type: String,
    enum: ['same', 'different']
  },
  
  // Description
  description: {
    type: String,
    maxlength: [2000, 'Description cannot be more than 2000 characters']
  },
  
  // Pricing
  purchasePrice: {
    type: Number,
    required: [true, 'Please provide purchase price'],
    min: [0, 'Purchase price cannot be negative']
  },
  sellingPrice: {
    type: Number,
    required: [true, 'Please provide selling price'],
    min: [0, 'Selling price cannot be negative']
  },
  originalPrice: {
    type: Number,
    min: [0, 'Original price cannot be negative']
  },
  
  // Purchase Details (from whom the product was purchased)
  purchaseFromName: {
    type: String,
    trim: true
  },
  purchaseFromPhone: {
    type: String,
    trim: true
  },
  purchaseFromCnic: {
    type: String,
    trim: true
  },
  purchaseFromAddress: {
    type: String,
    trim: true
  },
  
  // Inventory
  quantity: {
    type: Number,
    required: [true, 'Please provide quantity'],
    min: [0, 'Quantity cannot be negative'],
    default: 0
  },
  minStock: {
    type: Number,
    required: [true, 'Please provide minimum stock level'],
    min: [0, 'Minimum stock cannot be negative'],
    default: 0
  },
  
  // Status Flags
  featured: {
    type: Boolean,
    default: false
  },
  onSale: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Images
  images: [productImageSchema],
  
  // Specifications
  specs: {
    type: Map,
    of: String
  },
  features: [{
    type: String,
    trim: true
  }],
  
  // Variants
  variants: [productVariantSchema],
  
  // Analytics
  views: {
    type: Number,
    default: 0
  },
  salesCount: {
    type: Number,
    default: 0
  },
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewsCount: {
    type: Number,
    default: 0
  },
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
productSchema.index({ user: 1, category: 1 });
productSchema.index({ user: 1, isActive: 1 });
productSchema.index({ name: 'text', brand: 'text', description: 'text' });
productSchema.index({ 'imeiNumbers': 1 }, { sparse: true });
productSchema.index({ createdAt: -1 });

// Virtual for stock status
productSchema.virtual('stockStatus').get(function() {
  if (this.quantity === 0) return 'out_of_stock';
  if (this.quantity <= this.minStock) return 'low_stock';
  return 'in_stock';
});

// Virtual for profit margin
productSchema.virtual('profitMargin').get(function() {
  if (this.purchasePrice === 0) return 0;
  return ((this.sellingPrice - this.purchasePrice) / this.purchasePrice) * 100;
});

// Virtual for discount percentage
productSchema.virtual('discountPercentage').get(function() {
  if (!this.originalPrice || this.originalPrice <= this.sellingPrice) return 0;
  return ((this.originalPrice - this.sellingPrice) / this.originalPrice) * 100;
});

// Method to check if product is low in stock
productSchema.methods.isLowStock = function() {
  return this.quantity > 0 && this.quantity <= this.minStock;
};

// Method to check if product is out of stock
productSchema.methods.isOutOfStock = function() {
  return this.quantity === 0;
};

// Method to increment views
productSchema.methods.incrementViews = async function() {
  this.views += 1;
  await this.save();
};

// Static method to get low stock products for a user
productSchema.statics.getLowStockProducts = function(userId) {
  return this.find({
    user: userId,
    isActive: true,
    quantity: { $gt: 0, $lte: this.minStock }
  });
};

// Pre-save middleware to generate SKU if not provided
productSchema.pre('save', function(next) {
  if (!this.sku && this.category === 'Mobile Phones' && this.imeiNumbers.length > 0) {
    // For mobile phones, use first IMEI as SKU if no SKU provided
    this.sku = this.imeiNumbers[0];
  } else if (!this.sku) {
    // Generate SKU from brand and model
    const brandCode = this.brand.substring(0, 3).toUpperCase();
    const modelCode = this.model.replace(/\s+/g, '-').substring(0, 10).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    this.sku = `${brandCode}-${modelCode}-${random}`;
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);

