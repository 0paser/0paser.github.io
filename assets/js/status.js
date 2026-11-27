// Machine Craft — cached public status endpoint, independent of copy-IP behavior.
'use strict';
(() => {
    const panel = document.querySelector('[data-server-status]');
    if (!panel) return;
    const label = panel.querySelector('[data-status-label]');
    const players = panel.querySelector('[data-player-count]');
    const note = panel.querySelector('[data-status-note]');
    const labels = {online: 'Online', offline: 'Offline', maintenance: 'Maintenance', unknown: 'Unavailable'};
    let timer;
    let busy = false;
    function render(state, count = '—', message = '') {
        panel.dataset.state = state;
        if (label.textContent !== labels[state]) label.textContent = labels[state];
        players.textContent = count;
        note.textContent = message;
    }
    function schedule() {
        clearTimeout(timer);
        if (!document.hidden) timer = setTimeout(refresh, 30000);
    }
    async function refresh() {
        if (busy || document.hidden) return;
        busy = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetch(panel.dataset.endpoint, {signal: controller.signal, cache: 'no-store', credentials: 'omit'});
            if (!response.ok) throw new Error('HTTP error');
            const data = await response.json();
            if (!Object.hasOwn(labels, data.status)) throw new Error('Invalid status');
            const stamp = Date.parse(data.checked_at);
            const age = Date.now() - stamp;
            const limit = data.stale_after_seconds;
            if (data.status !== 'maintenance' && (!Number.isFinite(age) || !Number.isFinite(limit) || limit <= 0 || age > limit * 1000 || age < -60000)) {
                render('unknown', '—', 'Live server information is not current.');
            } else if (data.status === 'online') {
                const count = data.players?.online, max = data.players?.max;
                if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(max) || max < 0) throw new Error('Invalid player count');
                render('online', `${count} / ${max}`, 'Last checked: ' + new Date(stamp).toLocaleTimeString());
            } else if (data.status === 'maintenance') {
                render('maintenance', '—', typeof data.maintenance_message === 'string' && data.maintenance_message ? data.maintenance_message : 'Please check Discord for updates.');
            } else if (data.status === 'offline') {
                render('offline', '—', 'The Minecraft server is not responding.');
            } else {
                render('unknown', '—', 'Waiting for a confirmed server response.');
            }
        } catch (error) {
            render('unknown', '—', 'Live status unavailable. The server may still be online.');
        } finally {
            clearTimeout(timeout);
            busy = false;
            schedule();
        }
    }
    document.addEventListener('visibilitychange', () => {
        clearTimeout(timer);
        if (!document.hidden) refresh();
    });
    refresh();
})();
