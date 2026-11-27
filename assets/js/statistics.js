/* Machine Craft — historical statistics, no external chart dependencies. */
(() => {
    'use strict';
    const root = document.querySelector('[data-statistics]');
    if (!root) return;
    const find = s => root.querySelector(s);
    const select = find('#stats-window'), message = find('[data-stats-message]'), content = find('[data-stats-content]');
    const fmt = (v, suffix = '') => Number.isFinite(v) ? `${v.toLocaleString(undefined, {maximumFractionDigits: 2})}${suffix}` : '—';
    const duration = seconds => {
        if (!Number.isFinite(seconds)) return '—';
        let n = Math.round(seconds);
        const parts = [[86400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']];
        return parts.map(([unit, label]) => { const count = Math.floor(n / unit); n %= unit; return count ? `${count}${label}` : ''; }).filter(Boolean).join(' ') || '0s';
    };
    const stamp = (s, seconds = false) => new Date(s).toISOString().slice(0, seconds ? 19 : 16).replace('T', ' ');
    const row = (body, values) => { const tr = document.createElement('tr'); values.forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.append(td); }); body.append(tr); };
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs, text) => { const e = document.createElementNS(svgNS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (text !== undefined) e.textContent = text; return e; };
    function chart(buckets) {
        const W = 640, H = 235, x = 38, y = 14, width = W - x - 12, height = 184;
        const max = Math.max(1, ...buckets.map(b => b.peak_players ?? 0));
        const step = Math.max(1, Math.ceil(max / 4)), top = step * 4;
        const plot = svg('svg', {viewBox: `0 0 ${W} ${H}`});
        for (let i = 0; i <= 4; i++) {
            const yy = y + height - height * i / 4;
            plot.append(svg('line', {x1:x,y1:yy,x2:x+width,y2:yy,stroke:'#334155'}), svg('text', {x:x-6,y:yy+4,'text-anchor':'end',fill:'#94a3b8','font-size':12}, String(step*i)));
        }
        const bw = width / buckets.length;
        buckets.forEach((b, i) => {
            const xx = x + i * bw;
            if (b.peak_players === null) {
                plot.append(svg('text', {x:xx+bw/2,y:y+height-5,'text-anchor':'middle',fill:'#94a3b8','font-size':13}, '—'));
            } else {
                for (const [value, fraction, color] of [[b.peak_players,.72,'#64748b'],[b.average_players,.38,'#38bdf8']]) {
                    const h = Math.max(2, height * value / top);
                    plot.append(svg('rect', {x:xx+bw*(1-fraction)/2,y:y+height-h,width:bw*fraction,height:h,fill:color,rx:1}));
                }
            }
            if (i === 0 || i === buckets.length-1 || (i % Math.ceil(buckets.length/5) === 0 && i < buckets.length-2)) {
                const label = buckets.length === 24 ? stamp(b.to).slice(11) : stamp(b.to).slice(5,10);
                plot.append(svg('text', {x:xx+bw/2,y:y+height+17,'text-anchor':i===0?'start':i===buckets.length-1?'end':'middle',fill:'#94a3b8','font-size':12}, label));
            }
        });
        plot.append(svg('text', {x:W/2,y:H-5,'text-anchor':'middle',fill:'#94a3b8','font-size':11}, 'Period ending (UTC)'));
        find('[data-stats-chart]').replaceChildren(plot);
    }
    const states = ['online','offline','maintenance','unknown','unmonitored'];
    function render(data) {
        const s = data.summary;
        if (!s || !Array.isArray(data.buckets) || !data.buckets.length || data.buckets.length > 30 || !Array.isArray(data.recent_offline_periods)) throw Error('Invalid history');
        const values = {uptime:fmt(s.uptime_percent,'%'),coverage:fmt(s.coverage_percent,'%'),peak:fmt(s.peak_players),average:fmt(s.average_players),latency:fmt(s.average_latency_ms,' ms'),events:fmt(data.offline_event_count)};
        Object.entries(values).forEach(([k,v]) => { find(`[data-metric="${k}"]`).textContent = v; });
        const total = states.reduce((n,k) => n + s[`${k}_seconds`],0);
        if (!Number.isFinite(total) || total <= 0) throw Error('Invalid durations');
        const bar = find('[data-stats-bar]'); bar.replaceChildren();
        for (const k of states) {
            const seconds = s[`${k}_seconds`];
            find(`[data-duration="${k}_seconds"]`).textContent = duration(seconds);
            const part = document.createElement('span'); part.className = `stats-key-${k}`; part.style.width = `${100*seconds/total}%`; bar.append(part);
        }
        chart(data.buckets);
        const body = find('[data-stats-rows]'); body.replaceChildren();
        data.buckets.forEach(b => row(body,[stamp(b.to),fmt(b.peak_players),fmt(b.average_players),fmt(b.coverage_percent,'%')]));
        const events = find('[data-stats-events]'); events.replaceChildren();
        data.recent_offline_periods.forEach(e => row(events,[stamp(e.from, true),stamp(e.to, true),duration(e.estimated_seconds)]));
        find('[data-stats-events-table]').hidden = !data.recent_offline_periods.length;
        find('[data-stats-events-note]').textContent = data.offline_event_count ? `Showing ${data.recent_offline_periods.length} of ${data.offline_event_count} observed offline periods.` : 'No confirmed offline periods in this range. Missing data is not proof of uptime.';
        const first = data.first_sample_at ? `History retained since ${stamp(data.first_sample_at)} UTC.` : 'No samples have been collected yet.';
        const last = data.last_sample_at ? ` Latest sample: ${stamp(data.last_sample_at)} UTC.` : '';
        message.textContent = first + last + (s.coverage_percent < 95 ? ' Coverage is incomplete; uptime may not represent the full selected period.' : '');
        content.hidden = false;
    }
    let controller, timer, generation = 0;
    async function refresh() {
        clearTimeout(timer); controller?.abort(); controller = new AbortController();
        const current = controller, token = ++generation, window = select.value;
        content.hidden = true; message.textContent = 'Loading historical statistics…';
        const timeout = setTimeout(() => current.abort(), 10000);
        try {
            const url = new URL(root.dataset.endpoint); url.searchParams.set('window', window);
            const response = await fetch(url, {signal: current.signal, cache:'no-store', credentials:'omit'});
            if (!response.ok) throw Error('HTTP error');
            const data = await response.json();
            if (token === generation) render(data);
        } catch (error) {
            if (token === generation) { content.hidden = true; message.textContent = 'Historical statistics are currently unavailable. This does not indicate that the Minecraft server is offline.'; }
        } finally {
            clearTimeout(timeout);
            if (token === generation && !document.hidden) timer = setTimeout(refresh, 60000);
        }
    }
    select.addEventListener('change', refresh);
    find('[data-stats-refresh]').addEventListener('click', refresh);
    document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) refresh(); });
    refresh();
})();
