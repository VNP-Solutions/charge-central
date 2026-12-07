const express = require('express');
const multer = require('multer');
const c = require('../controllers/chargingController');
const { requireAuth } = require('../middleware/authMiddleware');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const router = express.Router();

// Everything here acts on the signed-in person's own Chargebook.
router.use(requireAuth);

router.post('/scope', c.scopeSummary);

// Charge in bulk: processor file out, processor results in.
router.post('/export', c.exportForProcessor);
router.get('/exports', c.recentExports);
router.post('/exports/:id/download', c.redownloadExport);
router.post('/reconcile/preview', upload.single('file'), c.reconcilePreview);
router.post('/reconcile/apply', c.reconcileApply);

// Charge individually: guided, resumable runs.
router.get('/runs/active', c.activeRun);
router.post('/runs', c.startRun);
router.get('/runs/:id', c.getRun);
router.post('/runs/:id/outcome', c.recordOutcome);
router.post('/runs/:id/position', c.setPosition);
router.post('/runs/:id/milestone', c.ackMilestone);
router.post('/runs/:id/finish', c.finishRun);
router.post('/runs/:id/abandon', c.abandonRun);

module.exports = router;
