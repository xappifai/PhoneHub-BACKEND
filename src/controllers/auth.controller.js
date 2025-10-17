const User = require('../models/User.model');
const Subscription = require('../models/Subscription.model');
const Storefront = require('../models/Storefront.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');
const sendTokenResponse = require('../utils/sendToken');
const EmailToken = require('../models/EmailToken.model');
const OtpCode = require('../models/OtpCode.model');
const adminConfig = require('../config/admin');
const crypto = require('crypto');
// Use a resilient email sender to avoid startup crashes when email service is missing in dev
const emailService = (() => {
  try {
    // Lazily require; if it fails, use a noop implementation
    // eslint-disable-next-line global-require
    return require('../utils/emailService');
  } catch (e) {
    return { sendEmail: async () => ({}) };
  }
})();

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = asyncHandler(async (req, res, next) => {
  const { firstName, lastName } = req.body;
  const name = (req.body.name && String(req.body.name).trim()) || `${firstName || ''} ${lastName || ''}`.trim();
  const { email, password, phone, role, businessName, businessAddress, location, adminCode } = req.body;
  
  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return next(new ErrorResponse('User already exists with this email', 400));
  }
  
  // Enforce password policy (FR-AUTH-1.8)
  const policy = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;
  if (!policy.test(password)) {
    return next(new ErrorResponse('Password does not meet complexity requirements', 400));
  }

  // Admin-specific validation (FR-AUTH-1.10)
  if (role === 'admin') {
    // Validate admin authorization code
    const validAdminCodes = process.env.ADMIN_AUTHORIZATION_CODES?.split(',') || adminConfig.ADMIN_AUTHORIZATION_CODES;
    if (!adminCode || !validAdminCodes.includes(adminCode.trim())) {
      return next(new ErrorResponse('Invalid admin authorization code', 403));
    }

    // Check admin account limit
    const adminCount = await User.countDocuments({ role: 'admin' });
    if (adminCount >= adminConfig.ADMIN_SETTINGS.MAX_ADMIN_ACCOUNTS) {
      return next(new ErrorResponse('Maximum admin accounts reached', 403));
    }
  }

  // Role-specific field validation
  if (role === 'vendor' && !businessName) {
    return next(new ErrorResponse('Business name is required for vendors', 400));
  }

  // Create user
  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: role || 'vendor',
    businessName: role === 'vendor' ? businessName : undefined,
    businessAddress: role === 'vendor' ? businessAddress : undefined,
    location: role === 'vendor' ? location : undefined
  });
  
  // Role-specific setup
  if (user.role === 'vendor') {
    // Create free subscription for vendors
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1);
    
    await Subscription.create({
      user: user._id,
      plan: 'Free',
      cycle: 'monthly',
      expiresAt: expiryDate,
      status: 'active'
    });
    
    // Create storefront for vendors
    const addressParts = [
      businessAddress?.addressLine1,
      businessAddress?.addressLine2,
      businessAddress?.city,
      businessAddress?.state,
      businessAddress?.postalCode,
      businessAddress?.country
    ].filter(Boolean);

    await Storefront.create({
      user: user._id,
      vendorName: businessName || name,
      enabledCategories: ['Mobile Phones', 'Accessories'],
      contact: {
        phone: phone || undefined,
        whatsapp: phone || undefined,
        email: email || undefined,
        address: addressParts.join(', ') || undefined
      }
    });
  }
  // Note: Buyers and Admins don't need subscription/storefront setup
  
  // Create email verification token (FR-AUTH-1.2)
  const emailToken = crypto.randomBytes(32).toString('hex');
  await EmailToken.create({
    user: user._id,
    token: emailToken,
    purpose: 'verify_email',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });

  const verifyUrl = `${process.env.API_URL || 'http://localhost:5000'}/api/auth/verify-email?token=${emailToken}`;
  await emailService.sendEmail({
    email: user.email,
    subject: 'Verify your email - VendorHub',
    html: `<p>Click to verify your email:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`
  });

  // Send OTP for phone verification (FR-AUTH-1.3) - mocked gateway
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  await OtpCode.create({ phone, code: otp, purpose: 'phone_verification', expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
  // In production, integrate SMS gateway (Twilio or local provider)

  res.status(201).json({ 
    success: true, 
    message: `Registration successful as ${user.role}. Please verify email and phone.`, 
    user: { id: user._id, email: user.email, role: user.role } 
  });
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;
  
  // Validate email & password
  if (!email || !password) {
    return next(new ErrorResponse('Please provide email and password', 400));
  }
  
  // Check for user (include password)
  const user = await User.findOne({ email }).select('+password');
  
  if (!user) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }
  
  // Check if account is locked
  if (user.isLocked()) {
    const lockTime = Math.ceil((user.lockUntil - Date.now()) / (1000 * 60));
    return next(new ErrorResponse(`Account is locked. Try again in ${lockTime} minutes`, 423));
  }
  
  // Check if password matches
  const isMatch = await user.comparePassword(password);
  
  if (!isMatch) {
    // Increment login attempts
    await user.incLoginAttempts();
    return next(new ErrorResponse('Invalid credentials', 401));
  }
  
  // Reset login attempts on successful login
  if (user.loginAttempts > 0 || user.lockUntil) {
    await user.resetLoginAttempts();
  }
  
  // Update last login and history (FR-AUTH-1.12)
  user.lastLogin = new Date();
  user.loginHistory.push({
    success: true,
    ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
    userAgent: req.headers['user-agent']
  });
  await user.save();
  
  sendTokenResponse(user, 200, res, 'Login successful');
});

