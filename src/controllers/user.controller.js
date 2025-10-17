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
  if (!url || !/^https?:\/\//.test(url)) {
    return next(new ErrorResponse('Please provide a valid image URL', 400));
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

