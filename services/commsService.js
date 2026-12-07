// Charge Central → Comms Utility.
//
// Declined transactions go to Comms as one master-template workbook (the same
// layout Comms already parses from uploads), plus a per-row manifest so Comms
// can track what arrived and report back. Auth reuses the shared Access
// Portal pattern: we exchange Comms' JWT_COMMUNICATION_SECRET for a short-lived
// service token at Comms' /api/external-auth/generate-token, then call its
// integration endpoint with that token.
const XLSX = require('xlsx');
const {
    TEMPLATE_LAYOUT,
    formatDate,
    formatDateTime,
    formatExpiry,
} = require('./chargeTemplate');

const SHEET_NAME = 'COMMS Master Template';
const SOURCE = 'Charge Central';
const TIMEOUT_MS = Number(process.env.COMMS_TIMEOUT_MS) || 30000;

function config() {
    const base = String(process.env.COMMS_UTILITY_URL || '').trim().replace(/\/+$/, '');
    const secret = String(process.env.COMMS_JWT_COMMUNICATION_SECRET || '').trim();
    return { base, secret, ready: !!(base && secret) };
}

function isConfigured() {
    return config().ready;
}

function httpErr(status, message) {
    const e = new Error(message);
    e.status = status;
    return e;
}

function cell(row, col) {
    const v = row[col.field];
    if (v === undefined || v === null || v === '') return '';
    switch (col.type) {
        case 'date': return formatDate(v);
        case 'datetime': return formatDateTime(v);
        case 'expiry': return formatExpiry(v, 'MM/YYYY');
        case 'number':
        case 'integer':
        case 'currency':
        case 'percent': return Number(v);
        case 'boolean': return v ? 'Yes' : 'No';
        default: return String(v);
    }
}

/** The rows as a master-template workbook (blank spacer columns kept). */
function buildMasterWorkbook(rows) {
    const layout = TEMPLATE_LAYOUT;
    const aoa = [layout.map((c) => (c ? (c.templateHeader || c.header) : ''))];
    for (const r of rows) aoa.push(layout.map((c) => (c ? cell(r, c) : '')));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Card numbers / CVVs / IDs stay text so nothing gets mangled.
    layout.forEach((c, ci) => {
        if (!c || !['card', 'expiry', 'code'].includes(c.type)) return;
        for (let ri = 1; ri < aoa.length; ri++) {
            const ref = XLSX.utils.encode_cell({ r: ri, c: ci });
            if (ws[ref] && ws[ref].v !== '') { ws[ref].t = 's'; ws[ref].v = String(ws[ref].v); ws[ref].z = '@'; }
        }
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, SHEET_NAME);
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// "Sent from Charge Central · 2026-11-30 14:05" — what Comms shows on its batch.
function batchName(at) {
    const iso = at.toISOString();
    return `Sent from Charge Central · ${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

let cachedToken = null; // { token, exp }

async function call(url, opts) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        return await fetch(url, { ...opts, signal: ctrl.signal });
    } catch (err) {
        throw httpErr(502, err.name === 'AbortError' ? 'Comms Utility did not respond in time.' : `Could not reach Comms Utility (${err.message}).`);
    } finally {
        clearTimeout(t);
    }
}

async function serviceToken(force = false) {
    const { base, secret } = config();
    if (!force && cachedToken && cachedToken.exp - 60000 > Date.now()) return cachedToken.token;
    const res = await call(`${base}/api/external-auth/generate-token`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: 'charge-central' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw httpErr(502, `Comms Utility refused the integration secret (${res.status}). Check COMMS_JWT_COMMUNICATION_SECRET.`);
    const token = body.token || body.access_token || (body.data && body.data.token);
    if (!token) throw httpErr(502, 'Comms Utility returned no service token.');
    const ttlMs = Number(body.expires_in) > 0 ? Number(body.expires_in) * 1000 : 10 * 60 * 1000;
    cachedToken = { token, exp: Date.now() + ttlMs };
    return token;
}

/**
 * Send declined rows to Comms. Resolves to Comms' receipt
 * ({ batch_id, batch_name, received, created, duplicates, ... }).
 */
async function sendTransactions({ rows, user, onStage = () => {} }) {
    const { base, ready } = config();
    if (!ready) throw httpErr(503, 'Comms Utility is not connected. Set COMMS_UTILITY_URL and COMMS_JWT_COMMUNICATION_SECRET in the server .env.');
    if (!rows.length) throw httpErr(400, 'Nothing to send.');
    const sentAt = new Date();
    const name = batchName(sentAt);
    onStage('build');
    const payload = {
        source: SOURCE,
        batch_name: name,
        sent_at: sentAt.toISOString(),
        sent_by: user ? { id: String(user.id || user._id || ''), name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email || '', email: user.email || '' } : null,
        count: rows.length,
        file: {
            name: `charge-central-declined-${sentAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')}.xlsx`,
            sheet: SHEET_NAME,
            content_base64: buildMasterWorkbook(rows).toString('base64'),
        },
        // One entry per sheet row, same order (row 2 of the sheet = transactions[0]).
        transactions: rows.map((r, i) => ({
            charge_id: String(r._id),
            sheet_row: i + 2,
            reservation_id: r.reservation_id || '',
            ota_id: r.ota_id || '',
            property_name: r.property_name || '',
            guest_name: r.guest_name || '',
            amount_to_charge: r.amount_to_charge == null ? null : Number(r.amount_to_charge),
            currency: r.currency || '',
            charge_status: r.status || '',
            processor: r.processor || '',
            processor_response: r.processor_response || '',
            charged_at: r.charged_at ? new Date(r.charged_at).toISOString() : null,
        })),
    };
    const url = `${base}/api/integrations/charge-central/batches`;
    const post = async (token) => call(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': `cc-${sentAt.getTime()}-${rows.length}` },
        body: JSON.stringify(payload),
    });
    onStage('connect');
    const token = await serviceToken();
    onStage('deliver');
    let res = await post(token);
    if (res.status === 401) res = await post(await serviceToken(true));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw httpErr(502, `Comms Utility rejected the batch (${res.status}): ${body.error || body.message || 'no details'}`);
    return {
        batch_id: body.batch_id || body.file_id || (body.batch && body.batch.id) || null,
        batch_name: body.batch_name || (body.batch && body.batch.name) || name,
        received: Number(body.received) || rows.length,
        created: body.created != null ? Number(body.created) : null,
        duplicates: body.duplicates != null ? Number(body.duplicates) : null,
        sent_at: sentAt,
    };
}

module.exports = { isConfigured, sendTransactions, buildMasterWorkbook, batchName, SHEET_NAME };
