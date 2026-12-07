/* Run with: npm test — no database needed. */
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const t = require('../services/chargeTemplate');
const processors = require('../services/processorService');
const { classifyOutcome } = require('../services/chargingService');

const ROOT = path.join(__dirname, '..');
const MASTER_FILE = path.join(ROOT, 'new', 'NEW MASTER TEMPALTE UPDATE WITH EXAMPLES.xlsx');
const OLD_MASTER_FILE = path.join(ROOT, 'Charge Utility master template.xlsx');
const CHILD_FILE = path.join(ROOT, 'Child Templates.xlsx');
const BIG_FILE = path.join(ROOT, 'MASTER FILE TEMPALTE FOR ALL OTAs AND CHARGE and REPORTING UTILITIES (2).xlsx');
const has = (f) => fs.existsSync(f);

function bufferFrom(aoa) {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function sampleRows() {
    // Sample transactions from the Master Template tab (row 15 = headers).
    const wb = XLSX.readFile(BIG_FILE);
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets['Master Tempalte'], { header: 1, defval: '' });
    const headers = aoa[14].slice(1, 107);
    const rows = aoa.slice(16, 35).map((r) => r.slice(1, 107));
    return { headers, rows };
}

test('the template layout matches the new master template exactly', { skip: !has(MASTER_FILE) }, () => {
    const wb = XLSX.readFile(MASTER_FILE);
    const headers = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })[0].map(String);
    assert.deepStrictEqual(t.templateHeaders(), headers);
    const cols = t.resolveColumns(headers.map(t.normalizeHeader));
    headers.forEach((h, i) => { if (h) assert.ok(cols[i], `unmatched header: ${h}`); });
    // The seven repeated "Auth Date" columns land in their own transaction groups.
    const auth = cols.filter((col) => col && col.header === 'Auth Date').map((col) => col.field);
    assert.deepStrictEqual(auth, [1, 2, 3, 4, 5, 6, 7].map((n) => `txn${n}_auth_date`));
});

test('older 60-column batches still parse', { skip: !has(OLD_MASTER_FILE) }, () => {
    const wb = XLSX.readFile(OLD_MASTER_FILE);
    const headers = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0];
    const cols = t.resolveColumns(headers);
    headers.forEach((h, i) => assert.ok(cols[i], `unmatched header: ${h}`));
});

