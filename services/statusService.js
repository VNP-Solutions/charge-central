const CustomStatus = require('../models/CustomStatus');
const ChargeRecord = require('../models/ChargeRecord');
const {
    STATUS,
    STATUSES,
    BUILTIN_STATUSES,
    SUCCESS_STATUSES,
    DECLINED_STATUSES,
    QUEUE_STATUSES,
    applyCustomStatuses,
} = require('./chargeTemplate');

// Built-in pill colours (mirrored by the frontends via GET /api/statuses).
const BUILTIN_VARIANTS = {
    [STATUS.READY]: 'warning',
    [STATUS.SENT]: 'info',
    [STATUS.SUCCESS]: 'success',
    [STATUS.DECLINED]: 'danger',
    [STATUS.FAILED]: 'danger',
};
const VARIANTS = ['neutral', 'info', 'accent', 'warning', 'danger', 'success'];
const DESTINATIONS = ['active', 'success', 'declined'];
const REFRESH_MS = 60 * 1000;

let customCache = [];

// Reload custom statuses into the live status arrays. Also re-run on a timer so
// several server instances converge after a change made on another one.
async function loadCustomStatuses() {
    const items = await CustomStatus.find({}).sort({ created_at: 1 }).lean();
    customCache = items;
    applyCustomStatuses(items);
    return items;
}

function startAutoRefresh() {
    const timer = setInterval(() => {
        loadCustomStatuses().catch((e) => console.error('Status refresh failed:', e.message));
    }, REFRESH_MS);
    if (timer.unref) timer.unref();
}

function destinationOf(name) {
    if (SUCCESS_STATUSES.includes(name)) return 'success';
    if (DECLINED_STATUSES.includes(name)) return 'declined';
    if (QUEUE_STATUSES.includes(name)) return 'queue';
    return 'active';
}

// Two roles only: everyone may set every status. Kept as the single hook for
// any future per-role rule.
// eslint-disable-next-line no-unused-vars
function canSetStatus(user, status) {
    return !!user;
}

function assertCanSetStatus(user, status) {
    if (!status || canSetStatus(user, status)) return;
    const e = new Error(`You don't have access to set "${status}".`);
    e.statusCode = 403;
    throw e;
}

function listForUser(user) {
    const customByName = new Map(customCache.map((c) => [c.name, c]));
    const items = STATUSES.map((name) => {
        const custom = customByName.get(name);
        return {
            name,
            variant: custom ? custom.variant : (BUILTIN_VARIANTS[name] || 'neutral'),
            destination: destinationOf(name),
            custom: !!custom,
            id: custom ? String(custom._id) : null,
            allowed: canSetStatus(user, name),
        };
    });
    return { items };
}

async function createStatus({ name, variant, destination, actorId }) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) { const e = new Error('Enter a status name'); e.statusCode = 400; throw e; }
    if (clean.length > 40) { const e = new Error('Keep the status name under 40 characters'); e.statusCode = 400; throw e; }
    if (STATUSES.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        const e = new Error(`"${clean}" already exists`); e.statusCode = 409; throw e;
    }
    const v = VARIANTS.includes(variant) ? variant : 'neutral';
    const d = destination === 'history' ? 'success' : (DESTINATIONS.includes(destination) ? destination : 'active');
    const doc = await CustomStatus.create({ name: clean, variant: v, destination: d, created_by: actorId });
    await loadCustomStatuses();
    return doc.toObject();
}

// Custom statuses can only be removed while no transaction uses them.
async function deleteStatus(id) {
    const doc = await CustomStatus.findById(id).lean();
    if (!doc) { const e = new Error('Status not found'); e.statusCode = 404; throw e; }
    if (BUILTIN_STATUSES.includes(doc.name)) { const e = new Error('Built-in statuses cannot be removed'); e.statusCode = 400; throw e; }
    const inUse = await ChargeRecord.countDocuments({ status: doc.name });
    if (inUse > 0) {
        const e = new Error(`${inUse} transaction${inUse === 1 ? '' : 's'} still use "${doc.name}". Move them to another status first.`);
        e.statusCode = 409; throw e;
    }
    await CustomStatus.deleteOne({ _id: id });
    await loadCustomStatuses();
    return { deleted: true };
}

module.exports = {
    loadCustomStatuses,
    startAutoRefresh,
    canSetStatus,
    assertCanSetStatus,
    listForUser,
    createStatus,
    deleteStatus,
};
