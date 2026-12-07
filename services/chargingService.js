const mongoose = require('mongoose');
const XLSX = require('xlsx');
const ChargeRecord = require('../models/ChargeRecord');
const ChargeRun = require('../models/ChargeRun');
const ChargeExport = require('../models/ChargeExport');
const Processor = require('../models/Processor');
const UploadedFile = require('../models/UploadedFile');
const { STATUS, normalizeHeader, headerKey, readWorkbook, toCardText } = require('./chargeTemplate');
const processorService = require('./processorService');
const processorDb = require('./processorDbService');
const {
    getAllFileIds,
    computeUpdate,
    toUpdateOp,
    actorInfo,
    toObjectId,
    httpErr,
    isAdmin,
} = require('./chargeService');

// ============================================================================
// Charging: the two ways a member works their Chargebook.
//
//   Bulk        pick transactions → pick a processor → download its child
//               template (rows become "Sent to Processor") → charge in the
//               processor → upload its result file → Success / Declined.
//   Individual  a guided, resumable run through the transactions one by one,
//               straight to Success / Failed.
// ============================================================================

// Property order keeps every transaction for one property together, so the
// member switches property in the processor as rarely as possible.
const RUN_SORT = { property_name: 1, ota_id: 1, check_in: 1, reservation_id: 1 };
const MAX_SCOPE = 5000;
const IDLE_CAP_MS = 5 * 60 * 1000; // a pause longer than this doesn't count as work

// ===== Scope =====
// scope: { mode: 'all' | 'batches' | 'ids', file_ids?: [], ids?: [] }
// Always narrowed to this user's own Ready-to-Charge transactions.
// Mine, Ready to Charge, and chargeable: at least one processor has an Active
// account for the property (Processor DB). With `processorName`, that one.
async function eligibleQuery(user, scope, { processorName, ignoreProcessors } = {}) {
    const fileIds = await getAllFileIds();
    const parts = [
        { file_id: { $in: fileIds } },
        { assigned_to: toObjectId(user.id) },
        { status: STATUS.READY },
        { archived_at: null },
    ];
    if (!ignoreProcessors) {
        parts.push(processorName ? { ota_id: { $in: await processorDb.activeOtaIds(processorName) } } : await processorDb.chargeableCondition());
    }
    const mode = (scope && scope.mode) || 'all';
    if (mode === 'batches') {
        const ids = (scope.file_ids || []).filter((id) => mongoose.isValidObjectId(id)).map(toObjectId);
        if (!ids.length) throw httpErr(400, 'Pick at least one batch.');
        parts.push({ file_id: { $in: ids } });
    } else if (mode === 'ids') {
        const ids = (scope.ids || []).filter((id) => mongoose.isValidObjectId(id)).map(toObjectId);
        if (!ids.length) throw httpErr(400, 'Select at least one transaction.');
        parts.push({ _id: { $in: ids } });
    }
    return { $and: parts };
}

function scopeLabel(scope, batchNames) {
    const mode = (scope && scope.mode) || 'all';
    if (mode === 'batches') {
        const names = batchNames || [];
        return names.length === 1 ? `Batch: ${names[0]}` : `${names.length} batches`;
    }
    if (mode === 'ids') return `${(scope.ids || []).length} selected`;
    return 'All Ready to Charge';
}

/**
 * What the scope picker shows: the user's Ready-to-Charge count, per batch,
 * what a selection resolves to, and which processors the rows are already
 * marked for (the "Processor (DBMS Based on OTA)" column of the upload).
 */