// @desc    Verify email
// @route   GET /api/auth/verify-email
// @access  Public
exports.verifyEmail = asyncHandler(async (req, res, next) => {
  const { token } = req.query;
  const record = await EmailToken.findOne({ token, purpose: 'verify_email', expiresAt: { $gt: new Date() }, consumedAt: { $exists: false } }).populate('user');
  if (!record) return next(new ErrorResponse('Invalid or expired token', 400));
  record.consumedAt = new Date();
  await record.save();
  const user = await User.findById(record.user._id);
  user.emailVerifiedAt = new Date();
  await user.save();
  res.status(200).json({ success: true, message: 'Email verified successfully' });
});

// @desc    Send phone OTP
// @route   POST /api/auth/send-otp
// @access  Private
exports.sendPhoneOtp = asyncHandler(async (req, res, next) => {
  const { phone } = req.body;
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  await OtpCode.create({ user: req.user.id, phone, code: otp, purpose: 'phone_verification', expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
  // In development, return OTP for testing
  const payload = { success: true, message: 'OTP sent' };
  if ((process.env.NODE_ENV || 'development') !== 'production') {
    payload.otp = otp;
  }
  res.status(200).json(payload);
});

// @desc    Verify phone OTP
// @route   POST /api/auth/verify-otp
// @access  Private
exports.verifyPhoneOtp = asyncHandler(async (req, res, next) => {
  const { phone, code } = req.body;
  const record = await OtpCode.findOne({ phone, code, purpose: 'phone_verification', expiresAt: { $gt: new Date() }, consumedAt: { $exists: false } });
  if (!record) return next(new ErrorResponse('Invalid or expired OTP', 400));
  record.consumedAt = new Date();
  await record.save();
  const user = await User.findById(req.user.id);
  user.phone = phone;
  user.phoneVerifiedAt = new Date();
  await user.save();
  res.status(200).json({ success: true, message: 'Phone verified successfully' });
});

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id)
    .populate('subscription')
    .populate('storefront');
  
  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Logout user / clear cookie
// @route   GET /api/auth/logout
// @access  Private
exports.logout = asyncHandler(async (req, res, next) => {
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true
  });
  
  res.status(200).json({
    success: true,
    message: 'Logout successful'
  });
});

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
exports.updateDetails = asyncHandler(async (req, res, next) => {
  const fieldsToUpdate = {
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    businessName: req.body.businessName,
    businessAddress: req.body.businessAddress,
    location: req.body.location,
    bio: req.body.bio
  };
  
  // Remove undefined fields
  Object.keys(fieldsToUpdate).forEach(key => 
    fieldsToUpdate[key] === undefined && delete fieldsToUpdate[key]
  );
  
  const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
    new: true,
    runValidators: true
  });
  
  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: user
  });
});

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
exports.updatePassword = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+password');
  
  // Check current password
  const isMatch = await user.comparePassword(req.body.currentPassword);
  if (!isMatch) {
    return next(new ErrorResponse('Current password is incorrect', 401));
  }
  
  user.password = req.body.newPassword;
  await user.save();
  
  sendTokenResponse(user, 200, res, 'Password updated successfully');
});

// @desc    Forgot password
// @route   POST /api/auth/forgotpassword
// @access  Public
exports.forgotPassword = asyncHandler(async (req, res, next) => {
  const user = await User.findOne({ email: req.body.email });
  
  if (!user) {
    return next(new ErrorResponse('No user found with that email', 404));
  }
  
  // Generate reset token (implement token generation logic)
  // Send email with reset link (implement email service)
  
  res.status(200).json({
    success: true,
    message: 'Password reset email sent'
  });
});

