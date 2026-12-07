const express = require('express');
const statusController = require('../controllers/statusController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Status catalogue (built-in + custom) and which ones the caller may set.
router.get('/', requireAuth, statusController.list);

module.exports = router;
