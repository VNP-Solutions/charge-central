(() => {
    // Processor DB: properties × processors, Active / Requested / Closed /
    // Not created. Admins upload the whole DB, or change one status inline.
    const ROLE = localStorage.getItem('auth_role') || '';
    const IS_ADMIN = ROLE === 'admin';
    const $ = (id) => document.getElementById(id);
    const STATUSES = ['Active', 'Requested', 'Closed', 'Not created'];
    const STATUS_FILTERS = [
        { value: '', label: 'Any' },
        { value: 'Active', label: 'Active' },
        { value: 'Requested', label: 'Requested' },
        { value: 'Closed', label: 'Closed' },
        { value: 'Not created', label: 'Not created' },
        { value: 'none_active', label: 'No active processor' },
    ];

    const state = { q: new URLSearchParams(location.search).get('q') || '', processor: '', status: '', page: 1, limit: 50, total: 0, items: [], processors: [], filters: {}, sort: null };

    // Table columns. `key` is what the API filters / sorts on; processor
    // columns are 'proc:<name>' and filter by status.
    const BASE_COLS = [
        { key: 'property_name', label: 'Property' },
        { key: 'hotel_id', label: 'Hotel ID' },
        { key: 'property_identifier', label: 'Property Identifier' },
        { key: 'city', label: 'City' },
        { key: 'state', label: 'State' },
    ];
    const BLANK = '__BLANK__';
    const FUNNEL = '<svg viewBox="0 0 16 16" fill="none"><path d="M2 3.5h12L9.5 9v4l-3-1.5V9L2 3.5z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    const FUNNEL_ON = '<svg viewBox="0 0 16 16"><path d="M2 3.5h12L9.5 9v4l-3-1.5V9L2 3.5z" fill="currentColor"/></svg>';
    const ICON_ASC = '<svg viewBox="0 0 16 16" fill="none"><path d="M3 4h6M3 8h4M3 12h2M11 4v9M9 11l2 2 2-2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const ICON_DESC = '<svg viewBox="0 0 16 16" fill="none"><path d="M3 4h2M3 8h4M3 12h6M11 13V4M9 6l2-2 2 2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const ICON_SEARCH = '<svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    let seq = 0;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const int = (n) => Number(n || 0).toLocaleString();
    const cls = (s) => (s === 'Active' ? 'active' : s === 'Requested' ? 'requested' : s === 'Closed' ? 'closed' : 'none');

    let toastTimer;
    function toast(kind, message) {
        const el = $('toast');
        clearTimeout(toastTimer);
        el.className = `toast ${kind}`;
        el.querySelector('.toast-icon').textContent = kind === 'success' ? '✓' : '!';
        el.querySelector('.toast-text').textContent = message;
        el.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        el.offsetHeight;
        el.classList.add('visible');
        toastTimer = setTimeout(() => { el.classList.remove('visible'); setTimeout(() => { el.hidden = true; }, 300); }, 4000);
    }

    async function download(path, name) {
        const res = await fetch(path);
        if (!res.ok) { toast('error', 'Download failed.'); return; }
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ===== Stats =====
    async function loadStats() {
        try {
            const res = await fetch('/api/processor-db/stats');
            if (!res.ok) return;
            const s = await res.json();
            const pct = (n) => (s.total ? (n / s.total) * 100 : 0);
            const bars = s.by_processor.map((p) => `
                <div class="pdb-proc-stat${p.enabled ? '' : ' off'}" style="--proc:${esc(p.color || '#8A93A6')}">
                    <div class="pdb-proc-head"><span class="pdb-proc-mark">${esc(p.name.slice(0, 1))}</span><span class="pdb-proc-name">${esc(p.name)}</span><span class="pdb-proc-n">${int(p.active)} active</span></div>
                    <div class="pdb-bar">
                        <span class="active" style="width:${pct(p.active)}%"></span>
                        <span class="requested" style="width:${pct(p.requested)}%"></span>
                        <span class="closed" style="width:${pct(p.closed)}%"></span>
                    </div>
                    <div class="pdb-proc-meta">${int(p.requested)} requested · ${int(p.closed)} closed · ${int(p.not_created)} not created${p.enabled ? '' : ' · <em>off in Settings</em>'}</div>
                </div>`).join('');
            $('pdb-stats').innerHTML = `
                <div class="stat-card"><div class="stat-label">Properties</div><div class="stat-value">${int(s.total)}</div></div>
                <div class="stat-card pdb-good"><div class="stat-label">Chargeable</div><div class="stat-value">${int(s.any_active)}</div><div class="stat-sub">At least one Active processor</div></div>
                <div class="stat-card pdb-bad"><div class="stat-label">No active processor</div><div class="stat-value">${int(s.none_active)}</div><div class="stat-sub">Can't be charged yet</div></div>
                <div class="stat-card pdb-procs">${bars}</div>`;
        } catch (e) { /* stats are optional */ }
    }

    // ===== Filters =====
    function renderChips() {
        const procChips = [{ name: '' }, ...state.processors].map((p) => `<button type="button" class="pdb-chip${state.processor === p.name ? ' on' : ''}" data-proc="${esc(p.name)}"${p.color ? ` style="--proc:${esc(p.color)}"` : ''}>${p.name ? `<span class="proc-dot"></span>${esc(p.name)}` : 'All processors'}</button>`).join('');
        $('pdb-proc-chips').innerHTML = procChips;
        $('pdb-status-chips').innerHTML = STATUS_FILTERS
            .filter((f) => f.value !== 'none_active' || !state.processor)
            .map((f) => `<button type="button" class="pdb-chip status ${f.value ? cls(f.value === 'none_active' ? '' : f.value) : ''}${state.status === f.value ? ' on' : ''}" data-status="${esc(f.value)}">${esc(f.label)}</button>`).join('');
    }

    // ===== Table =====
    function renderTable() {
        const procs = state.processors;
        const th = (key, label, extra = '') => {
            const on = !!state.filters[key] || (state.sort && state.sort.key === key);
            return `<th${extra}><span class="pdb-th">${label}<button type="button" class="filter-btn${on ? ' active' : ''}" data-filter="${esc(key)}" aria-label="Filter ${esc(label)}">${state.filters[key] ? FUNNEL_ON : FUNNEL}</button></span></th>`;
        };
        $('pdb-head').innerHTML = BASE_COLS.map((c) => th(c.key, esc(c.label))).join('')
            + procs.map((p) => th(`proc:${p.name}`, `<span class="proc-dot"></span>${esc(p.name)}`, ` class="pdb-proc-col" style="--proc:${esc(p.color || '#8A93A6')}"`)).join('')
            + th('source', 'Source');
        $('pdb-clear').hidden = !Object.keys(state.filters).length && !state.sort;
        if (!state.items.length) {
            $('pdb-body').innerHTML = `<tr><td colspan="${6 + procs.length}"><div class="data-empty">No properties match.</div></td></tr>`;
            return;
        }
        $('pdb-body').innerHTML = state.items.map((r) => `
            <tr data-id="${esc(r.id)}">
                <td class="pdb-prop"><div class="pdb-prop-name">${esc(r.property_name || '—')}</div>${r.descriptor ? `<div class="pdb-prop-sub">${esc(r.descriptor)}</div>` : ''}</td>
                <td class="pdb-mono">${esc(r.hotel_id || '—')}</td>
                <td class="pdb-mono">${esc(r.property_identifier || '—')}</td>
                <td class="pdb-loc">${esc(r.city || '—')}</td>
                <td class="pdb-loc">${esc(r.state || '—')}</td>
                ${procs.map((p) => {
                    const s = (r.processor_status || {})[p.name] || '';
                    return `<td><button type="button" class="pdb-pill ${cls(s)}" data-set="${esc(p.name)}" ${IS_ADMIN ? '' : 'disabled'} title="${IS_ADMIN ? 'Change status' : ''}">${esc(s || 'Not created')}</button></td>`;
                }).join('')}
                <td class="pdb-src">${esc(r.source || '')}</td>
            </tr>`).join('');
    }

    function renderPagination() {
        const pages = Math.max(1, Math.ceil(state.total / state.limit));
        const from = state.total ? (state.page - 1) * state.limit + 1 : 0;
        const to = Math.min(state.page * state.limit, state.total);
        $('pdb-pagination').innerHTML = `
            <div class="pagination-info">Showing ${int(from)}–${int(to)} of ${int(state.total)}</div>
            <div class="pagination-controls">
                <button class="page-btn" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>‹</button>
                <span class="pdb-page">Page ${state.page} of ${int(pages)}</span>
                <button class="page-btn" data-page="${state.page + 1}" ${state.page >= pages ? 'disabled' : ''}>›</button>
            </div>`;
    }

    async function load() {
        const my = ++seq;
        $('pdb-body').classList.add('loading');
        try {
            const res = await fetch('/api/processor-db/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(queryBody({ page: state.page, limit: state.limit, sort: state.sort })),
            });
            if (!res.ok) throw new Error('Could not load the Processor DB.');
            const data = await res.json();
            if (my !== seq) return;
            state.items = data.items;
            state.total = data.total;
            if (!state.processors.length) { state.processors = data.processors; renderChips(); }
            renderTable();
            renderPagination();
        } catch (e) {
            toast('error', e.message);
        } finally {
            if (my === seq) $('pdb-body').classList.remove('loading');
        }
    }

    function queryBody(extra) {
        return { q: state.q || undefined, processor: state.processor || undefined, status: state.status || undefined, filters: state.filters, ...extra };
    }

    // ===== Column filters (same popover as the transaction tables) =====
    const pop = $('pdb-filter-popover');
    let popCtx = null; // { key, label, isProc, anchor, values, total, blanks, selected:Set|null, search, sort, loading }

    function colLabel(key) {
        if (key.startsWith('proc:')) return key.slice(5);
        const c = BASE_COLS.find((x) => x.key === key);
        return c ? c.label : 'Source';
    }

    async function loadValues() {
        if (!popCtx) return;
        const ctx = popCtx;
        ctx.loading = true;
        renderPop();
        try {
            const res = await fetch(`/api/processor-db/distinct/${encodeURIComponent(ctx.key)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...queryBody(), valueSearch: ctx.search || undefined }),
            });
            const data = await res.json();
            if (popCtx !== ctx) return;
            ctx.values = (data.blanks && !ctx.search ? [BLANK] : []).concat(data.values || []);
            ctx.total = (data.total || 0) + (data.blanks && !ctx.search ? 1 : 0);
        } catch (e) {
            ctx.values = [];
        }
        ctx.loading = false;
        renderPop();
    }

    function renderPop() {
        if (!popCtx) return;
        const c = popCtx;
        const prevBody = pop.querySelector('.filter-popover-body');
        const scroll = prevBody ? prevBody.scrollTop : 0;
        const searchEl = pop.querySelector('[data-pf="search"]');
        const focused = searchEl && document.activeElement === searchEl;
        const checked = (v) => !c.selected || c.selected.has(String(v));
        const label = (v) => (v === BLANK ? '(Blanks)' : esc(v));
        const opts = c.loading
            ? '<div class="filter-loading">Loading values…</div>'
            : (c.values.length
                ? c.values.map((v) => `<label class="filter-check${v === BLANK ? ' filter-check-blank' : ''}">
                        <input type="checkbox" data-pf="toggle" data-value="${esc(v)}" ${checked(v) ? 'checked' : ''}>
                        <span class="filter-check-box"></span>
                        <span class="filter-check-label">${c.isProc ? `<span class="pdb-pill ${cls(v === 'Not created' ? '' : v)}">${esc(v)}</span>` : label(v)}</span>
                    </label>`).join('')
                : '<div class="filter-empty">No values found</div>');
        const count = c.selected ? c.selected.size : c.total;
        pop.innerHTML = `
            <div class="filter-popover-header">${esc(c.label)}</div>
            <div class="filter-popover-body">
                ${c.isProc ? '' : `<div class="filter-sort-section">
                    <button class="filter-sort-btn${c.sort === 'asc' ? ' active' : ''}" data-pf="sort" data-dir="asc">${ICON_ASC}<span>Sort A to Z</span></button>
                    <button class="filter-sort-btn${c.sort === 'desc' ? ' active' : ''}" data-pf="sort" data-dir="desc">${ICON_DESC}<span>Sort Z to A</span></button>
                </div>`}
                <div class="filter-section">
                    <div class="filter-section-label">${c.isProc ? 'Show statuses' : 'Filter by Value'}</div>
                    ${c.isProc ? '' : `<div class="filter-search-wrap">
                        <span class="filter-search-icon">${ICON_SEARCH}</span>
                        <input type="text" class="filter-search-input" placeholder="Search..." data-pf="search" value="${esc(c.search || '')}">
                    </div>`}
                    <div class="filter-actions-row">
                        <div class="filter-actions-left">
                            <button class="filter-link primary" data-pf="all">Select All</button>
                            <button class="filter-link" data-pf="none">Clear</button>
                        </div>
                        <span class="filter-count">${c.total ? `${count} / ${c.total}` : '—'}</span>
                    </div>
                    <div class="filter-checkboxes">${opts}</div>
                </div>
            </div>
            <div class="filter-popover-footer">
                ${state.filters[c.key] || (state.sort && state.sort.key === c.key) ? '<button class="filter-link" data-pf="clear">Clear filter</button>' : ''}
                <button class="filter-apply-btn" data-pf="apply">Apply Filter</button>
            </div>`;
        placePop();
        const body = pop.querySelector('.filter-popover-body');
        if (body) body.scrollTop = scroll;
        if (focused) {
            const next = pop.querySelector('[data-pf="search"]');
            if (next) { next.focus({ preventScroll: true }); next.setSelectionRange(next.value.length, next.value.length); }
        }
    }

    function placePop() {
        if (!popCtx) return;
        const r = popCtx.anchor.getBoundingClientRect();
        const w = 320;
        const margin = 12;
        let left = Math.min(Math.max(margin, r.left - 8), window.innerWidth - w - margin);
        const below = window.innerHeight - r.bottom - margin - 6;
        const above = r.top - margin - 6;
        const useBelow = below >= above || below >= 280;
        const head = pop.querySelector('.filter-popover-header');
        const foot = pop.querySelector('.filter-popover-footer');
        const body = pop.querySelector('.filter-popover-body');
        const avail = useBelow ? below : above;
        if (body) body.style.maxHeight = `${Math.max(120, avail - (head ? head.offsetHeight : 0) - (foot ? foot.offsetHeight : 0))}px`;
        pop.style.left = `${left}px`;
        pop.style.top = useBelow ? `${r.bottom + 6}px` : `${Math.max(margin, r.top - 6 - pop.offsetHeight)}px`;
    }

    function openPop(key, anchor) {
        const existing = state.filters[key];
        popCtx = {
            key,
            label: colLabel(key),
            isProc: key.startsWith('proc:'),
            anchor,
            values: [],
            total: 0,
            selected: existing ? new Set(existing.value.map(String)) : null,
            search: '',
            sort: state.sort && state.sort.key === key ? state.sort.dir : null,
            loading: true,
        };
        pop.hidden = false;
        renderPop();
        // eslint-disable-next-line no-unused-expressions
        pop.offsetHeight;
        pop.classList.add('visible');
        loadValues();
    }
    function closePop() {
        popCtx = null;
        pop.classList.remove('visible');
        setTimeout(() => { if (!popCtx) pop.hidden = true; }, 180);
    }

    let popSearchTimer;
    pop.addEventListener('input', (e) => {
        if (!popCtx || e.target.dataset.pf !== 'search') return;
        clearTimeout(popSearchTimer);
        popSearchTimer = setTimeout(() => { if (popCtx) { popCtx.search = e.target.value.trim(); loadValues(); } }, 250);
    });
    pop.addEventListener('change', (e) => {
        if (!popCtx || e.target.dataset.pf !== 'toggle') return;
        const c = popCtx;
        if (!c.selected) c.selected = new Set(c.values.map(String));
        if (e.target.checked) c.selected.add(e.target.dataset.value); else c.selected.delete(e.target.dataset.value);
        renderPop();
    });
    pop.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('[data-pf]');
        if (!b || !popCtx) return;
        const c = popCtx;
        const act = b.dataset.pf;
        if (act === 'sort') { c.sort = c.sort === b.dataset.dir ? null : b.dataset.dir; renderPop(); }
        else if (act === 'all') { c.selected = null; renderPop(); }
        else if (act === 'none') { c.selected = new Set(); renderPop(); }
        else if (act === 'clear') {
            delete state.filters[c.key];
            if (state.sort && state.sort.key === c.key) state.sort = null;
            closePop(); state.page = 1; load();
        } else if (act === 'apply') {
            // Everything ticked (and not narrowed by a search) = no filter.
            const all = !c.selected || (!c.search && c.selected.size >= c.values.length && c.values.every((v) => c.selected.has(String(v))));
            if (all) delete state.filters[c.key];
            else state.filters[c.key] = { op: 'in', value: Array.from(c.selected) };
            if (c.sort) state.sort = { key: c.key, dir: c.sort };
            else if (state.sort && state.sort.key === c.key) state.sort = null;
            closePop(); state.page = 1; load();
        }
    });
    document.addEventListener('click', (e) => {
        const fb = e.target.closest('[data-filter]');
        if (fb) {
            e.stopPropagation();
            if (popCtx && popCtx.key === fb.dataset.filter) { closePop(); return; }
            openPop(fb.dataset.filter, fb);
            return;
        }
        if (popCtx && !pop.contains(e.target)) closePop();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && popCtx) closePop(); });
    window.addEventListener('resize', () => { if (popCtx) placePop(); });
    document.querySelector('.pdb-table-wrap').addEventListener('scroll', () => { if (popCtx) placePop(); });
    $('pdb-clear').addEventListener('click', () => { state.filters = {}; state.sort = null; state.page = 1; load(); });

    // ===== Inline status change (admins) =====
    const menu = $('pdb-menu');
    let menuCtx = null;
    function openMenu(btn) {
        const tr = btn.closest('tr');
        menuCtx = { id: tr.dataset.id, processor: btn.dataset.set, btn };
        const cur = btn.textContent.trim();
        menu.innerHTML = `<div class="pdb-menu-head">${esc(menuCtx.processor)}</div>${STATUSES.map((s) => `<button type="button" class="pdb-menu-opt" data-status="${esc(s)}"><span class="pdb-pill ${cls(s === 'Not created' ? '' : s)}">${esc(s)}</span>${s === cur ? '<span class="pdb-menu-check">✓</span>' : ''}</button>`).join('')}`;
        menu.hidden = false;
        const r = btn.getBoundingClientRect();
        menu.style.top = `${Math.min(r.bottom + 6, window.innerHeight - menu.offsetHeight - 10)}px`;
        menu.style.left = `${Math.min(r.left, window.innerWidth - menu.offsetWidth - 10)}px`;
    }
    function closeMenu() { menu.hidden = true; menuCtx = null; }
    menu.addEventListener('click', async (e) => {
        const opt = e.target.closest('[data-status]');
        if (!opt || !menuCtx) return;
        const ctx = menuCtx;
        closeMenu();
        try {
            const res = await fetch(`/api/processor-db/${ctx.id}/status`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ processor: ctx.processor, status: opt.dataset.status }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not save.');
            const i = state.items.findIndex((x) => x.id === ctx.id);
            if (i !== -1) state.items[i] = data.item;
            renderTable();
            loadStats();
            toast('success', `${ctx.processor}: ${opt.dataset.status} — charging updates right away.`);
        } catch (err) { toast('error', err.message); }
    });
    document.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-set]');
        if (pill && !pill.disabled) { e.stopPropagation(); openMenu(pill); return; }
        if (!menu.hidden && !menu.contains(e.target)) closeMenu();
        const proc = e.target.closest('[data-proc]');
        if (proc && proc.closest('#pdb-proc-chips')) { state.processor = proc.dataset.proc; if (state.processor && state.status === 'none_active') state.status = ''; state.page = 1; renderChips(); load(); return; }
        const st = e.target.closest('[data-status]');
        if (st && st.closest('#pdb-status-chips')) { state.status = st.dataset.status; state.page = 1; renderChips(); load(); return; }
        const pg = e.target.closest('[data-page]');
        if (pg && !pg.disabled && pg.closest('#pdb-pagination')) { state.page = Number(pg.dataset.page); load(); document.querySelector('.pdb-table-wrap').scrollTop = 0; }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    window.addEventListener('scroll', (e) => { if (!pop.contains(e.target)) closeMenu(); }, true);

    let searchTimer;
    $('pdb-search').value = state.q;
    $('pdb-search').addEventListener('input', (e) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load(); }, 250);
    });

    // ===== Upload / template / export =====
    if (!IS_ADMIN) document.querySelectorAll('.admin-only').forEach((el) => { el.hidden = true; });
    $('pdb-template').addEventListener('click', () => download('/api/processor-db/template', 'processor-db-template.xlsx'));
    $('pdb-export').addEventListener('click', () => download('/api/processor-db/export', `processor-db-${new Date().toISOString().slice(0, 10)}.xlsx`));
    $('pdb-upload').addEventListener('click', () => $('pdb-file').click());
    $('pdb-file').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (!window.confirm(`Replace the whole Processor DB with "${file.name}"?\n\nEvery property and status is replaced by the file's contents (use Export first if you want a copy of the current data).`)) return;
        const btn = $('pdb-upload');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-mini-spinner"></span>Importing…';
        try {
            const form = new FormData();
            form.append('file', file);
            const res = await fetch('/api/processor-db/upload', { method: 'POST', body: form });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Upload failed.');
            const notes = [];
            if (data.skipped) notes.push(`${data.skipped} row${data.skipped === 1 ? '' : 's'} skipped (no Hotel ID / Property Identifier)`);
            if (data.unknown_columns && data.unknown_columns.length) notes.push(`columns kept as extra info: ${data.unknown_columns.join(', ')}`);
            toast('success', `Imported ${int(data.imported)} properties.${notes.length ? ` ${notes.join('; ')}.` : ''}`);
            state.page = 1;
            state.processors = [];
            load();
            loadStats();
        } catch (err) {
            toast('error', err.message);
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    });

    renderChips();
    loadStats();
    load();
})();
