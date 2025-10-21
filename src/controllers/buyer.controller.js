const Product = require('../models/Product.model');
const User = require('../models/User.model');
const Storefront = require('../models/Storefront.model');
const asyncHandler = require('../utils/asyncHandler');
const ErrorResponse = require('../utils/errorResponse');

// @desc    Get all products (public/buyer)
// @route   GET /api/buyer/products
// @access  Public
exports.getProducts = asyncHandler(async (req, res, next) => {
  const { 
    page = 1, 
    limit = 20, 
    search,
    category,
    location,
    minPrice,
    maxPrice,
    brand,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;
  
  const query = { isActive: true, quantity: { $gt: 0 } };
  
  // Search filter
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { brand: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }
  
  // Category filter
  if (category && category !== 'all') {
    query.category = category;
  }
  
  // Brand filter
  if (brand) {
    query.brand = brand;
  }
  
  // Price range filter
  if (minPrice || maxPrice) {
    query.sellingPrice = {};
    if (minPrice) query.sellingPrice.$gte = parseFloat(minPrice);
    if (maxPrice) query.sellingPrice.$lte = parseFloat(maxPrice);
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  // Get products with vendor information
  let products = await Product.find(query)
    .populate({
      path: 'user',
      select: 'businessName location phone email'
    })
    .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  // Filter by location if specified (filter on populated user location)
  if (location && location !== 'all') {
    products = products.filter(product => 
      product.user && product.user.location && 
      product.user.location.toLowerCase().includes(location.toLowerCase())
    );
  }
  
  const total = await Product.countDocuments(query);
  
  // Transform the data for better frontend consumption
  const transformedProducts = products.map(product => ({
    _id: product._id,
    name: product.name,
    brand: product.brand,
    model: product.model,
    category: product.category,
    price: product.sellingPrice,
    purchasePrice: product.purchasePrice,
    quantity: product.quantity,
    description: product.description,
    images: product.images,
    specs: product.specs,
    stockStatus: product.stockStatus,
    vendor: {
      _id: product.user._id,
      businessName: product.user.businessName,
      location: product.user.location,
      phone: product.user.phone,
      email: product.user.email
    },
    createdAt: product.createdAt,
    views: product.views
  }));
  
  res.status(200).json({
    success: true,
    count: transformedProducts.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: transformedProducts
  });
});

// @desc    Get single product details
// @route   GET /api/buyer/products/:id
// @access  Public
exports.getProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate({
      path: 'user',
      select: 'businessName location phone email'
    });
  
  if (!product || !product.isActive) {
    return next(new ErrorResponse('Product not found', 404));
  }
  
  // Increment view count
  await product.incrementViews();
  
  // Get vendor storefront (if any)
  const storefront = await Storefront.findOne({ user: product.user._id });
  
  res.status(200).json({
    success: true,
    data: {
      _id: product._id,
      name: product.name,
      brand: product.brand,
      model: product.model,
      category: product.category,
      price: product.sellingPrice,
      quantity: product.quantity,
      description: product.description,
      images: product.images,
      specs: product.specs,
      stockStatus: product.stockStatus,
      vendor: {
        _id: product.user._id,
        businessName: product.user.businessName,
        location: product.user.location,
        phone: product.user.phone,
        email: product.user.email
      },
      createdAt: product.createdAt,
      views: product.views,
      storefront: storefront ? {
        _id: storefront._id,
        subdomain: storefront.subdomain,
        customDomain: storefront.customDomain,
        theme: storefront.theme,
        url: storefront.url
      } : null
    }
  });
});