async function scopeSummary({ user, ids }) {
    const fileIds = await getAllFileIds();
    const allMine = { file_id: { $in: fileIds }, assigned_to: toObjectId(user.id), status: STATUS.READY, archived_at: null };
    const chargeable = await processorDb.chargeableCondition();
    const mine = { ...allMine, ...chargeable };
    const [byFile, byProcessor, properties] = await Promise.all([
        ChargeRecord.aggregate([
            { $match: mine },
            { $group: { _id: '$file_id', name: { $first: '$file_name' }, count: { $sum: 1 }, props: { $addToSet: { $ifNull: ['$ota_id', '$property_name'] } } } },
            { $sort: { name: 1 } },
        ]),
        ChargeRecord.aggregate([
            { $match: mine },
            { $group: { _id: { $ifNull: ['$processor', ''] }, count: { $sum: 1 } } },
            { $sort: { count: -1 } },
        ]),
        ChargeRecord.aggregate([{ $match: mine }, { $group: { _id: { $ifNull: ['$ota_id', '$property_name'] } } }, { $count: 'n' }]),
    ]);
    const total = byFile.reduce((s, b) => s + b.count, 0);
    // Ready to Charge but no processor account is Active for the property yet.
    const blocked = (await ChargeRecord.countDocuments(allMine)) - total;
    let selected = null;
    let selectedIds = null;
    if (Array.isArray(ids) && ids.length) {
        selectedIds = ids.filter((id) => mongoose.isValidObjectId(id)).map(toObjectId);
        const eligible = await ChargeRecord.countDocuments({ ...mine, _id: { $in: selectedIds } });
        const blockedSel = (await ChargeRecord.countDocuments({ ...allMine, _id: { $in: selectedIds } })) - eligible;
        selected = { requested: ids.length, eligible, blocked: blockedSel };
    }
    // Per processor: how many of my chargeable rows it is Active for — by
    // scope, so the picker can show it and disable processors with none.
    const procs = await processorService.list();
    const batchCounts = new Map();
    const availability = [];
    for (const p of procs) {
        const active = { ...allMine, ota_id: { $in: await processorDb.activeOtaIds(p.name) } };
        const [all, perFile, sel] = await Promise.all([
            ChargeRecord.countDocuments(active),
            ChargeRecord.aggregate([{ $match: active }, { $group: { _id: '$file_id', n: { $sum: 1 } } }]),
            selectedIds ? ChargeRecord.countDocuments({ ...active, _id: { $in: selectedIds } }) : Promise.resolve(null),
        ]);
        const byBatch = {};
        perFile.forEach((f) => { byBatch[String(f._id)] = f.n; });
        batchCounts.set(p.name, byBatch);
        availability.push({ id: p.id, name: p.name, all, selected: sel, by_batch: byBatch });
    }
    return {
        total,
        properties: (properties[0] && properties[0].n) || 0,
        batches: byFile.map((b) => ({ file_id: String(b._id), file_name: b.name || 'Batch', count: b.count, properties: (b.props || []).length })),
        by_processor: byProcessor.filter((p) => p._id).map((p) => ({ name: p._id, count: p.count })),
        selected,
        blocked,
        availability,
    };
}

async function resolveScope(user, scope, opts) {
    const query = await eligibleQuery(user, scope, opts);
    const records = await ChargeRecord.find(query).sort(RUN_SORT).limit(MAX_SCOPE + 1).lean();
    if (records.length > MAX_SCOPE) throw httpErr(400, `That's more than ${MAX_SCOPE} transactions — narrow it down by batch.`);
    let batchNames = [];
    if (scope && scope.mode === 'batches') {
        const files = await UploadedFile.find({ _id: { $in: (scope.file_ids || []).filter((id) => mongoose.isValidObjectId(id)) } }).select('original_name').lean();
        batchNames = files.map((f) => f.original_name);
    }
    return { records, label: scopeLabel(scope, batchNames) };
}

// ============================================================
//                    Bulk: export for a processor
// ============================================================
function fileStamp(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, '-').replace(/^-+|-+$/g, '') || 'processor';
}

/**
 * Build the processor's file for the scope and move every row to
 * "Sent to Processor" (stamped, with the processor's name filled in).
 * Returns { buffer, fileName, count, exportId }.
 */
