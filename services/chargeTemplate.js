const XLSX = require('xlsx');

// ============================================================================
// The Charge Utility master template.
//
// One catalogue drives everything that touches a column: the ChargeRecord
// schema, batch upload parsing + validation, the master export, the bulk-edit
// spreadsheet and the child-template (processor) mapping UI.
//
// TEMPLATE_LAYOUT is the template exactly as published ("NEW MASTER TEMPALTE
// UPDATE WITH EXAMPLES.xlsx"): every header in order, including the blank
// spacer columns and the seven repeated "Transaction" groups. Repeated headers
// ("Auth Date" ×7) are told apart by `occurrence` — the nth one in the sheet.
// Older 60-column batches still parse: matching is by header, not position.
//
// Admins can add their own columns from Settings (custom fields); they are
// appended to the catalogue at runtime by applyCustomFields().
// ============================================================================

// Field types. Built-ins use the same list; custom fields pick from it.
const FIELD_TYPES = Object.freeze([
    { id: 'text', label: 'Text', filter: 'text' },
    { id: 'longtext', label: 'Long text', filter: 'text' },
    { id: 'code', label: 'ID / code (keeps leading zeros)', filter: 'text' },
    { id: 'number', label: 'Number', filter: 'number' },
    { id: 'integer', label: 'Whole number', filter: 'number' },
    { id: 'currency', label: 'Amount (money)', filter: 'number' },
    { id: 'percent', label: 'Percentage', filter: 'number' },
    { id: 'date', label: 'Date', filter: 'date' },
    { id: 'datetime', label: 'Date & time', filter: 'date' },
    { id: 'datetext', label: 'Date or text (e.g. "N/A")', filter: 'text' },
    { id: 'email', label: 'Email', filter: 'text' },
    { id: 'phone', label: 'Phone', filter: 'text' },
    { id: 'url', label: 'URL / website', filter: 'text' },
    { id: 'boolean', label: 'Yes / No', filter: 'enum' },
    { id: 'card', label: 'Card number', filter: 'text' },
    { id: 'expiry', label: 'Card expiry (MM/YYYY)', filter: 'text' },
    { id: 'status', label: 'Processing status', filter: 'enum', internal: true },
]);
const FIELD_TYPE_IDS = new Set(FIELD_TYPES.map((t) => t.id));
const NUMERIC_TYPES = new Set(['number', 'integer', 'currency', 'percent']);
const DATE_TYPES = new Set(['date', 'datetime']);

const c = (header, field, label, type = 'text', extra = {}) => ({ header, field, label: label || header, type, ...extra });

// Five columns per charge attempt, seven attempts.
const TRANSACTION_COLUMNS = [];
for (let n = 1; n <= 7; n++) {
    TRANSACTION_COLUMNS.push(
        c('Auth Date', `txn${n}_auth_date`, `Txn ${n} Auth Date`, 'datetext', { occurrence: n, group: `Transaction ${n}` }),
        c('Posted Date', `txn${n}_posted_date`, `Txn ${n} Posted Date`, 'datetext', { occurrence: n, group: `Transaction ${n}` }),
        c('Auth Code', `txn${n}_auth_code`, `Txn ${n} Auth Code`, 'code', { occurrence: n, group: `Transaction ${n}` }),
        c('Amount', `txn${n}_amount`, `Txn ${n} Amount`, 'text', { occurrence: n, group: `Transaction ${n}` }),
        c('Status / Decline Reason', `txn${n}_status`, `Txn ${n} Status / Decline Reason`, 'text', { occurrence: n, group: `Transaction ${n}` }),
    );
}

