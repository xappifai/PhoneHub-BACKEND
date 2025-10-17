const User = require('../models/User.model');
const Product = require('../models/Product.model');
const Transaction = require('../models/Transaction.model');
const Subscription = require('../models/Subscription.model');
const Storefront = require('../models/Storefront.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get dashboard stats
// @route   GET /api/admin/stats
// @access  Private (Admin only)
exports.getDashboardStats = asyncHandler(async (req, res, next) => {
  const [
    totalUsers,
    totalVendors,
    totalBuyers,
    totalProducts,
    totalTransactions,
    activeSubscriptions
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'vendor' }),
    User.countDocuments({ role: 'buyer' }),
    Product.countDocuments({ isActive: true }),
    Transaction.countDocuments({ deleted: false }),
    Subscription.countDocuments({ status: 'active' })
  ]);
  
  // Revenue calculation (sum of all completed transactions)
  const revenueData = await Transaction.aggregate([
    { $match: { type: 'sale', status: 'completed', deleted: false } },
    { $group: { _id: null, totalRevenue: { $sum: '$amount' } } }
  ]);
  
  const totalRevenue = revenueData.length > 0 ? revenueData[0].totalRevenue : 0;
  
  res.status(200).json({
    success: true,
    data: {
      users: {
        total: totalUsers,
        vendors: totalVendors,
        buyers: totalBuyers
      },
      products: totalProducts,
      transactions: totalTransactions,
      subscriptions: activeSubscriptions,
      revenue: totalRevenue
    }
  });
});

// @desc    Get revenue analytics
// @route   GET /api/admin/analytics/revenue
// @access  Private (Admin only)
exports.getRevenueAnalytics = asyncHandler(async (req, res, next) => {
  const { period = '6months' } = req.query;
  
  let dateFilter = {};
  const now = new Date();
  
  switch (period) {
    case '1month':
      dateFilter = { $gte: new Date(now.setMonth(now.getMonth() - 1)) };
      break;
    case '3months':
      dateFilter = { $gte: new Date(now.setMonth(now.getMonth() - 3)) };
      break;
    case '6months':
      dateFilter = { $gte: new Date(now.setMonth(now.getMonth() - 6)) };
      break;
    case '1year':
      dateFilter = { $gte: new Date(now.setFullYear(now.getFullYear() - 1)) };
      break;
  }
  
  const revenueData = await Transaction.aggregate([
    {
      $match: {
        type: 'sale',
        status: 'completed',
        deleted: false,
        date: dateFilter
      }
    },
    {
      $group: {
        _id: {
          year: { $year: '$date' },
          month: { $month: '$date' }
        },
        revenue: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { '_id.year': 1, '_id.month': 1 }
    }
  ]);
  
  // Format data for frontend
  const formattedData = revenueData.map(item => ({
    month: new Date(item._id.year, item._id.month - 1).toLocaleDateString('en-US', { month: 'short' }),
    revenue: item.revenue,
    transactions: item.count
  }));
  
  res.status(200).json({
    success: true,
    data: formattedData
  });
});

// @desc    Get subscription analytics
// @route   GET /api/admin/analytics/subscriptions
// @access  Private (Admin only)
exports.getSubscriptionAnalytics = asyncHandler(async (req, res, next) => {
  const subscriptionData = await Subscription.aggregate([
    {
      $group: {
        _id: '$planName',
        count: { $sum: 1 },
        revenue: { $sum: '$monthlyPrice' }
      }
    },
    {
      $project: {
        plan: '$_id',
        count: 1,
        revenue: 1,
        _id: 0
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
  
  res.status(200).json({
    success: true,
    data: subscriptionData
  });
});

// @desc    Get all subscriptions
// @route   GET /api/admin/subscriptions
// @access  Private (Admin only)
exports.getSubscriptions = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 20, status, plan } = req.query;
  
  const query = {};
  if (status) query.status = status;
  if (plan) query.planName = plan;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const subscriptions = await Subscription.find(query)
    .populate('user', 'name email businessName')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Subscription.countDocuments(query);
  
  res.status(200).json({
    success: true,
    count: subscriptions.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: subscriptions
  });
});

// @desc    Get recent activities
// @route   GET /api/admin/activities
// @access  Private (Admin only)
exports.getRecentActivities = asyncHandler(async (req, res, next) => {
  const { limit = 10 } = req.query;
  
  // Get recent users
  const recentUsers = await User.find({ role: { $in: ['vendor', 'buyer'] } })
    .select('name email role businessName createdAt')
    .sort({ createdAt: -1 })
    .limit(parseInt(limit));
  
  // Get recent transactions
  const recentTransactions = await Transaction.find({ type: 'sale' })
    .populate('user', 'name businessName')
    .select('amount user createdAt')
    .sort({ createdAt: -1 })
    .limit(parseInt(limit));
  
  // Get recent subscription changes
  const recentSubscriptions = await Subscription.find()
    .populate('user', 'name businessName')
    .select('planName status user updatedAt')
    .sort({ updatedAt: -1 })
    .limit(parseInt(limit));
  
  // Format activities
  const activities = [];
  
  recentUsers.forEach(user => {
    activities.push({
      type: 'user_signup',
      message: `New ${user.role} registered: ${user.businessName || user.name}`,
      timestamp: user.createdAt,
      user: user.name
    });
  });
  
  recentTransactions.forEach(transaction => {
    activities.push({
      type: 'transaction',
      message: `Payment received: Rs. ${transaction.amount.toLocaleString()}`,
      timestamp: transaction.createdAt,
      user: transaction.user?.businessName || transaction.user?.name
    });
  });
  
  recentSubscriptions.forEach(subscription => {
    if (subscription.status === 'active' && new Date(subscription.updatedAt) > new Date(Date.now() - 24 * 60 * 60 * 1000)) {
      activities.push({
        type: 'subscription_upgrade',
        message: `Vendor upgraded to ${subscription.planName} plan`,
        timestamp: subscription.updatedAt,
        user: subscription.user?.businessName || subscription.user?.name
      });
    }
  });
  
  // Sort by timestamp and limit
  activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  activities.splice(parseInt(limit));
  
  res.status(200).json({
    success: true,
    data: activities
  });
});

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private (Admin only)
exports.getUsers = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 20, role, status, search } = req.query;
  
  const query = {};
  if (role) query.role = role;
  if (status) query.accountStatus = status;
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { businessName: { $regex: search, $options: 'i' } }
    ];
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const users = await User.find(query)
    .select('-password')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await User.countDocuments(query);
  
  res.status(200).json({
    success: true,
    count: users.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: users
  });
});

