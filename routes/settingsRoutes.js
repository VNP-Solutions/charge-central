const express = require('express');
const multer = require('multer');
const c = require('../controllers/settingsController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const router = express.Router();
const admin = requireRole('admin');

router.post('/statuses', requireAuth, admin, c.createStatus);
router.delete('/statuses/:id', requireAuth, admin, c.deleteStatus);

// Master template fields (admins add their own columns).
router.get('/fields', requireAuth, c.listFields);
router.post('/fields', requireAuth, admin, c.createField);
router.delete('/fields/:id', requireAuth, admin, c.deleteField);

// Every member needs the processor list (to charge); only admins change it.
router.get('/processors', requireAuth, c.listProcessors);
router.post('/processors/parse-template', requireAuth, admin, upload.single('file'), c.parseTemplate);
router.post('/processors', requireAuth, admin, c.createProcessor);
router.patch('/processors/:id', requireAuth, admin, c.updateProcessor);
router.delete('/processors/:id', requireAuth, admin, c.deleteProcessor);
router.get('/processors/:id/template', requireAuth, c.processorTemplate);

module.exports = router;
