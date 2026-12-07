const express = require('express');
const multer = require('multer');
const c = require('../controllers/chargeController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');
const { attachmentRouter } = require('./attachmentRoutes');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const router = express.Router();

router.get('/columns', requireAuth, c.columns);
router.post('/', requireAuth, requireRole('admin'), c.createRecord);
router.post('/query', requireAuth, c.queryData);
router.post('/distinct/:field', requireAuth, c.distinct);
router.get('/stats', requireAuth, c.stats);
router.get('/analytics', requireAuth, requireRole('admin'), c.analytics);
router.post('/export', requireAuth, c.exportData);
router.post('/archive', requireAuth, requireRole('admin'), c.archiveSuccess);
router.post('/send-to-comms', requireAuth, requireRole('admin'), c.sendToComms);
router.get('/send-to-comms/:jobId', requireAuth, requireRole('admin'), c.sendToCommsJob);
router.get('/comms-status', requireAuth, c.commsStatus);
router.post('/bulk-update', requireAuth, c.bulkUpdate);
router.post('/bulk-file', requireAuth, upload.single('file'), c.bulkFile);
router.post('/templates/bulk', requireAuth, c.bulkTemplate);
router.get('/templates/batch', requireAuth, c.batchTemplate);

router.use('/:id/attachments', requireAuth, attachmentRouter('charge'));

router.patch('/:id/full', requireAuth, c.editRecord);
// Keep the :id PATCH last so it doesn't shadow the named routes above.
router.patch('/:id', requireAuth, c.updateRecord);

module.exports = router;
