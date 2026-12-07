const mongoose = require('mongoose');
const UploadedFile = require('../models/UploadedFile');
const ChargeRecord = require('../models/ChargeRecord');
const User = require('../models/User');
const {
    MASTER_COLUMNS,
    SYSTEM_COLUMNS,
    COLUMN_BY_FIELD,
    REQUIRED_FIELDS,
    STATUS,
    STATUSES,
    QUEUE_STATUSES,
    SUCCESS_STATUSES,
    DECLINED_STATUSES,
    TERMINAL_STATUSES,
    OUTCOME_SUCCESS,
    OUTCOME_FAIL,
    normalizeStatus,
    resolveColumns,
    FIELD_TYPES,
    NUMERIC_TYPES,
    DATE_TYPES,
    coerce,
    parseDateCell,
} = require('./chargeTemplate');
const notificationService = require('./notificationService');
const processorDb = require('./processorDbService');
const { assertCanSetStatus } = require('./statusService');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const ROLES = { ADMIN: 'admin', MEMBER: 'member' };
const isAdmin = (user) => !!user && user.role === ROLES.ADMIN;

// ============================================================
//                    Row-colour flags
// ============================================================
// RED     urgent — "Charge Before" is ≤ URGENT_DAYS away (or past), or the card
//         expires this month (or already has)
// YELLOW  Amount to Charge is more than Safe To Charge Now
// ORANGE  declined before at this amount (Times Declined > 0)
const URGENT_DAYS = 3;

function utcToday() {
    const n = new Date();
    return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

// Card expiry is stored as "MM/YYYY" — compare as year*12+month.
function cardExpiredExpr() {
    const now = new Date();
    const nowKey = now.getUTCFullYear() * 12 + (now.getUTCMonth() + 1);
    const month = { $convert: { input: { $substrCP: [{ $ifNull: ['$card_expiry', ''] }, 0, 2] }, to: 'int', onError: null, onNull: null } };
    const year = { $convert: { input: { $substrCP: [{ $ifNull: ['$card_expiry', ''] }, 3, 4] }, to: 'int', onError: null, onNull: null } };
    return {
        $let: {
            vars: { m: month, y: year },
            in: {
                $and: [
                    { $ne: ['$$m', null] }, { $ne: ['$$y', null] },
                    { $lte: [{ $add: [{ $multiply: ['$$y', 12] }, '$$m'] }, nowKey] },
                ],
            },
        },
    };
}

function urgentCondition() {
    return {
        $or: [
            { charge_before: { $ne: null, $lte: new Date(utcToday().getTime() + URGENT_DAYS * MS_PER_DAY) } },
            { $expr: cardExpiredExpr() },
        ],
    };
}
function overSafeCondition() {
    return {
        amount_to_charge: { $ne: null },
        safe_to_charge: { $ne: null },
        $expr: { $gt: ['$amount_to_charge', '$safe_to_charge'] },
    };
}
function declinedBeforeCondition() {
    return { times_declined: { $gt: 0 } };
}

function flagCondition(flag) {
    switch (flag) {
        case 'red': return urgentCondition();
        case 'yellow': return overSafeCondition();
        case 'orange': return declinedBeforeCondition();
        case 'none': return { $nor: [urgentCondition(), overSafeCondition(), declinedBeforeCondition()] };
        default: return null;
    }
}

// ============================================================
//                    Field catalogue
// ============================================================
const SEARCHABLE_FIELDS = [
    'reservation_id', 'property_name', 'ota_id', 'portfolio', 'guest_name',
    'hotel_confirmation_code', 'ota', 'card_number', 'descriptor',
];

// Columns with few distinct values get the checklist-first filter.
const ENUM_FIELDS = new Set(['ota', 'ota_posting_type', 'currency', 'processor', 'source', 'verdict', 'amount_match', 'reservation_status', 'over_160', 'card_status']);
const KIND_BY_TYPE = new Map(FIELD_TYPES.map((t) => [t.id, t.filter]));
const SYSTEM_KINDS = {
    assignee: 'enum',
    charge_method: 'enum',
    action_date: 'date',
    sent_to_processor_at: 'date',
    charged_at: 'date',
    archived_at: 'date',
    archived_by_name: 'enum',
    sent_to_comms_at: 'date',
    comms_batch_name: 'enum',
    reported_date: 'date',
    file_name: 'text',
    processor_response: 'text',
    charged_by_name: 'enum',
};

// field → filter kind ('text' | 'number' | 'date' | 'enum'), over the live
// catalogue so custom fields filter and sort like built-ins.
function filterKinds() {
    const out = {};
    for (const col of MASTER_COLUMNS) out[col.field] = ENUM_FIELDS.has(col.field) ? 'enum' : (KIND_BY_TYPE.get(col.type) || 'text');
    return Object.assign(out, SYSTEM_KINDS);
}
function isSortable(key) {
    return key === 'created_at' || key in filterKinds();
}

// Workflow fields, routed through computeUpdate (audited).
const ROUTED_FIELDS = new Set(['status', 'assigned_to', 'notes', 'action_date']);
// Everything else the full-edit form may change. Reservation ID is the match
// key and never changes.
function plainFields() {
    return MASTER_COLUMNS.filter((col) => col.field !== 'reservation_id' && col.type !== 'status' && !ROUTED_FIELDS.has(col.field)).map((col) => col.field);
}

// ============================================================
//                    Role-based view scoping
// ============================================================
const VIEW_ACCESS = {
    all: [ROLES.ADMIN, ROLES.MEMBER],
    inbox: [ROLES.ADMIN, ROLES.MEMBER],
    unassigned: [ROLES.ADMIN],
    success: [ROLES.ADMIN, ROLES.MEMBER],
    declined: [ROLES.ADMIN, ROLES.MEMBER],
    history: [ROLES.ADMIN, ROLES.MEMBER],
};

function forbidden(msg) {
    const err = new Error(msg || 'You do not have permission to view this.');
    err.statusCode = 403;
    return err;
}

function toObjectId(id) {
    return new mongoose.Types.ObjectId(String(id));
}

function buildViewBase(user, view) {
    const v = view || 'all';
    const allowed = VIEW_ACCESS[v];
    if (!allowed) throw forbidden('Unknown view');
    if (!user || !allowed.includes(user.role)) throw forbidden(`Your role cannot access the "${v}" view.`);
    // History is the archive: Success transactions an admin exported and sent
    // there. Nothing archived shows anywhere else.
    const live = { archived_at: null };
    switch (v) {
        case 'all': return { ...live, status: { $nin: TERMINAL_STATUSES } };
        case 'inbox': return { ...live, assigned_to: toObjectId(user.id), status: { $nin: TERMINAL_STATUSES } };
        case 'unassigned': return { ...live, assigned_to: null, status: { $in: QUEUE_STATUSES } };
        case 'success': return { ...live, status: { $in: SUCCESS_STATUSES } };
        case 'declined': return { ...live, status: { $in: DECLINED_STATUSES } };
        case 'history': return { archived_at: { $ne: null } };
        default: return {};
    }
}

// Read floor: everyone may read every transaction.
// eslint-disable-next-line no-unused-vars
function buildReadAccess(user) {
    return null;
}
// Write floor: members change only what is assigned to them.
function buildWriteAccess(user) {
    if (isAdmin(user)) return null;
    return { assigned_to: toObjectId(user.id) };
}

function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Sentinel the filter UI sends for "(Blanks)" — matches public/dataset/dataset.js.
const BLANK_FILTER = '__BLANK__';
const BLANK_VALUES = [null, ''];

function buildCondition(kind, filter) {
    if (!filter || typeof filter !== 'object') return null;
    const { op } = filter;

    if (kind === 'text' || kind === 'enum') {
        const value = filter.value;
        if (op === 'in' && Array.isArray(value)) {
            const wantsBlank = value.includes(BLANK_FILTER);
            const cleaned = value.filter((v) => v != null && v !== '' && v !== BLANK_FILTER);
            if (wantsBlank) return { $in: [...cleaned, ...BLANK_VALUES] };
            return cleaned.length ? { $in: cleaned } : null;
        }
        if (op === 'contains' && value) return { $regex: escapeRegex(value), $options: 'i' };
        if (op === 'startswith' && value) return { $regex: '^' + escapeRegex(value), $options: 'i' };
        if (op === 'endswith' && value) return { $regex: escapeRegex(value) + '$', $options: 'i' };
        if (op === 'eq' && value !== undefined && value !== '') return value;
        return null;
    }

    if (kind === 'number') {
        if (op === 'between') {
            const cond = {};
            const min = filter.min != null ? Number(filter.min) : NaN;
            const max = filter.max != null ? Number(filter.max) : NaN;
            if (!Number.isNaN(min)) cond.$gte = min;
            if (!Number.isNaN(max)) cond.$lte = max;
            return Object.keys(cond).length ? cond : null;
        }
        if (op === 'in' && Array.isArray(filter.value)) {
            const wantsBlank = filter.value.includes(BLANK_FILTER);
            const nums = filter.value.map(Number).filter((n) => !Number.isNaN(n));
            if (wantsBlank) return { $in: [...nums, null] };
            return nums.length ? { $in: nums } : null;
        }
        const num = Number(filter.value);
        if (Number.isNaN(num)) return null;
        switch (op) {
            case 'eq': return num;
            case 'ne': return { $ne: num };
            case 'gt': return { $gt: num };
            case 'gte': return { $gte: num };
            case 'lt': return { $lt: num };
            case 'lte': return { $lte: num };
            default: return null;
        }
    }

    if (kind === 'date') return buildDateCondition(filter);
    return null;
}

function dayStart(raw) {
    if (!raw) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
function nextDay(d) {
    return new Date(d.getTime() + MS_PER_DAY);
}
function buildDateCondition(filter) {
    const { op } = filter;
    if (op === 'blank') return { $in: [null] };
    if (op === 'not_blank') return { $ne: null };
    if (op === 'in_month') {
        const m = String(filter.month || '').match(/^(\d{4})-(\d{2})$/);
        if (!m) return null;
        return { $gte: new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)), $lt: new Date(Date.UTC(Number(m[1]), Number(m[2]), 1)) };
    }
    if (!op || op === 'between') {
        const from = dayStart(op ? filter.from : filter.after);
        const to = dayStart(op ? filter.to : filter.before);
        const cond = {};
        if (from) cond.$gte = from;
        if (to) cond.$lt = nextDay(to);
        return Object.keys(cond).length ? cond : null;
    }
    const d = dayStart(filter.date);
    if (!d) return null;
    switch (op) {
        case 'on': return { $gte: d, $lt: nextDay(d) };
        case 'not_on': return { $not: { $gte: d, $lt: nextDay(d) } };
        case 'before': return { $lt: d };
        case 'after': return { $gte: nextDay(d) };
        case 'on_or_before': return { $lt: nextDay(d) };
        case 'on_or_after': return { $gte: d };
        default: return null;
    }
}

