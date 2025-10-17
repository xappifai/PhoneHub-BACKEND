const mongoose = require('mongoose');

const businessHoursSchema = new mongoose.Schema({
  day: {
    type: String,
    enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    required: true
  },
  open: {
    type: String,
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM format']
  },
  close: {
    type: String,
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM format']
  },
  closed: {
    type: Boolean,
    default: false
  }
}, { _id: false });

const storefrontSchema = new mongoose.Schema({
  // Owner
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  
  // Basic Information
  vendorName: {
    type: String,
    required: true,
    trim: true
  },
  subdomain: {
    type: String,
    required: false,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[a-z0-9-]+$/, 'Subdomain can only contain lowercase letters, numbers, and hyphens']
  },
  customDomain: {
    type: String,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true
  },
  
  // Theme & Design
  theme: {
    type: String,
    enum: ['blue', 'indigo', 'green', 'emerald', 'teal', 'cyan', 'purple', 'pink', 'orange', 'slate'],
    default: 'blue'
  },
  banner: {
    url: String,
    public_id: String
  },
  logo: {
    url: String,
    public_id: String
  },
  
  // Content
  description: {
    type: String,
    maxlength: [1000, 'Description cannot be more than 1000 characters']
  },
  about: {
    type: String,
    maxlength: [1000, 'About section cannot be more than 1000 characters']
  },
  
  // Categories
  enabledCategories: [{
    type: String,
    enum: [
      'Mobile Phones',
      'Accessories',
      'Smartwatches',
      'Audio Devices',
      'Tablets',
      'Laptops',
      'Custom'
    ]
  }],
  
  // Contact Information
  contact: {
    phone: String,
    whatsapp: String,
    email: {
      type: String,
      lowercase: true
    },
    address: String
  },
  
  // Business Hours
  hours: [businessHoursSchema],
  
  // Location
  mapEmbedUrl: String,
  
  // Social Media
  socialLinks: {
    facebook: String,
    instagram: String,
    twitter: String,
    youtube: String,
    linkedin: String
  },
  
  // SEO
  metaTitle: String,
  metaDescription: String,
  metaKeywords: [String],
  
  // Analytics
  analytics: {
    pageViews: {
      type: Number,
      default: 0
    },
    productViews: {
      type: Map,
      of: Number
    },
    inquiries: {
      type: Number,
      default: 0
    },
    totalSales: {
      type: Number,
      default: 0
    }
  },
  
  // Status
  isPublished: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Features
  features: {
    showPrices: {
      type: Boolean,
      default: true
    },
    showStock: {
      type: Boolean,
      default: true
    },
    enableWhatsAppInquiry: {
      type: Boolean,
      default: true
    },
    enableContactForm: {
      type: Boolean,
      default: true
    }
  },
  
  // Rating
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewsCount: {
    type: Number,
    default: 0
  }
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
storefrontSchema.index({ subdomain: 1 });
storefrontSchema.index({ customDomain: 1 });
storefrontSchema.index({ isPublished: 1 });

// Virtual for full URL
storefrontSchema.virtual('url').get(function() {
  if (this.customDomain) {
    return `https://${this.customDomain}`;
  }
  return `https://${this.subdomain}.vendorhub.pk`;
});

// Method to increment page views
storefrontSchema.methods.incrementPageViews = async function() {
  this.analytics.pageViews += 1;
  await this.save();
};

// Method to increment product view
storefrontSchema.methods.incrementProductView = async function(productId) {
  if (!this.analytics.productViews) {
    this.analytics.productViews = new Map();
  }
  const currentViews = this.analytics.productViews.get(productId) || 0;
  this.analytics.productViews.set(productId, currentViews + 1);
  await this.save();
};

// Method to increment inquiries
storefrontSchema.methods.incrementInquiries = async function() {
  this.analytics.inquiries += 1;
  await this.save();
};

// Pre-save middleware to generate subdomain if not provided
storefrontSchema.pre('save', async function(next) {
  if (!this.subdomain && this.vendorName) {
    // Generate subdomain from vendor name
    let baseSubdomain = this.vendorName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    
    // Ensure uniqueness
    let subdomain = baseSubdomain;
    let counter = 1;
    
    while (await mongoose.models.Storefront.findOne({ subdomain })) {
      subdomain = `${baseSubdomain}-${counter}`;
      counter++;
    }
    
    this.subdomain = subdomain;
  }
  next();
});

module.exports = mongoose.model('Storefront', storefrontSchema);

