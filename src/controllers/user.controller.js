const User = require('../models/User.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
exports.getProfile = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id)
    .populate('subscription')
    .populate('storefront');
  
  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
exports.updateProfile = asyncHandler(async (req, res, next) => {
  const fieldsToUpdate = {
    name: req.body.name,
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

// @desc    Set user avatar by URL
// @route   PUT /api/users/avatar
// @access  Private
exports.uploadAvatar = asyncHandler(async (req, res, next) => {
  const url = req.body?.url || req.body?.avatar?.url;
  
  if (!url) {
    return next(new ErrorResponse('Please provide an image URL', 400));
  }
  
  // Accept both HTTP URLs and base64 data URLs
  const isValidUrl = /^https?:\/\//.test(url) || /^data:image\/(png|jpg|jpeg|gif|webp);base64,/.test(url);
  
  if (!isValidUrl) {
    return next(new ErrorResponse('Please provide a valid image URL or base64 data', 400));
  }
  
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { avatar: { url } },
    { new: true }
  );
  
  res.status(200).json({
    success: true,
    message: 'Avatar updated successfully',
    data: user
  });
});

// @desc    Delete user account
// @route   DELETE /api/users/account
// @access  Private
exports.deleteAccount = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  // Soft delete - deactivate account
  user.isActive = false;
  user.accountStatus = 'inactive';
  await user.save();
  
  res.status(200).json({
    success: true,
    message: 'Account deactivated successfully'
  });
});

// @desc    Get user settings
// @route   GET /api/users/settings
// @access  Private
exports.getSettings = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('settings');
  
  // Default settings if not set
  const defaultSettings = {
    notifications: {
      email: {
        lowStockAlerts: true,
        newInquiries: true,
        subscriptionReminders: true,
        salesReports: false,
        systemAnnouncements: true
      },
      sms: {
        lowStockAlerts: true,
        subscriptionReminders: true,
        paymentConfirmations: true
      },
      inApp: {
        all: true
      },
      dailySummary: {
        enabled: false,
        time: '18:00'
      }
    },
    security: {
      twoFactorAuth: false,
      sessionTimeout: 30,
      loginAlerts: true
    },
    preferences: {
      language: 'en',
      timezone: 'Asia/Karachi',
      currency: 'PKR',
      dateFormat: 'DD/MM/YYYY',
      theme: 'system'
    },
    reports: {
      autoExport: false,
      exportFormat: 'excel',
      scheduleWeekly: false,
      scheduleMonthly: false
    }
  };
  
  res.status(200).json({
    success: true,
    data: user.settings || defaultSettings
  });
});

// @desc    Update user settings
// @route   PUT /api/users/settings
// @access  Private
exports.updateSettings = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  user.settings = req.body;
  await user.save();
  
  res.status(200).json({
    success: true,
    message: 'Settings updated successfully',
    data: user.settings
  });
});

// @desc    Change password
// @route   PUT /api/users/change-password
// @access  Private
exports.changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  
  if (!currentPassword || !newPassword) {
    return next(new ErrorResponse('Please provide current and new password', 400));
  }
  
  const user = await User.findById(req.user.id).select('+password');
  
  // Check current password
  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    return next(new ErrorResponse('Current password is incorrect', 401));
  }
  
  // Update password
  user.password = newPassword;
  await user.save();
  
  res.status(200).json({
    success: true,
    message: 'Password changed successfully'
  });
});