// Batches in the Trash are excluded, so their transactions vanish everywhere.
async function getAllFileIds() {
    const files = await UploadedFile.find({ trashed_at: null }).select('_id').lean();
    return files.map((f) => f._id);
}

function buildSearchOr(search) {
    if (!search || !String(search).trim()) return null;
    const term = String(search).trim();
    const regex = { $regex: escapeRegex(term), $options: 'i' };
    const ors = SEARCHABLE_FIELDS.map((field) => ({ [field]: regex }));
    // Card numbers are often typed with or without spaces.
    const digits = term.replace(/\D/g, '');
    if (digits.length >= 4 && digits !== term) ors.push({ card_number: { $regex: escapeRegex(digits) } });
    return ors;
}

function buildFieldFilters(filters) {
    const out = {};
    const kinds = filterKinds();
    if (filters && typeof filters === 'object') {
        for (const [field, filter] of Object.entries(filters)) {
            const kind = kinds[field];
            if (!kind) continue;
            const cond = buildCondition(kind, filter);
            if (cond != null) out[field] = cond;
        }
    }
    return out;
}

// Chargebook status tab ('Ready to Charge' | 'Sent to Processor' | 'Other').
function statusTabCondition(tab) {
    if (!tab) return null;
    if (tab === 'Other') return { status: { $nin: [STATUS.READY, STATUS.SENT] } };
    if (STATUSES.includes(tab)) return { status: tab };
    return null;
}

