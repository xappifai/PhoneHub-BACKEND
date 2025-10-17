const axios = require('axios');
const asyncHandler = require('../utils/asyncHandler');
const { ErrorResponse } = require('../utils/errorResponse');

const BASE_URL = process.env.PHONE_SPECS_API || 'https://api-mobilespecs.azharimm.site/v2';

// @desc    Get all brands
// @route   GET /api/specs/brands
// @access  Public
exports.getBrands = asyncHandler(async (req, res, next) => {
  try {
    const response = await axios.get(`${BASE_URL}/brands`, {
      headers: {
        'User-Agent': 'VendorHub/1.0'
      },
      timeout: 5000
    });
    
    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error) {
    // Return fallback data if API fails
    const fallbackBrands = [
      { brand_name: 'Apple', brand_slug: 'apple' },
      { brand_name: 'Samsung', brand_slug: 'samsung' },
      { brand_name: 'Xiaomi', brand_slug: 'xiaomi' },
      { brand_name: 'Oppo', brand_slug: 'oppo' },
      { brand_name: 'Vivo', brand_slug: 'vivo' },
      { brand_name: 'Infinix', brand_slug: 'infinix' },
      { brand_name: 'Tecno', brand_slug: 'tecno' },
      { brand_name: 'Nokia', brand_slug: 'nokia' },
      { brand_name: 'Realme', brand_slug: 'realme' },
      { brand_name: 'OnePlus', brand_slug: 'oneplus' }
    ];
    
    res.status(200).json({
      success: true,
      data: { data: fallbackBrands },
      fallback: true
    });
  }
});

// @desc    Get models by brand
// @route   GET /api/specs/brands/:brand
// @access  Public
exports.getModelsByBrand = asyncHandler(async (req, res, next) => {
  const { brand } = req.params;
  
  if (!brand) {
    return next(new ErrorResponse('Brand is required', 400));
  }
  
  try {
    const response = await axios.get(`${BASE_URL}/brands/${brand}`, {
      headers: {
        'User-Agent': 'VendorHub/1.0'
      },
      timeout: 5000
    });
    
    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error) {
    res.status(200).json({
      success: true,
      data: { data: { phones: [] } },
      fallback: true
    });
  }
});

// @desc    Get device specifications
// @route   GET /api/specs/device/:slug
// @access  Public
exports.getDeviceSpecs = asyncHandler(async (req, res, next) => {
  const { slug } = req.params;
  
  if (!slug) {
    return next(new ErrorResponse('Device slug is required', 400));
  }
  
  try {
    const response = await axios.get(`${BASE_URL}/${slug}`, {
      headers: {
        'User-Agent': 'VendorHub/1.0'
      },
      timeout: 5000
    });
    
    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error) {
    // Return generic specs if API fails
    res.status(200).json({
      success: true,
      data: {
        phone_name: slug,
        brand: 'Unknown',
        specifications: [
          { title: 'Display', specs: [{ key: 'Size', val: ['6.5" AMOLED'] }] },
          { title: 'Platform', specs: [{ key: 'OS', val: ['Android 13'] }] },
          { title: 'Memory', specs: [{ key: 'Internal', val: ['128GB 8GB RAM'] }] },
          { title: 'Main Camera', specs: [{ key: 'Dual', val: ['50MP + 8MP'] }] },
          { title: 'Battery', specs: [{ key: 'Type', val: ['Li-Po 5000 mAh'] }] }
        ]
      },
      fallback: true
    });
  }
});

// @desc    Search devices
// @route   GET /api/specs/search
// @access  Public
exports.searchDevices = asyncHandler(async (req, res, next) => {
  const { query } = req.query;
  
  if (!query) {
    return next(new ErrorResponse('Search query is required', 400));
  }
  
  // This is a simple implementation - you might want to enhance this
  res.status(200).json({
    success: true,
    message: 'Search functionality - to be implemented',
    query
  });
});

