const express = require('express');
const multer = require('multer');
const { forKind } = require('../controllers/attachmentController');
const { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } = require('../services/attachmentService');

const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_UPLOAD },
    // Keeps non-English file names intact (the default mangles them).
    defParamCharset: 'utf8',
}).array('files', MAX_FILES_PER_UPLOAD);

// Multer's errors carry no HTTP status: say what went wrong instead of a 500.
function parseFiles(req, res, next) {
    parser(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            err.statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
            if (err.code === 'LIMIT_FILE_SIZE') err.message = `Files can be up to ${MAX_FILE_BYTES / (1024 * 1024)} MB each.`;
            if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') err.message = `Add up to ${MAX_FILES_PER_UPLOAD} files at a time.`;
        }
        next(err);
    });
}

// Mounted under /:id/attachments, behind requireAuth, by each record's router.
function attachmentRouter(kind) {
    const c = forKind(kind);
    const router = express.Router({ mergeParams: true });
    router.get('/', c.list);
    router.post('/', parseFiles, c.upload);
    router.get('/:attachmentId/file', c.file);
    router.delete('/:attachmentId', c.remove);
    return router;
}

module.exports = { attachmentRouter };
