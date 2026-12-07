const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const ProcessorAccount = require('../models/ProcessorAccount');
const Processor = require('../models/Processor');
const { readWorkbook, normalizeHeader, headerKey, toCardText } = require('./chargeTemplate');

// ============================================================================
// Processor DB — which processors have an account for which property.
//
// A transaction's OTA ID is matched to a property's Property Identifier (or
// its Hotel ID / Lookup Key when the identifier is blank or different). Where
// several rows match, the best status per processor wins:
//   Active > Requested > Closed > Not created ('')
// Only Active processors can be used to charge a transaction.
// ============================================================================

const INITIAL_FILE = path.join(__dirname, '..', 'data', 'processor-db-initial.xlsx');
const STATUS_VALUES = ['Active', 'Requested', 'Closed', ''];
const RANK = { Active: 3, Requested: 2, Closed: 1, '': 0 };

// File header → field. Everything else is a processor status column if it
// matches a processor, otherwise kept in `extra`.
const BASE_COLUMNS = [
    { header: 'Source Data', field: 'source' },
    { header: 'Hotel ID/OTA ID/Expedia ID', field: 'hotel_id', aliases: ['Hotel ID', 'OTA ID', 'Expedia ID'] },
    { header: 'Property Identifier', field: 'property_identifier' },
    { header: 'Booking ID', field: 'booking_id' },
    { header: 'Agoda ID', field: 'agoda_id' },
    { header: 'Property Name', field: 'property_name', aliases: ['Hotel Name'] },
    { header: 'DESCRIPTORS', field: 'descriptor', aliases: ['Descriptor'] },
    { header: 'Street', field: 'street' },
    { header: 'City', field: 'city' },
    { header: 'State', field: 'state' },
    { header: 'Zip', field: 'zip', aliases: ['Zip Code', 'Postal Code'] },
    { header: 'Country', field: 'country' },
    { header: 'WEBSITE', field: 'website', aliases: ['Website'] },
    { header: 'Lookup Key (auto)', field: 'lookup_key', aliases: ['Lookup Key'] },
];
const BASE_BY_KEY = new Map();
for (const c of BASE_COLUMNS) {
    BASE_BY_KEY.set(headerKey(c.header), c);
    (c.aliases || []).forEach((a) => BASE_BY_KEY.set(headerKey(a), c));
}

function httpErr(status, message) {
    const e = new Error(message);
    e.statusCode = status;
    return e;
}

function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// The key a processor's statuses are stored under.
function dbKey(processor) {
    return slug(processor.db_column || processor.name);
}
function dbKeys(processor) {
    return [...new Set([slug(processor.db_column), slug(processor.name)].filter(Boolean))];
}

function normalizeStatus(raw) {
    const s = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!s || s === 'not created' || s === 'none' || s === 'n/a' || s === '-') return '';
    if (s.startsWith('activ') || s === 'live' || s === 'yes') return 'Active';
    if (s.startsWith('request') || s.startsWith('pend') || s.includes('progress')) return 'Requested';
    if (s.startsWith('clos') || s.startsWith('inactiv') || s.startsWith('disabl') || s.startsWith('terminat')) return 'Closed';
    return raw ? String(raw).trim() : '';
}

const txt = (v) => (v === undefined || v === null ? '' : (typeof v === 'number' ? toCardText(v) : String(v).trim()));

function matchKeysFor(doc) {
    return [...new Set([doc.property_identifier, doc.hotel_id, doc.lookup_key].map(txt).filter(Boolean))];
}

function finalize(doc) {
    doc.match_keys = matchKeysFor(doc);
    doc.active = Object.entries(doc.statuses || {}).filter(([, v]) => v === 'Active').map(([k]) => k);
    return doc;
}

// ===== Import =====
async function processors() {
    return Processor.find({}).sort({ builtin: -1, name: 1 }).lean();
}

