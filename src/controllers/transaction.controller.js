const Transaction = require('../models/Transaction.model');
const Product = require('../models/Product.model');
const InventoryHistory = require('../models/InventoryHistory.model');
const Subscription = require('../models/Subscription.model');
const { ErrorResponse } = require('../utils/errorResponse');
const asyncHandler = require('../utils/asyncHandler');
const { deleteFilesFromFirebase } = require('../utils/firebaseUtils');

// @desc    Get all transactions
// @route   GET /api/transactions
// @access  Private
exports.getTransactions = asyncHandler(async (req, res, next) => {
  const {
    page = 1,
    limit = 50,
    type,
    status,
    startDate,
    endDate,
    search
  } = req.query;
  
  const query = { user: req.user.id, deleted: false };
  
  if (type) query.type = type;
  if (status) query.status = status;
  
  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = new Date(startDate);
    if (endDate) query.date.$lte = new Date(endDate);
  }
  
  if (search) {
    query.$or = [
      { invoiceNumber: { $regex: search, $options: 'i' } },
      { customerName: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const transactions = await Transaction.find(query)
    .populate('products.product', 'name brand model')
    .sort({ date: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Transaction.countDocuments(query);
  
  res.status(200).json({
    success: true,
    count: transactions.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: transactions
  });
});

// @desc    Get single transaction
// @route   GET /api/transactions/:id
// @access  Private
exports.getTransaction = asyncHandler(async (req, res, next) => {
  const transaction = await Transaction.findById(req.params.id)
    .populate('products.product', 'name brand model');
  
  if (!transaction) {
    return next(new ErrorResponse('Transaction not found', 404));
  }
  
  if (transaction.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized', 403));
  }
  
  res.status(200).json({
    success: true,
    data: transaction
  });
});

// @desc    Create sale transaction
// @route   POST /api/transactions/sale
// @access  Private
exports.createSale = asyncHandler(async (req, res, next) => {
  const { 
    date, 
    products, 
    customerName, 
    customerPhone, 
    customerEmail, 
    customerCnic,
    soldImeiNumbers,
    soldColors,
    paymentMethod, 
    notes 
  } = req.body;
  
  // Check subscription limits
  const subscription = await Subscription.findOne({ user: req.user.id });
  if (subscription && !subscription.canAddTransactions(1)) {
    return next(new ErrorResponse(`Transaction limit reached for ${subscription.plan} plan`, 403));
  }
  
  // Validate and process products
  const processedProducts = [];
  let totalAmount = 0;
  let totalPurchaseCost = 0;
  let purchaseFromName = '';
  let purchaseFromAddress = '';
  
  for (const item of products) {
    const product = await Product.findById(item.productId);
    
    if (!product) {
      return next(new ErrorResponse(`Product ${item.productId} not found`, 404));
    }
    
    if (product.user.toString() !== req.user.id) {
      return next(new ErrorResponse('Not authorized to sell this product', 403));
    }
    
    if (product.quantity < item.quantity) {
      return next(new ErrorResponse(`Insufficient stock for ${product.name}`, 400));
    }
    
    const unitPrice = item.unitPrice || product.sellingPrice;
    const total = unitPrice * item.quantity;
    const purchaseCost = product.purchasePrice * item.quantity;
    
    processedProducts.push({
      product: product._id,
      productId: product._id.toString(),
      name: product.name,
      quantity: item.quantity,
      unitPrice,
      total
    });
    
    totalAmount += total;
    totalPurchaseCost += purchaseCost;
    
    // Capture purchase details from product
    if (product.purchaseFromName) purchaseFromName = product.purchaseFromName;
    if (product.purchaseFromAddress) purchaseFromAddress = product.purchaseFromAddress;
    
    // Update product quantity
    product.quantity -= item.quantity;
    product.salesCount += item.quantity;
    
    // For mobile phones, remove sold IMEI numbers
    if (item.soldImeiNumbers && product.imeiNumbers) {
      product.imeiNumbers = product.imeiNumbers.filter(
        imei => !item.soldImeiNumbers.includes(imei)
      );
      
      // Update colors and prices if they exist
      if (product.colors && item.soldImeiNumbers.length > 0) {
        const soldIndices = item.soldImeiNumbers.map(soldImei => 
          product.imeiNumbers.indexOf(soldImei)
        ).filter(idx => idx !== -1);
        
        product.colors = product.colors.filter((_, idx) => !soldIndices.includes(idx));
      }
      
      if (product.individualSellingPrices && item.soldImeiNumbers.length > 0) {
        const soldIndices = item.soldImeiNumbers.map(soldImei => 
          product.imeiNumbers.indexOf(soldImei)
        ).filter(idx => idx !== -1);
        
        product.individualSellingPrices = product.individualSellingPrices.filter(
          (_, idx) => !soldIndices.includes(idx)
        );
      }
    }
    
    await product.save();
    
    // Log inventory history
    await InventoryHistory.logChange({
      user: req.user.id,
      product: product._id,
      type: 'sale',
      quantityChange: -item.quantity,
      previousQuantity: product.quantity + item.quantity,
      newQuantity: product.quantity,
      performedBy: req.user.id,
      note: `Sold to ${customerName || 'Customer'}`
    });

    // If product quantity is now zero, delete the product and its images
    if (product.quantity === 0) {
      console.log(`Product ${product.name} (${product._id}) has zero quantity, deleting...`);
      
      // Extract image URLs for Firebase deletion
      const imageUrls = product.images ? product.images.map(img => img.url).filter(Boolean) : [];
      
      // Delete the product
      await Product.findByIdAndDelete(product._id);
      
      // Delete images from Firebase (async, don't wait)
      if (imageUrls.length > 0) {
        deleteFilesFromFirebase(imageUrls).catch(error => {
          console.error('Failed to delete some Firebase images:', error);
        });
      }
      
      // Log deletion in inventory history
      await InventoryHistory.logChange({
        user: req.user.id,
        product: product._id,
        type: 'delete',
        quantityChange: 0,
        previousQuantity: product.quantity,
        newQuantity: 0,
        performedBy: req.user.id,
        note: 'Product deleted due to zero inventory after sale'
      });
    }
  }
  
  // Calculate profit
  const profitAmount = totalAmount - totalPurchaseCost;
  
  // Create transaction
  const transaction = await Transaction.create({
    user: req.user.id,
    type: 'sale',
    date: date || new Date(),
    products: processedProducts,
    customerName,
    customerPhone,
    customerEmail,
    customerCnic,
    soldImeiNumbers: soldImeiNumbers || [],
    soldColors: soldColors || [],
    purchaseFromName,
    purchaseFromAddress,
    amount: totalAmount,
    purchaseCost: totalPurchaseCost,
    profitAmount,
    paymentMethod,
    notes,
    status: 'completed'
  });
  
  // Update subscription usage
  if (subscription) {
    subscription.usage.transactionsThisMonth += 1;
    await subscription.save();
  }
  
  // Update storefront analytics
  const Storefront = require('../models/Storefront.model');
  const storefront = await Storefront.findOne({ user: req.user.id });
  if (storefront) {
    storefront.analytics.totalSales += totalAmount;
    await storefront.save();
  }
  
  res.status(201).json({
    success: true,
    message: 'Sale recorded successfully',
    data: transaction
  });
});

// @desc    Get financial totals
// @route   GET /api/transactions/totals
// @access  Private
exports.getTotals = asyncHandler(async (req, res, next) => {
  const { period = 'month' } = req.query;
  
  // Calculate date range based on period
  const now = new Date();
  let startDate;
  
  switch (period) {
    case 'day':
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case 'week':
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
      break;
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    default:
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  // Get transactions in date range
  const transactions = await Transaction.find({
    user: req.user.id,
    date: { $gte: startDate, $lte: now },
    status: { $ne: 'cancelled' }
  });

  // Calculate totals
  const sales = transactions
    .filter(t => t.type === 'sale')
    .reduce((sum, t) => sum + (t.amount || 0), 0);
    
  const expenses = transactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + (t.amount || 0), 0);

  const profit = sales - expenses;

  res.status(200).json({
    success: true,
    data: { sales, expenses, profit }
  });
});

// @desc    Get top selling products
// @route   GET /api/transactions/top-sellers
// @access  Private
exports.getTopSellers = asyncHandler(async (req, res, next) => {
  const { limit = 5 } = req.query;
  
  // Aggregate sales by product
  const topSellers = await Transaction.aggregate([
    {
      $match: {
        user: req.user.id,
        type: 'sale',
        status: { $ne: 'cancelled' }
      }
    },
    { $unwind: '$products' },
    {
      $group: {
        _id: '$products.product',
        totalQuantity: { $sum: '$products.quantity' },
        productName: { $first: '$products.name' }
      }
    },
    { $sort: { totalQuantity: -1 } },
    { $limit: parseInt(limit) }
  ]);

  const result = topSellers.map(item => ({
    productId: item._id,
    name: item.productName,
    quantity: item.totalQuantity
  }));

  res.status(200).json({
    success: true,
    data: result
  });
});

// @desc    Export transactions to Excel
// @route   GET /api/transactions/export/excel
// @access  Private
exports.exportExcel = asyncHandler(async (req, res, next) => {
  const transactions = await Transaction.find({
    user: req.user.id
  }).sort({ date: -1 });

  // Create CSV content
  const header = ['ID', 'Type', 'Date', 'Amount', 'Payment Method', 'Customer/Description', 'Products', 'Profit'];
  const csvRows = [header.join(',')];

  transactions.forEach(t => {
    const products = t.products?.map(p => `${p.name} x${p.quantity}`).join('; ') || '';
    const summary = t.type === 'sale' ? (t.customerName || '') : (t.description || '');
    const profit = t.profitAmount || '';
    
    const row = [
      t._id,
      t.type,
      new Date(t.date).toLocaleDateString(),
      t.amount,
      t.paymentMethod,
      summary,
      products,
      profit
    ].map(field => `"${field}"`).join(',');
    
    csvRows.push(row);
  });

  const csvContent = csvRows.join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=transactions.csv');
  res.status(200).send(csvContent);
});

// @desc    Create expense transaction
// @route   POST /api/transactions/expense
// @access  Private
exports.createExpense = asyncHandler(async (req, res, next) => {
  const { date, expenseCategory, description, amount, paymentMethod, notes } = req.body;
  
  const transaction = await Transaction.create({
    user: req.user.id,
    type: 'expense',
    date: date || new Date(),
    expenseCategory,
    description,
    amount,
    paymentMethod,
    notes,
    status: 'completed'
  });
  
  res.status(201).json({
    success: true,
    message: 'Expense recorded successfully',
    data: transaction
  });
});

// @desc    Update transaction (within 24 hours)
// @route   PUT /api/transactions/:id
// @access  Private
exports.updateTransaction = asyncHandler(async (req, res, next) => {
  let transaction = await Transaction.findById(req.params.id);
  
  if (!transaction) {
    return next(new ErrorResponse('Transaction not found', 404));
  }
  
  if (transaction.user.toString() !== req.user.id) {
    return next(new ErrorResponse('Not authorized', 403));
  }
  
  // Check if transaction is editable (within 24 hours)
  if (!transaction.isEditable) {
    return next(new ErrorResponse('Transaction can only be edited within 24 hours', 400));
  }
  
  transaction = await Transaction.findByIdAndUpdate(
    req.params.id,
    { 
      ...req.body,
      editedAt: new Date(),
      $inc: { editCount: 1 }
    },
    { new: true, runValidators: true }
  );
  
  res.status(200).json({
    success: true,
    message: 'Transaction updated successfully',
    data: transaction
  });
});

// @desc    Delete transaction (soft delete)
// @route   DELETE /api/transactions/:id
// @access  Private
exports.deleteTransaction = asyncHandler(async (req, res, next) => {
  const transaction = await Transaction.findById(req.params.id);
  
  if (!transaction) {
    return next(new ErrorResponse('Transaction not found', 404));
  }
  
  if (transaction.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized', 403));
  }
  
  transaction.deleted = true;
  await transaction.save();
  
  res.status(200).json({
    success: true,
    message: 'Transaction deleted successfully'
  });
});

// @desc    Get financial totals
// @route   GET /api/transactions/totals
// @access  Private
exports.getTotals = asyncHandler(async (req, res, next) => {
  const { period = 'month' } = req.query;
  
  const now = new Date();
  let startDate;
  
  switch (period) {
    case 'day':
      startDate = new Date(now.setHours(0, 0, 0, 0));
      break;
    case 'week':
      startDate = new Date(now.setDate(now.getDate() - 7));
      break;
    case 'month':
      startDate = new Date(now.setMonth(now.getMonth() - 1));
      break;
    case 'year':
      startDate = new Date(now.setFullYear(now.getFullYear() - 1));
      break;
    default:
      startDate = new Date(now.setMonth(now.getMonth() - 1));
  }
  
  const totals = await Transaction.getTotals(req.user.id, startDate, new Date());
  
  res.status(200).json({
    success: true,
    period,
    data: totals
  });
});

// @desc    Get top selling products
// @route   GET /api/transactions/top-sellers
// @access  Private
exports.getTopSellers = asyncHandler(async (req, res, next) => {
  const { limit = 10 } = req.query;
  
  const topSellers = await Transaction.getTopSellingProducts(req.user.id, parseInt(limit));
  
  res.status(200).json({
    success: true,
    count: topSellers.length,
    data: topSellers
  });
});

// @desc    Export transactions to Excel
// @route   GET /api/transactions/export/excel
// @access  Private
exports.exportTransactionsExcel = asyncHandler(async (req, res, next) => {
  const transactions = await Transaction.find({ 
    user: req.user.id, 
    deleted: false 
  }).sort({ date: -1 });
  
  // Generate CSV (can be opened in Excel)
  const headers = ['Invoice', 'Date', 'Type', 'Amount', 'Payment Method', 'Customer/Description', 'Status'];
  const rows = transactions.map(t => [
    t.invoiceNumber || '',
    t.date.toISOString().split('T')[0],
    t.type,
    t.amount,
    t.paymentMethod,
    t.type === 'sale' ? t.customerName || '' : t.description || '',
    t.status
  ]);
  
  const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=transactions.csv');
  res.status(200).send(csv);
});

