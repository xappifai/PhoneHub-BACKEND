const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Login history subdocument
const loginHistorySchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },
  ip: String,
  userAgent: String,
  device: String,
  success: Boolean
}, { _id: false });

const userSchema = new mongoose.Schema({
  // Basic Information
  firstName: { type: String, trim: true, maxlength: 100 },
  lastName: { type: String, trim: true, maxlength: 100 },
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true,
    maxlength: [100, 'Name cannot be more than 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Please provide a password'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false // Don't return password by default
  },
  // Verification
  emailVerifiedAt: Date,
  phoneVerifiedAt: Date,
  phone: {
    type: String,
    required: [true, 'Please provide a phone number'],
    match: [/^\+?[0-9]{10,15}$/, 'Please provide a valid phone number']
  },
  
  // Role-based Access
  role: {
    type: String,
    enum: ['buyer', 'vendor', 'admin'],
    default: 'vendor'
  },
  
  // Vendor-specific fields
  businessName: {
    type: String,
    trim: true,
    maxlength: [200, 'Business name cannot be more than 200 characters']
  },
  businessAddress: {
    addressLine1: String,
    addressLine2: String,
    city: String,
    state: String,
    postalCode: String,
    country: {
      type: String,
      default: 'Pakistan'
    }
  },
  location: {
    type: String, // Format: "City, Province"
    trim: true
  },
  
  // Profile
  avatar: {
    url: String,
    public_id: String
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot be more than 500 characters']
  },
  
  // User Settings
  settings: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Additional Profile Data
  businessType: String,
  taxRegistrationNumber: String,
  locations: [{
    name: String,
    address: String,
    city: String,
    country: String,
    isMain: Boolean
  }],
  bankDetails: {
    bankName: String,
    accountTitle: String,
    accountNumber: String,
    iban: String,
    branchCode: String
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending'
  },
  
  // Account Status
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },
  accountStatus: {
    type: String,
    enum: ['active', 'suspended', 'pending', 'inactive'],
    default: 'active'
  },
  
  // Security
  passwordResetToken: String,
  passwordResetExpire: Date,
  emailVerificationToken: String,
  emailVerificationExpire: Date,
  mfaEnabled: { type: Boolean, default: false },
  mfaMethod: { type: String, enum: ['email', 'sms'], default: 'email' },
  
  // Metadata
  lastLogin: Date,
  loginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date,
  loginHistory: [loginHistorySchema],
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for user's subscription (if vendor)
userSchema.virtual('subscription', {
  ref: 'Subscription',
  localField: '_id',
  foreignField: 'user',
  justOne: true
});

// Virtual for user's storefront (if vendor)
userSchema.virtual('storefront', {
  ref: 'Storefront',
  localField: '_id',
  foreignField: 'user',
  justOne: true
});

// Index for better query performance
userSchema.index({ email: 1 });
userSchema.index({ role: 1, accountStatus: 1 });
userSchema.index({ businessName: 'text' });

// Encrypt password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    return next();
  }
  
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Generate JWT Token
userSchema.methods.generateAuthToken = function() {
  return jwt.sign(
    { 
      id: this._id,
      role: this.role,
      email: this.email
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE }
  );
};

// Check if account is locked
userSchema.methods.isLocked = function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
};

// Increment login attempts
userSchema.methods.incLoginAttempts = async function() {
  // If we have a previous lock that has expired, restart at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return await this.updateOne({
      $set: { loginAttempts: 1 },
      $unset: { lockUntil: 1 }
    });
  }
  
  const updates = { $inc: { loginAttempts: 1 } };
  const maxAttempts = 5;
  const lockTime = 30 * 60 * 1000; // 30 minutes per FR-AUTH-1.11
  
  // Lock account after max attempts
  if (this.loginAttempts + 1 >= maxAttempts && !this.isLocked()) {
    updates.$set = { lockUntil: Date.now() + lockTime };
  }
  
  return await this.updateOne(updates);
};

// Reset login attempts
userSchema.methods.resetLoginAttempts = async function() {
  return await this.updateOne({
    $set: { loginAttempts: 0 },
    $unset: { lockUntil: 1 }
  });
};

module.exports = mongoose.model('User', userSchema);