function parseBuffer(buffer, procs) {
    let wb;
    try { wb = readWorkbook(buffer); } catch (e) { throw httpErr(400, 'Could not read this file as an Excel workbook.'); }
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) throw httpErr(400, 'The workbook has no sheets.');
    const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: false });
    const headerIdx = aoa.findIndex((r) => (r || []).some((v) => BASE_BY_KEY.get(headerKey(v))));
    if (headerIdx === -1) throw httpErr(400, 'This doesn\'t look like the Processor DB template — no "Hotel ID/OTA ID/Expedia ID" or "Property Identifier" column found.');
    const headers = aoa[headerIdx].map(normalizeHeader);

    const procKeyByHeader = new Map();
    for (const p of procs) for (const k of dbKeys(p)) procKeyByHeader.set(k, dbKey(p));
    const cols = headers.map((h) => {
        if (!h) return null;
        const base = BASE_BY_KEY.get(headerKey(h));
        if (base) return { kind: 'base', field: base.field };
        const k = slug(h);
        if (procKeyByHeader.has(k)) return { kind: 'status', key: procKeyByHeader.get(k) };
        return { kind: 'extra', header: h };
    });
    if (!cols.some((c) => c && c.kind === 'base' && (c.field === 'hotel_id' || c.field === 'property_identifier'))) {
        throw httpErr(400, 'The file needs a "Hotel ID/OTA ID/Expedia ID" or "Property Identifier" column.');
    }

    const docs = [];
    const issues = [];
    for (let i = headerIdx + 1; i < aoa.length; i++) {
        const raw = aoa[i] || [];
        if (!raw.some((v) => String(v).trim() !== '')) continue;
        const doc = { statuses: {}, row_number: i + 1 };
        const extra = {};
        cols.forEach((c, j) => {
            if (!c) return;
            const v = raw[j];
            if (c.kind === 'base') doc[c.field] = txt(v);
            else if (c.kind === 'status') doc.statuses[c.key] = normalizeStatus(v);
            else if (txt(v)) extra[c.header] = txt(v);
        });
        if (Object.keys(extra).length) doc.extra = extra;
        if (!doc.hotel_id && !doc.property_identifier && !doc.lookup_key) {
            issues.push({ row: i + 1, message: 'No Hotel ID or Property Identifier — skipped.' });
            continue;
        }
        docs.push(finalize(doc));
    }
    const statusColumns = [...new Set(cols.filter((c) => c && c.kind === 'status').map((c) => c.key))];
    const unknownColumns = cols.filter((c) => c && c.kind === 'extra').map((c) => c.header);
    return { docs, issues, statusColumns, unknownColumns };
}

/** Replace the whole Processor DB with the file's contents. */
async function importBuffer(buffer, { userName } = {}) {
    const procs = await processors();
    const { docs, issues, statusColumns, unknownColumns } = parseBuffer(buffer, procs);
    if (!docs.length) throw httpErr(400, 'No properties found in the file.');
    docs.forEach((d) => { d.updated_by_name = userName || ''; });
    await ProcessorAccount.deleteMany({});
    for (let i = 0; i < docs.length; i += 1000) await ProcessorAccount.insertMany(docs.slice(i, i + 1000), { ordered: false });
    invalidate();
    return { imported: docs.length, skipped: issues.length, issues: issues.slice(0, 200), status_columns: statusColumns, unknown_columns: unknownColumns };
}

async function seedIfEmpty() {
    if (await ProcessorAccount.estimatedDocumentCount()) return;
    if (!fs.existsSync(INITIAL_FILE)) return;
    const res = await importBuffer(fs.readFileSync(INITIAL_FILE), { userName: 'Initial data set' });
    console.log(`[processor-db] seeded ${res.imported} properties`);
}

// ===== Lookups used by charging =====
let cache = null; // { at, byKey: Map(matchKey → statuses), activeKeys: Map(procKey → Set(matchKey)), anyActive: Set }
const CACHE_MS = 30 * 1000;

function invalidate() {
    cache = null;
}

function better(a, b) {
    return (RANK[b] || 0) > (RANK[a] || 0) ? b : a;
}

