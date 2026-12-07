const attachmentService = require('../services/attachmentService');

// Always carries the UTF-8 name, so accented and non-Latin names save correctly.
function downloadDisposition(name) {
    const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    const utf8 = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

// Handlers for one record kind ('charge').
function forKind(kind) {
    const params = (req) => ({ kind, user: req.user, id: req.params.id, attachmentId: req.params.attachmentId });

    async function list(req, res, next) {
        try {
            return res.json(await attachmentService.list(params(req)));
        } catch (err) {
            return next(err);
        }
    }

    async function upload(req, res, next) {
        try {
            const result = await attachmentService.add({ ...params(req), files: req.files });
            return res.status(201).json(result);
        } catch (err) {
            return next(err);
        }
    }

    // Verified images display inline (thumbnails, opening in a tab); everything
    // else — and ?download=1 — is forced to download, so an uploaded HTML or
    // similar file can never run as a page on this site.
    async function file(req, res, next) {
        try {
            const { attachment, buffer } = await attachmentService.read(params(req));
            res.set('X-Content-Type-Options', 'nosniff');
            res.set('Cache-Control', 'private, max-age=3600');
            if (attachment.is_image && req.query.download !== '1') {
                res.type(attachment.mime_type);
                res.set('Content-Disposition', 'inline');
            } else {
                res.set('Content-Disposition', downloadDisposition(attachment.name));
                res.type('application/octet-stream');
            }
            return res.send(buffer);
        } catch (err) {
            return next(err);
        }
    }

    async function remove(req, res, next) {
        try {
            return res.json(await attachmentService.remove(params(req)));
        } catch (err) {
            return next(err);
        }
    }

    return { list, upload, file, remove };
}

module.exports = { forKind };
