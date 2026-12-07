const statusService = require('../services/statusService');

async function list(req, res, next) {
    try {
        return res.json(statusService.listForUser(req.user));
    } catch (err) {
        return next(err);
    }
}

module.exports = { list };