async function loadCache() {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache;
    const rows = await ProcessorAccount.find({}).select('statuses match_keys').lean();
    const byKey = new Map();
    for (const r of rows) {
        for (const k of r.match_keys || []) {
            const cur = byKey.get(k) || {};
            for (const [p, s] of Object.entries(r.statuses || {})) cur[p] = better(cur[p] || '', s || '');
            byKey.set(k, cur);
        }
    }
    const activeKeys = new Map();
    const anyActive = new Set();
    for (const [k, st] of byKey) {
        for (const [p, s] of Object.entries(st)) {
            if (s !== 'Active') continue;
            if (!activeKeys.has(p)) activeKeys.set(p, new Set());
            activeKeys.get(p).add(k);
            anyActive.add(k);
        }
    }
    cache = { at: Date.now(), byKey, activeKeys, anyActive };
    return cache;
}

/**
 * { processorName: status } for one OTA ID, over the processors switched on
 * in Settings. Missing → '' (not created).
 */
function statusFor(c, procs, otaId) {
    const st = c.byKey.get(txt(otaId)) || {};
    const out = {};
    for (const p of procs) {
        let s = '';
        for (const k of dbKeys(p)) s = better(s, st[k] || '');
        out[p.name] = s;
    }
    return out;
}

async function activeProcessors() {
    return Processor.find({ active: { $ne: false } }).sort({ builtin: -1, name: 1 }).lean();
}

/** Adds proc_status + active_processors to transactions (in place). */
async function attachStatuses(items) {
    if (!items || !items.length) return items;
    const [c, procs] = await Promise.all([loadCache(), activeProcessors()]);
    for (const it of items) {
        it.proc_status = statusFor(c, procs, it.ota_id);
        it.active_processors = Object.entries(it.proc_status).filter(([, s]) => s === 'Active').map(([n]) => n);
    }
    return items;
}

/** OTA IDs with an Active account for any (or one named) processor. */
async function activeOtaIds(processorName) {
    const c = await loadCache();
    if (!processorName) return [...c.anyActive];
    const procs = await activeProcessors();
    const p = procs.find((x) => x.name === processorName);
    if (!p) return [];
    const out = new Set();
    for (const k of dbKeys(p)) for (const id of c.activeKeys.get(k) || []) out.add(id);
    return [...out];
}

/** Mongo condition: the transaction can be charged through at least one processor. */
async function chargeableCondition() {
    const procs = await activeProcessors();
    const ids = new Set();
    for (const p of procs) for (const id of await activeOtaIds(p.name)) ids.add(id);
    return { ota_id: { $in: [...ids] } };
}

/** Condition for the "Active processors" column filter (names, or '__NONE__'). */
async function filterCondition(values) {
    const vals = Array.isArray(values) ? values : [];
    const ors = [];
    for (const v of vals) {
        if (v === '__NONE__' || v === '__BLANK__') {
            const cond = await chargeableCondition();
            ors.push({ ota_id: { $nin: cond.ota_id.$in } });
        } else {
            ors.push({ ota_id: { $in: await activeOtaIds(v) } });
        }
    }
    if (!ors.length) return null;
    return ors.length === 1 ? ors[0] : { $or: ors };
}

// ===== The Processor DB page =====
function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Columns of the Processor DB table that filter / sort (Excel-style).
const TABLE_FIELDS = new Set(['property_name', 'descriptor', 'hotel_id', 'property_identifier', 'booking_id', 'agoda_id', 'city', 'state', 'zip', 'country', 'website', 'source']);
const BLANK = '__BLANK__';
const STATUS_LABELS = ['Active', 'Requested', 'Closed', 'Not created'];

