const crypto = require('crypto');

const UploadedFile = require('../models/UploadedFile');
const ChargeRecord = require('../models/ChargeRecord');
const { uploadBufferToS3, downloadBufferFromS3, deleteFromS3 } = require('./s3Service');
const {
    validateBuffer,
    readSheet,
    mapRowToDocument,
    STATUS,
    SUCCESS_STATUSES,
} = require('./chargeTemplate');

const BATCH_SIZE = 250;
const PROGRESS_UPDATE_EVERY = 500;
const MAX_PARSE_ERRORS = 200;
const MAX_ISSUES = 5000;

function httpErr(status, message, extra) {
    const e = new Error(message);
    e.statusCode = status;
    Object.assign(e, extra || {});
    return e;
}

// A refused upload is still recorded (status "rejected") with the reason for
// every row, so it can be reviewed in Errors & exceptions. The file itself is
// not stored — it holds card data and was never imported.
async function recordRejection({ userId, file, issues, rows }) {
    return UploadedFile.create({
        original_name: file.originalname,
        size: file.size,
        mime_type: file.mimetype,
        s3_key: 'rejected',
        s3_url: 'rejected',
        uploaded_by: userId,
        template_type: 'MASTER',
        status: 'rejected',
        rows_in_file: rows || 0,
        issues: issues.slice(0, MAX_ISSUES),
        issue_count: issues.length,
    });
}

function buildS3Key(userId, originalName) {
    const safe = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const stamp = Date.now();
    const rand = crypto.randomBytes(4).toString('hex');
    return `charge-batches/${userId}/${stamp}-${rand}-${safe}`;
}

async function uploadFile({ userId, file }) {
    console.log(
        `[upload] "${file.originalname}" — ${(file.size / 1024 / 1024).toFixed(2)} MB (${file.mimetype})`
    );

    // Validate before anything is stored. A refused file is logged with its
    // reasons (Errors & exceptions) and the response carries its id.
    const check = validateBuffer(file.buffer);
    if (check.error) {
        const rec = await recordRejection({ userId, file, rows: check.rows, issues: [{ kind: 'file_error', message: check.error }] });
        throw httpErr(422, check.error, { rejectedFileId: String(rec._id) });
    }
    if (check.missingHeaders && check.missingHeaders.length) {
        const message = `This isn't the Charge Utility master template — missing column${check.missingHeaders.length === 1 ? '' : 's'}: ${check.missingHeaders.join(', ')}.`;
        const rec = await recordRejection({
            userId, file, rows: check.rows,
            issues: check.missingHeaders.map((h) => ({ kind: 'missing_column', fields: [h], message: `Column "${h}" is missing.` })),
        });
        throw httpErr(422, message, { rejectedFileId: String(rec._id) });
    }
    if (check.blankRows && check.blankRows.length) {
        const n = check.blankRows.length;
        const message = `${n} row${n === 1 ? ' is' : 's are'} missing required card details. Nothing was imported — fix ${n === 1 ? 'it' : 'them'} and upload again.`;
        const rec = await recordRejection({
            userId, file, rows: check.rows,
            issues: check.blankRows.map((b) => ({ kind: 'missing_required', row: b.row, reservation_id: b.reservation_id || '', fields: b.fields, message: `${b.fields.join(', ')} ${b.fields.length === 1 ? 'is' : 'are'} blank.` })),
        });
        throw httpErr(422, message, { rejectedFileId: String(rec._id) });
    }

    const key = buildS3Key(userId, file.originalname);
    const { url } = await uploadBufferToS3({
        buffer: file.buffer,
        key,
        contentType: file.mimetype,
    });
    console.log(`[upload] stored at S3 key ${key}`);

    const doc = await UploadedFile.create({
        original_name: file.originalname,
        size: file.size,
        mime_type: file.mimetype,
        s3_key: key,
        s3_url: url,
        uploaded_by: userId,
        template_type: 'MASTER',
        status: 'uploaded',
    });
    console.log(`[upload] created UploadedFile ${doc._id} (status: uploaded)`);

    return doc;
}

