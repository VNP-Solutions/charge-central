/**
 * The whole charging flow against a real MongoDB, with S3 stubbed in memory.
 * Skipped unless TEST_DATABASE_URI points at a THROWAWAY database — the
 * database is dropped first.
 *
 *   TEST_DATABASE_URI=mongodb://127.0.0.1:27017/charge_test npm test
 */
const test = require('node:test');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const r = (p) => require(path.join(ROOT, p));
process.env.JWT_SECRET = 'test-secret';

// ---- stub S3 before anything requires it ----
const store = new Map();
const s3Path = require.resolve(path.join(ROOT, 'services/s3Service'));
require.cache[s3Path] = {
    id: s3Path, filename: s3Path, loaded: true,
    exports: {
        uploadBufferToS3: async ({ buffer, key }) => { store.set(key, buffer); return { url: `mem://${key}`, key }; },
        downloadBufferFromS3: async (key) => store.get(key),
        deleteFromS3: async (key) => { store.delete(key); },
        buildS3Url: (k) => `mem://${k}`,
    },
};

const assert = require('assert');
const mongoose = r('node_modules/mongoose');
const XLSX = r('node_modules/xlsx');
const User = r('models/User');
const ChargeRecord = r('models/ChargeRecord');
const UploadedFile = r('models/UploadedFile');
const fileService = r('services/fileService');
const chargeService = r('services/chargeService');
const charging = r('services/chargingService');
const processorService = r('services/processorService');
const statusService = r('services/statusService');