async function buildMatch({ user, view, fileIds, filters, search, statusTab, urgentOnly, chargeableOnly, scopeIds }) {
    const parts = [{ file_id: { $in: fileIds } }];
    const base = buildViewBase(user, view);
    if (base && Object.keys(base).length) parts.push(base);
    const access = buildReadAccess(user);
    if (access) parts.push(access);
    const fieldFilters = buildFieldFilters(filters);
    if (Object.keys(fieldFilters).length) parts.push(fieldFilters);
    if (urgentOnly) parts.push(urgentCondition());
    if (statusTab) {
        const cond = statusTabCondition(statusTab);
        if (cond) parts.push(cond);
    }
    if (filters && filters.flag) {
        const vals = Array.isArray(filters.flag.value) ? filters.flag.value : [];
        const conds = vals.map(flagCondition).filter(Boolean);
        if (conds.length) parts.push(conds.length === 1 ? conds[0] : { $or: conds });
    }
    // Virtual "Active processors" column (Processor DB).
    if (filters && filters.active_processors) {
        const cond = await processorDb.filterCondition(filters.active_processors.value);
        if (cond) parts.push(cond);
    }
    // Only what can be charged right now: an Active processor account exists.
    if (chargeableOnly) parts.push(await processorDb.chargeableCondition());
    if (Array.isArray(scopeIds)) parts.push({ _id: { $in: scopeIds } });
    const orClauses = buildSearchOr(search);
    if (orClauses) parts.push({ $or: orClauses });
    return parts.length === 1 ? parts[0] : { $and: parts };
}

function buildSort(sort) {
    let mongoSort = { created_at: -1, row_number: 1 };
    if (Array.isArray(sort) && sort.length) {
        mongoSort = {};
        for (const s of sort) {
            if (!s || !isSortable(s.key)) continue;
            mongoSort[s.key] = s.dir === 'asc' ? 1 : -1;
        }
        if (Object.keys(mongoSort).length === 0) mongoSort = { created_at: -1 };
    }
    return mongoSort;
}

async function queryData({ user, view, filters, sort, search, limit = 50, skip = 0, recentByMe = false, statusTab, urgentOnly, chargeableOnly }) {
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return { items: [], total: 0, limit, skip };
    const query = await buildMatch({ user, view, fileIds, filters, search, statusTab, urgentOnly, chargeableOnly });
    if (recentByMe) {
        const res = await queryRecentByMe({ query, user, view, limit, skip });
        await processorDb.attachStatuses(res.items);
        return res;
    }
    const [items, total] = await Promise.all([
        ChargeRecord.find(query).sort(buildSort(sort)).skip(skip).limit(limit).lean(),
        ChargeRecord.countDocuments(query),
    ]);
    await processorDb.attachStatuses(items);
    return { items, total, limit, skip };
}

function viewTargetStatuses(view) {
    if (view === 'success' || view === 'history') return SUCCESS_STATUSES;
    if (view === 'declined') return DECLINED_STATUSES;
    return null;
}

// "Recents": what THIS user most recently sent into the current view.
async function queryRecentByMe({ query, user, view, limit, skip }) {
    const uidStr = String(user.id);
    const target = viewTargetStatuses(view);
    const cond = [{ $eq: [{ $toString: '$$h.by' }, uidStr] }, { $eq: ['$$h.type', 'status'] }];
    if (target && target.length) cond.push({ $in: ['$$h.to', target] });
    const mine = { $filter: { input: { $ifNull: ['$status_history', []] }, as: 'h', cond: { $and: cond } } };
    const [res] = await ChargeRecord.aggregate([
        { $match: query },
        { $addFields: { my_recent_at: { $max: { $map: { input: mine, as: 'h', in: '$$h.at' } } } } },
        { $sort: { my_recent_at: -1, action_date: -1, created_at: -1 } },
        { $facet: { items: [{ $skip: skip }, { $limit: limit }], total: [{ $count: 'c' }] } },
    ]);
    return {
        items: (res && res.items) || [],
        total: (res && res.total && res.total[0] && res.total[0].c) || 0,
        limit,
        skip,
    };
}