// Workspace-wide visibility: any authenticated user can see and act on any
// file. `uploaded_by` is still recorded for attribution and shown in the UI.
// tab: 'batches' (imported batches) | 'issues' (rejected uploads + batches
// with skipped rows) | 'trash'.
async function listFiles({ limit = 50, skip = 0, q, trash = false, tab }) {
    const which = tab || (trash ? 'trash' : 'batches');
    // The manual-entries container is not a real batch — keep it out of the list.
    const query = { source: { $ne: 'manual' }, trashed_at: which === 'trash' ? { $ne: null } : null };
    if (which === 'batches') query.status = { $ne: 'rejected' };
    if (which === 'issues') query.$or = [{ status: 'rejected' }, { issue_count: { $gt: 0 } }, { rows_failed: { $gt: 0 } }];
    if (q && String(q).trim()) {
        const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.original_name = { $regex: escaped, $options: 'i' };
    }
    const [items, total] = await Promise.all([
        UploadedFile.find(query)
            .select('-issues')
            .sort(which === 'trash' ? { trashed_at: -1 } : { created_at: -1 })
            .skip(skip)
            .limit(limit)
            .populate('uploaded_by', 'first_name last_name email')
            .populate('trashed_by', 'first_name last_name email'),
        UploadedFile.countDocuments(query),
    ]);
    const [trashTotal, issuesTotal] = await Promise.all([
        UploadedFile.countDocuments({ source: { $ne: 'manual' }, trashed_at: { $ne: null } }),
        UploadedFile.countDocuments({ source: { $ne: 'manual' }, trashed_at: null, $or: [{ status: 'rejected' }, { issue_count: { $gt: 0 } }, { rows_failed: { $gt: 0 } }] }),
    ]);

    // Charging progress per batch: how many rows are in each status group.
    const counts = await ChargeRecord.aggregate([
        { $match: { file_id: { $in: items.map((f) => f._id) } } },
        { $group: { _id: { f: '$file_id', s: '$status' }, n: { $sum: 1 } } },
    ]);
    const progress = new Map();
    for (const c of counts) {
        const key = String(c._id.f);
        const p = progress.get(key) || { ready: 0, sent: 0, success: 0, failed: 0, other: 0, assigned: 0 };
        if (c._id.s === STATUS.READY) p.ready += c.n;
        else if (c._id.s === STATUS.SENT) p.sent += c.n;
        else if (c._id.s === STATUS.SUCCESS) p.success += c.n;
        else if (c._id.s === STATUS.DECLINED || c._id.s === STATUS.FAILED) p.failed += c.n;
        else p.other += c.n;
        progress.set(key, p);
    }
    const out = items.map((f) => ({ ...f.toJSON(), progress: progress.get(String(f._id)) || null }));
    return { items: out, total, trash_total: trashTotal, issues_total: issuesTotal, limit, skip };
}

async function findBatch(fileId) {
    let file;
    try {
        file = await UploadedFile.findById(fileId);
    } catch (e) {
        const err = new Error('Invalid file id'); err.statusCode = 400; throw err;
    }
    if (!file || file.source === 'manual') {
        const err = new Error('File not found'); err.statusCode = 404; throw err;
    }
    return file;
}

// "Delete" moves a batch to the Trash — its transactions disappear from every
// view (chargeService.getAllFileIds skips trashed files) but nothing is removed.
async function trashFile({ fileId, userId }) {
    const file = await findBatch(fileId);
    if (file.status === 'deleting') {
        const err = new Error('This file is already being deleted'); err.statusCode = 409; throw err;
    }
    if (!file.trashed_at) {
        file.trashed_at = new Date();
        file.trashed_by = userId;
        await file.save();
    }
    return file;
}

async function restoreFile({ fileId }) {
    const file = await findBatch(fileId);
    file.trashed_at = null;
    file.trashed_by = undefined;
    await file.save();
    return file;
}

async function getFile({ fileId }) {
    const file = await UploadedFile.findById(fileId).populate(
        'uploaded_by',
        'first_name last_name email'
    );
    if (!file) {
        const err = new Error('File not found');
        err.statusCode = 404;
        throw err;
    }
    return file;
}

async function startParse({ fileId }) {
    const file = await UploadedFile.findById(fileId);
    if (!file) {
        const err = new Error('File not found');
        err.statusCode = 404;
        throw err;
    }
    if (file.status === 'processing') {
        return file;
    }

    file.status = 'processing';
    file.rows_processed = 0;
    file.rows_failed = 0;
    file.rows_total = 0;
    file.rows_duplicate = 0;
    file.duplicate_ids = [];
    file.parse_errors = [];
    await file.save();

    // Wipe any prior data rows associated with this file (safe re-parse).
    await ChargeRecord.deleteMany({ file_id: file._id });

    // Fire-and-forget — the request returns immediately while parsing continues in
    // the background. The client polls GET /api/files/:id for progress.
    setImmediate(() => {
        runParse(file._id).catch(async (e) => {
            console.error('Parse failed:', e);
            await UploadedFile.findByIdAndUpdate(file._id, {
                status: 'failed',
                $push: { parse_errors: { row: 0, message: e.message } },
            });
        });
    });

    return file;
}