// The template, in order. `null` = a blank spacer column.
const BUILTIN_LAYOUT = Object.freeze([
    c('SOURCE', 'source', 'Source'),
    c('OTA', 'ota'),
    c('OTA Posting Type', 'ota_posting_type'),
    c('OTA ID', 'ota_id', 'OTA ID', 'code', { required: true }),
    c('Portfolio', 'portfolio'),
    c('Sub Portfolio', 'sub_portfolio', null, 'text', { aliases: ['Subportfolio'] }),
    c('Property Name', 'property_name', 'Property', 'text', { aliases: ['Hotel Name'] }),
    c('DESCRIPTOR', 'descriptor', 'Descriptor'),
    c('KURV PAY', 'kurv_pay_status', 'Kurv Pay (file)'),
    c('STRIPE', 'stripe_status', 'Stripe (file)'),
    c('AIRWALLEX', 'airwallex_status', 'Airwallex (file)'),
    c('ADYEN', 'adyen_status', 'Adyen (file)'),
    c('Reservation ID', 'reservation_id', 'Reservation ID', 'code', { required: true, aliases: ['ReservationID'] }),
    c('PROCESSING STATUS', 'status', 'Processing Status', 'status', { aliases: ['Processing Status'] }),
    c('Hotel Confirmation Code / Confirmation Number', 'hotel_confirmation_code', 'Hotel Confirmation Code', 'code', { aliases: ['Hotel Confirmation Code', 'Confirmation Number'] }),
    c('Guest name', 'guest_name', 'Guest', 'text', { aliases: ['Guest', 'Name'] }),
    c('Check In', 'check_in', null, 'date'),
    c('Check Out', 'check_out', null, 'date'),
    c('Charge Before', 'charge_before', null, 'date'),
    c('Currency', 'currency'),
    c('Booking Amount', 'booking_amount', null, 'currency'),
    c('Amount to Charge', 'amount_to_charge', null, 'currency'),
    c('Card Number', 'card_number', null, 'card', { required: true }),
    c('Expiry date', 'card_expiry', 'Expiry', 'expiry', { required: true, aliases: ['Expiry', 'Card Expiry'] }),
    c('CVV', 'cvv', 'CVV', 'card', { required: true }),
    c('Activity Rows', 'activity_rows', null, 'integer'),
    c('Posted Charges', 'posted_charges', null, 'currency'),
    c('Posted Refunds', 'posted_refunds', null, 'currency'),
    c('Net Collected', 'net_collected', null, 'currency'),
    c('Implied Card Limit', 'implied_card_limit', null, 'currency'),
    c('Still Owed', 'still_owed', null, 'currency'),
    c('Safe To Charge Now', 'safe_to_charge', null, 'currency'),
    c('Phantom Balance', 'phantom_balance', null, 'currency'),
    c('Owed But Not On Card', 'owed_not_on_card', null, 'currency'),
    c('Verdict', 'verdict'),
    c('Card Status / Charge Status', 'card_status', 'Card / Charge Status', 'text', { aliases: ['Card Status'] }),
    c('Reservation Status', 'reservation_status'),
    c('VNP_Final Amount to Charge or to work on', 'vnp_final_amount', 'VNP Final Amount', 'currency'),
    c('VNP_Remarks', 'vnp_remarks', 'VNP Remarks', 'longtext'),
    c('VNP_Assigned To', 'vnp_assigned_to', 'VNP Assigned To (file)'),
    null,
    c('Stay Days', 'stay_days', null, 'integer'),
    c('Collection Period', 'collection_period', null, 'integer'),
    c('Status', 'comms_status', 'Comms Status'),
    c('Assignee', 'comms_assignee', 'Comms Assignee'),
    c('Category', 'comms_category', 'Comms Category'),
    c('Date', 'comms_date', 'Comms Date', 'datetext'),
    c('Notes', 'notes', 'Notes', 'longtext'),
    c('Processor (DBMS Based on OTA)', 'processor', 'Processor', 'text', { aliases: ['Processor'] }),
    c('Case Contact (From DBMS)', 'case_contact', 'Case Contact'),
    c('Expedia Market Manager', 'market_manager'),
    c('LOGIN', 'login', 'Login'),
    c('PASSWORD', 'password', 'Password'),
    c('Domain', 'domain'),
    null,
    c('MID/Location', 'mid_location', 'MID / Location'),
    c('batchID=', 'cs_batch_id', 'CyberSource batchID'),
    c('recordCount=', 'cs_record_count', 'CyberSource recordCount'),
    c('statusEmail=', 'cs_status_email', 'CyberSource statusEmail', 'email'),
    c('targetAPIVersion=1.191', 'cs_target_api_version', 'CyberSource targetAPIVersion'),
    c('Billing Last Name', 'billing_last_name'),
    c('Transaction Type', 'transaction_type'),
    c('Order ID', 'order_id', 'Order ID', 'code'),
    c('billTo_email', 'bill_to_email', 'Bill-to Email', 'email'),
    c('Website', 'website', null, 'url'),
    c('OTA Billing Name*', 'ota_billing_name', 'OTA Billing Name', 'text', { aliases: ['OTA Billing Name'] }),
    c('Hotel Street', 'hotel_street'),
    c('Billing Address 1', 'billing_address_1'),
    c('Billing Address 2', 'billing_address_2'),
    c('Hotel City', 'hotel_city'),
    c('State*', 'state', 'State', 'text', { aliases: ['State'] }),
    c('Hotel Post Code', 'hotel_post_code', null, 'code'),
    c('Hotel Country', 'hotel_country'),
    c('card_expirationYear', 'card_expiration_year', 'Card Expiration Year', 'code'),
    c('card_cvIndicator', 'card_cv_indicator', 'Card CV Indicator', 'code'),
    c('ccAuthService_commerceIndicator', 'commerce_indicator', 'Commerce Indicator'),
    c('comments', 'comments', 'Comments', 'longtext'),
    c('merchantDefinedData_field1', 'merchant_defined_1', 'Merchant Defined 1'),
    c('merchantDefinedData_field2', 'merchant_defined_2', 'Merchant Defined 2'),
    c('merchantDefinedData_field3', 'merchant_defined_3', 'Merchant Defined 3'),
    c('merchantDefinedData_field4', 'merchant_defined_4', 'Merchant Defined 4'),
    c('shipTo_firstName', 'ship_to_first_name', 'Ship-to First Name'),
    c('shipTo_lastName', 'ship_to_last_name', 'Ship-to Last Name'),
    c('shipTo_street1', 'ship_to_street1', 'Ship-to Street 1'),
    c('shipTo_street2', 'ship_to_street2', 'Ship-to Street 2'),
    c('shipTo_city', 'ship_to_city', 'Ship-to City'),
    c('shipTo_state', 'ship_to_state', 'Ship-to State'),
    c('shipTo_country', 'ship_to_country', 'Ship-to Country'),
    c('shipTo_postalCode', 'ship_to_postal_code', 'Ship-to Postal Code', 'code'),
    c('VNP Work ID (Leave Blank)', 'vnp_work_id', 'VNP Work ID', 'code'),
    c('Charge Status (Leave Blank)', 'processor_charge_status', 'Charge Status (processor)'),
    c('Room Type', 'room_type'),
    c('Shopper Information', 'shopper_information', null, 'longtext'),
    null,
    c('Review Collection Date', 'review_collection_date', null, 'date'),
    c('Due to Property', 'due_to_property'),
    c('Due to VNP/Invoice', 'due_to_vnp', 'Due to VNP / Invoice'),
    c('Reporting Contact (From DBMS)', 'reporting_contact', 'Reporting Contact'),
    c('Batch', 'batch_label', 'Batch (file)'),
    c('Over 160', 'over_160'),
    c('Number of days since chargeback date', 'days_since_chargeback', 'Days Since Chargeback', 'integer', { match: 'prefix', templateHeader: 'Number of days since chargeback date ( Today: Nov 11, 2026)' }),
    c('QP Username (From DBMS)', 'qp_username', 'QP Username', 'code'),
    c('Calculated Amount to Charge', 'calculated_amount', 'Calculated Amount', 'currency'),
    c('Amount Match', 'amount_match'),
    c('Transaction Count', 'transaction_count', null, 'integer'),
    c('Booked Date', 'booked_date', null, 'date'),
    c('Red Flags', 'red_flags', null, 'longtext'),
    c('Times Declined At This Amount', 'times_declined', 'Times Declined', 'integer'),
    c('Recommended Action', 'recommended_action', null, 'longtext'),
    null,
    c('Card Activity', 'card_activity', null, 'longtext'),
    ...TRANSACTION_COLUMNS,
]);