async function distinctValues({ user, view, field, valueSearch, search, filters, statusTab, urgentOnly, chargeableOnly, limit = 200 }) {
    const kinds = filterKinds();
    if (!kinds[field]) {
        const err = new Error('Field is not filterable'); err.statusCode = 400; throw err;
    }
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return { values: [], total: 0, shown: 0, blanks: 0 };
    // Excel-style: values left after every OTHER active filter.
    const otherFilters = { ...(filters || {}) };
    delete otherFilters[field];
    const base = await buildMatch({ user, view, fileIds, filters: otherFilters, search, statusTab, urgentOnly, chargeableOnly });
    const match = { $and: [base, { [field]: { $nin: [null, ''] } }] };
    if (valueSearch && String(valueSearch).trim()) {
        const term = String(valueSearch).trim();
        if (kinds[field] === 'number') {
            match.$and.push({ $expr: { $regexMatch: { input: { $toString: `$${field}` }, regex: escapeRegex(term), options: 'i' } } });
        } else {
            match.$and.push({ [field]: { $regex: escapeRegex(term), $options: 'i' } });
        }
    }
    const [result, blanks] = await Promise.all([
        ChargeRecord.aggregate([
            { $match: match },
            { $group: { _id: `$${field}`, count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
            { $facet: { values: [{ $limit: limit }], total: [{ $count: 'count' }] } },
        ]),
        ChargeRecord.countDocuments({ $and: [base, { [field]: { $in: BLANK_VALUES } }] }),
    ]);
    const facet = result[0] || {};
    const values = (facet.values || []).map((v) => v._id).filter((v) => v != null && v !== '');
    const total = (facet.total && facet.total[0] && facet.total[0].count) || 0;
    return { values, total, shown: values.length, blanks };
}

// ============================================================
//                    Stats
// ============================================================
function buildPeriodMatch(period) {
    const days = { week: 7, month: 30, year: 365 }[period];
    if (!days) return null;
    return { $gte: new Date(Date.now() - days * MS_PER_DAY) };
}

function amountsByCurrency(entries) {
    return (entries || [])
        .filter((e) => e && (e.count || e.amount))
        .map((e) => ({ currency: e._id || '', amount: e.amount || 0, count: e.count || 0 }))
        .sort((a, b) => b.amount - a.amount);
}

// Amount charged / attempted for one user (or everyone) since `since`.
async function outcomeTotals({ fileIds, since, userId }) {
    const match = {
        file_id: { $in: fileIds },
        charged_at: { $gte: since },
        status: { $in: [...OUTCOME_SUCCESS, ...OUTCOME_FAIL] },
    };
    if (userId) match.charged_by = toObjectId(userId);
    const [res] = await ChargeRecord.aggregate([
        { $match: match },
        {
            $facet: {
                counts: [{ $group: { _id: { $in: ['$status', OUTCOME_SUCCESS] }, n: { $sum: 1 } } }],
                amount: [
                    { $match: { status: { $in: OUTCOME_SUCCESS } } },
                    { $group: { _id: '$currency', amount: { $sum: { $ifNull: ['$amount_to_charge', 0] } }, count: { $sum: 1 } } },
                ],
            },
        },
    ]);
    let success = 0;
    let failed = 0;
    for (const c of (res && res.counts) || []) {
        if (c._id) success = c.n; else failed = c.n;
    }
    return { success, failed, amount: amountsByCurrency(res && res.amount) };
}

async function getStats({ user, view = 'all', period = 'all' }) {
    const fileIds = await getAllFileIds();
    const empty = {
        period, total_records: 0, amount: [], properties: 0, batches: 0, reported_range: null,
        by_status: {}, by_assignee: {}, by_processor: {}, by_tab: {}, me: null,
    };
    if (fileIds.length === 0) return empty;

    const base = await buildMatch({ user, view, fileIds });
    const periodMatch = buildPeriodMatch(period);
    const dateField = view === 'history' ? 'archived_at' : (view === 'success' || view === 'declined' ? 'charged_at' : 'reported_date');
    const match = periodMatch ? { $and: [base, { [dateField]: periodMatch }] } : base;

    const [result] = await ChargeRecord.aggregate([
        { $match: match },
        {
            $facet: {
                totals: [{ $group: { _id: null, n: { $sum: 1 }, earliest: { $min: '$reported_date' }, latest: { $max: '$reported_date' } } }],
                amount: [{ $group: { _id: '$currency', amount: { $sum: { $ifNull: ['$amount_to_charge', 0] } }, count: { $sum: 1 } } }],
                properties: [{ $group: { _id: { $ifNull: ['$ota_id', '$property_name'] } } }, { $count: 'n' }],
                batches: [{ $group: { _id: '$file_id' } }, { $count: 'n' }],
                by_status: [{ $match: { status: { $nin: [null, ''] } } }, { $group: { _id: '$status', count: { $sum: 1 } } }],
                by_assignee: [{ $match: { assignee: { $nin: [null, ''] } } }, { $group: { _id: '$assignee', count: { $sum: 1 } } }],
                by_processor: [{ $match: { processor: { $nin: [null, ''] } } }, { $group: { _id: '$processor', count: { $sum: 1 } } }],
            },
        },
    ]);

    const toMap = (arr) => {
        const out = {};
        for (const e of arr || []) if (e._id != null && e._id !== '') out[e._id] = { count: e.count || 0 };
        return out;
    };
    const totals = (result && result.totals && result.totals[0]) || {};
    const byStatus = toMap(result && result.by_status);

    // Personal momentum for the Chargebook header (cheap: two small aggregates).
    let me = null;
    if (view === 'inbox') {
        const today = await outcomeTotals({ fileIds, since: utcToday(), userId: user.id });
        const week = await outcomeTotals({ fileIds, since: new Date(utcToday().getTime() - 6 * MS_PER_DAY), userId: user.id });
        me = { today, week };
    }

    return {
        period,
        total_records: totals.n || 0,
        amount: amountsByCurrency(result && result.amount),
        properties: (result && result.properties && result.properties[0] && result.properties[0].n) || 0,
        batches: (result && result.batches && result.batches[0] && result.batches[0].n) || 0,
        reported_range: totals.earliest ? { earliest: totals.earliest, latest: totals.latest } : null,
        by_status: byStatus,
        by_assignee: toMap(result && result.by_assignee),
        by_processor: toMap(result && result.by_processor),
        by_tab: view === 'inbox' ? {
            [STATUS.READY]: (byStatus[STATUS.READY] || {}).count || 0,
            [STATUS.SENT]: (byStatus[STATUS.SENT] || {}).count || 0,
            Other: Object.entries(byStatus).filter(([k]) => k !== STATUS.READY && k !== STATUS.SENT).reduce((s, [, v]) => s + v.count, 0),
        } : {},
        me,
    };
}

// ============================================================
//                    Dashboard analytics
// ============================================================
async function getAnalytics({ period = 'month' }) {
    const fileIds = await getAllFileIds();
    const days = { week: 7, month: 30, year: 365 }[period] || 3650;
    const since = new Date(utcToday().getTime() - (days - 1) * MS_PER_DAY);
    const outcomes = [...OUTCOME_SUCCESS, ...OUTCOME_FAIL];
    const isSuccess = { $in: ['$status', OUTCOME_SUCCESS] };

    const base = { file_id: { $in: fileIds } };
    const [[pipeline], [o0]] = await Promise.all([
        ChargeRecord.aggregate([
            { $match: base },
            {
                $facet: {
                    by_status: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
                    backlog: [
                        { $match: { status: STATUS.READY } },
                        { $group: { _id: { $ifNull: ['$assignee', ''] }, count: { $sum: 1 } } },
                    ],
                    pending_sent: [
                        { $match: { status: STATUS.SENT } },
                        { $group: { _id: { $ifNull: ['$processor', 'Unknown'] }, count: { $sum: 1 } } },
                    ],
                },
            },
        ]),
        ChargeRecord.aggregate([
            { $match: { ...base, status: { $in: outcomes }, charged_at: { $gte: since } } },
            {
                $facet: {
                    daily: [
                        {
                            $group: {
                                _id: { $dateToString: { format: '%Y-%m-%d', date: '$charged_at', timezone: 'UTC' } },
                                success: { $sum: { $cond: [isSuccess, 1, 0] } },
                                failed: { $sum: { $cond: [isSuccess, 0, 1] } },
                            },
                        },
                        { $sort: { _id: 1 } },
                    ],
                    by_processor: [
                        {
                            $group: {
                                _id: { $ifNull: ['$processor', 'Unknown'] },
                                success: { $sum: { $cond: [isSuccess, 1, 0] } },
                                failed: { $sum: { $cond: [isSuccess, 0, 1] } },
                            },
                        },
                        { $sort: { success: -1 } },
                    ],
                    by_member: [
                        {
                            $group: {
                                _id: { $ifNull: ['$charged_by_name', 'Unknown'] },
                                success: { $sum: { $cond: [isSuccess, 1, 0] } },
                                failed: { $sum: { $cond: [isSuccess, 0, 1] } },
                                bulk: { $sum: { $cond: [{ $eq: ['$charge_method', 'bulk'] }, 1, 0] } },
                                individual: { $sum: { $cond: [{ $eq: ['$charge_method', 'individual'] }, 1, 0] } },
                            },
                        },
                        { $sort: { success: -1 } },
                    ],
                    amount: [
                        { $match: { status: { $in: OUTCOME_SUCCESS } } },
                        { $group: { _id: '$currency', amount: { $sum: { $ifNull: ['$amount_to_charge', 0] } }, count: { $sum: 1 } } },
                    ],
                    method: [{ $group: { _id: { $ifNull: ['$charge_method', 'unknown'] }, count: { $sum: 1 } } }],
                },
            },
        ]),
    ]);

    const o = o0 || {};
    const byStatus = {};
    for (const e of (pipeline && pipeline.by_status) || []) if (e._id) byStatus[e._id] = e.count;

    // Fill the daily series so quiet days still show as zero.
    const dailyMap = new Map((o.daily || []).map((d) => [d._id, d]));
    const span = Math.min(days, period === 'all' ? 90 : days);
    const daily = [];
    for (let i = span - 1; i >= 0; i--) {
        const d = new Date(utcToday().getTime() - i * MS_PER_DAY).toISOString().slice(0, 10);
        const hit = dailyMap.get(d);
        daily.push({ date: d, success: hit ? hit.success : 0, failed: hit ? hit.failed : 0 });
    }

    const pendingByProc = new Map(((pipeline && pipeline.pending_sent) || []).map((e) => [e._id, e.count]));
    const procNames = new Set([...(o.by_processor || []).map((p) => p._id), ...pendingByProc.keys()]);
    const by_processor = Array.from(procNames).map((name) => {
        const hit = (o.by_processor || []).find((p) => p._id === name) || {};
        return { name, success: hit.success || 0, failed: hit.failed || 0, pending: pendingByProc.get(name) || 0 };
    }).sort((a, b) => (b.success + b.failed + b.pending) - (a.success + a.failed + a.pending));

    const success = (o.by_member || []).reduce((s, m) => s + m.success, 0);
    const failed = (o.by_member || []).reduce((s, m) => s + m.failed, 0);

    return {
        period,
        by_status: byStatus,
        unassigned_ready: (((pipeline && pipeline.backlog) || []).find((b) => !b._id) || {}).count || 0,
        workload: ((pipeline && pipeline.backlog) || []).filter((b) => b._id).map((b) => ({ name: b._id, ready: b.count })).sort((a, b) => b.ready - a.ready),
        success,
        failed,
        success_rate: success + failed ? success / (success + failed) : null,
        amount: amountsByCurrency(o.amount),
        method: Object.fromEntries((o.method || []).map((m) => [m._id, m.count])),
        daily,
        by_processor,
        leaderboard: (o.by_member || []).map((m) => ({ name: m._id, success: m.success, failed: m.failed, bulk: m.bulk, individual: m.individual })),
    };
}

const EXPORT_HARD_CAP = 100000;

async function queryAll({ user, view, filters, sort, search, urgentOnly, statusTab, chargeableOnly }) {
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return [];
    const query = await buildMatch({ user, view, fileIds, filters, search, urgentOnly, statusTab, chargeableOnly });
    return ChargeRecord.find(query).sort(buildSort(sort)).limit(EXPORT_HARD_CAP).lean();
}

async function getByIds({ user, ids }) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return [];
    const valid = ids.filter((id) => mongoose.isValidObjectId(id));
    const parts = [{ _id: { $in: valid } }, { file_id: { $in: fileIds } }];
    const access = buildReadAccess(user);
    if (access) parts.push(access);
    const items = await ChargeRecord.find({ $and: parts }).sort({ created_at: -1 }).lean();
    await processorDb.attachStatuses(items);
    return items;
}

// ============================================================
//              Inline edits + workflow routing
// ============================================================
function userDisplayName(u) {
    if (!u) return '';
    return `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || '';
}

function todayUtcDateOnly() {
    return utcToday();
}

function actorInfo(actor) {
    if (!actor) return { id: null, name: 'System' };
    const name = `${actor.first_name || ''} ${actor.last_name || ''}`.trim() || actor.email || 'User';
    return { id: actor.id || actor._id || null, name };
}

const OUTCOME_STATUSES = () => [...SUCCESS_STATUSES, ...DECLINED_STATUSES];

/**
 * The $set (and $unset) for one record given a requested workflow update, plus
 * the audit entries it produces. `ctx.assignUser` is the resolved assignee;
 * `ctx.meta` carries charging details (processor, method, response, at).
 */
function computeUpdate(doc, updates, ctx, actor) {
    const set = {};
    const unset = {};
    const who = actorInfo(actor);
    const now = new Date();

    // ---- assignment (status is untouched: a Ready row stays Ready) ----
    if ('assigned_to' in updates) {
        if (!updates.assigned_to) {
            set.assigned_to = null;
            set.assignee = '';
        } else if (ctx.assignUser) {
            set.assigned_to = ctx.assignUser._id;
            set.assignee = userDisplayName(ctx.assignUser);
            set.assigned_at = now;
        }
    }

    // ---- status + charging stamps ----
    if ('status' in updates && updates.status) {
        const status = updates.status;
        set.status = status;
        const meta = ctx.meta || {};
        if (status === STATUS.SENT) {
            set.sent_to_processor_at = meta.at || now;
            set.sent_to_processor_by = who.id;
        }
        if (OUTCOME_STATUSES().includes(status)) {
            set.charged_at = meta.at || now;
            set.charged_by = who.id;
            set.charged_by_name = who.name;
            if (meta.method) set.charge_method = meta.method;
        } else {
            // Back to an open status: it is no longer a completed charge.
            unset.charged_at = '';
            unset.charged_by = '';
            unset.charged_by_name = '';
            unset.charge_method = '';
        }
        if (meta.processor) set.processor = meta.processor;
        if (meta.response !== undefined) set.processor_response = meta.response;
    }

    if ('notes' in updates) {
        const text = updates.notes == null ? '' : String(updates.notes);
        const existing = doc.notes ? String(doc.notes) : '';
        set.notes = updates.notes_append && existing && text ? `${existing}\n${text}` : text;
    }

    if ('action_date' in updates) set.action_date = updates.action_date;
    if ('status' in set && set.status !== doc.status && !('action_date' in updates)) set.action_date = todayUtcDateOnly();

    // ---- audit trail ----
    const history = [];
    if ('status' in set && set.status !== doc.status) {
        const meta = ctx.meta || {};
        const bits = [];
        if (meta.method === 'individual') bits.push('Charged individually');
        if (meta.method === 'bulk' && set.status !== STATUS.SENT) bits.push('From processor file');
        if (meta.processor) bits.push(meta.processor);
        if (meta.note) bits.push(meta.note);
        history.push({
            at: now, by: who.id, by_name: who.name, type: 'status',
            from: doc.status || '', to: set.status, auto: false, note: bits.join(' · '),
        });
    }
    if ('assigned_to' in set) {
        const before = doc.assigned_to ? String(doc.assigned_to) : '';
        const after = set.assigned_to ? String(set.assigned_to) : '';
        if (before !== after) {
            history.push({
                at: now, by: who.id, by_name: who.name, type: 'assignment',
                from: doc.assignee || 'Unassigned', to: (set.assignee && set.assignee.trim()) || 'Unassigned', auto: false,
            });
        }
    }
    // Drop unsets that a $set already covers.
    for (const k of Object.keys(unset)) if (k in set) delete unset[k];
    return { set, unset, history };
}

function toUpdateOp(set, unset, history) {
    const update = {};
    if (Object.keys(set).length) update.$set = set;
    if (unset && Object.keys(unset).length) update.$unset = unset;
    if (history && history.length) update.$push = { status_history: { $each: history } };
    return update;
}

function httpErr(status, message) {
    const e = new Error(message);
    e.statusCode = status;
    return e;
}

function normalizeRoutedUpdates(user, updates) {
    const req = {};
    for (const [key, rawVal] of Object.entries(updates || {})) {
        if (!ROUTED_FIELDS.has(key)) continue;
        if (key === 'status') {
            const val = normalizeStatus(rawVal);
            if (!val) continue;
            if (!STATUSES.includes(val)) throw httpErr(400, `Invalid status: "${val}"`);
            assertCanSetStatus(user, val);
            req.status = val;
        } else if (key === 'assigned_to') {
            if (!isAdmin(user)) throw httpErr(403, 'Only admins can assign transactions.');
            req.assigned_to = rawVal ? String(rawVal) : '';
        } else if (key === 'notes') {
            req.notes = rawVal == null ? '' : String(rawVal);
        } else if (key === 'action_date') {
            if (rawVal === '' || rawVal == null) req.action_date = null;
            else {
                const d = new Date(rawVal);
                if (Number.isNaN(d.getTime())) throw httpErr(400, `Invalid date: "${rawVal}"`);
                req.action_date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
            }
        }
    }
    return req;
}

async function resolveAssignee(id) {
    if (!id) return null;
    if (!mongoose.isValidObjectId(id)) throw httpErr(400, 'Assignee is not a valid active user');
    const u = await User.findById(id).select('first_name last_name email role status').lean();
    if (!u || u.status !== 'active') throw httpErr(400, 'Assignee is not a valid active user');
    return u;
}

// Records `user` may change, among `ids` (members: only their own).
async function loadWritable(user, ids, extra) {
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return [];
    const valid = (ids || []).filter((id) => mongoose.isValidObjectId(id));
    const parts = [{ _id: { $in: valid } }, { file_id: { $in: fileIds } }];
    const access = buildWriteAccess(user);
    if (access) parts.push(access);
    if (extra) parts.push(extra);
    return ChargeRecord.find({ $and: parts }).lean();
}

/**
 * Update one or more records with workflow routing.
 * `updates`: status, assigned_to (userId|''), notes (+ notes_mode 'append'), action_date.
 * `meta` (internal callers): { processor, method, response, at, note }.
 */
async function updateRecords({ user, ids, updates, meta, extraFilter }) {
    if (!Array.isArray(ids) || ids.length === 0) throw httpErr(400, 'No record ids provided');
    if (!updates || typeof updates !== 'object') throw httpErr(400, 'No updates provided');
    const req = normalizeRoutedUpdates(user, updates);
    if (Object.keys(req).length === 0) throw httpErr(400, 'No editable fields in update');
    if ('notes' in req && updates.notes_mode === 'append') req.notes_append = true;

    const ctx = { meta };
    if (req.assigned_to) ctx.assignUser = await resolveAssignee(req.assigned_to);

    const docs = await loadWritable(user, ids, extraFilter);
    if (docs.length === 0) return { matched: 0, modified: 0, items: [], skipped: ids.length };

    const notifs = notificationService.assignmentGroup(user);
    const ops = docs.map((doc) => {
        const { set, unset, history } = computeUpdate(doc, req, ctx, user);
        notifs.add(doc, set);
        return { updateOne: { filter: { _id: doc._id }, update: toUpdateOp(set, unset, history) } };
    });
    const res = await ChargeRecord.bulkWrite(ops, { ordered: false });
    await notifs.flush();

    const items = await ChargeRecord.find({ _id: { $in: docs.map((d) => d._id) } }).lean();
    return {
        matched: docs.length,
        modified: (res && res.modifiedCount) || 0,
        skipped: ids.length - docs.length,
        items,
    };
}

// ============================================================
//        General bulk update — edit any field via spreadsheet
// ============================================================
function sameValue(field, a, b) {
    const col = COLUMN_BY_FIELD.get(field);
    if (col && DATE_TYPES.has(col.type)) {
        const da = a ? new Date(a) : null;
        const db = b ? new Date(b) : null;
        if (!da && !db) return true;
        if (!da || !db) return false;
        return da.toISOString().slice(0, 10) === db.toISOString().slice(0, 10);
    }
    if (col && NUMERIC_TYPES.has(col.type)) return Number(a) === Number(b);
    return String(a == null ? '' : a) === String(b == null ? '' : b);
}

/**
 * Apply an edited spreadsheet back onto existing records, matched by
 * Reservation ID. Blank cells never wipe data. Status / Assignee / Status Date /
 * Notes route through the workflow engine; every other column is a direct
 * overwrite. Only open (non-terminal) records match first; a Reservation ID
 * that only exists as a finished charge still matches its latest record.
 */
async function bulkUpdateFromRows({ user, headers, rows }) {
    if (!Array.isArray(rows) || rows.length === 0) throw httpErr(400, 'No rows provided');
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) return { matched: 0, updated: 0, missing: [] };

    const master = resolveColumns(headers);
    const cols = headers.map((h, i) => {
        if (master[i]) return { kind: 'master', col: master[i] };
        const k = String(h).trim().toLowerCase();
        const sys = SYSTEM_COLUMNS.find((x) => x.header.toLowerCase() === k || (x.aliases || []).some((a) => a.toLowerCase() === k));
        return sys ? { kind: 'system', col: sys } : null;
    });
    const idIdx = cols.findIndex((c) => c && c.col.field === 'reservation_id');
    if (idIdx === -1) throw httpErr(400, 'The sheet needs a "Reservation ID" column.');

    const activeUsers = await User.find({ status: 'active' }).select('first_name last_name email role status').lean();
    const nameToUser = new Map();
    for (const u of activeUsers) {
        const nm = userDisplayName(u).toLowerCase();
        if (nm) nameToUser.set(nm, u);
        if (u.email) nameToUser.set(String(u.email).toLowerCase(), u);
    }

    const access = buildWriteAccess(user);
    let matched = 0;
    let updated = 0;
    const missing = [];
    const forbiddenIds = [];
    const ops = [];
    const notifs = notificationService.assignmentGroup(user);

    for (const raw of rows) {
        const resId = String(raw[idIdx] == null ? '' : raw[idIdx]).trim();
        if (!resId) continue;
        const docs = await ChargeRecord.find({ reservation_id: resId, file_id: { $in: fileIds } }).sort({ created_at: -1 }).lean();
        const doc = docs.find((d) => !TERMINAL_STATUSES.includes(d.status)) || docs[0];
        if (!doc) { missing.push(resId); continue; }
        if (access && String(doc.assigned_to || '') !== String(user.id)) { forbiddenIds.push(resId); continue; }
        matched++;

        const plainSet = {};
        const routed = {};
        cols.forEach((c, i) => {
            if (!c || i === idIdx) return;
            const cell = raw[i];
            if (cell === '' || cell == null) return;
            const { field } = c.col;
            if (field === 'status') {
                const s = normalizeStatus(cell);
                if (s && STATUSES.includes(s) && s !== doc.status) routed.status = s;
                return;
            }
            if (field === 'notes') {
                if (String(cell) !== (doc.notes || '')) routed.notes = String(cell);
                return;
            }
            if (field === 'action_date') {
                const d = parseDateCell(cell);
                if (d && !sameValue('review_collection_date', doc.action_date, d)) routed.action_date = d;
                return;
            }
            if (field === 'assignee') {
                if (!isAdmin(user)) return;
                const u = nameToUser.get(String(cell).trim().toLowerCase());
                if (u && String(u._id) !== String(doc.assigned_to || '')) routed.assigned_to = String(u._id);
                return;
            }
            if (c.kind !== 'master') return; // other system columns are read-only
            const v = coerce(c.col, cell);
            if (v === undefined) return;
            if (!sameValue(field, doc[field], v)) plainSet[field] = v;
        });

        const ctx = {};
        if (routed.assigned_to) ctx.assignUser = activeUsers.find((u) => String(u._id) === routed.assigned_to);
        const { set: routedSet, unset, history } = computeUpdate(doc, routed, ctx, user);
        const set = { ...plainSet, ...routedSet };
        if (Object.keys(set).length === 0) continue;
        ops.push({ updateOne: { filter: { _id: doc._id }, update: toUpdateOp(set, unset, history) } });
        notifs.add(doc, routedSet);
        updated++;
    }

    if (ops.length) await ChargeRecord.bulkWrite(ops, { ordered: false });
    await notifs.flush();
    return { matched, updated, missing, forbidden: forbiddenIds };
}

// ============================================================
//              Full single-record edit
// ============================================================
async function editRecordFull({ user, id, updates }) {
    if (!updates || typeof updates !== 'object') throw httpErr(400, 'No updates provided');
    const [doc] = await loadWritable(user, [id]);
    if (!doc) return { item: null, matched: 0 };

    const set = {};
    const unsetPlain = {};
    for (const field of plainFields()) {
        if (!(field in updates)) continue;
        const raw = updates[field];
        if (raw === '' || raw == null) {
            if (doc[field] != null && doc[field] !== '') unsetPlain[field] = '';
            continue;
        }
        const v = coerce(COLUMN_BY_FIELD.get(field), raw);
        if (v !== undefined && !sameValue(field, doc[field], v)) set[field] = v;
    }
    for (const f of REQUIRED_FIELDS) {
        if (f in unsetPlain) throw httpErr(400, `${COLUMN_BY_FIELD.get(f).label} can't be blank.`);
    }

    const routedIn = {};
    if ('status' in updates && normalizeStatus(updates.status) && normalizeStatus(updates.status) !== doc.status) routedIn.status = updates.status;
    if ('notes' in updates && String(updates.notes || '') !== (doc.notes || '')) routedIn.notes = updates.notes;
    if ('action_date' in updates) routedIn.action_date = updates.action_date;
    if ('assigned_to' in updates && String(updates.assigned_to || '') !== String(doc.assigned_to || '') && isAdmin(user)) {
        routedIn.assigned_to = updates.assigned_to;
    }
    const routed = normalizeRoutedUpdates(user, routedIn);
    if ('action_date' in routed && sameValue('review_collection_date', doc.action_date, routed.action_date)) delete routed.action_date;
    const ctx = {};
    if (routed.assigned_to) ctx.assignUser = await resolveAssignee(routed.assigned_to);
    const { set: routedSet, unset, history } = computeUpdate(doc, routed, ctx, user);
    Object.assign(set, routedSet);
    Object.assign(unset, unsetPlain);
    for (const k of Object.keys(unset)) if (k in set) delete unset[k];

    if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) return { item: doc, matched: 1 };
    await ChargeRecord.updateOne({ _id: doc._id }, toUpdateOp(set, unset, history));
    const notifs = notificationService.assignmentGroup(user);
    notifs.add(doc, routedSet);
    await notifs.flush();
    return { item: await ChargeRecord.findById(doc._id).lean(), matched: 1 };
}

