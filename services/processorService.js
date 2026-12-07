const XLSX = require('xlsx');
const Processor = require('../models/Processor');
const {
    MASTER_COLUMNS,
    COLUMN_BY_FIELD,
    headerKey,
    normalizeHeader,
    readWorkbook,
    formatExpiry,
    formatDate,
} = require('./chargeTemplate');

// ============================================================================
// Payment processors and their child templates.
//
// The four built-ins are seeded from "Child Templates.xlsx", mapped column by
// column as in the Master Template tab of the master file. A column whose
// `field` is '' has no master equivalent and exports blank.
// ============================================================================

const BUILTIN_PROCESSORS = [
    {
        name: 'Stripe',
        sheet_name: 'Stripe',
        color: '#635BFF',
        expiry_format: 'MM/YYYY',
        result_header: 'Charge Status (Leave Blank)',
        columns: [
            ['OTA Billing Name', 'ota'], ['OTA ID', 'ota_id'], ['Portfolio', 'portfolio'], ['Subportfolio', 'sub_portfolio'],
            ['Hotel Name', 'property_name'], ['ReservationID', 'reservation_id'], ['Check-in', 'check_in'], ['Check-out', 'check_out'],
            ['Currency', 'currency'], ['Amount to Charge', 'amount_to_charge'], ['Card Number', 'card_number'], ['Expire', 'card_expiry'],
            ['Card CVV', 'cvv'], ['Address', 'hotel_street'], ['City', 'hotel_city'], ['State', ''], ['Zip Code', 'hotel_post_code'],
            ['VNP Work ID (Leave Blank)', ''], ['Charge Status (Leave Blank)', ''],
        ],
    },
    {
        name: 'Airwallex',
        sheet_name: 'Airwallex',
        color: '#FF6B3D',
        expiry_format: 'MM/YYYY',
        columns: [
            ['Customer', 'ota'], ['OTA ID', 'ota_id'], ['Portfolio', 'portfolio'], ['Property Name', 'property_name'],
            ['DESCRIPTOR', 'descriptor'], ['Reservation ID', 'reservation_id'], ['Hotel Confirmation Code', 'hotel_confirmation_code'],
            ['Guest name', 'guest_name'], ['Check In', 'check_in'], ['Check Out', 'check_out'], ['Currency', 'currency'],
            ['Amount to Charge', 'amount_to_charge'], ['Card Number', 'card_number'], ['Expiry date', 'card_expiry'], ['CVV', 'cvv'],
            ['Order ID', ''], ['Website', 'website'], ['Hotel Street', 'hotel_street'], ['Hotel City', 'hotel_city'],
            ['Hotel Post Code', 'hotel_post_code'], ['Hotel Country', 'hotel_country'], ['Room Type', 'room_type'],
        ],
    },
    {
        name: 'Adyen',
        sheet_name: 'Adyen',
        color: '#0ABF53',
        expiry_format: 'MM/YY',
        columns: [
            ['OTA Name*', 'ota'], ['Hotel ID*', 'ota_id'], ['Portfolio*', 'portfolio'], ['Hotel Name*', 'property_name'],
            ['ReservationID*', 'reservation_id'], ['Check-in Date (optional)', 'check_in'], ['Check-out Date (optional)', 'check_out'],
            ['', ''], ['Currency*', 'currency'], ['Room Rate (optional)', 'booking_amount'], ['Amount to charge*', 'amount_to_charge'],
            ['Card Number*', 'card_number'], ['Expire (MM/YY)*', 'card_expiry'], ['Card CVV*', 'cvv'], ['ADYEN Location*', ''],
            ['OTA Billing Name*', ''], ['Address*', 'hotel_street'], ['City*', 'hotel_city'], ['State*', ''], ['Zip Code*', 'hotel_post_code'],
            ['Shopper Information', ''],
        ],
    },
    {
        name: 'Kurv',
        sheet_name: 'KURV',
        db_column: 'Kurv Pay',
        color: '#2F80ED',
        expiry_format: 'MM/YYYY',
        columns: [
            ['Billing First Name', 'ota'], ['Order ID', 'reservation_id'], ['Total Amount', 'amount_to_charge'],
            ['Credit Card Number', 'card_number'], ['Credit Card Expiration', 'card_expiry'], ['Card Security Code', 'cvv'],
            ['Billing Last Name', ''], ['Transaction Type', ''], ['Billing Address 1', 'hotel_street'], ['Billing Address 2', ''],
            ['Billing City', 'hotel_city'], ['Billing State', ''], ['Billing Postal Code', 'hotel_post_code'], ['Billing Country', 'hotel_country'],
        ],
    },
];

