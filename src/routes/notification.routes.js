const express = require('express');
const router = express.Router();
const {
  getNotifications,
  getNotificationById,
  markAsRead,
  markAllAsRead,
  deleteNotifications,
  deleteNotification,
  getUnreadCount,
  createNotification
} = require('../controllers/notification.controller');
const { protect } = require('../middleware/auth.middleware');

// All routes are protected
router.use(protect);

// Main routes
router.route('/')
  .get(getNotifications)
  .post(createNotification)
  .delete(deleteNotifications);

// Special action routes (must be before /:id routes)
router.get('/unread-count', getUnreadCount);
router.put('/mark-read', markAsRead);
router.put('/mark-all-read', markAllAsRead);

// Single notification routes
router.route('/:id')
  .get(getNotificationById)
  .delete(deleteNotification);

module.exports = router;