// ============================================================
//              Create a single transaction manually
// ============================================================
async function getManualFile(user) {
    let mf = await UploadedFile.findOne({ source: 'manual' });
    if (!mf) {
        mf = await UploadedFile.create({
            original_name: 'Manual entries', s3_key: 'manual', s3_url: 'manual',
            uploaded_by: user.id, source: 'manual', status: 'processed', template_type: null,
        });
    }
    return mf;
}

async function createRecord({ user, data }) {
    if (!data || typeof data !== 'object') throw httpErr(400, 'No data provided');
    const doc = {};
    for (const col of MASTER_COLUMNS) {
        if (col.type === 'status') continue;
        const v = coerce(col, data[col.field]);
        if (v !== undefined) doc[col.field] = v;
    }
    const missing = REQUIRED_FIELDS.filter((f) => !doc[f]).map((f) => COLUMN_BY_FIELD.get(f).label);
    if (missing.length) throw httpErr(400, `Fill in ${missing.join(', ')}.`);

    const fileIds = await getAllFileIds();
    const open = await ChargeRecord.findOne({ reservation_id: doc.reservation_id, file_id: { $in: fileIds }, status: { $nin: TERMINAL_STATUSES } }).lean();
    if (open) throw httpErr(409, `Reservation "${doc.reservation_id}" is already open (${open.status}).`);

    const mf = await getManualFile(user);
    doc.file_id = mf._id;
    doc.file_name = 'Manual entries';
    doc.status = normalizeStatus(data.status) || STATUS.READY;
    if (!STATUSES.includes(doc.status)) doc.status = STATUS.READY;
    if (data.assigned_to && isAdmin(user)) {
        const u = await resolveAssignee(String(data.assigned_to));
        doc.assigned_to = u._id;
        doc.assignee = userDisplayName(u);
        doc.assigned_at = new Date();
    }
    if (data.notes != null) doc.notes = String(data.notes);
    doc.reported_date = new Date();
    doc.action_date = todayUtcDateOnly();
    const who = actorInfo(user);
    doc.status_history = [{ at: new Date(), by: who.id, by_name: who.name, type: 'created', from: '', to: doc.status, note: 'Added manually' }];
    const created = await ChargeRecord.create(doc);
    if (created.assigned_to) {
        const notifs = notificationService.assignmentGroup(user);
        notifs.add({ _id: created._id, reservation_id: created.reservation_id, property_name: created.property_name, assigned_to: null }, { assigned_to: created.assigned_to });
        await notifs.flush();
    }
    return { item: created.toObject() };
}

