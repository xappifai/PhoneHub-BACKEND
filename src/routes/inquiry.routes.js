const express = require('express');
const router = express.Router();
const {
  submitInquiry,
  getVendorInquiries,
  getBuyerInquiries,
  getInquiry,
  respondToInquiry,
  closeInquiry,
  getVendorInquiryStats
} = require('../controllers/inquiry.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  validateMongoId,
  paginationValidation,
  validate
} = require('../middleware/validation.middleware');

// Public routes
router.post('/', submitInquiry);

// Protected routes - Vendor
router.get('/vendor', protect, authorize('vendor', 'admin'), paginationValidation, validate, getVendorInquiries);
router.get('/vendor/stats', protect, authorize('vendor', 'admin'), getVendorInquiryStats);

// Protected routes - Buyer
router.get('/buyer', protect, authorize('buyer', 'admin'), paginationValidation, validate, getBuyerInquiries);

// Protected routes - Both
router.get('/:id', protect, validateMongoId, validate, getInquiry);
router.put('/:id/respond', protect, authorize('vendor', 'admin'), validateMongoId, validate, respondToInquiry);
router.put('/:id/close', protect, validateMongoId, validate, closeInquiry);

module.exports = router;