async function exportForProcessor({ user, scope, processorId }) {
    const processor = await processorService.getById(processorId);
    if (processor.active === false) throw httpErr(400, `${processor.name} is turned off in Settings.`);
    // Only the transactions whose property has an Active account with this
    // processor go into its file; the rest stay Ready to Charge.
    const { records, label } = await resolveScope(user, scope, { processorName: processor.name });
    if (!records.length) throw httpErr(400, `Nothing to export — none of these Ready to Charge transactions have an Active ${processor.name} account (Processor DB).`);

    const buffer = processorService.buildProcessorFile(processor, records);
    const fileName = `${safeName(processor.name)}-charge-${fileStamp()}-${records.length}.xlsx`;

    const now = new Date();
    const ops = records.map((doc) => {
        const { set, unset, history } = computeUpdate(doc, { status: STATUS.SENT }, { meta: { processor: processor.name, method: 'bulk', at: now } }, user);
        history.forEach((h) => { if (h.type === 'status') h.note = `Exported for ${processor.name}`; });
        return {
            updateOne: {
                // Guard: only rows still Ready (a second tab can't double-send).
                filter: { _id: doc._id, status: STATUS.READY },
                update: toUpdateOp(set, unset, history),
            },
        };
    });
    const res = await ChargeRecord.bulkWrite(ops, { ordered: false });
    const exp = await ChargeExport.create({
        user: user.id,
        user_name: actorInfo(user).name,
        processor: processor._id,
        processor_name: processor.name,
        records: records.map((r) => r._id),
        count: records.length,
        file_name: fileName,
        scope_label: label,
    });
    return { buffer, fileName, count: (res && res.modifiedCount) || records.length, exportId: String(exp._id) };
}

async function recentExports({ user, limit = 8 }) {
    const items = await ChargeExport.find({ user: user.id }).sort({ created_at: -1 }).limit(limit).lean();
    return items.map((e) => ({
        id: String(e._id), processor: e.processor_name, count: e.count,
        file_name: e.file_name, scope_label: e.scope_label, created_at: e.created_at,
    }));
}

// Same file again, from the records as they are now (no status change).
async function redownloadExport({ user, exportId }) {
    if (!mongoose.isValidObjectId(exportId)) throw httpErr(404, 'Export not found');
    const exp = await ChargeExport.findById(exportId).lean();
    if (!exp || (String(exp.user) !== String(user.id) && !isAdmin(user))) throw httpErr(404, 'Export not found');
    const processor = await processorService.getById(exp.processor);
    const records = await ChargeRecord.find({ _id: { $in: exp.records } }).sort(RUN_SORT).lean();
    return { buffer: processorService.buildProcessorFile(processor, records), fileName: exp.file_name };
}

// ============================================================
//              Bulk: reconcile the processor's result file
// ============================================================
// Decline words are checked first: "Not approved" / "Unsuccessful" are fails.
const FAIL_RX = /(declin|fail|reject|error|denied|insufficient|do not honou?r|invalid|expired|blocked|refus|cancel|void|unsuccess|not\s+(approved|charged|paid|success)|^no$|^n$|^false$|^0$|chargeback|fraud|stolen)/i;
const OK_RX = /(succe|approv|paid|captur|charged|collected|settled|complete|^ok$|^yes$|^y$|^true$|^1$|authori[sz]ed|accepted)/i;

function classifyOutcome(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    if (FAIL_RX.test(s)) return STATUS.DECLINED;
    if (OK_RX.test(s)) return STATUS.SUCCESS;
    return null;
}

function readResultSheet(buffer) {
    let wb;
    try { wb = readWorkbook(buffer); } catch (e) { throw httpErr(400, 'Could not read this file as an Excel workbook.'); }
    const name = wb.SheetNames[0];
    if (!name) throw httpErr(400, 'The workbook has no sheets.');
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true, blankrows: false });
    const headerIdx = aoa.findIndex((r) => (r || []).some((c) => String(c).trim() !== ''));
    if (headerIdx === -1) throw httpErr(400, 'The file is empty.');
    const headers = (aoa[headerIdx] || []).map(normalizeHeader);
    const rows = [];
    for (let i = headerIdx + 1; i < aoa.length; i++) {
        const r = aoa[i] || [];
        if (r.some((v) => String(v == null ? '' : v).trim() !== '')) rows.push({ cells: r, row: i + 1 });
    }
    return { headers, rows };
}

