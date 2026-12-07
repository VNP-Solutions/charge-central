(() => {
    const SIDEBAR_KEY = 'dashboard_sidebar_collapsed';

    const ALL = ['admin', 'member'];
    const ADMIN = ['admin'];

    const ROLE_LABELS = { admin: 'Admin', member: 'Member' };

    const NAV_SECTIONS = [
        { label: 'Overview', keys: ['dashboard'] },
        { label: 'Charging', keys: ['chargebook', 'backlog', 'transactions'] },
        { label: 'Results', keys: ['success', 'declined', 'history'] },
        { label: 'Processors', keys: ['processor-db'] },
        { label: 'Workspace', keys: ['batches', 'users', 'settings'] },
    ];

    const NAV_ITEMS = [
        {
            key: 'chargebook', label: 'Chargebook', href: '/chargebook', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/></svg>',
        },
        {
            key: 'backlog', label: 'Charging Backlog', href: '/backlog', roles: ADMIN,
            icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 14h3M8 17h6"/></svg>',
        },
        {
            key: 'transactions', label: 'Transactions', href: '/transactions', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/></svg>',
        },
        {
            key: 'success', label: 'Success', href: '/success', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>',
        },
        {
            key: 'declined', label: 'Declined', href: '/declined', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
        },
        {
            key: 'history', label: 'History', href: '/history', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/></svg>',
        },
        {
            key: 'processor-db', label: 'Processor DB', href: '/processor-db', roles: ALL,
            icon: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg>',
        },
        {
            key: 'dashboard', label: 'Dashboard', href: '/dashboard', roles: ADMIN,
            icon: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/></svg>',
        },
        {
            key: 'batches', label: 'Batches', href: '/batches', roles: ADMIN,
            icon: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
        },
        {
            key: 'users', label: 'Users', href: '/users', roles: ADMIN,
            icon: '<svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        },
        {
            key: 'settings', label: 'Settings', href: '/settings', roles: ADMIN,
            icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        },
    ];

    function currentRole() {
        return localStorage.getItem('auth_role') || sessionStorage.getItem('auth_role') || '';
    }

    // ===== Theme (light/dark) =====
    const SUN_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    const MOON_ICON = '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

    function currentTheme() {
        try { return localStorage.getItem('theme') === 'light' ? 'light' : 'dark'; }
        catch (e) { return 'dark'; }
    }
    function applyTheme(theme) {
        try { localStorage.setItem('theme', theme); } catch (e) { /* ignore */ }
        if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
        else document.documentElement.removeAttribute('data-theme');
        const icon = document.querySelector('[data-theme-icon]');
        const label = document.querySelector('[data-theme-label]');
        if (icon) icon.innerHTML = theme === 'light' ? MOON_ICON : SUN_ICON;
        if (label) label.textContent = theme === 'light' ? 'Dark mode' : 'Light mode';
    }
    function themeToggleHtml() {
        const light = currentTheme() === 'light';
        return `
            <button class="user-theme-toggle" data-theme-toggle type="button" title="Toggle light / dark" aria-label="Toggle light / dark mode">
                <span data-theme-icon>${light ? MOON_ICON : SUN_ICON}</span>
            </button>`;
    }

    // Which nav items should auto-fetch their count badge on init.
    // Each entry's `fetch` returns a Promise<number|null>.
    async function countView(view) {
        try {
            const res = await fetch('/api/charges/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ view, limit: 1 }),
            });
            if (!res.ok) return null;
            const data = await res.json();
            return typeof data.total === 'number' ? data.total : null;
        } catch (e) {
            return null;
        }
    }

    const BADGE_FETCHERS = {
        chargebook: () => countView('inbox'),
        backlog: () => (ADMIN.includes(currentRole()) ? countView('unassigned') : Promise.resolve(null)),
    };

    document.addEventListener('DOMContentLoaded', async () => {
        const mount = document.querySelector('[data-sidebar-mount]');
        if (!mount) return;
        const activeKey = mount.dataset.active || '';

        // Backfill role for sessions that predate role storage, so nav filters
        // correctly. Cheap and only runs when role is unknown.
        if (!currentRole()) {
            try {
                const res = await fetch('/api/auth/me');
                if (res.ok) {
                    const me = (await res.json()).data || {};
                    if (me.role) localStorage.setItem('auth_role', me.role);
                }
            } catch (e) { /* ignore */ }
        }

        mount.outerHTML = renderSidebar(activeKey);
        bind();
    });

    function renderSidebar(activeKey) {
        const role = currentRole();
        const visible = (item) => !role || !item.roles || item.roles.includes(role);
        const itemHtml = (item) => {
            const isActive = item.key === activeKey;
            return `
                <a href="${item.href}" class="nav-item${isActive ? ' active' : ''}" data-key="${item.key}" title="${item.label}">
                    <span class="nav-icon">${item.icon}</span>
                    <span class="nav-label">${item.label}</span>
                    <span class="nav-badge" data-badge hidden></span>
                </a>`;
        };
        const navHtml = NAV_SECTIONS.map((sec) => {
            const items = sec.keys.map((k) => NAV_ITEMS.find((i) => i.key === k)).filter((i) => i && visible(i));
            if (!items.length) return '';
            return `<div class="nav-section-label">${sec.label}</div>${items.map(itemHtml).join('')}`;
        }).join('');

        const { name, initial } = readUserDisplay();
        const roleLabel = ROLE_LABELS[currentRole()] || 'Signed in';

        return `
            <aside class="sidebar">
                <div class="sidebar-header">
                    <div class="sidebar-brand">
                        <img src="/assets/logo.svg" alt="VNP" class="sidebar-logo">
                        <div class="sidebar-mark">V</div>
                    </div>
                    <button class="sidebar-toggle" data-sidebar-toggle aria-label="Collapse sidebar">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M10 4L6 8L10 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                    <button class="sidebar-toggle-floating" data-sidebar-toggle aria-label="Expand sidebar">
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M6 4L10 8L6 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                </div>

                <nav class="sidebar-nav">
                    ${navHtml}
                </nav>

                <div class="sidebar-footer">
                    <div class="user-avatar">${initial}</div>
                    <div class="user-info">
                        <div class="user-name" data-user-name>${name}</div>
                        <div class="user-meta">${roleLabel}</div>
                    </div>
                    <button class="user-bell" data-notif-bell title="Notifications" aria-label="Notifications">
                        <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                        <span class="notif-badge" data-notif-badge hidden></span>
                    </button>
                    ${themeToggleHtml()}
                    <button class="user-logout" data-logout title="Log out" aria-label="Log out">
                        <svg viewBox="0 0 24 24"><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/><path d="M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8"/></svg>
                    </button>
                </div>
            </aside>`;
    }

    function setBadge(key, count) {
        const badge = document.querySelector(
            `.nav-item[data-key="${key}"] .nav-badge`
        );
        if (!badge) return;
        if (count == null || count <= 0) {
            badge.hidden = true;
            badge.textContent = '';
        } else {
            badge.hidden = false;
            badge.textContent = String(count);
        }
    }

    // Expose for pages to push counts after CRUD changes
    window.updateSidebarBadge = setBadge;

    function readUserDisplay() {
        const first =
            localStorage.getItem('auth_first_name') ||
            sessionStorage.getItem('auth_first_name') ||
            '';
        const last =
            localStorage.getItem('auth_last_name') ||
            sessionStorage.getItem('auth_last_name') ||
            '';

        const full = [first, last].filter(Boolean).join(' ').trim();
        const name = full || 'My Account';
        const initial = (first[0] || full[0] || 'A').toUpperCase();
        return { name, initial };
    }

    function bind() {
        const sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;

        // Restore persisted collapsed state without animating on first paint.
        const wasCollapsed = localStorage.getItem(SIDEBAR_KEY) === '1';
        if (wasCollapsed) {
            sidebar.classList.add('collapsed', 'no-transition');
            requestAnimationFrame(() => sidebar.classList.remove('no-transition'));
        }

        document.querySelectorAll('[data-sidebar-toggle]').forEach((btn) => {
            btn.addEventListener('click', () => {
                sidebar.classList.toggle('collapsed');
                localStorage.setItem(
                    SIDEBAR_KEY,
                    sidebar.classList.contains('collapsed') ? '1' : '0'
                );
            });
        });

        // Kick off badge fetchers
        Object.entries(BADGE_FETCHERS).forEach(async ([key, fetcher]) => {
            const count = await fetcher();
            if (count != null) setBadge(key, count);
        });

        const themeBtn = document.querySelector('[data-theme-toggle]');
        if (themeBtn) {
            themeBtn.addEventListener('click', () => {
                applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
            });
        }

        const logoutBtn = document.querySelector('[data-logout]');
        if (logoutBtn) {
            // The server has to clear the session: its cookies are HttpOnly.
            logoutBtn.addEventListener('click', () => {
                initNotificationsCleanup();
                if (window.Session) window.Session.signOut();
                else window.location.replace('/login');
            });
        }

        initNotifications();
    }

    // ============================================================
    //                     Notifications
    // ============================================================
    const NOTIF_ICON = '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
    let notifState = { items: [], unread: 0, unseen: 0 };
    let notifPanel = null;
    let notifPopout = null;
    let notifTimer = null;

    function escapeText(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[c]));
    }
    function relTime(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const secs = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
        if (secs < 60) return 'just now';
        const mins = Math.floor(secs / 60);
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        if (days < 30) return `${days}d ago`;
        return d.toLocaleDateString();
    }

    async function notifFetch(path, opts) {
        try {
            const res = await fetch(path, {
                ...opts,
                headers: { 'Content-Type': 'application/json', ...(opts && opts.headers) },
            });
            if (!res.ok) return null;
            return await res.json();
        } catch (e) { return null; }
    }

    function setNotifBadge(n) {
        const b = document.querySelector('[data-notif-badge]');
        if (!b) return;
        if (n > 0) { b.hidden = false; b.textContent = n > 99 ? '99+' : String(n); }
        else { b.hidden = true; b.textContent = ''; }
    }

    function ensureNotifDom() {
        if (notifPanel) return;
        notifPanel = document.createElement('div');
        notifPanel.className = 'notif-panel';
        notifPanel.hidden = true;
        document.body.appendChild(notifPanel);
        notifPopout = document.createElement('div');
        notifPopout.className = 'notif-popout-backdrop';
        notifPopout.hidden = true;
        document.body.appendChild(notifPopout);
    }

    // Title + destination per notification type.
    const NOTIF_TYPES = {
        assignment: { title: 'New assignment', href: '/chargebook' },
    };
    function notifType(n) {
        return NOTIF_TYPES[n.type] || NOTIF_TYPES.assignment;
    }

    function notifItemHtml(n) {
        const count = n.count || 1;
        let sub = count > 1
            ? `${count} transactions${n.hotel_name ? ` · starting with ${n.hotel_name}` : ''}`
            : ([n.reservation_id, n.hotel_name].filter(Boolean).join(' · ') || 'New transaction');
        if (n.note) sub += ` — “${n.note}”`;
        const by = n.by_name ? `by ${escapeText(n.by_name)}` : '';
        const when = n.created_at ? relTime(n.created_at) : '';
        const meta = [by, when].filter(Boolean).join(' · ');
        return `<button class="notif-item${n.read ? '' : ' unread'}" data-notif-id="${escapeText(n._id)}" data-notif-href="${notifType(n).href}">
            <span class="notif-dot"></span>
            <span class="notif-body">
                <span class="notif-item-title">${notifType(n).title}</span>
                <span class="notif-item-sub">${escapeText(sub)}</span>
                <span class="notif-item-meta">${meta}</span>
            </span>
        </button>`;
    }

    function renderPanel() {
        if (!notifPanel) return;
        const items = notifState.items || [];
        const list = items.length
            ? items.map(notifItemHtml).join('')
            : '<div class="notif-empty">You’re all caught up.</div>';
        const anyUnread = items.some((i) => !i.read);
        notifPanel.innerHTML = `
            <div class="notif-head">
                <span class="notif-title">Notifications</span>
                ${anyUnread ? '<button class="notif-mark" data-notif-markall>Mark all read</button>' : ''}
            </div>
            <div class="notif-list">${list}</div>`;
    }

    function positionPanel() {
        const bell = document.querySelector('[data-notif-bell]');
        const r = bell ? bell.getBoundingClientRect() : null;
        const width = 360;
        const margin = 12;
        let left = r ? r.left : margin;
        if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
        if (left < margin) left = margin;
        notifPanel.style.left = `${left}px`;
        const bottomAnchor = r ? window.innerHeight - r.top + 8 : 72;
        notifPanel.style.bottom = `${bottomAnchor}px`;
        notifPanel.style.maxHeight = `${Math.min(480, (r ? r.top : window.innerHeight) - 24)}px`;
    }

    function openPanel() {
        ensureNotifDom();
        renderPanel();
        notifPanel.hidden = false;
        positionPanel();
        // eslint-disable-next-line no-unused-expressions
        notifPanel.offsetHeight;
        notifPanel.classList.add('visible');
    }
    function closePanel() {
        if (!notifPanel) return;
        notifPanel.classList.remove('visible');
        setTimeout(() => { if (notifPanel && !notifPanel.classList.contains('visible')) notifPanel.hidden = true; }, 160);
    }

    function showPopout(unseenCount, unseenItems) {
        ensureNotifDom();
        const preview = (unseenItems || []).slice(0, 5)
            .map((n) => `<li>${escapeText((n.count || 1) > 1
                ? `${n.count} transactions from ${n.by_name || 'an admin'}`
                : ([n.reservation_id, n.hotel_name].filter(Boolean).join(' · ') || 'New transaction'))}</li>`)
            .join('');
        notifPopout.innerHTML = `
            <div class="notif-popout" role="dialog" aria-modal="true">
                <div class="notif-popout-icon">${NOTIF_ICON}</div>
                <h2 class="notif-popout-title">${unseenCount} new assignment${unseenCount === 1 ? '' : 's'}</h2>
                <p class="notif-popout-sub">New transactions landed in your Chargebook since your last visit.</p>
                ${preview ? `<ul class="notif-popout-list">${preview}</ul>` : ''}
                <div class="notif-popout-actions">
                    <button class="btn btn-ghost" data-notif-dismiss type="button">Dismiss</button>
                    <button class="btn btn-primary" data-notif-inbox type="button">Open my Chargebook</button>
                </div>
            </div>`;
        notifPopout.hidden = false;
        // eslint-disable-next-line no-unused-expressions
        notifPopout.offsetHeight;
        notifPopout.classList.add('visible');
    }
    function closePopout() {
        if (!notifPopout) return;
        notifPopout.classList.remove('visible');
        setTimeout(() => { if (notifPopout) notifPopout.hidden = true; }, 200);
    }

    async function markAllRead() {
        await notifFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify({}) });
        notifState.items = (notifState.items || []).map((n) => ({ ...n, read: true }));
        notifState.unread = 0;
        setNotifBadge(0);
        renderPanel();
    }
    async function markOneRead(id) {
        await notifFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify({ id }) });
        const it = (notifState.items || []).find((n) => String(n._id) === String(id));
        if (it && !it.read) { it.read = true; notifState.unread = Math.max(0, notifState.unread - 1); setNotifBadge(notifState.unread); }
    }

    async function refreshNotifications() {
        const data = await notifFetch('/api/notifications?limit=50');
        if (!data) return;
        notifState = data;
        setNotifBadge(data.unread);
        if (notifPanel && !notifPanel.hidden) renderPanel();
    }

    function initNotificationsCleanup() {
        if (notifTimer) { clearInterval(notifTimer); notifTimer = null; }
    }

    async function initNotifications() {
        const data = await notifFetch('/api/notifications?limit=50');
        if (!data) return;
        notifState = data;
        setNotifBadge(data.unread);

        // First-load popout for assignments the user hasn't been shown yet. Other
        // kinds (approvals) only show in the panel, but are marked seen too.
        if (data.unseen > 0) {
            const unseenItems = (data.items || []).filter((n) => !n.seen && (n.type || 'assignment') === 'assignment');
            if (unseenItems.length) showPopout(unseenItems.length, unseenItems);
            notifFetch('/api/notifications/seen', { method: 'POST', body: '{}' });
            notifState.items = (notifState.items || []).map((n) => ({ ...n, seen: true }));
            notifState.unseen = 0;
        }

        const bell = document.querySelector('[data-notif-bell]');
        if (bell) {
            bell.addEventListener('click', (e) => {
                e.stopPropagation();
                if (notifPanel && !notifPanel.hidden) closePanel();
                else openPanel();
            });
        }

        // Delegated clicks for panel + popout actions and outside-close.
        document.addEventListener('click', async (e) => {
            if (e.target.closest('[data-notif-dismiss]')) { closePopout(); return; }
            if (e.target.closest('[data-notif-inbox]')) { closePopout(); window.location.href = '/chargebook'; return; }
            if (notifPopout && !notifPopout.hidden && e.target === notifPopout) { closePopout(); return; }
            if (e.target.closest('[data-notif-markall]')) { await markAllRead(); return; }
            const item = e.target.closest('[data-notif-id]');
            if (item) { await markOneRead(item.dataset.notifId); window.location.href = item.dataset.notifHref || '/chargebook'; return; }
            if (notifPanel && !notifPanel.hidden && !notifPanel.contains(e.target) && !e.target.closest('[data-notif-bell]')) closePanel();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (notifPopout && !notifPopout.hidden) closePopout();
            else if (notifPanel && !notifPanel.hidden) closePanel();
        });

        // Poll so the badge stays current without a reload (no popout on poll).
        notifTimer = setInterval(refreshNotifications, 60000);
        window.addEventListener('beforeunload', initNotificationsCleanup);
    }
})();