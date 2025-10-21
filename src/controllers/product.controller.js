const Product = require('../models/Product.model');
const InventoryHistory = require('../models/InventoryHistory.model');
const Subscription = require('../models/Subscription.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');
const { deleteFilesFromFirebase } = require('../utils/firebaseUtils');
// Image handling now happens on the frontend. Backend only accepts URLs.

function parseBodyImages(raw) {
  if (!raw) return [];
  let arr = raw;
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw);
    } catch (_) {
      arr = [raw];
    }
  }
  if (!Array.isArray(arr)) arr = [arr];
  // Normalize into objects with url, keep only valid https URLs
  return arr
    .map((it) => (typeof it === 'string' ? { url: it } : it))
    .filter((it) => typeof it.url === 'string' && /^https?:\/\//.test(it.url));
}

// No data URL handling in backend anymore

// @desc    Get all products for authenticated user
// @route   GET /api/products
// @access  Private
exports.getProducts = asyncHandler(async (req, res, next) => {
  const { 
    page = 1, 
    limit = 20, 
    category, 
    search, 
    stockStatus,
    minPrice,
    maxPrice,
    sort = '-createdAt'
  } = req.query;
  
  const query = { user: req.user.id, isActive: true };
  
  // Filters
  if (category) query.category = category;
  if (stockStatus === 'low_stock') {
    query.$expr = { $lte: ['$quantity', '$minStock'] };
    query.quantity = { $gt: 0 };
  } else if (stockStatus === 'out_of_stock') {
    query.quantity = 0;
  }
  
  if (minPrice || maxPrice) {
    query.sellingPrice = {};
    if (minPrice) query.sellingPrice.$gte = parseFloat(minPrice);
    if (maxPrice) query.sellingPrice.$lte = parseFloat(maxPrice);
  }
  
  // Search
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { brand: { $regex: search, $options: 'i' } },
      { sku: { $regex: search, $options: 'i' } },
      { imeiNumbers: { $in: [new RegExp(search, 'i')] } }
    ];
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const products = await Product.find(query)
    .sort(sort)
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

// @desc    Get single product
// @route   GET /api/products/:id
// @access  Private
exports.getProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id);
  
  if (!product) {
    return next(new ErrorResponse('Product not found', 404));
  }
  
  // Check ownership
  if (product.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized to access this product', 403));
  }
  
  res.status(200).json({
    success: true,
    data: product
  });
});

// @desc    Create new product
// @route   POST /api/products
// @access  Private (Vendor only)
exports.createProduct = asyncHandler(async (req, res, next) => {
  // Check subscription limits
  const subscription = await Subscription.findOne({ user: req.user.id });
  
  if (subscription && !subscription.canAddProducts(1)) {
    return next(new ErrorResponse(`Product limit reached for ${subscription.plan} plan`, 403));
  }
  
  // Add user to req.body
  req.body.user = req.user.id;
  
  // Images must be provided as URLs from client uploads
  if (req.body.images) {
    const images = parseBodyImages(req.body.images);
    req.body.images = images;
  }
  
  const product = await Product.create(req.body);
  
  // Update subscription usage
  if (subscription) {
    subscription.usage.productsCount += 1;
    await subscription.save();
  }
  
  // Log inventory history
  await InventoryHistory.logChange({
    user: req.user.id,
    product: product._id,
    type: 'add',
    quantityChange: product.quantity,
    newQuantity: product.quantity,
    performedBy: req.user.id
  });
  
  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: product
  });
});

// @desc    Update product
// @route   PUT /api/products/:id
// @access  Private
exports.updateProduct = asyncHandler(async (req, res, next) => {
  let product = await Product.findById(req.params.id);
  
  if (!product) {
    return next(new ErrorResponse('Product not found', 404));
  }
  
  // Check ownership
  if (product.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized to update this product', 403));
  }
  
  // Track quantity changes for history
  const previousQuantity = product.quantity;
  const changes = {};
  
  Object.keys(req.body).forEach(key => {
    if (product[key] !== req.body[key]) {
      changes[key] = {
        from: product[key],
        to: req.body[key]
      };
    }
  });
  
  // Update images: client sends full array of image URL objects; backend simply stores
  if (req.body.images) {
    const images = parseBodyImages(req.body.images);
    req.body.images = images;
  }

  product = await Product.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });
  
  // Log inventory history if quantity changed
  if (req.body.quantity !== undefined && req.body.quantity !== previousQuantity) {
    await InventoryHistory.logChange({
      user: req.user.id,
      product: product._id,
      type: 'update',
      quantityChange: product.quantity - previousQuantity,
      previousQuantity,
      newQuantity: product.quantity,
      changes,
      performedBy: req.user.id
    });
  }
  
  res.status(200).json({
    success: true,
    message: 'Product updated successfully',
    data: product
  });
});

