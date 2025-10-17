const Subscription = require('../models/Subscription.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get user's subscription
// @route   GET /api/subscriptions
// @access  Private (Vendor only)
exports.getMySubscription = asyncHandler(async (req, res, next) => {
  let subscription = await Subscription.findOne({ user: req.user.id });
  
  if (!subscription) {
    // Create default free subscription
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1);
    
    subscription = await Subscription.create({
      user: req.user.id,
      plan: 'Free',
      cycle: 'monthly',
      expiresAt: expiryDate,
      status: 'active'
    });
  }
  
  res.status(200).json({
    success: true,
    data: subscription
  });
});

// @desc    Update subscription plan
// @route   PUT /api/subscriptions/plan
// @access  Private (Vendor only)
exports.updatePlan = asyncHandler(async (req, res, next) => {
  const { plan, cycle } = req.body;
  
  const validPlans = ['Free', 'Basic', 'Pro', 'Premium'];
  if (!validPlans.includes(plan)) {
    return next(new ErrorResponse('Invalid plan', 400));
  }
  
  const subscription = await Subscription.findOne({ user: req.user.id });
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  // Update plan
  subscription.updatePlan(plan, cycle || 'monthly');
  await subscription.save();
  
  // Create invoice
  const planPrices = {
    'Free': 0,
    'Basic': 2500,
    'Pro': 5000,
    'Premium': 10000
  };
  
  const amount = planPrices[plan];
  const months = cycle === 'annual' ? 12 : 1;
  const finalAmount = cycle === 'annual' ? amount * 12 * 0.8 : amount; // 20% discount on annual
  
  if (amount > 0) {
    subscription.invoices.push({
      plan,
      amount: finalAmount,
      cycle: cycle || 'monthly',
      date: new Date(),
      status: 'pending',
      paymentMethod: 'pending'
    });
    await subscription.save();
  }
  
  res.status(200).json({
    success: true,
    message: 'Subscription plan updated successfully',
    data: subscription
  });
});

// @desc    Toggle auto-renewal
// @route   PUT /api/subscriptions/auto-renew
// @access  Private (Vendor only)
exports.toggleAutoRenew = asyncHandler(async (req, res, next) => {
  const { autoRenew } = req.body;
  
  const subscription = await Subscription.findOneAndUpdate(
    { user: req.user.id },
    { autoRenew },
    { new: true }
  );
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  res.status(200).json({
    success: true,
    message: `Auto-renewal ${autoRenew ? 'enabled' : 'disabled'}`,
    data: subscription
  });
});

// @desc    Get subscription invoices
// @route   GET /api/subscriptions/invoices
// @access  Private (Vendor only)
exports.getInvoices = asyncHandler(async (req, res, next) => {
  const subscription = await Subscription.findOne({ user: req.user.id });
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  res.status(200).json({
    success: true,
    count: subscription.invoices.length,
    data: subscription.invoices.sort((a, b) => b.date - a.date)
  });
});

// @desc    Process payment (webhook endpoint for payment gateways)
// @route   POST /api/subscriptions/payment-webhook
// @access  Public (but verified)
exports.paymentWebhook = asyncHandler(async (req, res, next) => {
  // TODO: Verify webhook signature based on payment gateway
  // TODO: Process payment based on gateway (Stripe, JazzCash, Easypaisa)
  
  const { userId, invoiceId, status, transactionId } = req.body;
  
  const subscription = await Subscription.findOne({ user: userId });
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  // Update invoice status
  const invoice = subscription.invoices.id(invoiceId);
  if (invoice) {
    invoice.status = status;
    invoice.transactionId = transactionId;
    await subscription.save();
  }
  
  res.status(200).json({
    success: true,
    message: 'Payment processed'
  });
});

// @desc    Cancel subscription
// @route   POST /api/subscriptions/cancel
// @access  Private (Vendor only)
exports.cancelSubscription = asyncHandler(async (req, res, next) => {
  const subscription = await Subscription.findOne({ user: req.user.id });
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  subscription.status = 'cancelled';
  subscription.cancelledAt = new Date();
  subscription.autoRenew = false;
  
  await subscription.save();
  
  res.status(200).json({
    success: true,
    message: 'Subscription cancelled successfully',
    data: subscription
  });
});

// @desc    Check feature access
// @route   GET /api/subscriptions/feature/:feature
// @access  Private (Vendor only)
exports.checkFeatureAccess = asyncHandler(async (req, res, next) => {
  const { feature } = req.params;
  
  const subscription = await Subscription.findOne({ user: req.user.id });
  
  if (!subscription) {
    return next(new ErrorResponse('Subscription not found', 404));
  }
  
  const hasAccess = subscription.hasFeature(feature);
  
  res.status(200).json({
    success: true,
    feature,
    hasAccess,
    currentPlan: subscription.plan
  });
});

