const express = require('express');
const router = express.Router();
const {
  getProfile,
  updateProfile,
  uploadAvatar,
  deleteAccount,
  getSettings,
  updateSettings,
  changePassword
} = require('../controllers/user.controller');
const { protect } = require('../middleware/auth.middleware');

// All routes are protected
router.use(protect);

router.route('/profile')
  .get(getProfile)
  .put(updateProfile);

router.route('/settings')
  .get(getSettings)
  .put(updateSettings);

router.put('/avatar', uploadAvatar);
router.put('/change-password', changePassword);
router.delete('/account', deleteAccount);

module.exports = router;