const PALETTE = ['#B084EF', '#F5A623', '#4CD295', '#6FA8FF', '#FF8A65', '#E86DB0', '#3FC1C9'];

function httpErr(status, message) {
    const e = new Error(message);
    e.statusCode = status;
    return e;
}

function nameKey(name) {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

async function seedBuiltins() {
    for (const p of BUILTIN_PROCESSORS) {
        const exists = await Processor.findOne({ name_key: nameKey(p.name) }).lean();
        if (exists) {
            // Processors seeded before the Processor DB existed: give Kurv its
            // DB column name ("Kurv Pay"). Nothing else is touched.
            if (p.db_column && !exists.db_column) await Processor.updateOne({ _id: exists._id }, { $set: { db_column: p.db_column } });
            continue;
        }
        await Processor.create({
            name: p.name,
            name_key: nameKey(p.name),
            builtin: true,
            sheet_name: p.sheet_name,
            color: p.color,
            expiry_format: p.expiry_format,
            result_header: p.result_header || '',
            db_column: p.db_column || '',
            columns: p.columns.map(([header, field]) => ({ header, field })),
        });
        console.log(`[processors] seeded ${p.name}`);
    }
}

// ===== Auto-mapping a new child template =====
// Normalised header → master field, learned from the master headers, their
// aliases, the built-in templates and a few common processor spellings.
function squash(h) {
    return headerKey(h)
        .replace(/\*/g, '')
        .replace(/\((optional|required|leave blank|mm\/yy|mm\/yyyy|yyyy-mm)\)/g, '')
        .replace(/[^a-z0-9]/g, '');
}

const SYNONYMS = (() => {
    const map = new Map();
    const add = (header, field) => {
        const k = squash(header);
        if (k && field && !map.has(k)) map.set(k, field);
    };
    for (const c of MASTER_COLUMNS) {
        // The seven "Transaction n" history groups are never a processor input.
        if (c.occurrence) continue;
        add(c.header, c.field);
        add(c.label, c.field);
        (c.aliases || []).forEach((a) => add(a, c.field));
    }
    for (const p of BUILTIN_PROCESSORS) for (const [h, f] of p.columns) add(h, f);
    const extra = {
        reservation_id: ['Reservation', 'Booking ID', 'Booking Reference', 'Reference', 'Merchant Reference', 'Order Reference', 'Res ID', 'Confirmation'],
        ota_id: ['Hotel ID', 'Property ID', 'Merchant ID', 'Expedia ID'],
        property_name: ['Hotel', 'Property', 'Merchant Name'],
        amount_to_charge: ['Amount', 'Charge Amount', 'Amount to charge', 'Total', 'Total Amount', 'Sale Amount', 'Transaction Amount'],
        card_number: ['Card', 'Card No', 'PAN', 'Credit Card', 'CC Number', 'Account Number', 'Card Account Number'],
        card_expiry: ['Expiry', 'Expiration', 'Exp', 'Exp Date', 'Expiration Date', 'Card Expiry', 'Card Expiration', 'Valid Thru'],
        cvv: ['CVC', 'CVV2', 'CSC', 'Security Code', 'Card Code', 'Card Verification'],
        currency: ['Currency Code', 'CCY'],
        guest_name: ['Guest', 'Guest Name', 'Customer Name', 'Cardholder', 'Cardholder Name', 'Name on Card'],
        check_in: ['Arrival', 'Arrival Date', 'Check In Date', 'Checkin'],
        check_out: ['Departure', 'Departure Date', 'Check Out Date', 'Checkout'],
        hotel_street: ['Street', 'Address 1', 'Address Line 1', 'Billing Address'],
        hotel_city: ['Town'],
        hotel_post_code: ['Postal Code', 'Postcode', 'ZIP'],
        hotel_country: ['Country'],
        ota: ['OTA Name', 'Channel', 'Customer'],
    };
    for (const [field, list] of Object.entries(extra)) list.forEach((h) => add(h, field));
    return map;
})();

function suggestField(header) {
    const k = squash(header);
    if (!k) return '';
    if (SYNONYMS.has(k)) return SYNONYMS.get(k);
    // "Card Number*" style suffixes, "Total Amount (USD)" etc.
    for (const [key, field] of SYNONYMS) {
        if (key.length >= 5 && (k.startsWith(key) || key.startsWith(k)) && Math.abs(key.length - k.length) <= 6) return field;
    }
    return '';
}

function suggestExpiryFormat(headers) {
    const all = headers.join(' ').toUpperCase();
    if (/MM\s*\/\s*YYYY/.test(all)) return 'MM/YYYY';
    if (/MM\s*\/\s*YY/.test(all)) return 'MM/YY';
    if (/MMYY/.test(all)) return 'MMYY';
    if (/YYYY-MM/.test(all)) return 'YYYY-MM';
    return 'MM/YYYY';
}

/**
 * Read a child template's header row (the first non-empty row of its first
 * sheet) and suggest the master field for each column.
 */
function parseTemplate(buffer, fileName) {
    let wb;
    try {
        wb = readWorkbook(buffer);
    } catch (e) {
        throw httpErr(400, 'Could not read this file as an Excel workbook.');
    }
    const sheetName = wb.SheetNames[0];
    if (!sheetName) throw httpErr(400, 'The workbook has no sheets.');
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: false, blankrows: false });
    const headerRow = (aoa.find((r) => (r || []).some((c) => String(c).trim() !== '')) || []).map(normalizeHeader);
    // Trim trailing empty cells, keep empty columns in the middle.
    while (headerRow.length && !headerRow[headerRow.length - 1]) headerRow.pop();
    if (!headerRow.length) throw httpErr(400, 'No header row found. Put the column names in the first row.');
    const columns = headerRow.map((header) => ({ header, field: suggestField(header) }));
    const resultHeader = headerRow.find((h) => /status|result|outcome|response/i.test(h)) || '';
    return {
        sheet_name: sheetName,
        file_name: fileName || '',
        columns,
        expiry_format: suggestExpiryFormat(headerRow),
        result_header: resultHeader,
        mapped: columns.filter((c) => c.field).length,
    };
}

