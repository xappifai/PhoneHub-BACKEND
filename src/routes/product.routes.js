const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getInventoryStats,
  getInventoryHistory,
  exportProductsCSV,
  checkIMEIUniqueness
} = require('../controllers/product.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  createProductValidation,
  validateMongoId,
  paginationValidation,
  validate
} = require('../middleware/validation.middleware');

// All routes are protected and require vendor role
router.use(protect);
router.use(authorize('vendor', 'admin'));

// Stats and history routes
router.get('/stats', getInventoryStats);
router.get('/history', paginationValidation, validate, getInventoryHistory);
router.get('/export/csv', exportProductsCSV);
router.post('/check-imei', checkIMEIUniqueness);

// CRUD routes
router.route('/')
  .get(paginationValidation, validate, getProducts)
  .post(createProductValidation, validate, createProduct);

router.route('/:id')
  .get(validateMongoId, validate, getProduct)
  .put(validateMongoId, validate, updateProduct)
  .delete(validateMongoId, validate, deleteProduct);

module.exports = router;

