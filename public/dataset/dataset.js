(() => {
    const API_BASE = '/api/charges';

    // ============== Column config ==============
    // `type` controls cell formatting + extra cell classes.
    // `filter.kind` controls the popover UI ('text' | 'number' | 'enum' | 'date').
    // Field names mirror services/chargeTemplate.js (the master template).
    const COLUMNS = [
        { key: 'reservation_id', label: 'Reservation ID', type: 'id', filter: { kind: 'text' } },
        { key: 'property_name', label: 'Property', filter: { kind: 'text' } },
        { key: 'ota_id', label: 'OTA ID', type: 'copyable', filter: { kind: 'text' } },
        { key: 'ota', label: 'OTA', type: 'ota', filter: { kind: 'enum' } },
        { key: 'portfolio', label: 'Portfolio', filter: { kind: 'text' } },
        { key: 'status', label: 'Processing Status', type: 'status', editable: 'status', filter: { kind: 'enum' } },
        { key: 'assignee', label: 'Assignee', type: 'assignee', editable: 'assignee', filter: { kind: 'enum' } },
        { key: 'amount_to_charge', label: 'Amount to Charge', type: 'money', filter: { kind: 'number' } },
        { key: 'safe_to_charge', label: 'Safe To Charge Now', type: 'money-safe', filter: { kind: 'number' } },
        { key: 'currency', label: 'Currency', filter: { kind: 'enum' } },
        { key: 'card_number', label: 'Card Number', type: 'card', filter: { kind: 'text' } },
        { key: 'card_expiry', label: 'Expiry', type: 'cardexpiry', filter: { kind: 'text' } },
        { key: 'cvv', label: 'CVV', type: 'copyable', filter: { kind: 'text' } },
        { key: 'processor', label: 'Processor', type: 'processor', filter: { kind: 'enum' } },
        // Processor DB: which processors have an Active account for the property.
        { key: 'active_processors', label: 'Active Processors', type: 'procs', filter: { kind: 'enum', field: 'active_processors', options: [] } },
        {
            key: 'flag', label: 'Flag', type: 'flag',
            filter: {
                kind: 'enum', field: 'flag',
                options: [
                    { value: 'red', label: 'Urgent — charge-before ≤3 days or card expiring (Red)' },
                    { value: 'yellow', label: 'Over the safe amount (Yellow)' },
                    { value: 'orange', label: 'Declined before (Orange)' },
                    { value: 'none', label: 'No flag' },
                ],
            },
        },
        { key: 'guest_name', label: 'Guest', filter: { kind: 'text' } },
        { key: 'check_in', label: 'Check In', type: 'date', filter: { kind: 'date' } },
        { key: 'check_out', label: 'Check Out', type: 'date', filter: { kind: 'date' } },
        { key: 'charge_before', label: 'Charge Before', type: 'date', filter: { kind: 'date' } },
        { key: 'verdict', label: 'Verdict', filter: { kind: 'enum' } },
        { key: 'recommended_action', label: 'Recommended Action', type: 'notes', filter: { kind: 'text' } },
        { key: 'still_owed', label: 'Still Owed', type: 'money', filter: { kind: 'number' } },
        { key: 'booking_amount', label: 'Booking Amount', type: 'money', filter: { kind: 'number' } },
        { key: 'vnp_final_amount', label: 'VNP Final Amount', type: 'money', filter: { kind: 'number' } },
        { key: 'times_declined', label: 'Times Declined', filter: { kind: 'number' } },
        { key: 'red_flags', label: 'Red Flags', type: 'notes', filter: { kind: 'text' } },
        { key: 'descriptor', label: 'Descriptor', filter: { kind: 'text' } },
        { key: 'sub_portfolio', label: 'Sub Portfolio', filter: { kind: 'text' } },
        { key: 'hotel_confirmation_code', label: 'Hotel Confirmation Code', type: 'copyable', filter: { kind: 'text' } },
        { key: 'ota_posting_type', label: 'OTA Posting Type', filter: { kind: 'enum' } },
        { key: 'source', label: 'Source', filter: { kind: 'enum' } },
        { key: 'action_date', label: 'Status Date', type: 'date', editable: 'date', filter: { kind: 'date' } },
        { key: 'sent_to_processor_at', label: 'Sent to Processor', type: 'datetime', filter: { kind: 'date' } },
        { key: 'charged_at', label: 'Charged At', type: 'datetime', filter: { kind: 'date' } },
        { key: 'charged_by_name', label: 'Charged By', type: 'assignee', filter: { kind: 'enum' } },
        { key: 'charge_method', label: 'Method', type: 'method', filter: { kind: 'enum' } },
        { key: 'processor_response', label: 'Processor Response', filter: { kind: 'text' } },
        { key: 'notes', label: 'Notes', type: 'notes', editable: 'notes', filter: { kind: 'text' } },
        { key: 'file_name', label: 'Batch', type: 'file-link', filter: { kind: 'text' } },
        { key: 'archived_at', label: 'Archived', type: 'datetime', filter: { kind: 'date' } },
        { key: 'archived_by_name', label: 'Archived By', filter: { kind: 'enum' } },
        { key: 'sent_to_comms_at', label: 'Sent to Comms', type: 'datetime', filter: { kind: 'date' } },
        { key: 'comms_batch_name', label: 'Comms Batch', filter: { kind: 'enum' } },
        { key: 'activity_rows', label: 'Activity Rows', filter: { kind: 'number' } },
        { key: 'posted_charges', label: 'Posted Charges', type: 'money', filter: { kind: 'number' } },
        { key: 'posted_refunds', label: 'Posted Refunds', type: 'money', filter: { kind: 'number' } },
        { key: 'net_collected', label: 'Net Collected', type: 'money', filter: { kind: 'number' } },
        { key: 'implied_card_limit', label: 'Implied Card Limit', type: 'money', filter: { kind: 'number' } },
        { key: 'phantom_balance', label: 'Phantom Balance', type: 'money', filter: { kind: 'number' } },
        { key: 'owed_not_on_card', label: 'Owed But Not On Card', type: 'money', filter: { kind: 'number' } },
        { key: 'calculated_amount', label: 'Calculated Amount', type: 'money', filter: { kind: 'number' } },
        { key: 'amount_match', label: 'Amount Match', filter: { kind: 'enum' } },
        { key: 'transaction_count', label: 'Transaction Count', filter: { kind: 'number' } },
        { key: 'card_status', label: 'Card / Charge Status', filter: { kind: 'enum' } },
        { key: 'vnp_remarks', label: 'VNP Remarks', type: 'notes', filter: { kind: 'text' } },
        { key: 'vnp_assigned_to', label: 'VNP Assigned To (file)', filter: { kind: 'text' } },
        { key: 'case_contact', label: 'Case Contact', filter: { kind: 'text' } },
        { key: 'website', label: 'Website', filter: { kind: 'text' } },
        { key: 'hotel_street', label: 'Hotel Street', filter: { kind: 'text' } },
        { key: 'hotel_city', label: 'Hotel City', filter: { kind: 'text' } },
        { key: 'hotel_post_code', label: 'Hotel Post Code', filter: { kind: 'text' } },
        { key: 'hotel_country', label: 'Hotel Country', filter: { kind: 'text' } },
        { key: 'room_type', label: 'Room Type', filter: { kind: 'text' } },
        { key: 'review_collection_date', label: 'Review Collection Date', type: 'date', filter: { kind: 'date' } },
        { key: 'due_to_property', label: 'Due to Property', filter: { kind: 'text' } },
        { key: 'due_to_vnp', label: 'Due to VNP / Invoice', filter: { kind: 'text' } },
        { key: 'reporting_contact', label: 'Reporting Contact', filter: { kind: 'text' } },
        { key: 'reservation_status', label: 'Reservation Status', filter: { kind: 'enum' } },
        { key: 'booked_date', label: 'Booked Date', type: 'date', filter: { kind: 'date' } },
        { key: 'batch_label', label: 'Batch (file)', filter: { kind: 'text' } },
        { key: 'over_160', label: 'Over 160', filter: { kind: 'enum' } },
        { key: 'days_since_chargeback', label: 'Days Since Chargeback', filter: { kind: 'number' } },
        { key: 'qp_username', label: 'QP Username', type: 'copyable', filter: { kind: 'text' } },
        { key: 'card_activity', label: 'Card Activity', type: 'notes', filter: { kind: 'text' } },
    ];

    // Shown by default; everything else is one click away in the Columns menu.
    const DEFAULT_VISIBLE = new Set([
        'reservation_id', 'property_name', 'ota_id', 'ota', 'portfolio', 'status', 'assignee',
        'amount_to_charge', 'safe_to_charge', 'currency', 'card_number', 'card_expiry', 'cvv',
        'processor', 'active_processors', 'flag', 'guest_name', 'check_in', 'check_out', 'charge_before', 'verdict',
        'recommended_action', 'action_date', 'charged_at', 'notes', 'file_name',
    ]);
    if (window.DATASET_VIEW === 'history') ['archived_at', 'archived_by_name', 'sent_to_comms_at'].forEach((k) => DEFAULT_VISIBLE.add(k));
    const DEFAULT_HIDDEN = new Set(COLUMNS.map((c) => c.key).filter((k) => !DEFAULT_VISIBLE.has(k)));
    // Column kinds by field type (mirrors FIELD_TYPES in services/chargeTemplate.js).
    const FILTER_KIND_BY_TYPE = {
        number: 'number', integer: 'number', currency: 'number', percent: 'number',
        date: 'date', datetime: 'date', boolean: 'enum', status: 'enum',
    };
    const CELL_TYPE_BY_TYPE = {
        currency: 'money', date: 'date', datetime: 'datetime', card: 'copyable', code: 'copyable',
        expiry: 'cardexpiry', longtext: 'notes', boolean: 'bool', url: 'url', email: 'email', percent: 'percent',
    };

    // Workflow enums (mirror services/chargeTemplate.js). Custom statuses added
    // in Settings are merged in at startup by loadStatusCatalogue().
    const STATUS_OPTIONS = ['Ready to Charge', 'Sent to Processor', 'Success', 'Declined', 'Failed'];

    // Status → badge variant (drives the colour of the status pill).
    const STATUS_VARIANT = {
        'Ready to Charge': 'warning',
        'Sent to Processor': 'info',
        'Success': 'success',
        'Declined': 'danger',
        'Failed': 'danger',
    };

    let allowedStatuses = null; // Set, once loaded
    function canSetStatus(status) {
        if (allowedStatuses) return allowedStatuses.has(status);
        return true;
    }
    // Resolves true when custom statuses exist (so rows may need repainting).
    async function loadStatusCatalogue() {
        try {
            const res = await fetch('/api/statuses', { headers: authHeaders() });
            if (!res.ok) return false;
            const data = await res.json();
            const items = data.items || [];
            items.forEach((it) => {
                if (!STATUS_OPTIONS.includes(it.name)) STATUS_OPTIONS.push(it.name);
                STATUS_VARIANT[it.name] = it.variant;
            });
            allowedStatuses = new Set(items.filter((it) => it.allowed).map((it) => it.name));
            return items.some((it) => it.custom);
        } catch (e) {
            console.error('Could not load statuses', e);
            return false;
        }
    }

    // Processors (Settings → Processors), for the Processor column's colours
    // and its inline editor.
    let processorList = [];
    async function loadProcessors() {
        try {
            const res = await fetch('/api/settings/processors', { headers: authHeaders() });
            if (!res.ok) return;
            processorList = (await res.json()).items || [];
            const apCol = COLUMNS.find((c) => c.key === 'active_processors');
            if (apCol) apCol.filter.options = [...processorList.map((p) => ({ value: p.name, label: `${p.name} active` })), { value: '__NONE__', label: 'No active processor' }];
        } catch (e) { /* the column still renders as plain text */ }
    }
    function processorColor(name) {
        const p = processorList.find((x) => String(x.name).toLowerCase() === String(name || '').toLowerCase());
        return p && p.color ? p.color : '';
    }

    // Chargebook tabs (filter my transactions by where they are in the flow).
    const STATUS_TABS = [
        { key: 'Ready to Charge', label: 'Ready to Charge' },
        { key: 'Sent to Processor', label: 'Sent to Processor' },
        { key: 'Other', label: 'Other' },
    ];

    // ===== Row-colour flags (keep thresholds in sync with chargeService) =====
    //   RED     urgent — Charge Before ≤3 days away (or past), or the card
    //           expires this month (or already has)
    //   YELLOW  Amount to Charge is over Safe To Charge Now
    //   ORANGE  declined before at this amount
    const URGENT_DAYS = 3;
    function cardExpired(row) {
        const m = String(row.card_expiry || '').match(/^(\d{2})\/(\d{4})$/);
        if (!m) return false;
        const now = new Date();
        return Number(m[2]) * 12 + Number(m[1]) <= now.getUTCFullYear() * 12 + now.getUTCMonth() + 1;
    }
    function daysUntil(value) {
        if (!value) return null;
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return null;
        const now = new Date();
        const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
        return Math.round((d.getTime() - today) / 86400000);
    }
    function overSafe(row) {
        const a = Number(row.amount_to_charge);
        const s = Number(row.safe_to_charge);
        return row.amount_to_charge != null && row.safe_to_charge != null && Number.isFinite(a) && Number.isFinite(s) && a > s;
    }
    // Display precedence: RED > YELLOW > ORANGE. Finished charges aren't flagged.
    function computeRowFlag(row) {
        if (VIEW === 'history' || VIEW === 'declined' || VIEW === 'success') return null;
        const days = daysUntil(row.charge_before);
        if (days !== null && days <= URGENT_DAYS) return { color: 'red', label: days < 0 ? 'Past charge-before' : days === 0 ? 'Charge today' : `Charge in ${days}d` };
        if (cardExpired(row)) return { color: 'red', label: 'Card expiring' };
        if (overSafe(row)) return { color: 'yellow', label: 'Over safe amount' };
        if (Number(row.times_declined) > 0) return { color: 'orange', label: `Declined ${row.times_declined}×` };
        if (Array.isArray(row.active_processors) && !row.active_processors.length && row.status === 'Ready to Charge') return { color: 'grey', label: 'No active processor' };
        return null;
    }

    // ===== View + role context =====
    const VIEW = window.DATASET_VIEW || 'all';
    const ROLE = localStorage.getItem('auth_role') || sessionStorage.getItem('auth_role') || '';
    const IS_ADMIN = ROLE === 'admin';
    // Only admins assign — members work what's in their Chargebook.
    const CAN_ASSIGN = IS_ADMIN;
    const CAN_MANAGE_BATCHES = IS_ADMIN;
    const CAN_ADD = VIEW === 'all' && IS_ADMIN;

    // Assignable users (fetched once, for the Assignee picker).
    let assignableUsers = null;
    let assignablePromise = null;
    function loadAssignableUsers() {
        if (assignableUsers) return Promise.resolve(assignableUsers);
        if (assignablePromise) return assignablePromise;
        assignablePromise = fetch('/api/users/assignable', { headers: authHeaders() })
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .then((d) => { assignableUsers = d.items || []; return assignableUsers; })
            .catch(() => { assignableUsers = []; return assignableUsers; });
        return assignablePromise;
    }

    const ROLE_LABELS = { admin: 'Admin', member: 'Member' };

    // Columns available for export + bulk update. `header` is the exact Excel
    // header the backend uses (master template + the app's own columns);
    // `key: true` marks the match key (Reservation ID) — always kept in bulk.
    // Filled from /api/charges/columns at startup.
    const TEMPLATE_COLUMNS = [{ header: 'reservation_id', label: 'Reservation ID', key: true }];
    let CATALOGUE = []; // master-template columns from /api/charges/columns
    async function loadTemplateColumns() {
        try {
            const res = await fetch(`${API_BASE}/columns`, { headers: authHeaders() });
            if (!res.ok) return;
            const data = await res.json();
            TEMPLATE_COLUMNS.length = 0;
            (data.master || []).forEach((c) => TEMPLATE_COLUMNS.push({ header: c.field, label: c.label, key: c.field === 'reservation_id' }));
            (data.system || []).forEach((c) => TEMPLATE_COLUMNS.push({ header: c.field, label: `${c.label} (app)` }));
            CATALOGUE = data.master || [];
            addCatalogueColumns(CATALOGUE);
            addCustomFormFields(CATALOGUE.filter((m) => m.custom));
        } catch (e) { /* the pickers keep Reservation ID only */ }
    }

    // Field a column filters on (key, unless overridden by filter.field)
    function filterField(col) {
        return (col.filter && col.filter.field) || col.key;
    }

    // Sentinel for the "(Blanks)" filter option (matches chargeService BLANK_FILTER).
    const BLANK_FILTER = '__BLANK__';

    // App-owned columns: stamped by the workflow, never typed in.
    const READ_ONLY = new Set(['reservation_id', 'flag', 'active_processors', 'archived_at', 'archived_by_name', 'file_name', 'sent_to_processor_at', 'charged_at', 'charged_by_name', 'charge_method', 'processor_response']);

    // Which inline editor a column uses on double-click. Returns null for
    // columns that can't be edited in place.
    //   routed:true  → goes through the workflow engine (PATCH /:id) + reloads.
    //   otherwise    → plain field overwrite (PATCH /:id/full).
    function editorFor(col) {
        if (READ_ONLY.has(col.key)) return null;
        switch (col.key) {
            case 'status': return { kind: 'status', field: 'status', routed: true };
            case 'assignee': return CAN_ASSIGN ? { kind: 'assignee', field: 'assigned_to', routed: true } : null;
            case 'action_date': return { kind: 'date', field: 'action_date', routed: true };
            case 'notes': return { kind: 'notes', field: 'notes', routed: true };
            case 'processor':
                if (processorList.length) return { kind: 'enum', field: 'processor', options: processorList.map((p) => ({ value: p.name, label: p.name })) };
                break;
            default: break;
        }
        const k = col.filter && col.filter.kind;
        if (col.fieldType === 'boolean') return { kind: 'enum', field: col.key, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] };
        if (col.type === 'date' || k === 'date') return { kind: 'date', field: col.key };
        if (/^money/.test(col.type || '') || k === 'number') return { kind: 'number', field: col.key };
        return { kind: 'text', field: col.key };
    }
    function isColumnEditable(col) {
        return !!editorFor(col);
    }
    // Members change only what is assigned to them (the server enforces it too).
    const USER_ID_EARLY = localStorage.getItem('auth_user_id') || sessionStorage.getItem('auth_user_id') || '';
    function canEditRow(row) {
        return IS_ADMIN || (row && row.assigned_to && String(row.assigned_to) === USER_ID_EARLY);
    }

    const ICONS = {
        check: '<svg viewBox="0 0 16 16"><path d="M3 8L7 12L13 5"/></svg>',
        cross: '<svg viewBox="0 0 16 16"><path d="M4 4L12 12M12 4L4 12"/></svg>',
        emptyTable: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="2"/><line x1="3" y1="11" x2="21" y2="11"/><line x1="9" y1="6" x2="9" y2="20"/></svg>',
        copy: '<svg viewBox="0 0 16 16"><rect x="4.5" y="4.5" width="9" height="10.5" rx="1.4"/><path d="M9 1.5H3.5C2.67 1.5 2 2.17 2 3v9"/></svg>',
        copyCheck: '<svg viewBox="0 0 16 16"><path d="M3 8L7 12L13 5"/></svg>',
        funnel: '<svg viewBox="0 0 16 16" fill="none"><path d="M2 3.5h12L9.5 9v4l-3-1.5V9L2 3.5z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>',
        funnelFilled: '<svg viewBox="0 0 16 16"><path d="M2 3.5h12L9.5 9v4l-3-1.5V9L2 3.5z" fill="currentColor"/></svg>',
        sortAsc: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 4h6M3 8h4M3 12h2M11 4v9M9 11l2 2 2-2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        sortDesc: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 4h2M3 8h4M3 12h6M11 13V4M9 6l2-2 2 2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        search: '<svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    };

    function initials(name) {
        const s = String(name || '').trim();
        if (!s) return '?';
        const parts = s.split(/\s+/);
        return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
    }

    function renderStatusBadge(value) {
        const v = String(value || '').trim();
        if (!v) return '<span class="cell-muted">—</span>';
        const variant = STATUS_VARIANT[v] || 'neutral';
        return `<span class="cell-badge status ${variant}">${escapeHtml(v)}</span>`;
    }

    function renderProcessorBadge(value) {
        const v = String(value || '').trim();
        if (!v) return '<span class="cell-muted">—</span>';
        const color = processorColor(v);
        const style = color ? ` style="--proc:${escapeHtml(color)}"` : '';
        return `<span class="proc-badge${color ? ' has-color' : ''}"${style}><span class="proc-dot"></span>${escapeHtml(v)}</span>`;
    }

    // OTA → the virtual card's brand (Expedia / Booking.com / Agoda logos).
    function otaBrand(ota) {
        const v = String(ota || '').toLowerCase();
        if (v.includes('expedia')) return 'expedia';
        if (v.includes('booking')) return 'booking';
        if (v.includes('agoda')) return 'agoda';
        return '';
    }
    function renderOtaBadge(value) {
        const v = String(value || '').trim();
        if (!v) return '<span class="cell-muted">—</span>';
        const brand = otaBrand(v);
        return `<span class="ota-badge${brand ? ` ota-${brand}` : ''}">${escapeHtml(v)}</span>`;
    }

    // Processor DB status per processor: Active green, Requested amber,
    // Closed / not created muted. Only Active ones can charge.
    function renderProcTags(row, { all = false } = {}) {
        const st = row && row.proc_status;
        if (!st) return '<span class="cell-muted">—</span>';
        const entries = Object.entries(st);
        const active = entries.filter(([, s]) => s === 'Active');
        const requested = entries.filter(([, s]) => s === 'Requested');
        if (!all && !active.length && !requested.length) return '<span class="proc-tag none">No processor</span>';
        const tag = (name, s) => {
            const cls = s === 'Active' ? 'active' : s === 'Requested' ? 'requested' : s === 'Closed' ? 'closed' : 'none';
            const label = s || 'Not created';
            return `<span class="proc-tag ${cls}" title="${escapeHtml(name)}: ${escapeHtml(label)}">${escapeHtml(name)}${all ? ` · ${escapeHtml(label)}` : ''}</span>`;
        };
        const list = all ? entries : [...active, ...requested];
        return `<span class="proc-tags">${list.map(([n, s]) => tag(n, s)).join('')}</span>`;
    }

    function renderMethodBadge(value) {
        const v = String(value || '').trim();
        if (!v) return '<span class="cell-muted">—</span>';
        const label = v === 'bulk' ? 'Bulk file' : v === 'individual' ? 'Individual' : v;
        return `<span class="cell-badge neutral">${escapeHtml(label)}</span>`;
    }

    function renderAssigneeChip(value) {
        const v = String(value || '').trim();
        if (!v) return '<span class="cell-muted">—</span>';
        return `
            <span class="assignee-chip">
                <span class="assignee-avatar">${escapeHtml(initials(v))}</span>
                <span class="assignee-name">${escapeHtml(v)}</span>
            </span>`;
    }

    // ============== Custom dropdown ==============
    // Native <select> option lists are drawn by the OS: on Windows they ignore the
    // dark theme and show white text on a white list. This draws its own list and
    // keeps the <select> (hidden) as the source of truth — picking an option sets
    // its value and fires a normal change event, so existing handlers are untouched.
    // The list lives on <body> because the filter popover clips and transforms its
    // children, which would trap a fixed-position menu inside it.
    let openSelectMenu = null; // { menu, btn }

    function closeSelectMenu(refocus) {
        if (!openSelectMenu) return;
        const { menu, btn } = openSelectMenu;
        openSelectMenu = null;
        menu.remove();
        btn.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        if (refocus) btn.focus();
    }

    function selectLabel(sel) {
        const opt = sel.options[sel.selectedIndex];
        return opt ? opt.textContent : '';
    }

    // Reflect a value set from code (the <select> fires no event for that).
    function syncCustomSelect(sel) {
        const wrap = sel.closest('.cs-wrap');
        if (wrap) wrap.querySelector('.cs-label').textContent = selectLabel(sel);
    }

    function openCustomSelect(sel, btn) {
        closeSelectMenu();
        const menu = document.createElement('div');
        menu.className = 'cs-menu';
        menu.setAttribute('role', 'listbox');
        Array.from(sel.options).forEach((opt) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = `cs-opt${opt.value === sel.value ? ' active' : ''}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
            item.dataset.value = opt.value;
            item.textContent = opt.textContent;
            menu.appendChild(item);
        });
        menu.addEventListener('click', (e) => {
            // Stay away from the document listeners that close the filter popover.
            e.stopPropagation();
            const item = e.target.closest('.cs-opt');
            if (!item) return;
            closeSelectMenu(true);
            sel.value = item.dataset.value;
            syncCustomSelect(sel);
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            // A handler may have re-rendered the popover: keep focus on the new control.
            if (!btn.isConnected && sel.dataset.action) {
                const next = document.querySelector(`select[data-action="${sel.dataset.action}"]`);
                const nextWrap = next && next.closest('.cs-wrap');
                if (nextWrap) nextWrap.querySelector('.cs-btn').focus();
            }
        });
        menu.addEventListener('keydown', (e) => {
            const items = Array.from(menu.querySelectorAll('.cs-opt'));
            const idx = items.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, idx + 1)].focus(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, idx - 1)].focus(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSelectMenu(true); }
            else if (e.key === 'Tab') { closeSelectMenu(true); }
        });
        document.body.appendChild(menu);

        const r = btn.getBoundingClientRect();
        menu.style.minWidth = `${r.width}px`;
        const margin = 8;
        const h = menu.offsetHeight;
        const below = window.innerHeight - r.bottom - margin;
        menu.style.top = `${below >= h || below >= r.top ? r.bottom + 4 : Math.max(margin, r.top - h - 4)}px`;
        menu.style.left = `${Math.max(margin, Math.min(r.left, window.innerWidth - menu.offsetWidth - margin))}px`;

        openSelectMenu = { menu, btn };
        btn.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        const active = menu.querySelector('.cs-opt.active') || menu.querySelector('.cs-opt');
        if (active) { active.focus({ preventScroll: true }); active.scrollIntoView({ block: 'nearest' }); }
    }

    // Swap a <select> for the custom dropdown. Its classes move onto the button,
    // so it keeps the look of the control it replaces.
    function enhanceSelect(sel) {
        if (sel.closest('.cs-wrap')) return;
        const wrap = document.createElement('span');
        wrap.className = 'cs-wrap';
        sel.parentNode.insertBefore(wrap, sel);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cs-btn ${sel.className}`;
        btn.setAttribute('aria-haspopup', 'listbox');
        btn.setAttribute('aria-expanded', 'false');
        const name = sel.getAttribute('aria-label');
        if (name) btn.setAttribute('aria-label', name);
        btn.innerHTML = `<span class="cs-label"></span><svg class="cs-chev" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        wrap.appendChild(btn);
        wrap.appendChild(sel);
        sel.classList.add('cs-native');
        btn.addEventListener('click', () => {
            if (openSelectMenu && openSelectMenu.btn === btn) closeSelectMenu(true);
            else openCustomSelect(sel, btn);
        });
        btn.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openCustomSelect(sel, btn); }
        });
        syncCustomSelect(sel);
    }

    // Capture phase: the filter popover stops its clicks from bubbling.
    document.addEventListener('click', (e) => {
        if (!openSelectMenu) return;
        if (openSelectMenu.menu.contains(e.target) || openSelectMenu.btn.contains(e.target)) return;
        closeSelectMenu();
    }, true);
    window.addEventListener('scroll', (e) => {
        if (!openSelectMenu) return;
        if (e.target && e.target.nodeType === 1 && openSelectMenu.menu.contains(e.target)) return;
        closeSelectMenu();
    }, true);
    window.addEventListener('resize', () => closeSelectMenu());

    // ============== Confirm dialog ==============
    function confirmDialog({ title, message, confirmLabel }) {
        return new Promise((resolve) => {
            const backdrop = document.createElement('div');
            backdrop.className = 'confirm-backdrop';
            backdrop.innerHTML = `
                <div class="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
                    <h2 class="confirm-title" id="confirm-title">${escapeHtml(title)}</h2>
                    ${message ? `<p class="confirm-message">${escapeHtml(message)}</p>` : ''}
                    <div class="confirm-actions">
                        <button type="button" class="btn btn-ghost" data-confirm-cancel>Cancel</button>
                        <button type="button" class="btn btn-primary" data-confirm-ok>${escapeHtml(confirmLabel)}</button>
                    </div>
                </div>`;
            const finish = (answer) => {
                document.removeEventListener('keydown', onKey, true);
                backdrop.remove();
                resolve(answer);
            };
            function onKey(e) {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
            }
            document.addEventListener('keydown', onKey, true);
            backdrop.addEventListener('click', (e) => {
                e.stopPropagation();
                if (e.target === backdrop || e.target.closest('[data-confirm-cancel]')) finish(false);
                else if (e.target.closest('[data-confirm-ok]')) finish(true);
            });
            document.body.appendChild(backdrop);
            backdrop.querySelector('[data-confirm-cancel]').focus();
        });
    }

    // ============== DOM refs ==============
    const theadRow = document.getElementById('data-thead-row');
    const tbody = document.getElementById('data-tbody');
    const countEl = document.getElementById('data-count');
    const paginationEl = document.getElementById('data-pagination');
    const searchEl = document.getElementById('search');
    const searchInput = document.getElementById('search-input');
    const toastEl = document.getElementById('toast');

    // ============== State ==============
    let PAGE_SIZE = 50;
    const PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 1000];
    let currentRows = [];
    let totalRows = 0;
    let currentPage = 1;
    let searchQuery = '';
    let loadSeq = 0;
    // "Show all" mode — pagination off, rows streamed in on scroll. Big chunks +
    // an early prefetch make it feel like the whole list is already loaded.
    const LAZY_CHUNK = 300;
    const LAZY_PREFETCH_PX = 1500; // start loading the next chunk this far from the bottom
    let showAll = true; // default on — the footer toggle switches back to pages
    let loadedCount = 0;   // rows currently loaded in show-all mode
    let loadingMore = false;

    // Per-column filters keyed by Mongo field (not column key — see filterField).
    // Shape per kind:
    //   text/enum: { op: 'in', value: [...] } | { op: 'contains', value }
    //   number:    { op: 'eq'|'ne'|'gt'|'gte'|'lt'|'lte', value } | { op: 'between', min, max }
    //   date:      { after: 'YYYY-MM-DD', before: 'YYYY-MM-DD' }
    let filterState = {};
    let sortState = null; // { key, dir }
    // "Recents" mode (History/Archive) — order by what the user recently sent there.
    let recentByMe = false;
    // Chargebook status tab (Ready to Charge / Sent to Processor / Other).
    let statusTab = 'Ready to Charge';
    let statusTabAutoPicked = false; // one-time auto-jump to the first non-empty tab
    // "Urgent" quick filter toggle — ANDs with the active filters.
    let urgentOnly = false;
    // "Chargeable only": hide what no processor can charge yet (Processor DB).
    // On by default where charging happens.
    const CHARGEABLE_VIEWS = ['inbox', 'unassigned', 'all'];
    let chargeableOnly = VIEW === 'inbox' || VIEW === 'unassigned';

    // Selected row ids — persists across pagination so users can build a
    // selection by paging through.
    const selectedIds = new Set();
    // _id → reservation_id for every row we've rendered (accumulates across
    // pages), so bulk "Copy IDs" works even for a cross-page selection.
    const rowResIdMap = new Map();

    // ===== Per-user table layout (column order + frozen count) =====
    // Saved in localStorage, keyed by user id — "exclusive to the user".
    const USER_ID = localStorage.getItem('auth_user_id') || sessionStorage.getItem('auth_user_id') || 'anon';
    const LAYOUT_KEY = `charge_col_layout_${USER_ID}`;
    const DEFAULT_ORDER = COLUMNS.map((c) => c.key);
    // Views that expose the "Freeze columns" control (#3).
    const FREEZE_VIEWS = ['all', 'inbox', 'unassigned', 'success', 'history', 'declined'];
    // Views that auto-refresh + show the manual refresh button (#1).
    const REFRESH_VIEWS = ['inbox', 'unassigned'];
    // Views that expose the "Recents" sort (what the user recently sent there).
    const RECENTS_VIEWS = ['success', 'history', 'declined'];

    // Table zoom (Google-Sheets style), saved per user. Applied as CSS zoom on
    // the table so the scroll area and toolbar stay full size.
    const ZOOM_KEY = `charge_table_zoom_${USER_ID}`;
    const ZOOM_LEVELS = [25, 50, 75, 90, 100, 110, 125, 150];
    let tableZoom = 100;
    try {
        const savedZoom = Number(localStorage.getItem(ZOOM_KEY));
        if (ZOOM_LEVELS.includes(savedZoom)) tableZoom = savedZoom;
    } catch (_) { /* storage unavailable — 100% */ }

    const KNOWN_KEYS = new Set(DEFAULT_ORDER);
    let columnOrder = DEFAULT_ORDER.slice();
    let frozenCount = 0;
    let columnWidths = {};        // { colKey: px } — resized columns
    let hiddenSet = new Set(DEFAULT_HIDDEN); // colKeys hidden (defaults until the user changes them)
    (function loadLayout() {
        try {
            const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
            if (Array.isArray(saved.order)) {
                // Keep only known keys, then splice in any columns added since the
                // layout was saved — placed right after their default-order
                // neighbour (so e.g. Category lands next to Assignee) rather than
                // dumped at the end.
                const ordered = saved.order.filter((k) => KNOWN_KEYS.has(k));
                DEFAULT_ORDER.forEach((k, i) => {
                    if (ordered.includes(k)) return;
                    let insertAt = ordered.length;
                    for (let j = i - 1; j >= 0; j--) {
                        const idx = ordered.indexOf(DEFAULT_ORDER[j]);
                        if (idx !== -1) { insertAt = idx + 1; break; }
                    }
                    ordered.splice(insertAt, 0, k);
                });
                columnOrder = ordered;
            }
            if (Number.isInteger(saved.frozen)) frozenCount = Math.max(0, saved.frozen);
            if (saved.widths && typeof saved.widths === 'object') {
                for (const [k, w] of Object.entries(saved.widths)) {
                    const n = Number(w);
                    if (KNOWN_KEYS.has(k) && Number.isFinite(n) && n > 0) columnWidths[k] = n;
                }
            }
            if (Array.isArray(saved.hidden)) {
                hiddenSet = new Set(saved.hidden.filter((k) => KNOWN_KEYS.has(k)));
                // Columns added after the layout was saved start at their default.
                const seen = new Set(saved.known || saved.order || []);
                DEFAULT_HIDDEN.forEach((k) => { if (!seen.has(k)) hiddenSet.add(k); });
            }
        } catch (e) { /* ignore malformed layout */ }
    })();
    // Every master-template column the table doesn't list yet (the newer
    // template columns and custom fields from Settings) is added at the end:
    // built-ins hidden, custom fields visible — unless the user's saved layout
    // already decided.
    let savedKnown = null;
    try { savedKnown = new Set(JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}').known || []); } catch (_) { savedKnown = new Set(); }
    function addCatalogueColumns(master) {
        let added = 0;
        for (const m of master) {
            if (KNOWN_KEYS.has(m.field) || m.type === 'status') continue;
            const kind = FILTER_KIND_BY_TYPE[m.type] || 'text';
            COLUMNS.push({ key: m.field, label: m.label + (m.custom ? '' : ''), type: CELL_TYPE_BY_TYPE[m.type] || undefined, fieldType: m.type, custom: !!m.custom, filter: { kind } });
            KNOWN_KEYS.add(m.field);
            DEFAULT_ORDER.push(m.field);
            if (!m.custom) DEFAULT_HIDDEN.add(m.field);
            if (!columnOrder.includes(m.field)) columnOrder.push(m.field);
            if (!savedKnown.has(m.field) && !m.custom) hiddenSet.add(m.field);
            added++;
        }
        if (added) { renderHead(); renderRows(currentRows); }
    }

    function saveLayout() {
        try {
            localStorage.setItem(LAYOUT_KEY, JSON.stringify({
                order: columnOrder,
                frozen: frozenCount,
                widths: columnWidths,
                hidden: Array.from(hiddenSet),
                known: DEFAULT_ORDER,
            }));
        } catch (e) { /* ignore quota */ }
    }
    // All columns in the user's order (includes hidden — for the columns menu).
    function orderedColumns() {
        return columnOrder.map((k) => COLUMNS.find((c) => c.key === k)).filter(Boolean);
    }
    // The columns actually rendered (order minus hidden) — used by every render path.
    function activeColumns() {
        return orderedColumns().filter((c) => !hiddenSet.has(c.key));
    }
    // Push per-column widths into a single <style> block so resizing is O(1) and
    // never touches individual rows (works with the table's auto layout because
    // width+min+max are pinned and the cells already clip overflow).
    function applyColumnWidths() {
        let styleEl = document.getElementById('col-width-styles');
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'col-width-styles';
            document.head.appendChild(styleEl);
        }
        const rules = Object.entries(columnWidths).map(([k, w]) => {
            const wpx = Number(w);
            if (!Number.isFinite(wpx) || wpx <= 0) return '';
            return `.data-table th[data-col-key="${k}"],.data-table td[data-col-key="${k}"]{width:${wpx}px;min-width:${wpx}px;max-width:${wpx}px;overflow:hidden;}`;
        }).filter(Boolean).join('\n');
        styleEl.textContent = rules;
    }
    // Whether the layout differs from the built-in default (drives the visibility
    // of the "Reset columns" button).
    function isLayoutModified() {
        if (frozenCount !== 0) return true;
        if (Object.keys(columnWidths).length) return true;
        if (hiddenSet.size !== DEFAULT_HIDDEN.size || [...hiddenSet].some((k) => !DEFAULT_HIDDEN.has(k))) return true;
        if (columnOrder.length !== DEFAULT_ORDER.length) return true;
        return columnOrder.some((k, i) => k !== DEFAULT_ORDER[i]);
    }
    function updateLayoutControls() {
        const btn = document.getElementById('reset-layout-btn');
        if (btn) btn.hidden = !isLayoutModified();
    }

    // Re-render the table after a layout change (order / hide / show).
    function applyLayoutChange() {
        saveLayout();
        renderHead();
        renderRows(currentRows);
        updateLayoutControls();
    }

    // Show/hide-columns dropdown, anchored to the toolbar "Columns" button.
    function initColumnsMenu(btn) {
        if (!btn) return;
        const menu = document.createElement('div');
        menu.className = 'columns-menu';
        menu.hidden = true;
        document.body.appendChild(menu);

        function render() {
            const items = orderedColumns().map((c) => {
                const vis = !hiddenSet.has(c.key);
                return `<label class="col-pick-item"><input type="checkbox" class="col-vis-check" data-col-key="${c.key}" ${vis ? 'checked' : ''}><span>${escapeHtml(c.label)}</span></label>`;
            }).join('');
            menu.innerHTML = `
                <div class="col-pick-head"><span>Columns</span><span class="col-pick-actions"><button type="button" class="col-pick-toggle" data-cols-defaults>Defaults</button><button type="button" class="col-pick-toggle" data-cols-showall>Show all</button></span></div>
                <div class="col-pick-list">${items}</div>`;
        }
        function position() {
            const r = btn.getBoundingClientRect();
            const w = 240;
            const margin = 12;
            let left = r.right - w;
            if (left + w > window.innerWidth - margin) left = window.innerWidth - w - margin;
            if (left < margin) left = margin;
            menu.style.left = `${left}px`;
            menu.style.top = `${r.bottom + 6}px`;
            menu.style.maxHeight = `${Math.max(160, window.innerHeight - r.bottom - 24)}px`;
        }
        function open() { render(); menu.hidden = false; position(); btn.classList.add('open'); }
        function close() { menu.hidden = true; btn.classList.remove('open'); }

        btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu.hidden) open(); else close(); });
        document.addEventListener('click', (e) => {
            if (menu.hidden) return;
            if (menu.contains(e.target) || btn.contains(e.target)) return;
            close();
        });
        menu.addEventListener('click', (e) => {
            if (e.target.closest('[data-cols-defaults]')) {
                hiddenSet = new Set(DEFAULT_HIDDEN);
                applyLayoutChange();
                render();
                return;
            }
            if (e.target.closest('[data-cols-showall]')) {
                hiddenSet = new Set();
                applyLayoutChange();
                render();
            }
        });
        menu.addEventListener('change', (e) => {
            const cb = e.target.closest('.col-vis-check');
            if (!cb) return;
            const key = cb.dataset.colKey;
            if (cb.checked) {
                hiddenSet.delete(key);
            } else if (activeColumns().length <= 1) {
                cb.checked = true; // keep at least one column visible
                showToast('error', 'At least one column must stay visible.');
                return;
            } else {
                hiddenSet.add(key);
            }
            applyLayoutChange();
        });
        window.addEventListener('resize', () => { if (!menu.hidden) position(); });
    }

    // ============== Auth helper ==============
    // The session travels in HttpOnly cookies, sent automatically on every
    // same-origin request — there is no token to attach.
    function authHeaders() {
        return {};
    }

    // ============== Formatting ==============
    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[ch]));
    }

    // Date-only fields are stored at UTC midnight, so read UTC components.
    // Displayed as MMM-DD-YYYY (e.g. "Aug-05-2026") regardless of upload format.
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function formatDate(value) {
        if (!value) return '—';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return escapeHtml(String(value));
        const mon = MONTHS[d.getUTCMonth()];
        const dd = String(d.getUTCDate()).padStart(2, '0');
        return `${mon}-${dd}-${d.getUTCFullYear()}`;
    }

    function formatTimeOnly(value) {
        const str = String(value).trim();
        // Pull out the HH:MM[:SS][ AM/PM] block — discard any date prefix.
        const match = str.match(/(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)/);
        return match ? match[1].trim() : str;
    }

    function formatExpiry(value) {
        const raw = String(value).trim();
        const digits = raw.replace(/\D/g, '');
        if (digits.length === 3) return `0${digits[0]}/${digits.slice(1)}`;
        if (digits.length === 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
        return raw;
    }

    // Card expiry is always displayed as MM/YYYY, defensively normalizing any
    // stray date-string / MM/YY values that predate the import fix.
    function formatExpiryDisplay(value) {
        const s = String(value == null ? '' : value).trim();
        if (!s) return '';
        let m = s.match(/^(\d{1,2})\/(\d{4})$/);
        if (m) return `${m[1].padStart(2, '0')}/${m[2]}`;
        m = s.match(/^(\d{1,2})\/(\d{2})$/);
        if (m) return `${m[1].padStart(2, '0')}/20${m[2]}`;
        if (/^\d+$/.test(s)) {
            const n = Number(s);
            if (n >= 10000 && n <= 80000) {
                // Excel serial → UTC date-only → MM/YYYY.
                const dd = new Date(Math.round((n - 25569) * 86400000));
                if (!Number.isNaN(dd.getTime())) return `${String(dd.getUTCMonth() + 1).padStart(2, '0')}/${dd.getUTCFullYear()}`;
            }
            return s;
        }
        const d = new Date(s);
        if (!Number.isNaN(d.getTime())) {
            const y = d.getUTCFullYear();
            if (y >= 1900 && y <= 2100) return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${y}`;
        }
        return s;
    }

    // Currency-aware: "USD 1,234.50" (a code is unambiguous across the many
    // currencies one batch can hold; symbols are not).
    function formatAmount(value, currency) {
        if (value == null || value === '') return '—';
        const n = Number(value);
        if (!Number.isFinite(n)) return escapeHtml(String(value));
        const num = n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const cur = String(currency || '').trim().toUpperCase();
        return cur ? `${escapeHtml(cur)} ${num}` : num;
    }

    function formatDateTimeShort(value) {
        if (!value) return '—';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return escapeHtml(String(value));
        let h = d.getHours();
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
        return `${MONTHS[d.getMonth()]}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
    }

    // Card number grouped in 4s for reading; the copy button copies digits only.
    function groupCard(value) {
        const digits = String(value || '').replace(/\s+/g, '');
        if (!/^\d+$/.test(digits)) return String(value || '');
        return (digits.match(/.{1,4}/g) || [digits]).join(' ');
    }

    function copyButton(value, label) {
        const safe = escapeHtml(String(value));
        return `<button type="button" class="copy-btn" data-copy="${safe}" aria-label="Copy ${escapeHtml(label)}" title="Copy ${escapeHtml(label)}">
                ${ICONS.copy.replace('<svg', '<svg class="copy-icon"')}
                ${ICONS.copyCheck.replace('<svg', '<svg class="copy-check"')}
            </button>`;
    }

    function formatCell(row, col) {
        if (col.type === 'procs') return { html: renderProcTags(row), cls: 'cell-procs' };
        if (col.type === 'flag') {
            const flag = computeRowFlag(row);
            return {
                html: flag
                    ? `<span class="flag-badge flag-${flag.color}">${escapeHtml(flag.label)}</span>`
                    : '<span class="cell-muted">—</span>',
                cls: '',
            };
        }

        const value = row[col.key];
        const empty = value == null || value === '';
        if (empty) {
            return { html: '<span class="cell-muted">—</span>', cls: 'cell-muted' };
        }
        switch (col.type) {
            case 'cardexpiry': {
                const exp = formatExpiryDisplay(value);
                return { html: `<span class="id-cell"><span class="id-value">${escapeHtml(exp)}</span>${copyButton(exp, col.label)}</span>`, cls: 'cell-copy' };
            }
            case 'money':
                return { html: formatAmount(value, row.currency), cls: 'cell-amount' };
            case 'money-safe': {
                // Highlight when the amount to charge exceeds what's safe.
                const warn = overSafe(row) ? ' cell-amount-warn' : '';
                return { html: formatAmount(value, row.currency), cls: `cell-amount${warn}` };
            }
            case 'date':
                return { html: formatDate(value), cls: '' };
            case 'datetime':
                return { html: formatDateTimeShort(value), cls: '' };
            case 'file-link': {
                const safe = escapeHtml(String(value));
                if (!CAN_MANAGE_BATCHES) return { html: safe, cls: '' };
                const href = `/batches?q=${encodeURIComponent(String(value))}`;
                return { html: `<a class="cell-link" href="${href}" title="Open in Batches">${safe}</a>`, cls: '' };
            }
            case 'status':
                return { html: renderStatusBadge(value), cls: 'cell-status' };
            case 'assignee':
                return { html: renderAssigneeChip(value), cls: 'cell-assignee' };
            case 'processor':
                return { html: renderProcessorBadge(value), cls: '' };
            case 'ota':
                return { html: renderOtaBadge(value), cls: '' };
            case 'method':
                return { html: renderMethodBadge(value), cls: '' };
            case 'bool':
                return { html: value ? '<span class="cell-badge success">Yes</span>' : '<span class="cell-badge neutral">No</span>', cls: '' };
            case 'percent':
                return { html: `${escapeHtml(String(value))}%`, cls: 'cell-amount' };
            case 'url': {
                const href = /^https?:\/\//i.test(String(value)) ? String(value) : `https://${value}`;
                return { html: `<a class="cell-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(String(value))}</a>`, cls: '' };
            }
            case 'email':
                return { html: `<a class="cell-link" href="mailto:${escapeHtml(String(value))}">${escapeHtml(String(value))}</a>`, cls: '' };
            case 'notes':
                return { html: `<span class="cell-notes">${escapeHtml(String(value))}</span>`, cls: 'cell-notes-wrap' };
            case 'card': {
                const digits = String(value).replace(/\s+/g, '');
                return {
                    html: `<span class="id-cell"><span class="id-value card-mono">${escapeHtml(groupCard(value))}</span>${copyButton(digits, col.label)}</span>`,
                    cls: 'cell-copy',
                };
            }
            case 'id':
            case 'copyable': {
                const cls = col.type === 'id' ? 'cell-id' : 'cell-copy';
                return {
                    html: `<span class="id-cell"><span class="id-value">${escapeHtml(String(value))}</span>${copyButton(value, col.label)}</span>`,
                    cls,
                };
            }
            default:
                return { html: escapeHtml(String(value)), cls: '' };
        }
    }

    // ============== Rendering ==============
    const EMPTY_MESSAGES = {
        inbox: 'Your Chargebook is clear. 🎉 New transactions appear here as soon as an admin assigns them to you.',
        unassigned: 'The backlog is empty — every Ready to Charge transaction has an owner.',
        all: 'No open transactions. Upload a batch from the Batches page to get started.',
        success: 'No successful charges waiting for review.',
        history: 'Nothing archived yet. Admins send transactions here from Success (“Export & send to History”) or Declined (“Export & archive” / “Send to Comms & archive”).',
        declined: 'Nothing declined. Long may it last.',
    };

    function renderHead() {
        const checkCell = `
            <th class="col-check">
                <label class="head-check-label" id="head-check-label">
                    <input type="checkbox" id="select-all-check" aria-label="Select all visible rows">
                    <span class="head-check-box"></span>
                </label>
            </th>
        `;
        // A drag handle to resize the column (drag its right edge, Sheets-style).
        const grip = (col) => `<span class="col-resize" data-col-key="${col.key}" title="Drag to resize • double-click to auto-fit"></span>`;
        const cols = activeColumns().map((col) => {
            const drag = ` draggable="true" data-col-key="${col.key}"`;
            if (!col.filter) {
                return `<th${drag}><span class="th-label">${escapeHtml(col.label)}</span>${grip(col)}</th>`;
            }
            const field = filterField(col);
            const filterActive = !!filterState[field];
            const sortActive = sortState && sortState.key === field;
            const activeCls = filterActive || sortActive ? ' active' : '';
            return `
                <th${drag}>
                    <span class="th-label">${escapeHtml(col.label)}</span>
                    <button class="filter-btn${activeCls}" data-filter-col="${col.key}" aria-label="Filter ${escapeHtml(col.label)}">${
                        filterActive ? ICONS.funnelFilled : ICONS.funnel
                    }</button>
                    ${grip(col)}
                </th>`;
        }).join('');
        // Trailing actions column (row Edit button).
        const actionsCell = '<th class="col-actions" aria-label="Actions"></th>';
        theadRow.innerHTML = checkCell + cols + actionsCell;
        updateSelectAllUi();
        applyColumnWidths();
        applyFrozenColumns();
    }

    function renderRows(rows) {
        const cols = activeColumns();
        const colspan = cols.length + 2; // + checkbox + actions
        if (!rows.length) {
            const message = searchQuery
                ? `No rows match &ldquo;<strong>${escapeHtml(searchQuery)}</strong>&rdquo;. Try a different search.`
                : EMPTY_MESSAGES[VIEW] || 'Nothing here yet.';
            tbody.innerHTML = `
                <tr><td colspan="${colspan}">
                    <div class="data-empty">
                        <div class="empty-icon">${ICONS.emptyTable}</div>
                        <div>${message}</div>
                    </div>
                </td></tr>`;
            countEl.textContent = searchQuery ? '0 matches' : '0 total';
            updateSelectAllUi();
            return;
        }
        tbody.innerHTML = '';
        const cols2 = cols;
        const frag = document.createDocumentFragment();
        rows.forEach((row, i) => frag.appendChild(makeRowTr(row, i, cols2)));
        tbody.appendChild(frag);
        countEl.textContent = searchQuery
            ? `${totalRows} match${totalRows === 1 ? '' : 'es'}`
            : `${totalRows} total`;
        updateSelectAllUi();
        applyColumnWidths();
        applyFrozenColumns();
    }

    // Build one <tr> for a row (shared by full render + lazy-load append).
    function makeRowTr(row, i, cols) {
        const columns = cols || activeColumns();
        const id = String(row._id);
        if (row.reservation_id != null && row.reservation_id !== '') rowResIdMap.set(id, row.reservation_id);
        const isSelected = selectedIds.has(id);
        const tr = document.createElement('tr');
        tr.style.animationDelay = `${Math.min(i * 18, 360)}ms`;
        tr.dataset.rowId = id;
        const flag = computeRowFlag(row);
        if (flag) tr.classList.add(`row-flag-${flag.color}`);
        if (isSelected) tr.classList.add('row-selected');
        const rowEditable = canEditRow(row);
        const cells = columns.map((col) => {
            const cell = formatCell(row, col);
            const titleAttr = row[col.key] != null && row[col.key] !== ''
                ? ` title="${escapeHtml(String(row[col.key]))}"`
                : '';
            const editCls = rowEditable && isColumnEditable(col) ? ' cell-editable' : '';
            return `<td class="${cell.cls}${editCls}" data-col-key="${col.key}"${titleAttr}>${cell.html}</td>`;
        }).join('');
        tr.innerHTML = `
            <td class="col-check">
                <label class="row-check-label">
                    <input type="checkbox" class="row-check" data-row-id="${id}" ${isSelected ? 'checked' : ''}>
                    <span class="row-check-box"></span>
                </label>
            </td>
            ${cells}
            <td class="col-actions">
                <div class="row-actions">
                    ${rowEditable ? `<button type="button" class="row-act-btn" data-edit-row aria-label="Edit transaction" title="Edit transaction">
                        <svg viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5l2 2L6 12l-2.5.5L4 10z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>
                    </button>` : ''}
                    <button type="button" class="row-act-btn" data-view-row aria-label="View details" title="View details">
                        <svg viewBox="0 0 16 16" fill="none"><path d="M1.5 8S3.8 3.5 8 3.5 14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.3"/></svg>
                    </button>
                </div>
            </td>
        `;
        return tr;
    }

    // Append rows to the bottom without clearing (lazy-load / Show all).
    function appendRowElements(rows) {
        const cols = activeColumns();
        const frag = document.createDocumentFragment();
        rows.forEach((row) => frag.appendChild(makeRowTr(row, 0, cols)));
        tbody.appendChild(frag);
        updateSelectAllUi();
        applyColumnWidths();
        applyFrozenColumns();
    }

    // ============================================================
    //          Freeze columns (sticky first N) — feature #3
    // ============================================================
    // Freezes the checkbox column + the first `frozenCount` data columns, using
    // measured header widths to compute each sticky left offset.
    function applyTableZoom() {
        const table = document.querySelector('.data-table');
        if (table) table.style.zoom = tableZoom === 100 ? '' : String(tableZoom / 100);
        applyFrozenColumns();
        if (showAll) maybeFillViewport(); // zooming out may leave room for more rows
    }

    function applyFrozenColumns() {
        const table = document.querySelector('.data-table');
        if (!table || !theadRow) return;
        // Clear any previous freeze styling.
        table.querySelectorAll('.col-frozen, .col-frozen-last').forEach((el) => {
            el.classList.remove('col-frozen', 'col-frozen-last');
            el.style.left = '';
        });
        const n = Math.min(frozenCount, activeColumns().length);
        if (n <= 0) { table.classList.remove('has-frozen'); return; }
        table.classList.add('has-frozen');

        const headCells = Array.from(theadRow.children); // [check, ...cols, actions]
        const freezeUpTo = n + 1; // include the checkbox column
        const bodyRows = Array.from(tbody.querySelectorAll('tr'));
        let left = 0;
        for (let i = 0; i < freezeUpTo && i < headCells.length; i++) {
            const th = headCells[i];
            // getBoundingClientRect is in zoomed (screen) px; `left` is applied
            // inside the zoomed table, so convert back.
            const width = th.getBoundingClientRect().width / (tableZoom / 100);
            const isLast = i === freezeUpTo - 1;
            th.classList.add('col-frozen');
            if (isLast) th.classList.add('col-frozen-last');
            th.style.left = `${left}px`;
            for (const tr of bodyRows) {
                const td = tr.children[i];
                if (!td || td.hasAttribute('colspan')) continue; // skip empty-state row
                td.classList.add('col-frozen');
                if (isLast) td.classList.add('col-frozen-last');
                td.style.left = `${left}px`;
            }
            left += width;
        }
    }

    function buildPageList(current, total) {
        const set = new Set([1, total, current - 1, current, current + 1]);
        const valid = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
        const out = [];
        for (let i = 0; i < valid.length; i++) {
            if (i > 0 && valid[i] - valid[i - 1] > 1) out.push('...');
            out.push(valid[i]);
        }
        return out;
    }

    // The "Show all" toggle, shared by both pagination modes.
    function showAllToggleHtml() {
        return `<button class="page-btn show-all-toggle${showAll ? ' active' : ''}" data-action="toggle-show-all" title="Load the whole list on scroll (no pages)">${showAll ? 'Show all ✓' : 'Show all'}</button>`;
    }

    function renderPagination() {
        if (totalRows === 0) {
            paginationEl.hidden = true;
            paginationEl.innerHTML = '';
            return;
        }
        paginationEl.hidden = false;

        // Show-all mode: present the full total so it reads as fully loaded; the
        // streaming happens invisibly as the user scrolls.
        if (showAll) {
            paginationEl.innerHTML = `
                <div class="pagination-info">Showing all ${totalRows}</div>
                <div class="pagination-controls">${showAllToggleHtml()}</div>
            `;
            return;
        }

        const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
        if (currentPage > totalPages) currentPage = totalPages;

        const startNum = (currentPage - 1) * PAGE_SIZE + 1;
        const endNum = Math.min(currentPage * PAGE_SIZE, totalRows);
        const pages = buildPageList(currentPage, totalPages);
        const pageBtns = pages
            .map((p) => {
                if (p === '...') return '<span class="page-dots">…</span>';
                const cls = p === currentPage ? ' active' : '';
                return `<button class="page-btn${cls}" data-page="${p}">${p}</button>`;
            })
            .join('');

        // Include the current size (even if it's a custom value) plus a "Custom…" option.
        const sizeValues = PAGE_SIZE_OPTIONS.slice();
        if (!sizeValues.includes(PAGE_SIZE)) sizeValues.push(PAGE_SIZE);
        sizeValues.sort((a, b) => a - b);
        const sizeOpts = sizeValues
            .map((n) => `<option value="${n}"${n === PAGE_SIZE ? ' selected' : ''}>${n}</option>`)
            .join('') + '<option value="custom">Custom…</option>';

        paginationEl.innerHTML = `
            <div class="pagination-info">
                Showing ${startNum}–${endNum} of ${totalRows}
                <span class="page-size-wrap">
                    <label for="page-size-select">Rows</label>
                    <select class="page-size-select" id="page-size-select" aria-label="Rows per page">${sizeOpts}</select>
                </span>
            </div>
            <div class="pagination-controls">
                <button class="page-btn" data-action="prev" ${currentPage <= 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>
                ${pageBtns}
                <button class="page-btn" data-action="next" ${currentPage >= totalPages ? 'disabled' : ''} aria-label="Next page">›</button>
                ${showAllToggleHtml()}
            </div>
        `;
        paginationEl.querySelectorAll('select').forEach(enhanceSelect);
    }

    // ============== Copy-to-clipboard on Hotel cell ==============
    tbody.addEventListener('click', async (e) => {
        const btn = e.target.closest('.copy-btn');
        if (!btn) return;
        // Don't let row click open the details modal when the copy button is hit
        e.stopPropagation();
        const value = btn.dataset.copy;
        if (!value) return;
        try {
            await copyToClipboard(value);
            btn.classList.add('copied');
            setTimeout(() => btn.classList.remove('copied'), 1200);
        } catch (err) {
            console.error(err);
            showToast('error', 'Could not copy to clipboard.');
        }
    });

    // ============== Row interactions ==============
    // Double-click a cell → inline edit that cell. The details modal and the
    // full-edit form each open from their own icon in the row actions column
    // (single-clicking a row no longer does anything, to avoid surprises).
    tbody.addEventListener('dblclick', (e) => {
        if (e.target.closest('.copy-btn, [data-copy], .cell-link, .col-actions')) return;
        const td = e.target.closest('td');
        if (!td || td.classList.contains('col-check') || td.classList.contains('col-actions')) return;
        const col = COLUMNS.find((c) => c.key === td.dataset.colKey);
        if (!col) return;
        const tr = td.closest('tr[data-row-id]');
        if (!tr) return;
        const row = currentRows.find((r) => String(r._id) === tr.dataset.rowId);
        if (!canEditRow(row)) { showToast('error', "Only the assignee (or an admin) can edit this transaction."); return; }
        e.preventDefault();
        openCellEditor(tr.dataset.rowId, col, td);
    });

    // Row action buttons: Edit (full-record form) + View (details modal).
    tbody.addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-edit-row]');
        const viewBtn = e.target.closest('[data-view-row]');
        if (!editBtn && !viewBtn) return;
        e.stopPropagation();
        const tr = (editBtn || viewBtn).closest('tr[data-row-id]');
        if (!tr) return;
        const row = currentRows.find((r) => String(r._id) === tr.dataset.rowId);
        if (!row) return;
        if (editBtn) editRecordModal.open(row);
        else openDetailsModal(row);
    });

    // ============== Multiselect ==============
    const exportBtn = document.getElementById('export-btn');
    const exportMenu = document.getElementById('export-menu');
    const exportSelectedBtn = document.getElementById('export-selected-btn');
    const exportCountEl = document.getElementById('export-count');

    // Column checklist for exports (default: all selected).
    (function injectExportColumns() {
        if (!exportMenu) return;
        const list = TEMPLATE_COLUMNS.map((c) =>
            `<label class="col-pick-item"><input type="checkbox" class="export-col-check" value="${escapeHtml(c.header)}" checked><span>${escapeHtml(c.label)}</span></label>`
        ).join('');
        const block = document.createElement('div');
        block.className = 'export-cols';
        block.innerHTML = `
            <div class="col-pick-head">
                <span>Columns</span>
                <button type="button" class="col-pick-toggle" data-cols-toggle>Deselect all</button>
            </div>
            <div class="col-pick-list">${list}</div>
        `;
        exportMenu.insertBefore(block, exportMenu.firstChild);
    })();

    function getExportColumns() {
        const boxes = Array.from(exportMenu.querySelectorAll('.export-col-check'));
        return boxes.filter((b) => b.checked).map((b) => b.value);
    }

    // Per-row checkbox change
    tbody.addEventListener('change', (e) => {
        const checkbox = e.target.closest('.row-check');
        if (!checkbox) return;
        const id = checkbox.dataset.rowId;
        if (!id) return;
        if (checkbox.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        // Toggle selected-row styling without re-rendering
        const tr = checkbox.closest('tr');
        if (tr) tr.classList.toggle('row-selected', checkbox.checked);
        updateSelectAllUi();
    });

    // Select-all (visible) checkbox
    theadRow.addEventListener('change', (e) => {
        if (e.target.id !== 'select-all-check') return;
        const checked = e.target.checked;
        currentRows.forEach((row) => {
            const id = String(row._id);
            if (checked) selectedIds.add(id);
            else selectedIds.delete(id);
        });
        // Reflect in the rendered rows
        document.querySelectorAll('.row-check').forEach((cb) => {
            const id = cb.dataset.rowId;
            cb.checked = selectedIds.has(id);
            const tr = cb.closest('tr');
            if (tr) tr.classList.toggle('row-selected', cb.checked);
        });
        updateSelectAllUi();
    });

    function updateSelectAllUi() {
        const headCheck = document.getElementById('select-all-check');
        const headLabel = document.getElementById('head-check-label');
        if (!headCheck || !headLabel) return;
        const visibleIds = currentRows.map((r) => String(r._id));
        const visibleSelected = visibleIds.filter((id) => selectedIds.has(id));
        if (visibleIds.length === 0) {
            headCheck.checked = false;
            headLabel.classList.remove('indeterminate');
        } else if (visibleSelected.length === visibleIds.length) {
            headCheck.checked = true;
            headLabel.classList.remove('indeterminate');
        } else if (visibleSelected.length === 0) {
            headCheck.checked = false;
            headLabel.classList.remove('indeterminate');
        } else {
            headCheck.checked = false;
            headLabel.classList.add('indeterminate');
        }
        updateExportSelectedState();
    }

    function updateExportSelectedState() {
        const n = selectedIds.size;
        exportSelectedBtn.disabled = n === 0;
        if (n > 0) {
            exportCountEl.hidden = false;
            exportCountEl.textContent = `(${n})`;
        } else {
            exportCountEl.hidden = true;
        }
        refreshBulkBar();
    }

    // ============== Export dropdown ==============
    exportBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = exportMenu.hidden;
        exportMenu.hidden = !open;
        exportBtn.classList.toggle('open', open);
    });

    document.addEventListener('click', (e) => {
        if (exportMenu.hidden) return;
        if (exportBtn.contains(e.target) || exportMenu.contains(e.target)) return;
        exportMenu.hidden = true;
        exportBtn.classList.remove('open');
    });

    exportMenu.addEventListener('click', async (e) => {
        // Toggle-all for the column checklist.
        const toggle = e.target.closest('[data-cols-toggle]');
        if (toggle) {
            const boxes = Array.from(exportMenu.querySelectorAll('.export-col-check'));
            const anyChecked = boxes.some((b) => b.checked);
            boxes.forEach((b) => { b.checked = !anyChecked; });
            toggle.textContent = anyChecked ? 'Select all' : 'Deselect all';
            return;
        }
        // Clicks on the checkboxes shouldn't trigger an export or close the menu.
        if (e.target.closest('.col-pick-list')) return;

        const btn = e.target.closest('[data-action]');
        if (!btn || btn.disabled) return;
        const action = btn.dataset.action;

        const columns = getExportColumns();
        if (columns.length === 0) {
            showToast('error', 'Select at least one column to export.');
            return;
        }

        exportMenu.hidden = true;
        exportBtn.classList.remove('open');
        if (action === 'export-all') {
            await downloadExport({
                view: VIEW,
                filters: filterState,
                sort: sortState ? [sortState] : [],
                search: searchQuery || undefined,
                columns,
                urgentOnly: urgentOnly || undefined,
                chargeableOnly: chargeableOnly || undefined,
            }, 'Exporting all rows…');
        } else if (action === 'export-selected') {
            const ids = Array.from(selectedIds);
            if (ids.length === 0) return;
            await downloadExport({ ids, columns }, `Exporting ${ids.length} row${ids.length === 1 ? '' : 's'}…`);
        }
    });

    async function downloadExport(body, loadingLabel, endpoint, filePrefix) {
        endpoint = endpoint || `${API_BASE}/export`;
        filePrefix = filePrefix || 'charge-export';
        const originalHtml = exportBtn.innerHTML;
        exportBtn.disabled = true;
        exportBtn.innerHTML = `<span class="btn-mini-spinner"></span>${escapeHtml(loadingLabel || 'Exporting…')}`;
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Export failed');
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            // The server names the file when it can (attachment export: one hotel).
            const serverName = res.headers.get('X-Export-Filename');
            const filename = serverName
                ? decodeURIComponent(serverName)
                : `${filePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`;
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('success', `Exported ${filename}`);
        } catch (err) {
            console.error(err);
            showToast('error', err.message || 'Could not export the dataset.');
        } finally {
            exportBtn.disabled = false;
            exportBtn.innerHTML = originalHtml;
        }
    }

    async function copyToClipboard(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text);
        }
        // Fallback for non-HTTPS contexts (e.g. http://localhost in some browsers)
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
    }

    paginationEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.page-btn');
        if (!btn || btn.disabled) return;
        if (btn.dataset.action === 'toggle-show-all') {
            showAll = !showAll;
            currentPage = 1;
            const wrap = document.getElementById('data-table-wrap');
            if (wrap) { wrap.scrollLeft = 0; wrap.scrollTop = 0; }
            loadData();
            return;
        }
        const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
        if (btn.dataset.action === 'prev') {
            if (currentPage <= 1) return;
            currentPage--;
        } else if (btn.dataset.action === 'next') {
            if (currentPage >= totalPages) return;
            currentPage++;
        } else if (btn.dataset.page) {
            const next = Number(btn.dataset.page);
            if (next === currentPage) return;
            currentPage = next;
        } else {
            return;
        }
        loadData();
        // Scroll the table back to the top-left when paging (re-expands the
        // stats via the scroll listener and shows column 1 first).
        const wrap = document.getElementById('data-table-wrap');
        if (wrap) { wrap.scrollLeft = 0; wrap.scrollTop = 0; }
    });

    paginationEl.addEventListener('change', (e) => {
        const sel = e.target.closest('.page-size-select');
        if (!sel) return;
        if (sel.value === 'custom') {
            promptCustomPageSize(sel);
            return;
        }
        const next = Number(sel.value);
        if (!next || next === PAGE_SIZE) return;
        PAGE_SIZE = next;
        currentPage = 1;
        loadData();
    });

    // Swap the size <select> for a number input so the user can type any value.
    function promptCustomPageSize(sel) {
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '1';
        input.max = '100000';
        input.value = PAGE_SIZE;
        input.className = 'page-size-select page-size-custom';
        input.setAttribute('aria-label', 'Custom rows per page');
        (sel.closest('.cs-wrap') || sel).replaceWith(input);
        input.focus();
        input.select();
        let done = false;
        const apply = (commit) => {
            if (done) return;
            done = true;
            if (commit) {
                const n = Math.max(1, Math.min(100000, Math.floor(Number(input.value) || PAGE_SIZE)));
                if (n !== PAGE_SIZE) { PAGE_SIZE = n; currentPage = 1; }
            }
            loadData(); // re-renders the pagination (restores the <select>)
        };
        input.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') { ev.preventDefault(); apply(true); }
            else if (ev.key === 'Escape') { ev.preventDefault(); apply(false); }
        });
        input.addEventListener('blur', () => apply(true));
    }

    // ============== Data loading ==============
    // opts.silent — used by the 10s auto-refresh: no dim/loading state and no
    // row entrance animation, so the table doesn't "flash" every poll.
    // Shared query body for the dataset endpoint.
    function queryBody(skip, limit) {
        return {
            view: VIEW,
            limit,
            skip,
            search: searchQuery || undefined,
            filters: filterState,
            sort: sortState ? [sortState] : [],
            recentByMe: recentByMe || undefined,
            statusTab: VIEW === 'inbox' ? statusTab : undefined,
            urgentOnly: urgentOnly || undefined,
                chargeableOnly: chargeableOnly || undefined,
        };
    }

    async function loadData(opts = {}) {
        const silent = !!opts.silent;
        const seq = ++loadSeq;
        if (!silent) tbody.classList.add('loading');
        else tbody.classList.add('no-anim');
        // In show-all mode the first load fetches one chunk; the rest stream in
        // on scroll via loadMore().
        const limit = showAll ? LAZY_CHUNK : PAGE_SIZE;
        const skip = showAll ? 0 : (currentPage - 1) * PAGE_SIZE;
        try {
            const res = await fetch(`${API_BASE}/query`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify(queryBody(skip, limit)),
            });
            if (res.status === 401) {
                window.location.replace('/login');
                return;
            }
            if (res.status === 403) {
                showToast('error', 'You do not have access to this view.');
                return;
            }
            const data = await res.json();
            if (seq !== loadSeq) return;

            if (
                !showAll &&
                data.total > 0 &&
                (data.items || []).length === 0 &&
                currentPage > 1
            ) {
                currentPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
                return loadData();
            }

            currentRows = data.items || [];
            totalRows = data.total || 0;
            loadedCount = currentRows.length;
            renderRows(currentRows);
            renderPagination();
            renderHead();
            if (showAll) maybeFillViewport();
        } catch (e) {
            console.error('Failed to load dataset', e);
            if (!silent) showToast('error', 'Could not load the dataset.');
        } finally {
            if (seq === loadSeq) tbody.classList.remove('loading');
            if (silent) requestAnimationFrame(() => tbody.classList.remove('no-anim'));
        }
    }

    // Fetch and append the next chunk (show-all streaming). The row count in the
    // footer stays at the full total, so this is invisible to the user.
    async function loadMore() {
        if (!showAll || loadingMore || loadedCount >= totalRows) return;
        loadingMore = true;
        const seq = loadSeq; // abort if a fresh full load happens meanwhile
        try {
            const res = await fetch(`${API_BASE}/query`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify(queryBody(loadedCount, LAZY_CHUNK)),
            });
            if (!res.ok) return;
            const data = await res.json();
            if (seq !== loadSeq || !showAll) return;
            const newRows = data.items || [];
            newRows.forEach((r) => currentRows.push(r));
            totalRows = data.total || totalRows;
            loadedCount = currentRows.length;
            appendRowElements(newRows);
        } catch (e) {
            console.error('Failed to load more rows', e);
        } finally {
            loadingMore = false;
            if (seq === loadSeq && showAll) maybeFillViewport();
        }
    }

    // If the loaded rows don't fill the scroll area yet, keep loading so the
    // user always has something to scroll (and can trigger the next chunk).
    function maybeFillViewport() {
        const wrap = document.getElementById('data-table-wrap');
        if (!wrap || loadingMore || loadedCount >= totalRows) return;
        if (wrap.scrollHeight <= wrap.clientHeight + 40) loadMore();
    }

    // Infinite scroll: load the next chunk as the user nears the bottom.
    (function bindInfiniteScroll() {
        const wrap = document.getElementById('data-table-wrap');
        if (!wrap) return;
        wrap.addEventListener('scroll', () => {
            if (!showAll) return;
            if (wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - LAZY_PREFETCH_PX) loadMore();
        }, { passive: true });
    })();

    // ============== Search ==============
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
                await loadData();
            } finally {
                searchEl.classList.remove('loading');
            }
        }, 250);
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
        // eslint-disable-next-line no-unused-expressions
        toastEl.offsetHeight;
        toastEl.classList.add('visible');
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('visible');
            setTimeout(() => { toastEl.hidden = true; }, 300);
        }, 4500);
    }

    // ============== Details modal ==============
    const detailsBackdrop = document.getElementById('details-modal');
    const detailsModal = document.getElementById('details-modal-inner');
    const detailsResId = document.getElementById('details-res-id');
    const detailsDba = document.getElementById('details-dba');
    const detailsAmount = document.getElementById('details-amount');
    const detailsBody = document.getElementById('details-body');
    const detailsCloseBtn = document.getElementById('details-close');
    const detailsPrevBtn = document.getElementById('details-prev');
    const detailsNextBtn = document.getElementById('details-next');
    let currentDetailIndex = -1;

    // Field groups shown in the details view (the card + charge tiles sit above).
    const DETAIL_GROUPS = [
        {
            title: 'Charging',
            fields: [
                { key: 'status', label: 'Processing Status', render: 'badge-status' },
                { key: 'assignee', label: 'Assignee', render: 'badge-assignee' },
                { key: 'processor', label: 'Processor', render: 'processor' },
                { key: 'flag', label: 'Flag', render: 'flag' },
                { key: 'charge_before', label: 'Charge Before', formatter: formatDate },
                { key: 'action_date', label: 'Status Date', formatter: formatDate },
                { key: 'sent_to_processor_at', label: 'Sent to Processor', formatter: formatDateTime },
                { key: 'charged_at', label: 'Charged At', formatter: formatDateTime },
                { key: 'charged_by_name', label: 'Charged By' },
                { key: 'charge_method', label: 'Method', render: 'method' },
                { key: 'processor_response', label: 'Processor Response' },
                { key: 'notes', label: 'Notes' },
            ],
        },
        {
            title: 'Property',
            fields: [
                { key: 'property_name', label: 'Property' },
                { key: 'ota_id', label: 'OTA ID', copy: true },
                { key: 'ota', label: 'OTA' },
                { key: 'ota_posting_type', label: 'OTA Posting Type' },
                { key: 'portfolio', label: 'Portfolio' },
                { key: 'sub_portfolio', label: 'Sub Portfolio' },
                { key: 'descriptor', label: 'Descriptor', copy: true },
                { key: 'website', label: 'Website' },
                { key: 'hotel_street', label: 'Street' },
                { key: 'hotel_city', label: 'City' },
                { key: 'hotel_post_code', label: 'Post Code' },
                { key: 'hotel_country', label: 'Country' },
            ],
        },
        {
            title: 'Reservation',
            fields: [
                { key: 'guest_name', label: 'Guest' },
                { key: 'hotel_confirmation_code', label: 'Hotel Confirmation Code', copy: true },
                { key: 'check_in', label: 'Check In', formatter: formatDate },
                { key: 'check_out', label: 'Check Out', formatter: formatDate },
                { key: 'booked_date', label: 'Booked Date', formatter: formatDate },
                { key: 'room_type', label: 'Room Type' },
                { key: 'reservation_status', label: 'Reservation Status' },
                { key: 'source', label: 'Source' },
            ],
        },
        {
            title: 'Card analysis',
            fields: [
                { key: 'verdict', label: 'Verdict' },
                { key: 'recommended_action', label: 'Recommended Action' },
                { key: 'red_flags', label: 'Red Flags' },
                { key: 'card_status', label: 'Card / Charge Status' },
                { key: 'times_declined', label: 'Times Declined At This Amount' },
                { key: 'booking_amount', label: 'Booking Amount', render: 'money' },
                { key: 'posted_charges', label: 'Posted Charges', render: 'money' },
                { key: 'posted_refunds', label: 'Posted Refunds', render: 'money' },
                { key: 'net_collected', label: 'Net Collected', render: 'money' },
                { key: 'implied_card_limit', label: 'Implied Card Limit', render: 'money' },
                { key: 'phantom_balance', label: 'Phantom Balance', render: 'money' },
                { key: 'owed_not_on_card', label: 'Owed But Not On Card', render: 'money' },
                { key: 'calculated_amount', label: 'Calculated Amount', render: 'money' },
                { key: 'amount_match', label: 'Amount Match' },
                { key: 'activity_rows', label: 'Activity Rows' },
                { key: 'transaction_count', label: 'Transaction Count' },
            ],
        },
        {
            title: 'VNP & reporting',
            fields: [
                { key: 'vnp_remarks', label: 'VNP Remarks' },
                { key: 'vnp_assigned_to', label: 'VNP Assigned To (file)' },
                { key: 'case_contact', label: 'Case Contact' },
                { key: 'reporting_contact', label: 'Reporting Contact' },
                { key: 'qp_username', label: 'QP Username', copy: true },
                { key: 'review_collection_date', label: 'Review Collection Date', formatter: formatDate },
                { key: 'due_to_property', label: 'Due to Property' },
                { key: 'due_to_vnp', label: 'Due to VNP / Invoice' },
                { key: 'over_160', label: 'Over 160' },
                { key: 'days_since_chargeback', label: 'Days Since Chargeback' },
                { key: 'batch_label', label: 'Batch (file)' },
            ],
        },
        {
            title: 'Source',
            fields: [
                { key: 'file_name', label: 'Uploaded Batch', render: 'file-link' },
                { key: 'row_number', label: 'Row in file' },
                { key: 'reported_date', label: 'Uploaded', formatter: formatDate },
            ],
        },
    ];

    function openDetailsModal(row) {
        currentDetailIndex = currentRows.findIndex(
            (r) => String(r._id) === String(row._id)
        );
        renderDetails();
        if (detailsBackdrop.hidden) {
            document.body.style.overflow = 'hidden';
            detailsBackdrop.hidden = false;
            // eslint-disable-next-line no-unused-expressions
            detailsBackdrop.offsetHeight;
            detailsBackdrop.classList.add('visible');
        }
    }

    function navigateDetails(delta) {
        const next = currentDetailIndex + delta;
        if (next < 0 || next >= currentRows.length) return;
        currentDetailIndex = next;
        renderDetails();
        // Scroll modal body back to the top so the user always starts at the
        // header when stepping between transactions.
        detailsBackdrop.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function renderDetails() {
        const row = currentRows[currentDetailIndex];
        if (!row) return;
        detailsResId.textContent = row.reservation_id || '—';
        detailsDba.textContent = [row.property_name, row.ota_id].filter(Boolean).join(' · ');
        detailsAmount.innerHTML = formatAmount(row.amount_to_charge, row.currency);
        detailsBody.innerHTML = buildDetailsBody(row);
        loadAttachments(String(row._id));
        detailsPrevBtn.disabled = currentDetailIndex <= 0;
        detailsNextBtn.disabled = currentDetailIndex >= currentRows.length - 1;
    }

    function closeDetailsModal() {
        detailsBackdrop.classList.remove('visible');
        document.body.style.overflow = '';
        setTimeout(() => {
            detailsBackdrop.hidden = true;
            detailsBody.innerHTML = '';
            currentDetailIndex = -1;
            attachCtx = null;
        }, 300);
    }

    function buildDetailsBody(row) {
        return `
            <div class="card-section">${buildPaymentCard(row)}${buildChargeTiles(row)}${buildProcessorPanel(row)}</div>
            <div class="details-groups">${
                DETAIL_GROUPS
                    .map((group, i) => buildGroup(group, row, i))
                    .join('')
            }${buildExtraGroup(row)}</div>
            ${buildOtherFieldsGroup(row)}
            ${buildAttachmentsSection()}
            <div id="details-history">${buildHistory(row)}</div>
        `;
    }

    // Every other template column with a value (the newer template columns,
    // custom fields and the seven transaction-history groups).
    function buildOtherFieldsGroup(row) {
        const shown = new Set(DETAIL_GROUPS.flatMap((g) => g.fields.map((f) => f.key)).concat(['reservation_id', 'card_number', 'card_expiry', 'cvv', 'amount_to_charge', 'safe_to_charge', 'still_owed', 'vnp_final_amount', 'status']));
        const items = CATALOGUE.filter((m) => !shown.has(m.field) && row[m.field] != null && row[m.field] !== '');
        if (!items.length) return '';
        const fmt = (m, v) => {
            if (m.type === 'date') return escapeHtml(formatDate(v));
            if (m.type === 'datetime') return escapeHtml(formatDateTime(v));
            if (m.type === 'currency') return formatAmount(v, row.currency);
            if (m.type === 'boolean') return v ? 'Yes' : 'No';
            return escapeHtml(String(v));
        };
        const html = items.map((m) => `<div class="detail-item"><div class="detail-label">${escapeHtml(m.label)}${m.custom ? ' <span class="detail-custom">custom</span>' : ''}</div><div class="detail-value">${fmt(m, row[m.field])}</div></div>`).join('');
        return `<section class="details-group" style="animation-delay: 0.38s"><div class="details-group-title">More from the template</div><div class="details-grid">${html}</div></section>`;
    }

    // Processor DB status for this property, every processor.
    function buildProcessorPanel(row) {
        if (!row.proc_status) return '';
        const n = (row.active_processors || []).length;
        return `<div class="proc-panel">
            <div class="proc-panel-head">${n ? `Chargeable through <strong>${n}</strong> processor${n === 1 ? '' : 's'}` : '<strong>No active processor</strong> — can’t be charged until one is set up'} <a class="cell-link" href="/processor-db?q=${encodeURIComponent(row.ota_id || '')}">Processor DB</a></div>
            ${renderProcTags(row, { all: true })}
        </div>`;
    }

    // The numbers a charger needs, big and copyable.
    function buildChargeTiles(row) {
        const tile = (label, value, cls, hint) => {
            const has = value != null && value !== '';
            const copy = has ? copyButton(Number(value).toFixed(2), label) : '';
            return `<div class="charge-tile${cls ? ` ${cls}` : ''}">
                <div class="charge-tile-label">${escapeHtml(label)}</div>
                <div class="charge-tile-value"><span>${has ? formatAmount(value, row.currency) : '—'}</span>${copy}</div>
                ${hint ? `<div class="charge-tile-hint">${hint}</div>` : ''}
            </div>`;
        };
        const over = overSafe(row);
        const diff = over ? Number(row.amount_to_charge) - Number(row.safe_to_charge) : 0;
        return `<div class="charge-tiles">
            ${tile('Amount to Charge', row.amount_to_charge, 'primary')}
            ${tile('Safe To Charge Now', row.safe_to_charge, over ? 'warn' : 'safe', over ? `Amount to charge is ${formatAmount(diff, row.currency)} over this` : '')}
            ${tile('Still Owed', row.still_owed, '')}
            ${tile('VNP Final Amount', row.vnp_final_amount, '')}
        </div>`;
    }

    // Columns in the uploaded file that aren't part of the master template.
    function buildExtraGroup(row) {
        const extra = row.extra && typeof row.extra === 'object' ? Object.entries(row.extra) : [];
        if (!extra.length) return '';
        const items = extra.map(([k, v]) => `<div class="detail-item"><div class="detail-label">${escapeHtml(k)}</div><div class="detail-value">${escapeHtml(String(v))}</div></div>`).join('');
        return `<section class="details-group" style="animation-delay: 0.4s"><div class="details-group-title">Other columns in the file</div><div class="details-grid">${items}</div></section>`;
    }

    // ============== Reservation attachments ==============
    // The list is fetched each time a record opens, so files someone else just
    // added show up (they aren't part of the table's rows).
    const ATTACH_MAX_BYTES = 25 * 1024 * 1024;
    const ATTACH_MAX_AT_ONCE = 10;
    let attachCtx = null; // { rowId, items, uploading }

    function buildAttachmentsSection() {
        return `
            <section class="details-group attach-group" id="details-attachments" style="animation-delay: 0.36s">
                <div class="details-group-title">Attachments <span class="attach-count" data-attach-count hidden></span></div>
                <div class="attach-drop" data-attach-drop>
                    <input type="file" multiple hidden data-attach-input>
                    <button type="button" class="btn btn-ghost attach-add" data-attach-pick>Add files</button>
                    <span class="attach-hint">or drag them here, or paste a screenshot (Ctrl/Cmd + V). Up to 25 MB each.</span>
                </div>
                <div data-attach-list><div class="attach-empty">Loading…</div></div>
            </section>`;
    }

    function attachmentUrl(rowId, attachmentId, download) {
        return `${API_BASE}/${rowId}/attachments/${attachmentId}/file${download ? '?download=1' : ''}`;
    }

    function formatFileSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    function attachmentActionsHtml(rowId, a) {
        return `<a class="attach-link" href="${attachmentUrl(rowId, a.id, true)}" download>Download</a>
            ${a.can_remove ? `<button type="button" class="attach-link danger" data-attach-remove="${escapeHtml(a.id)}">Remove</button>` : ''}`;
    }

    function renderAttachments() {
        const section = document.getElementById('details-attachments');
        if (!section || !attachCtx) return;
        const { rowId, items, uploading } = attachCtx;
        const count = section.querySelector('[data-attach-count]');
        count.hidden = !items.length;
        count.textContent = String(items.length);
        const pick = section.querySelector('[data-attach-pick]');
        pick.disabled = uploading;
        pick.textContent = uploading ? 'Uploading…' : 'Add files';

        const meta = (a) => `${escapeHtml(a.uploaded_by_name || 'Unknown')} · ${escapeHtml(formatDateTime(a.uploaded_at))}`;
        const images = items.filter((a) => a.is_image);
        const others = items.filter((a) => !a.is_image);
        const imagesHtml = images.length ? `<div class="attach-grid">${images.map((a) => `
            <figure class="attach-thumb">
                <a class="attach-thumb-img" href="${attachmentUrl(rowId, a.id)}" target="_blank" rel="noopener" title="Open full size">
                    <img src="${attachmentUrl(rowId, a.id)}" alt="${escapeHtml(a.name)}" loading="lazy">
                </a>
                <figcaption>
                    <div class="attach-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</div>
                    <div class="attach-meta">${formatFileSize(a.size)} · ${meta(a)}</div>
                    <div class="attach-actions">${attachmentActionsHtml(rowId, a)}</div>
                </figcaption>
            </figure>`).join('')}</div>` : '';
        const filesHtml = others.length ? `<ul class="attach-files">${others.map((a) => `
            <li class="attach-file">
                <svg class="attach-file-icon" viewBox="0 0 24 24" fill="none"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3v6h6" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
                <div class="attach-file-text">
                    <div class="attach-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</div>
                    <div class="attach-meta">${formatFileSize(a.size)} · ${meta(a)}</div>
                </div>
                <div class="attach-actions">${attachmentActionsHtml(rowId, a)}</div>
            </li>`).join('')}</ul>` : '';
        section.querySelector('[data-attach-list]').innerHTML = imagesHtml + filesHtml
            || '<div class="attach-empty">No files attached yet.</div>';
    }

    // Apply a server reply: the list, plus the history line it just added.
    function applyAttachmentResult(rowId, data) {
        const row = currentRows.find((r) => String(r._id) === rowId);
        if (row && data.status_history) row.status_history = data.status_history;
        if (!attachCtx || attachCtx.rowId !== rowId) return; // moved to another record
        attachCtx.items = data.items || [];
        renderAttachments();
        const history = document.getElementById('details-history');
        if (history && row) history.innerHTML = buildHistory(row);
    }

    async function loadAttachments(rowId) {
        attachCtx = { rowId, items: [], uploading: false };
        try {
            const res = await fetch(`${API_BASE}/${rowId}/attachments`, { headers: authHeaders() });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not load attachments');
            applyAttachmentResult(rowId, data);
        } catch (e) {
            console.error(e);
            if (!attachCtx || attachCtx.rowId !== rowId) return;
            const list = document.querySelector('#details-attachments [data-attach-list]');
            if (list) list.innerHTML = '<div class="attach-empty">Could not load attachments.</div>';
        }
    }

    async function uploadAttachments(files) {
        if (!attachCtx || attachCtx.uploading || !files.length) return;
        if (files.length > ATTACH_MAX_AT_ONCE) { showToast('error', `Add up to ${ATTACH_MAX_AT_ONCE} files at a time.`); return; }
        const tooBig = files.find((f) => f.size > ATTACH_MAX_BYTES);
        if (tooBig) { showToast('error', `"${tooBig.name}" is over 25 MB.`); return; }
        const ctx = attachCtx;
        const { rowId } = ctx;
        ctx.uploading = true;
        renderAttachments();
        try {
            const form = new FormData();
            files.forEach((f) => form.append('files', f, f.name));
            const res = await fetch(`${API_BASE}/${rowId}/attachments`, { method: 'POST', headers: authHeaders(), body: form });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Upload failed. Please try again.');
            ctx.uploading = false;
            applyAttachmentResult(rowId, data);
            showToast('success', `${files.length} file${files.length === 1 ? '' : 's'} attached.`);
        } catch (e) {
            console.error(e);
            ctx.uploading = false;
            showToast('error', e.message || 'Upload failed. Please try again.');
            if (attachCtx === ctx) renderAttachments();
        }
    }

    async function removeAttachment(attachmentId) {
        if (!attachCtx) return;
        const { rowId, items } = attachCtx;
        const item = items.find((a) => a.id === attachmentId);
        const confirmed = await confirmDialog({
            title: 'Remove this attachment?',
            message: item ? `"${item.name}" will be permanently deleted from this reservation.` : '',
            confirmLabel: 'Remove',
        });
        if (!confirmed) return;
        try {
            const res = await fetch(`${API_BASE}/${rowId}/attachments/${attachmentId}`, { method: 'DELETE', headers: authHeaders() });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not remove the file.');
            applyAttachmentResult(rowId, data);
            showToast('success', 'Attachment removed.');
        } catch (e) {
            console.error(e);
            showToast('error', e.message || 'Could not remove the file.');
        }
    }

    // detailsBody outlives each render, so these listeners are attached once.
    detailsBody.addEventListener('click', async (e) => {
        const copyEl = e.target.closest('[data-copy]');
        if (copyEl) {
            e.stopPropagation();
            try {
                await copyToClipboard(copyEl.dataset.copy);
                copyEl.classList.add('copied');
                setTimeout(() => copyEl.classList.remove('copied'), 1200);
            } catch (err) { showToast('error', 'Could not copy to clipboard.'); }
            return;
        }
        if (e.target.closest('[data-attach-pick]')) {
            document.querySelector('#details-attachments [data-attach-input]').click();
            return;
        }
        const remove = e.target.closest('[data-attach-remove]');
        if (remove) removeAttachment(remove.dataset.attachRemove);
    });
    detailsBody.addEventListener('change', (e) => {
        if (!e.target.matches('[data-attach-input]')) return;
        uploadAttachments(Array.from(e.target.files || []));
        e.target.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => detailsBody.addEventListener(evt, (e) => {
        const drop = e.target.closest('#details-attachments');
        if (!drop) return;
        e.preventDefault();
        drop.querySelector('[data-attach-drop]').classList.add('drag-over');
    }));
    detailsBody.addEventListener('dragleave', (e) => {
        const drop = e.target.closest('#details-attachments');
        if (drop && !drop.contains(e.relatedTarget)) drop.querySelector('[data-attach-drop]').classList.remove('drag-over');
    });
    detailsBody.addEventListener('drop', (e) => {
        const drop = e.target.closest('#details-attachments');
        if (!drop) return;
        e.preventDefault();
        drop.querySelector('[data-attach-drop]').classList.remove('drag-over');
        uploadAttachments(Array.from(e.dataTransfer.files || []));
    });
    // Paste a screenshot straight into the open reservation.
    document.addEventListener('paste', (e) => {
        if (detailsBackdrop.hidden || !attachCtx) return;
        if (e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
        const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
        if (!files.length) return;
        e.preventDefault();
        // Pasted images all arrive as "image.png": give them telling names.
        const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '-');
        uploadAttachments(files.map((f, i) => (f.name === 'image.png' || !f.name
            ? new File([f], `Screenshot ${stamp}${i ? ` (${i + 1})` : ''}.png`, { type: f.type })
            : f)));
    });

    // History timestamps are real moments — show local time, date as MMM-DD-YYYY.
    function formatDateTime(value) {
        if (!value) return '';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return escapeHtml(String(value));
        const mon = MONTHS[d.getMonth()];
        const dd = String(d.getDate()).padStart(2, '0');
        let h = d.getHours();
        const min = String(d.getMinutes()).padStart(2, '0');
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
        return `${mon}-${dd}-${d.getFullYear()} · ${h}:${min} ${ampm}`;
    }

    function historyEntryHtml(e) {
        let label;
        if (e.type === 'created') {
            label = `<span class="hist-dot created"></span>Created${e.to ? ` as <span class="hist-strong">${escapeHtml(e.to)}</span>` : ''}`;
        } else if (e.type === 'status') {
            label = `<span class="hist-dot status"></span>Status ${e.from ? `<span class="hist-muted">${escapeHtml(e.from)}</span> → ` : ''}<span class="hist-strong">${escapeHtml(e.to)}</span>`;
        } else if (e.type === 'assignment') {
            const verb = (e.from && e.from !== 'Unassigned') ? 'Reassigned' : 'Assigned';
            const toTxt = e.to === 'Unassigned'
                ? '<span class="hist-muted">Unassigned</span>'
                : `<span class="hist-strong">${escapeHtml(e.to)}</span>`;
            label = `<span class="hist-dot assign"></span>${verb} to ${toTxt}${e.auto ? '<span class="hist-auto">auto</span>' : ''}`;
        } else if (e.type === 'attachment') {
            label = `<span class="hist-dot status"></span>${e.note === 'removed' ? 'Removed' : 'Attached'} <span class="hist-strong">${escapeHtml(e.to || 'file')}</span>`;
        } else {
            label = escapeHtml(e.note || 'Updated');
        }
        const meta = `${escapeHtml(e.by_name || 'System')}${e.at ? ` · ${escapeHtml(formatDateTime(e.at))}` : ''}`;
        return `<li class="hist-item"><div class="hist-label">${label}</div><div class="hist-meta">${meta}</div></li>`;
    }

    function buildHistory(row) {
        const hist = Array.isArray(row.status_history) ? row.status_history.slice() : [];
        // Newest first.
        hist.reverse();
        const body = hist.length
            ? `<ul class="hist-list">${hist.map(historyEntryHtml).join('')}</ul>`
            : '<div class="hist-empty">No changes recorded yet.</div>';
        return `
            <section class="details-group history-group" style="animation-delay: 0.42s">
                <div class="details-group-title">History</div>
                ${body}
            </section>
        `;
    }

    function buildPaymentCard(row) {
        const rawName = String(row.guest_name || '').trim();
        const name = rawName ? rawName.toUpperCase() : 'CARDHOLDER';
        const digits = String(row.card_number || '').replace(/\s+/g, '').trim();
        const numberGroups = digits
            ? (digits.match(/.{1,4}/g) || [digits]).map((c) => `<span class="group live">${escapeHtml(c)}</span>`).join('')
            : ['••••', '••••', '••••', '••••'].map((c) => `<span class="group">${c}</span>`).join('');
        const expiry = row.card_expiry ? formatExpiryDisplay(row.card_expiry) : '••/••';
        const cvv = row.cvv ? String(row.cvv) : '•••';
        const brand = otaBrand(row.ota);
        const logos = { expedia: '/assets/expedia-logo.png', booking: '/assets/booking-logo.png', agoda: '/assets/agoda-logo.png' };
        const brandMark = brand
            ? `<span class="payment-card-brand"><img src="${logos[brand]}" alt="${escapeHtml(row.ota)}" /></span>`
            : `<span class="payment-card-brand text">${escapeHtml(row.ota || 'Virtual card')}</span>`;
        const copyLine = digits ? `<div class="card-copy-row">
                <button type="button" class="card-copy-chip" data-copy="${escapeHtml(digits)}">Copy number</button>
                ${row.card_expiry ? `<button type="button" class="card-copy-chip" data-copy="${escapeHtml(expiry)}">Copy expiry</button>` : ''}
                ${row.cvv ? `<button type="button" class="card-copy-chip" data-copy="${escapeHtml(cvv)}">Copy CVV</button>` : ''}
            </div>` : '';
        return `
            <div class="payment-card card-${brand || 'generic'}">
                <div class="payment-card-top">
                    <div class="payment-card-chip" aria-hidden="true"></div>
                    ${brandMark}
                </div>
                <div class="payment-card-number" aria-label="Card number">${numberGroups}</div>
                <div class="payment-card-bottom">
                    <div class="pc-block pc-name"><div class="pc-label">Cardholder</div><div class="pc-value">${escapeHtml(name)}</div></div>
                    <div class="pc-block pc-expiry"><div class="pc-label">Valid Thru</div><div class="pc-value">${escapeHtml(expiry)}</div></div>
                    <div class="pc-block pc-expiry"><div class="pc-label">CVV</div><div class="pc-value">${escapeHtml(cvv)}</div></div>
                </div>
            </div>
            ${copyLine}
        `;
    }

    function buildGroup(group, row, index) {
        const items = group.fields
            .map((field) => buildDetailItem(field, row))
            .join('');
        return `
            <section class="details-group" style="animation-delay: ${0.14 + index * 0.05}s">
                <div class="details-group-title">${escapeHtml(group.title)}</div>
                <div class="details-grid">${items}</div>
            </section>
        `;
    }

    function buildDetailItem(field, row) {
        if (field.render === 'flag') {
            const flag = computeRowFlag(row);
            const html = flag
                ? `<span class="flag-badge flag-${flag.color}">${escapeHtml(flag.label)}</span>`
                : '<span class="detail-value empty">—</span>';
            return `<div class="detail-item"><div class="detail-label">${escapeHtml(field.label)}</div><div class="detail-value">${html}</div></div>`;
        }
        const value = row[field.key];
        const empty = value == null || value === '';
        let html;
        let valueClass = 'detail-value';
        if (empty) {
            html = '—';
            valueClass += ' empty';
        } else if (field.render === 'badge-status') {
            html = renderStatusBadge(value);
        } else if (field.render === 'badge-assignee') {
            html = renderAssigneeChip(value);
        } else if (field.render === 'processor') {
            html = renderProcessorBadge(value);
        } else if (field.render === 'method') {
            html = renderMethodBadge(value);
        } else if (field.render === 'money') {
            html = formatAmount(value, row.currency);
        } else if (field.render === 'file-link') {
            const safe = escapeHtml(String(value));
            html = !CAN_MANAGE_BATCHES ? safe : `<a class="cell-link" href="/batches?q=${encodeURIComponent(String(value))}" title="Open in Batches">${safe}</a>`;
        } else if (field.formatter) {
            html = escapeHtml(field.formatter(value));
        } else {
            html = escapeHtml(String(value));
        }
        if (field.copy && !empty) html = `<span class="id-cell"><span class="id-value">${html}</span>${copyButton(value, field.label)}</span>`;
        return `
            <div class="detail-item">
                <div class="detail-label">${escapeHtml(field.label)}</div>
                <div class="${valueClass}">${html}</div>
            </div>
        `;
    }

    detailsCloseBtn.addEventListener('click', closeDetailsModal);
    detailsPrevBtn.addEventListener('click', () => navigateDetails(-1));
    detailsNextBtn.addEventListener('click', () => navigateDetails(1));
    detailsBackdrop.addEventListener('click', (e) => {
        if (e.target === detailsBackdrop) closeDetailsModal();
    });
    document.addEventListener('keydown', (e) => {
        if (detailsBackdrop.hidden) return;
        if (e.key === 'Escape') closeDetailsModal();
        else if (e.key === 'ArrowLeft') navigateDetails(-1);
        else if (e.key === 'ArrowRight') navigateDetails(1);
    });

    // ============================================================
    //                    Inline Edit Popover
    // ============================================================
    // Editable cells (Status / Assignee / Date / Notes) open a small floating
    // editor. Saving PATCHes the record and updates the row in place. Changing
    // the status auto-stamps the Date server-side, reflected in the response.
    const editPopoverEl = document.createElement('div');
    editPopoverEl.className = 'filter-popover edit-popover';
    editPopoverEl.id = 'edit-popover';
    editPopoverEl.hidden = true;
    document.body.appendChild(editPopoverEl);
    // Contain clicks inside the editor so the global "close on outside click"
    // listener never fires for them — critical for the multi-step assign flow,
    // where re-rendering detaches the clicked button mid-event.
    editPopoverEl.addEventListener('click', (e) => e.stopPropagation());
    let editCtx = null; // { rowId, field, anchorEl }

    const EDIT_FIELD_MAP = { status: 'status', assignee: 'assigned_to', date: 'action_date', notes: 'notes' };

    function toDateInputValue(v) {
        if (!v) return '';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return '';
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }

    function positionFloating(el, anchorEl) {
        const rect = anchorEl.getBoundingClientRect();
        const margin = 12;
        const width = el.offsetWidth || 260;
        let left = rect.left;
        if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
        if (left < margin) left = margin;
        const height = el.offsetHeight || 200;
        const spaceBelow = window.innerHeight - rect.bottom - margin;
        const top = (spaceBelow >= height || spaceBelow >= 220)
            ? rect.bottom + 6
            : Math.max(margin, rect.top - height - 6);
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
    }

    // Dispatch a double-clicked cell to the right editor. Routed fields reuse
    // the existing status/assignee/date/notes/priority popovers; everything else
    // opens a plain (text / number / date / enum / hotel) editor.
    function openCellEditor(rowId, col, cell) {
        const editor = editorFor(col);
        if (!editor) return;
        const routedToken = { status: 'status', assigned_to: 'assignee', priority: 'priority', action_date: 'date', notes: 'notes' };
        if (editor.routed) {
            const token = routedToken[editor.field];
            if (editCtx && editCtx.rowId === rowId && editCtx.field === token) { closeEditPopover(); return; }
            openEditPopover(rowId, token, cell);
            return;
        }
        openPlainEditor(rowId, col, editor, cell);
    }

    async function openEditPopover(rowId, field, anchorEl) {
        const row = currentRows.find((r) => String(r._id) === rowId);
        if (!row) return;
        editCtx = { rowId, field, anchorEl, bulk: false };
        if (field === 'assignee') await loadAssignableUsers();
        if (!editCtx || editCtx.rowId !== rowId) return; // closed while loading
        showEditPopover();
    }

    async function openBulkEditor(field, anchorEl) {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        editCtx = { bulk: true, field, ids, anchorEl };
        if (field === 'assignee') await loadAssignableUsers();
        if (!editCtx || !editCtx.bulk) return;
        showEditPopover();
    }

    // ---- Plain (non-routed) cell editors: text / number / date / enum / hotel ----
    function openPlainEditor(rowId, col, editor, anchorEl) {
        const row = currentRows.find((r) => String(r._id) === rowId);
        if (!row) return;
        editCtx = { rowId, plain: true, editor, col, anchorEl, field: `plain:${col.key}` };
        showEditPopover();
    }

    function renderPlainEditorPopover() {
        const { editor, col, rowId } = editCtx;
        const row = currentRows.find((r) => String(r._id) === rowId);
        const title = `Edit ${col.label}`;
        let body = '';
        if (editor.kind === 'enum') {
            const cur = row ? String(row[editor.field] || '') : '';
            body = '<div class="edit-option-list">' + editor.options.map((o) => {
                const active = o.value === cur ? ' active' : '';
                return `<button type="button" class="edit-option${active}" data-value="${escapeHtml(o.value)}"><span class="edit-plain">${escapeHtml(o.label)}</span><span class="edit-check">${o.value === cur ? ICONS.check : ''}</span></button>`;
            }).join('') + '</div>';
        } else if (editor.kind === 'date') {
            const val = row ? toDateInputValue(row[editor.field]) : '';
            body = `<input type="date" class="edit-date-input" data-autofocus value="${val}">
                <div class="edit-actions">${val ? '<button type="button" class="filter-link" data-action="clear-plain">Clear</button>' : ''}<button type="button" class="filter-apply-btn" data-action="save-plain">Save</button></div>`;
        } else {
            const type = editor.kind === 'number' ? 'number' : 'text';
            const step = editor.field === 'amount' ? ' step="0.01"' : (editor.kind === 'number' ? ' step="1"' : '');
            const val = row ? escapeHtml(String(row[editor.field] == null ? '' : row[editor.field])) : '';
            body = `<input type="${type}"${step} class="edit-text-input" data-autofocus value="${val}">
                <div class="edit-actions"><button type="button" class="filter-link" data-action="clear-plain">Clear</button><button type="button" class="filter-apply-btn" data-action="save-plain">Save</button></div>`;
        }
        editPopoverEl.innerHTML = `
            <div class="filter-popover-header">${escapeHtml(title)}</div>
            <div class="filter-popover-body edit-body">${body}</div>`;
        attachPlainHandlers();
        if (editCtx) positionFloating(editPopoverEl, editCtx.anchorEl);
    }

    function attachPlainHandlers() {
        const { editor } = editCtx;
        if (editor.kind === 'enum') {
            editPopoverEl.querySelectorAll('.edit-option').forEach((b) =>
                b.addEventListener('click', () => commitPlainEdit({ [editor.field]: b.dataset.value })));
            return;
        }
        const save = editPopoverEl.querySelector('[data-action="save-plain"]');
        const input = editPopoverEl.querySelector('.edit-text-input, .edit-date-input');
        const doSave = () => commitPlainEdit({ [editor.field]: input ? input.value : '' });
        if (save) save.addEventListener('click', doSave);
        if (input) input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); doSave(); } });
        const clear = editPopoverEl.querySelector('[data-action="clear-plain"]');
        if (clear) clear.addEventListener('click', () => commitPlainEdit({ [editor.field]: '' }));
    }

    async function commitPlainEdit(updates) {
        if (!editCtx || !editCtx.plain) return;
        const { rowId } = editCtx;
        closeEditPopover();
        try {
            const res = await fetch(`${API_BASE}/${rowId}/full`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({ updates }),
            });
            if (res.status === 401) { window.location.replace('/login'); return; }
            if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Update failed'); }
            const data = await res.json();
            if (data.item) {
                const idx = currentRows.findIndex((r) => String(r._id) === rowId);
                if (idx !== -1) { currentRows[idx] = data.item; updateRowInPlace(rowId); }
                showToast('success', 'Transaction updated.');
            }
        } catch (e) {
            console.error(e);
            showToast('error', e.message || 'Could not update the record.');
            loadData();
        }
    }

    function showEditPopover() {
        editPopoverEl.hidden = false;
        renderEditPopover();
        editPopoverEl.offsetHeight; // eslint-disable-line no-unused-expressions
        editPopoverEl.classList.add('visible');
        const focusEl = editPopoverEl.querySelector('[data-autofocus]');
        if (focusEl) setTimeout(() => focusEl.focus(), 30);
    }

    function closeEditPopover() {
        editPopoverEl.classList.remove('visible');
        setTimeout(() => {
            if (!editPopoverEl.classList.contains('visible')) {
                editPopoverEl.hidden = true;
                editPopoverEl.innerHTML = '';
                editCtx = null;
            }
        }, 160);
    }

    function statusOptionsHtml(current) {
        // Only statuses this user may set — even the row's current one is hidden
        // when they can't set it (e.g. "New" for non-super-admins).
        const opts = STATUS_OPTIONS.filter((opt) => canSetStatus(opt));
        return '<div class="edit-option-list">' + opts.map((opt) => {
            const active = opt === current ? ' active' : '';
            return `<button type="button" class="edit-option${active}" data-value="${escapeHtml(opt)}">
                ${renderStatusBadge(opt)}
                <span class="edit-check">${opt === current ? ICONS.check : ''}</span>
            </button>`;
        }).join('') + '</div>';
    }

    function assigneeOptionsHtml(currentId) {
        const users = assignableUsers || [];
        if (!users.length) {
            return '<div class="edit-empty">No assignable users.</div>';
        }
        const rows = users.map((u) => {
            const active = String(u.id) === String(currentId) ? ' active' : '';
            const roleTag = ROLE_LABELS[u.role] || u.role || '';
            const haystack = `${u.name} ${u.email || ''}`.toLowerCase();
            return `<button type="button" class="edit-option${active}" data-value="${escapeHtml(u.id)}" data-search="${escapeHtml(haystack)}">
                <span class="assignee-chip"><span class="assignee-avatar">${escapeHtml(initials(u.name))}</span><span class="assignee-name">${escapeHtml(u.name)}</span></span>
                <span class="assignee-role-tag">${escapeHtml(roleTag)}</span>
            </button>`;
        }).join('');
        // Type-to-find: "She…" narrows the list to Sheha (Enter picks the first match).
        const search = `<input type="text" class="edit-text-input edit-search-input" data-assignee-search data-autofocus placeholder="Search people…" autocomplete="off" aria-label="Search people">`;
        return `${search}<div class="edit-option-list">${rows}<div class="edit-empty" data-no-match hidden>No one matches.</div></div>`
            + (currentId ? '<div class="edit-actions"><button type="button" class="filter-link" data-action="clear">Unassign</button></div>' : '');
    }

    function renderEditPopover() {
        if (editCtx && editCtx.plain) { renderPlainEditorPopover(); return; }
        const { field, bulk, rowId } = editCtx;
        const row = bulk ? null : currentRows.find((r) => String(r._id) === rowId);
        let title = '';
        let body = '';
        if (field === 'status') {
            title = bulk ? 'Set Status' : 'Set Status';
            body = statusOptionsHtml(row ? String(row.status || '') : '');
        } else if (field === 'assignee') {
            title = bulk ? 'Assign selected to' : 'Assign to';
            body = assigneeOptionsHtml(row && row.assigned_to ? String(row.assigned_to) : '');
        } else if (field === 'date') {
            title = 'Set Date';
            const val = row ? toDateInputValue(row.action_date) : '';
            body = `<input type="date" class="edit-date-input" data-autofocus value="${val}">
                <div class="edit-actions">
                    ${val ? '<button type="button" class="filter-link" data-action="clear">Clear</button>' : ''}
                    <button type="button" class="filter-apply-btn" data-action="save-date">Save</button>
                </div>`;
        } else if (field === 'notes') {
            title = bulk ? 'Set Notes' : 'Edit Notes';
            const val = row ? escapeHtml(String(row.notes || '')) : '';
            // Bulk: add to each record's existing notes, or replace them.
            const mode = editCtx.notesMode || 'append';
            const modeHtml = bulk
                ? `<div class="edit-seg" role="radiogroup" aria-label="How to apply the note">
                        <button type="button" class="edit-seg-btn${mode === 'append' ? ' active' : ''}" data-notes-mode="append" role="radio" aria-checked="${mode === 'append'}">Add to notes</button>
                        <button type="button" class="edit-seg-btn${mode === 'replace' ? ' active' : ''}" data-notes-mode="replace" role="radio" aria-checked="${mode === 'replace'}">Replace notes</button>
                   </div>`
                : '';
            const placeholder = bulk && mode === 'replace' ? 'New note for every selected record (empty clears them)…' : 'Add a note…';
            body = `${modeHtml}<textarea class="edit-notes-input" data-autofocus rows="4" placeholder="${placeholder}">${val}</textarea>
                <div class="edit-actions">
                    <button type="button" class="filter-apply-btn" data-action="save-notes">Save</button>
                </div>`;
        }
        const bulkNote = bulk ? `<div class="edit-bulk-note">${editCtx.ids.length} record${editCtx.ids.length === 1 ? '' : 's'} selected</div>` : '';
        editPopoverEl.innerHTML = `
            <div class="filter-popover-header">${escapeHtml(title)}</div>
            <div class="filter-popover-body edit-body">${bulkNote}${body}</div>
        `;
        attachEditHandlers(field);
        if (editCtx) positionFloating(editPopoverEl, editCtx.anchorEl);
    }

    function attachEditHandlers(field) {
        if (field === 'assignee') {
            editPopoverEl.querySelectorAll('.edit-option').forEach((b) => {
                b.addEventListener('click', () => commitEdit('assignee', b.dataset.value));
            });
            const unassign = editPopoverEl.querySelector('[data-action="clear"]');
            if (unassign) unassign.addEventListener('click', () => commitEdit('assignee', ''));
            const search = editPopoverEl.querySelector('[data-assignee-search]');
            if (search) {
                search.addEventListener('input', () => {
                    const q = search.value.trim().toLowerCase();
                    let shown = 0;
                    editPopoverEl.querySelectorAll('.edit-option[data-search]').forEach((b) => {
                        const hit = !q || b.dataset.search.includes(q);
                        b.hidden = !hit;
                        if (hit) shown++;
                    });
                    const none = editPopoverEl.querySelector('[data-no-match]');
                    if (none) none.hidden = shown > 0;
                });
                search.addEventListener('keydown', (ev) => {
                    if (ev.key !== 'Enter') return;
                    ev.preventDefault();
                    const first = editPopoverEl.querySelector('.edit-option[data-search]:not([hidden])');
                    if (first) first.click();
                });
            }
            return;
        }
        if (field === 'status') {
            editPopoverEl.querySelectorAll('.edit-option').forEach((b) => {
                b.addEventListener('click', () => commitEdit(field, b.dataset.value));
            });
        }
        const clearBtn = editPopoverEl.querySelector('[data-action="clear"]');
        if (clearBtn) clearBtn.addEventListener('click', () => commitEdit(field, ''));
        const saveDate = editPopoverEl.querySelector('[data-action="save-date"]');
        if (saveDate) saveDate.addEventListener('click', () => {
            const input = editPopoverEl.querySelector('.edit-date-input');
            commitEdit('date', input ? input.value : '');
        });
        editPopoverEl.querySelectorAll('[data-notes-mode]').forEach((b) => {
            b.addEventListener('click', () => {
                const input = editPopoverEl.querySelector('.edit-notes-input');
                const draft = input ? input.value : '';
                editCtx.notesMode = b.dataset.notesMode;
                renderEditPopover();
                const next = editPopoverEl.querySelector('.edit-notes-input');
                if (next) { next.value = draft; next.focus(); }
            });
        });
        const saveNotes = editPopoverEl.querySelector('[data-action="save-notes"]');
        if (saveNotes) saveNotes.addEventListener('click', () => {
            const input = editPopoverEl.querySelector('.edit-notes-input');
            const value = input ? input.value : '';
            if (editCtx.bulk) {
                const append = (editCtx.notesMode || 'append') === 'append';
                if (append && !value.trim()) { showToast('error', 'Type a note to add.'); return; }
                commitUpdates(append ? { notes: value, notes_mode: 'append' } : { notes: value }, false);
                return;
            }
            commitEdit('notes', value);
        });
    }

    async function commitEdit(field, value) {
        const updates = { [EDIT_FIELD_MAP[field]]: value };
        // Status/assignee changes can route a row into another view; a category
        // change moves a row between the Inbox tabs → reload in those cases.
        const routes = field === 'status' || field === 'assignee';
        await commitUpdates(updates, routes);
    }

    async function commitUpdates(updates, routes) {
        if (!editCtx) return;
        const { bulk, rowId, ids } = editCtx;
        closeEditPopover();
        try {
            let res;
            if (bulk) {
                res = await fetch(`${API_BASE}/bulk-update`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...authHeaders() },
                    body: JSON.stringify({ ids, updates }),
                });
            } else {
                res = await fetch(`${API_BASE}/${rowId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', ...authHeaders() },
                    body: JSON.stringify({ updates }),
                });
            }
            if (res.status === 401) { window.location.replace('/login'); return; }
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Update failed');
            }
            const data = await res.json();
            if (data.pending_approval) {
                const p = data.pending_approval;
                showToast('success', `Reassignment request${p === 1 ? '' : 's'} sent to a manager for approval.`);
                if (bulk) { selectedIds.clear(); updateSelectAllUi(); }
                // Other fields in the same update (if any) did apply.
                loadData();
                return;
            }
            if (bulk) {
                const n = data.matched != null ? data.matched : ids.length;
                const skipped = data.skipped ? ` ${data.skipped} skipped — not assigned to you.` : '';
                showToast('success', `Updated ${n} transaction${n === 1 ? '' : 's'}.${skipped}`);
                selectedIds.clear();
                updateSelectAllUi();
                loadData();
                loadStats();
            } else if (routes) {
                showToast('success', 'Transaction updated.');
                loadData();
                loadStats();
            } else if (data.item) {
                const idx = currentRows.findIndex((r) => String(r._id) === rowId);
                if (idx !== -1) { currentRows[idx] = data.item; updateRowInPlace(rowId); }
                showToast('success', 'Transaction updated.');
            }
        } catch (e) {
            console.error(e);
            showToast('error', e.message || 'Could not update the record.');
            loadData();
        }
    }

    function updateRowInPlace(rowId) {
        const tr = tbody.querySelector(`tr[data-row-id="${rowId}"]`);
        const row = currentRows.find((r) => String(r._id) === rowId);
        if (!tr || !row) return;
        // Refresh the row-colour flag (e.g. after a priority toggle).
        tr.classList.remove('row-flag-red', 'row-flag-yellow', 'row-flag-orange');
        const flag = computeRowFlag(row);
        if (flag) tr.classList.add(`row-flag-${flag.color}`);
        const tds = tr.querySelectorAll('td');
        // tds[0] is the checkbox column; data columns map to tds[1..]; the last
        // td is the actions column (left untouched).
        activeColumns().forEach((col, i) => {
            const td = tds[i + 1];
            if (!td) return;
            const cell = formatCell(row, col);
            const editCls = canEditRow(row) && isColumnEditable(col) ? ' cell-editable' : '';
            td.className = `${cell.cls}${editCls}`;
            td.dataset.colKey = col.key;
            td.innerHTML = cell.html;
        });
        applyFrozenColumns();
    }

    document.addEventListener('click', (e) => {
        if (!editCtx) return;
        if (editPopoverEl.contains(e.target)) return;
        // Editing now opens on double-click, so any single click outside the
        // editor (including on other cells) should dismiss it.
        closeEditPopover();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && editCtx) closeEditPopover();
    });
    // Close the editor when the page/table scrolls (so it doesn't detach from
    // its anchor) — but NOT when scrolling inside the editor's own option list.
    window.addEventListener('scroll', (e) => {
        if (!editCtx) return;
        if (e.target && e.target.nodeType === 1 && editPopoverEl.contains(e.target)) return;
        closeEditPopover();
    }, true);

    // ============================================================
    //                    Filter Popover
    // ============================================================
    const popoverEl = document.getElementById('filter-popover');
    // Local state held inside the open popover; commits to filterState/sortState on Apply.
    let popoverCtx = null; // { col, field, draftFilter, draftSort, distinctCache, searchTerm }
    let distinctReqSeq = 0;

    // Header clicks → open the popover for that column.
    theadRow.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        e.stopPropagation();
        const colKey = btn.dataset.filterCol;
        const col = COLUMNS.find((c) => c.key === colKey);
        if (!col || !col.filter) return;

        if (popoverCtx && popoverCtx.col === col) {
            closePopover();
            return;
        }
        openPopover(col, btn);
    });

    function openPopover(col, anchorEl) {
        const field = filterField(col);
        const existingFilter = filterState[field] ? { ...filterState[field] } : null;
        const existingSort =
            sortState && sortState.key === field ? { ...sortState } : null;

        popoverCtx = {
            col,
            field,
            anchorEl,
            draftFilter: existingFilter,
            draftSort: existingSort,
            searchTerm: '',
            distinctValues: [],
            distinctTotal: 0,
            distinctShown: 0,
            distinctLoading: true,
        };

        // Columns with a fixed option list (e.g. the Colour flag) don't hit the
        // /distinct endpoint — they use their own values + friendly labels.
        if (col.filter.options) {
            popoverCtx.distinctValues = col.filter.options.map((o) => o.value);
            popoverCtx.distinctTotal = col.filter.options.length;
            popoverCtx.distinctShown = col.filter.options.length;
            popoverCtx.distinctLoading = false;
            popoverCtx.optionLabels = new Map(col.filter.options.map((o) => [String(o.value), o.label]));
        }

        popoverEl.hidden = false;
        renderPopover();
        positionPopover(anchorEl);
        // Trigger fade-in
        // eslint-disable-next-line no-unused-expressions
        popoverEl.offsetHeight;
        popoverEl.classList.add('visible');

        if ((col.filter.kind === 'text' || col.filter.kind === 'enum') && !col.filter.options) {
            loadDistinct();
        }
        if (col.filter.kind === 'number' || col.filter.kind === 'text') {
            // Number-list mode + auto-focus value input
            setTimeout(() => {
                const focusEl = popoverEl.querySelector('[data-autofocus]');
                if (focusEl) focusEl.focus();
            }, 30);
        }
    }

    function closePopover() {
        popoverEl.classList.remove('visible');
        setTimeout(() => {
            if (!popoverEl.classList.contains('visible')) {
                popoverEl.hidden = true;
                popoverEl.innerHTML = '';
                popoverCtx = null;
            }
        }, 180);
    }

    function positionPopover(anchorEl) {
        const rect = anchorEl.getBoundingClientRect();
        const popoverWidth = 320;
        const margin = 12;

        // Horizontal: align with the header button, but keep inside viewport.
        let left = rect.left - 8;
        if (left + popoverWidth > window.innerWidth - margin) {
            left = window.innerWidth - popoverWidth - margin;
        }
        if (left < margin) left = margin;

        // Compute the maximum space available below vs above the button.
        const spaceBelow = window.innerHeight - rect.bottom - margin - 6;
        const spaceAbove = rect.top - margin - 6;

        // Place on whichever side has more room. Then explicitly cap the
        // body's height so the popover always fits within that space —
        // belt-and-suspenders on top of the CSS max-height.
        let top;
        let availableHeight;
        if (spaceBelow >= spaceAbove || spaceBelow >= 280) {
            // Below — preferred when there's reasonable room
            top = rect.bottom + 6;
            availableHeight = spaceBelow;
        } else {
            // Above
            availableHeight = spaceAbove;
            top = rect.top - 6; // will offset by popover height after sizing
        }

        // Apply explicit max-height to the body so content scrolls within
        // the available space (header + footer always visible).
        const header = popoverEl.querySelector('.filter-popover-header');
        const body = popoverEl.querySelector('.filter-popover-body');
        const footer = popoverEl.querySelector('.filter-popover-footer');
        const headerH = header ? header.offsetHeight : 0;
        const footerH = footer ? footer.offsetHeight : 0;
        const maxBodyH = Math.max(120, availableHeight - headerH - footerH);
        if (body) body.style.maxHeight = `${maxBodyH}px`;

        // If placing above, finalise the top now that we know body's height.
        if (top !== rect.bottom + 6) {
            const finalHeight = popoverEl.offsetHeight;
            top = rect.top - finalHeight - 6;
            if (top < margin) top = margin;
        }

        popoverEl.style.left = `${left}px`;
        popoverEl.style.top = `${top}px`;
    }

    function renderPopover() {
        if (!popoverCtx) return;
        const { col } = popoverCtx;
        const kind = col.filter.kind;
        // Preserve the list's scroll position across re-renders (e.g. toggling
        // a value deep in the list shouldn't jump back to the top).
        const prevBody = popoverEl.querySelector('.filter-popover-body');
        const prevScroll = prevBody ? prevBody.scrollTop : 0;
        // A full re-render replaces the search box: keep what's typed in it (the
        // debounce may not have saved the latest characters) and the caret.
        const prevSearch = popoverEl.querySelector('[data-action="search"]');
        const searchFocused = prevSearch && document.activeElement === prevSearch;
        const caret = searchFocused ? prevSearch.selectionStart : null;
        if (prevSearch) popoverCtx.searchTerm = prevSearch.value;

        popoverEl.innerHTML = `
            <div class="filter-popover-header">${escapeHtml(col.label)}</div>
            <div class="filter-popover-body">
                ${kind !== 'enum' ? renderSortSection(kind) : ''}
                ${renderFilterSection(kind)}
            </div>
            <div class="filter-popover-footer">
                ${
                    isFilterDirty()
                        ? '<button class="filter-link" data-action="clear-filter">Clear filter</button>'
                        : ''
                }
                <button class="filter-apply-btn" data-action="apply">Apply Filter</button>
            </div>
        `;
        attachPopoverHandlers();
        // innerHTML wipes the inline max-height we set on the body, and the
        // newly-rendered content may also change the popover's total height
        // (e.g. when the distinct-values list arrives async). Re-running the
        // positioning logic re-fits and re-anchors so the Apply button stays
        // reachable.
        if (popoverCtx.anchorEl) {
            positionPopover(popoverCtx.anchorEl);
        }
        // The popover shell must never scroll — only its body does.
        popoverEl.scrollTop = 0;
        const body = popoverEl.querySelector('.filter-popover-body');
        if (body) body.scrollTop = prevScroll;
        if (searchFocused) {
            const nextSearch = popoverEl.querySelector('[data-action="search"]');
            if (nextSearch) {
                nextSearch.focus({ preventScroll: true });
                nextSearch.setSelectionRange(caret, caret);
            }
        }
    }

    function renderSortSection(kind) {
        const labels = kind === 'number'
            ? { asc: 'Sort Smallest to Largest', desc: 'Sort Largest to Smallest' }
            : kind === 'date'
            ? { asc: 'Sort Oldest to Newest', desc: 'Sort Newest to Oldest' }
            : { asc: 'Sort A to Z', desc: 'Sort Z to A' };

        const dir = popoverCtx.draftSort ? popoverCtx.draftSort.dir : null;

        return `
            <div class="filter-sort-section">
                <button class="filter-sort-btn${dir === 'asc' ? ' active' : ''}" data-action="sort" data-dir="asc">
                    ${ICONS.sortAsc}<span>${escapeHtml(labels.asc)}</span>
                </button>
                <button class="filter-sort-btn${dir === 'desc' ? ' active' : ''}" data-action="sort" data-dir="desc">
                    ${ICONS.sortDesc}<span>${escapeHtml(labels.desc)}</span>
                </button>
            </div>
        `;
    }

    function renderFilterSection(kind) {
        switch (kind) {
            case 'text':
            case 'enum':
                return renderListFilter();
            case 'number':
                return renderNumberFilter();
            case 'date':
                return renderDateFilter();
            default:
                return '';
        }
    }

    // The value list + count, separate from the search box above them so they can
    // refresh without touching the box the user is typing in.
    function listFilterParts() {
        const draft = popoverCtx.draftFilter;
        // When no filter is applied, treat every visible value as implicitly
        // selected — mirrors the real state of the table (everything shown).
        const isUnfilteredDefault = !draft;
        const selected = Array.isArray(draft && draft.value) ? draft.value : [];
        const selectedSet = new Set(selected.map(String));

        let optionsHtml;
        if (popoverCtx.distinctLoading) {
            optionsHtml = `<div class="filter-loading">Loading values…</div>`;
        } else if (!popoverCtx.distinctValues.length) {
            optionsHtml = `<div class="filter-empty">No values found</div>`;
        } else {
            optionsHtml = popoverCtx.distinctValues
                .map((v) => {
                    const safe = escapeHtml(String(v));
                    const isBlank = v === BLANK_FILTER;
                    const labelText = isBlank
                        ? '(Blanks)'
                        : escapeHtml(
                            popoverCtx.optionLabels
                                ? (popoverCtx.optionLabels.get(String(v)) || String(v))
                                : String(v)
                        );
                    const isChecked =
                        isUnfilteredDefault || selectedSet.has(String(v));
                    return `
                        <label class="filter-check${isBlank ? ' filter-check-blank' : ''}">
                            <input type="checkbox" data-action="toggle-value" data-value="${safe}" ${isChecked ? 'checked' : ''}>
                            <span class="filter-check-box"></span>
                            <span class="filter-check-label">${labelText}</span>
                        </label>
                    `;
                })
                .join('');
        }

        const selectedCount = isUnfilteredDefault
            ? popoverCtx.distinctTotal
            : selectedSet.size;
        const totalLabel = popoverCtx.distinctTotal
            ? `${selectedCount} / ${popoverCtx.distinctTotal}`
            : '—';
        return { optionsHtml, totalLabel };
    }

    function refreshListOptions() {
        const box = popoverEl.querySelector('.filter-checkboxes');
        if (!box) { renderPopover(); return; }
        const { optionsHtml, totalLabel } = listFilterParts();
        box.innerHTML = optionsHtml;
        const count = popoverEl.querySelector('.filter-count');
        if (count) count.textContent = totalLabel;
        attachPopoverHandlers(box);
        if (popoverCtx.anchorEl) positionPopover(popoverCtx.anchorEl);
    }

    function renderListFilter() {
        const { optionsHtml, totalLabel } = listFilterParts();
        return `
            <div class="filter-section">
                <div class="filter-section-label">Filter by Value</div>
                <div class="filter-search-wrap">
                    <span class="filter-search-icon">${ICONS.search}</span>
                    <input type="text" class="filter-search-input" placeholder="Search..." data-action="search" data-autofocus value="${escapeHtml(popoverCtx.searchTerm)}">
                </div>
                <div class="filter-actions-row">
                    <div class="filter-actions-left">
                        <button class="filter-link primary" data-action="select-all">Select All</button>
                        <button class="filter-link" data-action="clear-values">Clear</button>
                    </div>
                    <span class="filter-count">${totalLabel}</span>
                </div>
                <div class="filter-checkboxes">${optionsHtml}</div>
            </div>
        `;
    }

    function renderNumberFilter() {
        const draft = popoverCtx.draftFilter || {};
        const op = draft.op || 'eq';
        const value = draft.value != null ? String(draft.value) : '';
        const min = draft.min != null ? String(draft.min) : '';
        const max = draft.max != null ? String(draft.max) : '';

        const valueInput = op === 'between'
            ? `
                <div class="filter-row-2">
                    <input type="number" step="any" class="filter-text-input" placeholder="Min" data-action="set-min" data-autofocus value="${escapeHtml(min)}">
                    <input type="number" step="any" class="filter-text-input" placeholder="Max" data-action="set-max" value="${escapeHtml(max)}">
                </div>`
            : `<input type="number" step="any" class="filter-text-input" placeholder="Enter value" data-action="set-value" data-autofocus value="${escapeHtml(value)}">`;

        return `
            <div class="filter-section">
                <div class="filter-section-label">Condition</div>
                <select class="filter-select" data-action="set-op">
                    <option value="eq" ${op === 'eq' ? 'selected' : ''}>Equals (=)</option>
                    <option value="ne" ${op === 'ne' ? 'selected' : ''}>Not equals (≠)</option>
                    <option value="gt" ${op === 'gt' ? 'selected' : ''}>Greater than (&gt;)</option>
                    <option value="gte" ${op === 'gte' ? 'selected' : ''}>Greater or equal (≥)</option>
                    <option value="lt" ${op === 'lt' ? 'selected' : ''}>Less than (&lt;)</option>
                    <option value="lte" ${op === 'lte' ? 'selected' : ''}>Less or equal (≤)</option>
                    <option value="between" ${op === 'between' ? 'selected' : ''}>Between</option>
                </select>
                <div class="filter-section-label" style="margin-top: 14px">Value</div>
                ${valueInput}
            </div>
        `;
    }

    // Date conditions (mirror datasetService buildDateCondition).
    const DATE_OPS = [
        { op: 'on', label: 'On (specific date)' },
        { op: 'in_month', label: 'Whole month' },
        { op: 'between', label: 'Date range (from – to)' },
        { op: 'before', label: 'Before' },
        { op: 'after', label: 'After' },
        { op: 'on_or_before', label: 'On or before' },
        { op: 'on_or_after', label: 'On or after' },
        { op: 'not_on', label: 'Not on' },
        { op: 'blank', label: 'Is empty' },
        { op: 'not_blank', label: 'Is not empty' },
    ];
    const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    // 'YYYY-MM' for a month filter, defaulting to the picked date or this month.
    function monthKeyFrom(dateStr) {
        const m = String(dateStr || '').match(/^(\d{4})-(\d{2})/);
        if (m) return `${m[1]}-${m[2]}`;
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    // Older filters were { after, before } without an op — read them as a range.
    function normalizeDateDraft(draft) {
        if (!draft) return { op: 'on' };
        if (draft.op) return draft;
        return { op: 'between', from: draft.after, to: draft.before };
    }

    function renderDateFilter() {
        const draft = normalizeDateDraft(popoverCtx.draftFilter);
        const op = draft.op;
        let inputs = '';
        if (op === 'in_month') {
            const [year, month] = monthKeyFrom(draft.month).split('-').map(Number);
            const thisYear = new Date().getFullYear();
            const years = [];
            for (let y = thisYear + 1; y >= thisYear - 6; y--) years.push(y);
            if (!years.includes(year)) years.push(year);
            inputs = `
                <div class="filter-section-label" style="margin-top: 14px">Month</div>
                <div class="filter-row-2">
                    <select class="filter-select" data-action="set-month" data-autofocus aria-label="Month">
                        ${MONTH_NAMES.map((n, i) => `<option value="${i + 1}" ${i + 1 === month ? 'selected' : ''}>${n}</option>`).join('')}
                    </select>
                    <select class="filter-select" data-action="set-year" aria-label="Year">
                        ${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                </div>`;
        } else if (op === 'between') {
            inputs = `
                <div class="filter-section-label" style="margin-top: 14px">From</div>
                <input type="date" class="filter-date-input" data-action="set-date-from" data-autofocus value="${escapeHtml(draft.from || '')}">
                <div class="filter-section-label" style="margin-top: 14px">To</div>
                <input type="date" class="filter-date-input" data-action="set-date-to" value="${escapeHtml(draft.to || '')}">`;
        } else if (op !== 'blank' && op !== 'not_blank') {
            inputs = `
                <div class="filter-section-label" style="margin-top: 14px">Date</div>
                <input type="date" class="filter-date-input" data-action="set-date" data-autofocus value="${escapeHtml(draft.date || '')}">`;
        }
        return `
            <div class="filter-section">
                <div class="filter-section-label">Condition</div>
                <select class="filter-select" data-action="set-date-op">
                    ${DATE_OPS.map((o) => `<option value="${o.op}" ${o.op === op ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
                ${inputs}
            </div>
        `;
    }

    // `root` lets a partial re-render wire up just the part it replaced.
    function attachPopoverHandlers(root = popoverEl) {
        root.querySelectorAll('select').forEach(enhanceSelect);
        root.querySelectorAll('[data-action]').forEach((el) => {
            const action = el.dataset.action;
            switch (action) {
                case 'sort':
                    el.addEventListener('click', () => {
                        const dir = el.dataset.dir;
                        if (popoverCtx.draftSort && popoverCtx.draftSort.dir === dir) {
                            popoverCtx.draftSort = null;
                        } else {
                            popoverCtx.draftSort = { key: popoverCtx.field, dir };
                        }
                        renderPopover();
                    });
                    break;
                case 'search':
                    el.addEventListener('input', debounce(() => {
                        popoverCtx.searchTerm = el.value;
                        loadDistinct();
                    }, 200));
                    break;
                case 'toggle-value':
                    el.addEventListener('change', () => {
                        const v = el.dataset.value;
                        // If draft is null, the user was looking at the
                        // default "all checked" state — materialise it into
                        // an explicit list before mutating.
                        let arr;
                        if (!popoverCtx.draftFilter) {
                            arr = popoverCtx.distinctValues.map(String);
                        } else if (Array.isArray(popoverCtx.draftFilter.value)) {
                            arr = popoverCtx.draftFilter.value.slice();
                        } else {
                            arr = [];
                        }
                        const idx = arr.findIndex((x) => String(x) === String(v));
                        if (el.checked && idx === -1) arr.push(v);
                        else if (!el.checked && idx !== -1) arr.splice(idx, 1);

                        // Re-collapse to "no filter" only when the visible list
                        // is the COMPLETE set (not narrowed by a search term or
                        // the distinct cap) and everything in it is selected.
                        // Otherwise selecting all the visible values (e.g. the
                        // one hotel you searched for) is a real filter, not "all".
                        const listComplete = !popoverCtx.searchTerm
                            && popoverCtx.distinctShown >= popoverCtx.distinctTotal;
                        if (listComplete && arr.length === popoverCtx.distinctValues.length) {
                            popoverCtx.draftFilter = null;
                        } else {
                            popoverCtx.draftFilter = { op: 'in', value: arr };
                        }
                        renderPopover();
                    });
                    break;
                case 'select-all':
                    el.addEventListener('click', () => {
                        // "Select All" === no filter (all values implicitly
                        // selected). Same visual outcome as the default state.
                        popoverCtx.draftFilter = null;
                        renderPopover();
                    });
                    break;
                case 'clear-values':
                    el.addEventListener('click', () => {
                        // "Clear" deselects every checkbox so the user can
                        // build a selection from scratch. Applying with an
                        // empty selection is treated as "no filter" by
                        // hasFilterValue() — same as Excel's behaviour.
                        popoverCtx.draftFilter = { op: 'in', value: [] };
                        renderPopover();
                    });
                    break;
                case 'set-op':
                    el.addEventListener('change', () => {
                        const op = el.value;
                        const prev = popoverCtx.draftFilter || {};
                        popoverCtx.draftFilter = { op, value: prev.value, min: prev.min, max: prev.max };
                        renderPopover();
                    });
                    break;
                case 'set-value':
                    el.addEventListener('input', () => {
                        const v = el.value;
                        const prev = popoverCtx.draftFilter || { op: 'eq' };
                        popoverCtx.draftFilter = v === '' ? null : { ...prev, value: v };
                    });
                    break;
                case 'set-min':
                    el.addEventListener('input', () => {
                        const prev = popoverCtx.draftFilter || { op: 'between' };
                        popoverCtx.draftFilter = { ...prev, op: 'between', min: el.value };
                    });
                    break;
                case 'set-max':
                    el.addEventListener('input', () => {
                        const prev = popoverCtx.draftFilter || { op: 'between' };
                        popoverCtx.draftFilter = { ...prev, op: 'between', max: el.value };
                    });
                    break;
                case 'set-date-op':
                    el.addEventListener('change', () => {
                        const prev = normalizeDateDraft(popoverCtx.draftFilter);
                        // Carry the picked date across single-date ops; seed a range from it.
                        const date = prev.date || prev.from || prev.to;
                        if (el.value === 'between') popoverCtx.draftFilter = { op: 'between', from: prev.from || date, to: prev.to };
                        else if (el.value === 'in_month') popoverCtx.draftFilter = { op: 'in_month', month: monthKeyFrom(prev.month || date) };
                        else popoverCtx.draftFilter = { op: el.value, date };
                        renderPopover();
                    });
                    break;
                case 'set-month':
                case 'set-year':
                    el.addEventListener('change', () => {
                        const [y, m] = monthKeyFrom(popoverCtx.draftFilter && popoverCtx.draftFilter.month).split('-');
                        const year = action === 'set-year' ? el.value : y;
                        const month = action === 'set-month' ? String(el.value).padStart(2, '0') : m;
                        popoverCtx.draftFilter = { op: 'in_month', month: `${year}-${month}` };
                    });
                    break;
                case 'set-date':
                case 'set-date-from':
                case 'set-date-to':
                    el.addEventListener('input', () => {
                        const key = { 'set-date': 'date', 'set-date-from': 'from', 'set-date-to': 'to' }[action];
                        const prev = normalizeDateDraft(popoverCtx.draftFilter);
                        popoverCtx.draftFilter = { ...prev, [key]: el.value || undefined };
                    });
                    break;
                case 'clear-filter':
                    el.addEventListener('click', () => {
                        popoverCtx.draftFilter = null;
                        applyAndClose();
                    });
                    break;
                case 'apply':
                    el.addEventListener('click', applyAndClose);
                    break;
                default:
                    break;
            }
        });

        // Stop clicks inside the popover from bubbling to the global close
        popoverEl.addEventListener('click', stopProp, { once: true });
    }

    function stopProp(e) {
        // Re-attach (once was a one-shot above). Keep clicks contained.
        e.stopPropagation();
        popoverEl.addEventListener('click', stopProp, { once: true });
    }

    function applyAndClose() {
        if (!popoverCtx) return;
        const { field, draftFilter, draftSort } = popoverCtx;
        if (draftFilter && hasFilterValue(draftFilter, popoverCtx.col.filter.kind)) {
            filterState[field] = draftFilter;
        } else {
            delete filterState[field];
        }
        sortState = draftSort || (sortState && sortState.key === field ? null : sortState);
        currentPage = 1;
        closePopover();
        loadData();
    }

    function hasFilterValue(f, kind) {
        if (!f) return false;
        if (kind === 'text' || kind === 'enum') {
            if (f.op === 'in') return Array.isArray(f.value) && f.value.length > 0;
            return f.value != null && f.value !== '';
        }
        if (kind === 'number') {
            if (f.op === 'between') return f.min !== undefined || f.max !== undefined;
            return f.value !== undefined && f.value !== '';
        }
        if (kind === 'date') {
            if (!f.op) return !!(f.after || f.before);
            if (f.op === 'blank' || f.op === 'not_blank') return true;
            if (f.op === 'between') return !!(f.from || f.to);
            if (f.op === 'in_month') return !!f.month;
            return !!f.date;
        }
        return false;
    }

    function isFilterDirty() {
        if (!popoverCtx) return false;
        const { field } = popoverCtx;
        return !!filterState[field] || (sortState && sortState.key === field);
    }

    async function loadDistinct() {
        if (!popoverCtx) return;
        const seq = ++distinctReqSeq;
        popoverCtx.distinctLoading = true;
        refreshListOptions();
        try {
            // Excel-style: the value list reflects rows left after the OTHER
            // active filters (+ global search / tab / expiring). The backend
            // drops this column's own filter so its values stay pickable.
            const res = await fetch(`${API_BASE}/distinct/${popoverCtx.field}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({
                    view: VIEW,
                    limit: 200,
                    valueSearch: popoverCtx.searchTerm || undefined,
                    filters: filterState,
                    search: searchQuery || undefined,
                    statusTab: VIEW === 'inbox' ? statusTab : undefined,
                    urgentOnly: urgentOnly || undefined,
                chargeableOnly: chargeableOnly || undefined,
                }),
            });
            if (!res.ok) throw new Error('distinct fetch failed');
            const data = await res.json();
            if (seq !== distinctReqSeq || !popoverCtx) return;
            popoverCtx.distinctValues = data.values || [];
            popoverCtx.distinctTotal = data.total || 0;
            popoverCtx.distinctShown = data.shown || (data.values || []).length;
            // Offer a "(Blanks)" option (as a first-class value at the top) when
            // the field has empty/unset records — but not while searching.
            if ((data.blanks || 0) > 0 && !popoverCtx.searchTerm) {
                popoverCtx.distinctValues = [BLANK_FILTER, ...popoverCtx.distinctValues];
                popoverCtx.distinctTotal += 1;
                popoverCtx.distinctShown += 1;
            }
            popoverCtx.distinctLoading = false;
            refreshListOptions();
        } catch (e) {
            console.error(e);
            if (seq !== distinctReqSeq || !popoverCtx) return;
            popoverCtx.distinctLoading = false;
            popoverCtx.distinctValues = [];
            refreshListOptions();
        }
    }

    function debounce(fn, ms) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    }

    // Global close listeners
    document.addEventListener('click', (e) => {
        if (popoverEl.hidden) return;
        if (popoverEl.contains(e.target)) return;
        if (e.target.closest('.filter-btn')) return; // header button handles itself
        closePopover();
    });
    document.addEventListener('keydown', (e) => {
        if (!popoverEl.hidden && e.key === 'Escape') {
            e.stopPropagation();
            closePopover();
        }
    });
    window.addEventListener('resize', () => {
        if (!popoverEl.hidden && popoverCtx) positionPopover(popoverCtx.anchorEl);
    });
    // When the table scrolls horizontally, re-anchor the popover so it follows
    // its header button.
    document.getElementById('data-table-wrap').addEventListener('scroll', () => {
        if (!popoverEl.hidden && popoverCtx) positionPopover(popoverCtx.anchorEl);
    });

    // ============================================================
    //                    Stats section
    // ============================================================
    const statsGrid = document.getElementById('stats-grid');
    const periodTabs = document.getElementById('period-tabs');

    let currentPeriod = 'all';
    let statsSeq = 0;

    async function loadStats() {
        const seq = ++statsSeq;
        statsGrid.classList.add('fade');
        try {
            const res = await fetch(`${API_BASE}/stats?period=${currentPeriod}&view=${VIEW}`, {
                headers: authHeaders(),
            });
            if (!res.ok) throw new Error('stats fetch failed');
            const stats = await res.json();
            if (seq !== statsSeq) return;
            renderStats(stats);
        } catch (e) {
            console.error('Failed to load stats', e);
        } finally {
            if (seq === statsSeq) statsGrid.classList.remove('fade');
        }
    }

    function moneyStat(amounts, label) {
        const list = (amounts || []).filter((a) => a && (a.amount || a.count));
        if (!list.length) return `<div class="stat-label">${escapeHtml(label)}</div><div class="stat-value amount">—</div>`;
        const [first, ...rest] = list;
        const more = rest.length
            ? `<div class="stat-sub"><span class="stat-more" title="${escapeHtml(rest.map((a) => `${a.currency || '—'} ${Number(a.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join('\n'))}">+ ${rest.length} more currenc${rest.length === 1 ? 'y' : 'ies'}</span></div>`
            : '';
        return `<div class="stat-label">${escapeHtml(label)}</div><div class="stat-value amount">${formatAmount(first.amount, first.currency)}</div>${more}`;
    }

    function countStat(label, n, sub) {
        return `<div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${formatInt(n)}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}`;
    }

    // A small ring: share of attempts that succeeded.
    function rateStat(label, success, failed) {
        const attempts = (success || 0) + (failed || 0);
        const pct = attempts ? Math.round((success / attempts) * 100) : null;
        const deg = pct == null ? 0 : Math.round((pct / 100) * 360);
        const tone = pct == null ? 'none' : pct >= 85 ? 'good' : pct >= 60 ? 'ok' : 'low';
        return `<div class="stat-label">${escapeHtml(label)}</div>
            <div class="rate-stat">
                <div class="rate-ring rate-${tone}" style="--deg:${deg}deg"><span>${pct == null ? '—' : `${pct}%`}</span></div>
                <div class="rate-text">${attempts ? `<strong>${formatInt(success)}</strong> of ${formatInt(attempts)} charged` : 'No charges yet'}${failed ? `<span class="rate-fail">${formatInt(failed)} declined / failed</span>` : ''}</div>
            </div>`;
    }

    function listStat(label, map, variantFor) {
        const entries = Object.entries(map || {})
            .map(([name, v]) => ({ name, count: (v && v.count) || 0 }))
            .filter((e) => e.count > 0)
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);
        if (!entries.length) return `<div class="stat-label">${escapeHtml(label)}</div><div class="range-empty">No data yet</div>`;
        const total = entries.reduce((a, e) => a + e.count, 0);
        return `<div class="stat-label">${escapeHtml(label)}</div><div class="ota-list">${entries.map((e) => `
            <div class="ota-row">
                <span class="status-dot ${variantFor ? variantFor(e.name) : 'neutral'}"${!variantFor && processorColor(e.name) ? ` style="background:${escapeHtml(processorColor(e.name))}"` : ''}></span>
                <span class="ota-name">${escapeHtml(e.name)}</span>
                <span class="ota-amount">${formatInt(e.count)}</span>
                <span class="ota-share">${total > 0 ? ((e.count / total) * 100).toFixed(0) : 0}%</span>
            </div>`).join('')}</div>`;
    }

    // A friendly line under the Chargebook stats, from the day's momentum.
    function momentumLine(me, readyCount) {
        const t = (me && me.today) || { success: 0, failed: 0 };
        if (!readyCount && !t.success) return 'All caught up — nothing waiting in your Chargebook.';
        if (!t.success && !t.failed) return `${formatInt(readyCount)} ready to charge. First one of the day is the hardest — let’s go.`;
        if (!readyCount) return `Inbox zero after ${formatInt(t.success)} charge${t.success === 1 ? '' : 's'} today. Brilliant work.`;
        const lines = [
            `${formatInt(t.success)} charged today — ${formatInt(readyCount)} to go.`,
            `Nice pace: ${formatInt(t.success)} done today. Keep the streak alive.`,
            `${formatInt(t.success)} down, ${formatInt(readyCount)} to go. You’ve got this.`,
        ];
        return lines[t.success % lines.length];
    }

    function renderStats(stats) {
        const card = (html, cls) => `<div class="stat-card${cls ? ` ${cls}` : ''}">${html}</div>`;
        const statusVariant = (name) => STATUS_VARIANT[name] || 'neutral';
        let cards = [];
        if (VIEW === 'inbox') {
            const tab = stats.by_tab || {};
            const me = stats.me || {};
            const ready = tab['Ready to Charge'] || 0;
            cards = [
                card(countStat('Ready to Charge', ready, `${formatInt(stats.properties)} propert${stats.properties === 1 ? 'y' : 'ies'} · ${formatInt(stats.total_records)} open`)),
                card(countStat('Sent to Processor', tab['Sent to Processor'] || 0, 'Waiting for the processor’s results')),
                card(`${countStat('Charged today', (me.today && me.today.success) || 0)}${me.today && me.today.amount && me.today.amount[0] ? `<div class="stat-sub">${formatAmount(me.today.amount[0].amount, me.today.amount[0].currency)}${me.today.amount.length > 1 ? ` + ${me.today.amount.length - 1} more` : ''}</div>` : ''}`, 'stat-card-hero'),
                card(rateStat('Your success rate · 7 days', me.week && me.week.success, me.week && me.week.failed), 'stat-card-ota'),
            ];
            statsGrid.innerHTML = cards.join('') + `<div class="stats-momentum">${escapeHtml(momentumLine(me, ready))}</div>`;
        } else {
            if (VIEW === 'unassigned') {
                cards = [
                    card(countStat('Waiting for an owner', stats.total_records)),
                    card(moneyStat(stats.amount, 'Amount to charge')),
                    card(countStat('Properties', stats.properties)),
                    card(countStat('Batches', stats.batches)),
                ];
            } else if (VIEW === 'success') {
                cards = [
                    card(countStat('Awaiting review', stats.total_records, 'Export & send to History when reviewed')),
                    card(moneyStat(stats.amount, 'Amount charged')),
                    card(listStat('By processor', stats.by_processor), 'stat-card-ota'),
                    card(listStat('Assigned to', stats.by_assignee, () => 'info'), 'stat-card-ota'),
                ];
            } else if (VIEW === 'history') {
                cards = [
                    card(countStat('Archived', stats.total_records, 'Success and Declined, exported or sent to Comms')),
                    card(moneyStat(stats.amount, 'Amount')),
                    card(listStat('By status', stats.by_status, statusVariant), 'stat-card-ota'),
                    card(listStat('By processor', stats.by_processor), 'stat-card-ota'),
                ];
            } else if (VIEW === 'declined') {
                cards = [
                    card(countStat('Declined & failed', stats.total_records)),
                    card(moneyStat(stats.amount, 'Amount not collected')),
                    card(listStat('By status', stats.by_status, statusVariant), 'stat-card-ota'),
                    card(listStat('By processor', stats.by_processor), 'stat-card-ota'),
                ];
            } else {
                cards = [
                    card(countStat('Open transactions', stats.total_records, `${formatInt(stats.properties)} properties · ${formatInt(stats.batches)} batches`)),
                    card(moneyStat(stats.amount, 'Amount to charge')),
                    card(listStat('By status', stats.by_status, statusVariant), 'stat-card-ota'),
                    card(listStat('By assignee', stats.by_assignee, () => 'info'), 'stat-card-ota'),
                ];
            }
            statsGrid.innerHTML = cards.join('');
        }
        scheduleFit(); // stats height affects the table's top offset
        if (VIEW === 'inbox' && stats.by_tab) applyTabCounts(stats.by_tab);
    }

    // Chargebook status tabs: switch tabs (also used by the one-time auto-jump).
    function setStatusTab(tab) {
        if (tab === statusTab) return;
        statusTab = tab;
        document.querySelectorAll('.category-tab').forEach((b) => {
            const on = b.dataset.cat === tab;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        currentPage = 1;
        const wrap = document.getElementById('data-table-wrap');
        if (wrap) { wrap.scrollLeft = 0; wrap.scrollTop = 0; }
        loadData();
    }

    function applyTabCounts(counts) {
        STATUS_TABS.forEach((t) => {
            const el = document.querySelector(`[data-cat-count="${t.key}"]`);
            if (!el) return;
            const n = counts[t.key] || 0;
            el.textContent = String(n);
            el.hidden = false;
            const btn = el.closest('.category-tab');
            if (btn && t.key === 'Other') btn.hidden = n === 0 && statusTab !== 'Other';
        });
        if (!statusTabAutoPicked) {
            statusTabAutoPicked = true;
            if ((counts[statusTab] || 0) === 0) {
                const firstNonEmpty = STATUS_TABS.find((t) => (counts[t.key] || 0) > 0);
                if (firstNonEmpty) setStatusTab(firstNonEmpty.key);
            }
        }
    }

    function renderRange(range) {
        if (!range || !range.earliest) {
            return '<div class="range-empty">No data yet</div>';
        }
        const earliest = formatDate(range.earliest);
        const latest = formatDate(range.latest);
        return `
            <div class="stat-range">
                <div class="range-row">
                    <span class="range-tag">From</span>
                    <span class="range-date">${escapeHtml(earliest)}</span>
                </div>
                <div class="range-row">
                    <span class="range-tag">To</span>
                    <span class="range-date">${escapeHtml(latest)}</span>
                </div>
            </div>
        `;
    }

    function formatInt(n) {
        if (n == null) return '0';
        return Number(n).toLocaleString();
    }

    periodTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.period-tab');
        if (!btn || btn.classList.contains('active')) return;
        periodTabs.querySelectorAll('.period-tab').forEach((b) => {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        currentPeriod = btn.dataset.period;
        loadStats();
    });

    // ============== Skeleton ==============
    function renderSkeleton(rows = 8) {
        // One random-but-consistent width per column so each row looks plausible.
        const widths = activeColumns().map(() => 40 + Math.floor(Math.random() * 50));
        const rowHtml = '<td class="col-check"></td>'
            + widths.map((w) => `<td><div class="skel-pill" style="width: ${w}%"></div></td>`).join('')
            + '<td class="col-actions"></td>';
        const trs = [];
        for (let i = 0; i < rows; i++) {
            trs.push(`<tr class="skeleton-row" style="animation-delay: ${i * 40}ms">${rowHtml}</tr>`);
        }
        tbody.innerHTML = trs.join('');
    }

    // ============================================================
    //             Bulk action bar (selection actions)
    // ============================================================
    const bulkBar = document.createElement('div');
    bulkBar.className = 'bulk-bar';
    bulkBar.hidden = true;
    const BULK_ICONS = {
        assign: '<svg viewBox="0 0 16 16" fill="none"><circle cx="6.5" cy="5" r="2.5" stroke="currentColor" stroke-width="1.4"/><path d="M2 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M12.5 5.5v4M10.5 7.5h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        me: '<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="5" r="2.6" stroke="currentColor" stroke-width="1.4"/><path d="M3 14c0-2.8 2.2-4.4 5-4.4s5 1.6 5 4.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        unassign: '<svg viewBox="0 0 16 16" fill="none"><circle cx="6.5" cy="5" r="2.5" stroke="currentColor" stroke-width="1.4"/><path d="M2 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M10.5 7.5h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        status: '<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 8.2l1.7 1.6 3.3-3.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        date: '<svg viewBox="0 0 16 16" fill="none"><rect x="2.5" y="3.5" width="11" height="10" rx="2" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 7h11M5.5 2v3M10.5 2v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        notes: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 3.5h10M3 6.5h10M3 9.5h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M10.5 13.5l3-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
        copy: '<svg viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="8.5" height="8.5" rx="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 2.5H4A1.5 1.5 0 0 0 2.5 4v6.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    };
    const bulkBtn = (attr, icon, label, cls = '') => `<button type="button" class="bulk-btn${cls}" ${attr} title="${label}">${BULK_ICONS[icon]}<span>${label}</span></button>`;
    bulkBar.innerHTML = `
        <span class="bulk-count"><strong id="bulk-count-n">0</strong><span>selected</span></span>
        <div class="bulk-actions">
            <span class="bulk-extra" data-bulk-extra></span>
            ${CAN_ASSIGN ? `<span class="bulk-group">
                ${bulkBtn('data-bulk="assignee"', 'assign', 'Assign')}
                ${bulkBtn('data-bulk-self', 'me', 'Assign to me')}
                ${VIEW !== 'unassigned' ? bulkBtn('data-bulk-unassign', 'unassign', 'Unassign') : ''}
            </span>` : ''}
            <span class="bulk-group">
                ${bulkBtn('data-bulk="status"', 'status', 'Status')}
                ${bulkBtn('data-bulk="date"', 'date', 'Date')}
                ${bulkBtn('data-bulk="notes"', 'notes', 'Notes')}
                ${bulkBtn('data-bulk-copy', 'copy', 'Copy IDs')}
            </span>
        </div>
        <button type="button" class="bulk-clear" id="bulk-clear" title="Clear selection" aria-label="Clear selection"><svg viewBox="0 0 16 16" fill="none"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
    `;
    document.body.appendChild(bulkBar);

    function refreshBulkBar() {
        const n = selectedIds.size;
        if (n === 0) { bulkBar.hidden = true; return; }
        bulkBar.hidden = false;
        const el = document.getElementById('bulk-count-n');
        if (el) el.textContent = String(n);
    }

    // Copy the selected rows' Reservation IDs to the clipboard, comma-separated.
    async function copySelectedReservationIds() {
        const resIds = Array.from(selectedIds)
            .map((id) => rowResIdMap.get(String(id)))
            .filter((v) => v != null && v !== '');
        if (!resIds.length) { showToast('error', 'No reservation IDs to copy.'); return; }
        try {
            await copyToClipboard(resIds.join(', '));
            showToast('success', `Copied ${resIds.length} reservation ID${resIds.length === 1 ? '' : 's'}.`);
        } catch (e) {
            console.error(e);
            showToast('error', 'Could not copy to clipboard.');
        }
    }

    // Bulk unassign — clears the assignee on every selected record (one action,
    // no picker). Rows drop out of their assignee's inbox on reload.
    async function bulkAssignSelf() {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        try {
            const res = await fetch(`${API_BASE}/bulk-update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({ ids, updates: { assigned_to: USER_ID } }),
            });
            if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Update failed'); }
            const data = await res.json();
            const n = data.matched != null ? data.matched : ids.length;
            showToast('success', `${n} transaction${n === 1 ? '' : 's'} added to your Chargebook.`);
            selectedIds.clear();
            updateSelectAllUi();
            loadData();
            loadStats();
            if (window.updateSidebarBadge) refreshNavBadges();
        } catch (e) {
            showToast('error', e.message || 'Could not assign.');
        }
    }

    // Keep the sidebar counters honest after (un)assigning.
    async function refreshNavBadges() {
        for (const [key, view] of [['chargebook', 'inbox'], ['backlog', 'unassigned']]) {
            if (key === 'backlog' && !IS_ADMIN) continue;
            try {
                const res = await fetch(`${API_BASE}/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ view, limit: 1 }) });
                if (res.ok) window.updateSidebarBadge(key, (await res.json()).total);
            } catch (e) { /* badge stays as it was */ }
        }
    }

    async function bulkUnassign() {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        try {
            const res = await fetch(`${API_BASE}/bulk-update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({ ids, updates: { assigned_to: '' } }),
            });
            if (res.status === 401) { window.location.replace('/login'); return; }
            if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Update failed'); }
            const data = await res.json();
            const n = data.modified != null ? data.modified : (data.matched || ids.length);
            showToast('success', `Unassigned ${n} transaction${n === 1 ? '' : 's'}.`);
            selectedIds.clear();
            updateSelectAllUi();
            loadData();
            loadStats();
        } catch (e) {
            console.error(e);
            showToast('error', e.message || 'Could not unassign.');
            loadData();
        }
    }

    bulkBar.addEventListener('click', (e) => {
        if (e.target.closest('[data-bulk-copy]')) {
            e.stopPropagation();
            copySelectedReservationIds();
            return;
        }
        if (e.target.closest('[data-bulk-unassign]')) {
            e.stopPropagation();
            bulkUnassign();
            return;
        }
        if (e.target.closest('[data-bulk-self]')) {
            e.stopPropagation();
            bulkAssignSelf();
            return;
        }
        const btn = e.target.closest('[data-bulk]');
        if (btn) {
            // Stop the click from reaching the document "close on outside click"
            // listener, which would immediately dismiss the editor we're opening.
            e.stopPropagation();
            openBulkEditor(btn.dataset.bulk, btn);
            return;
        }
        if (e.target.closest('#bulk-clear')) {
            selectedIds.clear();
            document.querySelectorAll('.row-check').forEach((cb) => { cb.checked = false; const tr = cb.closest('tr'); if (tr) tr.classList.remove('row-selected'); });
            updateSelectAllUi();
        }
    });

    // Follow-up lines under a spreadsheet update result: IDs not found, rows the
    // user may not set that status on, and reassignments sent for approval.
    function uploadResultNotesHtml(data) {
        const idList = (ids) => `${escapeHtml(ids.slice(0, 8).join(', '))}${ids.length > 8 ? '…' : ''}`;
        const plural = (n) => (n === 1 ? '' : 's');
        let html = '';
        if (data.missing && data.missing.length) {
            html += `<div class="reissued-missing">${data.missing.length} reservation ID${plural(data.missing.length)} not found: ${idList(data.missing)}</div>`;
        }
        if (data.forbidden && data.forbidden.length) {
            html += `<div class="reissued-missing">${data.forbidden.length} row${plural(data.forbidden.length)} skipped — not assigned to you: ${idList(data.forbidden)}</div>`;
        }

        return html;
    }

    // ============================================================
    //        Toolbar injection: add + bulk update
    // ============================================================
    const dataTools = document.querySelector('.data-tools');
    if (dataTools) {
        const extra = document.createElement('div');
        extra.className = 'toolbar-extra';
        const addBtn = CAN_ADD
            ? '<button type="button" class="btn btn-ghost" id="add-record-btn"><svg viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Add transaction</button>'
            : '';
        const archiveIcon = '<svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2.5" width="12" height="3" rx="1" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 5.5v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-7M6.5 8.5h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
        const sendIcon = '<svg viewBox="0 0 16 16" fill="none"><path d="M14 2 7 9M14 2l-4.5 12-2.5-5-5-2.5L14 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
        let archiveBtn = '';
        if (VIEW === 'success' && IS_ADMIN) archiveBtn = `<button type="button" class="btn btn-primary" id="archive-btn">${archiveIcon}Export &amp; send to History</button>`;
        if (VIEW === 'declined' && IS_ADMIN) {
            archiveBtn = `<button type="button" class="btn btn-primary" id="comms-btn">${sendIcon}Send to Comms &amp; archive</button>`
                + `<button type="button" class="btn btn-ghost" id="archive-btn">${archiveIcon}Export &amp; archive</button>`;
        }
        extra.innerHTML = `${archiveBtn}${addBtn}<button type="button" class="btn btn-ghost" id="bulk-update-btn">Bulk Update</button>`;
        dataTools.insertBefore(extra, dataTools.firstChild);
        if (CAN_ADD) document.getElementById('add-record-btn').addEventListener('click', () => addRecordModal.open());
        document.getElementById('bulk-update-btn').addEventListener('click', () => bulkModal.open());
        const arcBtn = document.getElementById('archive-btn');
        if (arcBtn) arcBtn.addEventListener('click', archiveToHistory);
        const commsBtn = document.getElementById('comms-btn');
        if (commsBtn) commsBtn.addEventListener('click', sendToComms);
    }

    // ============================================================
    //   Table controls: manual refresh + freeze columns + reset
    // ============================================================
    (function injectTableControls() {
        const tools = document.querySelector('.data-tools');
        if (!tools) return;
        const showRefresh = REFRESH_VIEWS.includes(VIEW);
        const showFreeze = FREEZE_VIEWS.includes(VIEW);
        const showRecents = RECENTS_VIEWS.includes(VIEW);

        const recentsHtml = showRecents
            ? `<button type="button" class="btn btn-ghost recents-btn" id="recents-btn" title="Show what you recently sent here first">
                 <svg viewBox="0 0 16 16" fill="none"><path d="M8 4v4l2.5 1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/></svg>
                 <span>Recents</span>
               </button>`
            : '';

        // Stats header mode (Auto hide / Always hide / Always show) — wired up
        // alongside the stats collapse logic further down.
        const statsModeHtml = `<button type="button" class="btn btn-ghost stats-mode-btn" id="stats-mode-btn">
                 <svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" stroke-width="1.4"/><path d="M2 6.5h12" stroke="currentColor" stroke-width="1.4"/></svg>
                 <span class="stats-mode-label">Stats: Auto</span>
               </button>`;

        // "Urgent" toggle — charge-before close or card expiring (open views only).
        const chargeableHtml = CHARGEABLE_VIEWS.includes(VIEW)
            ? `<button type="button" class="btn btn-ghost expiring-btn${chargeableOnly ? ' active' : ''}" id="chargeable-btn" aria-pressed="${chargeableOnly}" title="Show only transactions an Active processor account can charge (Processor DB)">
                 <svg viewBox="0 0 16 16" fill="none"><rect x="1.5" y="3.5" width="13" height="9" rx="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 6.5h13" stroke="currentColor" stroke-width="1.4"/><path d="M4 10h3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
                 <span>Chargeable only</span>
               </button>`
            : '';
        const expiringHtml = VIEW === 'history' || VIEW === 'declined' || VIEW === 'success' ? '' : `<button type="button" class="btn btn-ghost expiring-btn" id="expiring-btn" title="Show only urgent transactions: charge-before within ${URGENT_DAYS} days, or the card expires this month (respects active filters)">
                 <svg viewBox="0 0 16 16" fill="none"><path d="M8 1.5s4 3.2 4 7a4 4 0 0 1-8 0c0-1.3.5-2.4 1-3.2.3 1 .9 1.6 1.6 1.6.9 0 1.4-.8 1.4-2 0-1.6-1-2.6-1-3.4z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>
                 <span>Urgent</span>
               </button>`;

        const refreshHtml = showRefresh
            ? `<button type="button" class="btn btn-ghost icon-btn" id="refresh-btn" title="Refresh now" aria-label="Refresh now">
                 <svg class="refresh-icon" viewBox="0 0 16 16" fill="none"><path d="M13.7 8a5.7 5.7 0 1 1-1.67-4.03M13.5 2.2V5.2H10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
               </button>`
            : '';

        const maxFreeze = Math.min(6, COLUMNS.length);
        let freezeOpts = '';
        for (let i = 0; i <= maxFreeze; i++) {
            freezeOpts += `<option value="${i}"${i === frozenCount ? ' selected' : ''}>${i === 0 ? 'None' : i}</option>`;
        }
        const freezeHtml = showFreeze
            ? `<label class="freeze-control" title="Freeze the first N columns so they stay visible while scrolling">
                 <span class="freeze-label">Freeze</span>
                 <select id="freeze-select" class="freeze-select" aria-label="Freeze first N columns">${freezeOpts}</select>
               </label>`
            : '';
        // Show/hide columns.
        const columnsHtml = `<div class="columns-wrap">
                 <button type="button" class="btn btn-ghost icon-btn" id="columns-btn" title="Show / hide columns" aria-label="Show or hide columns">
                     <svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 2.5v11M10 2.5v11" stroke="currentColor" stroke-width="1.4"/></svg>
                 </button>
               </div>`;
        // Shown only once the user has reordered / frozen / resized / hidden columns.
        const resetHtml = `<button type="button" class="btn btn-ghost reset-layout-btn" id="reset-layout-btn" title="Restore default columns (order, freeze, width, visibility)" hidden>
                 <svg viewBox="0 0 16 16" fill="none"><path d="M2.7 8a5.3 5.3 0 1 1 1.55 3.75M2.5 12V8.3H6.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                 <span>Reset columns</span>
               </button>`;

        const zoomHtml = `<label class="freeze-control" title="Zoom the table in or out">
                 <span class="freeze-label">Zoom</span>
                 <select id="zoom-select" class="freeze-select" aria-label="Table zoom">${ZOOM_LEVELS.map((z) => `<option value="${z}"${z === tableZoom ? ' selected' : ''}>${z}%</option>`).join('')}</select>
               </label>`;

        const wrap = document.createElement('div');
        wrap.className = 'table-controls';
        wrap.innerHTML = statsModeHtml + chargeableHtml + expiringHtml + recentsHtml + refreshHtml + columnsHtml + freezeHtml + zoomHtml + resetHtml;
        tools.insertBefore(wrap, tools.firstChild);

        initColumnsMenu(document.getElementById('columns-btn'));
        wrap.querySelectorAll('select').forEach(enhanceSelect);

        document.getElementById('zoom-select').addEventListener('change', (e) => {
            tableZoom = Number(e.target.value) || 100;
            try { localStorage.setItem(ZOOM_KEY, String(tableZoom)); } catch (_) { /* ignore */ }
            applyTableZoom();
        });

        const chBtn = document.getElementById('chargeable-btn');
        if (chBtn) chBtn.addEventListener('click', () => {
            chargeableOnly = !chargeableOnly;
            chBtn.classList.toggle('active', chargeableOnly);
            chBtn.setAttribute('aria-pressed', chargeableOnly ? 'true' : 'false');
            currentPage = 1;
            loadData();
        });
        const expBtn = document.getElementById('expiring-btn');
        if (expBtn) expBtn.addEventListener('click', () => {
            urgentOnly = !urgentOnly;
            expBtn.classList.toggle('active', urgentOnly);
            expBtn.setAttribute('aria-pressed', urgentOnly ? 'true' : 'false');
            currentPage = 1;
            loadData();
        });

        if (showRecents) {
            const rBtn = document.getElementById('recents-btn');
            rBtn.addEventListener('click', () => {
                recentByMe = !recentByMe;
                rBtn.classList.toggle('active', recentByMe);
                currentPage = 1;
                loadData();
            });
        }
        if (showRefresh) {
            document.getElementById('refresh-btn').addEventListener('click', () => doRefresh(true));
        }
        if (showFreeze) {
            document.getElementById('freeze-select').addEventListener('change', (e) => {
                frozenCount = Math.max(0, Number(e.target.value) || 0);
                saveLayout();
                applyFrozenColumns();
                updateLayoutControls();
            });
        }
        document.getElementById('reset-layout-btn').addEventListener('click', async () => {
            const confirmed = await confirmDialog({
                title: 'Are you sure you want to reset your columns?',
                message: 'Column order, frozen columns, widths and hidden columns will go back to their defaults.',
                confirmLabel: 'Reset columns',
            });
            if (!confirmed) return;
            columnOrder = DEFAULT_ORDER.slice();
            frozenCount = 0;
            columnWidths = {};
            hiddenSet = new Set(DEFAULT_HIDDEN);
            saveLayout();
            const sel = document.getElementById('freeze-select');
            if (sel) { sel.value = '0'; syncCustomSelect(sel); }
            applyColumnWidths();
            renderHead();
            renderRows(currentRows);
            updateLayoutControls();
            showToast('success', 'Column layout reset.');
        });
        updateLayoutControls(); // reflect a saved (already-modified) layout on load
    })();

    // ---- Chargebook status tabs ----
    (function injectStatusTabs() {
        if (VIEW !== 'inbox') return;
        const header = document.querySelector('.data-card-header');
        if (!header) return;
        const bar = document.createElement('div');
        bar.className = 'category-tabs';
        bar.setAttribute('role', 'tablist');
        bar.setAttribute('aria-label', 'Status');
        bar.innerHTML = STATUS_TABS.map((t) => `
            <button type="button" class="category-tab${t.key === statusTab ? ' active' : ''}" data-cat="${escapeHtml(t.key)}" role="tab" aria-selected="${t.key === statusTab}"${t.key === 'Other' ? ' hidden' : ''}>
                <span class="category-tab-label">${escapeHtml(t.label)}</span>
                <span class="category-tab-count" data-cat-count="${escapeHtml(t.key)}" hidden></span>
            </button>`).join('');
        header.insertAdjacentElement('afterend', bar);
        bar.addEventListener('click', (e) => {
            const btn = e.target.closest('.category-tab');
            if (btn) setStatusTab(btn.dataset.cat);
        });
    })();

    // ---- Drag to reorder columns (persisted per user) ----
    let dragColKey = null;
    function cleanupColDrag() {
        dragColKey = null;
        theadRow.querySelectorAll('.col-dragging, .col-drop-target')
            .forEach((el) => el.classList.remove('col-dragging', 'col-drop-target'));
    }
    theadRow.addEventListener('dragstart', (e) => {
        // Grabbing the resize grip must not start a reorder drag.
        if (e.target.closest('.col-resize') || resizeCtx) { e.preventDefault(); return; }
        const th = e.target.closest('th[data-col-key]');
        if (!th) return;
        dragColKey = th.dataset.colKey;
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', dragColKey); } catch (_) { /* IE */ }
        th.classList.add('col-dragging');
    });
    theadRow.addEventListener('dragover', (e) => {
        const th = e.target.closest('th[data-col-key]');
        if (!th || !dragColKey) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        theadRow.querySelectorAll('.col-drop-target').forEach((el) => el.classList.remove('col-drop-target'));
        if (th.dataset.colKey !== dragColKey) th.classList.add('col-drop-target');
    });
    theadRow.addEventListener('drop', (e) => {
        const th = e.target.closest('th[data-col-key]');
        if (!th || !dragColKey) { cleanupColDrag(); return; }
        e.preventDefault();
        const targetKey = th.dataset.colKey;
        if (targetKey && targetKey !== dragColKey) {
            const from = columnOrder.indexOf(dragColKey);
            const to = columnOrder.indexOf(targetKey);
            if (from !== -1 && to !== -1) {
                columnOrder.splice(from, 1);
                columnOrder.splice(to, 0, dragColKey);
                saveLayout();
                renderHead();
                renderRows(currentRows);
                updateLayoutControls();
            }
        }
        cleanupColDrag();
    });
    theadRow.addEventListener('dragend', cleanupColDrag);

    // ---- Drag the right edge of a column to resize it (persisted per user) ----
    let resizeCtx = null;
    const RESIZE_MIN = 60;
    const RESIZE_MAX = 900;
    theadRow.addEventListener('mousedown', (e) => {
        const grip = e.target.closest('.col-resize');
        if (!grip) return;
        e.preventDefault();
        e.stopPropagation();
        const th = grip.closest('th');
        // Widths are stored unzoomed; screen-px measurements are divided by zoom.
        const z = tableZoom / 100;
        resizeCtx = { key: grip.dataset.colKey, startX: e.clientX, startWidth: th.getBoundingClientRect().width / z, zoom: z };
        document.body.classList.add('col-resizing');
    });
    document.addEventListener('mousemove', (e) => {
        if (!resizeCtx) return;
        const w = Math.max(RESIZE_MIN, Math.min(RESIZE_MAX, Math.round(resizeCtx.startWidth + (e.clientX - resizeCtx.startX) / resizeCtx.zoom)));
        columnWidths[resizeCtx.key] = w;
        applyColumnWidths();
    });
    document.addEventListener('mouseup', () => {
        if (!resizeCtx) return;
        resizeCtx = null;
        document.body.classList.remove('col-resizing');
        saveLayout();
        applyFrozenColumns(); // widths changed → recompute sticky offsets
        updateLayoutControls();
    });
    // Double-click the grip to auto-fit (clear the fixed width for that column).
    theadRow.addEventListener('dblclick', (e) => {
        const grip = e.target.closest('.col-resize');
        if (!grip) return;
        e.preventDefault();
        e.stopPropagation();
        if (columnWidths[grip.dataset.colKey] == null) return;
        delete columnWidths[grip.dataset.colKey];
        applyColumnWidths();
        saveLayout();
        applyFrozenColumns();
        updateLayoutControls();
    });

    // ---- Manual + auto refresh (inbox / unassigned) ----
    let refreshing = false;
    function setRefreshUi(on) {
        const btn = document.getElementById('refresh-btn');
        if (!btn) return;
        btn.classList.toggle('spinning', on);
        btn.disabled = on;
    }
    async function doRefresh() {
        if (refreshing) return;
        refreshing = true;
        setRefreshUi(true);
        try { await Promise.all([loadData({ silent: true }), loadStats()]); }
        finally { refreshing = false; setRefreshUi(false); }
    }
    // Skip auto-refresh while the user is mid-interaction (editing, a modal /
    // popover is open, or a selection is in progress) so nothing is disrupted.
    function isEditingBusy() {
        if (editCtx) return true;
        if (detailsBackdrop && !detailsBackdrop.hidden) return true;
        if (popoverEl && !popoverEl.hidden) return true;
        if (selectedIds.size > 0) return true;
        if (document.querySelector('.reissued-backdrop:not([hidden]), .erec-backdrop:not([hidden]), .cc-backdrop:not([hidden])')) return true;
        return false;
    }
    let autoRefreshTimer = null;
    function startAutoRefresh() {
        if (!REFRESH_VIEWS.includes(VIEW)) return;
        if (autoRefreshTimer) clearInterval(autoRefreshTimer);
        autoRefreshTimer = setInterval(() => {
            if (document.hidden) return;
            if (isEditingBusy()) return;
            if (showAll) return; // don't collapse a lazily-loaded "show all" list
            doRefresh();
        }, 10000);
    }
    window.addEventListener('resize', () => applyFrozenColumns());

    // ---- Fit the table scroll area to the viewport (#3 sticky header, #4 the
    // horizontal scrollbar is always reachable near the bottom of the screen). ----
    // The wrap scrolls internally on both axes, so its bottom edge (with the
    // h-scrollbar) stays on screen and the sticky <thead> sticks within it.
    const tableWrapEl = document.getElementById('data-table-wrap');
    let fitRaf = null;
    function fitTableHeight() {
        if (!tableWrapEl) return;
        const top = Math.max(12, tableWrapEl.getBoundingClientRect().top);
        const reserve = 84; // pagination + breathing room below the table
        tableWrapEl.style.maxHeight = `${Math.max(240, window.innerHeight - top - reserve)}px`;
    }
    function scheduleFit() {
        if (fitRaf) return;
        fitRaf = requestAnimationFrame(() => { fitRaf = null; fitTableHeight(); });
    }
    // Re-fit every frame for ~0.5s so the table grows/shrinks in lock-step with
    // the stats collapse/expand animation (no gap opens at the bottom).
    function fitDuringAnim() {
        let frames = 0;
        const step = () => { fitTableHeight(); if (++frames < 32) requestAnimationFrame(step); };
        requestAnimationFrame(step);
    }
    window.addEventListener('resize', scheduleFit);
    const mainScroller = document.querySelector('.main-content');
    if (mainScroller) mainScroller.addEventListener('scroll', scheduleFit, { passive: true });

    // ---- Collapse the stats as the user scrolls into the table, restore at top.
    // The table scrolls internally, so we animate the stats out to give the rows
    // (and the sticky toolbar/header) more room, and bring them back at the top.
    const statsSection = document.querySelector('.stats-section');
    let statsCollapsed = false;
    let pendingExpandEnd = null;
    function setStatsCollapsed(collapse) {
        if (!statsSection || collapse === statsCollapsed) return;
        statsCollapsed = collapse;
        // Drop a still-pending expand cleanup — if it fired after a collapse it
        // would clear the 0px max-height and leave the stats stuck open.
        if (pendingExpandEnd) {
            statsSection.removeEventListener('transitionend', pendingExpandEnd);
            pendingExpandEnd = null;
        }
        if (collapse) {
            statsSection.style.maxHeight = `${statsSection.scrollHeight}px`;
            void statsSection.offsetHeight; // reflow so the height→0 transition runs
            statsSection.classList.add('stats-collapsed');
            statsSection.style.maxHeight = '0px';
        } else {
            statsSection.classList.remove('stats-collapsed');
            statsSection.style.maxHeight = `${statsSection.scrollHeight}px`;
            const onEnd = (e) => {
                if (e.propertyName !== 'max-height') return;
                statsSection.style.maxHeight = ''; // back to natural height
                statsSection.removeEventListener('transitionend', onEnd);
                pendingExpandEnd = null;
            };
            pendingExpandEnd = onEnd;
            statsSection.addEventListener('transitionend', onEnd);
        }
        fitDuringAnim();
    }

    // ---- Stats header mode: 'auto' (collapse on scroll), 'hide', 'show'.
    // Manual override for when auto-hide misbehaves. Saved per user.
    const STATS_MODE_KEY = `comms_stats_mode_${USER_ID}`;
    const STATS_MODES = ['auto', 'hide', 'show'];
    const STATS_MODE_LABELS = { auto: 'Stats: Auto', hide: 'Stats: Hidden', show: 'Stats: Shown' };
    const STATS_MODE_TITLES = {
        auto: 'Stats hide automatically on scroll — click to always hide',
        hide: 'Stats always hidden — click to always show',
        show: 'Stats always shown — click for auto hide',
    };
    let statsMode = 'auto';
    try {
        const saved = localStorage.getItem(STATS_MODE_KEY);
        if (STATS_MODES.includes(saved)) statsMode = saved;
    } catch (_) { /* storage unavailable — default to auto */ }

    const statsModeBtn = document.getElementById('stats-mode-btn');
    function applyStatsMode() {
        if (statsModeBtn) {
            statsModeBtn.querySelector('.stats-mode-label').textContent = STATS_MODE_LABELS[statsMode];
            statsModeBtn.title = STATS_MODE_TITLES[statsMode];
            statsModeBtn.classList.toggle('active', statsMode !== 'auto');
        }
        if (statsMode === 'hide') setStatsCollapsed(true);
        else if (statsMode === 'show') setStatsCollapsed(false);
        else setStatsCollapsed(!!tableWrapEl && tableWrapEl.scrollTop > 24);
    }
    if (statsModeBtn) {
        statsModeBtn.addEventListener('click', () => {
            statsMode = STATS_MODES[(STATS_MODES.indexOf(statsMode) + 1) % STATS_MODES.length];
            try { localStorage.setItem(STATS_MODE_KEY, statsMode); } catch (_) { /* ignore */ }
            applyStatsMode();
        });
    }
    applyStatsMode();

    if (tableWrapEl) {
        // Collapsing grows the table by the stats' height. If the (e.g. filtered)
        // list would then fit without scrolling, the browser clamps scrollTop to
        // ~0, which re-expands the stats — a loop that made the table jump back
        // to the top. So only collapse when there's room to stay scrolled, and
        // ignore the scroll events the collapse/expand animation itself causes.
        let statsAnimUntil = 0;
        tableWrapEl.addEventListener('scroll', () => {
            if (statsMode !== 'auto' || !statsSection) return;
            if (Date.now() < statsAnimUntil) return;
            const st = tableWrapEl.scrollTop;
            // Hysteresis so it doesn't flicker right at the threshold.
            if (!statsCollapsed && st > 24) {
                const spare = tableWrapEl.scrollHeight - tableWrapEl.clientHeight;
                if (spare <= statsSection.offsetHeight + 48) return;
                statsAnimUntil = Date.now() + 550;
                setStatsCollapsed(true);
            } else if (statsCollapsed && st < 6) {
                statsAnimUntil = Date.now() + 550;
                setStatsCollapsed(false);
            }
        }, { passive: true });
    }

    async function downloadTemplate(path, filename, ids, columns) {
        try {
            const body = { ids: ids || [] };
            if (Array.isArray(columns)) body.columns = columns;
            const res = await fetch(path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error('Download failed');
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename; document.body.appendChild(a); a.click();
            a.remove(); URL.revokeObjectURL(url);
        } catch (e) { showToast('error', 'Could not download the template.'); }
    }

    // ============================================================
    //      General "Bulk Update" — edit any field via spreadsheet
    // ============================================================
    function createUploadModal(cfg) {
        const modal = document.createElement('div');
        modal.className = 'reissued-backdrop';
        modal.hidden = true;

        // Optional "columns to update" picker (default: only the key selected).
        const colsHtml = cfg.pickColumns ? `
                <div class="col-pick" data-colpick>
                    <div class="col-pick-head">
                        <span>Columns to update</span>
                        <button type="button" class="col-pick-toggle" data-cols-toggle>Select all</button>
                    </div>
                    <div class="col-pick-list">${TEMPLATE_COLUMNS.map((c) => c.key
                        ? `<label class="col-pick-item is-key"><input type="checkbox" class="bulk-col-check" value="${escapeHtml(c.header)}" checked disabled><span>${escapeHtml(c.label)} <em>(match key)</em></span></label>`
                        : `<label class="col-pick-item"><input type="checkbox" class="bulk-col-check" value="${escapeHtml(c.header)}"><span>${escapeHtml(c.label)}</span></label>`
                    ).join('')}</div>
                </div>` : '';

        modal.innerHTML = `
            <div class="reissued-modal" role="dialog" aria-modal="true">
                <button class="reissued-close" aria-label="Close">&times;</button>
                <h2 class="reissued-title">${escapeHtml(cfg.title)}</h2>
                <p class="reissued-sub">${cfg.sub}</p>
                ${colsHtml}
                <a class="reissued-template-link" data-template href="#">
                    <svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.5 11v1.5A1.5 1.5 0 0 0 4 14h8a1.5 1.5 0 0 0 1.5-1.5V11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
                    <span data-template-label>Download blank template</span>
                </a>
                <label class="reissued-drop">
                    <input type="file" data-file accept=".xlsx,.xls,.csv" hidden>
                    <span data-file-label>Choose a file or drop it here</span>
                </label>
                <div class="reissued-result" data-result hidden></div>
                <div class="reissued-actions">
                    <button class="btn btn-ghost" data-cancel type="button">Close</button>
                    <button class="filter-apply-btn" data-submit type="button" disabled>Upload &amp; update</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        const q = (s) => modal.querySelector(s);
        let file = null;

        function selectedColumns() {
            return Array.from(modal.querySelectorAll('.bulk-col-check:not(:disabled)'))
                .filter((b) => b.checked).map((b) => b.value);
        }

        function open() {
            file = null;
            q('[data-file]').value = '';
            q('[data-file-label]').textContent = 'Choose a file or drop it here';
            q('[data-submit]').disabled = true;
            const r = q('[data-result]'); r.hidden = true; r.innerHTML = '';
            const n = selectedIds.size;
            q('[data-template-label]').textContent = n > 0
                ? `Download template prefilled with ${n} selected`
                : 'Download blank template';
            modal.hidden = false;
        }
        function close() { modal.hidden = true; }

        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.closest('.reissued-close, [data-cancel]')) { close(); return; }
            // Toggle-all for the column picker.
            const toggle = e.target.closest('[data-cols-toggle]');
            if (toggle) {
                const boxes = Array.from(modal.querySelectorAll('.bulk-col-check:not(:disabled)'));
                const anyChecked = boxes.some((b) => b.checked);
                boxes.forEach((b) => { b.checked = !anyChecked; });
                toggle.textContent = anyChecked ? 'Select all' : 'Deselect all';
                return;
            }
            if (e.target.closest('.col-pick-list')) return; // checkbox clicks
            if (e.target.closest('[data-template]')) {
                e.preventDefault();
                let columns;
                if (cfg.pickColumns) {
                    columns = selectedColumns();
                    if (columns.length === 0) {
                        showToast('error', 'Pick at least one column to update.');
                        return;
                    }
                }
                const ids = Array.from(selectedIds);
                downloadTemplate(cfg.template, `${cfg.fileBase}-${ids.length ? 'prefilled' : 'template'}.xlsx`, ids, columns);
            }
        });
        q('[data-file]').addEventListener('change', (e) => {
            file = e.target.files[0] || null;
            q('[data-file-label]').textContent = file ? file.name : 'Choose a file or drop it here';
            q('[data-submit]').disabled = !file;
        });
        q('[data-submit]').addEventListener('click', async () => {
            if (!file) return;
            const btn = q('[data-submit]');
            btn.disabled = true; btn.innerHTML = '<span class="btn-mini-spinner"></span>Updating…';
            try {
                const form = new FormData(); form.append('file', file);
                const res = await fetch(cfg.upload, { method: 'POST', headers: authHeaders(), body: form });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Update failed');
                const r = q('[data-result]'); r.hidden = false;
                const missingHtml = uploadResultNotesHtml(data);
                r.innerHTML = `<div class="reissued-ok">Updated <strong>${data.updated}</strong> of ${data.matched} matched.${missingHtml}</div>`;
                showToast('success', `Updated ${data.updated} ${cfg.noun}${data.updated === 1 ? '' : 's'}.`);
                selectedIds.clear(); updateSelectAllUi();
                loadData(); loadStats();
            } catch (e) {
                showToast('error', e.message || 'Could not process the file.');
            } finally {
                btn.disabled = false; btn.textContent = 'Upload & update';
            }
        });

        return { open };
    }

    const bulkModal = createUploadModal({
        title: 'Bulk Update',
        sub: 'Pick the columns you want to change, download a spreadsheet of the selected rows (prefilled), edit those columns, and re-upload. Only the chosen columns are included, so nothing else can be overwritten. Matched by <strong>Reservation ID</strong>. Blank cells never wipe data.',
        template: `${API_BASE}/templates/bulk`,
        upload: `${API_BASE}/bulk-file`,
        fileBase: 'bulk-update',
        noun: 'transaction',
        pickColumns: true,
    });

    // ============================================================
    //           Add a single reservation (manual create)
    // ============================================================
    const ADD_FORM_GROUPS = [
        { title: 'Transaction', fields: [
            { field: 'reservation_id', label: 'Reservation ID', type: 'text', required: true },
            { field: 'ota_id', label: 'OTA ID', type: 'text', required: true },
            { field: 'property_name', label: 'Property Name', type: 'text' },
            { field: 'ota', label: 'OTA', type: 'text' },
            { field: 'ota_posting_type', label: 'OTA Posting Type', type: 'text' },
            { field: 'portfolio', label: 'Portfolio', type: 'text' },
            { field: 'sub_portfolio', label: 'Sub Portfolio', type: 'text' },
            { field: 'descriptor', label: 'Descriptor', type: 'text' },
            { field: 'source', label: 'Source', type: 'text' },
        ] },
        { title: 'Card & amounts', fields: [
            { field: 'card_number', label: 'Card Number', type: 'text', required: true },
            { field: 'card_expiry', label: 'Expiry (MM/YYYY)', type: 'text', required: true },
            { field: 'cvv', label: 'CVV', type: 'text', required: true },
            { field: 'currency', label: 'Currency', type: 'text' },
            { field: 'amount_to_charge', label: 'Amount to Charge', type: 'number' },
            { field: 'safe_to_charge', label: 'Safe To Charge Now', type: 'number' },
            { field: 'booking_amount', label: 'Booking Amount', type: 'number' },
            { field: 'still_owed', label: 'Still Owed', type: 'number' },
            { field: 'vnp_final_amount', label: 'VNP Final Amount', type: 'number' },
        ] },
        { title: 'Stay', fields: [
            { field: 'guest_name', label: 'Guest name', type: 'text' },
            { field: 'hotel_confirmation_code', label: 'Hotel Confirmation Code', type: 'text' },
            { field: 'check_in', label: 'Check In', type: 'date' },
            { field: 'check_out', label: 'Check Out', type: 'date' },
            { field: 'charge_before', label: 'Charge Before', type: 'date' },
            { field: 'room_type', label: 'Room Type', type: 'text' },
        ] },
        { title: 'Charging', fields: [
            { field: 'status', label: 'Processing Status', type: 'status' },
            { field: 'assigned_to', label: 'Assignee', type: 'assignee' },
            { field: 'processor', label: 'Processor', type: 'processor' },
            { field: 'action_date', label: 'Status Date', type: 'date' },
            { field: 'notes', label: 'Notes', type: 'textarea' },
        ] },
        { title: 'Card analysis', fields: [
            { field: 'verdict', label: 'Verdict', type: 'text' },
            { field: 'card_status', label: 'Card / Charge Status', type: 'text' },
            { field: 'times_declined', label: 'Times Declined', type: 'number' },
            { field: 'recommended_action', label: 'Recommended Action', type: 'textarea' },
            { field: 'red_flags', label: 'Red Flags', type: 'textarea' },
            { field: 'vnp_remarks', label: 'VNP Remarks', type: 'textarea' },
        ] },
        { title: 'Address', fields: [
            { field: 'website', label: 'Website', type: 'text' },
            { field: 'hotel_street', label: 'Street', type: 'text' },
            { field: 'hotel_city', label: 'City', type: 'text' },
            { field: 'hotel_post_code', label: 'Post Code', type: 'text' },
            { field: 'hotel_country', label: 'Country', type: 'text' },
        ] },
    ];
    const REQUIRED_FORM_FIELDS = ['reservation_id', 'ota_id', 'card_number', 'card_expiry', 'cvv'];
    function addCustomFormFields(custom) {
        if (!custom.length || ADD_FORM_GROUPS.some((g) => g.custom)) return;
        const formType = (t) => (['number', 'integer', 'currency', 'percent'].includes(t) ? 'number' : (t === 'date' || t === 'datetime') ? 'date' : t === 'longtext' ? 'textarea' : 'text');
        ADD_FORM_GROUPS.push({ title: 'Custom fields', custom: true, fields: custom.map((m) => ({ field: m.field, label: m.label, type: formType(m.type) })) });
    }
    function processorOptions(current) {
        const names = processorList.map((p) => p.name);
        if (current && !names.includes(current)) names.unshift(current);
        return [{ value: '', label: 'None' }].concat(names.map((n) => ({ value: n, label: n })));
    }

    function createAddRecordModal() {
        const modal = document.createElement('div');
        modal.className = 'erec-backdrop';
        modal.hidden = true;
        document.body.appendChild(modal);

        // Custom styled dropdown. Reads its value from the button's data-value.
        // The menu is position:fixed so it never clips inside the scrollable form.
        function dropdownHtml(field, options, current) {
            const cur = options.find((o) => o.value === current) || options[0] || { value: '', label: 'Select…' };
            const items = options.map((o) => `<button type="button" class="erec-opt${o.value === cur.value ? ' active' : ''}" data-value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</button>`).join('');
            return `<div class="erec-select">
                <button type="button" class="erec-select-btn" data-field="${field}" data-dropdown data-value="${escapeHtml(cur.value)}">
                    <span class="erec-select-label">${escapeHtml(cur.label)}</span>
                    <svg class="erec-select-chev" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <div class="erec-select-menu" hidden>${items}</div>
            </div>`;
        }

        function fieldHtml(f) {
            const req = f.required ? ' <span class="erec-req">*</span>' : '';
            let control;
            if (f.type === 'status') {
                control = dropdownHtml('status', STATUS_OPTIONS.filter((st) => canSetStatus(st)).map((st) => ({ value: st, label: st })), 'Ready to Charge');
            } else if (f.type === 'processor') {
                control = dropdownHtml('processor', processorOptions(''), '');
            } else if (f.type === 'assignee') {
                if (!CAN_ASSIGN) return '';
                const opts = [{ value: '', label: 'Unassigned' }].concat((assignableUsers || []).map((u) => ({ value: u.id, label: `${u.name} (${ROLE_LABELS[u.role] || u.role || ''})` })));
                control = dropdownHtml('assigned_to', opts, '');
            } else if (f.type === 'number') {
                control = `<input class="erec-input" type="number" step="${f.field === 'amount' ? '0.01' : '1'}" data-field="${f.field}">`;
            } else if (f.type === 'date') {
                control = `<input class="erec-input erec-date" type="date" data-field="${f.field}">`;
            } else if (f.type === 'textarea') {
                control = `<textarea class="erec-input erec-textarea" rows="3" data-field="${f.field}"></textarea>`;
            } else {
                control = `<input class="erec-input" type="text" data-field="${f.field}">`;
            }
            return `<div class="erec-field${f.type === 'textarea' ? ' full' : ''}"><label class="erec-label">${escapeHtml(f.label)}${req}</label>${control}</div>`;
        }

        function render() {
            const groups = ADD_FORM_GROUPS.map((g) => `
                <div class="erec-group">
                    <div class="erec-group-title">${escapeHtml(g.title)}</div>
                    <div class="erec-grid">${g.fields.map(fieldHtml).join('')}</div>
                </div>`).join('');
            modal.innerHTML = `
                <div class="erec-modal" role="dialog" aria-modal="true">
                    <header class="erec-header">
                        <h2 class="erec-title">Add transaction</h2>
                        <button class="erec-close" type="button" aria-label="Close">&times;</button>
                    </header>
                    <div class="erec-body">${groups}</div>
                    <div class="erec-error" data-error hidden></div>
                    <footer class="erec-footer">
                        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                        <button class="btn btn-primary" type="button" data-save>Add transaction</button>
                    </footer>
                </div>`;
        }

        // ---- custom dropdown behaviour ----
        function closeMenus() {
            modal.querySelectorAll('.erec-select-menu').forEach((m) => { m.hidden = true; });
            modal.querySelectorAll('.erec-select-btn.open').forEach((b) => b.classList.remove('open'));
        }
        function toggleMenu(btn) {
            const menu = btn.parentElement.querySelector('.erec-select-menu');
            const wasOpen = !menu.hidden;
            closeMenus();
            if (wasOpen) return;
            menu.hidden = false;
            btn.classList.add('open');
            const r = btn.getBoundingClientRect();
            menu.style.width = `${r.width}px`;
            menu.style.left = `${r.left}px`;
            const mh = menu.offsetHeight;
            const below = window.innerHeight - r.bottom - 8;
            menu.style.top = (below >= mh || below >= 200) ? `${r.bottom + 4}px` : `${Math.max(8, r.top - mh - 4)}px`;
            const active = menu.querySelector('.erec-opt.active');
            if (active) active.scrollIntoView({ block: 'nearest' });
        }
        function pickOption(opt) {
            const menu = opt.closest('.erec-select-menu');
            const btn = menu.parentElement.querySelector('.erec-select-btn');
            btn.dataset.value = opt.dataset.value;
            btn.querySelector('.erec-select-label').textContent = opt.textContent;
            menu.querySelectorAll('.erec-opt').forEach((o) => o.classList.toggle('active', o === opt));
            closeMenus();
        }

        async function open() {
            await loadAssignableUsers();
            render();
            modal.hidden = false;
        }
        function close() { closeMenus(); modal.hidden = true; }

        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.closest('.erec-close, [data-cancel]')) { close(); return; }
            const opt = e.target.closest('.erec-opt');
            if (opt) { e.stopPropagation(); pickOption(opt); return; }
            const selBtn = e.target.closest('.erec-select-btn');
            if (selBtn) { e.stopPropagation(); toggleMenu(selBtn); return; }
            closeMenus(); // any other click inside the modal
            if (e.target.closest('[data-save]')) submit();
        });
        // Close menus when the form scrolls (fixed menus would otherwise detach).
        modal.addEventListener('scroll', () => closeMenus(), true);
        window.addEventListener('resize', () => { if (!modal.hidden) closeMenus(); });

        async function submit() {
            const data = {};
            modal.querySelectorAll('[data-field]').forEach((el) => {
                if (el.hasAttribute('data-dropdown')) data[el.dataset.field] = el.dataset.value || '';
                else if (el.type === 'checkbox') data[el.dataset.field] = el.checked;
                else data[el.dataset.field] = el.value;
            });
            const err = modal.querySelector('[data-error]');
            err.hidden = true;
            const missing = ADD_FORM_GROUPS.flatMap((g) => g.fields)
                .filter((f) => REQUIRED_FORM_FIELDS.includes(f.field) && !String(data[f.field] || '').trim())
                .map((f) => f.label);
            if (missing.length) {
                err.textContent = `Fill in ${missing.join(', ')} — a transaction can't be charged without them.`; err.hidden = false; return;
            }
            const saveBtn = modal.querySelector('[data-save]');
            saveBtn.disabled = true;
            const orig = saveBtn.textContent;
            saveBtn.innerHTML = '<span class="btn-mini-spinner"></span>Adding…';
            try {
                const res = await fetch(`${API_BASE}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...authHeaders() },
                    body: JSON.stringify({ data }),
                });
                if (res.status === 401) { window.location.replace('/login'); return; }
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error || 'Could not add the transaction');
                close();
                showToast('success', 'Transaction added.');
                loadData();
                loadStats();
            } catch (e) {
                err.textContent = e.message || 'Could not add the transaction.'; err.hidden = false;
            } finally {
                saveBtn.disabled = false; saveBtn.textContent = orig;
            }
        }

        return { open };
    }
    const addRecordModal = createAddRecordModal();

    // ============================================================
    //        Edit a single reservation (full record edit) — #6
    // ============================================================
    function createEditRecordModal() {
        const modal = document.createElement('div');
        modal.className = 'erec-backdrop';
        modal.hidden = true;
        document.body.appendChild(modal);

        let currentId = null;
        let values = {};

        function dropdownHtml(field, options, current) {
            const cur = options.find((o) => String(o.value) === String(current)) || options[0] || { value: '', label: 'Select…' };
            const items = options.map((o) => `<button type="button" class="erec-opt${String(o.value) === String(cur.value) ? ' active' : ''}" data-value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</button>`).join('');
            return `<div class="erec-select">
                <button type="button" class="erec-select-btn" data-field="${field}" data-dropdown data-value="${escapeHtml(cur.value)}">
                    <span class="erec-select-label">${escapeHtml(cur.label)}</span>
                    <svg class="erec-select-chev" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <div class="erec-select-menu" hidden>${items}</div>
            </div>`;
        }

        function fieldHtml(f) {
            const req = f.required ? ' <span class="erec-req">*</span>' : '';
            const v = values[f.field];
            let control;
            // Reservation ID is the match key — show it read-only when editing.
            if (f.field === 'reservation_id') {
                return `<div class="erec-field"><label class="erec-label">${escapeHtml(f.label)}</label><input class="erec-input" type="text" value="${v == null ? '' : escapeHtml(String(v))}" readonly disabled></div>`;
            }
            if (f.type === 'processor') {
                control = dropdownHtml('processor', processorOptions(v ? String(v) : ''), v == null ? '' : String(v));
            } else if (f.type === 'status') {
                // A current status the user can't set isn't listed; "Keep current
                // status" (sent as '') leaves it unchanged instead of silently
                // switching to the first option.
                const opts = STATUS_OPTIONS.filter((s) => canSetStatus(s)).map((s) => ({ value: s, label: s }));
                if (v && !canSetStatus(v)) opts.unshift({ value: '', label: 'Keep current status' });
                control = dropdownHtml('status', opts, v && canSetStatus(v) ? v : '');
            } else if (f.type === 'assignee') {
                if (!CAN_ASSIGN) return '';
                const opts = [{ value: '', label: 'Unassigned' }].concat((assignableUsers || []).map((u) => ({ value: u.id, label: `${u.name} (${ROLE_LABELS[u.role] || u.role || ''})` })));
                control = dropdownHtml('assigned_to', opts, v == null ? '' : String(v));
            } else if (f.type === 'number') {
                control = `<input class="erec-input" type="number" step="${f.field === 'amount' ? '0.01' : '1'}" data-field="${f.field}" value="${v == null ? '' : escapeHtml(String(v))}">`;
            } else if (f.type === 'date') {
                control = `<input class="erec-input erec-date" type="date" data-field="${f.field}" value="${toDateInputValue(v)}">`;
            } else if (f.field === 'card_expiry') {
                control = `<input class="erec-input" type="text" data-field="${f.field}" value="${v == null ? '' : escapeHtml(formatExpiryDisplay(v))}">`;
            } else if (f.type === 'textarea') {
                control = `<textarea class="erec-input erec-textarea" rows="3" data-field="${f.field}">${v == null ? '' : escapeHtml(String(v))}</textarea>`;
            } else {
                control = `<input class="erec-input" type="text" data-field="${f.field}" value="${v == null ? '' : escapeHtml(String(v))}">`;
            }
            return `<div class="erec-field${f.type === 'textarea' ? ' full' : ''}"><label class="erec-label">${escapeHtml(f.label)}${req}</label>${control}</div>`;
        }

        function render() {
            const groups = ADD_FORM_GROUPS.map((g) => `
                <div class="erec-group">
                    <div class="erec-group-title">${escapeHtml(g.title)}</div>
                    <div class="erec-grid">${g.fields.map(fieldHtml).join('')}</div>
                </div>`).join('');
            modal.innerHTML = `
                <div class="erec-modal" role="dialog" aria-modal="true">
                    <header class="erec-header">
                        <h2 class="erec-title">Edit transaction</h2>
                        <button class="erec-close" type="button" aria-label="Close">&times;</button>
                    </header>
                    <div class="erec-body">${groups}</div>
                    <div class="erec-error" data-error hidden></div>
                    <footer class="erec-footer">
                        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                        <button class="btn btn-primary" type="button" data-save>Save changes</button>
                    </footer>
                </div>`;
        }

        function closeMenus() {
            modal.querySelectorAll('.erec-select-menu').forEach((m) => { m.hidden = true; });
            modal.querySelectorAll('.erec-select-btn.open').forEach((b) => b.classList.remove('open'));
        }
        function toggleMenu(btn) {
            const menu = btn.parentElement.querySelector('.erec-select-menu');
            const wasOpen = !menu.hidden;
            closeMenus();
            if (wasOpen) return;
            menu.hidden = false;
            btn.classList.add('open');
            const r = btn.getBoundingClientRect();
            menu.style.width = `${r.width}px`;
            menu.style.left = `${r.left}px`;
            const mh = menu.offsetHeight;
            const below = window.innerHeight - r.bottom - 8;
            menu.style.top = (below >= mh || below >= 200) ? `${r.bottom + 4}px` : `${Math.max(8, r.top - mh - 4)}px`;
            const active = menu.querySelector('.erec-opt.active');
            if (active) active.scrollIntoView({ block: 'nearest' });
        }
        function pickOption(opt) {
            const menu = opt.closest('.erec-select-menu');
            const btn = menu.parentElement.querySelector('.erec-select-btn');
            btn.dataset.value = opt.dataset.value;
            btn.querySelector('.erec-select-label').textContent = opt.textContent;
            menu.querySelectorAll('.erec-opt').forEach((o) => o.classList.toggle('active', o === opt));
            closeMenus();
        }

        async function open(row) {
            await loadAssignableUsers();
            currentId = String(row._id);
            // Every field the form shows, plus the read-only Reservation ID.
            values = { reservation_id: row.reservation_id };
            ADD_FORM_GROUPS.forEach((g) => g.fields.forEach((f) => { values[f.field] = row[f.field]; }));
            render();
            modal.hidden = false;
        }
        function close() { closeMenus(); modal.hidden = true; }

        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.closest('.erec-close, [data-cancel]')) { close(); return; }
            const opt = e.target.closest('.erec-opt');
            if (opt) { e.stopPropagation(); pickOption(opt); return; }
            const selBtn = e.target.closest('.erec-select-btn');
            if (selBtn) { e.stopPropagation(); toggleMenu(selBtn); return; }
            closeMenus();
            if (e.target.closest('[data-save]')) submit();
        });
        modal.addEventListener('scroll', () => closeMenus(), true);
        window.addEventListener('resize', () => { if (!modal.hidden) closeMenus(); });

        async function submit() {
            const data = {};
            modal.querySelectorAll('[data-field]').forEach((el) => {
                if (el.hasAttribute('data-dropdown')) data[el.dataset.field] = el.dataset.value || '';
                else if (el.type === 'checkbox') data[el.dataset.field] = el.checked;
                else data[el.dataset.field] = el.value;
            });
            const err = modal.querySelector('[data-error]');
            err.hidden = true;
            const saveBtn = modal.querySelector('[data-save]');
            saveBtn.disabled = true;
            const orig = saveBtn.textContent;
            saveBtn.innerHTML = '<span class="btn-mini-spinner"></span>Saving…';
            try {
                const res = await fetch(`${API_BASE}/${currentId}/full`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', ...authHeaders() },
                    body: JSON.stringify({ updates: data }),
                });
                if (res.status === 401) { window.location.replace('/login'); return; }
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error || 'Could not save changes');
                close();
                showToast('success', 'Transaction updated.');
                loadData();
                loadStats();
            } catch (e) {
                err.textContent = e.message || 'Could not save changes.'; err.hidden = false;
            } finally {
                saveBtn.disabled = false; saveBtn.textContent = orig;
            }
        }

        return { open };
    }
    const editRecordModal = createEditRecordModal();

    // ============== Success / Declined → History ==============
    function archiveSelectionBody() {
        const ids = Array.from(selectedIds);
        return ids.length ? { ids } : { filters: filterState, search: searchQuery || undefined, sort: sortState ? [sortState] : [] };
    }

    async function archiveToHistory() {
        const ids = Array.from(selectedIds);
        const n = ids.length || totalRows;
        const declined = VIEW === 'declined';
        if (!n) { showToast('error', `Nothing in ${declined ? 'Declined' : 'Success'} to send.`); return; }
        const ok = await confirmDialog({
            title: declined
                ? (ids.length ? `Export ${n} selected and archive?` : `Export all ${n} shown and archive?`)
                : (ids.length ? `Export ${n} selected and send to History?` : `Export all ${n} shown and send to History?`),
            message: declined
                ? 'You get the export file now; the transactions then leave Declined and move to History (the archive).'
                : 'You get the export file now; the transactions then leave Success and move to History (the archive). They no longer block re-uploads of the same Reservation ID.',
            confirmLabel: declined ? 'Export & archive' : 'Export & send',
        });
        if (!ok) return;
        const btn = document.getElementById('archive-btn');
        const orig = btn ? btn.innerHTML : '';
        if (btn) { btn.disabled = true; btn.innerHTML = '<span class="btn-mini-spinner"></span>Exporting…'; }
        try {
            const body = { ...archiveSelectionBody(), view: declined ? 'declined' : 'success' };
            const res = await fetch(`${API_BASE}/archive`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Export failed'); }
            const blob = await res.blob();
            const name = decodeURIComponent(res.headers.get('X-Export-Filename') || `${declined ? 'declined' : 'success'}-export-${new Date().toISOString().slice(0, 10)}.xlsx`);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const count = Number(res.headers.get('X-Archived-Count')) || n;
            showToast('success', `Exported ${name} — ${count} transaction${count === 1 ? '' : 's'} sent to History.`);
            selectedIds.clear();
            updateSelectAllUi();
            loadData();
            loadStats();
        } catch (e) {
            showToast('error', e.message || 'Could not export.');
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = orig; }
        }
    }

    // ============== Declined → Comms Utility → History ==============
    async function sendToComms() {
        const ids = Array.from(selectedIds);
        const n = ids.length || totalRows;
        if (!n) { showToast('error', 'Nothing in Declined to send.'); return; }
        const status = await fetch(`${API_BASE}/comms-status`).then((r) => r.json()).catch(() => ({}));
        if (!status.configured) {
            showToast('error', 'Comms Utility is not connected yet — set COMMS_UTILITY_URL and COMMS_JWT_COMMUNICATION_SECRET on the server.');
            return;
        }
        const ok = await confirmDialog({
            title: ids.length ? `Send ${n} selected to Comms Utility?` : `Send all ${n} shown to Comms Utility?`,
            message: 'They arrive in Comms Utility as a new batch ("Sent from Charge Central" + date and time). Once Comms confirms, they leave Declined and move to History. If Comms is unreachable nothing changes.',
            confirmLabel: 'Send & archive',
        });
        if (!ok) return;
        const btn = document.getElementById('comms-btn');
        if (btn) btn.disabled = true;
        const modal = commsProgressModal(n);
        try {
            const res = await fetch(`${API_BASE}/send-to-comms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(archiveSelectionBody()) });
            let job = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(job.error || job.message || 'Could not send to Comms Utility.');
            modal.update(job);
            while (job.status === 'running') {
                await new Promise((r) => setTimeout(r, 450));
                const pr = await fetch(`${API_BASE}/send-to-comms/${encodeURIComponent(job.id)}`);
                const next = await pr.json().catch(() => ({}));
                if (!pr.ok) throw new Error(next.error || 'Lost track of the send — check History and Comms Utility.');
                job = next;
                modal.update(job);
            }
            if (job.status === 'done') {
                selectedIds.clear();
                updateSelectAllUi();
                loadData();
                loadStats();
                refreshNavBadges();
            }
        } catch (e) {
            modal.fail(e.message || 'Could not send to Comms Utility.');
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    // Progress + details for "Send to Comms & archive".
    function commsProgressModal(count) {
        const backdrop = document.createElement('div');
        backdrop.className = 'confirm-backdrop comms-progress-backdrop';
        backdrop.innerHTML = `
            <div class="confirm-modal comms-progress" role="dialog" aria-modal="true" aria-labelledby="cp-title">
                <div class="cp-head">
                    <span class="cp-icon" data-cp-icon><span class="btn-mini-spinner"></span></span>
                    <div>
                        <h2 class="confirm-title" id="cp-title" data-cp-title>Sending to Comms Utility…</h2>
                        <p class="confirm-message" data-cp-sub>${count} declined transaction${count === 1 ? '' : 's'}</p>
                    </div>
                </div>
                <div class="cp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="cp-fill" data-cp-fill></div></div>
                <div class="cp-pct"><span data-cp-pct>0%</span><span data-cp-time></span></div>
                <ol class="cp-steps" data-cp-steps></ol>
                <dl class="cp-details" data-cp-details hidden></dl>
                <p class="cp-error" data-cp-error hidden></p>
                <div class="confirm-actions"><button type="button" class="btn btn-primary" data-cp-close disabled>Working…</button></div>
            </div>`;
        document.body.appendChild(backdrop);
        const $ = (s) => backdrop.querySelector(s);
        let finished = false;
        const close = () => { if (finished) { backdrop.remove(); document.removeEventListener('keydown', onKey, true); } };
        function onKey(e) { if (e.key === 'Escape' && finished) { e.preventDefault(); close(); } }
        document.addEventListener('keydown', onKey, true);
        $('[data-cp-close]').addEventListener('click', close);
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
        const done = (label) => { finished = true; const b = $('[data-cp-close]'); b.disabled = false; b.textContent = label; b.focus(); };
        const stepIcon = { done: '✓', active: '', failed: '✕', pending: '' };
        const detail = (k, v) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd>`;
        return {
            update(job) {
                const pct = Math.max(0, Math.min(100, job.percent || 0));
                $('[data-cp-fill]').style.width = `${pct}%`;
                $('.cp-bar').setAttribute('aria-valuenow', String(pct));
                $('[data-cp-pct]').textContent = `${pct}%`;
                $('[data-cp-time]').textContent = job.elapsed_ms ? `${(job.elapsed_ms / 1000).toFixed(1)}s` : '';
                $('[data-cp-steps]').innerHTML = (job.steps || []).map((s) => {
                    let label = s.label;
                    if (s.key === 'collect' && job.total) label = `${label} (${job.total})`;
                    if (s.key === 'archive' && s.state === 'active' && job.total) label = `${label} · ${job.archived_done}/${job.total}`;
                    return `<li class="cp-step is-${s.state}"><span class="cp-dot">${s.state === 'active' ? '<span class="btn-mini-spinner"></span>' : stepIcon[s.state]}</span>${escapeHtml(label)}</li>`;
                }).join('');
                if (job.status === 'done' && job.result) {
                    const r = job.result;
                    $('[data-cp-icon]').innerHTML = '✓';
                    $('[data-cp-icon]').classList.add('is-done');
                    $('[data-cp-title]').textContent = 'Sent to Comms Utility';
                    $('[data-cp-sub]').textContent = 'The transactions left Declined and are now in History.';
                    const d = $('[data-cp-details]');
                    d.innerHTML = detail('Comms batch', r.batch_name)
                        + detail('Sent', r.sent)
                        + (r.created != null ? detail('Created in Comms', r.created) : '')
                        + (r.duplicates ? detail('Already in Comms', r.duplicates) : '')
                        + detail('Moved to History', r.archived);
                    d.hidden = false;
                    done('Done');
                } else if (job.status === 'failed') {
                    this.fail(job.error);
                }
            },
            fail(message) {
                $('[data-cp-icon]').innerHTML = '✕';
                $('[data-cp-icon]').classList.add('is-failed');
                $('[data-cp-title]').textContent = 'Not sent';
                $('[data-cp-sub]').textContent = 'Nothing was archived — the transactions are still in Declined.';
                const err = $('[data-cp-error]');
                err.textContent = message;
                err.hidden = false;
                done('Close');
            },
        };
    }

    // ============== Public hooks (used by /charging/charging.js) ==============
    const selectionListeners = [];
    const origUpdateExport = updateExportSelectedState;
    window.ChargeTable = {
        view: VIEW,
        isAdmin: IS_ADMIN,
        userId: USER_ID,
        selectedIds: () => Array.from(selectedIds),
        selectedRows: () => currentRows.filter((r) => selectedIds.has(String(r._id))),
        clearSelection: () => {
            selectedIds.clear();
            document.querySelectorAll('.row-check').forEach((cb) => { cb.checked = false; const tr = cb.closest('tr'); if (tr) tr.classList.remove('row-selected'); });
            updateSelectAllUi();
        },
        reload: () => { loadData(); loadStats(); refreshNavBadges(); },
        onSelectionChange: (fn) => selectionListeners.push(fn),
        bulkExtraSlot: () => bulkBar.querySelector('[data-bulk-extra]'),
        toolbarSlot: () => document.querySelector('.toolbar-extra'),
        statusTab: () => statusTab,
        processors: () => processorList.slice(),
        showToast,
        confirmDialog,
        enhanceSelect,
        escapeHtml,
        formatAmount,
        formatDate,
        copyToClipboard,
    };
    // Tell listeners whenever the selection changes.
    updateExportSelectedState = function updateExportSelectedStateWithHooks() {
        origUpdateExport();
        selectionListeners.forEach((fn) => { try { fn(selectedIds.size); } catch (e) { console.error(e); } });
    };

    // ============== Init ==============
    applyTableZoom();
    renderHead();
    renderSkeleton(8);
    loadData();
    loadStats();
    // Custom statuses bring their own pill colours; processors bring theirs.
    Promise.all([loadStatusCatalogue(), loadProcessors()]).then(([hasCustom]) => {
        if ((hasCustom || processorList.length) && currentRows.length) renderRows(currentRows);
        document.dispatchEvent(new CustomEvent('chargetable:ready'));
    });
    loadTemplateColumns().then(() => {
        // Rebuild the export column checklist now the full list is known.
        const list = exportMenu && exportMenu.querySelector('.export-cols .col-pick-list');
        if (list) {
            list.innerHTML = TEMPLATE_COLUMNS.map((c) =>
                `<label class="col-pick-item"><input type="checkbox" class="export-col-check" value="${escapeHtml(c.header)}" checked><span>${escapeHtml(c.label)}</span></label>`
            ).join('');
        }
    });
    startAutoRefresh();
    fitTableHeight();
    // The stats block above the table loads async and changes the table's top
    // offset; re-fit shortly after so the height accounts for it.
    setTimeout(fitTableHeight, 400);
    window.addEventListener('load', fitTableHeight);
})();