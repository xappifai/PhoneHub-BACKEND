const express = require('express');
const router = express.Router();
const {
  getBrands,
  getModelsByBrand,
  getDeviceSpecs,
  searchDevices
} = require('../controllers/specs.controller');

// All routes are public (no authentication required)
router.get('/brands', getBrands);
router.get('/brands/:brand', getModelsByBrand);
router.get('/device/:slug', getDeviceSpecs);
router.get('/search', searchDevices);

module.exports = router;

