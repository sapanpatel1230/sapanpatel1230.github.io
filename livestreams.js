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
                            <i class="fa-solid fa-calendar-day"></i> Session Schedule (1 Hour)
                        </div>
                        <p class="ls-meeting-note">Monthly Microsoft Copilot Studio architecture discussion hosted by Sapan Patel.</p>
                        <div class="ls-spotlight-meta" style="margin-bottom: 1rem;">
                            <span><i class="fa-regular fa-calendar"></i> ${escapeHtml(upcoming.date)}</span>
                            <span><i class="fa-regular fa-clock"></i> ${escapeHtml(upcoming.time)}</span>
                            <span><i class="fa-solid fa-users"></i> ${upcoming.attendees} Registered Attendees</span>
                        </div>
                        <div class="ls-meeting-btn-group">
                            <button type="button" class="btn btn-primary ls-join-btn ls-ics-btn" data-id="${escapeHtml(upcoming.id)}">
                                <i class="fa-regular fa-calendar-plus"></i> Add 1-Hour Session to Calendar (.ics)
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
            if (currentFilter === '2027') return s.year === 2027;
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
                        <button type="button" class="btn btn-secondary ls-agenda-toggle-btn" style="flex: 1; justify-content: center;" data-id="${escapeHtml(item.id)}">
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
            'DESCRIPTION:' + item.summary,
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
