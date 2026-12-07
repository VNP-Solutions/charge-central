const MasterField = require('../models/MasterField');
const ChargeRecord = require('../models/ChargeRecord');
const {
    BUILTIN_COLUMNS,
    MASTER_COLUMNS,
    FIELD_TYPES,
    FIELD_TYPE_IDS,
    RESERVED_FIELDS,
    SYSTEM_COLUMNS,
    applyCustomFields,
    headerKey,
} = require('./chargeTemplate');

const REFRESH_MS = 60 * 1000;

function httpErr(status, message) {
    const e = new Error(message);
    e.statusCode = status;
    return e;
}

// "Loyalty Tier (VIP)" → "loyalty_tier_vip"
function slugify(label) {
    return String(label || '')
        .normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/^(\d)/, 'f_$1')
        .slice(0, 48);
}

async function load() {
    const items = await MasterField.find({}).sort({ created_at: 1 }).lean();
    applyCustomFields(items);
    return items;
}

function startAutoRefresh() {
    const t = setInterval(() => load().catch((e) => console.error('Field refresh failed:', e.message)), REFRESH_MS);
    if (t.unref) t.unref();
}

function toPublic(f) {
    return { id: String(f._id), label: f.label, header: f.header, field: f.field, type: f.type, created_at: f.created_at };
}

async function list() {
    const custom = await MasterField.find({}).sort({ created_at: 1 }).lean();
    return {
        types: FIELD_TYPES.filter((t) => !t.internal),
        builtin_count: BUILTIN_COLUMNS.length,
        custom: custom.map(toPublic),
    };
}

async function create({ label, field, header, type, actorId }) {
    const cleanLabel = String(label || '').trim().replace(/\s+/g, ' ');
    if (!cleanLabel) throw httpErr(400, 'Enter a display name.');
    if (cleanLabel.length > 60) throw httpErr(400, 'Keep the display name under 60 characters.');
    const key = slugify(field || cleanLabel);
    if (!key) throw httpErr(400, 'The field name needs at least one letter or number.');
    if (!/^[a-z][a-z0-9_]*$/.test(key)) throw httpErr(400, 'Field names use lowercase letters, numbers and underscores, starting with a letter.');
    if (!FIELD_TYPE_IDS.has(type) || type === 'status') throw httpErr(400, 'Pick a field type.');
    const cleanHeader = String(header || cleanLabel).trim().replace(/\s+/g, ' ');

    if (RESERVED_FIELDS.has(key) || MASTER_COLUMNS.some((c) => c.field === key)) {
        throw httpErr(409, `"${key}" is already a field. Choose another field name.`);
    }
    const clash = [...MASTER_COLUMNS, ...SYSTEM_COLUMNS].find((c) => headerKey(c.header) === headerKey(cleanHeader)
        || (c.aliases || []).some((a) => headerKey(a) === headerKey(cleanHeader)));
    if (clash) throw httpErr(409, `The template already has a "${clash.header}" column.`);

    const doc = await MasterField.create({ label: cleanLabel, header: cleanHeader, field: key, type, created_by: actorId });
    await load();
    return toPublic(doc);
}

// Removing a field takes it off the template, tables and exports. Values
// already stored stay on the transactions (so adding it back restores them).
async function remove(id) {
    const doc = await MasterField.findById(id).lean().catch(() => null);
    if (!doc) throw httpErr(404, 'Field not found');
    const used = await ChargeRecord.countDocuments({ [doc.field]: { $exists: true, $nin: [null, ''] } });
    await MasterField.deleteOne({ _id: doc._id });
    await load();
    return { deleted: true, values_kept: used };
}

module.exports = { load, startAutoRefresh, list, create, remove, slugify };
