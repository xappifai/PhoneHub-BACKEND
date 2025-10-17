/**
 * Application Constants
 */

module.exports = {
  // User Roles
  USER_ROLES: {
    BUYER: 'buyer',
    VENDOR: 'vendor',
    ADMIN: 'admin'
  },
  
  // Account Status
  ACCOUNT_STATUS: {
    ACTIVE: 'active',
    SUSPENDED: 'suspended',
    PENDING: 'pending',
    INACTIVE: 'inactive'
  },
  
  // Product Categories
  PRODUCT_CATEGORIES: [
    'Mobile Phones',
    'Accessories',
    'Smartwatches',
    'Audio Devices',
    'Tablets',
    'Laptops',
    'Custom'
  ],
  
  // Transaction Types
  TRANSACTION_TYPES: {
    SALE: 'sale',
    EXPENSE: 'expense'
  },
  
  // Payment Methods
  PAYMENT_METHODS: [
    'Cash',
    'JazzCash',
    'Easypaisa',
    'Bank Transfer',
    'Card Payment',
    'Custom'
  ],
  
  // Expense Categories
  EXPENSE_CATEGORIES: [
    'Rent',
    'Utilities',
    'Salaries',
    'Marketing',
    'Transportation',
    'Supplies',
    'Taxes',
    'Custom'
  ],
  
  // Transaction Status
  TRANSACTION_STATUS: {
    COMPLETED: 'completed',
    PENDING: 'pending',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded'
  },
  
  // Subscription Plans
  SUBSCRIPTION_PLANS: ['Free', 'Basic', 'Pro', 'Premium'],
  
  // Billing Cycles
  BILLING_CYCLES: {
    MONTHLY: 'monthly',
    ANNUAL: 'annual'
  },
  
  // Storefront Themes
  STOREFRONT_THEMES: [
    'blue',
    'indigo',
    'green',
    'emerald',
    'teal',
    'cyan',
    'purple',
    'pink',
    'orange',
    'slate'
  ],
  
  // File Upload
  MAX_FILE_SIZE: 5 * 1024 * 1024, // 5MB
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  MAX_IMAGES_PER_PRODUCT: 10,
  
  // Pagination
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  
  // Rate Limiting
  RATE_LIMIT: {
    GENERAL: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100
    },
    AUTH: {
      windowMs: 15 * 60 * 1000,
      max: 5
    },
    UPLOAD: {
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 20
    }
  },
  
  // Business Rules
  MAX_LOGIN_ATTEMPTS: 5,
  ACCOUNT_LOCK_TIME: 2 * 60 * 60 * 1000, // 2 hours
  TRANSACTION_EDIT_WINDOW: 24 * 60 * 60 * 1000, // 24 hours
  PASSWORD_MIN_LENGTH: 6,
  
  // Email Templates
  EMAIL_FROM: {
    NOREPLY: 'noreply@vendorhub.pk',
    SUPPORT: 'support@vendorhub.pk',
    BILLING: 'billing@vendorhub.pk'
  }
};

