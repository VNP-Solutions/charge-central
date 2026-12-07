/**
 * Charge run — charging a member's transactions one by one.
 *
 * The run (order, position, every outcome) lives on the server, so closing the
 * tab, signing out or switching device loses nothing: /chargebook offers to
 * resume, and this page reopens on the exact transaction.
 *
 * Shortcuts: S success · F failed · K skip · ← → move · 1–5 copy
 * (amount, safe amount, card number, expiry, CVV) · Enter confirms a reminder.
 */
(() => {
    const $ = (id) => document.getElementById(id);
    const params = new URLSearchParams(window.location.search);
    let runId = params.get('id');

    const state = {
        run: null,           // summary from the server
        records: [],         // ordered transactions
        results: new Map(),  // recordId → { outcome, processor, at }
        processors: [],
        index: 0,            // the transaction on screen
        processor: '',      // chosen for the next outcome
        busy: false,
        lastShownKey: null,  // property of the last transaction shown
        acknowledgedKey: null, // property the member confirmed switching to
        slideDir: 1,
    };

    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const ICON = {
        copy: '<svg viewBox="0 0 16 16" fill="none"><rect x="4.5" y="4.5" width="9" height="10.5" rx="1.4" stroke="currentColor" stroke-width="1.3"/><path d="M9 1.5H3.5C2.67 1.5 2 2.17 2 3v9" stroke="currentColor" stroke-width="1.3"/></svg>',
        check: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        cross: '<svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        skip: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 4l5 4-5 4V4zM9 4l5 4-5 4V4z" fill="currentColor"/></svg>',
        left: '<svg viewBox="0 0 16 16" fill="none"><path d="M10 3.5L5.5 8l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        right: '<svg viewBox="0 0 16 16" fill="none"><path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        hotel: '<svg viewBox="0 0 24 24" fill="none"><path d="M3 21V7l9-4 9 4v14" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 21v-5h6v5M8 10h.01M12 10h.01M16 10h.01M8 13h.01M12 13h.01M16 13h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        warn: '<svg viewBox="0 0 16 16" fill="none"><path d="M8 2l6.5 11.5h-13L8 2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 6.5v3M8 11.5h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
        fire: '🔥',
    };

    // ============== Helpers ==============
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    function money(value, currency) {
        if (value == null || value === '') return '—';
        const n = Number(value);
        if (!Number.isFinite(n)) return esc(value);
        const num = n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return currency ? `${esc(String(currency).toUpperCase())} ${num}` : num;
    }
    function plainAmount(value) {
        const n = Number(value);
        return Number.isFinite(n) ? n.toFixed(2) : String(value || '');
    }
    function date(value) {
        if (!value) return '—';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return esc(value);
        return `${MONTHS[d.getUTCMonth()]}-${String(d.getUTCDate()).padStart(2, '0')}-${d.getUTCFullYear()}`;
    }
    function expiry(value) {
        const s = String(value || '').trim();
        const m = s.match(/^(\d{1,2})\/(\d{4})$/);
        return m ? `${m[1].padStart(2, '0')}/${m[2]}` : s;
    }
    function cardDigits(value) {
        return String(value || '').replace(/\s+/g, '');
    }
    function propertyKey(r) {
        return r ? String(r.ota_id || r.property_name || '').trim().toLowerCase() : '';
    }
    function otaBrand(ota) {
        const v = String(ota || '').toLowerCase();
        if (v.includes('expedia')) return 'expedia';
        if (v.includes('booking')) return 'booking';
        if (v.includes('agoda')) return 'agoda';
        return '';
    }
    function duration(ms) {
        if (!ms || ms < 1000) return '—';
        const s = Math.round(ms / 1000);
        if (s < 60) return `${s}s`;
        const m = Math.floor(s / 60);
        if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
        return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
    }

    async function api(path, opts = {}) {
        const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
        return body;
    }

    async function copy(text, el) {
        try {
            if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
            else {
                const ta = document.createElement('textarea');
                ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
            }
            if (el) {
                el.classList.add('copied');
                setTimeout(() => el.classList.remove('copied'), 1100);
            }
        } catch (e) {
            toast('error', 'Could not copy to clipboard.');
        }
    }

    let toastTimer;
    function toast(kind, message) {
        const el = $('toast');
        clearTimeout(toastTimer);
        el.className = `toast ${kind}`;
        el.querySelector('.toast-icon').innerHTML = kind === 'success' ? ICON.check : ICON.cross;
        el.querySelector('.toast-text').textContent = message;
        el.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        el.offsetHeight;
        el.classList.add('visible');
        toastTimer = setTimeout(() => { el.classList.remove('visible'); setTimeout(() => { el.hidden = true; }, 300); }, 3200);
    }

    function flashSaved() {
        const el = $('run-saved');
        el.hidden = false;
        el.classList.remove('pulse');
        // eslint-disable-next-line no-unused-expressions
        el.offsetWidth;
        el.classList.add('pulse');
    }

    // ============== Load ==============
    async function load() {
        if (!runId) {
            const { run } = await api('/api/charging/runs/active').catch(() => ({ run: null }));
            if (!run) { showNoRun(); return; }
            runId = run.id;
            history.replaceState(null, '', `/charge-run?id=${encodeURIComponent(runId)}`);
        }
        try {
            const data = await api(`/api/charging/runs/${encodeURIComponent(runId)}`);
            state.run = data.run;
            state.records = data.records || [];
            state.processors = data.processors || [];
            state.results = new Map((data.results || []).map((r) => [r.record, r]));
            state.index = Math.min(Math.max(0, data.run.position || 0), Math.max(0, state.records.length - 1));
            state.processor = data.run.last_processor || (state.records[state.index] && state.records[state.index].processor) || '';
        } catch (e) {
            showNoRun(e.status === 404 ? 'This run no longer exists.' : e.message);
            return;
        }
        $('run-loading').hidden = true;
        $('run-scope').textContent = `${state.run.scope_label || 'Charge run'} · started ${date(state.run.started_at)}`;
        if (state.run.status !== 'active' || !state.records.length) { renderSummary(); return; }
        $('run-progress').hidden = false;
        $('run-grid').hidden = false;
        state.lastShownKey = null;
        state.acknowledgedKey = propertyKey(state.records[state.index]); // the first property needs no reminder
        renderAll();
    }

    function showNoRun(message) {
        $('run-loading').hidden = true;
        $('run-scope').textContent = 'No run in progress';
        const s = $('run-summary');
        s.hidden = false;
        s.innerHTML = `
            <div class="run-summary-card">
                <div class="run-summary-icon">${ICON.check}</div>
                <h2>${esc(message || 'You have no charge run in progress')}</h2>
                <p>Start one from your Chargebook with <strong>Charge individually</strong>.</p>
                <div class="run-summary-actions"><a class="btn btn-primary" href="/chargebook">Go to Chargebook</a></div>
            </div>`;
        $('run-pause').hidden = true;
        $('run-finish').hidden = true;
    }

    // ============== Derived ==============
    function counts() {
        let success = 0; let failed = 0; let skipped = 0;
        state.results.forEach((r) => {
            if (r.outcome === 'Success') success++;
            else if (r.outcome === 'Failed') failed++;
            else skipped++;
        });
        return { success, failed, skipped, done: state.results.size, total: state.records.length };
    }

    // Property groups in run order: [{ key, name, start, end }].
    function propertyGroups() {
        const groups = [];
        state.records.forEach((r, i) => {
            const k = propertyKey(r);
            const last = groups[groups.length - 1];
            if (last && last.key === k) last.end = i;
            else groups.push({ key: k, name: r.property_name || r.ota_id || 'Unknown property', otaId: r.ota_id || '', start: i, end: i });
        });
        return groups;
    }

    function encouragement(pct, c) {
        if (!c.done) return 'First card — take it steady.';
        if (pct >= 100) return 'All done!';
        if (pct >= 90) return 'Final stretch. Almost there!';
        if (pct >= 75) return 'Three quarters done — strong finish ahead.';
        if (pct >= 50) return 'Past halfway. Keep the rhythm.';
        if (pct >= 25) return 'A quarter down. Nice pace.';
        return 'Warming up — every card counts.';
    }

    // ============== Render ==============
    function renderAll() {
        renderProgress();
        renderStage();
        renderActions();
        renderQueue();
    }

    function bump(el, value) {
        if (el.textContent === String(value)) return;
        el.textContent = String(value);
        el.classList.remove('bump');
        // eslint-disable-next-line no-unused-expressions
        el.offsetWidth;
        el.classList.add('bump');
    }

    function renderProgress() {
        const c = counts();
        const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
        $('run-pos').textContent = String(c.done);
        $('run-total').textContent = String(c.total);
        $('run-pct').textContent = `${pct}%`;
        $('run-bar-fill').style.width = `${pct}%`;
        document.querySelectorAll('.run-tick').forEach((t) => t.classList.toggle('passed', pct >= Number(t.dataset.m)));
        $('run-msg').textContent = encouragement(pct, c);
        bump($('c-success'), c.success);
        bump($('c-failed'), c.failed);
        bump($('c-skipped'), c.skipped);
        const run = state.run || {};
        bump($('c-streak'), run.streak || 0);
        $('c-streak').parentElement.classList.toggle('hot', (run.streak || 0) >= 5);
        $('c-best').textContent = run.best_streak ? `· best ${run.best_streak}` : '';
        const worked = c.success + c.failed;
        $('c-pace').textContent = worked ? duration((run.active_ms || 0) / worked) : '—';
        const amounts = run.amount || [];
        $('c-amount').innerHTML = amounts.length
            ? `${money(amounts[0].amount, amounts[0].currency)}${amounts.length > 1 ? `<span class="run-more" title="${esc(amounts.slice(1).map((a) => `${a.currency} ${plainAmount(a.amount)}`).join('\n'))}"> +${amounts.length - 1}</span>` : ''}`
            : '—';
    }

    function current() {
        return state.records[state.index];
    }

    function copyBtn(value, label, key) {
        if (value == null || value === '') return '';
        return `<button type="button" class="run-copy" data-copy="${esc(value)}" title="Copy ${esc(label)}${key ? ` (${key})` : ''}">${ICON.copy}<span>${key ? `<kbd>${key}</kbd>` : 'Copy'}</span></button>`;
    }

    function renderStage() {
        const r = current();
        const stage = $('run-stage');
        if (!r) { stage.innerHTML = ''; return; }
        const res = state.results.get(String(r._id));
        const groups = propertyGroups();
        const gi = groups.findIndex((g) => state.index >= g.start && state.index <= g.end);
        const g = groups[gi];
        const inGroup = g ? state.index - g.start + 1 : 1;
        const groupSize = g ? g.end - g.start + 1 : 1;
        const a = Number(r.amount_to_charge);
        const sNum = Number(r.safe_to_charge);
        const hasA = r.amount_to_charge != null && Number.isFinite(a);
        const hasS = r.safe_to_charge != null && Number.isFinite(sNum);
        let callout = '';
        if (hasA && hasS && a > sNum) {
            callout = `<div class="run-callout warn">${ICON.warn}<span>The amount to charge is <strong>${money(a - sNum, r.currency)}</strong> more than is safe to charge now.${sNum > 0 ? ` Consider charging <strong>${money(sNum, r.currency)}</strong>.` : ' Check the verdict before charging.'}</span></div>`;
        } else if (hasA && hasS) {
            callout = `<div class="run-callout ok">${ICON.check}<span>Within the safe amount — good to charge.</span></div>`;
        }
        const brand = otaBrand(r.ota);
        const logos = { expedia: '/assets/expedia-logo.png', booking: '/assets/booking-logo.png', agoda: '/assets/agoda-logo.png' };
        const digits = cardDigits(r.card_number);
        const groupsHtml = digits ? (digits.match(/.{1,4}/g) || [digits]).map((x) => `<span class="group live">${esc(x)}</span>`).join('') : '<span class="group">••••</span><span class="group">••••</span><span class="group">••••</span><span class="group">••••</span>';
        const dots = Array.from({ length: Math.min(groupSize, 24) }, (_, k) => {
            const rec = state.records[g.start + k];
            const rr = rec && state.results.get(String(rec._id));
            const cls = g.start + k === state.index ? 'cur' : rr ? (rr.outcome === 'Success' ? 'ok' : rr.outcome === 'Failed' ? 'bad' : 'skip') : '';
            return `<span class="run-dot ${cls}"></span>`;
        }).join('');
        const fact = (label, value) => (value == null || value === '' ? '' : `<div class="run-fact"><span class="run-fact-l">${esc(label)}</span><span class="run-fact-v">${value}</span></div>`);
        const handled = r.status && r.status !== 'Ready to Charge' && !res;
        const resultBanner = res
            ? `<div class="run-result ${res.outcome === 'Success' ? 'ok' : res.outcome === 'Failed' ? 'bad' : 'skip'}">${res.outcome === 'skipped' ? 'Skipped' : `Marked ${esc(res.outcome)}`}${res.processor ? ` · ${esc(res.processor)}` : ''} — you can change it.</div>`
            : handled ? `<div class="run-result skip">Already “${esc(r.status)}” — handled outside this run. Skip it.</div>` : '';

        stage.innerHTML = `
            <div class="run-card-anim ${state.slideDir < 0 ? 'from-left' : 'from-right'}">
                <div class="run-panel run-property">
                    <div class="run-property-icon">${ICON.hotel}</div>
                    <div class="run-property-main">
                        <div class="run-eyebrow">Property ${gi + 1} of ${groups.length} · card ${inGroup} of ${groupSize} here</div>
                        <h2 class="run-property-name">${esc(r.property_name || 'Unknown property')}</h2>
                        <div class="run-property-meta">
                            ${r.ota_id ? `<span class="run-chip">OTA ID <strong>${esc(r.ota_id)}</strong>${copyBtn(r.ota_id, 'OTA ID')}</span>` : ''}
                            ${r.ota ? `<span class="ota-badge${brand ? ` ota-${brand}` : ''}">${esc(r.ota)}</span>` : ''}
                            ${r.descriptor ? `<span class="run-chip">Descriptor <strong>${esc(r.descriptor)}</strong>${copyBtn(r.descriptor, 'descriptor')}</span>` : ''}
                            ${r.portfolio ? `<span class="run-chip muted">${esc(r.portfolio)}</span>` : ''}
                        </div>
                        <div class="run-dots">${dots}</div>
                    </div>
                </div>

                ${resultBanner}

                <div class="run-amounts">
                    <div class="run-amount primary">
                        <div class="run-amount-l">Amount to Charge</div>
                        <div class="run-amount-v">${money(r.amount_to_charge, r.currency)}</div>
                        ${copyBtn(hasA ? plainAmount(a) : '', 'amount to charge', '1')}
                    </div>
                    <div class="run-amount ${hasA && hasS && a > sNum ? 'warn' : 'safe'}">
                        <div class="run-amount-l">Safe To Charge Now</div>
                        <div class="run-amount-v">${money(r.safe_to_charge, r.currency)}</div>
                        ${copyBtn(hasS ? plainAmount(sNum) : '', 'safe to charge', '2')}
                    </div>
                </div>
                ${callout}

                <div class="run-card-row">
                    <div class="payment-card card-${brand || 'generic'} run-pcard">
                        <div class="payment-card-top">
                            <div class="payment-card-chip" aria-hidden="true"></div>
                            ${brand ? `<span class="payment-card-brand"><img src="${logos[brand]}" alt="${esc(r.ota)}"></span>` : `<span class="payment-card-brand text">${esc(r.ota || 'Virtual card')}</span>`}
                        </div>
                        <div class="payment-card-number">${groupsHtml}</div>
                        <div class="payment-card-bottom">
                            <div class="pc-block pc-name"><div class="pc-label">Cardholder</div><div class="pc-value">${esc(String(r.guest_name || 'Cardholder').toUpperCase())}</div></div>
                            <div class="pc-block pc-expiry"><div class="pc-label">Valid Thru</div><div class="pc-value">${esc(expiry(r.card_expiry) || '••/••')}</div></div>
                            <div class="pc-block pc-expiry"><div class="pc-label">CVV</div><div class="pc-value">${esc(r.cvv || '•••')}</div></div>
                        </div>
                    </div>
                    <div class="run-card-copies">
                        <button type="button" class="run-copy-big" data-copy="${esc(digits)}"><span class="run-copy-l">Card number <kbd>3</kbd></span><span class="run-copy-v card-mono">${esc((digits.match(/.{1,4}/g) || []).join(' '))}</span>${ICON.copy}</button>
                        <button type="button" class="run-copy-big" data-copy="${esc(expiry(r.card_expiry))}"><span class="run-copy-l">Expiry <kbd>4</kbd></span><span class="run-copy-v">${esc(expiry(r.card_expiry))}</span>${ICON.copy}</button>
                        <button type="button" class="run-copy-big" data-copy="${esc(r.cvv || '')}"><span class="run-copy-l">CVV <kbd>5</kbd></span><span class="run-copy-v">${esc(r.cvv || '')}</span>${ICON.copy}</button>
                        ${r.reservation_id ? `<button type="button" class="run-copy-big subtle" data-copy="${esc(r.reservation_id)}"><span class="run-copy-l">Reservation ID</span><span class="run-copy-v">${esc(r.reservation_id)}</span>${ICON.copy}</button>` : ''}
                    </div>
                </div>

                <div class="run-panel run-facts">
                    ${fact('Guest', r.guest_name ? `${esc(r.guest_name)} ${copyBtn(r.guest_name, 'guest name')}` : '')}
                    ${fact('Verdict', esc(r.verdict))}
                    ${fact('Recommended action', esc(r.recommended_action))}
                    ${fact('Red flags', r.red_flags ? `<span class="run-flag">${esc(r.red_flags)}</span>` : '')}
                    ${fact('Times declined at this amount', r.times_declined ? `<span class="run-flag">${esc(r.times_declined)}</span>` : '')}
                    ${fact('Still owed', r.still_owed != null ? money(r.still_owed, r.currency) : '')}
                    ${fact('VNP final amount', r.vnp_final_amount != null ? money(r.vnp_final_amount, r.currency) : '')}
                    ${fact('Booking amount', r.booking_amount != null ? money(r.booking_amount, r.currency) : '')}
                    ${fact('Charge before', r.charge_before ? date(r.charge_before) : '')}
                    ${fact('Stay', r.check_in || r.check_out ? `${date(r.check_in)} → ${date(r.check_out)}` : '')}
                    ${fact('Card / charge status', esc(r.card_status))}
                    ${fact('Hotel confirmation', esc(r.hotel_confirmation_code))}
                    ${fact('VNP remarks', esc(r.vnp_remarks))}
                    ${fact('Notes', r.notes ? `<span class="run-notes">${esc(r.notes)}</span>` : '')}
                </div>
            </div>`;
    }

    function renderActions() {
        const r = current();
        const el = $('run-actions');
        if (!r) { el.innerHTML = ''; return; }
        const res = state.results.get(String(r._id));
        const handled = r.status && r.status !== 'Ready to Charge' && !res;
        // Only processors with an Active account for this property can be
        // picked (Processor DB); the others show their status.
        ensureProcessor(r);
        const st = r.proc_status || {};
        const chips = state.processors.map((p) => {
            const s = st[p.name] || '';
            const ok = s === 'Active' || !r.proc_status;
            const label = s === 'Active' ? '' : (s || 'Not created');
            return `<button type="button" class="run-proc${state.processor === p.name && ok ? ' active' : ''}${ok ? '' : ' off'}" data-proc="${esc(p.name)}" style="--proc:${esc(p.color || '#8A93A6')}" ${ok ? '' : `disabled title="${esc(p.name)}: ${esc(label)} for this property"`}>
                <span class="proc-dot"></span>${esc(p.name)}${ok ? '' : `<span class="run-proc-st">${esc(label)}</span>`}
            </button>`;
        }).join('');
        const noneActive = r.proc_status && !Object.values(r.proc_status).includes('Active');
        el.innerHTML = `
            <div class="run-panel-title">Charged through</div>
            <div class="run-procs">${chips || '<span class="run-muted">No processors set up</span>'}</div>
            ${noneActive ? '<div class="run-noproc">No processor has an Active account for this property yet (Processor DB). Skip it for now.</div>' : ''}
            <label class="run-note-label" for="run-note">Note <span>(optional)</span></label>
            <textarea id="run-note" class="run-note" rows="2" placeholder="e.g. charged the safe amount"></textarea>
            <div class="run-outcomes">
                <button type="button" class="run-out ok" data-outcome="Success" ${handled || state.busy || noneActive ? 'disabled' : ''}>${ICON.check}<span>Success</span><kbd>S</kbd></button>
                <button type="button" class="run-out bad" data-outcome="Failed" ${handled || state.busy || noneActive ? 'disabled' : ''}>${ICON.cross}<span>Failed</span><kbd>F</kbd></button>
            </div>
            <div class="run-navs">
                <button type="button" class="run-nav" data-nav="-1" ${state.index <= 0 ? 'disabled' : ''} title="Previous (←)">${ICON.left}</button>
                <button type="button" class="run-skip" data-outcome="skipped" ${state.busy ? 'disabled' : ''}>${ICON.skip} Skip for now <kbd>K</kbd></button>
                <button type="button" class="run-nav" data-nav="1" ${state.index >= state.records.length - 1 ? 'disabled' : ''} title="Next (→)">${ICON.right}</button>
            </div>
            ${res ? '<div class="run-hint">Already marked — choosing again replaces it.</div>' : '<div class="run-hint">Charge it in the processor, then mark the result here.</div>'}`;
    }

    // Keep the chosen processor valid for this property: if it isn't Active
    // here, switch to the one the file suggests, or the first Active one.
    function ensureProcessor(r) {
        if (!r || !r.proc_status) return;
        const active = state.processors.map((p) => p.name).filter((n) => r.proc_status[n] === 'Active');
        if (active.includes(state.processor)) return;
        state.processor = active.includes(r.processor) ? r.processor : (active[0] || '');
    }

    function renderQueue() {
        const list = $('run-queue');
        const groups = propertyGroups();
        const c = counts();
        $('run-queue-count').textContent = `${c.total - c.done} left`;
        list.innerHTML = groups.map((g) => {
            const items = [];
            for (let i = g.start; i <= g.end; i++) {
                const r = state.records[i];
                const res = state.results.get(String(r._id));
                const cls = i === state.index ? ' cur' : '';
                const icon = res ? (res.outcome === 'Success' ? `<span class="q-ic ok">${ICON.check}</span>` : res.outcome === 'Failed' ? `<span class="q-ic bad">${ICON.cross}</span>` : '<span class="q-ic skip">↷</span>') : '<span class="q-ic"></span>';
                items.push(`<button type="button" class="q-item${cls}${res ? ' done' : ''}" data-jump="${i}">${icon}<span class="q-id">${esc(r.reservation_id)}</span><span class="q-amt">${money(r.amount_to_charge, r.currency)}</span></button>`);
            }
            return `<div class="q-group"><div class="q-group-name" title="${esc(g.name)}">${esc(g.name)}${g.otaId ? ` <span>${esc(g.otaId)}</span>` : ''}</div>${items.join('')}</div>`;
        }).join('');
        const cur = list.querySelector('.q-item.cur');
        if (cur) cur.scrollIntoView({ block: 'nearest' });
    }

    // ============== Moving ==============
    async function goTo(index, { persist = true, dir } = {}) {
        if (index < 0 || index >= state.records.length) return;
        state.slideDir = dir || (index >= state.index ? 1 : -1);
        state.index = index;
        const r = current();
        if (!state.processor && r && r.processor) state.processor = r.processor;
        renderAll();
        if (persist) {
            api(`/api/charging/runs/${encodeURIComponent(runId)}/position`, { method: 'POST', body: JSON.stringify({ position: index }) })
                .then((d) => { state.run = d.run; flashSaved(); })
                .catch(() => { /* position only — the next outcome saves it */ });
        }
        maybeRemindSwitch();
    }

    // Moving onto a different property → remind before charging continues.
    function maybeRemindSwitch() {
        const r = current();
        if (!r) return;
        const key = propertyKey(r);
        if (!key || key === state.acknowledgedKey) return;
        if (state.results.has(String(r._id))) { state.acknowledgedKey = key; return; }
        showSwitch(r);
    }

    function showSwitch(r) {
        const modal = document.querySelector('.run-switch-modal');
        const procName = state.processor || r.processor || 'the processor';
        const groups = propertyGroups();
        const g = groups.find((x) => state.index >= x.start && state.index <= x.end);
        const n = g ? g.end - g.start + 1 : 1;
        modal.innerHTML = `
            <div class="run-switch-icon">${ICON.hotel}</div>
            <div class="run-eyebrow">Property change</div>
            <h2 id="run-switch-title">Switch to <span>${esc(r.property_name || r.ota_id)}</span></h2>
            <p>Before you charge the next ${n === 1 ? 'card' : `${n} cards`}, change the property in <strong>${esc(procName)}</strong>.</p>
            <div class="run-switch-facts">
                ${r.ota_id ? `<button type="button" class="run-copy-big" data-copy="${esc(r.ota_id)}"><span class="run-copy-l">OTA ID</span><span class="run-copy-v">${esc(r.ota_id)}</span>${ICON.copy}</button>` : ''}
                ${r.descriptor ? `<button type="button" class="run-copy-big" data-copy="${esc(r.descriptor)}"><span class="run-copy-l">Descriptor</span><span class="run-copy-v">${esc(r.descriptor)}</span>${ICON.copy}</button>` : ''}
            </div>
            <button type="button" class="btn btn-primary run-switch-ok" data-switch-ok>I’ve switched — continue <kbd>Enter</kbd></button>`;
        const bd = $('run-switch');
        bd.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        bd.offsetHeight;
        bd.classList.add('visible');
        setTimeout(() => { const b = modal.querySelector('[data-switch-ok]'); if (b) b.focus(); }, 50);
    }
    function closeSwitch() {
        const bd = $('run-switch');
        bd.classList.remove('visible');
        setTimeout(() => { bd.hidden = true; }, 180);
        state.acknowledgedKey = propertyKey(current());
    }
    const switchOpen = () => !$('run-switch').hidden;

    // ============== Outcomes ==============
    async function record(outcome) {
        const r = current();
        if (!r || state.busy || switchOpen()) return;
        if (outcome !== 'skipped' && !state.processor) {
            toast('error', 'Pick the processor you charged it through.');
            const procs = document.querySelector('.run-procs');
            if (procs) { procs.classList.remove('shake'); procs.offsetWidth; procs.classList.add('shake'); }
            return;
        }
        state.busy = true;
        renderActions();
        const noteEl = $('run-note');
        const note = noteEl ? noteEl.value.trim() : '';
        const before = counts();
        try {
            const data = await api(`/api/charging/runs/${encodeURIComponent(runId)}/outcome`, {
                method: 'POST',
                body: JSON.stringify({ record_id: r._id, outcome, processor: outcome === 'skipped' ? '' : state.processor, note }),
            });
            state.run = data.run;
            if (data.item) state.records[state.index] = data.item;
            state.results.set(String(r._id), { record: String(r._id), outcome, processor: outcome === 'skipped' ? '' : state.processor, at: new Date().toISOString() });
            flashSaved();
            state.busy = false;
            pulseOutcome(outcome);
            const after = counts();
            if (outcome === 'Success') streakCheer(data.run.streak);
            const finished = data.run.status === 'completed';
            await maybeMilestone(before, after);
            if (finished) { renderSummary(); return; }
            await goTo(data.run.position, { persist: false, dir: 1 });
        } catch (e) {
            state.busy = false;
            renderActions();
            toast('error', e.message || 'Could not save that — try again.');
            if (e.status === 409) {
                // Handled elsewhere: refresh this record's status from the server.
                load();
            }
        }
    }

    function pulseOutcome(outcome) {
        const stage = $('run-stage');
        stage.classList.remove('flash-ok', 'flash-bad', 'flash-skip');
        // eslint-disable-next-line no-unused-expressions
        stage.offsetWidth;
        stage.classList.add(outcome === 'Success' ? 'flash-ok' : outcome === 'Failed' ? 'flash-bad' : 'flash-skip');
    }

    const STREAK_LINES = {
        5: '5 in a row! You’re on fire.',
        10: '10 straight successes — unstoppable.',
        20: '20-card streak. Legendary.',
        30: '30 in a row?! Somebody frame this.',
    };
    function streakCheer(streak) {
        if (STREAK_LINES[streak]) toast('success', `${ICON.fire} ${STREAK_LINES[streak]}`);
    }

    // ============== Milestones ==============
    const MILESTONES = [
        { m: 25, title: 'A quarter of the way!', text: 'Great start — the first 25% is behind you.', emoji: '🚀' },
        { m: 50, title: 'Halfway there!', text: 'Half the run done. Grab some water, keep the rhythm.', emoji: '⚡' },
        { m: 75, title: 'Three quarters done!', text: 'The finish line is in sight.', emoji: '🔥' },
    ];
    async function maybeMilestone(before, after) {
        if (!after.total) return;
        const pBefore = (before.done / after.total) * 100;
        const pAfter = (after.done / after.total) * 100;
        const hit = MILESTONES.filter((x) => pBefore < x.m && pAfter >= x.m && !(state.run.milestones || []).includes(x.m)).pop();
        if (!hit || pAfter >= 100) return;
        api(`/api/charging/runs/${encodeURIComponent(runId)}/milestone`, { method: 'POST', body: JSON.stringify({ milestone: hit.m }) })
            .then((d) => { state.run = d.run; })
            .catch(() => {});
        await showMilestone(hit, after);
    }

    function showMilestone(hit, c) {
        return new Promise((resolve) => {
            const el = $('run-milestone');
            el.innerHTML = `
                <div class="run-ms-card">
                    <div class="run-ms-emoji">${hit.emoji}</div>
                    <div class="run-ms-pct">${hit.m}%</div>
                    <h2>${esc(hit.title)}</h2>
                    <p>${esc(hit.text)}</p>
                    <div class="run-ms-stats"><span><strong>${c.success}</strong> charged</span><span><strong>${c.total - c.done}</strong> to go</span></div>
                    <button type="button" class="btn btn-primary" data-ms-ok>Keep going <kbd>Enter</kbd></button>
                </div>`;
            el.hidden = false;
            // eslint-disable-next-line no-unused-expressions
            el.offsetHeight;
            el.classList.add('visible');
            confetti(70);
            const done = () => {
                el.classList.remove('visible');
                setTimeout(() => { el.hidden = true; }, 220);
                document.removeEventListener('keydown', onKey, true);
                resolve();
            };
            const onKey = (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
            document.addEventListener('keydown', onKey, true);
            el.querySelector('[data-ms-ok]').addEventListener('click', done, { once: true });
            setTimeout(() => { const b = el.querySelector('[data-ms-ok]'); if (b) b.focus(); }, 40);
        });
    }

    function confetti(n) {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const colors = ['#FFD200', '#4CD295', '#6FA8FF', '#FF8A65', '#B084EF', '#FF6B9A'];
        for (let i = 0; i < n; i++) {
            const bit = document.createElement('span');
            bit.className = 'cc-confetti';
            bit.style.left = `${window.innerWidth / 2 + (Math.random() - 0.5) * 120}px`;
            bit.style.top = `${window.innerHeight * 0.42}px`;
            bit.style.background = colors[i % colors.length];
            bit.style.setProperty('--dx', `${(Math.random() - 0.5) * 900}px`);
            bit.style.setProperty('--dy', `${-180 - Math.random() * 360}px`);
            bit.style.setProperty('--rot', `${Math.random() * 900 - 450}deg`);
            bit.style.animationDelay = `${Math.random() * 160}ms`;
            document.body.appendChild(bit);
            setTimeout(() => bit.remove(), 1800);
        }
    }

    // ============== Summary ==============
    function renderSummary() {
        $('run-progress').hidden = true;
        $('run-grid').hidden = true;
        $('run-finish').hidden = true;
        $('run-pause').textContent = 'Back to Chargebook';
        const run = state.run || {};
        const c = counts();
        const attempts = c.success + c.failed;
        const rate = attempts ? Math.round((c.success / attempts) * 100) : null;
        const headline = !c.done ? 'Run closed'
            : rate === 100 && c.success >= 5 ? 'Flawless run! 🏆'
                : rate != null && rate >= 85 ? 'Brilliant run! 🎉'
                    : 'Run complete';
        const amounts = (run.amount || []).map((x) => `<div class="run-sum-amt">${money(x.amount, x.currency)}</div>`).join('') || '<div class="run-sum-amt">—</div>';
        const s = $('run-summary');
        s.hidden = false;
        s.innerHTML = `
            <div class="run-summary-card">
                <div class="run-summary-icon">${ICON.check}</div>
                <h2>${headline}</h2>
                <p>${c.done ? `You worked through ${c.done} of ${c.total} transactions${run.active_ms ? ` in ${duration(run.active_ms)}` : ''}.` : 'Nothing was marked in this run.'}${c.skipped ? ` ${c.skipped} skipped — still Ready to Charge in your Chargebook.` : ''}</p>
                <div class="run-sum-grid">
                    <div class="run-sum ok"><span class="run-sum-n">${c.success}</span><span class="run-sum-l">Success</span></div>
                    <div class="run-sum bad"><span class="run-sum-n">${c.failed}</span><span class="run-sum-l">Failed</span></div>
                    <div class="run-sum"><span class="run-sum-n">${rate == null ? '—' : `${rate}%`}</span><span class="run-sum-l">Success rate</span></div>
                    <div class="run-sum"><span class="run-sum-n">${run.best_streak || 0}</span><span class="run-sum-l">Best streak</span></div>
                </div>
                <div class="run-sum-money"><div class="run-sum-l">Charged this run</div>${amounts}</div>
                <div class="run-summary-actions">
                    <a class="btn btn-ghost" href="/history">See History</a>
                    <a class="btn btn-primary" href="/chargebook">Back to Chargebook</a>
                </div>
            </div>`;
        if (c.success && rate >= 85) confetti(110);
    }

    // ============== Events ==============
    document.addEventListener('click', (e) => {
        const cp = e.target.closest('[data-copy]');
        if (cp) { copy(cp.dataset.copy, cp); return; }
        const proc = e.target.closest('[data-proc]');
        if (proc) {
            if (proc.disabled) return;
            state.processor = proc.dataset.proc;
            document.querySelectorAll('.run-proc').forEach((b) => b.classList.toggle('active', b === proc));
            return;
        }
        const out = e.target.closest('[data-outcome]');
        if (out && !out.disabled) { record(out.dataset.outcome); return; }
        const nav = e.target.closest('[data-nav]');
        if (nav && !nav.disabled) { goTo(state.index + Number(nav.dataset.nav)); return; }
        const jump = e.target.closest('[data-jump]');
        if (jump) { goTo(Number(jump.dataset.jump)); return; }
        if (e.target.closest('[data-switch-ok]')) closeSwitch();
    });

    document.addEventListener('keydown', (e) => {
        if (!$('run-milestone').hidden) return;
        if (switchOpen()) {
            if (e.key === 'Enter') { e.preventDefault(); closeSwitch(); }
            return;
        }
        if ($('run-grid').hidden) return;
        if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const r = current();
        if (!r) return;
        const k = e.key.toLowerCase();
        const keyCopy = {
            1: r.amount_to_charge != null ? plainAmount(r.amount_to_charge) : '',
            2: r.safe_to_charge != null ? plainAmount(r.safe_to_charge) : '',
            3: cardDigits(r.card_number),
            4: expiry(r.card_expiry),
            5: r.cvv || '',
        };
        if (keyCopy[k] !== undefined) {
            e.preventDefault();
            if (keyCopy[k]) {
                copy(keyCopy[k]);
                toast('success', `Copied ${['', 'amount', 'safe amount', 'card number', 'expiry', 'CVV'][Number(k)]}`);
            }
            return;
        }
        if (k === 's') { e.preventDefault(); const b = document.querySelector('[data-outcome="Success"]'); if (b && !b.disabled) record('Success'); }
        else if (k === 'f') { e.preventDefault(); const b = document.querySelector('[data-outcome="Failed"]'); if (b && !b.disabled) record('Failed'); }
        else if (k === 'k') { e.preventDefault(); record('skipped'); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(state.index - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); goTo(state.index + 1); }
    });

    $('run-finish').addEventListener('click', async () => {
        const c = counts();
        const left = c.total - c.done;
        if (left > 0 && !window.confirm(`Finish now? ${left} transaction${left === 1 ? '' : 's'} not marked yet will stay Ready to Charge in your Chargebook.`)) return;
        try {
            const d = await api(`/api/charging/runs/${encodeURIComponent(runId)}/finish`, { method: 'POST' });
            state.run = d.run;
            renderSummary();
        } catch (e) { toast('error', e.message); }
    });

    // Another tab may have moved things on: re-sync when the page is shown again.
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && state.run && state.run.status === 'active' && !state.busy) load();
    });

    load();
})();
