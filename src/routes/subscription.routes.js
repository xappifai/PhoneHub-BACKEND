const express = require('express');
const router = express.Router();
const {
  getMySubscription,
  updatePlan,
  toggleAutoRenew,
  getInvoices,
  paymentWebhook,
  cancelSubscription,
  checkFeatureAccess
} = require('../controllers/subscription.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const { paymentLimiter } = require('../middleware/rateLimit.middleware');

// Public webhook route
router.post('/payment-webhook', paymentWebhook);

// Protected vendor routes
router.use(protect);
router.use(authorize('vendor', 'admin'));

router.get('/', getMySubscription);
router.put('/plan', paymentLimiter, updatePlan);
router.put('/auto-renew', toggleAutoRenew);
router.get('/invoices', getInvoices);
router.post('/cancel', cancelSubscription);
router.get('/feature/:feature', checkFeatureAccess);

module.exports = router;