// ===== CRUD =====
function sanitizeColumns(columns) {
    if (!Array.isArray(columns) || !columns.length) throw httpErr(400, 'A template needs at least one column.');
    if (columns.length > 200) throw httpErr(400, 'A template can have up to 200 columns.');
    return columns.map((c) => {
        const header = normalizeHeader(c && c.header);
        const field = c && c.field && COLUMN_BY_FIELD.has(c.field) ? c.field : '';
        return { header, field };
    });
}

function toPublic(p) {
    const obj = p.toObject ? p.toObject() : p;
    const mapped = (obj.columns || []).filter((c) => c.field);
    return {
        id: String(obj._id),
        name: obj.name,
        builtin: !!obj.builtin,
        active: obj.active !== false,
        sheet_name: obj.sheet_name || obj.name,
        columns: obj.columns || [],
        column_count: (obj.columns || []).length,
        mapped_count: mapped.length,
        maps_reservation: mapped.some((c) => c.field === 'reservation_id'),
        expiry_format: obj.expiry_format,
        date_format: obj.date_format,
        card_format: obj.card_format,
        result_header: obj.result_header || '',
        color: obj.color || '',
        template_file_name: obj.template_file_name || '',
        db_column: obj.db_column || '',
        updated_at: obj.updated_at,
    };
}

async function list({ includeInactive = false } = {}) {
    const q = includeInactive ? {} : { active: { $ne: false } };
    const items = await Processor.find(q).sort({ builtin: -1, name: 1 }).lean();
    return items.map(toPublic);
}

async function getById(id) {
    let p;
    try { p = await Processor.findById(id).lean(); } catch (e) { p = null; }
    if (!p) throw httpErr(404, 'Processor not found');
    return p;
}

async function create({ name, columns, expiry_format, date_format, card_format, result_header, sheet_name, template_file_name, db_column, actorId }) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) throw httpErr(400, 'Enter the processor name.');
    if (clean.length > 40) throw httpErr(400, 'Keep the processor name under 40 characters.');
    if (await Processor.findOne({ name_key: nameKey(clean) }).lean()) throw httpErr(409, `"${clean}" already exists.`);
    const cols = sanitizeColumns(columns);
    if (!cols.some((c) => c.field === 'reservation_id')) {
        throw httpErr(400, 'Map one column to Reservation ID — results coming back from the processor are matched on it.');
    }
    const count = await Processor.countDocuments({ builtin: false });
    const doc = await Processor.create({
        name: clean,
        name_key: nameKey(clean),
        builtin: false,
        sheet_name: String(sheet_name || clean).slice(0, 31),
        columns: cols,
        expiry_format, date_format, card_format,
        result_header: normalizeHeader(result_header),
        template_file_name,
        db_column: String(db_column || '').trim().slice(0, 60),
        color: PALETTE[count % PALETTE.length],
        created_by: actorId,
    });
    return toPublic(doc);
}

