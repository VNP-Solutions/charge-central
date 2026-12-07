(() => {
    // Settings (admins): processors + their child templates, and statuses.
    let statuses = [];
    const VARIANT_LABELS = {
        neutral: 'Grey', info: 'Blue', accent: 'Purple', warning: 'Amber', danger: 'Red', success: 'Green',
    };
    const DESTINATION_LABELS = { active: 'Open lists', success: 'Success', history: 'Success', declined: 'Declined', queue: 'Charging Backlog' };
    const EXPIRY_FORMATS = [
        { value: 'MM/YYYY', label: 'MM/YYYY — 08/2029' },
        { value: 'MM/YY', label: 'MM/YY — 08/29' },
        { value: 'MMYY', label: 'MMYY — 0829' },
        { value: 'YYYY-MM', label: 'YYYY-MM — 2029-08' },
        { value: 'MM-YYYY', label: 'MM-YYYY — 08-2029' },
    ];
    const DATE_FORMATS = [
        { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
        { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
        { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
    ];
    const CARD_FORMATS = [
        { value: 'digits', label: 'Digits only — 5567173980739394' },
        { value: 'spaced', label: 'Groups of 4 — 5567 1739 8073 9394' },
        { value: 'raw', label: 'As uploaded' },
    ];

    function statusVariant(name) {
        const st = statuses.find((x) => x.name === name);
        return st ? st.variant : 'neutral';
    }
    function renderStatusBadge(s, variant) {
        return `<span class="cell-badge status ${variant || statusVariant(s)}">${escapeHtml(s)}</span>`;
    }
    function authHeaders() {
        return {};
    }
    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    // ---- Custom dropdown (matches app styling; fixed-position menu) ----
    function customDropdown(el, placeholder, { searchable = false } = {}) {
        el.classList.add('cdd');
        let opts = [];
        let current = '';
        function labelFor(v) {
            const o = opts.find((x) => String(x.value) === String(v));
            return o ? o.html : null;
        }
        function build() {
            const lbl = labelFor(current);
            el.innerHTML = `
                <button type="button" class="cdd-btn" data-value="${escapeHtml(current)}">
                    <span class="cdd-label${lbl == null ? ' cdd-placeholder' : ''}">${lbl == null ? escapeHtml(placeholder) : lbl}</span>
                    <svg class="cdd-chev" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <div class="cdd-menu" hidden>
                    ${searchable ? '<input type="text" class="cdd-search" placeholder="Search fields…" autocomplete="off">' : ''}
                    ${opts.map((o) => `<button type="button" class="cdd-opt${String(o.value) === String(current) ? ' active' : ''}" data-value="${escapeHtml(o.value)}" data-search="${escapeHtml(String(o.search || o.value).toLowerCase())}">${o.html}</button>`).join('')}
                </div>`;
        }
        const api = {
            setOptions(list) { opts = list; build(); return api; },
            setValue(v) { current = v == null ? '' : String(v); build(); return api; },
            getValue() { return el.querySelector('.cdd-btn').dataset.value; },
            reset() { current = ''; build(); },
            onChange: null,
        };
        el.addEventListener('click', (e) => {
            if (e.target.closest('.cdd-search')) { e.stopPropagation(); return; }
            const opt = e.target.closest('.cdd-opt');
            if (opt) {
                current = opt.dataset.value;
                closeAllMenus();
                build();
                e.stopPropagation();
                if (api.onChange) api.onChange(current);
                return;
            }
            if (e.target.closest('.cdd-btn')) {
                e.stopPropagation();
                const menu = el.querySelector('.cdd-menu');
                const wasOpen = !menu.hidden;
                closeAllMenus();
                if (!wasOpen) {
                    openMenu(el.querySelector('.cdd-btn'), menu);
                    const search = menu.querySelector('.cdd-search');
                    if (search) setTimeout(() => search.focus(), 20);
                }
            }
        });
        el.addEventListener('input', (e) => {
            if (!e.target.matches('.cdd-search')) return;
            const q = e.target.value.trim().toLowerCase();
            el.querySelectorAll('.cdd-opt').forEach((o) => { o.hidden = q && !o.dataset.search.includes(q) && !o.textContent.toLowerCase().includes(q); });
        });
        build();
        return api;
    }
    function openMenu(btn, menu) {
        menu.hidden = false; btn.classList.add('open');
        const r = btn.getBoundingClientRect();
        menu.style.width = `${Math.max(r.width, 240)}px`;
        menu.style.left = `${Math.min(r.left, window.innerWidth - Math.max(r.width, 240) - 12)}px`;
        const mh = menu.offsetHeight;
        const below = window.innerHeight - r.bottom - 8;
        menu.style.top = (below >= mh || below >= 220) ? `${r.bottom + 4}px` : `${Math.max(8, r.top - mh - 4)}px`;
    }
    function closeAllMenus() {
        document.querySelectorAll('.cdd-menu').forEach((m) => { m.hidden = true; });
        document.querySelectorAll('.cdd-btn.open').forEach((b) => b.classList.remove('open'));
    }
    document.addEventListener('click', closeAllMenus);
    window.addEventListener('scroll', (e) => {
        if (e.target && e.target.nodeType === 1 && e.target.closest && e.target.closest('.cdd-menu')) return;
        closeAllMenus();
    }, true);
    window.addEventListener('resize', closeAllMenus);

    const toastEl = document.getElementById('toast');
    let toastTimer;
    function showToast(kind, message) {
        clearTimeout(toastTimer);
        toastEl.className = `toast ${kind}`;
        toastEl.querySelector('.toast-icon').textContent = kind === 'success' ? '✓' : '!';
        toastEl.querySelector('.toast-text').textContent = message;
        toastEl.hidden = false;
        toastEl.offsetHeight; // reflow
        toastEl.classList.add('visible');
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('visible');
            setTimeout(() => { toastEl.hidden = true; }, 300);
        }, 3500);
    }

    async function api(path, opts = {}) {
        const res = await fetch(path, {
            ...opts,
            headers: opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Request failed');
        return data;
    }

    // ============================================================
    //                    Processors
    // ============================================================
    const procList = document.getElementById('proc-list');
    const procEditor = document.getElementById('proc-editor');
    const addProcBtn = document.getElementById('add-proc-btn');
    let processors = [];
    let masterFields = []; // [{ field, label, header, required }]
    // editing: { id|null, name, columns: [{header, field, auto}], expiry_format, date_format, card_format, result_header, file_name, sheet_name, builtin }
    let editing = null;
    let fieldDDs = [];

    async function loadMasterFields() {
        try {
            const data = await api('/api/charges/columns');
            masterFields = (data.master || []).filter((c) => c.type !== 'status');
        } catch (e) { masterFields = []; }
    }

    async function loadProcessors() {
        try {
            const data = await api('/api/settings/processors?all=1');
            processors = data.items || [];
            renderProcessors();
        } catch (e) {
            procList.innerHTML = '<div class="rules-empty">Could not load processors.</div>';
        }
    }

    function procRowHtml(p) {
        const cols = p.columns.filter((c) => c.header).slice(0, 7).map((c) => `<span class="proc-col${c.field ? '' : ' blank'}" title="${escapeHtml(c.field ? `Filled from ${fieldLabel(c.field)}` : 'Exports blank')}">${escapeHtml(c.header)}</span>`).join('');
        const more = p.columns.length > 7 ? `<span class="proc-col more">+${p.columns.length - 7}</span>` : '';
        return `<div class="proc-row${p.active ? '' : ' off'}" style="--proc:${escapeHtml(p.color || '#8A93A6')}">
            <span class="proc-mark">${escapeHtml(p.name.slice(0, 1).toUpperCase())}</span>
            <div class="proc-main">
                <div class="proc-name">${escapeHtml(p.name)} ${p.builtin ? '<span class="status-row-tag">Built-in</span>' : '<span class="status-row-tag custom">Custom</span>'}</div>
                <div class="proc-meta">${p.column_count} columns · ${p.mapped_count} filled from the master template · expiry ${escapeHtml(p.expiry_format)}${p.result_header ? ` · results in “${escapeHtml(p.result_header)}”` : ''}</div>
                <div class="proc-cols">${cols}${more}</div>
            </div>
            <div class="proc-actions">
                <label class="switch" title="${p.active ? 'On — members can charge through it' : 'Off — hidden from members'}">
                    <input type="checkbox" data-proc-toggle="${escapeHtml(p.id)}" ${p.active ? 'checked' : ''} aria-label="${escapeHtml(p.name)} on/off">
                    <span class="switch-track"></span>
                </label>
                <button class="rule-delete neutral" type="button" data-proc-template="${escapeHtml(p.id)}" title="Download the blank child template">Template</button>
                <button class="rule-delete neutral" type="button" data-proc-edit="${escapeHtml(p.id)}">Edit mapping</button>
                ${p.builtin ? '' : `<button class="rule-delete" type="button" data-proc-delete="${escapeHtml(p.id)}">Delete</button>`}
            </div>
        </div>`;
    }

    function renderProcessors() {
        procList.innerHTML = processors.length ? processors.map(procRowHtml).join('') : '<div class="rules-empty">No processors yet.</div>';
    }

    function fieldLabel(field) {
        const f = masterFields.find((x) => x.field === field);
        return f ? f.label : field;
    }

    function fieldOptions() {
        return [{ value: '', html: '<span class="map-blank">Leave blank</span>', search: 'leave blank none' }].concat(masterFields.map((f) => ({
            value: f.field,
            html: `<span class="map-opt"><span>${escapeHtml(f.label)}</span>${f.header !== f.label ? `<em>${escapeHtml(f.header)}</em>` : ''}</span>`,
            search: `${f.label} ${f.header}`,
        })));
    }

    function openEditor(base) {
        editing = base;
        addProcBtn.disabled = true;
        renderEditor();
        procEditor.hidden = false;
        procEditor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function closeEditor() {
        editing = null;
        procEditor.hidden = true;
        procEditor.innerHTML = '';
        addProcBtn.disabled = false;
    }

    function renderEditor() {
        const e = editing;
        const isNew = !e.id;
        const hasColumns = e.columns && e.columns.length;
        const mapped = hasColumns ? e.columns.filter((c) => c.field).length : 0;
        const hasRes = hasColumns && e.columns.some((c) => c.field === 'reservation_id');
        procEditor.innerHTML = `
            <div class="proc-ed-head">
                <h3>${isNew ? 'New processor' : `Edit ${escapeHtml(e.name)}`}</h3>
                <button class="proc-ed-close" type="button" data-ed-cancel aria-label="Close">&times;</button>
            </div>
            <div class="proc-ed-top">
                <div class="rule-field">
                    <label for="proc-name">Processor name</label>
                    <input type="text" class="settings-input" id="proc-name" maxlength="40" placeholder="e.g. Worldpay" value="${escapeHtml(e.name || '')}" ${e.builtin ? 'disabled' : ''}>
                </div>
                <label class="proc-drop" id="proc-drop">
                    <input type="file" id="proc-file" accept=".xlsx,.xls,.csv" hidden>
                    <span class="proc-drop-icon"><svg viewBox="0 0 16 16" fill="none"><path d="M8 11V3M4.5 6.5L8 3l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.5 11v1.5A1.5 1.5 0 0 0 4 14h8a1.5 1.5 0 0 0 1.5-1.5V11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span>
                    <span class="proc-drop-text">
                        <strong>${e.file_name ? escapeHtml(e.file_name) : hasColumns ? 'Replace the child template' : 'Upload the child template'}</strong>
                        <span>Column names in the first row (.xlsx / .csv). ${hasColumns ? 'Your current mapping is replaced.' : ''}</span>
                    </span>
                </label>
            </div>
            ${hasColumns ? `
                <div class="proc-ed-summary">
                    <span class="map-chip ok">${mapped} of ${e.columns.length} columns filled from the master template</span>
                    ${hasRes ? '<span class="map-chip ok">✓ Reservation ID mapped — results can be matched</span>' : '<span class="map-chip bad">Map a column to Reservation ID — results are matched on it</span>'}
                </div>
                <div class="map-table-wrap">
                    <table class="map-table">
                        <thead><tr><th>#</th><th>Column in ${escapeHtml(e.name || 'the processor')}'s file</th><th></th><th>Filled from (master template)</th></tr></thead>
                        <tbody>
                            ${e.columns.map((c, i) => `<tr>
                                <td class="map-n">${i + 1}</td>
                                <td class="map-head">${c.header ? escapeHtml(c.header) : '<em>(no header)</em>'}${c.auto && c.field ? '<span class="map-auto" title="Matched automatically">auto</span>' : ''}</td>
                                <td class="map-arrow">←</td>
                                <td><div class="cdd map-dd" data-map-idx="${i}"></div></td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="proc-formats">
                    <div class="rule-field"><label>Card expiry as</label><div class="cdd" id="fmt-expiry"></div></div>
                    <div class="rule-field"><label>Dates as</label><div class="cdd" id="fmt-date"></div></div>
                    <div class="rule-field"><label>Card number as</label><div class="cdd" id="fmt-card"></div></div>
                    <div class="rule-field"><label>Result column in the returned file</label><div class="cdd" id="fmt-result"></div></div>
                </div>` : '<div class="proc-ed-empty">Upload the processor’s child template to map its columns.</div>'}
            <div class="rule-error" id="proc-error" role="alert" hidden></div>
            <div class="proc-ed-actions">
                <button class="btn btn-ghost" type="button" data-ed-cancel>Cancel</button>
                <button class="btn btn-primary" type="button" id="proc-save" ${hasColumns ? '' : 'disabled'}>${isNew ? 'Add processor' : 'Save changes'}</button>
            </div>`;

        if (!hasColumns) return;
        const opts = fieldOptions();
        fieldDDs = Array.from(procEditor.querySelectorAll('[data-map-idx]')).map((el) => {
            const idx = Number(el.dataset.mapIdx);
            const dd = customDropdown(el, 'Leave blank', { searchable: true }).setOptions(opts).setValue(e.columns[idx].field || '');
            dd.onChange = (v) => {
                e.columns[idx].field = v;
                e.columns[idx].auto = false;
                renderEditorSummaryOnly();
            };
            return dd;
        });
        const exp = customDropdown(procEditor.querySelector('#fmt-expiry'), 'MM/YYYY').setOptions(EXPIRY_FORMATS.map((f) => ({ value: f.value, html: escapeHtml(f.label) }))).setValue(e.expiry_format || 'MM/YYYY');
        exp.onChange = (v) => { e.expiry_format = v; };
        const dt = customDropdown(procEditor.querySelector('#fmt-date'), 'MM/DD/YYYY').setOptions(DATE_FORMATS.map((f) => ({ value: f.value, html: escapeHtml(f.label) }))).setValue(e.date_format || 'MM/DD/YYYY');
        dt.onChange = (v) => { e.date_format = v; };
        const cd = customDropdown(procEditor.querySelector('#fmt-card'), 'Digits only').setOptions(CARD_FORMATS.map((f) => ({ value: f.value, html: escapeHtml(f.label) }))).setValue(e.card_format || 'digits');
        cd.onChange = (v) => { e.card_format = v; };
        const rh = customDropdown(procEditor.querySelector('#fmt-result'), 'Detect when uploading')
            .setOptions([{ value: '', html: '<span class="map-blank">Detect when uploading</span>' }].concat(e.columns.filter((c) => c.header).map((c) => ({ value: c.header, html: escapeHtml(c.header) }))))
            .setValue(e.result_header || '');
        rh.onChange = (v) => { e.result_header = v; };
    }

    // Keep the dropdowns (and their state) — only refresh the summary chips.
    function renderEditorSummaryOnly() {
        const box = procEditor.querySelector('.proc-ed-summary');
        if (!box || !editing) return;
        const mapped = editing.columns.filter((c) => c.field).length;
        const hasRes = editing.columns.some((c) => c.field === 'reservation_id');
        box.innerHTML = `<span class="map-chip ok">${mapped} of ${editing.columns.length} columns filled from the master template</span>
            ${hasRes ? '<span class="map-chip ok">✓ Reservation ID mapped — results can be matched</span>' : '<span class="map-chip bad">Map a column to Reservation ID — results are matched on it</span>'}`;
    }

    async function parseTemplate(file) {
        const err = procEditor.querySelector('#proc-error');
        if (err) err.hidden = true;
        const nameInput = procEditor.querySelector('#proc-name');
        if (nameInput && editing) editing.name = nameInput.value.trim();
        try {
            const form = new FormData();
            form.append('file', file);
            const data = await api('/api/settings/processors/parse-template', { method: 'POST', body: form });
            editing.columns = data.columns.map((c) => ({ ...c, auto: !!c.field }));
            editing.expiry_format = data.expiry_format;
            editing.result_header = data.result_header;
            editing.file_name = data.file_name;
            editing.sheet_name = data.sheet_name;
            if (!editing.name) {
                const guess = String(data.file_name || '').replace(/\.(xlsx|xls|csv)$/i, '').replace(/[-_]+/g, ' ').replace(/child template/i, '').trim();
                if (guess) editing.name = guess.replace(/\b\w/g, (m) => m.toUpperCase());
            }
            renderEditor();
            showToast('success', `${data.mapped} of ${data.columns.length} columns matched automatically.`);
        } catch (e) {
            if (err) { err.textContent = e.message; err.hidden = false; }
        }
    }

    procEditor.addEventListener('change', (e) => {
        if (e.target.id === 'proc-file') {
            const f = e.target.files[0];
            if (f) parseTemplate(f);
        }
    });
    procEditor.addEventListener('input', (e) => {
        if (e.target.id === 'proc-name' && editing) editing.name = e.target.value;
    });
    ['dragenter', 'dragover'].forEach((evt) => procEditor.addEventListener(evt, (e) => {
        const drop = e.target.closest('#proc-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.add('drag-over');
    }));
    procEditor.addEventListener('dragleave', (e) => {
        const drop = e.target.closest('#proc-drop');
        if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('drag-over');
    });
    procEditor.addEventListener('drop', (e) => {
        const drop = e.target.closest('#proc-drop');
        if (!drop) return;
        e.preventDefault();
        drop.classList.remove('drag-over');
        const f = (e.dataTransfer.files || [])[0];
        if (f) parseTemplate(f);
    });
    procEditor.addEventListener('click', async (e) => {
        if (e.target.closest('[data-ed-cancel]')) { closeEditor(); return; }
        if (!e.target.closest('#proc-save') || !editing) return;
        const btn = procEditor.querySelector('#proc-save');
        const err = procEditor.querySelector('#proc-error');
        err.hidden = true;
        const name = (procEditor.querySelector('#proc-name').value || '').trim();
        if (!name) { err.textContent = 'Enter the processor name.'; err.hidden = false; return; }
        const payload = {
            name,
            columns: editing.columns.map((c) => ({ header: c.header, field: c.field || '' })),
            expiry_format: editing.expiry_format,
            date_format: editing.date_format,
            card_format: editing.card_format,
            result_header: editing.result_header || '',
            sheet_name: editing.sheet_name,
            template_file_name: editing.file_name,
        };
        btn.disabled = true;
        try {
            if (editing.id) {
                await api(`/api/settings/processors/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
                showToast('success', `${name} saved.`);
            } else {
                await api('/api/settings/processors', { method: 'POST', body: JSON.stringify(payload) });
                showToast('success', `${name} added — members can charge through it now.`);
            }
            closeEditor();
            await loadProcessors();
        } catch (ex) {
            err.textContent = ex.message; err.hidden = false;
            btn.disabled = false;
        }
    });

    addProcBtn.addEventListener('click', () => openEditor({
        id: null, name: '', columns: [], expiry_format: 'MM/YYYY', date_format: 'MM/DD/YYYY', card_format: 'digits', result_header: '',
    }));

    procList.addEventListener('click', async (e) => {
        const edit = e.target.closest('[data-proc-edit]');
        if (edit) {
            const p = processors.find((x) => x.id === edit.dataset.procEdit);
            if (p) openEditor({ ...p, columns: p.columns.map((c) => ({ ...c })), file_name: p.template_file_name });
            return;
        }
        const tmpl = e.target.closest('[data-proc-template]');
        if (tmpl) {
            const p = processors.find((x) => x.id === tmpl.dataset.procTemplate);
            const res = await fetch(`/api/settings/processors/${tmpl.dataset.procTemplate}/template`);
            if (!res.ok) { showToast('error', 'Could not download the template.'); return; }
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = url; a.download = `${(p ? p.name : 'processor').replace(/[^\w-]+/g, '-')}-child-template.xlsx`;
            document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
            return;
        }
        const del = e.target.closest('[data-proc-delete]');
        if (del) {
            const p = processors.find((x) => x.id === del.dataset.procDelete);
            if (!p || !window.confirm(`Delete ${p.name}? Transactions already charged through it keep its name.`)) return;
            del.disabled = true;
            try {
                await api(`/api/settings/processors/${p.id}`, { method: 'DELETE' });
                showToast('success', `${p.name} deleted.`);
                await loadProcessors();
            } catch (ex) { showToast('error', ex.message); del.disabled = false; }
        }
    });
    procList.addEventListener('change', async (e) => {
        const t = e.target.closest('[data-proc-toggle]');
        if (!t) return;
        const on = t.checked;
        t.disabled = true;
        try {
            await api(`/api/settings/processors/${t.dataset.procToggle}`, { method: 'PATCH', body: JSON.stringify({ active: on }) });
            showToast('success', on ? 'Processor switched on.' : 'Processor switched off — hidden from members.');
            await loadProcessors();
        } catch (ex) {
            t.checked = !on;
            showToast('error', ex.message);
        } finally { t.disabled = false; }
    });

    // ============================================================
    //                    Statuses
    // ============================================================
    const statusesList = document.getElementById('statuses-list');
    const addStatusBtn = document.getElementById('add-status-btn');
    const statusAddPanel = document.getElementById('status-add');
    const statusNameInput = document.getElementById('status-name');
    const statusSaveBtn = document.getElementById('status-save');
    const statusErrEl = document.getElementById('status-error');
    const variantDD = customDropdown(document.getElementById('status-variant'), 'Pick a colour');
    const destinationDD = customDropdown(document.getElementById('status-destination'), 'Where they live');
    variantDD.setOptions(Object.keys(VARIANT_LABELS).map((v) => ({ value: v, html: renderStatusBadge(VARIANT_LABELS[v], v) })));
    destinationDD.setOptions(['active', 'success', 'declined'].map((d) => ({ value: d, html: escapeHtml(DESTINATION_LABELS[d]) })));

    async function loadStatuses() {
        try {
            const data = await api('/api/statuses');
            statuses = data.items || [];
            renderStatuses();
        } catch (e) {
            statusesList.innerHTML = '<div class="rules-empty">Could not load statuses.</div>';
        }
    }

    function statusRowHtml(st) {
        const where = DESTINATION_LABELS[st.destination] || '';
        const action = st.custom
            ? `<button class="rule-delete" type="button" data-status-id="${escapeHtml(st.id)}" data-status-name="${escapeHtml(st.name)}" title="Remove status">Remove</button>`
            : '<span class="status-row-tag">Built-in</span>';
        return `<div class="rule-row">${renderStatusBadge(st.name, st.variant)}<span class="status-row-meta">${escapeHtml(where)}</span>${action}</div>`;
    }

    function renderStatuses() {
        const custom = statuses.filter((st) => st.custom);
        const builtIn = statuses.filter((st) => !st.custom);
        statusesList.innerHTML = `
            <div class="status-group-label">Built-in</div>
            ${builtIn.map(statusRowHtml).join('')}
            <div class="status-group-label">Custom</div>
            ${custom.length ? custom.map(statusRowHtml).join('') : '<div class="rules-empty">No custom statuses yet.</div>'}`;
    }

    function openStatusAdd() {
        statusErrEl.hidden = true;
        statusNameInput.value = '';
        variantDD.reset();
        destinationDD.reset();
        statusAddPanel.hidden = false;
        addStatusBtn.disabled = true;
        statusNameInput.focus();
    }
    function closeStatusAdd() {
        statusAddPanel.hidden = true;
        addStatusBtn.disabled = false;
    }
    addStatusBtn.addEventListener('click', openStatusAdd);
    document.getElementById('status-cancel').addEventListener('click', closeStatusAdd);

    statusSaveBtn.addEventListener('click', async () => {
        const name = statusNameInput.value.trim();
        const variant = variantDD.getValue() || 'neutral';
        const destination = destinationDD.getValue() || 'active';
        statusErrEl.hidden = true;
        if (!name) { statusErrEl.textContent = 'Enter a status name.'; statusErrEl.hidden = false; return; }
        statusSaveBtn.disabled = true;
        try {
            await api('/api/settings/statuses', { method: 'POST', body: JSON.stringify({ name, variant, destination }) });
            closeStatusAdd();
            showToast('success', `"${name}" added.`);
            await loadStatuses();
        } catch (e) {
            statusErrEl.textContent = e.message; statusErrEl.hidden = false;
        } finally {
            statusSaveBtn.disabled = false;
        }
    });
    statusNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') statusSaveBtn.click(); });

    statusesList.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-status-id]');
        if (!btn) return;
        btn.disabled = true;
        try {
            await api(`/api/settings/statuses/${btn.dataset.statusId}`, { method: 'DELETE' });
            showToast('success', `"${btn.dataset.statusName}" removed.`);
            await loadStatuses();
        } catch (err) {
            showToast('error', err.message);
            btn.disabled = false;
        }
    });

    // ============================================================
    //                    Master template fields
    // ============================================================
    const fieldsList = document.getElementById('fields-list');
    const fieldAddPanel = document.getElementById('field-add');
    const addFieldBtn = document.getElementById('add-field-btn');
    const fieldLabelInput = document.getElementById('field-label');
    const fieldKeyInput = document.getElementById('field-key');
    const fieldAuto = document.getElementById('field-auto');
    const fieldErr = document.getElementById('field-error');
    const fieldSave = document.getElementById('field-save');
    const typeDD = customDropdown(document.getElementById('field-type'), 'Pick a type');
    let fieldTypes = [];
    let keyEdited = false;

    function slugify(label) {
        return String(label || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
            .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 48);
    }
    const typeLabel = (id) => (fieldTypes.find((t) => t.id === id) || {}).label || id;

    async function loadFields() {
        try {
            const data = await api('/api/settings/fields');
            fieldTypes = data.types || [];
            typeDD.setOptions(fieldTypes.map((t) => ({ value: t.id, html: escapeHtml(t.label), search: t.label })));
            document.getElementById('fields-builtin-note').textContent = `The template has ${data.builtin_count} built-in columns.`;
            const rows = (data.custom || []).map((f) => `<div class="rule-row field-row">
                    <span class="field-name">${escapeHtml(f.label)}</span>
                    <code class="field-key">${escapeHtml(f.field)}</code>
                    <span class="status-row-tag custom">${escapeHtml(typeLabel(f.type))}</span>
                    <button class="rule-delete" type="button" data-field-id="${escapeHtml(f.id)}" data-field-label="${escapeHtml(f.label)}">Remove</button>
                </div>`).join('');
            fieldsList.innerHTML = rows || '<div class="rules-empty">No custom fields yet. Built-in columns can’t be removed.</div>';
        } catch (e) {
            fieldsList.innerHTML = '<div class="rules-empty">Could not load fields.</div>';
        }
    }

    function openFieldAdd() {
        fieldErr.hidden = true;
        fieldLabelInput.value = '';
        fieldKeyInput.value = '';
        keyEdited = false;
        fieldAuto.hidden = false;
        typeDD.setValue('text');
        fieldAddPanel.hidden = false;
        addFieldBtn.disabled = true;
        fieldLabelInput.focus();
    }
    function closeFieldAdd() { fieldAddPanel.hidden = true; addFieldBtn.disabled = false; }
    addFieldBtn.addEventListener('click', openFieldAdd);
    document.getElementById('field-cancel').addEventListener('click', closeFieldAdd);
    fieldLabelInput.addEventListener('input', () => { if (!keyEdited) fieldKeyInput.value = slugify(fieldLabelInput.value); });
    fieldKeyInput.addEventListener('input', () => {
        keyEdited = fieldKeyInput.value.trim() !== '';
        fieldAuto.hidden = keyEdited;
        if (!keyEdited) fieldKeyInput.value = slugify(fieldLabelInput.value);
    });
    fieldKeyInput.addEventListener('blur', () => { fieldKeyInput.value = slugify(fieldKeyInput.value) || slugify(fieldLabelInput.value); });
    fieldSave.addEventListener('click', async () => {
        fieldErr.hidden = true;
        const label = fieldLabelInput.value.trim();
        if (!label) { fieldErr.textContent = 'Enter a display name.'; fieldErr.hidden = false; return; }
        fieldSave.disabled = true;
        try {
            await api('/api/settings/fields', { method: 'POST', body: JSON.stringify({ label, field: slugify(fieldKeyInput.value) || slugify(label), type: typeDD.getValue() || 'text' }) });
            closeFieldAdd();
            showToast('success', `"${label}" added to the master template.`);
            await loadFields();
        } catch (e) {
            fieldErr.textContent = e.message; fieldErr.hidden = false;
        } finally { fieldSave.disabled = false; }
    });
    [fieldLabelInput, fieldKeyInput].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') fieldSave.click(); }));
    fieldsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-field-id]');
        if (!btn) return;
        if (!window.confirm(`Remove "${btn.dataset.fieldLabelInput}" from the master template? Values already saved on transactions are kept, so adding it back restores them.`)) return;
        btn.disabled = true;
        try {
            await api(`/api/settings/fields/${btn.dataset.fieldId}`, { method: 'DELETE' });
            showToast('success', `"${btn.dataset.fieldLabelInput}" removed.`);
            await loadFields();
        } catch (err) { showToast('error', err.message); btn.disabled = false; }
    });
    document.getElementById('fields-template-btn').addEventListener('click', async () => {
        const res = await fetch('/api/charges/templates/batch');
        if (!res.ok) { showToast('error', 'Could not download the template.'); return; }
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url; a.download = 'charge-utility-master-template.xlsx';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    });

    loadMasterFields().then(loadProcessors);
    loadStatuses();
    loadFields();
})();