// ============================================================
//        Success → History: export, then archive
// ============================================================
/**
 * The Success transactions to export (selected ids, or everything the Success
 * view currently shows), stamped as archived so they move to History. Admins
 * only. Returns the rows as they were exported.
 */
// Views whose rows an admin can archive into History.
const ARCHIVABLE_VIEWS = { success: 'Success', declined: 'Declined' };

/** The rows an archive acts on: the ticked ids, else everything the filters show. */
async function archivableRows({ user, view, ids, filters, search, sort }) {
    if (!isAdmin(user)) throw httpErr(403, 'Only admins can send transactions to History.');
    if (!ARCHIVABLE_VIEWS[view]) throw httpErr(400, 'Only Success and Declined transactions can be archived.');
    const fileIds = await getAllFileIds();
    if (fileIds.length === 0) throw httpErr(400, `Nothing to send — no ${ARCHIVABLE_VIEWS[view]} transactions match.`);
    const query = Array.isArray(ids) && ids.length
        ? { $and: [{ _id: { $in: ids.filter((id) => mongoose.isValidObjectId(id)) } }, { file_id: { $in: fileIds } }, buildViewBase(user, view)] }
        : await buildMatch({ user, view, fileIds, filters, search });
    const rows = await ChargeRecord.find(query).sort(buildSort(sort)).limit(EXPORT_HARD_CAP).lean();
    if (!rows.length) throw httpErr(400, `Nothing to send — no ${ARCHIVABLE_VIEWS[view]} transactions match.`);
    return rows;
}

