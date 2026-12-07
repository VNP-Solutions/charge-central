const statusService = require('../services/statusService');
const processorService = require('../services/processorService');
const masterFieldService = require('../services/masterFieldService');

const wrap = (fn) => async (req, res, next) => {
    try { await fn(req, res); } catch (err) { next(err); }
};

function sendXlsx(res, buffer, filename) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
}

module.exports = {
    createStatus: wrap(async (req, res) => {
        const { name, variant, destination } = req.body || {};
        res.status(201).json({ item: await statusService.createStatus({ name, variant, destination, actorId: req.userId }) });
    }),
    deleteStatus: wrap(async (req, res) => {
        res.json(await statusService.deleteStatus(req.params.id));
    }),

    // ---- Master template: custom fields ----
    listFields: wrap(async (req, res) => {
        res.json(await masterFieldService.list());
    }),
    createField: wrap(async (req, res) => {
        res.status(201).json({ item: await masterFieldService.create({ ...(req.body || {}), actorId: req.userId }) });
    }),
    deleteField: wrap(async (req, res) => {
        res.json(await masterFieldService.remove(req.params.id));
    }),

    // ---- Processors + child templates ----
    listProcessors: wrap(async (req, res) => {
        const all = req.query.all === '1' && req.userRole === 'admin';
        res.json({ items: await processorService.list({ includeInactive: all }) });
    }),
    parseTemplate: wrap(async (req, res) => {
        if (!req.file) { res.status(400).json({ error: 'Choose the child template file.' }); return; }
        res.json(processorService.parseTemplate(req.file.buffer, req.file.originalname));
    }),
    createProcessor: wrap(async (req, res) => {
        res.status(201).json({ item: await processorService.create({ ...(req.body || {}), actorId: req.userId }) });
    }),
    updateProcessor: wrap(async (req, res) => {
        res.json({ item: await processorService.update(req.params.id, req.body || {}) });
    }),
    deleteProcessor: wrap(async (req, res) => {
        res.json(await processorService.remove(req.params.id));
    }),
    processorTemplate: wrap(async (req, res) => {
        const p = await processorService.getById(req.params.id);
        sendXlsx(res, processorService.blankTemplate(p), `${p.name.replace(/[^\w-]+/g, '-')}-child-template.xlsx`);
    }),
};
