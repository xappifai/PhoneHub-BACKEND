const Storefront = require('../models/Storefront.model');
const Product = require('../models/Product.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get user's storefront
// @route   GET /api/storefront
// @access  Private (Vendor only)
exports.getMyStorefront = asyncHandler(async (req, res, next) => {
  let storefront = await Storefront.findOne({ user: req.user.id });
  
  if (!storefront) {
    // Create default storefront if it doesn't exist
    storefront = await Storefront.create({
      user: req.user.id,
      vendorName: req.user.businessName || req.user.name,
      enabledCategories: ['Mobile Phones', 'Accessories'],
      contact: {
        phone: req.user.phone || undefined,
        whatsapp: req.user.phone || undefined,
        email: req.user.email || undefined,
        address: req.user.businessAddress ? [
          req.user.businessAddress.addressLine1,
          req.user.businessAddress.addressLine2,
          req.user.businessAddress.city,
          req.user.businessAddress.state,
          req.user.businessAddress.postalCode,
          req.user.businessAddress.country,
        ].filter(Boolean).join(', ') : undefined,
      }
    });
  } else {
    // Backfill missing contact fields from user profile
    const updatedContact = { ...(storefront.contact || {}) };
    let changed = false;
    if (!updatedContact.phone && req.user.phone) { updatedContact.phone = req.user.phone; changed = true; }
    if (!updatedContact.whatsapp && req.user.phone) { updatedContact.whatsapp = req.user.phone; changed = true; }
    if (!updatedContact.email && req.user.email) { updatedContact.email = req.user.email; changed = true; }
    if (!updatedContact.address && req.user.businessAddress) {
      const addr = [
        req.user.businessAddress.addressLine1,
        req.user.businessAddress.addressLine2,
        req.user.businessAddress.city,
        req.user.businessAddress.state,
        req.user.businessAddress.postalCode,
        req.user.businessAddress.country,
      ].filter(Boolean).join(', ');
      if (addr) { updatedContact.address = addr; changed = true; }
    }
    if (changed) {
      storefront.contact = updatedContact;
      await storefront.save();
    }
  }
  
  res.status(200).json({
    success: true,
    data: storefront
  });
});

// @desc    Update storefront settings
// @route   PUT /api/storefront
// @access  Private (Vendor only)
exports.updateStorefront = asyncHandler(async (req, res, next) => {
  const allowedFields = [
    'vendorName',
    'theme',
    'description',
    'about',
    'enabledCategories',
    'contact',
    'hours',
    'mapEmbedUrl',
    'socialLinks',
    'metaTitle',
    'metaDescription',
    'metaKeywords',
    'isPublished',
    'features'
  ];
  
  const updateData = {};
  Object.keys(req.body).forEach(key => {
    if (allowedFields.includes(key)) {
      updateData[key] = req.body[key];
    }
  });
  
  const storefront = await Storefront.findOneAndUpdate(
    { user: req.user.id },
    updateData,
    { new: true, runValidators: true }
  );
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  res.status(200).json({
    success: true,
    message: 'Storefront updated successfully',
    data: storefront
  });
});

// @desc    Get public storefront by subdomain or custom domain
// @route   GET /api/storefront/public/:identifier
// @access  Public
exports.getPublicStorefront = asyncHandler(async (req, res, next) => {
  const { identifier } = req.params;
  
  // Try to find by subdomain or custom domain
  const storefront = await Storefront.findOne({
    $or: [
      { subdomain: identifier.toLowerCase() },
      { customDomain: identifier.toLowerCase() }
    ],
    isPublished: true
  }).populate('user', 'name businessName rating location');
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  // Get active products
  const products = await Product.find({
    user: storefront.user._id,
    isActive: true,
    category: { $in: storefront.enabledCategories }
  })
  .select('-user')
  .limit(50);
  
  // Increment page views
  await storefront.incrementPageViews();
  
  res.status(200).json({
    success: true,
    data: {
      storefront,
      products
    }
  });
});

// @desc    Update storefront banner (expects body.banner.url)
// @route   PUT /api/storefront/banner
// @access  Private (Vendor only)
exports.updateBanner = asyncHandler(async (req, res, next) => {
  const storefront = await Storefront.findOne({ user: req.user.id });
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  const url = req.body?.url || req.body?.banner?.url;
  if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    storefront.banner = { url };
    await storefront.save();
  }
  
  res.status(200).json({
    success: true,
    message: 'Banner updated successfully',
    data: storefront
  });
});

// @desc    Update storefront logo (expects body.logo.url)
// @route   PUT /api/storefront/logo
// @access  Private (Vendor only)
exports.updateLogo = asyncHandler(async (req, res, next) => {
  const storefront = await Storefront.findOne({ user: req.user.id });
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  const url = req.body?.url || req.body?.logo?.url;
  if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    storefront.logo = { url };
    await storefront.save();
  }
  
  res.status(200).json({
    success: true,
    message: 'Logo updated successfully',
    data: storefront
  });
});

// @desc    Get storefront analytics
// @route   GET /api/storefront/analytics
// @access  Private (Vendor only)
exports.getAnalytics = asyncHandler(async (req, res, next) => {
  const storefront = await Storefront.findOne({ user: req.user.id });
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  // Get product views breakdown
  const productViews = [];
  if (storefront.analytics.productViews) {
    for (const [productId, views] of storefront.analytics.productViews) {
      const product = await Product.findById(productId).select('name');
      if (product) {
        productViews.push({
          productId,
          productName: product.name,
          views
        });
      }
    }
  }
  
  res.status(200).json({
    success: true,
    data: {
      pageViews: storefront.analytics.pageViews,
      inquiries: storefront.analytics.inquiries,
      totalSales: storefront.analytics.totalSales,
      productViews: productViews.sort((a, b) => b.views - a.views).slice(0, 10)
    }
  });
});

// @desc    Record product view
// @route   POST /api/storefront/view/:productId
// @access  Public
exports.recordProductView = asyncHandler(async (req, res, next) => {
  const { productId } = req.params;
  const { storefrontId } = req.body;
  
  const storefront = await Storefront.findById(storefrontId);
  
  if (storefront) {
    await storefront.incrementProductView(productId);
  }
  
  // Also increment product's views
  await Product.findByIdAndUpdate(productId, { $inc: { views: 1 } });
  
  res.status(200).json({
    success: true,
    message: 'View recorded'
  });
});

// @desc    Record inquiry
// @route   POST /api/storefront/inquiry
// @access  Public
exports.recordInquiry = asyncHandler(async (req, res, next) => {
  const { storefrontId, name, email, message } = req.body;
  
  const storefront = await Storefront.findById(storefrontId);
  
  if (!storefront) {
    return next(new ErrorResponse('Storefront not found', 404));
  }
  
  await storefront.incrementInquiries();
  
  // TODO: Send email notification to vendor
  
  res.status(200).json({
    success: true,
    message: 'Inquiry submitted successfully'
  });
});

// @desc    Check subdomain availability
// @route   GET /api/storefront/check-subdomain/:subdomain
// @access  Public
exports.checkSubdomain = asyncHandler(async (req, res, next) => {
  const { subdomain } = req.params;
  
  const exists = await Storefront.findOne({ subdomain: subdomain.toLowerCase() });
  
  res.status(200).json({
    success: true,
    available: !exists
  });
});

