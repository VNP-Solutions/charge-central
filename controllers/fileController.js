const fileService = require('../services/fileService');

async function uploadFile(req, res, next) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        // userId still recorded as `uploaded_by` for attribution in the UI.
        const doc = await fileService.uploadFile({
            userId: req.userId,
            file: req.file,
        });
        return res.status(201).json(doc);
    } catch (err) {
        // Refused at validation: say why, and where to see every row.
        if (err.rejectedFileId) return res.status(422).json({ error: err.message, rejected_file_id: err.rejectedFileId });
        return next(err);
    }
}

const KIND_LABELS = {
    missing_required: 'Missing required field',
    missing_column: 'Missing column',
    duplicate_success: 'Duplicate — already in Success',
    duplicate_in_file: 'Duplicate in file',
    row_error: 'Row error',
    file_error: 'File error',
};

async function getIssues(req, res, next) {
    try {
        const data = await fileService.getIssues({ fileId: req.params.id });
        if (req.query.format === 'xlsx') {
            const XLSX = require('xlsx');
            const aoa = [['Row', 'Reservation ID', 'Problem', 'Fields', 'Details']];
            data.issues.forEach((i) => aoa.push([i.row || '', i.reservation_id || '', KIND_LABELS[i.kind] || i.kind || '', (i.fields || []).join(', '), i.message || '']));
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 8 }, { wch: 18 }, { wch: 30 }, { wch: 30 }, { wch: 60 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Issues');
            const name = `issues-${data.file.original_name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-')}.xlsx`;
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
            return res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
        }
        return res.json({ ...data, kinds: KIND_LABELS });
    } catch (err) {
        return next(err);
    }
}

async function listFiles(req, res, next) {
    try {
        const limit = req.query.limit ? Number(req.query.limit) : undefined;
        const skip = req.query.skip ? Number(req.query.skip) : undefined;
        const q = req.query.q;
        // Workspace-wide: any authenticated user sees all files.
        const trash = req.query.trash === '1' || req.query.trash === 'true';
        const tab = ['batches', 'issues', 'trash'].includes(req.query.tab) ? req.query.tab : undefined;
        const result = await fileService.listFiles({ limit, skip, q, trash, tab });
        return res.json(result);
    } catch (err) {
        return next(err);
    }
}

async function getFile(req, res, next) {
    try {
        const file = await fileService.getFile({ fileId: req.params.id });
        return res.json(file);
    } catch (err) {
        return next(err);
    }
}

async function parseFile(req, res, next) {
    try {
        const file = await fileService.startParse({ fileId: req.params.id });
        return res.status(202).json(file);
    } catch (err) {
        return next(err);
    }
}

async function trashFile(req, res, next) {
    try {
        const file = await fileService.trashFile({ fileId: req.params.id, userId: req.userId });
        return res.json(file);
    } catch (err) {
        return next(err);
    }
}

async function restoreFile(req, res, next) {
    try {
        const file = await fileService.restoreFile({ fileId: req.params.id });
        return res.json(file);
    } catch (err) {
        return next(err);
    }
}

async function deleteFile(req, res, next) {
    try {
        const file = await fileService.startDelete({ fileId: req.params.id });
        return res.status(202).json(file);
    } catch (err) {
        return next(err);
    }
}

module.exports = { uploadFile, getIssues, listFiles, getFile, parseFile, trashFile, restoreFile, deleteFile };
