const express = require('express');
const router = express.Router();
const {
  getMyStorefront,
  updateStorefront,
  getPublicStorefront,
  updateBanner,
  updateLogo,
  getAnalytics,
  recordProductView,
  recordInquiry,
  checkSubdomain
} = require('../controllers/storefront.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

// Public routes
router.get('/public/:identifier', getPublicStorefront);
router.post('/view/:productId', recordProductView);
router.post('/inquiry', recordInquiry);
router.get('/check-subdomain/:subdomain', checkSubdomain);

// Protected vendor routes
router.use(protect);
router.use(authorize('vendor', 'admin'));

router.route('/')
  .get(getMyStorefront)
  .put(updateStorefront);

router.put('/banner', updateBanner);
router.put('/logo', updateLogo);
router.get('/analytics', getAnalytics);

module.exports = router;