const BUILTIN_COLUMNS = Object.freeze(BUILTIN_LAYOUT.filter(Boolean).map((col) => Object.freeze(col)));

// Live lists (built-ins + custom fields). Mutated in place so every importer
// sees custom fields as soon as they are added.
const MASTER_COLUMNS = BUILTIN_COLUMNS.slice();
const TEMPLATE_LAYOUT = BUILTIN_LAYOUT.slice();
const COLUMN_BY_FIELD = new Map();
const REQUIRED_FIELDS = Object.freeze(BUILTIN_COLUMNS.filter((col) => col.required).map((col) => col.field));

// Fields the app owns (or system) — a custom field may not take these names.
const RESERVED_FIELDS = new Set([
    '_id', 'id', 'file_id', 'file_name', 'row_number', 'reported_date', 'assignee', 'assigned_to', 'assigned_at',
    'action_date', 'sent_to_processor_at', 'sent_to_processor_by', 'charged_at', 'charged_by', 'charged_by_name',
    'charge_method', 'processor_response', 'extra', 'attachments', 'status_history', 'archived_at', 'archived_by',
    'archived_by_name', 'sent_to_comms_at', 'sent_to_comms_by_name', 'comms_batch_id', 'comms_batch_name', 'created_at', 'updated_at', 'flag', 'proc_status', 'active_processors', '__v',
]);

