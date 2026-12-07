const express = require('express');
const multer = require('multer');

const fileController = require('../controllers/fileController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const canManageBatches = requireRole('admin');

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES },
});

const router = express.Router();

router.post('/', requireAuth, canManageBatches, upload.single('file'), fileController.uploadFile);
router.get('/', requireAuth, fileController.listFiles);
router.get('/:id/issues', requireAuth, fileController.getIssues);
router.get('/:id', requireAuth, fileController.getFile);
router.post('/:id/parse', requireAuth, canManageBatches, fileController.parseFile);
// DELETE moves a batch to the Trash; /restore brings it back; /permanent
// removes it (and its cases) for good — only from the Trash.
router.delete('/:id', requireAuth, canManageBatches, fileController.trashFile);
router.post('/:id/restore', requireAuth, canManageBatches, fileController.restoreFile);
router.delete('/:id/permanent', requireAuth, canManageBatches, fileController.deleteFile);

module.exports = router;