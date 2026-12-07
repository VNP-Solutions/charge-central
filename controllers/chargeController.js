const XLSX = require('xlsx');
const chargeService = require('../services/chargeService');
const {
    MASTER_COLUMNS,
    TEMPLATE_LAYOUT,
    templateHeaders,
    FIELD_TYPES,
    SYSTEM_COLUMNS,
    REQUIRED_FIELDS,
    formatDate,
    formatDateTime,
    formatExpiry,
    readWorkbook,
    normalizeHeader,
} = require('../services/chargeTemplate');

// Export / bulk-edit column order: the master template (custom fields
// included), then the app's own columns. Built per request — custom fields can
// change at any time.
function exportColumns() {
    return [...MASTER_COLUMNS, ...SYSTEM_COLUMNS];
}

function cellFor(row, col) {
    const v = row[col.field];
    if (v === undefined || v === null || v === '') return '';
    switch (col.type) {
        case 'date': return formatDate(v);
        case 'datetime': return formatDateTime(v);
        case 'expiry': return formatExpiry(v, 'MM/YYYY');
        case 'number':
        case 'integer':
        case 'currency':
        case 'percent': return Number(v);
        case 'boolean': return v ? 'Yes' : 'No';
        default: return String(v);
    }
}

// `headers` restricts (in canonical order) the columns written.
// `columns` = field names (or, for older callers, headers) to include.
function buildExportBuffer(rows, columns, sheetName = 'Transactions') {
    const all = exportColumns();
    let cols = all;
    if (Array.isArray(columns) && columns.length) {
        const want = new Set(columns);
        const filtered = all.filter((c) => want.has(c.field) || (!c.occurrence && want.has(c.header)));
        if (filtered.length) cols = filtered;
    }
    const aoa = [cols.map((c) => c.header)];
    for (const row of rows) aoa.push(cols.map((c) => cellFor(row, c)));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Card numbers / CVVs / IDs stay text so Excel never mangles them.
    cols.forEach((c, ci) => {
        if (!['card', 'expiry', 'code'].includes(c.type)) return;
        for (let ri = 1; ri < aoa.length; ri++) {
            const ref = XLSX.utils.encode_cell({ r: ri, c: ci });
            if (ws[ref] && ws[ref].v !== '') { ws[ref].t = 's'; ws[ref].v = String(ws[ref].v); ws[ref].z = '@'; }
        }
    });
    ws['!cols'] = cols.map((c) => ({ wch: Math.min(36, Math.max(10, c.header.length + 2)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function sendXlsx(res, buffer, filename) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Export-Filename', encodeURIComponent(filename));
    return res.send(buffer);
}

function today() {
    return new Date().toISOString().slice(0, 10);
}

function queryArgs(req) {
    const body = req.body || {};
    return {
        user: req.user,
        view: body.view,
        filters: body.filters || {},
        sort: Array.isArray(body.sort) ? body.sort : [],
        search: body.search,
        statusTab: body.statusTab || undefined,
        urgentOnly: body.urgentOnly === true,
        chargeableOnly: body.chargeableOnly === true,
    };
}

async function queryData(req, res, next) {
    try {
        const body = req.body || {};
        const result = await chargeService.queryData({
            ...queryArgs(req),
            limit: body.limit != null ? Math.min(Number(body.limit) || 50, 5000) : undefined,
            skip: body.skip != null ? Number(body.skip) : undefined,
            recentByMe: body.recentByMe === true,
        });
        return res.json(result);
    } catch (err) { return next(err); }
}

async function distinct(req, res, next) {
    try {
        const body = req.body || {};
        const result = await chargeService.distinctValues({
            ...queryArgs(req),
            field: req.params.field,
            valueSearch: body.valueSearch,
            limit: body.limit ? Number(body.limit) : undefined,
        });
        return res.json(result);
    } catch (err) { return next(err); }
}

async function stats(req, res, next) {
    try {
        return res.json(await chargeService.getStats({ user: req.user, view: req.query.view, period: req.query.period || 'all' }));
    } catch (err) { return next(err); }
}

async function analytics(req, res, next) {
    try {
        return res.json(await chargeService.getAnalytics({ user: req.user, period: req.query.period || 'month' }));
    } catch (err) { return next(err); }
}

async function rowsFor(req) {
    const body = req.body || {};
    if (Array.isArray(body.ids) && body.ids.length > 0) return chargeService.getByIds({ user: req.user, ids: body.ids });
    return chargeService.queryAll(queryArgs(req));
}

async function exportData(req, res, next) {
    try {
        const rows = await rowsFor(req);
        const columns = Array.isArray((req.body || {}).columns) ? req.body.columns : null;
        return sendXlsx(res, buildExportBuffer(rows, columns), `charge-export-${today()}.xlsx`);
    } catch (err) { return next(err); }
}

async function updateRecord(req, res, next) {
    try {
        const updates = (req.body && req.body.updates) || req.body || {};
        const result = await chargeService.updateRecords({ user: req.user, ids: [req.params.id], updates });
        if (result.matched === 0) return res.status(404).json({ error: "Transaction not found, or it isn't assigned to you." });
        return res.json({ item: result.items[0] || null });
    } catch (err) { return next(err); }
}

async function editRecord(req, res, next) {
    try {
        const updates = (req.body && req.body.updates) || req.body || {};
        const result = await chargeService.editRecordFull({ user: req.user, id: req.params.id, updates });
        if (result.matched === 0) return res.status(404).json({ error: "Transaction not found, or it isn't assigned to you." });
        return res.json({ item: result.item });
    } catch (err) { return next(err); }
}

async function createRecord(req, res, next) {
    try {
        const data = (req.body && req.body.data) || req.body || {};
        const result = await chargeService.createRecord({ user: req.user, data });
        return res.status(201).json({ item: result.item });
    } catch (err) { return next(err); }
}

async function bulkUpdate(req, res, next) {
    try {
        const body = req.body || {};
        const result = await chargeService.updateRecords({
            user: req.user,
            ids: Array.isArray(body.ids) ? body.ids : [],
            updates: body.updates || {},
        });
        return res.json({ matched: result.matched, modified: result.modified, skipped: result.skipped });
    } catch (err) { return next(err); }
}

// Bulk edit: the template IS the export format, restricted to the chosen
// columns (Reservation ID always kept as the match key).
async function bulkTemplate(req, res, next) {
    try {
        const body = req.body || {};
        let columns = null;
        if (Array.isArray(body.columns) && body.columns.length) columns = Array.from(new Set(['reservation_id', ...body.columns]));
        const ids = Array.isArray(body.ids) ? body.ids : [];
        const rows = ids.length ? await chargeService.getByIds({ user: req.user, ids }) : [];
        return sendXlsx(res, buildExportBuffer(rows, columns, 'Bulk Update'), rows.length ? 'bulk-update-prefilled.xlsx' : 'bulk-update-template.xlsx');
    } catch (err) { return next(err); }
}

async function bulkFile(req, res, next) {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
        let aoa;
        try {
            const wb = readWorkbook(req.file.buffer);
            aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true, blankrows: false });
        } catch (e) {
            return res.status(400).json({ error: 'Could not read this file as a spreadsheet.' });
        }
        const headerIdx = aoa.findIndex((r) => (r || []).some((c) => /reservation\s*id/i.test(String(c))));
        if (headerIdx === -1) return res.status(400).json({ error: 'The sheet needs a "Reservation ID" column.' });
        const headers = aoa[headerIdx].map(normalizeHeader);
        const rows = aoa.slice(headerIdx + 1);
        const result = await chargeService.bulkUpdateFromRows({ user: req.user, headers, rows });
        return res.json(result);
    } catch (err) { return next(err); }
}

// Blank master template for batch uploads — the published layout exactly
// (spacer columns and repeated transaction headers included), plus any custom
// fields at the end.
function batchTemplate(req, res) {
    const headers = templateHeaders();
    const ws = XLSX.utils.aoa_to_sheet([headers]);
    ws['!cols'] = headers.map((h) => ({ wch: h ? Math.min(36, Math.max(12, h.length + 2)) : 4 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    return sendXlsx(res, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'charge-utility-master-template.xlsx');
}

// The template's columns, for the upload page and the column pickers.
function columns(req, res) {
    return res.json({
        master: MASTER_COLUMNS.map((c) => ({
            header: c.header, field: c.field, label: c.label, type: c.type, required: !!c.required,
            aliases: c.aliases || [], match: c.match || null, occurrence: c.occurrence || null, group: c.group || null, custom: !!c.custom,
        })),
        layout: TEMPLATE_LAYOUT.map((c) => (c ? c.field : null)),
        system: SYSTEM_COLUMNS.map((c) => ({ header: c.header, field: c.field, label: c.label, type: c.type })),
        types: FIELD_TYPES,
        required: REQUIRED_FIELDS,
    });
}

function selectionArgs(req) {
    const body = req.body || {};
    return {
        user: req.user,
        ids: Array.isArray(body.ids) ? body.ids : null,
        filters: body.filters || {},
        search: body.search,
        sort: Array.isArray(body.sort) ? body.sort : [],
    };
}

// Success / Declined → History: download the export, then the rows move to
// History. body.view = 'success' (default) | 'declined'.
async function archiveSuccess(req, res, next) {
    try {
        const body = req.body || {};
        const view = body.view === 'declined' ? 'declined' : 'success';
        const { rows, archived } = await chargeService.archiveRows({ ...selectionArgs(req), view });
        const columns = Array.isArray(body.columns) ? body.columns : null;
        res.setHeader('X-Archived-Count', String(archived));
        const label = view === 'declined' ? 'Declined' : 'Success';
        return sendXlsx(res, buildExportBuffer(rows, columns, label), `${view}-export-${today()}.xlsx`);
    } catch (err) { return next(err); }
}

// Declined → Comms Utility, then archived to History. Runs as a job the page
// polls, so the progress modal shows each stage.
async function sendToComms(req, res, next) {
    try {
        const job = await require('../services/commsSendJobs').start(selectionArgs(req));
        return res.status(202).json(job);
    } catch (err) { return next(err); }
}

function sendToCommsJob(req, res) {
    const job = require('../services/commsSendJobs').get(req.params.jobId, req.user);
    if (!job) return res.status(404).json({ error: 'That send is no longer tracked.' });
    return res.json(job);
}

function commsStatus(req, res) {
    return res.json({ configured: require('../services/commsService').isConfigured() });
}

module.exports = {
    archiveSuccess,
    sendToComms,
    sendToCommsJob,
    commsStatus,
    queryData,
    distinct,
    stats,
    analytics,
    exportData,
    updateRecord,
    editRecord,
    createRecord,
    bulkUpdate,
    bulkTemplate,
    bulkFile,
    batchTemplate,
    columns,
};