// filters: { <field>: { op: 'in', value: [...] },
//            'proc:<Processor name>': { op: 'in', value: ['Active', 'Not created', ...] } }
function columnConditions(filters, procs, skipKey) {
    const parts = [];
    for (const [key, f] of Object.entries(filters || {})) {
        if (key === skipKey || !f || !Array.isArray(f.value)) continue;
        if (key.startsWith('proc:')) {
            const p = procs.find((x) => x.name === key.slice(5));
            if (!p) continue;
            const keys = dbKeys(p);
            const ors = [];
            for (const v of f.value) {
                if (v === 'Not created' || v === BLANK) ors.push({ $and: keys.map((k) => ({ [`statuses.${k}`]: { $in: ['', null] } })) });
                else if (STATUS_LABELS.includes(v)) ors.push({ $or: keys.map((k) => ({ [`statuses.${k}`]: v })) });
            }
            if (ors.length) parts.push(ors.length === 1 ? ors[0] : { $or: ors });
            else parts.push({ _id: null }); // nothing ticked: nothing matches
        } else if (TABLE_FIELDS.has(key)) {
            const vals = f.value.filter((v) => v !== BLANK).map(String);
            const wantsBlank = f.value.includes(BLANK);
            parts.push({ [key]: { $in: [...vals, ...(wantsBlank ? ['', null] : [])] } });
        }
    }
    return parts;
}

function baseConditions({ search, processor, status, procs }) {
    const parts = [];
    if (search && String(search).trim()) {
        const rx = { $regex: escapeRegex(String(search).trim()), $options: 'i' };
        parts.push({ $or: ['property_name', 'hotel_id', 'property_identifier', 'descriptor', 'city', 'state', 'booking_id', 'agoda_id'].map((f) => ({ [f]: rx })) });
    }
    if (status === 'none_active') parts.push({ active: { $size: 0 } });
    if (processor) {
        const p = procs.find((x) => x.name === processor);
        if (p) {
            const keys = dbKeys(p);
            const want = status && status !== 'none_active' ? (status === 'Not created' ? '' : status) : null;
            if (want === '') parts.push({ $and: keys.map((k) => ({ [`statuses.${k}`]: { $in: ['', null] } })) });
            else if (want) parts.push({ $or: keys.map((k) => ({ [`statuses.${k}`]: want })) });
        }
    } else if (status && status !== 'none_active') {
        const want = status === 'Not created' ? '' : status;
        const keys = procs.flatMap(dbKeys);
        if (want) parts.push({ $or: keys.map((k) => ({ [`statuses.${k}`]: want })) });
    }
    return parts;
}

async function query({ search, processor, status, page = 1, limit = 50, sort, filters }) {
    const procs = await processors();
    const parts = [...baseConditions({ search, processor, status, procs }), ...columnConditions(filters, procs)];
    const q = parts.length ? { $and: parts } : {};
    const lim = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * lim;
    let sortSpec = { row_number: 1 };
    if (sort && typeof sort === 'object' && TABLE_FIELDS.has(sort.key)) sortSpec = { [sort.key]: sort.dir === 'desc' ? -1 : 1, row_number: 1 };
    else if (sort === 'name') sortSpec = { property_name: 1 };
    const [items, total] = await Promise.all([
        ProcessorAccount.find(q).sort(sortSpec).skip(skip).limit(lim).lean(),
        ProcessorAccount.countDocuments(q),
    ]);
    return {
        items: items.map((d) => ({ ...d, id: String(d._id), processor_status: statusOfDoc(d, procs) })),
        total,
        page: Math.max(Number(page) || 1, 1),
        limit: lim,
        processors: procs.map((p) => ({ name: p.name, color: p.color, active: p.active !== false, db_column: p.db_column || p.name })),
    };
}

