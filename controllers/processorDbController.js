const processorDb = require('../services/processorDbService');

const wrap = (fn) => async (req, res, next) => {
    try { await fn(req, res); } catch (err) { next(err); }
};

function sendXlsx(res, buffer, filename) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
}

const userName = (req) => `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() || req.user.email;

module.exports = {
    // GET for simple calls; POST /query carries column filters of any size.
    list: wrap(async (req, res) => {
        const q = { ...req.query, ...(req.body || {}) };
        res.json(await processorDb.query({ search: q.q, processor: q.processor, status: q.status, page: q.page, limit: q.limit, sort: q.sort, filters: q.filters }));
    }),
    distinct: wrap(async (req, res) => {
        const b = req.body || {};
        res.json(await processorDb.distinct({ field: req.params.field, search: b.q, processor: b.processor, status: b.status, filters: b.filters, valueSearch: b.valueSearch }));
    }),
    stats: wrap(async (req, res) => {
        res.json(await processorDb.stats());
    }),
    setStatus: wrap(async (req, res) => {
        const b = req.body || {};
        res.json({ item: await processorDb.setStatus({ id: req.params.id, processorName: b.processor, status: b.status, userName: userName(req) }) });
    }),
    upload: wrap(async (req, res) => {
        if (!req.file) { res.status(400).json({ error: 'Choose the Processor DB file.' }); return; }
        res.json(await processorDb.importBuffer(req.file.buffer, { userName: userName(req) }));
    }),
    template: wrap(async (req, res) => {
        sendXlsx(res, await processorDb.buildFile(), 'processor-db-template.xlsx');
    }),
    exportAll: wrap(async (req, res) => {
        sendXlsx(res, await processorDb.buildFile({ withData: true }), `processor-db-${new Date().toISOString().slice(0, 10)}.xlsx`);
    }),
};
