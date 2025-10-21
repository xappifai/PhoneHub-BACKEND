const Wishlist = require('../models/Wishlist.model');
const Product = require('../models/Product.model');
const asyncHandler = require('../utils/asyncHandler');
const { ErrorResponse } = require('../utils/errorResponse');

// @desc    Add product to wishlist
// @route   POST /api/wishlist
// @access  Private (Buyer only)
exports.addToWishlist = asyncHandler(async (req, res, next) => {
  const { productId } = req.body;
  
  if (!productId) {
    return next(new ErrorResponse('Product ID is required', 400));
  }
  
  // Check if product exists
  const product = await Product.findById(productId);
  
  if (!product || !product.isActive) {
    return next(new ErrorResponse('Product not found or no longer available', 404));
  }
  
  // Check if already in wishlist
  let wishlistItem = await Wishlist.findOne({
    buyer: req.user.id,
    product: productId
  });
  
  if (wishlistItem) {
    return res.status(200).json({
      success: true,
      message: 'Product already in wishlist',
      data: wishlistItem
    });
  }
  
  // Add to wishlist
  wishlistItem = await Wishlist.create({
    buyer: req.user.id,
    product: productId,
    priceWhenAdded: product.sellingPrice,
    lastNotifiedPrice: product.sellingPrice,
    notifyOnPriceDrop: true,
    notifyOnSale: true
  });
  
  await wishlistItem.populate([
    { 
      path: 'product',
      populate: {
        path: 'user',
        select: 'businessName location phone email'
      }
    }
  ]);
  
  res.status(201).json({
    success: true,
    message: 'Product added to wishlist',
    data: wishlistItem
  });
});

// @desc    Remove product from wishlist
// @route   DELETE /api/wishlist/:productId
// @access  Private (Buyer only)
exports.removeFromWishlist = asyncHandler(async (req, res, next) => {
  const result = await Wishlist.findOneAndDelete({
    buyer: req.user.id,
    product: req.params.productId
  });
  
  if (!result) {
    return next(new ErrorResponse('Wishlist item not found', 404));
  }
  
  res.status(200).json({
    success: true,
    message: 'Product removed from wishlist'
  });
});

// @desc    Get buyer's wishlist
// @route   GET /api/wishlist
// @access  Private (Buyer only)
exports.getWishlist = asyncHandler(async (req, res, next) => {
  const wishlist = await Wishlist.getBuyerWishlist(req.user.id);
  
  // Filter out items where product no longer exists
  const validItems = wishlist.filter(item => item.product);
  
  res.status(200).json({
    success: true,
    count: validItems.length,
    data: validItems
  });
});

// @desc    Update wishlist item notification preferences
// @route   PUT /api/wishlist/:productId/preferences
// @access  Private (Buyer only)
exports.updateWishlistPreferences = asyncHandler(async (req, res, next) => {
  const { notifyOnPriceDrop, notifyOnSale } = req.body;
  
  const wishlistItem = await Wishlist.findOne({
    buyer: req.user.id,
    product: req.params.productId
  });
  
  if (!wishlistItem) {
    return next(new ErrorResponse('Wishlist item not found', 404));
  }
  
  if (notifyOnPriceDrop !== undefined) {
    wishlistItem.notifyOnPriceDrop = notifyOnPriceDrop;
  }
  
  if (notifyOnSale !== undefined) {
    wishlistItem.notifyOnSale = notifyOnSale;
  }
  
  await wishlistItem.save();
  
  res.status(200).json({
    success: true,
    message: 'Wishlist preferences updated',
    data: wishlistItem
  });
});

// @desc    Clear entire wishlist
// @route   DELETE /api/wishlist
// @access  Private (Buyer only)
exports.clearWishlist = asyncHandler(async (req, res, next) => {
  const result = await Wishlist.deleteMany({ buyer: req.user.id });
  
  res.status(200).json({
    success: true,
    message: `Removed ${result.deletedCount} items from wishlist`
  });
});

// @desc    Check if product is in buyer's wishlist
// @route   GET /api/wishlist/check/:productId
// @access  Private (Buyer only)
exports.checkWishlistStatus = asyncHandler(async (req, res, next) => {
  const wishlistItem = await Wishlist.findOne({
    buyer: req.user.id,
    product: req.params.productId
  });
  
  res.status(200).json({
    success: true,
    data: {
      inWishlist: !!wishlistItem,
      item: wishlistItem
    }
  });
});

// @desc    Get wishlist statistics
// @route   GET /api/wishlist/stats
// @access  Private (Buyer only)
exports.getWishlistStats = asyncHandler(async (req, res, next) => {
  const wishlist = await Wishlist.find({ buyer: req.user.id })
    .populate('product');
  
  const stats = {
    totalItems: wishlist.length,
    totalValue: 0,
    averagePrice: 0,
    itemsOnSale: 0,
    itemsWithPriceDrops: 0
  };
  
  wishlist.forEach(item => {
    if (item.product) {
      stats.totalValue += item.product.sellingPrice;
      
      if (item.product.onSale) {
        stats.itemsOnSale++;
      }
      
      if (item.product.sellingPrice < item.priceWhenAdded) {
        stats.itemsWithPriceDrops++;
      }
    }
  });
  
  if (wishlist.length > 0) {
    stats.averagePrice = stats.totalValue / wishlist.length;
  }
  
  res.status(200).json({
    success: true,
    data: stats
  });
});

module.exports = exports;

