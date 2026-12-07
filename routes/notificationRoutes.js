const express = require('express');
const notificationController = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireAuth, notificationController.list);
router.post('/seen', requireAuth, notificationController.markSeen);
router.post('/read', requireAuth, notificationController.markRead);

module.exports = router;