// @desc    Get all vendors (public/buyer)
// @route   GET /api/buyer/vendors
// @access  Public
exports.getVendors = asyncHandler(async (req, res, next) => {
  const { 
    page = 1, 
    limit = 20, 
    search,
    location
  } = req.query;
  
  const query = { 
    role: 'vendor', 
    isActive: true,
    accountStatus: 'active'
  };
  
  // Search filter
  if (search) {
    query.$or = [
      { businessName: { $regex: search, $options: 'i' } },
      { location: { $regex: search, $options: 'i' } }
    ];
  }
  
  // Location filter
  if (location && location !== 'all') {
    query.location = { $regex: location, $options: 'i' };
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const vendors = await User.find(query)
    .select('businessName location email phone avatar bio businessType createdAt')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await User.countDocuments(query);
  
  // Get product counts and storefronts for each vendor
  const vendorsWithDetails = await Promise.all(
    vendors.map(async (vendor) => {
      const productCount = await Product.countDocuments({ 
        user: vendor._id, 
        isActive: true 
      });
      
      const storefront = await Storefront.findOne({ user: vendor._id })
        .select('description categories theme logo banner rating');
      
      // Extract URL strings from objects
      const logoUrl = storefront?.logo?.url || (vendor.avatar?.url ? vendor.avatar.url : null);
      const bannerUrl = storefront?.banner?.url || null;
      
      return {
        _id: vendor._id,
        businessName: vendor.businessName,
        location: vendor.location,
        email: vendor.email,
        phone: vendor.phone,
        avatar: vendor.avatar,
        bio: vendor.bio,
        businessType: vendor.businessType,
        description: storefront?.description || vendor.bio,
        categories: storefront?.categories || [],
        logo: logoUrl,
        banner: bannerUrl,
        rating: storefront?.rating || 0,
        totalProducts: productCount,
        createdAt: vendor.createdAt,
        verified: true // All active vendors are considered verified
      };
    })
  );
  
  res.status(200).json({
    success: true,
    count: vendorsWithDetails.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: vendorsWithDetails
  });
});

// @desc    Get vendor details
// @route   GET /api/buyer/vendors/:id
// @access  Public
exports.getVendor = asyncHandler(async (req, res, next) => {
  const vendor = await User.findOne({
    _id: req.params.id,
    role: 'vendor',
    isActive: true
  }).select('businessName location email phone avatar bio businessType createdAt');
  
  if (!vendor) {
    return next(new ErrorResponse('Vendor not found', 404));
  }
  
  const productCount = await Product.countDocuments({ 
    user: vendor._id, 
    isActive: true 
  });
  
  const storefront = await Storefront.findOne({ user: vendor._id });
  
  const products = await Product.find({ 
    user: vendor._id, 
    isActive: true 
  })
    .select('name brand price images category stockStatus')
    .limit(10)
    .sort({ createdAt: -1 });
  
  res.status(200).json({
    success: true,
    data: {
      _id: vendor._id,
      businessName: vendor.businessName,
      location: vendor.location,
      email: vendor.email,
      phone: vendor.phone,
      avatar: vendor.avatar,
      bio: vendor.bio,
      businessType: vendor.businessType,
      description: storefront?.description || vendor.bio,
      categories: storefront?.categories || [],
      logo: storefront?.logo?.url || (vendor.avatar?.url ? vendor.avatar.url : null),
      banner: storefront?.banner?.url || null,
      rating: storefront?.rating || 0,
      totalProducts: productCount,
      products: products,
      storefront: storefront ? {
        subdomain: storefront.subdomain,
        customDomain: storefront.customDomain,
        theme: storefront.theme,
        socialMedia: storefront.socialMedia,
        businessHours: storefront.businessHours
      } : null
    }
  });
});

// @desc    Get buyer dashboard stats
// @route   GET /api/buyer/stats
// @access  Private (Buyer only)
exports.getDashboardStats = asyncHandler(async (req, res, next) => {
  // Get total vendors
  const totalVendors = await User.countDocuments({ 
    role: 'vendor', 
    isActive: true,
    accountStatus: 'active'
  });
  
  // Get total products
  const totalProducts = await Product.countDocuments({ 
    isActive: true,
    quantity: { $gt: 0 }
  });
  
  // Get unique categories
  const categories = await Product.distinct('category', { 
    isActive: true 
  });
  
  // Get products by category
  const productsByCategory = await Product.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 }
  ]);
  
  res.status(200).json({
    success: true,
    data: {
      totalVendors,
      totalProducts,
      totalCategories: categories.length,
      productsByCategory
    }
  });
});

// @desc    Get product categories
// @route   GET /api/buyer/categories
// @access  Public
exports.getCategories = asyncHandler(async (req, res, next) => {
  const categories = await Product.aggregate([
    { $match: { isActive: true } },
    { 
      $group: { 
        _id: '$category', 
        count: { $sum: 1 },
        avgPrice: { $avg: '$sellingPrice' }
      } 
    },
    { $sort: { count: -1 } }
  ]);
  
  res.status(200).json({
    success: true,
    count: categories.length,
    data: categories.map(cat => ({
      category: cat._id,
      productCount: cat.count,
      averagePrice: Math.round(cat.avgPrice)
    }))
  });
});

// @desc    Get product brands
// @route   GET /api/buyer/brands
// @access  Public
exports.getBrands = asyncHandler(async (req, res, next) => {
  const { category } = req.query;
  
  const query = { isActive: true };
  if (category && category !== 'all') {
    query.category = category;
  }
  
  const brands = await Product.distinct('brand', query);
  
  res.status(200).json({
    success: true,
    count: brands.length,
    data: brands.filter(brand => brand).sort()
  });
});

// @desc    Get locations (cities where vendors are located)
// @route   GET /api/buyer/locations
// @access  Public
exports.getLocations = asyncHandler(async (req, res, next) => {
  const locations = await User.distinct('location', { 
    role: 'vendor', 
    isActive: true 
  });
  
  res.status(200).json({
    success: true,
    count: locations.length,
    data: locations.filter(location => location).sort()
  });
});

module.exports = exports;