async function runParse(fileId) {
    const startedAt = Date.now();
    const file = await UploadedFile.findById(fileId);
    if (!file) {
        console.warn(`[parse] ${fileId} not found — aborting`);
        return;
    }
    console.log(`[parse] ${fileId} "${file.original_name}" starting`);

    const buffer = await downloadBufferFromS3(file.s3_key);
    console.log(`[parse] downloaded ${(buffer.length / 1024 / 1024).toFixed(2)} MB from S3`);

    const sheet = readSheet(buffer);

    // Duplicate check: a Reservation ID already in Success (charged, not yet
    // sent to History) is skipped. Declined / Failed and History never block a
    // re-upload. Within the file, the first row with an ID wins.
    const resIdx = sheet.columns.findIndex((c) => c && c.field === 'reservation_id');
    const idOf = (raw) => String(raw[resIdx] == null ? '' : raw[resIdx]).trim();
    const activeFileIds = (await UploadedFile.find({ trashed_at: null, _id: { $ne: file._id } }).select('_id').lean())
        .map((f) => f._id);
    const fileResIds = [...new Set(sheet.dataRows.map(idOf).filter(Boolean))];
    const existing = new Set(await ChargeRecord.distinct('reservation_id', {
        file_id: { $in: activeFileIds },
        reservation_id: { $in: fileResIds },
        status: { $in: SUCCESS_STATUSES },
        archived_at: null,
    }));
    const seen = new Map(); // reservation id → first row number
    const duplicates = [];
    const issues = [];
    const rows = [];
    const rowNumbers = [];
    sheet.dataRows.forEach((raw, k) => {
        const resId = idOf(raw);
        const rowNum = sheet.rowNumbers[k];
        if (resId && existing.has(resId)) {
            duplicates.push(resId);
            issues.push({ kind: 'duplicate_success', row: rowNum, reservation_id: resId, message: 'Already charged successfully (in Success) — skipped.' });
            return;
        }
        if (resId && seen.has(resId)) {
            duplicates.push(resId);
            issues.push({ kind: 'duplicate_in_file', row: rowNum, reservation_id: resId, message: `Repeats row ${seen.get(resId)} of this file — skipped.` });
            return;
        }
        if (resId) seen.set(resId, rowNum);
        rows.push(raw);
        rowNumbers.push(rowNum);
    });
    console.log(`[parse] ${rows.length} rows to process, ${duplicates.length} duplicates skipped`);

    file.rows_total = rows.length;
    file.rows_in_file = sheet.dataRows.length;
    file.rows_duplicate = duplicates.length;
    file.duplicate_ids = duplicates.slice(0, MAX_PARSE_ERRORS);
    await file.save();

    // Seed each row's audit trail with a "created" entry attributed to the uploader.
    const uploader = await require('../models/User')
        .findById(file.uploaded_by).select('first_name last_name email').lean();
    const uploaderName = uploader
        ? `${uploader.first_name || ''} ${uploader.last_name || ''}`.trim() || uploader.email
        : 'Batch upload';
    const uploadedAt = new Date();

    let processed = 0;
    let failed = 0;
    const errors = [];
    let batch = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = rowNumbers[i];
        try {
            const doc = mapRowToDocument(row, sheet);
            doc.file_id = file._id;
            doc.file_name = file.original_name;
            doc.row_number = rowNum;
            doc.reported_date = uploadedAt;
            doc.action_date = new Date(Date.UTC(uploadedAt.getUTCFullYear(), uploadedAt.getUTCMonth(), uploadedAt.getUTCDate()));
            doc.status_history = [{
                at: uploadedAt,
                by: file.uploaded_by,
                by_name: uploaderName,
                type: 'created',
                from: '',
                to: doc.status || STATUS.READY,
                auto: false,
                note: 'Uploaded from ' + file.original_name,
            }];
            batch.push(doc);

            if (batch.length >= BATCH_SIZE) {
                await ChargeRecord.insertMany(batch, { ordered: false });
                batch = [];
            }
        } catch (e) {
            failed++;
            if (errors.length < MAX_PARSE_ERRORS) {
                errors.push({ row: rowNum, message: e.message });
            }
            issues.push({ kind: 'row_error', row: rowNum, reservation_id: idOf(row), message: e.message });
        }

        processed++;

        if (processed % PROGRESS_UPDATE_EVERY === 0) {
            await UploadedFile.findByIdAndUpdate(file._id, {
                rows_processed: processed,
                rows_failed: failed,
            });
            console.log(`[parse] ${processed}/${rows.length} (${failed} failed)`);
        }
    }

    if (batch.length > 0) {
        await ChargeRecord.insertMany(batch, { ordered: false });
    }

    await UploadedFile.findByIdAndUpdate(file._id, {
        rows_processed: processed,
        rows_failed: failed,
        parse_errors: errors,
        issues: issues.slice(0, MAX_ISSUES),
        issue_count: issues.length,
        status: 'processed',
    });

    const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`[parse] ${fileId} done — ${processed} processed, ${failed} failed in ${secs}s`);
}