const log = (...a) => { if (process.env.TEST_VERBOSE) console.log(...a); };
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const asUser = (u) => ({ id: String(u._id), role: u.role, email: u.email, first_name: u.first_name, last_name: u.last_name });
function xlsx(aoa) {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
function sheetRows(buf) {
    const wb = XLSX.read(buf, { type: 'buffer' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
}

test('upload → backlog → assign → bulk export → reconcile → individual run', { skip: !process.env.TEST_DATABASE_URI && 'set TEST_DATABASE_URI to run' }, async () => {
    await mongoose.connect(process.env.TEST_DATABASE_URI);
    await mongoose.connection.db.dropDatabase();
    await statusService.loadCustomStatuses();
    await processorService.seedBuiltins();
    // Processor DB: 111 → Stripe/Adyen/Kurv, 222 → Stripe, 333 → Stripe/Kurv,
    // 444 → nothing Active (can't be charged).
    const ProcessorAccount = r('models/ProcessorAccount');
    const acct = (id, statuses) => ({ hotel_id: id, property_identifier: id, statuses, match_keys: [id], active: Object.keys(statuses).filter((k) => statuses[k] === 'Active') });
    await ProcessorAccount.insertMany([
        acct('111', { stripe: 'Active', adyen: 'Active', kurv_pay: 'Active', airwallex: '' }),
        acct('222', { stripe: 'Active', adyen: 'Requested', kurv_pay: '', airwallex: '' }),
        acct('333', { stripe: 'Active', adyen: '', kurv_pay: 'Active', airwallex: '' }),
        acct('444', { stripe: 'Requested', adyen: '', kurv_pay: 'Closed', airwallex: '' }),
    ]);
    r('services/processorDbService').invalidate();
    const procs = await processorService.list();
    log('processors:', procs.map((p) => `${p.name}(${p.column_count})`).join(', '));

    const admin = await User.create({ email: 'admin@test.local', first_name: 'Ada', last_name: 'Admin', password: 'password123', role: 'admin' });
    const member = await User.create({ email: 'mem@test.local', first_name: 'Mo', last_name: 'Member', password: 'password123', role: 'member' });
    const A = asUser(admin);
    const M = asUser(member);

    // ---- build a master batch: 3 properties, 10 rows, one blank status, one explicit ----
    const t = r('services/chargeTemplate');
    const headers = t.templateHeaders();
    const idx = (f) => t.MASTER_COLUMNS.findIndex((c) => c.field === f);
    const rows = [];
    const props = [['111', 'Alpha Hotel'], ['222', 'Beta Inn'], ['333', 'Gamma Suites']];
    for (let i = 0; i < 10; i++) {
        const row = headers.map(() => '');
        const [otaId, name] = props[i % 3];
        row[idx('reservation_id')] = `R${1000 + i}`;
        row[idx('ota_id')] = otaId;
        row[idx('property_name')] = name;
        row[idx('ota')] = 'Expedia';
        row[idx('card_number')] = `5567 1739 8073 ${String(9000 + i)}`;
        row[idx('card_expiry')] = '2029-08';
        row[idx('cvv')] = '0' + String(10 + i);
        row[idx('currency')] = 'USD';
        row[idx('amount_to_charge')] = 100 + i;
        row[idx('safe_to_charge')] = i === 2 ? 50 : 200;
        row[idx('check_in')] = 46265;
        if (i === 9) row[idx('status')] = 'READY TO CHARGE';
        rows.push(row);
    }
    // a duplicate inside the file
    rows.push(rows[0].slice());
    const buffer = xlsx([headers, ...rows]);

    const file = await fileService.uploadFile({ userId: admin._id, file: { originalname: 'batch-1.xlsx', size: buffer.length, mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer } });
    await fileService.startParse({ fileId: file._id });
    for (let i = 0; i < 50; i++) { const f = await UploadedFile.findById(file._id); if (f.status === 'processed') break; await sleep(100); }
    const f1 = await UploadedFile.findById(file._id).lean();
    log(`parsed: total=${f1.rows_total} dup=${f1.rows_duplicate} failed=${f1.rows_failed}`);
    assert.strictEqual(f1.rows_total, 10);
    assert.strictEqual(f1.rows_duplicate, 1);

    // blank-card upload is refused
    const bad = rows[1].slice(); bad[idx('cvv')] = '';
    await assert.rejects(fileService.uploadFile({ userId: admin._id, file: { originalname: 'bad.xlsx', size: 1, mimetype: 'x', buffer: xlsx([headers, bad]) } }), /missing required card details/);
    // …and recorded for Errors & exceptions, with the row and the reason.
    const rejected = await UploadedFile.findOne({ original_name: 'bad.xlsx' }).lean();
    assert.strictEqual(rejected.status, 'rejected');
    assert.strictEqual(rejected.issues[0].kind, 'missing_required');
    assert.deepStrictEqual(rejected.issues[0].fields, ['CVV']);
    const listed = await fileService.listFiles({ tab: 'issues' });
    assert.ok(listed.items.some((f) => f.original_name === 'bad.xlsx'));
    const inBatches = await fileService.listFiles({ tab: 'batches' });
    assert.ok(!inBatches.items.some((f) => f.original_name === 'bad.xlsx'));
    const dupIssue = (await fileService.getIssues({ fileId: file._id })).issues;
    assert.strictEqual(dupIssue[0].kind, 'duplicate_in_file');

    // ---- backlog ----
    const backlog = await chargeService.queryData({ user: A, view: 'unassigned', limit: 100 });
    log('backlog:', backlog.total);
    assert.strictEqual(backlog.total, 10);
    // Processor DB statuses ride along; the chargeable-only filter hides 444-less rows.
    assert.deepStrictEqual(backlog.items.find((x) => x.ota_id === '222').active_processors, ['Stripe']);
    const chargeable = await chargeService.queryData({ user: A, view: 'unassigned', chargeableOnly: true });
    assert.strictEqual(chargeable.total, 10);
    const noneActive = await chargeService.queryData({ user: A, view: 'unassigned', filters: { active_processors: { op: 'in', value: ['__NONE__'] } } });
    assert.strictEqual(noneActive.total, 0);
    const kurvOnly = await chargeService.queryData({ user: A, view: 'unassigned', filters: { active_processors: { op: 'in', value: ['Kurv'] } } });
    assert.ok(kurvOnly.items.every((x) => ['111', '333'].includes(x.ota_id)));
    assert.ok(backlog.items.every((x) => x.status === 'Ready to Charge'));
    await assert.rejects(chargeService.queryData({ user: M, view: 'unassigned' }), /cannot access/);

    // members can't assign
    await assert.rejects(chargeService.updateRecords({ user: M, ids: [String(backlog.items[0]._id)], updates: { assigned_to: M.id } }), /Only admins/);
    // admin assigns 8 to member, 2 to self
    const ids = backlog.items.map((x) => String(x._id));
    const memberIds = ids.slice(0, 8);
    await chargeService.updateRecords({ user: A, ids: memberIds, updates: { assigned_to: M.id } });
    await chargeService.updateRecords({ user: A, ids: ids.slice(8), updates: { assigned_to: A.id } });
    const notif = await r('models/Notification').find({ user: member._id }).lean();
    assert.strictEqual(notif.length, 1, 'one grouped notification');
    assert.strictEqual(notif[0].count, 8);
    const inbox = await chargeService.queryData({ user: M, view: 'inbox', statusTab: 'Ready to Charge', limit: 100 });
    assert.strictEqual(inbox.total, 8);
    const stats = await chargeService.getStats({ user: M, view: 'inbox' });
    log('chargebook stats:', JSON.stringify({ tab: stats.by_tab, props: stats.properties, amount: stats.amount }));
    const back2 = await chargeService.queryData({ user: A, view: 'unassigned' });
    assert.strictEqual(back2.total, 0);

    // member can't edit someone else's
    const adminRow = ids[8];
    const r1 = await chargeService.updateRecords({ user: M, ids: [adminRow], updates: { notes: 'hi' } });
    assert.strictEqual(r1.matched, 0);

    // flags
    const red = await chargeService.queryData({ user: A, view: 'all', filters: { flag: { op: 'in', value: ['yellow'] } } });
    assert.strictEqual(red.total, 1, 'one row over the safe amount');

    // ---- bulk: 5 rows via Stripe ----
    const stripe = procs.find((p) => p.name === 'Stripe');
    const summary = await charging.scopeSummary({ user: M, ids: memberIds.slice(0, 5) });
    assert.strictEqual(summary.total, 8);
    assert.strictEqual(summary.selected.eligible, 5);
    const avail = Object.fromEntries(summary.availability.map((a) => [a.name, a.selected]));
    assert.strictEqual(avail.Stripe, 5);
    assert.strictEqual(avail.Airwallex, 0, 'no Airwallex accounts');
    // Kurv is only Active for 111 and 333: exporting for Kurv leaves 222's rows Ready.
    const kurvExp = await charging.scopeSummary({ user: M, ids: memberIds.slice(5, 8) });
    assert.ok(kurvExp.availability.find((a) => a.name === 'Kurv').selected < 3);
    const exp = await charging.exportForProcessor({ user: M, scope: { mode: 'ids', ids: memberIds.slice(0, 5) }, processorId: stripe.id });
    log('export:', exp.fileName, exp.count);
    const out = sheetRows(exp.buffer);
    assert.deepStrictEqual(out[0], stripe.columns.map((c) => c.header));
    assert.strictEqual(out.length, 6);
    const sent = await ChargeRecord.find({ _id: { $in: memberIds.slice(0, 5) } }).lean();
    assert.ok(sent.every((x) => x.status === 'Sent to Processor' && x.processor === 'Stripe' && x.sent_to_processor_at));
    // second export of the same rows does nothing
    await assert.rejects(charging.exportForProcessor({ user: M, scope: { mode: 'ids', ids: memberIds.slice(0, 5) }, processorId: stripe.id }), /Nothing to export/);

    // processor sends the file back with Charge Status filled in
    const statusCol = out[0].indexOf('Charge Status (Leave Blank)');
    const results = ['succeeded', 'Declined - insufficient funds', 'Success', '', 'card_declined'];
    out.slice(1).forEach((row, k) => { row[statusCol] = results[k]; });
    const back = xlsx(out);
    const preview = await charging.reconcilePreview({ user: M, buffer: back });
    log('reconcile preview:', JSON.stringify(preview.counts), 'detected:', preview.processor && preview.processor.name, 'result col:', preview.result_header);
    assert.strictEqual(preview.processor.name, 'Stripe');
    assert.strictEqual(preview.counts.success, 2);
    assert.strictEqual(preview.counts.declined, 2);
    assert.strictEqual(preview.counts.unknown, 1);
    const applyRows = preview.rows.filter((x) => x.outcome).map((x) => ({ record_id: x.record_id, outcome: x.outcome, raw: x.raw }));
    const applied = await charging.reconcileApply({ user: M, rows: applyRows, processorName: 'Stripe' });
    log('reconcile applied:', JSON.stringify(applied));
    assert.strictEqual(applied.success, 2);
    assert.strictEqual(applied.declined, 2);
    const hist = await chargeService.queryData({ user: M, view: 'success' });
    assert.strictEqual((await chargeService.queryData({ user: M, view: 'history' })).total, 0, 'nothing archived yet');
    const decl = await chargeService.queryData({ user: M, view: 'declined' });
    assert.strictEqual(hist.total, 2);
    assert.strictEqual(decl.total, 2);

    // ---- individual run over the remaining 3 Ready ----
    const run = await charging.startRun({ user: M, scope: { mode: 'all' } });
    assert.strictEqual(run.total, 3);
    let full = await charging.getRun({ user: M, runId: run.id });
    const order = full.records.map((x) => `${x.property_name}:${x.reservation_id}`);
    log('run order:', order.join(' | '));
    const sorted = order.slice().sort();
    assert.deepStrictEqual(order.map((o) => o.split(':')[0]), sorted.map((o) => o.split(':')[0]), 'grouped by property');
    let st = await charging.recordOutcome({ user: M, runId: run.id, recordId: full.records[0]._id, outcome: 'Success', processor: 'Adyen', note: 'charged safe amount' });
    assert.strictEqual(st.item.status, 'Success');
    assert.strictEqual(st.item.charge_method, 'individual');
    assert.match(st.item.notes, /charged safe amount/);
    st = await charging.recordOutcome({ user: M, runId: run.id, recordId: full.records[1]._id, outcome: 'skipped' });
    assert.strictEqual(st.item.status, 'Ready to Charge');
    // resume: the active run is found again
    const active = await charging.activeRun(M);
    assert.strictEqual(active.id, run.id);
    assert.strictEqual(active.done, 2);
    // change a recorded outcome by going back
    st = await charging.recordOutcome({ user: M, runId: run.id, recordId: full.records[0]._id, outcome: 'Failed', processor: 'Adyen' });
    assert.strictEqual(st.item.status, 'Failed');
    st = await charging.recordOutcome({ user: M, runId: run.id, recordId: full.records[2]._id, outcome: 'Success', processor: 'Kurv' });
    assert.strictEqual(st.run.status, 'completed');
    log('run summary:', JSON.stringify({ s: st.run.success, f: st.run.failed, k: st.run.skipped, amount: st.run.amount, streak: st.run.streak }));

    // ---- analytics + stats ----
    const an = await chargeService.getAnalytics({ period: 'month' });
    log('analytics:', JSON.stringify({ by_status: an.by_status, success: an.success, failed: an.failed, rate: an.success_rate, procs: an.by_processor, lb: an.leaderboard }));
    for (const view of ['all', 'inbox', 'history', 'declined']) await chargeService.getStats({ user: M, view, period: 'week' });
    await chargeService.getStats({ user: A, view: 'unassigned' });

    // ---- Success → History, and the Success-only duplicate rule ----
    const successRows = await chargeService.queryData({ user: A, view: 'success', limit: 100 });
    assert.ok(successRows.total >= 2);
    const successIds = new Set(successRows.items.map((x) => x.reservation_id));
    const again = await fileService.uploadFile({ userId: admin._id, file: { originalname: 'again.xlsx', size: buffer.length, mimetype: 'x', buffer } });
    await fileService.startParse({ fileId: again._id });
    for (let i = 0; i < 50; i++) { const f = await UploadedFile.findById(again._id); if (f.status === 'processed') break; await sleep(100); }
    const fa = await UploadedFile.findById(again._id).lean();
    const successDupes = fa.issues.filter((i) => i.kind === 'duplicate_success').map((i) => i.reservation_id);
    assert.deepStrictEqual(new Set(successDupes), successIds, 'only Success blocks a re-upload');
    assert.strictEqual(fa.rows_total, 10 - successIds.size, 'open, declined and failed ones upload again');
    await fileService.trashFile({ fileId: again._id, userId: admin._id });
    await assert.rejects(chargeService.archiveSuccess({ user: M, ids: [] }), /Only admins/);
    const arc = await chargeService.archiveSuccess({ user: A });
    assert.strictEqual(arc.archived, successIds.size);
    assert.strictEqual((await chargeService.queryData({ user: A, view: 'success' })).total, 0);
    assert.strictEqual((await chargeService.queryData({ user: A, view: 'history' })).total, successIds.size);
    const again2 = await fileService.uploadFile({ userId: admin._id, file: { originalname: 'again2.xlsx', size: buffer.length, mimetype: 'x', buffer } });
    await fileService.startParse({ fileId: again2._id });
    for (let i = 0; i < 50; i++) { const f = await UploadedFile.findById(again2._id); if (f.status === 'processed') break; await sleep(100); }
    assert.strictEqual((await UploadedFile.findById(again2._id).lean()).rows_total, 10, 'History does not block re-uploads');
    await fileService.trashFile({ fileId: again2._id, userId: admin._id });

    // ---- Declined → Comms Utility (fake server) and Declined → History ----
    const declinedNow = await chargeService.queryData({ user: A, view: 'declined', limit: 100 });
    assert.ok(declinedNow.total >= 2, 'declined + failed rows to work with');
    delete process.env.COMMS_UTILITY_URL;
    await assert.rejects(chargeService.sendDeclinedToComms({ user: A }), /not connected/);
    const http = require('http');
    const received = [];
    let failNext = true;
    const fake = http.createServer((req, res) => {
        let data = '';
        req.on('data', (c) => { data += c; });
        req.on('end', () => {
            const auth = req.headers.authorization || '';
            if (req.url === '/api/external-auth/generate-token') {
                if (auth !== 'Bearer comms-secret') { res.writeHead(401); return res.end('{}'); }
                res.writeHead(200, { 'content-type': 'application/json' });
                return res.end(JSON.stringify({ token: 'svc-token', expiresIn: '1d' }));
            }
            if (req.url === '/api/integrations/charge-central/batches' && auth === 'Bearer svc-token') {
                if (failNext) { failNext = false; res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"error":"boom"}'); }
                const body = JSON.parse(data);
                received.push(body);
                res.writeHead(201, { 'content-type': 'application/json' });
                return res.end(JSON.stringify({ batch_id: 'cbatch1', batch_name: body.batch_name, received: body.transactions.length, created: body.transactions.length, duplicates: 0 }));
            }
            res.writeHead(404); return res.end('{}');
        });
    });
    await new Promise((ok) => fake.listen(0, '127.0.0.1', ok));
    process.env.COMMS_UTILITY_URL = `http://127.0.0.1:${fake.address().port}/`;
    process.env.COMMS_JWT_COMMUNICATION_SECRET = 'comms-secret';
    const one = declinedNow.items[0];
    await assert.rejects(chargeService.sendDeclinedToComms({ user: A, ids: [String(one._id)] }), /rejected the batch \(500\)/);
    assert.strictEqual((await chargeService.queryData({ user: A, view: 'declined' })).total, declinedNow.total, 'a failed send archives nothing');
    await assert.rejects(chargeService.sendDeclinedToComms({ user: M, ids: [String(one._id)] }), /Only admins/);
    const toComms = await chargeService.sendDeclinedToComms({ user: A, ids: [String(one._id)] });
    assert.strictEqual(toComms.sent, 1);
    assert.strictEqual(toComms.archived, 1);
    assert.match(toComms.batch_name, /^Sent from Charge Central · \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
    const payload = received[0];
    assert.strictEqual(payload.source, 'Charge Central');
    assert.strictEqual(payload.transactions[0].charge_id, String(one._id));
    assert.strictEqual(payload.transactions[0].reservation_id, one.reservation_id);
    const sheet = XLSX.read(Buffer.from(payload.file.content_base64, 'base64'), { type: 'buffer' });
    assert.strictEqual(sheet.SheetNames[0], 'COMMS Master Template');
    const sheetAoa = XLSX.utils.sheet_to_json(sheet.Sheets[sheet.SheetNames[0]], { header: 1, defval: '' });
    assert.deepStrictEqual(sheetAoa[0], t.templateHeaders(), 'master template header row');
    assert.strictEqual(sheetAoa.length, 2);
    assert.strictEqual(String(sheetAoa[1][sheetAoa[0].indexOf('Reservation ID')]), one.reservation_id);
    const sentRec = await ChargeRecord.findById(one._id).lean();
    assert.ok(sentRec.archived_at && sentRec.sent_to_comms_at);
    assert.strictEqual(sentRec.comms_batch_id, 'cbatch1');
    assert.match(sentRec.status_history.slice(-1)[0].note, /Sent to Comms Utility/);
    fake.close();
    delete process.env.COMMS_UTILITY_URL;
    // Export & archive the rest of Declined.
    const histBefore = (await chargeService.queryData({ user: A, view: 'history' })).total;
    const arcD = await chargeService.archiveRows({ user: A, view: 'declined' });
    assert.strictEqual(arcD.archived, declinedNow.total - 1);
    assert.strictEqual((await chargeService.queryData({ user: A, view: 'declined' })).total, 0);
    assert.strictEqual((await chargeService.queryData({ user: A, view: 'history' })).total, histBefore + declinedNow.total - 1);
    await assert.rejects(chargeService.archiveRows({ user: A, view: 'declined' }), /Nothing to send/);
    await assert.rejects(chargeService.archiveRows({ user: A, view: 'all' }), /Only Success and Declined/);

    // ---- custom master-template field ----
    const masterFields = r('services/masterFieldService');
    const cf = await masterFields.create({ label: 'Loyalty Tier', type: 'text', actorId: admin._id });
    assert.strictEqual(cf.field, 'loyalty_tier');
    await assert.rejects(masterFields.create({ label: 'OTA ID', type: 'text' }), /already/);
    assert.strictEqual(t.templateHeaders().slice(-1)[0], 'Loyalty Tier');
    await masterFields.remove(cf.id);
    assert.ok(!t.templateHeaders().includes('Loyalty Tier'));

    // ---- bulk edit sheet ----
    // One of Mo's own open rows, and one of the admin's (Mo may not touch it).
    const mine = await ChargeRecord.findOne({ assigned_to: member._id, status: 'Ready to Charge', file_id: file._id }).lean();
    const notMine = await ChargeRecord.findOne({ assigned_to: admin._id, file_id: file._id }).lean();
    const res = await chargeService.bulkUpdateFromRows({
        user: M,
        headers: ['Reservation ID', 'VNP_Remarks', 'PROCESSING STATUS', 'Notes'],
        rows: [[mine.reservation_id, 'checked by Mo', '', 'call property'], [notMine.reservation_id, 'not mine', '', ''], ['NOPE', 'x', '', '']],
    });
    log('bulk edit:', JSON.stringify(res));
    assert.strictEqual(res.updated, 1);
    assert.deepStrictEqual(res.forbidden, [notMine.reservation_id]);
    assert.deepStrictEqual(res.missing, ['NOPE']);

    // ---- distinct + search ----
    const dv = await chargeService.distinctValues({ user: A, view: 'all', field: 'property_name' });
    assert.ok(dv.values.length >= 1);
    const sr = await chargeService.queryData({ user: A, view: 'history', search: '5567 1739' });
    assert.ok(sr.total >= 1, 'card search with spaces');

    // ---- a custom processor from a child template ----
    const tmpl = xlsx([['Merchant Reference', 'Card No', 'Exp Date', 'CVC', 'Total', 'Currency', 'Hotel', 'Result']]);
    const parsed = processorService.parseTemplate(tmpl, 'worldpay.xlsx');
    const created = await processorService.create({ name: 'Worldpay', columns: parsed.columns, expiry_format: parsed.expiry_format, result_header: parsed.result_header, actorId: admin._id });
    log('custom processor:', created.name, created.columns.map((c) => `${c.header}→${c.field || '∅'}`).join(', '));
    assert.ok(created.maps_reservation);

    await mongoose.disconnect();
});
