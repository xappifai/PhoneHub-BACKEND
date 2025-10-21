const Notification = require('../models/Notification.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all notifications for current user
// @route   GET /api/notifications
// @access  Private
exports.getNotifications = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 100, category, isRead } = req.query;
  
  const query = { user: req.user.id };
  
  // Filter by category if provided
  if (category) {
    query.category = category;
  }
  
  // Filter by read status if provided
  if (isRead !== undefined) {
    query.isRead = isRead === 'true';
  }
  
  const notifications = await Notification.find(query)
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit)
    .lean();
  
  const total = await Notification.countDocuments(query);
  const unreadCount = await Notification.getUnreadCount(req.user.id);
  
  res.status(200).json({
    success: true,
    data: notifications,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    },
    unreadCount
  });
});

// @desc    Get notification by ID
// @route   GET /api/notifications/:id
// @access  Private
exports.getNotificationById = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findOne({
    _id: req.params.id,
    user: req.user.id
  });
  
  if (!notification) {
    return next(new ErrorResponse('Notification not found', 404));
  }
  
  res.status(200).json({
    success: true,
    data: notification
  });
});

// @desc    Mark notifications as read
// @route   PUT /api/notifications/mark-read
// @access  Private
exports.markAsRead = asyncHandler(async (req, res, next) => {
  const { ids } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return next(new ErrorResponse('Please provide notification IDs', 400));
  }
  
  await Notification.markAsRead(req.user.id, ids);
  
  res.status(200).json({
    success: true,
    message: 'Notifications marked as read'
  });
});

// @desc    Mark all notifications as read
// @route   PUT /api/notifications/mark-all-read
// @access  Private
exports.markAllAsRead = asyncHandler(async (req, res, next) => {
  await Notification.updateMany(
    { user: req.user.id, isRead: false },
    { isRead: true }
  );
  
  res.status(200).json({
    success: true,
    message: 'All notifications marked as read'
  });
});

// @desc    Delete notifications
// @route   DELETE /api/notifications
// @access  Private
exports.deleteNotifications = asyncHandler(async (req, res, next) => {
  const { ids } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return next(new ErrorResponse('Please provide notification IDs', 400));
  }
  
  await Notification.deleteMany({
    _id: { $in: ids },
    user: req.user.id
  });
  
  res.status(200).json({
    success: true,
    message: 'Notifications deleted successfully'
  });
});

// @desc    Delete notification by ID
// @route   DELETE /api/notifications/:id
// @access  Private
exports.deleteNotification = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findOneAndDelete({
    _id: req.params.id,
    user: req.user.id
  });
  
  if (!notification) {
    return next(new ErrorResponse('Notification not found', 404));
  }
  
  res.status(200).json({
    success: true,
    message: 'Notification deleted successfully'
  });
});

// @desc    Get unread count
// @route   GET /api/notifications/unread-count
// @access  Private
exports.getUnreadCount = asyncHandler(async (req, res, next) => {
  const count = await Notification.getUnreadCount(req.user.id);
  
  res.status(200).json({
    success: true,
    data: { count }
  });
});

// @desc    Create notification (admin/system use)
// @route   POST /api/notifications
// @access  Private (Admin or System)
exports.createNotification = asyncHandler(async (req, res, next) => {
  const { userId, type, category, title, message, actionUrl, metadata } = req.body;
  
  if (!userId || !category || !title || !message) {
    return next(new ErrorResponse('Please provide all required fields', 400));
  }
  
  const notification = await Notification.create({
    user: userId,
    type: type || 'info',
    category,
    title,
    message,
    actionUrl,
    metadata
  });
  
  res.status(201).json({
    success: true,
    data: notification,
    message: 'Notification created successfully'
  });
});