/** Move rows into History (archived_at), with an audit entry each. `set` adds fields. */
async function markArchived({ user, rows, note, set = {}, onProgress }) {
    const who = actorInfo(user);
    const now = new Date();
    const CHUNK = 250;
    let modified = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
        const res = await ChargeRecord.bulkWrite(rows.slice(i, i + CHUNK).map((r) => ({
            updateOne: {
                filter: { _id: r._id, archived_at: null },
                update: {
                    $set: { ...set, archived_at: now, archived_by: who.id, archived_by_name: who.name },
                    $push: { status_history: { at: now, by: who.id, by_name: who.name, type: 'status', from: r.status, to: 'History', note } },
                },
            },
        })), { ordered: false });
        modified += res.modifiedCount || 0;
        if (onProgress) onProgress(Math.min(i + CHUNK, rows.length), rows.length);
    }
    return modified;
}

// Success / Declined → History: the caller sends the export file, rows archive.
async function archiveRows({ user, view = 'success', ids, filters, search, sort }) {
    const rows = await archivableRows({ user, view, ids, filters, search, sort });
    const archived = await markArchived({ user, rows, note: 'Exported and sent to History' });
    return { rows, archived };
}

function archiveSuccess(args) {
    return archiveRows({ ...args, view: 'success' });
}

