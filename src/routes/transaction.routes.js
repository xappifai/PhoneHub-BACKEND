const express = require('express');
const router = express.Router();
const {
  getTransactions,
  getTransaction,
  createSale,
  createExpense,
  updateTransaction,
  deleteTransaction,
  getTotals,
  getTopSellers,
  exportExcel
} = require('../controllers/transaction.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  createSaleValidation,
  createExpenseValidation,
  validateMongoId,
  paginationValidation,
  validate
} = require('../middleware/validation.middleware');

// All routes are protected and require vendor role
router.use(protect);
router.use(authorize('vendor', 'admin'));

// Analytics routes
router.get('/totals', getTotals);
router.get('/top-sellers', getTopSellers);
router.get('/export/excel', exportExcel);

// Create specific transaction types
router.post('/sale', createSaleValidation, validate, createSale);
router.post('/expense', createExpenseValidation, validate, createExpense);

// CRUD routes
router.route('/')
  .get(paginationValidation, validate, getTransactions);

router.route('/:id')
  .get(validateMongoId, validate, getTransaction)
  .put(validateMongoId, validate, updateTransaction)
  .delete(validateMongoId, validate, deleteTransaction);

module.exports = router;

