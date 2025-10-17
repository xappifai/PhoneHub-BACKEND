const { body, param, query, validationResult } = require('express-validator');
const { ErrorResponse } = require('../utils/errorResponse');

// Validation result handler
exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(err => err.msg).join(', ');
    return next(new ErrorResponse(errorMessages, 400));
  }
  next();
};

// User validation rules
exports.registerValidation = [
  body('firstName')
    .optional()
    .isLength({ min: 1, max: 100 }).withMessage('First name must be 1-100 characters'),
  body('lastName')
    .optional()
    .isLength({ min: 1, max: 100 }).withMessage('Last name must be 1-100 characters'),
  body('name')
    .optional()
    .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2-100 characters'),
  
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d])/).withMessage('Password must contain uppercase, lowercase, number, and special character'),
  
  body('phone')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[0-9]{10,15}$/).withMessage('Please provide a valid phone number'),
  
  body('role')
    .optional()
    .isIn(['buyer', 'vendor', 'admin']).withMessage('Invalid role'),

  body('adminCode')
    .optional()
    .isLength({ min: 1 }).withMessage('Admin code cannot be empty')
];

exports.loginValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('password')
    .notEmpty().withMessage('Password is required')
];

// Product validation rules
exports.createProductValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Product name is required')
    .isLength({ max: 200 }).withMessage('Product name cannot exceed 200 characters'),
  
  body('brand')
    .trim()
    .notEmpty().withMessage('Brand is required'),
  
  body('model')
    .trim()
    .notEmpty().withMessage('Model is required'),
  
  body('category')
    .notEmpty().withMessage('Category is required')
    .isIn(['Mobile Phones', 'Accessories', 'Smartwatches', 'Audio Devices', 'Tablets', 'Laptops', 'Custom'])
    .withMessage('Invalid category'),
  
  body('purchasePrice')
    .notEmpty().withMessage('Purchase price is required')
    .isFloat({ min: 0 }).withMessage('Purchase price must be a positive number'),
  
  body('sellingPrice')
    .notEmpty().withMessage('Selling price is required')
    .isFloat({ min: 0 }).withMessage('Selling price must be a positive number'),
  
  body('quantity')
    .notEmpty().withMessage('Quantity is required')
    .isInt({ min: 0 }).withMessage('Quantity must be a non-negative integer'),
  
  body('minStock')
    .notEmpty().withMessage('Minimum stock is required')
    .isInt({ min: 0 }).withMessage('Minimum stock must be a non-negative integer')
];

// Transaction validation rules
exports.createSaleValidation = [
  body('date')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  
  body('products')
    .isArray({ min: 1 }).withMessage('At least one product is required'),
  
  body('products.*.productId')
    .notEmpty().withMessage('Product ID is required'),
  
  body('products.*.quantity')
    .isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  
  body('paymentMethod')
    .notEmpty().withMessage('Payment method is required')
    .isIn(['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer', 'Card Payment', 'Custom'])
    .withMessage('Invalid payment method')
];

exports.createExpenseValidation = [
  body('date')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  
  body('expenseCategory')
    .notEmpty().withMessage('Expense category is required')
    .isIn(['Rent', 'Utilities', 'Salaries', 'Marketing', 'Transportation', 'Supplies', 'Taxes', 'Custom'])
    .withMessage('Invalid expense category'),
  
  body('description')
    .trim()
    .notEmpty().withMessage('Description is required'),
  
  body('amount')
    .notEmpty().withMessage('Amount is required')
    .isFloat({ min: 0 }).withMessage('Amount must be a positive number'),
  
  body('paymentMethod')
    .notEmpty().withMessage('Payment method is required')
];

// ID parameter validation
exports.validateMongoId = [
  param('id')
    .isMongoId().withMessage('Invalid ID format')
];

// Pagination validation
exports.paginationValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
];

