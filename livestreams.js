// Sapan Patel - Monthly Microsoft Copilot Studio Livestream Discussions Engine
(function () {
    'use strict';

    let streams = [];
    let currentFilter = 'all'; // 'all', 'upcoming', '2026', '2025'
    let visibleCount = 6;
    let filtered = [];

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function getFullMeetingUrl(item) {
        const base = window.location.origin && window.location.origin !== 'null'
            ? window.location.origin + window.location.pathname.replace(/[^/]*$/, '')
            : 'https://sapanpatel1230.github.io/';
        return base + item.meetingLink;
    }

    function initLivestreams() {
        if (!window.COPILOT_LIVESTREAMS || !Array.isArray(window.COPILOT_LIVESTREAMS)) return;
        streams = window.COPILOT_LIVESTREAMS;
        renderSpotlight();
        setupEvents();
        applyFilter();
    }

    function renderSpotlight() {
        const box = document.getElementById('ls-upcoming-spotlight');
        if (!box) return;

        const upcoming = streams.find(s => s.status === 'upcoming') || streams[0];
        if (!upcoming) return;

        const fullUrl = getFullMeetingUrl(upcoming);

        box.innerHTML = `
            <div class="ls-spotlight-card">
                <div class="ls-spotlight-top">
                    <span class="ls-live-pill">
                        <span class="ls-live-dot"></span> NEXT MONTHLY LIVESTREAM • ${escapeHtml(upcoming.monthYear.toUpperCase())}
                    </span>
                    <span class="ls-topic-pill"><i class="fa-brands fa-microsoft"></i> ${escapeHtml(upcoming.topicFocus)}</span>
                </div>
                <div class="ls-spotlight-grid">
                    <div class="ls-spotlight-info">
                        <h3 class="ls-spotlight-title">${escapeHtml(upcoming.title)}</h3>
                        <p class="ls-spotlight-desc">${escapeHtml(upcoming.summary)}</p>
                        <div class="ls-spotlight-meta">
                            <span><i class="fa-regular fa-calendar"></i> ${escapeHtml(upcoming.date)}</span>
                            <span><i class="fa-regular fa-clock"></i> ${escapeHtml(upcoming.time)} • ${escapeHtml(upcoming.duration)}</span>
                            <span><i class="fa-solid fa-users"></i> ${upcoming.attendees} Registered Attendees</span>
                        </div>
                        <ul class="ls-agenda-list">
                            ${upcoming.agenda.map(a => `<li><i class="fa-solid fa-check"></i> ${escapeHtml(a)}</li>`).join('')}
                        </ul>
                    </div>
                    <div class="ls-spotlight-meeting-box">
                        <div class="ls-meeting-header">
                            <i class="fa-solid fa-video"></i> Copilot Studio Meeting Room (1 Hour)
                        </div>
                        <p class="ls-meeting-note">Open the dedicated session link to view the exact 1-hour timing (${escapeHtml(upcoming.date)}) and ${upcoming.attendees} registered attendees.</p>
                        <div class="ls-meeting-url-preview" title="${escapeHtml(fullUrl)}">
                            <i class="fa-solid fa-link"></i>
                            <span>${escapeHtml(fullUrl)}</span>
                        </div>
                        <div class="ls-meeting-btn-group">
                            <a href="${escapeHtml(upcoming.meetingLink)}" class="btn btn-primary ls-join-btn">
                                <i class="fa-solid fa-video"></i> Open Meeting Room (${upcoming.attendees} Attendees • 1 Hr)
                            </a>
                            <button type="button" class="btn btn-secondary ls-copy-link-btn" data-link="${escapeHtml(fullUrl)}">
                                <i class="fa-regular fa-copy"></i> Copy Link
                            </button>
                            <button type="button" class="btn btn-secondary ls-ics-btn" data-id="${escapeHtml(upcoming.id)}">
                                <i class="fa-regular fa-calendar-plus"></i> Add to Calendar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function setupEvents() {
        const filterBtns = document.querySelectorAll('.ls-filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.getAttribute('data-filter') || 'all';
                visibleCount = 6;
                applyFilter();
            });
        });

        const showMoreBtn = document.getElementById('ls-show-more-btn');
        if (showMoreBtn) {
            showMoreBtn.addEventListener('click', () => {
                visibleCount = filtered.length;
                renderGrid();
            });
        }

        const section = document.getElementById('livestream-discussions');
        if (section) {
            section.addEventListener('click', (e) => {
                const copyBtn = e.target.closest('.ls-copy-link-btn');
                if (copyBtn) {
                    const link = copyBtn.getAttribute('data-link');
                    if (link && navigator.clipboard) {
                        navigator.clipboard.writeText(link).then(() => {
                            const orig = copyBtn.innerHTML;
                            copyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
                            setTimeout(() => { copyBtn.innerHTML = orig; }, 2000);
                        });
                    }
                    return;
                }

                const icsBtn = e.target.closest('.ls-ics-btn');
                if (icsBtn) {
                    const id = icsBtn.getAttribute('data-id');
                    const item = streams.find(s => s.id === id);
                    if (item) downloadIcs(item);
                    return;
                }

                const agendaBtn = e.target.closest('.ls-agenda-toggle-btn');
                if (agendaBtn) {
                    const id = agendaBtn.getAttribute('data-id');
                    const panel = document.getElementById('ls-agenda-' + id);
                    if (panel) {
                        const open = panel.style.display !== 'none';
                        panel.style.display = open ? 'none' : 'block';
                        agendaBtn.innerHTML = open
                            ? '<i class="fa-solid fa-list-ul"></i> Discussion Notes'
                            : '<i class="fa-solid fa-chevron-up"></i> Hide Notes';
                    }
                }
            });
        }
    }

    function applyFilter() {
        filtered = streams.filter(s => {
            if (currentFilter === 'upcoming') return s.status === 'upcoming';
            if (currentFilter === '2026') return s.year === 2026;
            if (currentFilter === '2025') return s.year === 2025;
            return true;
        });
        renderGrid();
    }

    function renderGrid() {
        const grid = document.getElementById('ls-card-grid');
        const showMoreWrap = document.getElementById('ls-pagination-wrap');
        if (!grid) return;

        const slice = filtered.slice(0, visibleCount);

        grid.innerHTML = slice.map(item => {
            const isUpcoming = item.status === 'upcoming';
            const fullUrl = getFullMeetingUrl(item);
            return `
                <article class="ls-card ${isUpcoming ? 'ls-card-upcoming' : ''}">
                    <div class="ls-card-top">
                        <span class="ls-month-badge">
                            <i class="fa-regular fa-calendar"></i> ${escapeHtml(item.monthYear)}
                        </span>
                        <span class="ls-status-pill ${isUpcoming ? 'upcoming' : 'recorded'}">
                            ${isUpcoming ? '<span class="ls-live-dot"></span> Upcoming Live' : '<i class="fa-solid fa-circle-play"></i> Recorded Discussion'}
                        </span>
                    </div>

                    <div class="ls-session-num">Session #${item.number} • ${escapeHtml(item.topicFocus)}</div>

                    <h3 class="ls-card-title">${escapeHtml(item.title)}</h3>
                    <p class="ls-card-desc">${escapeHtml(item.summary)}</p>

                    <div class="ls-card-meta">
                        <span><i class="fa-regular fa-clock"></i> ${escapeHtml(item.date)} • ${escapeHtml(item.time)} (${escapeHtml(item.duration)})</span>
                        <span><i class="fa-solid fa-users"></i> ${item.attendees} attendees</span>
                    </div>

                    <div id="ls-agenda-${escapeHtml(item.id)}" class="ls-card-agenda-panel" style="display: none;">
                        <div class="ls-agenda-heading">Key Discussion Topics:</div>
                        <ul class="ls-agenda-list">
                            ${item.agenda.map(a => `<li><i class="fa-solid fa-check"></i> ${escapeHtml(a)}</li>`).join('')}
                        </ul>
                        <div class="ls-highlight-note"><i class="fa-solid fa-bolt"></i> ${escapeHtml(item.highlights)}</div>
                    </div>

                    <div class="ls-card-actions">
                        <a href="${escapeHtml(item.meetingLink)}" class="btn btn-primary ls-card-meet-btn">
                            <i class="fa-solid fa-video"></i> ${isUpcoming ? 'Open Meeting' : 'Meeting Link'} (${item.attendees} • 1 Hr)
                        </a>
                        <button type="button" class="btn btn-secondary ls-copy-link-btn" data-link="${escapeHtml(fullUrl)}" title="Copy Meeting Link">
                            <i class="fa-regular fa-copy"></i>
                        </button>
                        <button type="button" class="btn btn-secondary ls-agenda-toggle-btn" data-id="${escapeHtml(item.id)}">
                            <i class="fa-solid fa-list-ul"></i> Discussion Notes
                        </button>
                    </div>
                </article>
            `;
        }).join('');

        if (showMoreWrap) {
            showMoreWrap.style.display = visibleCount >= filtered.length ? 'none' : 'flex';
        }
    }

    function downloadIcs(item) {
        const fullUrl = getFullMeetingUrl(item);
        const icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Sapan Patel//Copilot Studio Livestream//EN',
            'BEGIN:VEVENT',
            'UID:' + item.id + '@sapanpatel1230.github.io',
            'DTSTAMP:20261201T000000Z',
            'DTSTART:' + item.icsStart,
            'DTEND:' + item.icsEnd,
            'SUMMARY:Microsoft Copilot Studio Livestream - ' + item.title,
            'DESCRIPTION:' + item.summary + '\\n\\nMeeting Room: ' + fullUrl,
            'LOCATION:' + fullUrl,
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');

        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.id + '-copilot-studio-1hr.ics';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLivestreams);
    } else {
        initLivestreams();
    }
})();
