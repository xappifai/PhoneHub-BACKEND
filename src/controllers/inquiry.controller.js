const Inquiry = require('../models/Inquiry.model');
const Product = require('../models/Product.model');
const User = require('../models/User.model');
const asyncHandler = require('../utils/asyncHandler');
const { ErrorResponse } = require('../utils/errorResponse');

// Resilient email sender - gracefully handles missing email config
const emailService = (() => {
  try {
    return require('../utils/emailService');
  } catch (e) {
    console.warn('Email service not configured, inquiry notifications will be skipped');
    return { sendEmail: async () => ({}) };
  }
})();

// @desc    Submit an inquiry (public/buyer)
// @route   POST /api/inquiries
// @access  Public
exports.submitInquiry = asyncHandler(async (req, res, next) => {
  const { 
    productId, 
    buyerName, 
    buyerEmail, 
    buyerPhone,
    message, 
    subject,
    inquiryType 
  } = req.body;
  
  // Validate required fields
  if (!productId || !buyerName || !buyerEmail || !message) {
    return next(new ErrorResponse('Please provide all required fields', 400));
  }
  
  // Check if product exists
  const product = await Product.findById(productId).populate('user', 'businessName email phone');
  
  if (!product || !product.isActive) {
    return next(new ErrorResponse('Product not found or no longer available', 404));
  }
  
  // Get IP address and user agent
  const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const userAgent = req.headers['user-agent'];
  
  // Create inquiry
  const inquiry = await Inquiry.create({
    product: productId,
    vendor: product.user._id,
    buyer: req.user?.id || null, // If logged in buyer
    buyerName,
    buyerEmail,
    buyerPhone,
    message,
    subject: subject || `Inquiry about ${product.name}`,
    inquiryType: inquiryType || 'general',
    ipAddress,
    userAgent,
    source: req.body.source || 'marketplace'
  });
  
  // Send email notification to vendor
  try {
    await emailService.sendEmail({
      email: product.user.email,
      subject: `New Inquiry: ${product.name}`,
      html: `
        <h2>New Product Inquiry</h2>
        <p>You have received a new inquiry for your product: <strong>${product.name}</strong></p>
        <hr>
        <p><strong>From:</strong> ${buyerName}</p>
        <p><strong>Email:</strong> ${buyerEmail}</p>
        ${buyerPhone ? `<p><strong>Phone:</strong> ${buyerPhone}</p>` : ''}
        <p><strong>Message:</strong></p>
        <p>${message}</p>
        <hr>
        <p>Please log in to your dashboard to respond to this inquiry.</p>
      `
    });
  } catch (emailError) {
    console.error('Failed to send inquiry email notification:', emailError);
    // Don't fail the request if email fails
  }
  
  // Populate inquiry details for response
  await inquiry.populate([
    { path: 'product', select: 'name brand model images' },
    { path: 'vendor', select: 'businessName email phone' }
  ]);
  
  res.status(201).json({
    success: true,
    message: 'Inquiry submitted successfully. The vendor will contact you soon.',
    data: inquiry
  });
});

// @desc    Get all inquiries for a vendor
// @route   GET /api/inquiries/vendor
// @access  Private (Vendor only)
exports.getVendorInquiries = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 20, status, productId } = req.query;
  
  const query = { vendor: req.user.id };
  
  if (status) query.status = status;
  if (productId) query.product = productId;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const inquiries = await Inquiry.find(query)
    .populate({
      path: 'product',
      select: 'name brand model images category'
    })
    .populate({
      path: 'buyer',
      select: 'name email phone'
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Inquiry.countDocuments(query);
  
  // Get unread count
  const unreadCount = await Inquiry.countDocuments({
    vendor: req.user.id,
    isReadByVendor: false
  });
  
  res.status(200).json({
    success: true,
    count: inquiries.length,
    total,
    unreadCount,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: inquiries
  });
});

// @desc    Get all inquiries for a buyer
// @route   GET /api/inquiries/buyer
// @access  Private (Buyer only)
exports.getBuyerInquiries = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 20, status } = req.query;
  
  // Get inquiries either by buyer ID or by email
  const query = {
    $or: [
      { buyer: req.user.id },
      { buyerEmail: req.user.email }
    ]
  };
  
  if (status) query.status = status;
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const inquiries = await Inquiry.find(query)
    .populate({
      path: 'product',
      select: 'name brand model images category'
    })
    .populate({
      path: 'vendor',
      select: 'businessName email phone'
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Inquiry.countDocuments(query);
  
  // Get unread responses count
  const unreadCount = await Inquiry.countDocuments({
    $or: [
      { buyer: req.user.id },
      { buyerEmail: req.user.email }
    ],
    status: 'responded',
    isReadByBuyer: false
  });
  
  res.status(200).json({
    success: true,
    count: inquiries.length,
    total,
    unreadCount,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: inquiries
  });
});