/**
 * Declined → Comms Utility → History. Comms must accept the batch before
 * anything is archived; if it fails, nothing changes here.
 */
async function sendDeclinedToComms({ user, ids, filters, search, sort, rows: given, onStage = () => {}, onProgress }) {
    const commsService = require('./commsService');
    const rows = given || await archivableRows({ user, view: 'declined', ids, filters, search, sort });
    const receipt = await commsService.sendTransactions({ rows, user, onStage });
    onStage('archive', receipt);
    const who = actorInfo(user);
    const archived = await markArchived({
        user,
        rows,
        onProgress,
        note: `Sent to Comms Utility (${receipt.batch_name}) and archived`,
        set: {
            sent_to_comms_at: receipt.sent_at,
            sent_to_comms_by_name: who.name,
            comms_batch_id: receipt.batch_id ? String(receipt.batch_id) : null,
            comms_batch_name: receipt.batch_name,
        },
    });
    return { ...receipt, sent: rows.length, archived };
}

module.exports = {
    ROLES,
    VIEW_ACCESS,
    isAdmin,
    queryData,
    queryAll,
    getByIds,
    distinctValues,
    getStats,
    getAnalytics,
    updateRecords,
    bulkUpdateFromRows,
    editRecordFull,
    createRecord,
    // Shared with the charging service.
    getAllFileIds,
    buildMatch,
    buildWriteAccess,
    computeUpdate,
    toUpdateOp,
    loadWritable,
    actorInfo,
    userDisplayName,
    todayUtcDateOnly,
    toObjectId,
    httpErr,
    escapeRegex,
    URGENT_DAYS,
    filterKinds,
    archiveSuccess,
    archiveRows,
    archivableRows,
    sendDeclinedToComms,
};
