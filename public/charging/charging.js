/**
 * Charging flows on the Chargebook (and "Upload results" on Transactions).
 *
 *   Charge in bulk       scope → processor → download its child template
 *                        (rows become "Sent to Processor")
 *   Upload results       the processor's file back → preview → Success / Declined
 *   Charge individually  scope → a guided, resumable run on /charge-run
 *
 * Builds on the table engine's hooks (window.ChargeTable, from dataset.js).
 */
(() => {
    const T = window.ChargeTable;
    if (!T) return;
    const VIEW = T.view;
    const ON_CHARGEBOOK = VIEW === 'inbox';
    const esc = T.escapeHtml;

    const ICONS = {
        bolt: '<svg viewBox="0 0 16 16" fill="none"><path d="M9 1.5L3.5 9H8l-1 5.5L12.5 7H8l1-5.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
        file: '<svg viewBox="0 0 16 16" fill="none"><path d="M9.5 1.5H4A1.5 1.5 0 0 0 2.5 3v10A1.5 1.5 0 0 0 4 14.5h8a1.5 1.5 0 0 0 1.5-1.5V5.5z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M9.5 1.5v4h4M5.5 9.5l2 2 3-3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        upload: '<svg viewBox="0 0 16 16" fill="none"><path d="M8 11V3M4.5 6.5L8 3l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.5 11v1.5A1.5 1.5 0 0 0 4 14h8a1.5 1.5 0 0 0 1.5-1.5V11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
        clock: '<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4"/><path d="M8 4.5V8l2.5 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        check: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        cross: '<svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        dash: '<svg viewBox="0 0 16 16" fill="none"><path d="M4 8h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        layers: '<svg viewBox="0 0 16 16" fill="none"><path d="M8 2l6 3.2-6 3.2-6-3.2L8 2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M2 8.2l6 3.2 6-3.2M2 11l6 3.2 6-3.2" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
        list: '<svg viewBox="0 0 16 16" fill="none"><path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="2.5" cy="4" r="1" fill="currentColor"/><circle cx="2.5" cy="8" r="1" fill="currentColor"/><circle cx="2.5" cy="12" r="1" fill="currentColor"/></svg>',
        pointer: '<svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 8l2 2 3-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    };

    // Active processors (Settings → Processors), fetched once on load.
    let PROCESSORS = [];
    const procs = () => PROCESSORS;
    const processorsReady = fetch('/api/settings/processors')
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => { PROCESSORS = d.items || []; })
        .catch(() => { PROCESSORS = []; });

    function plural(n, one, many) {
        return `${Number(n || 0).toLocaleString()} ${n === 1 ? one : (many || `${one}s`)}`;
    }

    function relTime(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
        if (mins < 1) return 'just now';
        if (mins < 60) return `${mins} min ago`;
        const hrs = Math.round(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        return `${Math.round(hrs / 24)}d ago`;
    }

    async function api(path, opts = {}) {
        const res = await fetch(path, {
            ...opts,
            headers: opts.body instanceof FormData ? opts.headers : { 'Content-Type': 'application/json', ...(opts.headers || {}) },
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Request failed (${res.status})`);
        }
        return res;
    }

    function saveBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ============================================================
    //                    Modal shell
    // ============================================================
    function createModal(cls) {
        const backdrop = document.createElement('div');
        backdrop.className = `cc-backdrop ${cls || ''}`;
        backdrop.hidden = true;
        backdrop.innerHTML = '<div class="cc-modal" role="dialog" aria-modal="true"></div>';
        document.body.appendChild(backdrop);
        const modal = backdrop.querySelector('.cc-modal');
        let onClose = null;
        function open(closeHandler) {
            onClose = closeHandler || null;
            backdrop.hidden = false;
            // eslint-disable-next-line no-unused-expressions
            backdrop.offsetHeight;
            backdrop.classList.add('visible');
            document.addEventListener('keydown', onKey, true);
        }
        function close() {
            backdrop.classList.remove('visible');
            document.removeEventListener('keydown', onKey, true);
            setTimeout(() => { backdrop.hidden = true; }, 180);
            if (onClose) onClose();
        }
        function onKey(e) {
            if (e.key === 'Escape' && !document.querySelector('.cs-menu')) { e.preventDefault(); e.stopPropagation(); close(); }
        }
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop || e.target.closest('[data-cc-close]')) close();
        });
        return { backdrop, modal, open, close, isOpen: () => !backdrop.hidden };
    }

    function stepsHtml(steps, current) {
        return `<ol class="cc-steps">${steps.map((s, i) => `<li class="${i < current ? 'done' : i === current ? 'active' : ''}"><span class="cc-step-n">${i < current ? '✓' : i + 1}</span>${esc(s)}</li>`).join('')}</ol>`;
    }

    // ============================================================
    //       Scope picker → bulk (processor file) or individual run
    // ============================================================
    const scopeModal = createModal('cc-scope');
    let flow = null; // { kind: 'bulk' | 'run', step, mode, fileIds: Set, summary, processorId, result }

    async function startFlow(kind, preferSelected) {
        await processorsReady;
        const ids = T.selectedIds();
        flow = { kind, step: 0, mode: preferSelected && ids.length ? 'ids' : 'all', fileIds: new Set(), ids, summary: null, processorId: null, result: null, busy: false };
        renderScope();
        scopeModal.open(() => { flow = null; });
        try {
            const res = await api('/api/charging/scope', { method: 'POST', body: JSON.stringify({ ids }) });
            if (!flow) return;
            flow.summary = await res.json();
            if (flow.mode === 'ids' && !(flow.summary.selected && flow.summary.selected.eligible)) flow.mode = 'all';
            renderScope();
        } catch (e) {
            T.showToast('error', e.message);
            scopeModal.close();
        }
    }

    function scopeCount() {
        const s = flow.summary;
        if (!s) return 0;
        if (flow.mode === 'all') return s.total;
        if (flow.mode === 'ids') return (s.selected && s.selected.eligible) || 0;
        return s.batches.filter((b) => flow.fileIds.has(b.file_id)).reduce((a, b) => a + b.count, 0);
    }

    function scopeBody() {
        const s = flow.summary;
        if (!s) return '<div class="cc-loading"><span class="cc-spinner"></span>Counting your Ready to Charge transactions…</div>';
        if (!s.total) {
            return `<div class="cc-empty">
                <div class="cc-empty-icon">${ICONS.check}</div>
                <h3>Nothing chargeable right now</h3>
                <p>${s.blocked ? `${plural(s.blocked, 'transaction')} ${s.blocked === 1 ? 'is' : 'are'} Ready to Charge but no processor has an Active account for ${s.blocked === 1 ? 'its property' : 'their properties'} yet (Processor DB).` : 'Your Chargebook has no transactions waiting. When an admin assigns you more, they’ll appear here.'}</p>
            </div>`;
        }
        const sel = s.selected;
        const option = (mode, icon, title, sub, disabled) => `
            <label class="cc-option${flow.mode === mode ? ' active' : ''}${disabled ? ' disabled' : ''}">
                <input type="radio" name="cc-mode" value="${mode}" ${flow.mode === mode ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
                <span class="cc-option-icon">${icon}</span>
                <span class="cc-option-text"><span class="cc-option-title">${title}</span><span class="cc-option-sub">${sub}</span></span>
            </label>`;
        const batches = flow.mode === 'batches' ? `
            <div class="cc-batch-list">
                ${s.batches.map((b) => `
                    <label class="cc-batch${flow.fileIds.has(b.file_id) ? ' active' : ''}">
                        <input type="checkbox" value="${esc(b.file_id)}" ${flow.fileIds.has(b.file_id) ? 'checked' : ''} data-batch>
                        <span class="cc-batch-name" title="${esc(b.file_name)}">${esc(b.file_name)}</span>
                        <span class="cc-batch-meta">${plural(b.properties, 'property', 'properties')}</span>
                        <span class="cc-batch-count">${b.count.toLocaleString()}</span>
                    </label>`).join('')}
            </div>` : '';
        return `
            <div class="cc-options">
                ${option('all', ICONS.layers, `Everything Ready to Charge <span class="cc-pill">${s.total.toLocaleString()}</span>`, `${plural(s.properties, 'property', 'properties')} · all your batches`)}
                ${option('batches', ICONS.list, 'Pick batches', `${plural(s.batches.length, 'batch', 'batches')} with work for you`)}
                ${option('ids', ICONS.pointer, `Selected rows${sel ? ` <span class="cc-pill">${sel.eligible.toLocaleString()}</span>` : ''}`,
                    sel ? (sel.eligible === sel.requested ? 'Exactly what you ticked in the table' : `${sel.eligible} of ${sel.requested} ticked are Ready to Charge in your Chargebook`) : 'Tick rows in the table first', !sel || !sel.eligible)}
            </div>
            ${batches}
            ${s.blocked ? `<div class="cc-blocked">${plural(s.blocked, 'transaction')} in your Chargebook can't be charged yet — no processor has an <strong>Active</strong> account for ${s.blocked === 1 ? 'its property' : 'their properties'} (Processor DB). ${s.blocked === 1 ? 'It stays' : 'They stay'} Ready to Charge.</div>` : ''}`;
    }

    // How many in the current scope each processor can charge (Processor DB:
    // an Active account for the property).
    function availableFor(name) {
        const a = ((flow.summary && flow.summary.availability) || []).find((x) => x.name === name);
        if (!a) return 0;
        if (flow.mode === 'ids') return a.selected || 0;
        if (flow.mode === 'batches') return Array.from(flow.fileIds).reduce((t, id) => t + (a.by_batch[id] || 0), 0);
        return a.all;
    }

    function processorBody() {
        const list = procs();
        const marked = new Map(((flow.summary && flow.summary.by_processor) || []).map((p) => [String(p.name).toLowerCase(), p.count]));
        if (!list.length) return '<div class="cc-empty"><h3>No processors</h3><p>An admin needs to add one in Settings → Processors.</p></div>';
        return `
            <p class="cc-lead">Which processor are you charging through? Only transactions whose property has an <strong>Active</strong> account with it (Processor DB) go into its file — the rest stay Ready to Charge.</p>
            <div class="cc-proc-grid">
                ${list.map((p) => {
                    const m = marked.get(String(p.name).toLowerCase());
                    const n = availableFor(p.name);
                    const total = scopeCount();
                    return `<button type="button" class="cc-proc${flow.processorId === p.id ? ' active' : ''}${n ? '' : ' unavailable'}" data-proc="${esc(p.id)}" style="--proc:${esc(p.color || '#8A93A6')}" ${n ? '' : 'disabled title="No Active account for any of these properties"'}>
                        <span class="cc-proc-mark">${esc(p.name.slice(0, 1).toUpperCase())}</span>
                        <span class="cc-proc-name">${esc(p.name)}</span>
                        <span class="cc-proc-avail${n ? (n === total ? ' all' : ' some') : ' none'}">${n ? (n === total ? `Active for all ${n}` : `Active for ${n} of ${total}`) : 'Not active for these'}</span>
                        ${m ? `<span class="cc-proc-hint">${m} marked for ${esc(p.name)}</span>` : ''}
                        <span class="cc-proc-check">${ICONS.check}</span>
                    </button>`;
                }).join('')}
            </div>`;
    }

    function confirmBody() {
        let n = scopeCount();
        if (flow.kind === 'bulk') {
            const p = procs().find((x) => x.id === flow.processorId);
            const left = n - (p ? availableFor(p.name) : 0);
            if (p) n = availableFor(p.name);
            const leftNote = left > 0 ? `<li>${ICONS.layers}<span><strong>${left}</strong> of your selection ${left === 1 ? 'has' : 'have'} no Active ${esc(p.name)} account and stay${left === 1 ? 's' : ''} Ready to Charge — charge ${left === 1 ? 'it' : 'them'} through another processor.</span></li>` : '';
            return `
                <div class="cc-confirm">
                    <div class="cc-confirm-big" style="--proc:${esc((p && p.color) || '#FFD200')}">
                        <span class="cc-confirm-n">${n.toLocaleString()}</span>
                        <span class="cc-confirm-label">transaction${n === 1 ? '' : 's'} → <strong>${esc(p ? p.name : '')}</strong></span>
                    </div>
                    <ul class="cc-checklist">
                        <li>${ICONS.file}<span>Downloads a <strong>${esc(p ? p.name : '')}</strong> file with its ${p ? p.column_count : ''} template columns. Anything blank in your data stays blank.</span></li>
                        <li>${ICONS.clock}<span>Every row moves to <span class="cell-badge status info">Sent to Processor</span> and the processor is recorded.</span></li>
                        <li>${ICONS.upload}<span>Charge them in ${esc(p ? p.name : 'the processor')}, then come back and <strong>Upload results</strong> to mark Success / Declined.</span></li>
                        ${leftNote}
                    </ul>
                </div>`;
        }
        return `
            <div class="cc-confirm">
                <div class="cc-confirm-big">
                    <span class="cc-confirm-n">${n.toLocaleString()}</span>
                    <span class="cc-confirm-label">transaction${n === 1 ? '' : 's'}, one at a time</span>
                </div>
                <ul class="cc-checklist">
                    <li>${ICONS.layers}<span>Ordered by property, so you switch property in the processor as rarely as possible — we’ll remind you each time it changes.</span></li>
                    <li>${ICONS.bolt}<span>Mark each one <strong>Success</strong> or <strong>Failed</strong> as you go. Copy buttons for the amount, card, expiry and CVV are right there.</span></li>
                    <li>${ICONS.clock}<span>Leave any time — the run saves every step and picks up exactly where you stopped.</span></li>
                </ul>
                <div class="cc-kbd-hint">Keyboard: <kbd>S</kbd> success · <kbd>F</kbd> failed · <kbd>K</kbd> skip · <kbd>1</kbd>–<kbd>5</kbd> copy · <kbd>←</kbd><kbd>→</kbd> move</div>
            </div>`;
    }

    function doneBody() {
        const r = flow.result;
        return `
            <div class="cc-done">
                <div class="cc-done-icon">${ICONS.check}</div>
                <h3>${esc(r.fileName)}</h3>
                <p>${plural(r.count, 'transaction')} sent to <strong>${esc(r.processor)}</strong>. Charge them there, then upload the file it gives you back.</p>
                <div class="cc-done-actions">
                    <button type="button" class="btn btn-ghost" data-redownload="${esc(r.exportId)}">${ICONS.file} Download again</button>
                    <button type="button" class="btn btn-primary" data-open-reconcile>${ICONS.upload} Upload results now</button>
                </div>
            </div>`;
    }

    function renderScope() {
        if (!flow) return;
        const isBulk = flow.kind === 'bulk';
        const steps = isBulk ? ['Choose', 'Processor', 'Download'] : ['Choose', 'Start'];
        const title = isBulk ? 'Charge in bulk' : 'Charge individually';
        let body;
        let footer;
        const n = flow.summary ? scopeCount() : 0;
        if (flow.result) {
            body = doneBody();
            footer = '<button type="button" class="btn btn-ghost" data-cc-close>Close</button>';
        } else if (flow.step === 0) {
            body = scopeBody();
            const ok = n > 0;
            footer = `<span class="cc-foot-note">${flow.summary && flow.summary.total ? `${plural(n, 'transaction')} selected` : ''}</span>
                <button type="button" class="btn btn-ghost" data-cc-close>Cancel</button>
                <button type="button" class="btn btn-primary" data-next ${ok ? '' : 'disabled'}>Continue</button>`;
        } else if (isBulk && flow.step === 1) {
            body = processorBody();
            footer = `<button type="button" class="btn btn-ghost" data-back>Back</button>
                <button type="button" class="btn btn-primary" data-next ${flow.processorId ? '' : 'disabled'}>Continue</button>`;
        } else {
            body = confirmBody();
            footer = isBulk
                ? `<button type="button" class="btn btn-ghost" data-back>Back</button>
                   <button type="button" class="btn btn-primary" data-go ${flow.busy ? 'disabled' : ''}>${flow.busy ? '<span class="btn-mini-spinner"></span>Preparing file…' : `${ICONS.file} Download &amp; mark Sent`}</button>`
                : `<button type="button" class="btn btn-ghost" data-back>Back</button>
                   <button type="button" class="btn btn-primary" data-go ${flow.busy ? 'disabled' : ''}>${flow.busy ? '<span class="btn-mini-spinner"></span>Starting…' : `${ICONS.bolt} Start charging`}</button>`;
        }
        scopeModal.modal.innerHTML = `
            <button class="cc-close" data-cc-close aria-label="Close">&times;</button>
            <header class="cc-head">
                <div class="cc-head-icon ${isBulk ? 'bulk' : 'run'}">${isBulk ? ICONS.file : ICONS.bolt}</div>
                <div><h2 class="cc-title">${title}</h2>${flow.result ? '' : stepsHtml(steps, flow.step)}</div>
            </header>
            <div class="cc-body">${body}</div>
            <footer class="cc-foot">${footer}</footer>`;
    }

    scopeModal.modal.addEventListener('change', (e) => {
        if (!flow) return;
        if (e.target.name === 'cc-mode') {
            flow.mode = e.target.value;
            if (flow.mode === 'batches' && !flow.fileIds.size && flow.summary && flow.summary.batches.length === 1) flow.fileIds.add(flow.summary.batches[0].file_id);
            renderScope();
        } else if (e.target.matches('[data-batch]')) {
            if (e.target.checked) flow.fileIds.add(e.target.value); else flow.fileIds.delete(e.target.value);
            renderScope();
        }
    });

    scopeModal.modal.addEventListener('click', async (e) => {
        if (!flow) return;
        const proc = e.target.closest('[data-proc]');
        if (proc) { flow.processorId = proc.dataset.proc; renderScope(); return; }
        if (e.target.closest('[data-back]')) { flow.step = Math.max(0, flow.step - 1); renderScope(); return; }
        if (e.target.closest('[data-next]')) { flow.step += 1; renderScope(); return; }
        const again = e.target.closest('[data-redownload]');
        if (again) { redownload(again.dataset.redownload); return; }
        if (e.target.closest('[data-open-reconcile]')) {
            const procId = flow.processorId;
            scopeModal.close();
            openReconcile(procId);
            return;
        }
        if (e.target.closest('[data-go]')) {
            if (flow.kind === 'bulk') runExport(); else beginRun();
        }
    });

    function scopePayload() {
        if (flow.mode === 'batches') return { mode: 'batches', file_ids: Array.from(flow.fileIds) };
        if (flow.mode === 'ids') return { mode: 'ids', ids: flow.ids };
        return { mode: 'all' };
    }

    async function runExport() {
        flow.busy = true;
        renderScope();
        try {
            const res = await api('/api/charging/export', {
                method: 'POST',
                body: JSON.stringify({ scope: scopePayload(), processor_id: flow.processorId }),
            });
            const blob = await res.blob();
            const fileName = decodeURIComponent(res.headers.get('X-Export-Filename') || 'processor-file.xlsx');
            saveBlob(blob, fileName);
            const p = procs().find((x) => x.id === flow.processorId);
            flow.result = { fileName, count: Number(res.headers.get('X-Export-Count')) || scopeCount(), processor: p ? p.name : '', exportId: res.headers.get('X-Export-Id') };
            flow.busy = false;
            renderScope();
            T.clearSelection();
            T.reload();
            loadRecentExports();
        } catch (e) {
            flow.busy = false;
            renderScope();
            T.showToast('error', e.message || 'Could not create the processor file.');
        }
    }

    async function beginRun() {
        flow.busy = true;
        renderScope();
        try {
            const res = await api('/api/charging/runs', { method: 'POST', body: JSON.stringify({ scope: scopePayload() }) });
            const { run } = await res.json();
            window.location.href = `/charge-run?id=${encodeURIComponent(run.id)}`;
        } catch (e) {
            flow.busy = false;
            renderScope();
            T.showToast('error', e.message || 'Could not start the run.');
        }
    }

    async function redownload(exportId) {
        try {
            const res = await api(`/api/charging/exports/${encodeURIComponent(exportId)}/download`, { method: 'POST' });
            saveBlob(await res.blob(), decodeURIComponent(res.headers.get('X-Export-Filename') || 'processor-file.xlsx'));
        } catch (e) {
            T.showToast('error', e.message || 'Could not download the file again.');
        }
    }

    // Guard: an active run already exists → resume or replace it.
    async function startIndividual(preferSelected) {
        const active = await fetchActiveRun();
        if (active) {
            const ok = await T.confirmDialog({
                title: 'You have a charge run in progress',
                message: `${active.done} of ${active.total} done (${active.scope_label}). Starting a new run ends that one — whatever is left stays Ready to Charge.`,
                confirmLabel: 'Start a new run',
            });
            if (!ok) return;
        }
        startFlow('run', preferSelected);
    }

    // ============================================================
    //                    Upload results (reconcile)
    // ============================================================
    const recModal = createModal('cc-reconcile');
    let rec = null; // { file, processorId, preview, overrides: Map(row→outcome|null), fallback, includeOther, resultHeader, busy, done }

    async function openReconcile(processorId) {
        await processorsReady;
        rec = { file: null, processorId: processorId || '', preview: null, overrides: new Map(), fallback: 'skip', includeOther: false, resultHeader: '', busy: false, done: null };
        renderRec();
        recModal.open(() => { rec = null; });
    }

    function outcomeFor(row) {
        if (rec.overrides.has(row.row)) return rec.overrides.get(row.row);
        if (row.outcome) return row.outcome;
        if (rec.fallback === 'success') return 'Success';
        if (rec.fallback === 'declined') return 'Declined';
        return null;
    }

    function plannedRows() {
        if (!rec.preview) return [];
        return rec.preview.rows.filter((r) => r.record_id && (rec.includeOther || r.current_status === 'Sent to Processor'))
            .map((r) => ({ ...r, final: outcomeFor(r) }))
            .filter((r) => r.final);
    }

    function recUploadBody() {
        const list = procs();
        return `
            <p class="cc-lead">Upload the file the processor gave you back. Rows are matched on Reservation ID, and the result column is read for each one — you’ll see exactly what changes before anything is saved.</p>
            <div class="cc-field">
                <label>File from</label>
                <select class="cc-select" data-rec-proc aria-label="Processor">
                    <option value="">Detect automatically</option>
                    ${list.map((p) => `<option value="${esc(p.id)}" ${rec.processorId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
            </div>
            <label class="cc-drop" data-rec-drop>
                <input type="file" accept=".xlsx,.xls,.csv" hidden data-rec-file>
                <span class="cc-drop-icon">${ICONS.upload}</span>
                <span class="cc-drop-title">${rec.file ? esc(rec.file.name) : 'Choose the results file or drop it here'}</span>
                <span class="cc-drop-sub">.xlsx, .xls or .csv</span>
            </label>
            ${rec.busy ? '<div class="cc-loading"><span class="cc-spinner"></span>Reading the file…</div>' : ''}`;
    }

    function recPreviewBody() {
        const p = rec.preview;
        const c = p.counts;
        const planned = plannedRows();
        const success = planned.filter((r) => r.final === 'Success').length;
        const declined = planned.filter((r) => r.final === 'Declined').length;
        const unknown = p.rows.filter((r) => r.record_id && !r.outcome).length;
        const resultOpts = ['', ...p.result_options];
        const toggle = (r) => {
            if (!r.record_id) return `<span class="rec-reason">${esc(r.reason)}</span>`;
            const f = outcomeFor(r);
            const btn = (val, icon, cls, label) => `<button type="button" class="rec-tg ${cls}${f === val ? ' on' : ''}" data-rec-set="${r.row}" data-val="${val || ''}" title="${label}">${icon}</button>`;
            return `<div class="rec-toggle">${btn('Success', ICONS.check, 'ok', 'Success')}${btn('Declined', ICONS.cross, 'bad', 'Declined')}${btn(null, ICONS.dash, 'skip', 'Leave unchanged')}</div>`;
        };
        const rows = p.rows.slice(0, 500).map((r) => {
            const willChange = r.record_id && (rec.includeOther || r.current_status === 'Sent to Processor');
            return `<tr class="${!r.record_id ? 'rec-unmatched' : !willChange ? 'rec-muted' : ''}">
                <td class="rec-id">${esc(r.reservation_id || '—')}</td>
                <td>${esc(r.property || '')}</td>
                <td class="rec-amt">${r.amount != null ? T.formatAmount(r.amount, r.currency) : ''}</td>
                <td>${r.current_status ? `<span class="cell-badge status ${r.current_status === 'Sent to Processor' ? 'info' : 'neutral'}">${esc(r.current_status)}</span>` : ''}</td>
                <td class="rec-raw" title="${esc(r.raw)}">${esc(r.raw || '—')}</td>
                <td>${toggle(r)}</td>
            </tr>`;
        }).join('');
        return `
            <div class="rec-meta">
                <span>${p.processor ? `<strong>${esc(p.processor.name)}</strong> file${p.processor.detected ? ' <em>(detected)</em>' : ''}` : 'Processor not recognised'}</span>
                <span>Matched on <strong>${esc(p.reservation_header)}</strong></span>
                <span class="rec-result-pick">Result column
                    <select class="cc-select sm" data-rec-result aria-label="Result column">
                        ${resultOpts.map((h) => `<option value="${esc(h)}" ${h === p.result_header ? 'selected' : ''}>${h ? esc(h) : '— none —'}</option>`).join('')}
                    </select>
                </span>
            </div>
            <div class="rec-chips">
                <span class="rec-chip ok">${ICONS.check}${success} Success</span>
                <span class="rec-chip bad">${ICONS.cross}${declined} Declined</span>
                ${unknown ? `<span class="rec-chip warn">? ${unknown} unclear</span>` : ''}
                ${c.unmatched ? `<span class="rec-chip muted">${c.unmatched} not matched</span>` : ''}
            </div>
            ${unknown ? `<div class="rec-fallback">
                <span>Rows with no clear result:</span>
                <div class="edit-seg" role="radiogroup">
                    <button type="button" class="edit-seg-btn${rec.fallback === 'skip' ? ' active' : ''}" data-fallback="skip">Leave as Sent</button>
                    <button type="button" class="edit-seg-btn${rec.fallback === 'success' ? ' active' : ''}" data-fallback="success">Mark Success</button>
                    <button type="button" class="edit-seg-btn${rec.fallback === 'declined' ? ' active' : ''}" data-fallback="declined">Mark Declined</button>
                </div>
            </div>` : ''}
            ${c.not_sent ? `<label class="rec-include"><input type="checkbox" data-rec-include ${rec.includeOther ? 'checked' : ''}> Also update ${plural(c.not_sent, 'row')} that ${c.not_sent === 1 ? "isn't" : "aren't"} “Sent to Processor” right now</label>` : ''}
            <div class="rec-table-wrap">
                <table class="rec-table">
                    <thead><tr><th>Reservation ID</th><th>Property</th><th>Amount</th><th>Now</th><th>File says</th><th>Becomes</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                ${p.rows.length > 500 ? `<div class="rec-more">Showing the first 500 of ${p.rows.length} rows — all of them are applied.</div>` : ''}
            </div>`;
    }

    function recDoneBody() {
        const d = rec.done;
        return `
            <div class="cc-done">
                <div class="cc-done-icon">${ICONS.check}</div>
                <h3>${plural(d.updated, 'transaction')} updated</h3>
                <p><span class="rec-chip ok">${ICONS.check}${d.success} Success</span> <span class="rec-chip bad">${ICONS.cross}${d.declined} Declined</span></p>
                ${d.success ? `<p class="cc-cheer">${esc(cheer(d.success))}</p>` : ''}
            </div>`;
    }

    function cheer(n) {
        if (n >= 100) return `${n} cards collected in one go. That’s a serious haul. 🏆`;
        if (n >= 25) return `${n} successful charges — great batch!`;
        return 'Nicely done. Every one of those is money in.';
    }

    function renderRec() {
        if (!rec) return;
        let body;
        let footer;
        const step = rec.done ? 2 : rec.preview ? 1 : 0;
        if (rec.done) {
            body = recDoneBody();
            footer = '<button type="button" class="btn btn-primary" data-cc-close>Done</button>';
        } else if (rec.preview) {
            body = recPreviewBody();
            const n = plannedRows().length;
            footer = `<button type="button" class="btn btn-ghost" data-rec-back>Choose another file</button>
                <button type="button" class="btn btn-primary" data-rec-apply ${n && !rec.busy ? '' : 'disabled'}>${rec.busy ? '<span class="btn-mini-spinner"></span>Updating…' : `Update ${plural(n, 'transaction')}`}</button>`;
        } else {
            body = recUploadBody();
            footer = '<button type="button" class="btn btn-ghost" data-cc-close>Cancel</button>';
        }
        recModal.modal.innerHTML = `
            <button class="cc-close" data-cc-close aria-label="Close">&times;</button>
            <header class="cc-head">
                <div class="cc-head-icon upload">${ICONS.upload}</div>
                <div><h2 class="cc-title">Upload processor results</h2>${stepsHtml(['Upload', 'Review', 'Done'], step)}</div>
            </header>
            <div class="cc-body">${body}</div>
            <footer class="cc-foot">${footer}</footer>`;
        recModal.modal.querySelectorAll('select.cc-select').forEach((sel) => T.enhanceSelect(sel));
    }

    async function loadPreview() {
        if (!rec || !rec.file) return;
        rec.busy = true;
        renderRec();
        try {
            const form = new FormData();
            form.append('file', rec.file);
            if (rec.processorId) form.append('processor_id', rec.processorId);
            if (rec.resultHeader) form.append('result_header', rec.resultHeader);
            const res = await api('/api/charging/reconcile/preview', { method: 'POST', body: form });
            if (!rec) return;
            rec.preview = await res.json();
            rec.overrides = new Map();
            if (rec.preview.processor && !rec.processorId) rec.processorId = rec.preview.processor.id;
        } catch (e) {
            T.showToast('error', e.message || 'Could not read the file.');
            if (rec) rec.preview = null;
        } finally {
            if (rec) { rec.busy = false; renderRec(); }
        }
    }

    recModal.modal.addEventListener('change', (e) => {
        if (!rec) return;
        if (e.target.matches('[data-rec-file]')) {
            rec.file = e.target.files[0] || null;
            loadPreview();
        } else if (e.target.matches('[data-rec-proc]')) {
            rec.processorId = e.target.value;
            if (rec.file) loadPreview(); else renderRec();
        } else if (e.target.matches('[data-rec-result]')) {
            rec.resultHeader = e.target.value || ' ';
            loadPreview();
        } else if (e.target.matches('[data-rec-include]')) {
            rec.includeOther = e.target.checked;
            renderRec();
        }
    });
    ['dragenter', 'dragover'].forEach((evt) => recModal.modal.addEventListener(evt, (e) => {
        const drop = e.target.closest('[data-rec-drop]');
        if (!drop) return;
        e.preventDefault();
        drop.classList.add('drag-over');
    }));
    recModal.modal.addEventListener('dragleave', (e) => {
        const drop = e.target.closest('[data-rec-drop]');
        if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('drag-over');
    });
    recModal.modal.addEventListener('drop', (e) => {
        const drop = e.target.closest('[data-rec-drop]');
        if (!drop || !rec) return;
        e.preventDefault();
        rec.file = (e.dataTransfer.files || [])[0] || null;
        loadPreview();
    });
    recModal.modal.addEventListener('click', async (e) => {
        if (!rec) return;
        const set = e.target.closest('[data-rec-set]');
        if (set) {
            rec.overrides.set(Number(set.dataset.recSet), set.dataset.val || null);
            renderRec();
            return;
        }
        const fb = e.target.closest('[data-fallback]');
        if (fb) { rec.fallback = fb.dataset.fallback; renderRec(); return; }
        if (e.target.closest('[data-rec-back]')) { rec.preview = null; rec.file = null; rec.resultHeader = ''; renderRec(); return; }
        if (e.target.closest('[data-rec-apply]')) {
            const rows = plannedRows().map((r) => ({ record_id: r.record_id, outcome: r.final, raw: r.raw }));
            if (!rows.length) return;
            rec.busy = true;
            renderRec();
            try {
                const res = await api('/api/charging/reconcile/apply', {
                    method: 'POST',
                    body: JSON.stringify({ rows, processor_name: rec.preview.processor ? rec.preview.processor.name : '', include_other: rec.includeOther }),
                });
                rec.done = await res.json();
                rec.busy = false;
                renderRec();
                if (rec.done.success) celebrate(recModal.modal);
                T.reload();
            } catch (err) {
                rec.busy = false;
                renderRec();
                T.showToast('error', err.message || 'Could not update the transactions.');
            }
        }
    });

    // A short burst of confetti from an element (respects reduced motion).
    function celebrate(anchor) {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = anchor.getBoundingClientRect();
        const colors = ['#FFD200', '#4CD295', '#6FA8FF', '#FF8A65', '#B084EF'];
        for (let i = 0; i < 46; i++) {
            const bit = document.createElement('span');
            bit.className = 'cc-confetti';
            bit.style.left = `${r.left + r.width / 2}px`;
            bit.style.top = `${r.top + 90}px`;
            bit.style.background = colors[i % colors.length];
            bit.style.setProperty('--dx', `${(Math.random() - 0.5) * 520}px`);
            bit.style.setProperty('--dy', `${-120 - Math.random() * 260}px`);
            bit.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
            bit.style.animationDelay = `${Math.random() * 120}ms`;
            document.body.appendChild(bit);
            setTimeout(() => bit.remove(), 1600);
        }
    }

    // ============================================================
    //               Resume banner + recent files
    // ============================================================
    async function fetchActiveRun() {
        try {
            const res = await fetch('/api/charging/runs/active');
            if (!res.ok) return null;
            return (await res.json()).run;
        } catch (e) { return null; }
    }

    async function renderResumeBanner() {
        const run = await fetchActiveRun();
        let banner = document.getElementById('cc-resume');
        if (!run) { if (banner) banner.remove(); return; }
        const pct = run.total ? Math.round((run.done / run.total) * 100) : 0;
        if (!banner) {
            banner = document.createElement('section');
            banner.id = 'cc-resume';
            banner.className = 'cc-resume';
            const header = document.querySelector('.page-header');
            header.insertAdjacentElement('afterend', banner);
        }
        banner.innerHTML = `
            <div class="cc-resume-icon">${ICONS.bolt}</div>
            <div class="cc-resume-text">
                <div class="cc-resume-title">Pick up where you left off</div>
                <div class="cc-resume-sub">${run.done} of ${run.total} done · ${esc(run.scope_label || 'Charge run')} · last active ${relTime(run.updated_at)}${run.success ? ` · ${run.success} charged` : ''}</div>
                <div class="cc-resume-bar"><span style="width:${pct}%"></span></div>
            </div>
            <div class="cc-resume-actions">
                <button type="button" class="btn btn-ghost" data-run-discard="${esc(run.id)}">End run</button>
                <a class="btn btn-primary" href="/charge-run?id=${encodeURIComponent(run.id)}">Resume · ${pct}%</a>
            </div>`;
    }

    document.addEventListener('click', async (e) => {
        const discard = e.target.closest('[data-run-discard]');
        if (!discard) return;
        const ok = await T.confirmDialog({
            title: 'End this charge run?',
            message: 'Everything you already marked stays marked. Whatever is left stays Ready to Charge in your Chargebook.',
            confirmLabel: 'End run',
        });
        if (!ok) return;
        try {
            await api(`/api/charging/runs/${encodeURIComponent(discard.dataset.runDiscard)}/finish`, { method: 'POST' });
            renderResumeBanner();
        } catch (err) { T.showToast('error', err.message); }
    });

    let recentExports = [];
    async function loadRecentExports() {
        try {
            const res = await fetch('/api/charging/exports');
            if (res.ok) recentExports = (await res.json()).items || [];
        } catch (e) { recentExports = []; }
        const btn = document.getElementById('cc-recent-btn');
        if (btn) btn.hidden = !recentExports.length;
    }

    const recentMenu = document.createElement('div');
    recentMenu.className = 'cc-recent-menu';
    recentMenu.hidden = true;
    document.body.appendChild(recentMenu);
    function openRecent(btn) {
        recentMenu.innerHTML = `<div class="cc-recent-head">Recent processor files</div>${recentExports.map((x) => `
            <button type="button" class="cc-recent-item" data-redownload-recent="${esc(x.id)}">
                <span class="cc-recent-name">${esc(x.processor)} · ${plural(x.count, 'row')}</span>
                <span class="cc-recent-meta">${esc(x.scope_label || '')} · ${relTime(x.created_at)}</span>
            </button>`).join('')}`;
        recentMenu.hidden = false;
        const r = btn.getBoundingClientRect();
        recentMenu.style.top = `${r.bottom + 6}px`;
        recentMenu.style.left = `${Math.max(12, Math.min(r.right - 300, window.innerWidth - 312))}px`;
    }
    document.addEventListener('click', (e) => {
        const item = e.target.closest('[data-redownload-recent]');
        if (item) { recentMenu.hidden = true; redownload(item.dataset.redownloadRecent); return; }
        const btn = e.target.closest('#cc-recent-btn');
        if (btn) { if (recentMenu.hidden) openRecent(btn); else recentMenu.hidden = true; return; }
        if (!recentMenu.hidden && !recentMenu.contains(e.target)) recentMenu.hidden = true;
    });

    // ============================================================
    //                    Mount
    // ============================================================
    function mountActions() {
        const header = document.querySelector('.page-header');
        if (!header) return;
        const actions = document.createElement('div');
        actions.className = 'cc-actions';
        if (ON_CHARGEBOOK) {
            actions.innerHTML = `
                <button type="button" class="btn btn-ghost cc-recent-btn" id="cc-recent-btn" hidden title="Download a recent processor file again">${ICONS.clock}<span>Recent files</span></button>
                <button type="button" class="btn btn-ghost" data-cc="reconcile">${ICONS.upload}<span>Upload results</span></button>
                <button type="button" class="btn btn-ghost cc-run-btn" data-cc="run">${ICONS.bolt}<span>Charge individually</span></button>
                <button type="button" class="btn btn-primary" data-cc="bulk">${ICONS.file}<span>Charge in bulk</span></button>`;
        } else if (T.isAdmin) {
            actions.innerHTML = `<button type="button" class="btn btn-ghost" data-cc="reconcile">${ICONS.upload}<span>Upload processor results</span></button>`;
        } else {
            return;
        }
        header.appendChild(actions);
        actions.addEventListener('click', (e) => {
            const b = e.target.closest('[data-cc]');
            if (!b) return;
            if (b.dataset.cc === 'bulk') startFlow('bulk', true);
            else if (b.dataset.cc === 'run') startIndividual(true);
            else openReconcile();
        });

        // Selection shortcuts in the floating bulk bar.
        if (ON_CHARGEBOOK) {
            const slot = T.bulkExtraSlot();
            if (slot) {
                slot.innerHTML = `<span class="bulk-group bulk-group-charge">
                    <button type="button" class="bulk-btn bulk-btn-primary" data-cc-sel="bulk" title="Download a processor file for the selected rows">${ICONS.file}<span>Bulk file</span></button>
                    <button type="button" class="bulk-btn bulk-btn-accent" data-cc-sel="run" title="Charge the selected rows one by one">${ICONS.bolt}<span>One by one</span></button>
                </span>`;
                slot.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-cc-sel]');
                    if (!b) return;
                    e.stopPropagation();
                    if (b.dataset.ccSel === 'bulk') startFlow('bulk', true);
                    else startIndividual(true);
                });
            }
        }
    }

    mountActions();
    if (ON_CHARGEBOOK) {
        renderResumeBanner();
        loadRecentExports();
        // Coming back to the tab after charging elsewhere: refresh the banner.
        document.addEventListener('visibilitychange', () => { if (!document.hidden) renderResumeBanner(); });
    }
})();