// @desc    Get single inquiry details
// @route   GET /api/inquiries/:id
// @access  Private (Vendor or Buyer who owns it)
exports.getInquiry = asyncHandler(async (req, res, next) => {
  const inquiry = await Inquiry.findById(req.params.id)
    .populate({
      path: 'product',
      select: 'name brand model images category price'
    })
    .populate({
      path: 'vendor',
      select: 'businessName email phone location'
    })
    .populate({
      path: 'buyer',
      select: 'name email phone'
    })
    .populate({
      path: 'response.respondedBy',
      select: 'name businessName'
    });
  
  if (!inquiry) {
    return next(new ErrorResponse('Inquiry not found', 404));
  }
  
  // Check authorization
  const isVendor = inquiry.vendor._id.toString() === req.user.id;
  const isBuyer = inquiry.buyer && inquiry.buyer._id.toString() === req.user.id;
  const isBuyerByEmail = inquiry.buyerEmail === req.user.email;
  
  if (!isVendor && !isBuyer && !isBuyerByEmail && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized to access this inquiry', 403));
  }
  
  // Mark as read
  if (isVendor) {
    await inquiry.markAsReadByVendor();
  } else if (isBuyer || isBuyerByEmail) {
    await inquiry.markAsReadByBuyer();
  }
  
  res.status(200).json({
    success: true,
    data: inquiry
  });
});

// @desc    Respond to an inquiry
// @route   PUT /api/inquiries/:id/respond
// @access  Private (Vendor only)
exports.respondToInquiry = asyncHandler(async (req, res, next) => {
  const { message } = req.body;
  
  if (!message || message.trim().length === 0) {
    return next(new ErrorResponse('Please provide a response message', 400));
  }
  
  const inquiry = await Inquiry.findById(req.params.id)
    .populate('product', 'name')
    .populate('vendor', 'businessName');
  
  if (!inquiry) {
    return next(new ErrorResponse('Inquiry not found', 404));
  }
  
  // Check if user is the vendor
  if (inquiry.vendor._id.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new ErrorResponse('Not authorized to respond to this inquiry', 403));
  }
  
  // Respond to inquiry
  await inquiry.respond(message, req.user.id);
  
  // Send email notification to buyer
  try {
    await emailService.sendEmail({
      email: inquiry.buyerEmail,
      subject: `Response to your inquiry: ${inquiry.product.name}`,
      html: `
        <h2>Vendor Response</h2>
        <p>You have received a response to your inquiry about: <strong>${inquiry.product.name}</strong></p>
        <hr>
        <p><strong>From:</strong> ${inquiry.vendor.businessName}</p>
        <p><strong>Your Message:</strong></p>
        <p>${inquiry.message}</p>
        <hr>
        <p><strong>Vendor's Response:</strong></p>
        <p>${message}</p>
        <hr>
        <p>You can contact the vendor directly at: ${inquiry.vendor.email}</p>
      `
    });
  } catch (emailError) {
    console.error('Failed to send inquiry response email:', emailError);
    // Don't fail the request if email fails
  }
  
  res.status(200).json({
    success: true,
    message: 'Response sent successfully',
    data: inquiry
  });
});

// @desc    Close an inquiry
// @route   PUT /api/inquiries/:id/close
// @access  Private (Vendor or Buyer)
exports.closeInquiry = asyncHandler(async (req, res, next) => {
  const inquiry = await Inquiry.findById(req.params.id);
  
  if (!inquiry) {
    return next(new ErrorResponse('Inquiry not found', 404));
  }
  
  // Check authorization
  const isVendor = inquiry.vendor.toString() === req.user.id;
  const isBuyer = inquiry.buyer && inquiry.buyer.toString() === req.user.id;
  const isBuyerByEmail = inquiry.buyerEmail === req.user.email;
  
  if (!isVendor && !isBuyer && !isBuyerByEmail) {
    return next(new ErrorResponse('Not authorized to close this inquiry', 403));
  }
  
  inquiry.status = 'closed';
  await inquiry.save();
  
  res.status(200).json({
    success: true,
    message: 'Inquiry closed successfully',
    data: inquiry
  });
});

// @desc    Get inquiry statistics for vendor
// @route   GET /api/inquiries/vendor/stats
// @access  Private (Vendor only)
exports.getVendorInquiryStats = asyncHandler(async (req, res, next) => {
  const stats = await Inquiry.getVendorStats(req.user.id);
  
  // Get inquiries by type
  const byType = await Inquiry.aggregate([
    { $match: { vendor: new mongoose.Types.ObjectId(req.user.id) } },
    {
      $group: {
        _id: '$inquiryType',
        count: { $sum: 1 }
      }
    }
  ]);
  
  // Get recent inquiries trend (last 7 days)
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  const recentTrend = await Inquiry.aggregate([
    {
      $match: {
        vendor: new mongoose.Types.ObjectId(req.user.id),
        createdAt: { $gte: sevenDaysAgo }
      }
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  
  res.status(200).json({
    success: true,
    data: {
      ...stats,
      byType: byType.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      recentTrend
    }
  });
});

module.exports = exports;

