const chargingService = require('../services/chargingService');

function sendXlsx(res, buffer, filename) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Export-Filename', encodeURIComponent(filename));
    return res.send(buffer);
}

const wrap = (fn) => async (req, res, next) => {
    try { await fn(req, res); } catch (err) { next(err); }
};

module.exports = {
    scopeSummary: wrap(async (req, res) => {
        res.json(await chargingService.scopeSummary({ user: req.user, ids: (req.body || {}).ids }));
    }),
    exportForProcessor: wrap(async (req, res) => {
        const body = req.body || {};
        const out = await chargingService.exportForProcessor({ user: req.user, scope: body.scope, processorId: body.processor_id });
        res.setHeader('X-Export-Count', String(out.count));
        res.setHeader('X-Export-Id', out.exportId);
        sendXlsx(res, out.buffer, out.fileName);
    }),
    recentExports: wrap(async (req, res) => {
        res.json({ items: await chargingService.recentExports({ user: req.user }) });
    }),
    redownloadExport: wrap(async (req, res) => {
        const out = await chargingService.redownloadExport({ user: req.user, exportId: req.params.id });
        sendXlsx(res, out.buffer, out.fileName);
    }),
    reconcilePreview: wrap(async (req, res) => {
        if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
        const body = req.body || {};
        res.json(await chargingService.reconcilePreview({
            user: req.user,
            buffer: req.file.buffer,
            processorId: body.processor_id || null,
            resultHeader: body.result_header || '',
        }));
    }),
    reconcileApply: wrap(async (req, res) => {
        const body = req.body || {};
        res.json(await chargingService.reconcileApply({
            user: req.user,
            rows: body.rows,
            processorName: body.processor_name || '',
            includeOther: body.include_other === true,
        }));
    }),
    activeRun: wrap(async (req, res) => {
        res.json({ run: await chargingService.activeRun(req.user) });
    }),
    startRun: wrap(async (req, res) => {
        res.status(201).json({ run: await chargingService.startRun({ user: req.user, scope: (req.body || {}).scope }) });
    }),
    getRun: wrap(async (req, res) => {
        res.json(await chargingService.getRun({ user: req.user, runId: req.params.id }));
    }),
    recordOutcome: wrap(async (req, res) => {
        const b = req.body || {};
        res.json(await chargingService.recordOutcome({
            user: req.user, runId: req.params.id, recordId: b.record_id, outcome: b.outcome, processor: b.processor, note: b.note,
        }));
    }),
    setPosition: wrap(async (req, res) => {
        res.json({ run: await chargingService.setPosition({ user: req.user, runId: req.params.id, position: (req.body || {}).position }) });
    }),
    ackMilestone: wrap(async (req, res) => {
        res.json({ run: await chargingService.ackMilestone({ user: req.user, runId: req.params.id, milestone: (req.body || {}).milestone }) });
    }),
    abandonRun: wrap(async (req, res) => {
        res.json({ run: await chargingService.abandonRun({ user: req.user, runId: req.params.id }) });
    }),
    finishRun: wrap(async (req, res) => {
        res.json({ run: await chargingService.finishRun({ user: req.user, runId: req.params.id }) });
    }),
};