// How well a file's headers fit each processor (share of its headers present).
function scoreProcessor(processor, headerKeys) {
    const named = processor.columns.filter((c) => c.header);
    if (!named.length) return 0;
    const hit = named.filter((c) => headerKeys.has(headerKey(c.header))).length;
    return hit / named.length;
}

const RESULT_HINT_RX = /(status|result|outcome|response|decline|approv|charged|success)/i;

/**
 * Read a processor's result file and say, row by row, what would change.
 * Nothing is written. `resultHeader` overrides which column holds the result.
 */
async function reconcilePreview({ user, buffer, processorId, resultHeader }) {
    const sheet = readResultSheet(buffer);
    const keys = new Set(sheet.headers.map(headerKey));

    const all = await Processor.find({}).lean();
    let processor = null;
    let detected = false;
    if (processorId) processor = all.find((p) => String(p._id) === String(processorId)) || null;
    if (!processor) {
        const ranked = all.map((p) => ({ p, s: scoreProcessor(p, keys) })).sort((a, b) => b.s - a.s);
        if (ranked[0] && ranked[0].s >= 0.6) { processor = ranked[0].p; detected = true; }
    }

    // Reservation column: the processor's mapped header, else a recognisable one.
    let resIdx = -1;
    if (processor) {
        const col = processor.columns.find((c) => c.field === 'reservation_id' && c.header);
        if (col) resIdx = sheet.headers.findIndex((h) => headerKey(h) === headerKey(col.header));
    }
    if (resIdx === -1) resIdx = sheet.headers.findIndex((h) => processorService.suggestField(h) === 'reservation_id');
    if (resIdx === -1) {
        throw httpErr(400, `Couldn't find the Reservation ID column${processor ? ` for ${processor.name}` : ''}. Pick the processor this file came from, or make sure it keeps its Reservation ID column.`);
    }

    // Result column: chosen > processor's configured > best guess.
    const mappedHeaders = new Set(processor ? processor.columns.filter((c) => c.field).map((c) => headerKey(c.header)) : []);
    let resultIdx = -1;
    if (resultHeader) resultIdx = sheet.headers.findIndex((h) => headerKey(h) === headerKey(resultHeader));
    if (resultIdx === -1 && processor && processor.result_header) {
        resultIdx = sheet.headers.findIndex((h) => headerKey(h) === headerKey(processor.result_header));
    }
    const candidates = sheet.headers
        .map((h, i) => ({ h, i }))
        .filter(({ h, i }) => h && i !== resIdx && !mappedHeaders.has(headerKey(h)));
    if (resultIdx === -1 && !resultHeader) {
        // Prefer a status-like header whose cells actually classify.
        let best = { i: -1, n: 0 };
        for (const { h, i } of candidates) {
            const n = sheet.rows.reduce((s, r) => s + (classifyOutcome(r.cells[i]) ? 1 : 0), 0);
            const bonus = RESULT_HINT_RX.test(h) ? 0.5 : 0;
            if (n + bonus > best.n) best = { i, n: n + bonus };
        }
        if (best.i !== -1 && best.n >= 1) resultIdx = best.i;
    }

    // Match records.
    const fileIds = await getAllFileIds();
    const resIds = [...new Set(sheet.rows.map((r) => toCardText(r.cells[resIdx])).filter(Boolean))];
    const query = { file_id: { $in: fileIds }, reservation_id: { $in: resIds } };
    if (!isAdmin(user)) query.assigned_to = toObjectId(user.id);
    const docs = await ChargeRecord.find(query)
        .select('reservation_id status assignee property_name amount_to_charge currency processor sent_to_processor_at created_at')
        .sort({ sent_to_processor_at: -1, created_at: -1 })
        .lean();
    const byRes = new Map();
    for (const d of docs) {
        const cur = byRes.get(d.reservation_id);
        // Prefer the copy that is waiting on a processor.
        if (!cur || (cur.status !== STATUS.SENT && d.status === STATUS.SENT)) byRes.set(d.reservation_id, d);
    }

    const seen = new Set();
    const rows = sheet.rows.map((r) => {
        const resId = toCardText(r.cells[resIdx]);
        const raw = resultIdx === -1 ? '' : String(r.cells[resultIdx] == null ? '' : r.cells[resultIdx]).trim();
        const doc = resId ? byRes.get(resId) : null;
        let reason = '';
        if (!resId) reason = 'No Reservation ID';
        else if (seen.has(resId)) reason = 'Repeated in file';
        else if (!doc) reason = isAdmin(user) ? 'Not found' : 'Not found in your transactions';
        if (resId) seen.add(resId);
        return {
            row: r.row,
            reservation_id: resId,
            record_id: doc && !reason ? String(doc._id) : null,
            current_status: doc ? doc.status : '',
            property: doc ? doc.property_name || '' : '',
            assignee: doc ? doc.assignee || '' : '',
            amount: doc ? doc.amount_to_charge : null,
            currency: doc ? doc.currency || '' : '',
            raw,
            outcome: reason ? null : classifyOutcome(raw),
            reason,
        };
    });

    const usable = rows.filter((r) => r.record_id);
    return {
        processor: processor ? { id: String(processor._id), name: processor.name, detected } : null,
        reservation_header: sheet.headers[resIdx],
        result_header: resultIdx === -1 ? '' : sheet.headers[resultIdx],
        result_options: candidates.map((c) => c.h),
        rows,
        counts: {
            rows: rows.length,
            matched: usable.length,
            success: usable.filter((r) => r.outcome === STATUS.SUCCESS).length,
            declined: usable.filter((r) => r.outcome === STATUS.DECLINED).length,
            unknown: usable.filter((r) => !r.outcome).length,
            not_sent: usable.filter((r) => r.current_status !== STATUS.SENT).length,
            unmatched: rows.length - usable.length,
        },
    };
}

