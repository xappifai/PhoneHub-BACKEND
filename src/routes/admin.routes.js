const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getUsers,
  getUser,
  updateUserStatus,
  deleteUser,
  getAllTransactions,
  getAllProducts,
  getRevenueAnalytics,
  getSubscriptionAnalytics,
  getSubscriptions,
  getRecentActivities
} = require('../controllers/admin.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  validateMongoId,
  paginationValidation,
  validate
} = require('../middleware/validation.middleware');

// All routes are protected and require admin role
router.use(protect);
router.use(authorize('admin'));

// Dashboard stats
router.get('/stats', getDashboardStats);

// Analytics
router.get('/analytics/revenue', getRevenueAnalytics);
router.get('/analytics/subscriptions', getSubscriptionAnalytics);

// Activities
router.get('/activities', getRecentActivities);

// User management
router.get('/users', paginationValidation, validate, getUsers);
router.get('/users/:id', validateMongoId, validate, getUser);
router.put('/users/:id/status', validateMongoId, validate, updateUserStatus);
router.delete('/users/:id', validateMongoId, validate, deleteUser);

// Subscription management
router.get('/subscriptions', paginationValidation, validate, getSubscriptions);

// View all transactions
router.get('/transactions', paginationValidation, validate, getAllTransactions);

// View all products
router.get('/products', paginationValidation, validate, getAllProducts);

module.exports = router;

