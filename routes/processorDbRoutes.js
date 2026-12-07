const express = require('express');
const multer = require('multer');
const c = require('../controllers/processorDbController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const router = express.Router();
const admin = requireRole('admin');

// Everyone can see which processors are set up for which property; only
// admins change it.
router.get('/', requireAuth, c.list);
router.post('/query', requireAuth, c.list);
router.post('/distinct/:field', requireAuth, c.distinct);
router.get('/stats', requireAuth, c.stats);
router.get('/template', requireAuth, c.template);
router.get('/export', requireAuth, c.exportAll);
router.post('/upload', requireAuth, admin, upload.single('file'), c.upload);
router.patch('/:id/status', requireAuth, admin, c.setStatus);

module.exports = router;