/**
 * Apply reconciled outcomes. rows: [{ record_id, outcome: 'Success'|'Declined', raw }].
 * Only rows still "Sent to Processor" change unless includeOther is set.
 */
async function reconcileApply({ user, rows, processorName, includeOther }) {
    if (!Array.isArray(rows) || !rows.length) throw httpErr(400, 'Nothing to update.');
    const wanted = rows.filter((r) => r && mongoose.isValidObjectId(r.record_id) && [STATUS.SUCCESS, STATUS.DECLINED].includes(r.outcome));
    if (!wanted.length) throw httpErr(400, 'Choose Success or Declined for at least one row.');
    const fileIds = await getAllFileIds();
    const query = { _id: { $in: wanted.map((r) => toObjectId(r.record_id)) }, file_id: { $in: fileIds } };
    if (!isAdmin(user)) query.assigned_to = toObjectId(user.id);
    if (!includeOther) query.status = STATUS.SENT;
    const docs = await ChargeRecord.find(query).lean();
    const byId = new Map(docs.map((d) => [String(d._id), d]));

    const now = new Date();
    const ops = [];
    let success = 0;
    let declined = 0;
    for (const r of wanted) {
        const doc = byId.get(String(r.record_id));
        if (!doc) continue;
        const meta = {
            method: 'bulk',
            at: now,
            processor: processorName || doc.processor || '',
            response: r.raw != null ? String(r.raw).slice(0, 500) : undefined,
        };
        const { set, unset, history } = computeUpdate(doc, { status: r.outcome }, { meta }, user);
        ops.push({ updateOne: { filter: { _id: doc._id }, update: toUpdateOp(set, unset, history) } });
        if (r.outcome === STATUS.SUCCESS) success++; else declined++;
    }
    if (ops.length) await ChargeRecord.bulkWrite(ops, { ordered: false });
    return { updated: ops.length, success, declined, skipped: wanted.length - ops.length };
}