// System columns appended to exports / the bulk-edit sheet (not in the upload
// template — the app owns them).
const SYSTEM_COLUMNS = Object.freeze([
    { header: 'Charge Assignee', field: 'assignee', label: 'Charge Assignee', type: 'text', system: true, aliases: ['Assigned To'] },
    { header: 'Status Date', field: 'action_date', label: 'Status Date', type: 'date', system: true },
    { header: 'Sent to Processor At', field: 'sent_to_processor_at', label: 'Sent to Processor At', type: 'datetime', system: true },
    { header: 'Charged At', field: 'charged_at', label: 'Charged At', type: 'datetime', system: true },
    { header: 'Charged By', field: 'charged_by_name', label: 'Charged By', type: 'text', system: true },
    { header: 'Charge Method', field: 'charge_method', label: 'Charge Method', type: 'text', system: true },
    { header: 'Processor Response', field: 'processor_response', label: 'Processor Response', type: 'text', system: true },
    { header: 'Uploaded Batch', field: 'file_name', label: 'Uploaded Batch', type: 'text', system: true },
]);

// ===== Statuses =====
const STATUS = Object.freeze({
    READY: 'Ready to Charge',
    SENT: 'Sent to Processor',
    SUCCESS: 'Success',
    DECLINED: 'Declined',
    FAILED: 'Failed',
});

const BUILTIN_STATUSES = Object.freeze([STATUS.READY, STATUS.SENT, STATUS.SUCCESS, STATUS.DECLINED, STATUS.FAILED]);
// Live lists: custom statuses from Settings are merged in by applyCustomStatuses().
const STATUSES = BUILTIN_STATUSES.slice();
// Charging Backlog = unassigned + in one of these.
const QUEUE_STATUSES = Object.freeze([STATUS.READY]);
// "Success" results (shown on the Success page until archived to History).
const BUILTIN_SUCCESS_STATUSES = Object.freeze([STATUS.SUCCESS]);
const BUILTIN_DECLINED_STATUSES = Object.freeze([STATUS.DECLINED, STATUS.FAILED]);
const SUCCESS_STATUSES = BUILTIN_SUCCESS_STATUSES.slice();
const DECLINED_STATUSES = BUILTIN_DECLINED_STATUSES.slice();
const TERMINAL_STATUSES = [...SUCCESS_STATUSES, ...DECLINED_STATUSES];
// Outcomes that count as a charge attempt (dashboard success rate).
const OUTCOME_SUCCESS = Object.freeze([STATUS.SUCCESS]);
const OUTCOME_FAIL = Object.freeze([STATUS.DECLINED, STATUS.FAILED]);

const STATUS_BY_LOWER = new Map();
function rebuildStatusLookup() {
    STATUS_BY_LOWER.clear();
    for (const s of STATUSES) STATUS_BY_LOWER.set(s.toLowerCase(), s);
    STATUS_BY_LOWER.set('ready', STATUS.READY);
    STATUS_BY_LOWER.set('ready for charging', STATUS.READY);
    STATUS_BY_LOWER.set('sent for charging', STATUS.SENT);
    STATUS_BY_LOWER.set('sent to processor', STATUS.SENT);
    STATUS_BY_LOWER.set('decline', STATUS.DECLINED);
    STATUS_BY_LOWER.set('fail', STATUS.FAILED);
    STATUS_BY_LOWER.set('successful', STATUS.SUCCESS);
}
rebuildStatusLookup();