async function update(id, patch) {
    const p = await Processor.findById(id);
    if (!p) throw httpErr(404, 'Processor not found');
    if (patch.name != null && !p.builtin) {
        const clean = String(patch.name).trim().replace(/\s+/g, ' ');
        if (!clean) throw httpErr(400, 'Enter the processor name.');
        const clash = await Processor.findOne({ name_key: nameKey(clean), _id: { $ne: p._id } }).lean();
        if (clash) throw httpErr(409, `"${clean}" already exists.`);
        p.name = clean;
        p.name_key = nameKey(clean);
    }
    if (patch.columns) {
        const cols = sanitizeColumns(patch.columns);
        if (!cols.some((c) => c.field === 'reservation_id')) throw httpErr(400, 'Map one column to Reservation ID.');
        p.columns = cols;
    }
    for (const k of ['expiry_format', 'date_format', 'card_format']) if (patch[k]) p[k] = patch[k];
    if (patch.result_header != null) p.result_header = normalizeHeader(patch.result_header);
    if (patch.sheet_name != null) p.sheet_name = String(patch.sheet_name).slice(0, 31);
    if (patch.template_file_name != null) p.template_file_name = patch.template_file_name;
    if (patch.db_column != null) p.db_column = String(patch.db_column).trim().slice(0, 60);
    if (patch.active != null) p.active = !!patch.active;
    await p.save();
    return toPublic(p);
}

async function remove(id) {
    const p = await Processor.findById(id);
    if (!p) throw httpErr(404, 'Processor not found');
    if (p.builtin) throw httpErr(400, 'Built-in processors can be turned off but not deleted.');
    await Processor.deleteOne({ _id: p._id });
    return { deleted: true };
}

// ===== Building a processor file =====
function cardOut(value, format) {
    const s = String(value == null ? '' : value).trim();
    if (format === 'raw') return s;
    const digits = s.replace(/\D/g, '');
    if (!digits) return s;
    if (format === 'spaced') return (digits.match(/.{1,4}/g) || [digits]).join(' ');
    return digits;
}

function cellValue(record, field, processor) {
    if (!field) return '';
    const col = COLUMN_BY_FIELD.get(field);
    const v = record[field];
    if (v === undefined || v === null || v === '') return '';
    if (!col) return v;
    switch (col.type) {
        case 'date':
        case 'datetime': return formatDate(v, processor.date_format);
        case 'expiry': return formatExpiry(v, processor.expiry_format);
        case 'number':
        case 'integer':
        case 'currency':
        case 'percent': return Number(v);
        case 'boolean': return v ? 'Yes' : 'No';
        case 'card': return field === 'card_number' ? cardOut(v, processor.card_format) : String(v);
        default: return String(v);
    }
}

/**
 * The processor's file for these records, in its child template's exact column
 * order. Card numbers and CVVs are written as text so Excel never rounds a
 * 16-digit number or drops a leading zero.
 */
function buildProcessorFile(processor, records) {
    const headers = processor.columns.map((c) => c.header || '');
    const aoa = [headers];
    for (const r of records) aoa.push(processor.columns.map((c) => cellValue(r, c.field, processor)));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Force text cells for card fields.
    processor.columns.forEach((c, ci) => {
        if (c.field !== 'card_number' && c.field !== 'cvv' && c.field !== 'reservation_id' && c.field !== 'ota_id') return;
        for (let ri = 1; ri < aoa.length; ri++) {
            const ref = XLSX.utils.encode_cell({ r: ri, c: ci });
            if (ws[ref] && ws[ref].v !== '') { ws[ref].t = 's'; ws[ref].v = String(ws[ref].v); ws[ref].z = '@'; }
        }
    });
    ws['!cols'] = headers.map((h, i) => {
        const longest = Math.max(String(h).length, ...aoa.slice(1, 200).map((r) => String(r[i] == null ? '' : r[i]).length));
        return { wch: Math.min(40, Math.max(10, longest + 2)) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (processor.sheet_name || processor.name || 'Sheet1').slice(0, 31));
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function blankTemplate(processor) {
    return buildProcessorFile(processor, []);
}

module.exports = {
    BUILTIN_PROCESSORS,
    seedBuiltins,
    parseTemplate,
    suggestField,
    list,
    getById,
    create,
    update,
    remove,
    toPublic,
    buildProcessorFile,
    blankTemplate,
    nameKey,
};