// ============================================================
//              Individual: guided, resumable runs
// ============================================================
function runSummary(run) {
    const results = run.results || [];
    const success = results.filter((r) => r.outcome === 'Success').length;
    const failed = results.filter((r) => r.outcome === 'Failed').length;
    const skipped = results.filter((r) => r.outcome === 'skipped').length;
    const amount = {};
    for (const r of results) {
        if (r.outcome !== 'Success' || r.amount == null) continue;
        const k = r.currency || '';
        amount[k] = (amount[k] || 0) + Number(r.amount || 0);
    }
    // Current streak: consecutive successes, most recent first.
    const chrono = results.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
    let streak = 0;
    for (let i = chrono.length - 1; i >= 0; i--) {
        if (chrono[i].outcome === 'Success') streak++;
        else if (chrono[i].outcome === 'Failed') break;
    }
    return {
        id: String(run._id),
        status: run.status,
        scope_label: run.scope_label,
        total: (run.records || []).length,
        done: results.length,
        success,
        failed,
        skipped,
        amount: Object.entries(amount).map(([currency, value]) => ({ currency, amount: value })).sort((a, b) => b.amount - a.amount),
        streak,
        best_streak: Math.max(run.best_streak || 0, streak),
        position: run.position || 0,
        last_processor: run.last_processor || '',
        milestones: run.milestones || [],
        started_at: run.started_at,
        updated_at: run.updated_at,
        completed_at: run.completed_at,
        active_ms: run.active_ms || 0,
    };
}

async function loadOwnRun(user, runId) {
    if (!mongoose.isValidObjectId(runId)) throw httpErr(404, 'Run not found');
    const run = await ChargeRun.findById(runId);
    if (!run || String(run.user) !== String(user.id)) throw httpErr(404, 'Run not found');
    return run;
}

async function activeRun(user) {
    const run = await ChargeRun.findOne({ user: user.id, status: 'active' }).sort({ updated_at: -1 });
    return run ? runSummary(run) : null;
}

async function startRun({ user, scope }) {
    const { records, label } = await resolveScope(user, scope);
    if (!records.length) throw httpErr(400, 'Nothing to charge — none of these transactions are Ready to Charge in your Chargebook.');
    await ChargeRun.updateMany({ user: user.id, status: 'active' }, { $set: { status: 'abandoned' } });
    const run = await ChargeRun.create({
        user: user.id,
        scope_label: label,
        records: records.map((r) => r._id),
        position: 0,
        last_processor: (records[0] && records[0].processor) || '',
    });
    return runSummary(run);
}

// The run plus every transaction in it, in run order.
async function getRun({ user, runId }) {
    const run = await loadOwnRun(user, runId);
    const docs = await ChargeRecord.find({ _id: { $in: run.records } }).lean();
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    const records = run.records.map((id) => byId.get(String(id))).filter(Boolean);
    await processorDb.attachStatuses(records);
    const processors = await processorService.list();
    return {
        run: runSummary(run),
        results: (run.results || []).map((r) => ({ record: String(r.record), outcome: r.outcome, processor: r.processor, at: r.at })),
        records,
        processors: processors.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    };
}

function touchActivity(run) {
    const now = Date.now();
    const last = run.last_activity_at ? new Date(run.last_activity_at).getTime() : now;
    run.active_ms = (run.active_ms || 0) + Math.min(Math.max(0, now - last), IDLE_CAP_MS);
    run.last_activity_at = new Date(now);
}

function nextOpenIndex(run, from) {
    const done = new Set((run.results || []).map((r) => String(r.record)));
    const n = run.records.length;
    for (let k = 1; k <= n; k++) {
        const i = (from + k) % n;
        if (!done.has(String(run.records[i]))) return i;
    }
    return from;
}

/**
 * Record one transaction's outcome inside a run.
 * outcome: 'Success' | 'Failed' | 'skipped'. Changing an outcome already
 * recorded in this run (going back) is allowed.
 */