// Permanent delete — only from the Trash.
async function startDelete({ fileId }) {
    const file = await UploadedFile.findById(fileId);
    if (!file) {
        const err = new Error('File not found');
        err.statusCode = 404;
        throw err;
    }
    if (file.status === 'deleting') {
        return file;
    }
    if (!file.trashed_at && file.status !== 'rejected') {
        const err = new Error('Move the file to the Trash before deleting it permanently');
        err.statusCode = 409;
        throw err;
    }

    file.status = 'deleting';
    file.delete_step = 'deleting_s3';
    await file.save();

    setImmediate(() => {
        runDelete(file._id).catch(async (e) => {
            console.error('Delete failed:', e);
            await UploadedFile.findByIdAndUpdate(file._id, {
                status: 'failed',
                delete_step: 'none',
                $push: { parse_errors: { row: 0, message: `Delete failed: ${e.message}` } },
            });
        });
    });

    return file;
}

async function runDelete(fileId) {
    const file = await UploadedFile.findById(fileId);
    if (!file) return;

    // Step 1: remove the object from S3
    await UploadedFile.findByIdAndUpdate(fileId, { delete_step: 'deleting_s3' });
    try {
        // A rejected upload was never stored.
        if (file.s3_key && file.s3_key !== 'rejected') await deleteFromS3(file.s3_key);
    } catch (e) {
        // If the S3 object is already gone, continue — DB cleanup still needs to run.
        if (e.name !== 'NoSuchKey' && e.$metadata?.httpStatusCode !== 404) {
            throw e;
        }
    }

    // Step 2: remove all associated ChargeRecord rows
    await UploadedFile.findByIdAndUpdate(fileId, { delete_step: 'deleting_data' });
    // Files attached to its transactions go too; a failure only leaves an orphan.
    const withFiles = await ChargeRecord.find({ file_id: fileId, 'attachments.0': { $exists: true } })
        .select('+attachments').lean();
    for (const record of withFiles) {
        for (const attachment of record.attachments) {
            await deleteFromS3(attachment.s3_key).catch((e) => console.error('Attachment delete failed:', e.message));
        }
    }
    await ChargeRecord.deleteMany({ file_id: fileId });

    // Step 3: remove the UploadedFile record itself
    await UploadedFile.findByIdAndUpdate(fileId, { delete_step: 'deleting_file' });
    await UploadedFile.findByIdAndDelete(fileId);
}

// The full list of problems for one upload (Errors & exceptions detail).
async function getIssues({ fileId }) {
    const file = await findBatch(fileId);
    const issues = (file.issues || []).map((i) => (i.toObject ? i.toObject() : i));
    // Batches parsed before issues were recorded: show what we have.
    if (!issues.length) {
        (file.duplicate_ids || []).forEach((id) => issues.push({ kind: 'duplicate_success', reservation_id: id, message: 'Duplicate — skipped.' }));
        (file.parse_errors || []).forEach((e) => issues.push({ kind: 'row_error', row: e.row, message: e.message }));
    }
    return {
        file: {
            id: String(file._id), original_name: file.original_name, status: file.status, created_at: file.created_at,
            rows_in_file: file.rows_in_file, rows_total: file.rows_total, rows_duplicate: file.rows_duplicate, rows_failed: file.rows_failed,
        },
        issues,
        total: file.issue_count || issues.length,
    };
}

module.exports = { uploadFile, listFiles, getFile, startParse, startDelete, trashFile, restoreFile, getIssues };
