const multer = require('multer');
const path = require('path');
const { ErrorResponse } = require('../utils/errorResponse');

// Configure multer storage (disk) - kept for legacy, not used in Firebase flow
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'public/uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter
const fileFilter = (req, file, cb) => {
  // Accept images only
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new ErrorResponse('Only image files are allowed', 400), false);
  }
};

// Multer upload configuration (disk)
const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 // 5MB default
  },
  fileFilter: fileFilter
});

// Export different upload configurations
exports.uploadSingle = upload.single('image');
exports.uploadMultiple = upload.array('images', 10); // Max 10 images
exports.uploadFields = upload.fields([
  { name: 'banner', maxCount: 1 },
  { name: 'logo', maxCount: 1 },
  { name: 'images', maxCount: 10 }
]);

// Memory upload no longer used; frontend uploads directly to Firebase.

