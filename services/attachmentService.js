const crypto = require('crypto');
const mongoose = require('mongoose');
const ChargeRecord = require('../models/ChargeRecord');
const chargeService = require('./chargeService');
const { uploadBufferToS3, downloadBufferFromS3, deleteFromS3 } = require('./s3Service');

// ============================================================================
// Files attached to a reservation (screenshots, work files, proof), shown in
// its details modal. Stored in the private S3 bucket and only ever served
// through this app, after the same access check as the record itself.
// ============================================================================

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_FILES_PER_UPLOAD = 10;
const MAX_FILES_PER_RECORD = 50;

// Roles that may remove anyone's attachment (others: only their own).
const REMOVE_ANY_ROLES = ['admin'];

// Programs and scripts have no place on a transaction, and someone will open them.
const BLOCKED_EXTENSIONS = new Set([
    'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'dll', 'jar', 'apk',
    'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'sh', 'hta', 'lnk', 'reg',
]);

const KINDS = {
    charge: {
        Model: ChargeRecord,
        s3Prefix: 'charge-attachments/transactions',
        // Applies the same scoping as every other read (e.g. hides trashed batches).
        visible: ({ user, id }) => chargeService.getByIds({ user, ids: [id] }),
    },
};

function httpError(status, message) {
    const err = new Error(message);
    err.statusCode = status;
    return err;
}

/**
 * The image type a file really is, from its first bytes, or null. Only these
 * are ever shown inline, so a file can't pass itself off as a picture by name.
 */
function sniffImageType(buffer) {
    if (buffer.length < 12) return null;
    const hex = buffer.subarray(0, 4).toString('hex');
    if (hex === '89504e47') return 'image/png';
    if (hex.startsWith('ffd8ff')) return 'image/jpeg';
    if (hex === '47494638') return 'image/gif';
    if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return null;
}

function cleanName(raw) {
    const base = String(raw || '').split(/[\\/]/).pop().replace(/[\x00-\x1f"]/g, '').trim();
    return base.slice(-180) || 'file';
}

function extensionOf(name) {
    const idx = name.lastIndexOf('.');
    return idx === -1 ? '' : name.slice(idx + 1).toLowerCase();
}

function canRemove(user, attachment) {
    return REMOVE_ANY_ROLES.includes(user.role) || String(attachment.uploaded_by) === String(user.id);
}

/** What the browser sees: never the storage key. */
function toPublic(attachment, user) {
    return {
        id: String(attachment._id),
        name: attachment.name,
        size: attachment.size,
        mime_type: attachment.mime_type,
        is_image: !!attachment.is_image,
        uploaded_by_name: attachment.uploaded_by_name,
        uploaded_at: attachment.uploaded_at,
        can_remove: canRemove(user, attachment),
    };
}

// The record with its attachments, or 404 when this user can't see it.
async function loadRecord({ kind, user, id }) {
    const config = KINDS[kind];
    if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Record not found');
    const visible = await config.visible({ user, id });
    if (!visible.length) throw httpError(404, 'Record not found');
    const doc = await config.Model.findById(id).select('+attachments').lean();
    if (!doc) throw httpError(404, 'Record not found');
    return doc;
}

function result(doc, user) {
    return {
        items: (doc.attachments || []).map((a) => toPublic(a, user)),
        status_history: doc.status_history || [],
    };
}

async function list({ kind, user, id }) {
    return result(await loadRecord({ kind, user, id }), user);
}

async function add({ kind, user, id, files }) {
    if (!Array.isArray(files) || files.length === 0) throw httpError(400, 'No files were uploaded');
    const config = KINDS[kind];
    const doc = await loadRecord({ kind, user, id });
    if ((doc.attachments || []).length + files.length > MAX_FILES_PER_RECORD) {
        throw httpError(400, `A reservation can hold up to ${MAX_FILES_PER_RECORD} attachments.`);
    }

    // Check everything first, so one bad file doesn't leave half an upload.
    const prepared = files.map((file) => {
        const name = cleanName(file.originalname);
        if (!file.size) throw httpError(400, `"${name}" is empty.`);
        if (BLOCKED_EXTENSIONS.has(extensionOf(name))) throw httpError(400, `"${name}" is a program or script and can't be attached.`);
        return { file, name, imageType: sniffImageType(file.buffer) };
    });

    const who = datasetService.actorInfo(user);
    const at = new Date();
    const attachments = [];
    try {
        for (const { file, name, imageType } of prepared) {
            const _id = new mongoose.Types.ObjectId();
            const s3Key = `${config.s3Prefix}/${id}/${_id}-${crypto.randomBytes(4).toString('hex')}`;
            await uploadBufferToS3({
                buffer: file.buffer,
                key: s3Key,
                contentType: imageType || 'application/octet-stream',
            });
            attachments.push({
                _id,
                name,
                size: file.size,
                mime_type: imageType || file.mimetype || 'application/octet-stream',
                is_image: !!imageType,
                s3_key: s3Key,
                uploaded_by: user.id,
                uploaded_by_name: who.name,
                uploaded_at: at,
            });
        }
        await config.Model.updateOne({ _id: doc._id }, {
            $push: {
                attachments: { $each: attachments },
                status_history: {
                    $each: attachments.map((a) => ({
                        at, by: who.id, by_name: who.name, type: 'attachment', to: a.name, note: 'added',
                    })),
                },
            },
        });
    } catch (err) {
        // Nothing points at these objects, so don't leave them in the bucket.
        await Promise.all(attachments.map((a) => deleteFromS3(a.s3_key).catch(() => {})));
        throw err;
    }
    return result(await loadRecord({ kind, user, id }), user);
}

function findAttachment(doc, attachmentId) {
    const attachment = (doc.attachments || []).find((a) => String(a._id) === String(attachmentId));
    if (!attachment) throw httpError(404, 'Attachment not found');
    return attachment;
}

async function read({ kind, user, id, attachmentId }) {
    const doc = await loadRecord({ kind, user, id });
    const attachment = findAttachment(doc, attachmentId);
    try {
        return { attachment, buffer: await downloadBufferFromS3(attachment.s3_key) };
    } catch (err) {
        if (err.name === 'NoSuchKey' || (err.$metadata && err.$metadata.httpStatusCode === 404)) {
            throw httpError(404, 'This file is no longer in storage.');
        }
        throw err;
    }
}

async function remove({ kind, user, id, attachmentId }) {
    const config = KINDS[kind];
    const doc = await loadRecord({ kind, user, id });
    const attachment = findAttachment(doc, attachmentId);
    if (!canRemove(user, attachment)) {
        throw httpError(403, 'Only the person who added this file, or a manager, can remove it.');
    }
    const who = datasetService.actorInfo(user);
    await config.Model.updateOne({ _id: doc._id }, {
        $pull: { attachments: { _id: attachment._id } },
        $push: {
            status_history: {
                at: new Date(), by: who.id, by_name: who.name, type: 'attachment', to: attachment.name, note: 'removed',
            },
        },
    });
    // The record no longer points at it; a failed delete only leaves an orphan.
    await deleteFromS3(attachment.s3_key).catch((e) => console.error('Attachment delete failed:', e.message));
    return result(await loadRecord({ kind, user, id }), user);
}

module.exports = { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD, list, add, read, remove };