function normalizeStatus(raw) {
    if (raw == null) return '';
    const s = String(raw).trim().replace(/\s+/g, ' ');
    if (!s) return '';
    return STATUS_BY_LOWER.get(s.toLowerCase()) || s;
}

function replaceContents(arr, items) {
    arr.length = 0;
    arr.push(...items);
}

// customs: [{ name, destination: 'active' | 'success' | 'declined' }]
// ('history' was the old name for 'success' and is still accepted.)
function applyCustomStatuses(customs) {
    const list = (customs || []).filter((x) => x && x.name && !BUILTIN_STATUSES.includes(x.name));
    const dest = (x) => (x.destination === 'history' ? 'success' : x.destination);
    replaceContents(STATUSES, [...BUILTIN_STATUSES, ...list.map((x) => x.name)]);
    replaceContents(SUCCESS_STATUSES, [...BUILTIN_SUCCESS_STATUSES, ...list.filter((x) => dest(x) === 'success').map((x) => x.name)]);
    replaceContents(DECLINED_STATUSES, [...BUILTIN_DECLINED_STATUSES, ...list.filter((x) => dest(x) === 'declined').map((x) => x.name)]);
    replaceContents(TERMINAL_STATUSES, [...SUCCESS_STATUSES, ...DECLINED_STATUSES]);
    rebuildStatusLookup();
}

// ===== Header matching =====
function normalizeHeader(h) {
    return String(h == null ? '' : h).replace(/\s+/g, ' ').trim();
}
function headerKey(h) {
    return normalizeHeader(h).toLowerCase();
}

// header key → [columns] (several when a header repeats, e.g. "Auth Date").
const HEADER_INDEX = new Map();
let PREFIX_COLUMNS = [];

function rebuildIndexes() {
    COLUMN_BY_FIELD.clear();
    HEADER_INDEX.clear();
    const add = (key, col) => {
        if (!key) return;
        const list = HEADER_INDEX.get(key) || [];
        if (!list.includes(col)) list.push(col);
        HEADER_INDEX.set(key, list);
    };
    for (const col of MASTER_COLUMNS) {
        COLUMN_BY_FIELD.set(col.field, col);
        add(headerKey(col.header), col);
    }
    // Aliases never shadow a real header.
    for (const col of MASTER_COLUMNS) {
        for (const a of col.aliases || []) if (!HEADER_INDEX.has(headerKey(a))) add(headerKey(a), col);
    }
    PREFIX_COLUMNS = MASTER_COLUMNS.filter((col) => col.match === 'prefix');
}

// Merge custom fields ([{ header, field, label, type }]) into the live lists.
function applyCustomFields(fields) {
    const list = (fields || [])
        .filter((f) => f && f.field && f.header && !BUILTIN_COLUMNS.some((b) => b.field === f.field))
        .map((f) => Object.freeze({ header: f.header, field: f.field, label: f.label || f.header, type: FIELD_TYPE_IDS.has(f.type) ? f.type : 'text', custom: true }));
    replaceContents(MASTER_COLUMNS, [...BUILTIN_COLUMNS, ...list]);
    replaceContents(TEMPLATE_LAYOUT, [...BUILTIN_LAYOUT, ...list]);
    rebuildIndexes();
}
rebuildIndexes();

// The header row of the downloadable template (blank spacers kept).
function templateHeaders() {
    return TEMPLATE_LAYOUT.map((col) => (col ? (col.templateHeader || col.header) : ''));
}

// The master column one header belongs to (first occurrence), or null.
function columnForHeader(header, occurrence = 1) {
    const key = headerKey(header);
    if (!key) return null;
    const list = HEADER_INDEX.get(key);
    if (list && list.length) {
        if (list.length === 1) return list[0];
        return list.find((col) => (col.occurrence || 1) === occurrence) || null;
    }
    return PREFIX_COLUMNS.find((col) => key.startsWith(headerKey(col.header))) || null;
}

