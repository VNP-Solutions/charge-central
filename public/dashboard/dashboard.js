(() => {
    // Admin dashboard: backlog, outcomes, processors, the team.
    const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    const STATUS_COLORS = {
        'Ready to Charge': '#F5C518',
        'Sent to Processor': '#6FA8FF',
        Success: '#4CD295',
        Declined: '#FF6B6B',
        Failed: '#E0457B',
    };
    const STATUS_ORDER = ['Ready to Charge', 'Sent to Processor', 'Success', 'Declined', 'Failed'];
    const OK = '#4CD295';
    const BAD = '#FF6B6B';

    let period = 'month';
    let data = null;
    let processors = [];
    let chartDaily = null;
    let chartStatus = null;
    let seq = 0;

    const isLight = () => document.documentElement.getAttribute('data-theme') === 'light';
    const fore = () => (isLight() ? '#64748B' : 'rgba(255, 255, 255, 0.55)');
    const gridColor = () => (isLight() ? '#EDF1F6' : 'rgba(255, 255, 255, 0.045)');

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const int = (n) => Number(n || 0).toLocaleString();
    function money(v, cur) {
        const n = Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return cur ? `${esc(cur)} ${n}` : n;
    }
    function initials(name) {
        const p = String(name || '?').trim().split(/\s+/);
        return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
    }

    async function load() {
        const my = ++seq;
        document.getElementById('stats-grid').classList.add('fade');
        try {
            const [res, procRes] = await Promise.all([
                fetch(`/api/charges/analytics?period=${period}`),
                processors.length ? Promise.resolve(null) : fetch('/api/settings/processors?all=1'),
            ]);
            if (res.status === 403) { window.location.replace('/chargebook'); return; }
            if (!res.ok) throw new Error('analytics failed');
            const body = await res.json();
            if (procRes && procRes.ok) processors = (await procRes.json()).items || [];
            if (my !== seq) return;
            data = body;
            render();
        } catch (e) {
            console.error(e);
        } finally {
            if (my === seq) document.getElementById('stats-grid').classList.remove('fade');
        }
    }

    function render() {
        renderKpis();
        renderDaily();
        renderStatus();
        renderLeaderboard();
        renderProcessors();
        renderWorkload();
    }

    function renderKpis() {
        const s = data.by_status || {};
        const ready = s['Ready to Charge'] || 0;
        const assignedReady = Math.max(0, ready - (data.unassigned_ready || 0));
        const rate = data.success_rate == null ? null : Math.round(data.success_rate * 100);
        const deg = rate == null ? 0 : Math.round((rate / 100) * 360);
        const tone = rate == null ? 'none' : rate >= 85 ? 'good' : rate >= 60 ? 'ok' : 'low';
        const amt = data.amount || [];
        const card = (label, value, sub, cls) => `<div class="stat-card${cls ? ` ${cls}` : ''}"><div class="stat-label">${label}</div><div class="stat-value">${value}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}</div>`;
        document.getElementById('stats-grid').innerHTML = [
            card('Waiting in backlog', int(data.unassigned_ready), '<a href="/backlog">Unassigned · Ready to Charge</a>', data.unassigned_ready ? 'dash-attn' : ''),
            card('In Chargebooks', int(assignedReady), 'Assigned · Ready to Charge'),
            card('Sent to Processor', int(s['Sent to Processor']), 'Waiting for results to be uploaded'),
            card('Charged', int(data.success), amt.length ? `${money(amt[0].amount, amt[0].currency)}${amt.length > 1 ? ` + ${amt.length - 1} more` : ''}` : 'This period', 'stat-card-hero'),
            `<div class="stat-card stat-card-ota"><div class="stat-label">Success rate</div>
                <div class="rate-stat"><div class="rate-ring rate-${tone}" style="--deg:${deg}deg"><span>${rate == null ? '—' : `${rate}%`}</span></div>
                <div class="rate-text">${data.success + data.failed ? `<strong>${int(data.success)}</strong> of ${int(data.success + data.failed)} attempts` : 'No attempts yet'}${data.failed ? `<span class="rate-fail">${int(data.failed)} declined / failed</span>` : ''}</div></div></div>`,
        ].join('');
    }

    function renderDaily() {
        const el = document.getElementById('chart-daily');
        const empty = document.getElementById('chart-empty-daily');
        const daily = data.daily || [];
        const any = daily.some((d) => d.success || d.failed);
        document.getElementById('legend-daily').innerHTML = `
            <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:${OK}"></span>Success</span>
            <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:${BAD}"></span>Declined / failed</span>`;
        if (!any) {
            if (chartDaily) { chartDaily.destroy(); chartDaily = null; }
            el.innerHTML = '';
            empty.hidden = false;
            return;
        }
        empty.hidden = true;
        const options = {
            chart: {
                type: 'bar', stacked: true, height: 300, background: 'transparent', fontFamily: FONT,
                foreColor: fore(), toolbar: { show: false }, zoom: { enabled: false },
                animations: { enabled: true, easing: 'easeinout', speed: 700 },
            },
            theme: { mode: isLight() ? 'light' : 'dark' },
            series: [
                { name: 'Success', data: daily.map((d) => d.success) },
                { name: 'Declined / failed', data: daily.map((d) => d.failed) },
            ],
            colors: [OK, BAD],
            plotOptions: { bar: { columnWidth: daily.length > 60 ? '85%' : '55%', borderRadius: 4, borderRadiusApplication: 'end', borderRadiusWhenStacked: 'last' } },
            dataLabels: { enabled: false },
            legend: { show: false },
            grid: { borderColor: gridColor(), xaxis: { lines: { show: false } }, padding: { left: 8, right: 12 } },
            xaxis: {
                categories: daily.map((d) => d.date),
                type: 'category',
                labels: {
                    rotate: 0,
                    hideOverlappingLabels: true,
                    formatter: (v) => { const d = new Date(`${v}T00:00:00Z`); return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }); },
                },
                tickAmount: Math.min(daily.length, 12),
                axisBorder: { show: false },
                axisTicks: { show: false },
            },
            yaxis: { labels: { formatter: (v) => int(Math.round(v)) }, forceNiceScale: true },
            tooltip: { theme: isLight() ? 'light' : 'dark', shared: true, intersect: false },
        };
        if (chartDaily) chartDaily.destroy();
        el.innerHTML = '';
        chartDaily = new ApexCharts(el, options);
        chartDaily.render();
    }

    function renderStatus() {
        const el = document.getElementById('chart-status');
        const empty = document.getElementById('chart-empty-status');
        const s = data.by_status || {};
        const names = [...STATUS_ORDER.filter((n) => s[n]), ...Object.keys(s).filter((n) => !STATUS_ORDER.includes(n) && s[n])];
        const total = names.reduce((a, n) => a + s[n], 0);
        const center = document.getElementById('center-status');
        center.querySelector('.donut-center-value').textContent = int(total);
        const legend = document.getElementById('legend-status');
        if (!total) {
            if (chartStatus) { chartStatus.destroy(); chartStatus = null; }
            el.innerHTML = '';
            legend.innerHTML = '';
            empty.hidden = false;
            center.hidden = true;
            return;
        }
        empty.hidden = true;
        center.hidden = false;
        const colors = names.map((n) => STATUS_COLORS[n] || '#8A93A6');
        legend.innerHTML = names.map((n, i) => `<div class="donut-legend-item"><span class="donut-legend-swatch" style="background:${colors[i]}"></span><span class="donut-legend-label">${esc(n)}</span><span class="donut-legend-value">${int(s[n])}</span></div>`).join('');
        const options = {
            chart: { type: 'donut', height: 240, background: 'transparent', fontFamily: FONT, foreColor: fore(), animations: { enabled: true, speed: 700 } },
            theme: { mode: isLight() ? 'light' : 'dark' },
            series: names.map((n) => s[n]),
            labels: names,
            colors,
            legend: { show: false },
            dataLabels: { enabled: false },
            stroke: { width: 2, colors: [isLight() ? '#FFFFFF' : '#0F1B33'] },
            plotOptions: { pie: { donut: { size: '74%' } } },
            tooltip: { theme: isLight() ? 'light' : 'dark', y: { formatter: (v) => int(v) } },
        };
        if (chartStatus) chartStatus.destroy();
        el.innerHTML = '';
        chartStatus = new ApexCharts(el, options);
        chartStatus.render();
    }

    function renderLeaderboard() {
        const el = document.getElementById('leaderboard');
        const rows = (data.leaderboard || []).filter((m) => m.success || m.failed);
        if (!rows.length) { el.innerHTML = '<div class="dash-empty">Nobody has charged anything this period yet. Somebody’s about to take first place. 🏁</div>'; return; }
        const max = Math.max(...rows.map((m) => m.success), 1);
        const medals = ['🥇', '🥈', '🥉'];
        el.innerHTML = rows.slice(0, 10).map((m, i) => {
            const attempts = m.success + m.failed;
            const rate = attempts ? Math.round((m.success / attempts) * 100) : 0;
            return `<div class="lb-row${i < 3 ? ' top' : ''}" style="animation-delay:${i * 50}ms">
                <span class="lb-rank">${medals[i] || `#${i + 1}`}</span>
                <span class="lb-avatar">${esc(initials(m.name))}</span>
                <div class="lb-main">
                    <div class="lb-name">${esc(m.name)}</div>
                    <div class="lb-bar"><span style="width:${(m.success / max) * 100}%"></span></div>
                    <div class="lb-meta">${rate}% success · ${int(m.bulk)} via file · ${int(m.individual)} one by one</div>
                </div>
                <span class="lb-score">${int(m.success)}</span>
            </div>`;
        }).join('');
    }

    function renderProcessors() {
        const el = document.getElementById('proc-perf');
        const rows = data.by_processor || [];
        if (!rows.length) { el.innerHTML = '<div class="dash-empty">No processor activity this period.</div>'; return; }
        const color = (name) => {
            const p = processors.find((x) => String(x.name).toLowerCase() === String(name).toLowerCase());
            return (p && p.color) || '#8A93A6';
        };
        el.innerHTML = rows.map((p) => {
            const attempts = p.success + p.failed;
            const rate = attempts ? Math.round((p.success / attempts) * 100) : null;
            const total = attempts + p.pending || 1;
            return `<div class="pp-row" style="--proc:${esc(color(p.name))}">
                <span class="pp-mark">${esc(String(p.name).slice(0, 1).toUpperCase())}</span>
                <div class="pp-main">
                    <div class="pp-name">${esc(p.name)}<span class="pp-rate">${rate == null ? '' : `${rate}% success`}</span></div>
                    <div class="pp-bar">
                        <span class="ok" style="width:${(p.success / total) * 100}%"></span>
                        <span class="bad" style="width:${(p.failed / total) * 100}%"></span>
                        <span class="pending" style="width:${(p.pending / total) * 100}%"></span>
                    </div>
                    <div class="pp-meta"><span class="ok">${int(p.success)} success</span> · <span class="bad">${int(p.failed)} declined</span>${p.pending ? ` · <span class="pending">${int(p.pending)} waiting for results</span>` : ''}</div>
                </div>
            </div>`;
        }).join('');
    }

    function renderWorkload() {
        const el = document.getElementById('workload');
        const rows = data.workload || [];
        const un = data.unassigned_ready || 0;
        if (!rows.length && !un) { el.innerHTML = '<div class="dash-empty">Nothing is Ready to Charge. Upload a batch to get the team going.</div>'; return; }
        const max = Math.max(un, ...rows.map((r) => r.ready), 1);
        const bar = (name, n, cls) => `<div class="wl-row ${cls || ''}">
            <span class="wl-name">${cls === 'unassigned' ? '<em>Unassigned</em>' : `<span class="lb-avatar sm">${esc(initials(name))}</span>${esc(name)}`}</span>
            <div class="wl-bar"><span style="width:${(n / max) * 100}%"></span></div>
            <span class="wl-n">${int(n)}</span>
        </div>`;
        el.innerHTML = (un ? bar('Unassigned', un, 'unassigned') : '') + rows.map((r) => bar(r.name, r.ready)).join('');
    }

    document.getElementById('period-tabs').addEventListener('click', (e) => {
        const btn = e.target.closest('.period-tab');
        if (!btn || btn.classList.contains('active')) return;
        document.querySelectorAll('#period-tabs .period-tab').forEach((b) => b.classList.toggle('active', b === btn));
        period = btn.dataset.period;
        load();
    });

    // Re-draw the charts in the right palette when the theme is toggled.
    new MutationObserver(() => { if (data) { renderDaily(); renderStatus(); } })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    load();
    // Keep it live while it's open.
    setInterval(() => { if (!document.hidden) load(); }, 60000);
})();
