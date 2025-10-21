const express = require('express');
const router = express.Router();
const {
  addToWishlist,
  removeFromWishlist,
  getWishlist,
  updateWishlistPreferences,
  clearWishlist,
  checkWishlistStatus,
  getWishlistStats
} = require('../controllers/wishlist.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const {
  validateMongoId,
  validate
} = require('../middleware/validation.middleware');

// All routes require buyer authentication
router.use(protect);
router.use(authorize('buyer', 'admin'));

// Wishlist operations
router.route('/')
  .get(getWishlist)
  .post(addToWishlist)
  .delete(clearWishlist);

router.get('/stats', getWishlistStats);

router.route('/:productId')
  .delete(validateMongoId, validate, removeFromWishlist);

router.get('/check/:productId', validateMongoId, validate, checkWishlistStatus);

router.put('/:productId/preferences', validateMongoId, validate, updateWishlistPreferences);

module.exports = router;

