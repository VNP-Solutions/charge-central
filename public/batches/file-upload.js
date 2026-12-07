(() => {
    // ============== The Charge Utility master template ==============
    // Loaded from /api/charges/columns so the page and the server always agree
    // on which columns exist and which five are required.
    let MASTER = [];          // [{ header, field, label, required, aliases, match }]
    const columnsReady = fetch('/api/charges/columns')
        .then((r) => (r.ok ? r.json() : { master: [] }))
        .then((d) => { MASTER = d.master || []; })
        .catch(() => { MASTER = []; });
    const HEADER_ANCHORS = ['reservation id', 'ota id', 'card number', 'cvv', 'expiry date', 'property name'];
    const key = (h) => String(h == null ? '' : h).replace(/\s+/g, ' ').trim().toLowerCase();
    function columnFor(header) {
        const k = key(header);
        if (!k) return null;
        return MASTER.find((c) => key(c.header) === k || (c.aliases || []).some((a) => key(a) === k))
            || MASTER.find((c) => c.match === 'prefix' && k.startsWith(key(c.header)))
            || null;
    }

    const FILE_ICONS = {
        xlsx: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9 13l6 6M15 13l-6 6"/></svg>',
        xls:  '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9 13l6 6M15 13l-6 6"/></svg>',
        csv:  '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 14h8M8 17h5"/></svg>',
        default: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
    };

    const AVATAR_PALETTE = [
        ['#FFD200', '#E0B500'],
        ['#6FA8FF', '#3D7BD9'],
        ['#4CD295', '#1F8C5A'],
        ['#FF8A65', '#D2553A'],
        ['#B084EF', '#7C50C4'],
        ['#F5A623', '#C97F11'],
    ];

    const ICONS = {
        check: '<svg viewBox="0 0 16 16"><path d="M3 8L7 12L13 5"/></svg>',
        cross: '<svg viewBox="0 0 16 16"><path d="M4 4L12 12M12 4L4 12"/></svg>',
    };

    // ============== DOM refs ==============
    const tbody = document.getElementById('files-tbody');
    const filesCount = document.getElementById('files-count');
    const searchInput = document.getElementById('search-input');
    const selectAll = document.getElementById('select-all');

    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');

    const toastEl = document.getElementById('toast');

    const modalBackdrop = document.getElementById('upload-modal');
    const modal = document.getElementById('modal');
    const modalTitle = document.getElementById('modal-title');
    const modalSubtitle = document.getElementById('modal-subtitle');
    const modalProgressBar = document.getElementById('modal-progress-bar');
    const modalProgressText = document.getElementById('modal-progress-text');
    const modalErrors = document.getElementById('modal-errors');
    const modalErrorsTitle = document.getElementById('modal-errors-title');
    const modalErrorsList = document.getElementById('modal-errors-list');
    const modalActions = document.getElementById('modal-actions');
    const modalClose = document.getElementById('modal-close');

    // Batch management (upload / trash / restore / delete) is for managers + super
    // admins; other roles who follow a Batch link get a read-only list.
    const ROLE = localStorage.getItem('auth_role') || sessionStorage.getItem('auth_role') || '';
    const CAN_MANAGE = ['super_admin', 'manager'].includes(ROLE);
    if (!CAN_MANAGE && dropzone) dropzone.hidden = true;

    // ============== Auth helper ==============
    // The session travels in HttpOnly cookies, sent automatically on every
    // same-origin request — there is no token to attach.
    function authHeaders() {
        return {};
    }

    // ============== Template download ==============
    (function initTemplateDownload() {
        const btn = document.getElementById('tmpl-btn');
        if (!btn) return;
        btn.addEventListener('click', async () => {
            try {
                const res = await fetch('/api/charges/templates/batch', { headers: authHeaders() });
                if (!res.ok) throw new Error('Download failed');
                const url = URL.createObjectURL(await res.blob());
                const a = document.createElement('a');
                a.href = url; a.download = 'charge-utility-master-template.xlsx'; document.body.appendChild(a); a.click();
                a.remove(); URL.revokeObjectURL(url);
            } catch (err) {
                showToast('error', 'Could not download the template.');
            }
        });
    })();

    // ============== File list rendering ==============
    const PAGE_SIZE = 20;
    let currentFiles = [];
    let totalFiles = 0;
    let currentPage = 1;
    let searchQuery = '';
    let viewTab = 'batches'; // 'batches' | 'issues' | 'trash'
    let viewTrash = false;   // viewTab === 'trash'
    let loadSeq = 0; // guards against stale responses outpacing fresh ones
    const paginationEl = document.getElementById('files-pagination');
    const searchEl = document.getElementById('search');

    function avatarFromName(name) {
        const initials = String(name || '?')
            .split(/\s+/)
            .map((p) => p[0])
            .filter(Boolean)
            .slice(0, 2)
            .join('')
            .toUpperCase() || '?';
        const hash = Array.from(name || '?').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const palette = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
        return { initials, gradient: `linear-gradient(135deg, ${palette[0]} 0%, ${palette[1]} 100%)` };
    }

    function formatBytes(bytes) {
        if (!bytes && bytes !== 0) return '—';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    // Charging progress: a stacked bar of where the batch's rows are now.
    function renderProgress(file) {
        const p = file.progress;
        if (!p) return '<span class="progress-empty">—</span>';
        const total = p.ready + p.sent + p.success + p.failed + p.other;
        if (!total) return '<span class="progress-empty">—</span>';
        const seg = (n, cls) => (n ? `<span class="bp-seg ${cls}" style="width:${(n / total) * 100}%"></span>` : '');
        const done = p.success + p.failed;
        const pct = Math.round((done / total) * 100);
        const bits = [];
        if (p.ready) bits.push(`${p.ready} ready`);
        if (p.sent) bits.push(`${p.sent} sent`);
        if (p.success) bits.push(`<span class="bp-ok">${p.success} ✓</span>`);
        if (p.failed) bits.push(`<span class="bp-bad">${p.failed} ✕</span>`);
        return `<div class="batch-progress" title="${pct}% charged or declined">
                <div class="bp-bar">${seg(p.success, 'ok')}${seg(p.failed, 'bad')}${seg(p.sent, 'sent')}${seg(p.ready, 'ready')}${seg(p.other, 'other')}</div>
                <div class="bp-text">${bits.join(' · ')}</div>
            </div>`;
    }

    function renderTemplateTag(type) {
        if (type !== 'OTA_POST' && type !== 'OTA') return '<span style="opacity:0.4">—</span>';
        const label = type === 'OTA_POST' ? 'OTA POST' : 'OTA';
        const color = type === 'OTA_POST' ? '#FFD200' : '#6FA8FF';
        const bg = type === 'OTA_POST' ? 'rgba(255,210,0,0.13)' : 'rgba(111,168,255,0.14)';
        return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.3px;color:${color};background:${bg}">${label}</span>`;
    }

    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function formatDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const mon = MONTHS[d.getMonth()];
        const dd = String(d.getDate()).padStart(2, '0');
        return `${mon}-${dd}-${d.getFullYear()}`;
    }

    function fileExt(name) {
        return (name.split('.').pop() || '').toLowerCase();
    }

    function uploaderDisplay(file) {
        const u = file.uploaded_by;
        if (!u) return { name: 'Unknown', avatar: avatarFromName('?') };
        if (typeof u === 'string') return { name: 'You', avatar: avatarFromName('You') };
        const name = [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.email || 'User';
        return { name, avatar: avatarFromName(name) };
    }

    function renderRows(rows) {
        if (!rows.length) {
            const emptyMsg = viewTrash
                ? 'The Trash is empty.'
                : viewTab === 'issues'
                    ? 'No errors or exceptions. Every upload went in cleanly. 🎉'
                    : 'No batches yet. Use Upload batch, or drop a Charge Utility master file above.';
            const message = searchQuery
                ? `No files match &ldquo;<strong>${escapeHtml(searchQuery)}</strong>&rdquo;. Try a different search.`
                : emptyMsg;
            tbody.innerHTML = `<tr><td colspan="8"><div class="files-empty">${message}</div></td></tr>`;
            filesCount.textContent = searchQuery ? '0 matches' : '0 total';
            return;
        }
        tbody.innerHTML = '';
        rows.forEach((file, i) => {
            const ext = fileExt(file.original_name);
            const iconClass = ['xlsx', 'xls', 'csv', 'pdf'].includes(ext) ? ext : 'default';
            const icon = FILE_ICONS[iconClass] || FILE_ICONS.default;
            // In the Trash the "by" column shows who trashed it, and when.
            const uploader = viewTrash && file.trashed_by
                ? uploaderDisplay({ uploaded_by: file.trashed_by })
                : uploaderDisplay(file);
            let actions = '';
            const hasIssues = file.status === 'rejected' || file.issue_count || file.rows_failed;
            const issuesLink = hasIssues ? `<span class="action-link issues" data-action="issues">View issues</span>` : '';
            if (CAN_MANAGE) {
                actions = viewTrash
                    ? `<span class="action-link restore" data-action="restore">Restore</span>
                       <span class="action-link delete" data-action="delete">Delete forever</span>`
                    : file.status === 'rejected'
                        ? `${issuesLink}<span class="action-link delete" data-action="dismiss">Dismiss</span>`
                        : `${issuesLink}<span class="action-link delete" data-action="delete">Move to Trash</span>`;
            } else {
                actions = issuesLink;
            }
            const tr = document.createElement('tr');
            tr.style.animationDelay = `${i * 35}ms`;
            tr.dataset.fileId = file._id;
            tr.innerHTML = `
                <td class="col-check">
                    <label class="ck"><input type="checkbox" class="row-check"><span></span></label>
                </td>
                <td>
                    <div class="file-cell">
                        <div class="file-icon ${iconClass}">${icon}</div>
                        <div class="file-name" title="${file.original_name}">${file.original_name}</div>
                    </div>
                </td>
                <td>${formatBytes(file.size)}</td>
                <td>${renderProgress(file)}</td>
                <td><span class="file-status ${file.status}">${statusLabel(file)}</span></td>
                <td>${formatDate(viewTrash ? file.trashed_at : file.created_at)}</td>
                <td>
                    <div class="uploader">
                        <div class="uploader-avatar" style="background:${uploader.avatar.gradient}">${uploader.avatar.initials}</div>
                        <span class="uploader-name">${uploader.name}</span>
                    </div>
                </td>
                <td class="col-actions">
                    <div class="actions">${actions}</div>
                </td>
            `;
            tbody.appendChild(tr);
        });
        filesCount.textContent = searchQuery
            ? `${totalFiles} match${totalFiles === 1 ? '' : 'es'}`
            : `${totalFiles} total`;
    }

    function statusLabel(file) {
        switch (file.status) {
            case 'rejected': {
                const n = file.issue_count || 0;
                return `Rejected${n ? ` — ${n} issue${n === 1 ? '' : 's'}` : ''}`;
            }
            case 'processed': {
                const notes = [];
                if (file.rows_failed) notes.push(`${file.rows_failed} errors`);
                if (file.rows_duplicate) notes.push(`${file.rows_duplicate} duplicates skipped`);
                return notes.length ? `Processed (${notes.join(', ')})` : 'Processed';
            }
            case 'processing':
                return file.rows_total
                    ? `Processing ${file.rows_processed}/${file.rows_total}`
                    : 'Processing';
            case 'failed':
                return 'Failed';
            default:
                return 'Uploaded';
        }
    }

    async function loadFiles() {
        const seq = ++loadSeq;
        // Subtle fade while results swap.
        tbody.classList.add('loading');
        try {
            const params = new URLSearchParams();
            params.set('limit', String(PAGE_SIZE));
            params.set('skip', String((currentPage - 1) * PAGE_SIZE));
            if (searchQuery) params.set('q', searchQuery);
            params.set('tab', viewTab);

            const res = await fetch(`/api/files?${params.toString()}`, {
                headers: authHeaders(),
            });
            if (res.status === 401) {
                window.location.replace('/login');
                return;
            }
            const data = await res.json();

            // A newer request landed while this one was in flight — abandon it.
            if (seq !== loadSeq) return;

            // If we're past the last page (e.g. just deleted the last item on
            // the current page), drop back and re-fetch.
            if (
                data.total > 0 &&
                (data.items || []).length === 0 &&
                currentPage > 1
            ) {
                currentPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
                return loadFiles();
            }

            currentFiles = data.items || [];
            totalFiles = data.total || 0;
            setTrashCount(data.trash_total || 0);
            setIssuesCount(data.issues_total || 0);

            // Sidebar badge: prefer pushing the unfiltered total, not the
            // search-filtered total. We only know the unfiltered total when
            // not searching; otherwise just leave the badge as-is.
            if (!viewTrash && !searchQuery && typeof window.updateSidebarBadge === 'function') {
                window.updateSidebarBadge('files', totalFiles);
            }

            renderRows(currentFiles);
            renderPagination();
        } catch (e) {
            console.error('Failed to load files', e);
            showToast('error', 'Could not load file list.');
        } finally {
            if (seq === loadSeq) tbody.classList.remove('loading');
        }
    }

    function buildPageList(current, total) {
        // Show first, last, current ± 1, with '...' for gaps.
        const set = new Set([1, total, current - 1, current, current + 1]);
        const valid = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
        const out = [];
        for (let i = 0; i < valid.length; i++) {
            if (i > 0 && valid[i] - valid[i - 1] > 1) out.push('...');
            out.push(valid[i]);
        }
        return out;
    }

    function renderPagination() {
        const totalPages = Math.max(1, Math.ceil(totalFiles / PAGE_SIZE));
        if (currentPage > totalPages) currentPage = totalPages;

        if (totalFiles === 0) {
            paginationEl.hidden = true;
            paginationEl.innerHTML = '';
            return;
        }
        paginationEl.hidden = false;

        const startNum = (currentPage - 1) * PAGE_SIZE + 1;
        const endNum = Math.min(currentPage * PAGE_SIZE, totalFiles);

        const pages = buildPageList(currentPage, totalPages);
        const pageBtns = pages
            .map((p) => {
                if (p === '...') return '<span class="page-dots">…</span>';
                const cls = p === currentPage ? ' active' : '';
                return `<button class="page-btn${cls}" data-page="${p}">${p}</button>`;
            })
            .join('');

        paginationEl.innerHTML = `
            <div class="pagination-info">Showing ${startNum}–${endNum} of ${totalFiles}</div>
            <div class="pagination-controls">
                <button class="page-btn" data-action="prev" ${currentPage <= 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>
                ${pageBtns}
                <button class="page-btn" data-action="next" ${currentPage >= totalPages ? 'disabled' : ''} aria-label="Next page">›</button>
            </div>
        `;
    }

    paginationEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.page-btn');
        if (!btn || btn.disabled) return;
        const totalPages = Math.max(1, Math.ceil(totalFiles / PAGE_SIZE));
        const action = btn.dataset.action;
        if (action === 'prev') {
            if (currentPage <= 1) return;
            currentPage--;
        } else if (action === 'next') {
            if (currentPage >= totalPages) return;
            currentPage++;
        } else if (btn.dataset.page) {
            const next = Number(btn.dataset.page);
            if (next === currentPage) return;
            currentPage = next;
        } else {
            return;
        }
        loadFiles();
    });

    let searchDebounce;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchDebounce);
        searchEl.classList.add('loading');
        searchDebounce = setTimeout(async () => {
            const nextQuery = searchInput.value.trim();
            if (nextQuery === searchQuery) {
                searchEl.classList.remove('loading');
                return;
            }
            searchQuery = nextQuery;
            currentPage = 1;
            try {
                await loadFiles();
            } finally {
                searchEl.classList.remove('loading');
            }
        }, 250);
    });

    selectAll.addEventListener('change', (e) => {
        document.querySelectorAll('.row-check').forEach((cb) => { cb.checked = e.target.checked; });
    });

    // ============== Batches / Trash tabs ==============
    const tabsEl = document.getElementById('files-tabs');
    const trashCountEl = document.getElementById('trash-count');
    const filesSubEl = document.getElementById('files-sub');
    const byColHead = document.getElementById('by-col-head');
    const uploadedColHead = byColHead ? byColHead.previousElementSibling : null;

    function setTrashCount(n) {
        if (!trashCountEl) return;
        trashCountEl.hidden = !n;
        trashCountEl.textContent = n ? String(n) : '';
    }

    const issuesCountEl = document.getElementById('issues-count');
    function setIssuesCount(n) {
        if (!issuesCountEl) return;
        issuesCountEl.hidden = !n;
        issuesCountEl.textContent = n ? String(n) : '';
    }

    const TAB_SUBS = {
        batches: 'Here you can explore your uploaded files.',
        issues: 'Uploads that were rejected, and batches with rows that were skipped. Open one to see every row and why.',
        trash: 'Trashed batches and their transactions are hidden everywhere until you restore them.',
    };
    function setTab(tab) {
        if (viewTab === tab) return;
        viewTab = tab;
        viewTrash = tab === 'trash';
        tabsEl.querySelectorAll('.files-tab').forEach((b) => {
            const on = b.dataset.tab === tab;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        filesSubEl.textContent = TAB_SUBS[tab];
        if (byColHead) byColHead.textContent = viewTrash ? 'Trashed By' : 'Uploaded By';
        if (uploadedColHead) uploadedColHead.textContent = viewTrash ? 'Trashed' : 'Uploaded';
        currentPage = 1;
        loadFiles();
    }
    if (tabsEl) {
        tabsEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.files-tab');
            if (btn) setTab(btn.dataset.tab);
        });
    }

    async function restoreBatch(file) {
        try {
            const res = await fetch(`/api/files/${file._id}/restore`, { method: 'POST', headers: authHeaders() });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Could not restore the file.');
            }
            showToast('success', `${file.original_name} restored — its transactions are back.`);
            await loadFiles();
        } catch (e) {
            showToast('error', e.message);
        }
    }

    // Delegate row action clicks since rows are re-rendered
    tbody.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const tr = target.closest('tr');
        if (!tr) return;
        const fileId = tr.dataset.fileId;
        const file = currentFiles.find((f) => f._id === fileId);
        if (!file) return;
        if (target.dataset.action === 'restore') restoreBatch(file);
        else if (target.dataset.action === 'delete') openDeleteModal(file);
        else if (target.dataset.action === 'issues') openIssues(file._id);
        else if (target.dataset.action === 'dismiss') dismissRejected(file);
    });

    // ============== Toast ==============
    let toastTimer;
    function showToast(kind, message) {
        clearTimeout(toastTimer);
        toastEl.className = `toast ${kind}`;
        toastEl.querySelector('.toast-icon').innerHTML =
            kind === 'success' ? ICONS.check : ICONS.cross;
        toastEl.querySelector('.toast-text').textContent = message;
        toastEl.hidden = false;
        // force reflow so the transition runs
        // eslint-disable-next-line no-unused-expressions
        toastEl.offsetHeight;
        toastEl.classList.add('visible');
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('visible');
            setTimeout(() => { toastEl.hidden = true; }, 300);
        }, 4500);
    }

    // ============== Modal ==============
    function openModal() {
        resetModal();
        modalBackdrop.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        modalBackdrop.offsetHeight;
        modalBackdrop.classList.add('visible');
    }

    function closeModal() {
        modalBackdrop.classList.remove('visible');
        setTimeout(() => { modalBackdrop.hidden = true; resetModal(); }, 300);
    }

    function resetModal() {
        const vib = document.getElementById('modal-view-issues');
        if (vib) vib.hidden = true;
        modal.className = 'modal state-uploading';
        modalTitle.textContent = 'Uploading file';
        modalSubtitle.textContent = 'Preparing…';
        modalProgressBar.style.width = '0%';
        modalProgressText.textContent = '0%';
        modalErrors.hidden = true;
        modalErrorsList.innerHTML = '';
        modalActions.hidden = true;
    }

    function setModalState(state) {
        modal.className = `modal state-${state}`;
    }

    function setProgress(percent, label) {
        modalProgressBar.style.width = `${percent}%`;
        modalProgressText.textContent = label != null ? label : `${Math.round(percent)}%`;
    }

    modalClose.addEventListener('click', closeModal);
    modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop && !modalActions.hidden) closeModal();
    });

    // ============== Validation (client-side mirror of the server's) ==============
    async function readHeaders(file) {
        await columnsReady;
        const buffer = await file.arrayBuffer();
        if (typeof XLSX === 'undefined') {
            return { ok: false, error: 'Could not load Excel parser. Please refresh and retry.' };
        }
        try {
            const wb = XLSX.read(buffer, { type: 'array' });
            const sheet = wb.Sheets[wb.SheetNames[0]];
            const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
            let headerRowIndex = 0;
            let best = 0;
            for (let i = 0; i < Math.min(aoa.length, 10); i++) {
                const keys = new Set((aoa[i] || []).map(key));
                const hits = HEADER_ANCHORS.filter((a) => keys.has(a)).length;
                if (hits > best) { best = hits; headerRowIndex = i; }
            }
            const headers = (aoa[headerRowIndex] || []).map((h) => String(h || '').trim());
            const cols = headers.map(columnFor);
            const required = MASTER.filter((c) => c.required);
            if (!required.length) return { ok: true }; // columns unavailable — the server still checks
            const missing = required.filter((c) => !cols.some((x) => x && x.field === c.field)).map((c) => c.header);
            if (missing.length) return { ok: false, missing };
            const blankRows = [];
            let rows = 0;
            for (let i = headerRowIndex + 1; i < aoa.length; i++) {
                const cells = aoa[i] || [];
                if (!cells.some((c) => String(c == null ? '' : c).trim())) continue;
                rows++;
                const empty = required.filter((c) => {
                    const idx = cols.findIndex((x) => x && x.field === c.field);
                    return !String(cells[idx] == null ? '' : cells[idx]).trim();
                }).map((c) => c.label);
                if (empty.length) blankRows.push({ row: i + 1, fields: empty });
            }
            if (!rows) return { ok: false, error: 'The file has headers but no rows.' };
            return { ok: blankRows.length === 0, blankRows, rows };
        } catch (e) {
            return { ok: false, error: 'Could not read this file as an Excel workbook.' };
        }
    }

    // ============== Upload + parse flow ==============
    async function startFlow(file) {
        // Validation runs on the server, which records a refused file with
        // every reason (Errors & exceptions) — so every attempt leaves a trail.
        openModal();
        modalTitle.textContent = 'Uploading file';
        modalSubtitle.textContent = file.name;
        setModalState('uploading');

        try {
            // XHR isn't covered by session.js's renew-and-retry on fetch, so an
            // upload after an idle hour needs the session confirmed first.
            await window.Session.ensure();
            const uploaded = await uploadWithProgress(file, (pct) => setProgress(pct));
            await runParseFlow(uploaded);
        } catch (e) {
            console.error(e);
            setModalState('error');
            modalTitle.textContent = e.rejectedFileId ? 'Upload rejected — nothing imported' : 'Something went wrong';
            modalSubtitle.textContent = e.message || 'Upload failed.';
            modalActions.hidden = false;
            if (e.rejectedFileId) {
                showViewIssues(e.rejectedFileId);
                loadFiles();
            }
        }
    }

    const viewIssuesBtn = document.getElementById('modal-view-issues');
    function showViewIssues(fileId) {
        if (!viewIssuesBtn) return;
        viewIssuesBtn.hidden = false;
        viewIssuesBtn.onclick = () => { closeModal(); setTab('issues'); openIssues(fileId); };
    }

    // Rows missing a required field: list them in the modal so they can be fixed.
    function showValidationErrors(file, blankRows) {
        openModal();
        setModalState('error');
        modalTitle.textContent = 'Fix these rows first';
        modalSubtitle.textContent = `${file.name}: ${blankRows.length} row${blankRows.length === 1 ? ' is' : 's are'} missing card details. Nothing was uploaded.`;
        modalErrorsTitle.textContent = `Rows to fix (${blankRows.length})`;
        modalErrorsList.innerHTML = blankRows.slice(0, 200)
            .map((b) => `<li><strong>Row ${b.row}:</strong> ${escapeHtml(b.fields.join(', '))} blank</li>`)
            .join('');
        modalErrors.hidden = false;
        modalActions.hidden = false;
    }

    function uploadWithProgress(file, onProgress) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            const form = new FormData();
            form.append('file', file);

            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) onProgress((e.loaded / e.total) * 100);
            });
            xhr.addEventListener('load', () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        resolve(JSON.parse(xhr.responseText));
                    } catch (e) {
                        reject(new Error('Invalid server response'));
                    }
                } else {
                    let msg = 'Upload failed.';
                    let rejected = null;
                    try {
                        const body = JSON.parse(xhr.responseText);
                        msg = body.error || msg;
                        rejected = body.rejected_file_id || null;
                    } catch {}
                    const err = new Error(msg);
                    err.rejectedFileId = rejected;
                    reject(err);
                }
            });
            xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
            xhr.open('POST', '/api/files');
            xhr.send(form);
        });
    }

    async function runParseFlow(uploadedFile) {
        // Switch modal to processing
        setModalState('processing');
        modalTitle.textContent = 'Reading transactions';
        modalSubtitle.textContent = 'Checking every row and adding it to the Charging Backlog…';
        setProgress(0, '0 / —');

        const parseRes = await fetch(`/api/files/${uploadedFile._id}/parse`, {
            method: 'POST',
            headers: authHeaders(),
        });
        if (!parseRes.ok) {
            const err = await parseRes.json().catch(() => ({}));
            throw new Error(err.error || 'Could not start parsing.');
        }

        // Poll for status
        const finalFile = await pollUntilDone(uploadedFile._id);

        // Show success
        setModalState('success');
        const failed = finalFile.rows_failed || 0;
        const total = finalFile.rows_total || 0;
        const ok = total - failed;
        const dupes = finalFile.rows_duplicate || 0;
        const dupeNote = dupes
            ? ` ${dupes} duplicate reservation${dupes === 1 ? '' : 's'} skipped.`
            : '';

        if (failed === 0 && dupes === 0) {
            modalTitle.textContent = 'All done!';
            modalSubtitle.textContent = `${ok} row${ok === 1 ? '' : 's'} processed successfully.`;
            modalActions.hidden = true;
            // Auto-close after a moment
            setTimeout(() => { closeModal(); }, 1800);
        } else if (failed === 0) {
            modalTitle.textContent = 'All done!';
            modalSubtitle.textContent = `${ok} row${ok === 1 ? '' : 's'} imported.${dupeNote}`;
            modalErrorsTitle.textContent = `Skipped — duplicates (${dupes})`;
            modalErrorsList.innerHTML = (finalFile.duplicate_ids || [])
                .map((id) => `<li><strong>Reservation ID</strong> ${escapeHtml(id)}</li>`)
                .join('');
            modalErrors.hidden = false;
            modalActions.hidden = false;
            showViewIssues(uploadedFile._id);
        } else {
            modalTitle.textContent = 'Done with errors';
            modalSubtitle.textContent = `${ok} of ${total} rows imported. ${failed} row${failed === 1 ? '' : 's'} failed.${dupeNote}`;
            modalErrorsTitle.textContent = `Failed rows (${failed})`;
            modalErrorsList.innerHTML = (finalFile.parse_errors || [])
                .map((e) => `<li><strong>Row ${e.row}:</strong>${escapeHtml(e.message || '')}</li>`)
                .join('');
            modalErrors.hidden = false;
            modalActions.hidden = false;
        }

        if (failed) showViewIssues(uploadedFile._id);

        // Refresh the file list so the new row appears.
        await loadFiles();
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    async function pollUntilDone(fileId) {
        const POLL_INTERVAL = 700;
        for (;;) {
            await sleep(POLL_INTERVAL);
            const res = await fetch(`/api/files/${fileId}`, { headers: authHeaders() });
            if (!res.ok) {
                throw new Error('Lost connection while processing.');
            }
            const file = await res.json();

            const total = file.rows_total || 0;
            const processed = file.rows_processed || 0;
            const pct = total > 0 ? (processed / total) * 100 : 5;
            setProgress(pct, total ? `${processed} / ${total} rows` : 'Reading file…');

            if (file.status === 'processed') return file;
            if (file.status === 'failed') {
                const firstErr = (file.parse_errors || [])[0];
                throw new Error(firstErr ? firstErr.message : 'Parsing failed.');
            }
        }
    }

    function sleep(ms) {
        return new Promise((r) => setTimeout(r, ms));
    }

    // ============== Delete Modal ==============
    const deleteBackdrop = document.getElementById('delete-modal');
    const deleteModal = document.getElementById('delete-modal-inner');
    const deleteTitle = document.getElementById('delete-modal-title');
    const deleteFileName = document.getElementById('delete-file-name');
    const deleteSubtitle = document.getElementById('delete-modal-subtitle');
    const deleteProgressBar = document.getElementById('delete-progress-bar');
    const deleteProgressText = document.getElementById('delete-progress-text');
    const deleteConfirmActions = document.getElementById('delete-confirm-actions');
    const deleteCloseActions = document.getElementById('delete-close-actions');
    const deleteCancel = document.getElementById('delete-cancel');
    const deleteConfirm = document.getElementById('delete-confirm');
    const deleteClose = document.getElementById('delete-close');

    let pendingDelete = null;

    function openDeleteModal(file) {
        pendingDelete = file;
        resetDeleteModal();
        deleteFileName.textContent = file.original_name;
        deleteBackdrop.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        deleteBackdrop.offsetHeight;
        deleteBackdrop.classList.add('visible');
    }

    function closeDeleteModal() {
        deleteBackdrop.classList.remove('visible');
        setTimeout(() => {
            deleteBackdrop.hidden = true;
            resetDeleteModal();
            pendingDelete = null;
        }, 300);
    }

    function resetDeleteModal() {
        const name = pendingDelete ? escapeHtml(pendingDelete.original_name) : 'this file';
        deleteModal.className = 'modal state-confirm';
        if (viewTrash) {
            deleteTitle.textContent = 'Delete forever?';
            deleteSubtitle.innerHTML =
                `You're about to permanently delete <strong id="delete-file-name">${name}</strong>. This removes the file from storage and every case that came from it.<strong style="display:block;margin-top:6px;color:#FF8A8A;">This action cannot be undone.</strong>`;
            deleteConfirm.textContent = 'Delete forever';
        } else {
            deleteTitle.textContent = 'Move to Trash?';
            deleteSubtitle.innerHTML =
                `<strong id="delete-file-name">${name}</strong> and all of its transactions will be hidden from every Chargebook and list. You can restore it from the Trash at any time.`;
            deleteConfirm.textContent = 'Move to Trash';
        }
        deleteProgressBar.style.width = '0%';
        deleteProgressText.textContent = '';
        deleteConfirmActions.hidden = false;
        deleteCloseActions.hidden = true;
    }

    function setDeleteState(state) {
        deleteModal.className = `modal state-${state}`;
    }

    deleteCancel.addEventListener('click', closeDeleteModal);
    deleteClose.addEventListener('click', closeDeleteModal);
    deleteBackdrop.addEventListener('click', (e) => {
        // Allow backdrop click to close only when in confirm or success/error states
        if (e.target !== deleteBackdrop) return;
        if (deleteModal.classList.contains('state-processing')) return;
        closeDeleteModal();
    });

    deleteConfirm.addEventListener('click', async () => {
        if (!pendingDelete) return;
        const file = pendingDelete;

        // Batches tab: a soft delete — instant, no progress to poll.
        if (!viewTrash) {
            deleteConfirmActions.hidden = true;
            try {
                const res = await fetch(`/api/files/${file._id}`, { method: 'DELETE', headers: authHeaders() });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.error || 'Could not move the file to the Trash.');
                }
                setDeleteState('success');
                deleteTitle.textContent = 'Moved to Trash';
                deleteSubtitle.textContent = `${file.original_name} can be restored from the Trash.`;
                setTimeout(() => closeDeleteModal(), 1500);
                await loadFiles();
            } catch (e) {
                setDeleteState('error');
                deleteTitle.textContent = 'Could not move to Trash';
                deleteSubtitle.textContent = e.message;
                deleteCloseActions.hidden = false;
            }
            return;
        }

        // Switch to processing state
        setDeleteState('processing');
        deleteConfirmActions.hidden = true;
        deleteTitle.textContent = 'Deleting file';
        deleteSubtitle.textContent = file.original_name;
        deleteProgressBar.style.width = '5%';
        deleteProgressText.textContent = 'Starting…';

        try {
            const res = await fetch(`/api/files/${file._id}/permanent`, {
                method: 'DELETE',
                headers: authHeaders(),
            });
            if (!res.ok && res.status !== 404) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Could not start delete.');
            }

            // Poll until the file is gone (404) or fails.
            await pollUntilDeleted(file._id);

            setDeleteState('success');
            deleteTitle.textContent = 'Deleted';
            deleteSubtitle.textContent = `${file.original_name} has been removed.`;
            setTimeout(() => closeDeleteModal(), 1500);

            await loadFiles();
        } catch (e) {
            console.error(e);
            setDeleteState('error');
            deleteTitle.textContent = 'Delete failed';
            deleteSubtitle.textContent = e.message || 'Something went wrong while deleting.';
            deleteCloseActions.hidden = false;
        }
    });

    const DELETE_STEP_META = {
        deleting_s3: { pct: 25, label: 'Removing from storage…' },
        deleting_data: { pct: 60, label: 'Removing parsed data rows…' },
        deleting_file: { pct: 90, label: 'Finalising…' },
    };

    async function pollUntilDeleted(fileId) {
        const POLL_INTERVAL = 350;
        for (;;) {
            await sleep(POLL_INTERVAL);
            const res = await fetch(`/api/files/${fileId}`, { headers: authHeaders() });
            if (res.status === 404) {
                deleteProgressBar.style.width = '100%';
                deleteProgressText.textContent = 'Done';
                return;
            }
            if (!res.ok) {
                throw new Error('Lost connection while deleting.');
            }
            const file = await res.json();
            if (file.status === 'failed') {
                const last = (file.parse_errors || []).slice(-1)[0];
                throw new Error(last ? last.message : 'Delete failed.');
            }
            const meta = DELETE_STEP_META[file.delete_step];
            if (meta) {
                deleteProgressBar.style.width = `${meta.pct}%`;
                deleteProgressText.textContent = meta.label;
            }
        }
    }

    // ============== Dropzone interactions ==============
    dropzone.addEventListener('click', () => fileInput.click());

    ['dragenter', 'dragover'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('drag-over');
        });
    });

    ['dragleave', 'drop'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (evt === 'dragleave' && dropzone.contains(e.relatedTarget)) return;
            dropzone.classList.remove('drag-over');
        });
    });

    dropzone.addEventListener('drop', (e) => {
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length) startFlow(files[0]);
    });

    fileInput.addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) startFlow(files[0]);
        fileInput.value = '';
    });

    // ============== Init ==============
    // Honour an incoming ?q=<query> param — e.g. when navigated to from the
    // Dataset page's Source File link. Pre-fills the search box and filters
    // the list to that filename.
    const incomingQ = new URLSearchParams(window.location.search).get('q');
    if (incomingQ) {
        searchInput.value = incomingQ;
        searchQuery = incomingQ;
    }
    loadFiles();

    // ============== Upload button ==============
    const uploadBtn = document.getElementById('upload-btn');
    if (uploadBtn) {
        if (!CAN_MANAGE) uploadBtn.hidden = true;
        uploadBtn.addEventListener('click', () => fileInput.click());
    }

    // ============== Errors & exceptions: one upload ==============
    const issuesModal = document.getElementById('issues-modal');
    const ISSUE_ICONS = {
        rejected: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M9 9l6 6M15 9l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l9.5 16.5h-19L12 3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    };
    const KIND_CLASS = { missing_required: 'bad', missing_column: 'bad', file_error: 'bad', row_error: 'bad', duplicate_success: 'warn', duplicate_in_file: 'warn' };
    let issuesData = null;
    let issuesFilter = '';

    function renderIssues() {
        if (!issuesData) return;
        const { file, issues, kinds, total } = issuesData;
        const rejected = file.status === 'rejected';
        document.getElementById('issues-icon').className = `issues-head-icon ${rejected ? 'bad' : 'warn'}`;
        document.getElementById('issues-icon').innerHTML = rejected ? ISSUE_ICONS.rejected : ISSUE_ICONS.warn;
        document.getElementById('issues-title').textContent = file.original_name;
        document.getElementById('issues-sub').textContent = rejected
            ? `Rejected ${formatDate(file.created_at)} — nothing was imported. Fix these and upload the file again.`
            : `Uploaded ${formatDate(file.created_at)} — ${file.rows_total || 0} imported, ${total} row${total === 1 ? '' : 's'} skipped or failed.`;
        const counts = {};
        issues.forEach((i) => { counts[i.kind] = (counts[i.kind] || 0) + 1; });
        document.getElementById('issues-chips').innerHTML = [`<button type="button" class="issue-chip${issuesFilter ? '' : ' active'}" data-kind="">All <b>${issues.length}</b></button>`]
            .concat(Object.entries(counts).map(([k, n]) => `<button type="button" class="issue-chip ${KIND_CLASS[k] || ''}${issuesFilter === k ? ' active' : ''}" data-kind="${escapeHtml(k)}">${escapeHtml(kinds[k] || k)} <b>${n}</b></button>`))
            .join('');
        const shown = issues.filter((i) => !issuesFilter || i.kind === issuesFilter);
        document.getElementById('issues-tbody').innerHTML = shown.slice(0, 1000).map((i) => `
            <tr>
                <td class="iss-row">${i.row || '—'}</td>
                <td class="iss-id">${escapeHtml(i.reservation_id || '—')}</td>
                <td><span class="iss-kind ${KIND_CLASS[i.kind] || ''}">${escapeHtml(kinds[i.kind] || i.kind || '')}</span></td>
                <td class="iss-msg">${escapeHtml(i.message || '')}</td>
            </tr>`).join('') || '<tr><td colspan="4" class="iss-empty">Nothing to show.</td></tr>';
        document.getElementById('issues-foot-note').textContent = total > issues.length ? `Showing the first ${issues.length} of ${total}.` : (shown.length > 1000 ? 'Showing the first 1,000 — download for all.' : '');
    }

    async function openIssues(fileId) {
        issuesFilter = '';
        issuesData = null;
        issuesModal.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        issuesModal.offsetHeight;
        issuesModal.classList.add('visible');
        document.getElementById('issues-tbody').innerHTML = '<tr><td colspan="4" class="iss-empty">Loading…</td></tr>';
        try {
            const res = await fetch(`/api/files/${fileId}/issues`, { headers: authHeaders() });
            if (!res.ok) throw new Error('Could not load the issues.');
            issuesData = await res.json();
            issuesData.fileId = fileId;
            renderIssues();
        } catch (e) {
            closeIssues();
            showToast('error', e.message);
        }
    }
    function closeIssues() {
        issuesModal.classList.remove('visible');
        setTimeout(() => { issuesModal.hidden = true; }, 200);
    }
    issuesModal.addEventListener('click', async (e) => {
        if (e.target === issuesModal || e.target.closest('#issues-close, #issues-done')) { closeIssues(); return; }
        const chip = e.target.closest('[data-kind]');
        if (chip) { issuesFilter = chip.dataset.kind; renderIssues(); return; }
        if (e.target.closest('#issues-download') && issuesData) {
            const res = await fetch(`/api/files/${issuesData.fileId}/issues?format=xlsx`, { headers: authHeaders() });
            if (!res.ok) { showToast('error', 'Could not download.'); return; }
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = url; a.download = `issues-${issuesData.file.original_name.replace(/\.[^.]+$/, '')}.xlsx`;
            document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
        }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !issuesModal.hidden) closeIssues(); });

    // A rejected upload holds no data — dismissing removes its record.
    async function dismissRejected(file) {
        try {
            const res = await fetch(`/api/files/${file._id}/permanent`, { method: 'DELETE', headers: authHeaders() });
            if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Could not dismiss.'); }
            showToast('success', `${file.original_name} dismissed.`);
            setTimeout(loadFiles, 400);
        } catch (e) { showToast('error', e.message); }
    }
})();