test('new master template example rows parse; dates kept, N/A kept', { skip: !has(MASTER_FILE) }, () => {
    const buf = require('fs').readFileSync(MASTER_FILE);
    const sheet = t.readSheet(buf);
    const doc = t.mapRowToDocument(sheet.dataRows[0], sheet);
    assert.strictEqual(doc.reservation_id, '2531270247');
    assert.strictEqual(doc.status, 'Ready to Charge');
    assert.strictEqual(doc.txn1_posted_date, 'N/A');
    assert.match(doc.txn1_auth_date, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.strictEqual(doc.txn3_auth_code, 'BB575S');
});

test('a master batch parses; blank status becomes Ready to Charge', { skip: !has(BIG_FILE) }, () => {
    const { headers, rows } = sampleRows();
    // The sample sheet really has rows without card details: they must block.
    const all = t.validateBuffer(bufferFrom([headers, ...rows]));
    assert.strictEqual(all.valid, false);
    assert.ok(all.blankRows.length > 0 && all.blankRows.every((b) => b.fields.includes('Card Number')));

    const cardIdx = headers.indexOf('Card Number');
    const withCards = rows.filter((r) => String(r[cardIdx]).trim());
    const buf = bufferFrom([headers, ...withCards]);
    const check = t.validateBuffer(buf);
    assert.strictEqual(check.valid, true, JSON.stringify(check));
    const sheet = t.readSheet(buf);
    const doc = t.mapRowToDocument(sheet.dataRows[0], sheet);
    assert.strictEqual(doc.status, 'Ready to Charge');
    assert.strictEqual(doc.reservation_id, String(withCards[0][headers.indexOf('Reservation ID')]));
    assert.strictEqual(doc.ota_id, '20868143');
    assert.match(doc.card_expiry, /^\d{2}\/\d{4}$/);
    assert.ok(doc.check_in instanceof Date);
    assert.strictEqual(typeof doc.amount_to_charge, 'number');
    // "Number of days since chargeback date ( Today: … )" matches by prefix.
    assert.ok(sheet.columns.some((c) => c && c.field === 'days_since_chargeback'));
});

test('only Reservation ID, OTA ID, Card Number, Expiry and CVV block an upload', () => {
    const headers = t.MASTER_COLUMNS.map((col) => col.header);
    const row = headers.map(() => '');
    const set = (field, v) => { row[t.MASTER_COLUMNS.findIndex((c) => c.field === field)] = v; };
    set('reservation_id', 'R1'); set('ota_id', 'H1'); set('card_number', '4111111111111111'); set('card_expiry', '2029-08'); set('cvv', '012');
    assert.strictEqual(t.validateBuffer(bufferFrom([headers, row])).valid, true, 'everything else may be blank');

    const noCvv = row.slice(); noCvv[t.MASTER_COLUMNS.findIndex((c) => c.field === 'cvv')] = '';
    const res = t.validateBuffer(bufferFrom([headers, row, noCvv]));
    assert.strictEqual(res.valid, false);
    assert.deepStrictEqual(res.blankRows, [{ row: 3, reservation_id: 'R1', fields: ['CVV'] }]);

    const oIdx = headers.indexOf('OTA ID');
    const missingCol = t.validateBuffer(bufferFrom([headers.filter((h, i) => i !== oIdx), row.filter((v, i) => i !== oIdx)]));
    assert.deepStrictEqual(missingCol.missingHeaders, ['OTA ID']);
});

test('CVV keeps its leading zero and card numbers never go scientific', () => {
    assert.strictEqual(t.toCardText(4111111111111111), '4111111111111111');
    assert.strictEqual(t.coerce(t.COLUMN_BY_FIELD.get('cvv'), '012'), '012');
});

test('built-in processors export exactly their child template columns', { skip: !has(CHILD_FILE) }, () => {
    const wb = XLSX.readFile(CHILD_FILE);
    const childHeaders = {};
    for (const n of wb.SheetNames) childHeaders[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' })[0];
    const tab = { Stripe: 'Stripe Child Template', Airwallex: 'Airwallex Child Template', Adyen: 'Adyen Child Template', Kurv: 'KURV Child Template' };
    for (const p of processors.BUILTIN_PROCESSORS) {
        const expected = childHeaders[tab[p.name]].map((h) => String(h).trim());
        assert.deepStrictEqual(p.columns.map(([h]) => h), expected, p.name);
    }
});

test('processor file: mapping, expiry format, blanks stay blank', () => {
    const adyen = processors.BUILTIN_PROCESSORS.find((p) => p.name === 'Adyen');
    const proc = { ...adyen, columns: adyen.columns.map(([header, field]) => ({ header, field })), date_format: 'MM/DD/YYYY', card_format: 'digits' };
    const record = {
        ota: 'Expedia', ota_id: '20868143', portfolio: 'Crescent', property_name: '33 Seaport', reservation_id: '2531270247',
        check_in: new Date(Date.UTC(2026, 7, 31)), currency: 'USD', amount_to_charge: 255.25, booking_amount: 300,
        card_number: '5567 1739 8073 9394', card_expiry: '08/2029', cvv: '056',
    };
    const out = XLSX.read(processors.buildProcessorFile(proc, [record]), { type: 'buffer' });
    const [head, row] = XLSX.utils.sheet_to_json(out.Sheets[out.SheetNames[0]], { header: 1, defval: '', raw: true });
    const cell = (h) => row[head.indexOf(h)];
    assert.strictEqual(cell('ReservationID*'), '2531270247');
    assert.strictEqual(cell('Card Number*'), '5567173980739394');
    assert.strictEqual(cell('Expire (MM/YY)*'), '08/29');
    assert.strictEqual(cell('Card CVV*'), '056');
    assert.strictEqual(cell('Check-in Date (optional)'), '08/31/2026');
    assert.strictEqual(cell('Amount to charge*'), 255.25);
    assert.strictEqual(cell('Room Rate (optional)'), 300);
    assert.strictEqual(cell('ADYEN Location*'), '');
    assert.strictEqual(cell('Check-out Date (optional)'), '', 'missing data exports blank');
});

test('a new child template is auto-mapped', () => {
    const buf = bufferFrom([['Merchant Reference', 'Card Number', 'Expiry (MM/YY)', 'CVC', 'Amount', 'Currency Code', 'Notes for ops', 'Result']]);
    const parsed = processors.parseTemplate(buf, 'newpay.xlsx');
    assert.deepStrictEqual(parsed.columns.map((c) => c.field), ['reservation_id', 'card_number', 'card_expiry', 'cvv', 'amount_to_charge', 'currency', 'notes', '']);
    assert.strictEqual(parsed.expiry_format, 'MM/YY');
    assert.strictEqual(parsed.result_header, 'Result');
});

test('processor results are read as Success / Declined', () => {
    for (const v of ['Success', 'succeeded', 'Approved', 'PAID', 'Captured', 'yes', '1']) assert.strictEqual(classifyOutcome(v), 'Success', v);
    for (const v of ['Declined', 'Failed', 'Do not honor', 'Insufficient funds', 'Not approved', 'Unsuccessful', 'card_declined', 'no']) assert.strictEqual(classifyOutcome(v), 'Declined', v);
    assert.strictEqual(classifyOutcome(''), null);
    assert.strictEqual(classifyOutcome('pending review'), null);
});
