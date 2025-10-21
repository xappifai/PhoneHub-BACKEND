const mongoose = require('mongoose');

const inquirySchema = new mongoose.Schema({
  // Product reference
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  
  // Vendor reference
  vendor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Buyer reference (optional - can be a guest)
  buyer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Buyer Contact Information
  buyerName: {
    type: String,
    required: [true, 'Please provide your name'],
    trim: true,
    maxlength: [100, 'Name cannot be more than 100 characters']
  },
  buyerEmail: {
    type: String,
    required: [true, 'Please provide your email'],
    lowercase: true,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  buyerPhone: {
    type: String,
    trim: true,
    match: [/^\+?[0-9]{10,15}$/, 'Please provide a valid phone number']
  },
  
  // Inquiry Details
  message: {
    type: String,
    required: [true, 'Please provide a message'],
    trim: true,
    maxlength: [1000, 'Message cannot be more than 1000 characters']
  },
  subject: {
    type: String,
    trim: true,
    maxlength: [200, 'Subject cannot be more than 200 characters']
  },
  
  // Inquiry Type
  inquiryType: {
    type: String,
    enum: ['price', 'availability', 'specifications', 'delivery', 'general'],
    default: 'general'
  },
  
  // Status
  status: {
    type: String,
    enum: ['pending', 'responded', 'closed'],
    default: 'pending',
    index: true
  },
  
  // Vendor Response
  response: {
    message: String,
    respondedAt: Date,
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  
  // Metadata
  source: {
    type: String,
    enum: ['storefront', 'marketplace', 'product_page'],
    default: 'marketplace'
  },
  ipAddress: String,
  userAgent: String,
  
  // Read status
  isReadByVendor: {
    type: Boolean,
    default: false
  },
  readByVendorAt: Date,
  
  isReadByBuyer: {
    type: Boolean,
    default: false
  },
  readByBuyerAt: Date,
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
inquirySchema.index({ vendor: 1, status: 1, createdAt: -1 });
inquirySchema.index({ buyer: 1, createdAt: -1 });
inquirySchema.index({ product: 1 });
inquirySchema.index({ buyerEmail: 1 });

// Virtual to check if inquiry has a response
inquirySchema.virtual('hasResponse').get(function() {
  return !!(this.response && this.response.message);
});

// Virtual for days since inquiry
inquirySchema.virtual('daysSinceInquiry').get(function() {
  const now = new Date();
  const diff = now.getTime() - this.createdAt.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
});

// Method to mark as read by vendor
inquirySchema.methods.markAsReadByVendor = async function() {
  if (!this.isReadByVendor) {
    this.isReadByVendor = true;
    this.readByVendorAt = new Date();
    await this.save();
  }
};

// Method to mark as read by buyer
inquirySchema.methods.markAsReadByBuyer = async function() {
  if (!this.isReadByBuyer) {
    this.isReadByBuyer = true;
    this.readByBuyerAt = new Date();
    await this.save();
  }
};

// Method to respond to inquiry
inquirySchema.methods.respond = async function(message, respondedBy) {
  this.response = {
    message,
    respondedAt: new Date(),
    respondedBy
  };
  this.status = 'responded';
  this.isReadByBuyer = false; // Mark as unread for buyer
  await this.save();
};

// Static method to get vendor inquiry statistics
inquirySchema.statics.getVendorStats = async function(vendorId) {
  const stats = await this.aggregate([
    { $match: { vendor: new mongoose.Types.ObjectId(vendorId) } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);
  
  const result = {
    total: 0,
    pending: 0,
    responded: 0,
    closed: 0
  };
  
  stats.forEach(stat => {
    result[stat._id] = stat.count;
    result.total += stat.count;
  });
  
  return result;
};

module.exports = mongoose.model('Inquiry', inquirySchema);