// Column per header for a whole header row: the nth "Auth Date" maps to
// Transaction n's Auth Date. A header that repeats but has only one column
// maps on its first appearance only.
function resolveColumns(headers) {
    const seen = new Map();
    const used = new Set();
    return headers.map((h) => {
        const key = headerKey(h);
        if (!key) return null;
        const n = (seen.get(key) || 0) + 1;
        seen.set(key, n);
        const col = columnForHeader(h, n);
        if (!col || used.has(col.field)) return null;
        used.add(col.field);
        return col;
    });
}

// ===== Value coercion (same rules as the comms console) =====
function parseAmount(raw) {
    if (raw === null || raw === undefined || raw === '') return undefined;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
    const cleaned = String(raw).replace(/[^0-9.\-]/g, '');
    if (!cleaned || cleaned === '-' || cleaned === '.') return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
}

function excelSerialToDate(n) {
    const ms = Math.round((n - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// Card number / CVV → clean text. Numeric cells become full digits (no
// scientific notation); text keeps leading zeros.
function toCardText(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    if (typeof raw === 'number') {
        if (Number.isInteger(raw)) return raw.toLocaleString('fullwide', { useGrouping: false });
        return String(raw);
    }
    return String(raw).trim();
}

function mmYYYY(month, year) {
    return `${String(month).padStart(2, '0')}/${year}`;
}

// Card expiry → canonical "MM/YYYY". Handles Excel date serials, MM/YY,
// YYYY-MM (the master file's own format), MMYY and full date strings.
function toCardExpiryText(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return mmYYYY(raw.getUTCMonth() + 1, raw.getUTCFullYear());
    if (typeof raw === 'number') {
        if (raw > 20000) {
            const d = excelSerialToDate(raw);
            if (d) return mmYYYY(d.getUTCMonth() + 1, d.getUTCFullYear());
        }
        raw = String(raw);
    }
    const s = String(raw).trim();
    if (!s) return '';
    let m = s.match(/^(\d{1,2})\s*[/\-.]\s*(\d{4})$/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return mmYYYY(m[1], m[2]);
    m = s.match(/^(\d{1,2})\s*[/\-.]\s*(\d{2})$/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return mmYYYY(m[1], `20${m[2]}`);
    m = s.match(/^(\d{4})\s*[/\-.]\s*(\d{1,2})$/);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return mmYYYY(m[2], m[1]);
    if (/^\d{4}$/.test(s)) {
        const mo = Number(s.slice(0, 2));
        if (mo >= 1 && mo <= 12) return mmYYYY(mo, `20${s.slice(2)}`);
    }
    if (/^\d{3}$/.test(s)) return mmYYYY(s[0], `20${s.slice(1)}`);
    if (/^\d+$/.test(s)) {
        const n = Number(s);
        if (n >= 10000 && n <= 80000) {
            const d = excelSerialToDate(n);
            if (d) return mmYYYY(d.getUTCMonth() + 1, d.getUTCFullYear());
        }
        return s;
    }
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        if (y >= 1900 && y <= 2100) return mmYYYY(d.getUTCMonth() + 1, y);
    }
    return s;
}

// "MM/YYYY" → the format a processor wants.
function formatExpiry(value, format) {
    const canon = toCardExpiryText(value);
    const m = canon.match(/^(\d{2})\/(\d{4})$/);
    if (!m) return canon;
    const [, mm, yyyy] = m;
    switch (format) {
        case 'MM/YY': return `${mm}/${yyyy.slice(2)}`;
        case 'MMYY': return `${mm}${yyyy.slice(2)}`;
        case 'YYYY-MM': return `${yyyy}-${mm}`;
        case 'MM-YYYY': return `${mm}-${yyyy}`;
        default: return `${mm}/${yyyy}`;
    }
}

function buildUtcDateOnly(year, month, day) {
    if (!year || !month || !day) return null;
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
    return d;
}

function parseDateCell(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return new Date(Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()));
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) return excelSerialToDate(raw);
    const s = String(raw).trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return buildUtcDateOnly(Number(m[1]), Number(m[2]), Number(m[3]));
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) {
        let yr = Number(m[3]);
        if (yr < 100) yr += 2000;
        return buildUtcDateOnly(yr, Number(m[1]), Number(m[2]));
    }
    if (/^\d+(\.\d+)?$/.test(s)) {
        const n = Number(s);
        if (n > 20000 && n < 80000) return excelSerialToDate(n);
    }
    const d = new Date(s);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1900 && d.getUTCFullYear() <= 2100) {
        return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
    return null;
}

function formatDate(value, format) {
    if (!value) return '';
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    switch (format) {
        case 'YYYY-MM-DD': return `${yyyy}-${mm}-${dd}`;
        case 'DD/MM/YYYY': return `${dd}/${mm}/${yyyy}`;
        default: return `${mm}/${dd}/${yyyy}`;
    }
}

function formatDateTime(value) {
    if (!value) return '';
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return `${formatDate(d)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

function parseDateTimeCell(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        const d = new Date(Math.round((raw - 25569) * 86400 * 1000));
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(String(raw).trim());
    return Number.isNaN(d.getTime()) ? parseDateCell(raw) : d;
}

function parseBoolean(raw) {
    if (raw === true || raw === false) return raw;
    const s = String(raw).trim().toLowerCase();
    if (['yes', 'y', 'true', '1', 'x', '✓'].includes(s)) return true;
    if (['no', 'n', 'false', '0'].includes(s)) return false;
    return undefined;
}

// Coerce one cell to the column's stored type. `undefined` = leave unset.
function coerce(col, raw) {
    if (raw === undefined || raw === null || raw === '') return undefined;
    switch (col.type) {
        case 'number':
        case 'currency':
            return parseAmount(raw);
        case 'integer': {
            const n = parseAmount(raw);
            return n === undefined ? undefined : Math.round(n);
        }
        case 'percent': {
            if (typeof raw === 'number') return raw;
            const n = parseAmount(String(raw).replace('%', ''));
            return n;
        }
        case 'date': return parseDateCell(raw) || undefined;
        case 'datetime': return parseDateTimeCell(raw) || undefined;
        case 'datetext': {
            // Excel dates become MM/DD/YYYY; anything else ("N/A") is kept as typed.
            if (typeof raw === 'number' && raw > 20000 && raw < 80000) return formatDate(parseDateCell(raw));
            const s = String(raw).trim();
            return s === '' ? undefined : s;
        }
        case 'boolean': return parseBoolean(raw);
        case 'card':
        case 'code': return toCardText(raw) || undefined;
        case 'expiry': return toCardExpiryText(raw) || undefined;
        case 'status': return normalizeStatus(raw) || undefined;
        case 'email': {
            const s = String(raw).trim().toLowerCase();
            return s === '' ? undefined : s;
        }
        default: {
            const s = typeof raw === 'number' ? toCardText(raw) : String(raw).trim();
            return s === '' ? undefined : s;
        }
    }
}

// ===== Workbook reading =====
const HEADER_ANCHORS = ['reservation id', 'ota id', 'card number', 'cvv', 'expiry date', 'property name'];

function readWorkbook(buffer) {
    // Raw serials (cellDates:false): our own converters avoid timezone drift.
    return XLSX.read(buffer, { type: 'buffer', cellDates: false, cellNF: false });
}

function findHeaderRowIndex(aoa) {
    const limit = Math.min(aoa.length, 10);
    let best = { idx: 0, hits: 0 };
    for (let i = 0; i < limit; i++) {
        const keys = new Set((aoa[i] || []).map(headerKey));
        const hits = HEADER_ANCHORS.filter((a) => keys.has(a)).length;
        if (hits > best.hits) best = { idx: i, hits };
    }
    return best.idx;
}

/**
 * Read the first sheet: { headers, columns (master column per header|null),
 * dataRows (arrays), rowNumbers, headerRowIndex }.
 */
function readSheet(buffer) {
    const wb = readWorkbook(buffer);
    const name = wb.SheetNames[0];
    if (!name) throw new Error('Workbook has no sheets');
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true, blankrows: false });
    const headerRowIndex = findHeaderRowIndex(aoa);
    const headers = (aoa[headerRowIndex] || []).map(normalizeHeader);
    const columns = resolveColumns(headers);
    const dataRows = [];
    const rowNumbers = [];
    for (let i = headerRowIndex + 1; i < aoa.length; i++) {
        const raw = aoa[i] || [];
        if (!raw.some((v) => v !== '' && v !== null && v !== undefined)) continue;
        dataRows.push(raw);
        rowNumbers.push(i + 1);
    }
    return { headers, columns, dataRows, rowNumbers, headerRowIndex, sheetName: name };
}

/**
 * Validate an uploaded master batch. Never throws. A batch is accepted when
 * every required column exists and no row leaves one of them blank — every
 * other column may be missing or empty.
 * Returns { valid, missingHeaders, blankRows: [{ row, reservation_id, fields }], rows, error }.
 */
function validateBuffer(buffer) {
    let sheet;
    try {
        sheet = readSheet(buffer);
    } catch (e) {
        return { valid: false, error: 'Could not read this file as an Excel workbook.', missingHeaders: [], blankRows: [] };
    }
    const present = new Set(sheet.columns.filter(Boolean).map((c) => c.field));
    const missingHeaders = REQUIRED_FIELDS.filter((f) => !present.has(f)).map((f) => COLUMN_BY_FIELD.get(f).header);
    if (missingHeaders.length) {
        return { valid: false, missingHeaders, blankRows: [], rows: sheet.dataRows.length };
    }
    const blankRows = [];
    const idxOf = (field) => sheet.columns.findIndex((col) => col && col.field === field);
    const resIdx = idxOf('reservation_id');
    sheet.dataRows.forEach((raw, k) => {
        const missing = [];
        for (const field of REQUIRED_FIELDS) {
            const v = raw[idxOf(field)];
            if (v === undefined || v === null || String(v).trim() === '') missing.push(COLUMN_BY_FIELD.get(field).label);
        }
        if (missing.length) blankRows.push({ row: sheet.rowNumbers[k], reservation_id: toCardText(raw[resIdx]), fields: missing });
    });
    if (!sheet.dataRows.length) {
        return { valid: false, error: 'The file has headers but no rows.', missingHeaders: [], blankRows: [], rows: 0 };
    }
    return { valid: blankRows.length === 0, missingHeaders: [], blankRows, rows: sheet.dataRows.length };
}

/**
 * Map one data row (array, aligned with sheet.headers) to a ChargeRecord doc.
 * Unknown headers land in `extra` so nothing in the file is lost. A blank
 * processing status becomes "Ready to Charge".
 */
function mapRowToDocument(raw, sheet) {
    const doc = {};
    const extra = {};
    sheet.headers.forEach((header, c) => {
        if (!header) return;
        const val = raw[c];
        const col = sheet.columns[c];
        if (!col) {
            if (val !== '' && val !== null && val !== undefined) extra[header] = typeof val === 'number' ? val : String(val).trim();
            return;
        }
        if (col.field in doc) return; // first matching column wins
        const v = coerce(col, val);
        if (v !== undefined) doc[col.field] = v;
    });
    if (!doc.status) doc.status = STATUS.READY;
    if (Object.keys(extra).length) doc.extra = extra;
    return doc;
}

module.exports = {
    FIELD_TYPES,
    FIELD_TYPE_IDS,
    NUMERIC_TYPES,
    DATE_TYPES,
    BUILTIN_COLUMNS,
    MASTER_COLUMNS,
    TEMPLATE_LAYOUT,
    RESERVED_FIELDS,
    templateHeaders,
    applyCustomFields,
    resolveColumns,
    SYSTEM_COLUMNS,
    COLUMN_BY_FIELD,
    REQUIRED_FIELDS,
    STATUS,
    STATUSES,
    BUILTIN_STATUSES,
    QUEUE_STATUSES,
    SUCCESS_STATUSES,
    DECLINED_STATUSES,
    TERMINAL_STATUSES,
    OUTCOME_SUCCESS,
    OUTCOME_FAIL,
    normalizeStatus,
    applyCustomStatuses,
    normalizeHeader,
    headerKey,
    columnForHeader,
    parseAmount,
    parseDateCell,
    toCardText,
    toCardExpiryText,
    formatExpiry,
    formatDate,
    formatDateTime,
    coerce,
    readWorkbook,
    readSheet,
    validateBuffer,
    mapRowToDocument,
};
