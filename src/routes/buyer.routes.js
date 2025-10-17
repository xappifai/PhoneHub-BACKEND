const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProduct,
  getVendors,
  getVendor,
  getDashboardStats,
  getCategories,
  getBrands,
  getLocations
} = require('../controllers/buyer.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  validateMongoId,
  paginationValidation,
  validate
} = require('../middleware/validation.middleware');

// Public routes (accessible to all users including buyers and guests)
router.get('/products', paginationValidation, validate, getProducts);
router.get('/products/:id', validateMongoId, validate, getProduct);
router.get('/vendors', paginationValidation, validate, getVendors);
router.get('/vendors/:id', validateMongoId, validate, getVendor);
router.get('/categories', getCategories);
router.get('/brands', getBrands);
router.get('/locations', getLocations);

// Protected routes (require buyer authentication)
router.get('/stats', protect, authorize('buyer', 'admin'), getDashboardStats);

module.exports = router;

