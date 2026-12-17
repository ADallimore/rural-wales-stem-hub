function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

function splitRegions(value) {
    return String(value || '').split(',').map(v => v.trim()).filter(Boolean);
}

function safeProviderUrl(value) {
    try {
        const url = new URL(String(value || '').trim());
        return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch {
        return '';
    }
}

function ukDayNumber(now = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London', year: 'numeric', month: 'numeric', day: 'numeric'
    }).formatToParts(now).map(p => [p.type, p.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86400000;
}

function calculateUrgency(deadline, now = new Date()) {
    const value = String(deadline || '').trim();
    const unknown = { text: 'Check provider', class: 'bg-slate-100 text-slate-600', closed: false };
    if (!value || /^tbc$/i.test(value)) return unknown;
    if (/^rolling$/i.test(value)) return { text: 'Rolling · verify', class: 'bg-blue-100 text-blue-600', closed: false, rolling: true };
    if (/^closed$/i.test(value)) return { text: 'Closed', class: 'urgency-closed', closed: true };
    const uk = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const today = ukDayNumber(now);
    if (uk || iso) {
        const [year, month, day] = uk ? [Number(uk[3]), Number(uk[2]), Number(uk[1])] : [Number(iso[1]), Number(iso[2]), Number(iso[3])];
        const time = Date.UTC(year, month - 1, day);
        const date = new Date(time);
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return unknown;
        const daysLeft = time / 86400000 - today;
        if (daysLeft < 0) return { text: 'Past deadline', class: 'urgency-closed', closed: true, daysLeft };
        if (daysLeft === 0) return { text: 'Deadline today', class: 'urgency-hot', closed: false, daysLeft };
        return { text: daysLeft + (daysLeft === 1 ? ' day' : ' days'), class: daysLeft <= 14 ? 'urgency-hot' : 'urgency-ok', closed: false, daysLeft };
    }
    const season = value.match(/^(spring|summer|autumn|fall|winter)\s+(\d{4})$/i);
    if (season) {
        const year = Number(season[2]);
        // Only flag clearly past seasons; do not invent an application deadline.
        const firstDayAfterSeason = { spring: [year, 5, 1], summer: [year, 8, 1], autumn: [year, 11, 1], fall: [year, 11, 1], winter: [year + 1, 2, 1] }[season[1].toLowerCase()];
        if (today >= Date.UTC(...firstDayAfterSeason) / 86400000) return { text: 'Past season', class: 'urgency-closed', closed: true };
    }
    return unknown;
}

function getSavedItems() {
    try {
        const saved = JSON.parse(localStorage.getItem('mySTEMTimeline'));
        return Array.isArray(saved) ? saved.filter(s => s && typeof s.title === 'string') : [];
    } catch { return []; }
}