// @desc    Delete product
// @route   DELETE /api/products/:id
// @access  Private
exports.deleteProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id);
  
  if (!product) {
    return next(new ErrorResponse('Product not found', 404));
  }
  
  // Check ownership
  if (product.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized to delete this product', 403));
  }
  
  // Extract image URLs for Firebase deletion before deleting product
  const imageUrls = product.images ? product.images.map(img => img.url).filter(Boolean) : [];
  
  await product.deleteOne();
  
  // Update subscription usage
  const subscription = await Subscription.findOne({ user: req.user.id });
  if (subscription && subscription.usage.productsCount > 0) {
    subscription.usage.productsCount -= 1;
    await subscription.save();
  }
  
  // Log inventory history
  await InventoryHistory.logChange({
    user: req.user.id,
    product: product._id,
    type: 'delete',
    quantityChange: -product.quantity,
    previousQuantity: product.quantity,
    newQuantity: 0,
    performedBy: req.user.id
  });

  // Delete images from Firebase (async, don't wait)
  if (imageUrls.length > 0) {
    deleteFilesFromFirebase(imageUrls).catch(error => {
      console.error('Failed to delete some Firebase images:', error);
    });
  }
  
  res.status(200).json({
    success: true,
    message: 'Product deleted successfully'
  });
});

// @desc    Get inventory statistics
// @route   GET /api/products/stats
// @access  Private
exports.getInventoryStats = asyncHandler(async (req, res, next) => {
  const products = await Product.find({ user: req.user.id, isActive: true });
  
  const stats = {
    total: products.length,
    totalValue: products.reduce((sum, p) => sum + (p.sellingPrice * p.quantity), 0),
    lowStock: products.filter(p => p.quantity > 0 && p.quantity <= p.minStock).length,
    outOfStock: products.filter(p => p.quantity === 0).length,
    categories: {}
  };
  
  // Count by category
  products.forEach(p => {
    stats.categories[p.category] = (stats.categories[p.category] || 0) + 1;
  });
  
  res.status(200).json({
    success: true,
    data: stats
  });
});

// @desc    Get inventory history
// @route   GET /api/products/history
// @access  Private
exports.getInventoryHistory = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 50, type, productId } = req.query;
  
  const filters = {};
  if (type) filters.type = type;
  if (productId) filters.product = productId;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const history = await InventoryHistory.getUserHistory(req.user.id, filters)
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await InventoryHistory.countDocuments({ user: req.user.id, ...filters });
  
  res.status(200).json({
    success: true,
    count: history.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: history
  });
});

// @desc    Export products to CSV
// @route   GET /api/products/export/csv
// @access  Private
exports.exportProductsCSV = asyncHandler(async (req, res, next) => {
  const products = await Product.find({ user: req.user.id, isActive: true });
  
  // Generate CSV
  const headers = ['ID', 'Name', 'Brand', 'Model', 'Category', 'SKU', 'Purchase Price', 'Selling Price', 'Quantity', 'Min Stock'];
  const rows = products.map(p => [
    p._id,
    p.name,
    p.brand,
    p.model,
    p.category,
    p.sku,
    p.purchasePrice,
    p.sellingPrice,
    p.quantity,
    p.minStock
  ]);
  
  const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=products.csv');
  res.status(200).send(csv);
});

// @desc    Check IMEI uniqueness
// @route   POST /api/products/check-imei
// @access  Private
exports.checkIMEIUniqueness = asyncHandler(async (req, res, next) => {
  const { imeiNumbers } = req.body;
  
  if (!imeiNumbers || !Array.isArray(imeiNumbers)) {
    return next(new ErrorResponse('IMEI numbers array is required', 400));
  }
  
  // Filter out empty IMEI numbers
  const validImeis = imeiNumbers.filter(imei => imei && imei.trim() !== '');
  
  if (validImeis.length === 0) {
    return res.status(200).json({
      success: true,
      data: {
        unique: true,
        duplicates: [],
        existing: []
      }
    });
  }
  
  // Check for duplicates within the provided array
  const duplicates = [];
  const seen = new Set();
  
  validImeis.forEach((imei, index) => {
    if (seen.has(imei)) {
      duplicates.push({ imei, index });
    } else {
      seen.add(imei);
    }
  });
  
  // Check if any IMEI already exists in the database
  const existingProducts = await Product.find({
    user: req.user.id,
    imeiNumbers: { $in: validImeis }
  }).select('imeiNumbers name brand model');
  
  const existingImeis = [];
  existingProducts.forEach(product => {
    product.imeiNumbers.forEach(imei => {
      if (validImeis.includes(imei)) {
        existingImeis.push({
          imei,
          productName: product.name,
          brand: product.brand,
          model: product.model
        });
      }
    });
  });
  
  const isUnique = duplicates.length === 0 && existingImeis.length === 0;
  
  res.status(200).json({
    success: true,
    data: {
      unique: isUnique,
      duplicates: duplicates.map(d => ({ imei: d.imei, deviceNumber: d.index + 1 })),
      existing: existingImeis
    }
  });
});