// @desc    Get single user
// @route   GET /api/admin/users/:id
// @access  Private (Admin only)
exports.getUser = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.params.id)
    .select('-password')
    .populate('subscription')
    .populate('storefront');
  
  if (!user) {
    return next(new ErrorResponse('User not found', 404));
  }
  
  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user status
// @route   PUT /api/admin/users/:id/status
// @access  Private (Admin only)
exports.updateUserStatus = asyncHandler(async (req, res, next) => {
  const { accountStatus, isActive } = req.body;
  
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { accountStatus, isActive },
    { new: true, runValidators: true }
  ).select('-password');
  
  if (!user) {
    return next(new ErrorResponse('User not found', 404));
  }
  
  res.status(200).json({
    success: true,
    message: 'User status updated successfully',
    data: user
  });
});

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
// @access  Private (Admin only)
exports.deleteUser = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.params.id);
  
  if (!user) {
    return next(new ErrorResponse('User not found', 404));
  }
  
  await user.deleteOne();
  
  res.status(200).json({
    success: true,
    message: 'User deleted successfully'
  });
});

// @desc    Get all transactions (admin view)
// @route   GET /api/admin/transactions
// @access  Private (Admin only)
exports.getAllTransactions = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 50, type, status } = req.query;
  
  const query = { deleted: false };
  if (type) query.type = type;
  if (status) query.status = status;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const transactions = await Transaction.find(query)
    .populate('user', 'name email businessName')
    .sort({ date: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Transaction.countDocuments(query);
  
  res.status(200).json({
    success: true,
    count: transactions.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: transactions
  });
});

// @desc    Get all products (admin view)
// @route   GET /api/admin/products
// @access  Private (Admin only)
exports.getAllProducts = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 50, category } = req.query;
  
  const query = { isActive: true };
  if (category) query.category = category;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const products = await Product.find(query)
    .populate('user', 'name email businessName')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Product.countDocuments(query);
  
  res.status(200).json({
    success: true,
    count: products.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: products
  });
});

// @desc    Get revenue analytics
// @route   GET /api/admin/analytics/revenue
// @access  Private (Admin only)
exports.getRevenueAnalytics = asyncHandler(async (req, res, next) => {
  const { period = 'month' } = req.query;
  
  let groupBy;
  switch (period) {
    case 'day':
      groupBy = { $dateToString: { format: '%Y-%m-%d', date: '$date' } };
      break;
    case 'week':
      groupBy = { $dateToString: { format: '%Y-W%U', date: '$date' } };
      break;
    case 'month':
      groupBy = { $dateToString: { format: '%Y-%m', date: '$date' } };
      break;
    case 'year':
      groupBy = { $dateToString: { format: '%Y', date: '$date' } };
      break;
    default:
      groupBy = { $dateToString: { format: '%Y-%m', date: '$date' } };
  }
  
  const revenueData = await Transaction.aggregate([
    { $match: { type: 'sale', status: 'completed', deleted: false } },
    {
      $group: {
        _id: groupBy,
        revenue: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } },
    { $limit: 30 }
  ]);
  
  res.status(200).json({
    success: true,
    period,
    data: revenueData
  });
});