/** Values for one column's filter list, given every OTHER active filter. */
async function distinct({ field, search, processor, status, filters, valueSearch }) {
    const procs = await processors();
    if (field.startsWith('proc:')) return { values: STATUS_LABELS, total: STATUS_LABELS.length, blanks: 0 };
    if (!TABLE_FIELDS.has(field)) throw httpErr(400, 'Field is not filterable');
    const parts = [...baseConditions({ search, processor, status, procs }), ...columnConditions(filters, procs, field)];
    const base = parts.length ? { $and: parts } : {};
    const match = { $and: [base, { [field]: { $nin: ['', null] } }] };
    if (valueSearch && String(valueSearch).trim()) match.$and.push({ [field]: { $regex: escapeRegex(String(valueSearch).trim()), $options: 'i' } });
    const [res, blanks] = await Promise.all([
        ProcessorAccount.aggregate([
            { $match: match },
            { $group: { _id: `$${field}` } },
            { $sort: { _id: 1 } },
            { $facet: { values: [{ $limit: 300 }], total: [{ $count: 'n' }] } },
        ]),
        ProcessorAccount.countDocuments({ $and: [base, { [field]: { $in: ['', null] } }] }),
    ]);
    const f = res[0] || {};
    return { values: (f.values || []).map((v) => v._id), total: (f.total && f.total[0] && f.total[0].n) || 0, blanks };
}

function statusOfDoc(d, procs) {
    const out = {};
    for (const p of procs) {
        let s = '';
        for (const k of dbKeys(p)) s = better(s, (d.statuses || {})[k] || '');
        out[p.name] = s;
    }
    return out;
}

async function stats() {
    const procs = await processors();
    const [total, noneActive] = await Promise.all([
        ProcessorAccount.countDocuments({}),
        ProcessorAccount.countDocuments({ active: { $size: 0 } }),
    ]);
    const byProcessor = [];
    for (const p of procs) {
        const keys = dbKeys(p);
        const count = async (s) => ProcessorAccount.countDocuments({ $or: keys.map((k) => ({ [`statuses.${k}`]: s })) });
        const [active, requested, closed] = await Promise.all([count('Active'), count('Requested'), count('Closed')]);
        byProcessor.push({ name: p.name, color: p.color, enabled: p.active !== false, active, requested, closed, not_created: total - active - requested - closed });
    }
    return { total, none_active: noneActive, any_active: total - noneActive, by_processor: byProcessor };
}

async function setStatus({ id, processorName, status, userName }) {
    const procs = await processors();
    const p = procs.find((x) => x.name === processorName);
    if (!p) throw httpErr(404, 'Processor not found');
    const st = status === 'Not created' ? '' : status;
    if (!STATUS_VALUES.includes(st)) throw httpErr(400, 'Status must be Active, Requested, Closed or Not created.');
    const doc = await ProcessorAccount.findById(id).catch(() => null);
    if (!doc) throw httpErr(404, 'Property not found');
    const statuses = { ...(doc.statuses || {}) };
    for (const k of dbKeys(p)) delete statuses[k];
    statuses[dbKey(p)] = st;
    doc.statuses = statuses;
    doc.active = Object.entries(statuses).filter(([, v]) => v === 'Active').map(([k]) => k);
    doc.updated_by_name = userName || '';
    doc.markModified('statuses');
    await doc.save();
    invalidate();
    const out = doc.toObject();
    return { ...out, id: String(out._id), processor_status: statusOfDoc(out, procs) };
}

/** The upload template — or, with rows, the current DB as a file. */
async function buildFile({ withData = false } = {}) {
    const procs = await processors();
    const headers = [...BASE_COLUMNS.filter((c) => c.field !== 'lookup_key').map((c) => c.header), ...procs.map((p) => p.db_column || p.name), 'Lookup Key (auto)'];
    const aoa = [headers];
    if (withData) {
        const rows = await ProcessorAccount.find({}).sort({ row_number: 1 }).lean();
        for (const r of rows) {
            const ps = statusOfDoc(r, procs);
            aoa.push([
                ...BASE_COLUMNS.filter((c) => c.field !== 'lookup_key').map((c) => r[c.field] || ''),
                ...procs.map((p) => ps[p.name] || ''),
                r.lookup_key || '',
            ]);
        }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map((h) => ({ wch: Math.min(40, Math.max(12, h.length + 2)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
    STATUS_VALUES,
    dbKey,
    dbKeys,
    normalizeStatus,
    importBuffer,
    seedIfEmpty,
    invalidate,
    attachStatuses,
    activeOtaIds,
    chargeableCondition,
    filterCondition,
    query,
    distinct,
    stats,
    setStatus,
    buildFile,
};