async function recordOutcome({ user, runId, recordId, outcome, processor, note }) {
    if (!['Success', 'Failed', 'skipped'].includes(outcome)) throw httpErr(400, 'Outcome must be Success, Failed or skipped.');
    const run = await loadOwnRun(user, runId);
    if (run.status !== 'active') throw httpErr(409, 'This run is already finished.');
    const idx = run.records.findIndex((id) => String(id) === String(recordId));
    if (idx === -1) throw httpErr(404, 'That transaction is not part of this run.');

    const doc = await ChargeRecord.findOne({ _id: recordId, assigned_to: toObjectId(user.id) }).lean();
    if (!doc) throw httpErr(409, 'This transaction is no longer assigned to you.');
    const previous = (run.results || []).find((r) => String(r.record) === String(recordId));
    const ownedByRun = previous && ['Success', 'Failed'].includes(previous.outcome);
    let item = doc;

    if (outcome === 'skipped') {
        // A skip after a recorded outcome puts the transaction back to Ready.
        if (ownedByRun && doc.status !== STATUS.READY) {
            const { set, unset, history } = computeUpdate(doc, { status: STATUS.READY }, { meta: { note: 'Reopened in charge run' } }, user);
            await ChargeRecord.updateOne({ _id: doc._id }, toUpdateOp(set, unset, history));
            item = await ChargeRecord.findById(doc._id).lean();
        }
    } else {
        if (doc.status !== STATUS.READY && !ownedByRun) {
            throw httpErr(409, `Already handled — it's "${doc.status}" now. It was skipped in this run.`);
        }
        if (processor) {
            const [withStatus] = await processorDb.attachStatuses([{ ota_id: doc.ota_id }]);
            if (withStatus.proc_status[processor] !== undefined && withStatus.proc_status[processor] !== 'Active') {
                throw httpErr(400, `${processor} has no Active account for this property (Processor DB) — pick an Active processor.`);
            }
        }
        const status = outcome === 'Success' ? STATUS.SUCCESS : STATUS.FAILED;
        const meta = { method: 'individual', processor: processor || doc.processor || '', note: note ? String(note).slice(0, 300) : '' };
        const { set, unset, history } = computeUpdate(doc, { status, ...(note ? { notes: note, notes_append: true } : {}) }, { meta }, user);
        await ChargeRecord.updateOne({ _id: doc._id }, toUpdateOp(set, unset, history));
        item = await ChargeRecord.findById(doc._id).lean();
    }

    run.results = (run.results || []).filter((r) => String(r.record) !== String(recordId));
    run.results.push({
        record: doc._id,
        outcome,
        processor: outcome === 'skipped' ? '' : (processor || doc.processor || ''),
        amount: doc.amount_to_charge,
        currency: doc.currency,
        at: new Date(),
    });
    if (processor) run.last_processor = processor;
    touchActivity(run);
    const summary = runSummary(run);
    run.best_streak = summary.best_streak;
    if (run.results.length >= run.records.length) {
        run.status = 'completed';
        run.completed_at = new Date();
    } else {
        run.position = nextOpenIndex(run, idx);
    }
    await run.save();
    return { run: runSummary(run), item };
}

async function setPosition({ user, runId, position }) {
    const run = await loadOwnRun(user, runId);
    const n = run.records.length;
    const p = Math.max(0, Math.min(n - 1, Number(position) || 0));
    run.position = p;
    touchActivity(run);
    await run.save();
    return runSummary(run);
}

async function ackMilestone({ user, runId, milestone }) {
    const m = Number(milestone);
    if (![25, 50, 75, 100].includes(m)) throw httpErr(400, 'Unknown milestone');
    const run = await loadOwnRun(user, runId);
    if (!run.milestones.includes(m)) run.milestones.push(m);
    await run.save();
    return runSummary(run);
}

async function abandonRun({ user, runId }) {
    const run = await loadOwnRun(user, runId);
    if (run.status === 'active') {
        run.status = 'abandoned';
        await run.save();
    }
    return runSummary(run);
}

// Finish early: what's left stays Ready to Charge in the Chargebook.
async function finishRun({ user, runId }) {
    const run = await loadOwnRun(user, runId);
    if (run.status === 'active') {
        run.status = 'completed';
        run.completed_at = new Date();
        touchActivity(run);
        await run.save();
    }
    return runSummary(run);
}

module.exports = {
    scopeSummary,
    exportForProcessor,
    recentExports,
    redownloadExport,
    classifyOutcome,
    reconcilePreview,
    reconcileApply,
    activeRun,
    startRun,
    getRun,
    recordOutcome,
    setPosition,
    ackMilestone,
    abandonRun,
    finishRun,
};
