const notificationService = require('../services/notificationService');

async function list(req, res, next) {
    try {
        const limit = req.query.limit ? Math.min(Number(req.query.limit) || 50, 100) : 50;
        const result = await notificationService.listForUser(req.user.id, { limit });
        return res.json(result);
    } catch (err) {
        return next(err);
    }
}

async function markSeen(req, res, next) {
    try {
        const modified = await notificationService.markSeen(req.user.id);
        return res.json({ modified });
    } catch (err) {
        return next(err);
    }
}

async function markRead(req, res, next) {
    try {
        const id = req.body && req.body.id ? String(req.body.id) : null;
        const modified = await notificationService.markRead(req.user.id, id);
        return res.json({ modified });
    } catch (err) {
        return next(err);
    }
}

module.exports = { list, markSeen, markRead };
