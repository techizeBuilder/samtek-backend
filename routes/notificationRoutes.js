import express from 'express';
import { authenticateToken as auth } from '../middleware/auth.js';
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification
} from '../controllers/notificationController.js';

const router = express.Router();

// Get notifications for current user
router.get('/notifications', auth, getNotifications);

// Get unread count
router.get('/notifications/unread-count', auth, getUnreadCount);

// Mark notification as read
router.patch('/notifications/:id/read', auth, markAsRead);

// Mark all notifications as read
router.patch('/notifications/mark-all-read', auth, markAllAsRead);

// Security row 18 (22 Dec 2026), I2: POST /notifications/test is removed: any login could put any message in any
// company's bells (or every company's). No screen used it.

// Delete notification
router.delete('/notifications/:id', auth, deleteNotification);

export default router;