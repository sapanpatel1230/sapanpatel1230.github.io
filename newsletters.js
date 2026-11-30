

(function () {
    'use strict';

    let newsletters = [];
    let currentFilter = 'all'; // 'all', '2026', '2025', 'comments'
    let searchQuery = '';
    let sortOrder = 'newest'; // 'newest', 'oldest', 'views'
    let visibleCount = 12;
    let currentModalIndex = -1;
    let filteredList = [];

    function formatNumber(num) {
        return Number(num).toLocaleString('en-US');
    }

    function stripStars(str) {
        if (!str) return '';
        return String(str).replace(/\*/g, '');
    }

    function escapeHtml(str) {
        if (!str) return '';
        return stripStars(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatKeyPoint(pt) {
        pt = stripStars(pt).trim();
        const colonIdx = pt.indexOf(':');
        if (colonIdx > 0 && colonIdx < 50) {
            return '<strong>' + escapeHtml(pt.slice(0, colonIdx + 1)) + '</strong> ' + escapeHtml(pt.slice(colonIdx + 1).trim());
        }
        return escapeHtml(pt);
    }

    function initNewsletterEngine() {
        if (!window.COPILOT_NEWSLETTERS || !Array.isArray(window.COPILOT_NEWSLETTERS)) {
            console.warn('[Newsletter] No COPILOT_NEWSLETTERS data found.');
            return;
        }

        // Load persisted overrides (views & new comments)
        let overrides = {};
        try {
            const stored = localStorage.getItem('sapan_nl_overrides');
            if (stored) overrides = JSON.parse(stored);
        } catch (e) {}

        newsletters = window.COPILOT_NEWSLETTERS.map(item => {
            const clone = Object.assign({}, item);
            if (overrides[clone.id]) {
                if (overrides[clone.id].views) clone.views = overrides[clone.id].views;
                if (overrides[clone.id].comments) clone.comments = overrides[clone.id].comments;
            }
            return clone;
        });

        setupSubscriptionForm();
        setupFilterEvents();
        setupModalEvents();
        applyFiltersAndRender();
        updateGlobalStats();
        handleUrlHash();
    }

    function updateGlobalStats() {
        const totalEditions = newsletters.length;
        const totalViews = newsletters.reduce((acc, curr) => acc + (curr.views || 0), 0);
        const editionsWithComments = newsletters.filter(n => n.comments && n.comments.length > 0).length;

        const countEl = document.getElementById('nl-total-editions-stat');
        if (countEl) countEl.textContent = totalEditions;

        const viewsEl = document.getElementById('nl-total-views-stat');
        if (viewsEl) viewsEl.textContent = formatNumber(totalViews) + '+';

        const commentsEl = document.getElementById('nl-total-comments-stat');
        if (commentsEl) commentsEl.textContent = editionsWithComments;
    }

    function setupSubscriptionForm() {
        const forms = document.querySelectorAll('.newsletter-sub-form');
        forms.forEach(form => {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                const emailInput = form.querySelector('input[type="email"]');
                const feedbackEl = form.querySelector('.nl-sub-feedback') || form.nextElementSibling;
                const submitBtn = form.querySelector('button[type="submit"]');

                if (!emailInput || !emailInput.value.trim()) return;
                const email = emailInput.value.trim();

                const origBtnText = submitBtn.innerHTML;
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Subscribing...';

                setTimeout(() => {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Subscribed!';
                    submitBtn.classList.add('btn-success-glow');

                    if (feedbackEl) {
                        feedbackEl.innerHTML = `
                            <div class="nl-success-banner">
                                <i class="fa-solid fa-circle-check"></i>
                                <div>
                                    <strong>Welcome to The Copilot Studio Dispatch!</strong>
                                    <p>Confirmation dispatched to <code>${escapeHtml(email)}</code>. Weekly architectural briefings arrive every Sunday at 08:00 UTC.</p>
                                </div>
                            </div>
                        `;
                        feedbackEl.style.display = 'block';
                    }

                    // 1. Save in local storage
                    try {
                        const subs = JSON.parse(localStorage.getItem('sapan_subscribers') || '[]');
                        if (!subs.includes(email)) subs.push(email);
                        localStorage.setItem('sapan_subscribers', JSON.stringify(subs));
                    } catch (err) {}

                    // 2. Transmit instant email notification to sapanpatel1230@gmail.com via Web3Forms
                    try {
                        fetch('https://api.web3forms.com/submit', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json'
                            },
                            body: JSON.stringify({
                                access_key: '67c4f6ef-32d8-49fb-85f2-0f9d3243b956',
                                subject: 'New Newsletter Subscriber: ' + email,
                                from_name: 'The Copilot Studio Dispatch',
                                email: email,
                                subscription_type: 'Weekly Architecture Briefing',
                                timestamp: new Date().toLocaleString('en-US', { timeZoneName: 'short' }),
                                source_url: window.location.href
                            })
                        }).catch(function(err) {
                            console.warn('[Web3Forms] Notification dispatch notice:', err);
                        });
                    } catch (e) {}

                    emailInput.value = '';

                    setTimeout(() => {
                        submitBtn.innerHTML = origBtnText;
                        submitBtn.classList.remove('btn-success-glow');
                    }, 4000);
                }, 600);
            });
        });
    }

    function setupFilterEvents() {
        const filterBtns = document.querySelectorAll('.nl-filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.getAttribute('data-filter') || 'all';
                visibleCount = 12;
                applyFiltersAndRender();
            });
        });

        const searchInput = document.getElementById('nl-search-input');
        if (searchInput) {
            let debounceTimer;
            searchInput.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    searchQuery = e.target.value.toLowerCase().trim();
                    visibleCount = 12;
                    applyFiltersAndRender();
                }, 180);
            });

            const searchClear = document.getElementById('nl-search-clear');
            if (searchClear) {
                searchClear.addEventListener('click', () => {
                    searchInput.value = '';
                    searchQuery = '';
                    visibleCount = 12;
                    applyFiltersAndRender();
                });
            }
        }

        const sortSelect = document.getElementById('nl-sort-select');
        if (sortSelect) {
            sortSelect.addEventListener('change', (e) => {
                sortOrder = e.target.value;
                applyFiltersAndRender();
            });
        }

        const loadMoreBtn = document.getElementById('nl-load-more-btn');
        if (loadMoreBtn) {
            loadMoreBtn.addEventListener('click', () => {
                visibleCount += 12;
                renderCardGrid();
            });
        }

        const viewAllBtn = document.getElementById('nl-view-all-btn');
        if (viewAllBtn) {
            viewAllBtn.addEventListener('click', () => {
                visibleCount = filteredList.length;
                renderCardGrid();
            });
        }
    }

    function applyFiltersAndRender() {
        filteredList = newsletters.filter(item => {
            if (currentFilter === '2026' && item.year !== 2026) return false;
            if (currentFilter === '2025' && item.year !== 2025) return false;
            if (currentFilter === 'comments' && (!item.comments || item.comments.length === 0)) return false;

            if (searchQuery) {
                const searchCorpus = (
                    item.title + ' ' +
                    item.summary + ' ' +
                    item.takeaway + ' ' +
                    item.category + ' ' +
                    item.weekLabel + ' ' +
                    'issue #' + item.issue + ' ' +
                    (item.comments ? item.comments.map(c => c.author + ' ' + c.text).join(' ') : '')
                ).toLowerCase();

                if (!searchCorpus.includes(searchQuery)) return false;
            }
            return true;
        });

        filteredList.sort((a, b) => {
            if (sortOrder === 'newest') return b.issue - a.issue;
            if (sortOrder === 'oldest') return a.issue - b.issue;
            if (sortOrder === 'views') return (b.views || 0) - (a.views || 0);
            return 0;
        });

        const resultCountEl = document.getElementById('nl-results-count');
        if (resultCountEl) {
            resultCountEl.textContent = `Showing ${Math.min(visibleCount, filteredList.length)} of ${filteredList.length} editions`;
        }

        renderCardGrid();
    }

    function renderCardGrid() {
        const grid = document.getElementById('nl-card-grid');
        const emptyState = document.getElementById('nl-empty-state');
        const loadMoreContainer = document.getElementById('nl-pagination-controls');
        const loadMoreBtn = document.getElementById('nl-load-more-btn');

        if (!grid) return;

        if (filteredList.length === 0) {
            grid.innerHTML = '';
            if (emptyState) emptyState.style.display = 'block';
            if (loadMoreContainer) loadMoreContainer.style.display = 'none';
            return;
        }

        if (emptyState) emptyState.style.display = 'none';

        const slice = filteredList.slice(0, visibleCount);

        grid.innerHTML = slice.map((item, idx) => {
            const commentCount = item.comments ? item.comments.length : 0;
            const hasComments = commentCount > 0;
            const topCommentAuthor = hasComments ? item.comments[0].author : '';
            const article = item.fullArticle || {};
            const keyPoints = article.keyPoints || [];
            const codeSnippet = article.codeSnippet || '';

            return `
                <article class="nl-card" data-issue="${item.issue}" data-id="${item.id}" data-index="${idx}">
                    <!-- Card Top Header -->
                    <div class="nl-card-header">
                        <div class="nl-issue-pill">
                            <i class="fa-solid fa-newspaper"></i> Issue #${item.issue}
                            <span class="nl-dot-sep">•</span>
                            <span>${escapeHtml(item.dateFormatted)}</span>
                        </div>
                        <span class="nl-category-tag">${escapeHtml(item.category)}</span>
                    </div>

                    <!-- Title (Clickable) -->
                    <h3 class="nl-card-title">
                        <a href="javascript:void(0)" class="nl-card-title-link" data-index="${idx}" title="Open Full Newsletter Edition">
                            ${escapeHtml(item.title)}
                        </a>
                    </h3>

                    <!-- Summary & Read Time -->
                    <div class="nl-card-meta-bar">
                        <span class="nl-read-time"><i class="fa-regular fa-clock"></i> ${escapeHtml(item.readTime || '4 min read')}</span>
                        <span class="nl-author-pill"><i class="fa-solid fa-user-astronaut"></i> Sapan Patel</span>
                    </div>

                    <p class="nl-card-summary">
                        ${escapeHtml(item.summary)}
                    </p>

                    <!-- Key Takeaway Teaser Box -->
                    <div class="nl-takeaway-box">
                        <span class="nl-takeaway-label"><i class="fa-solid fa-lightbulb"></i> Architectural Takeaway:</span>
                        <p class="nl-takeaway-text">${escapeHtml(item.takeaway)}</p>
                    </div>

                    <!-- Inline 3-Column Parallel View (Direct on Card) -->
                    <div id="nl-expand-box-${item.id}" class="nl-inline-accordion nl-parallel-view-box" style="display: none;">
                        <div class="nl-parallel-header-banner">
                            <div class="nl-parallel-badge-tag">
                                <span class="nl-parallel-pulse-pill"><span class="pulse-dot"></span> 3-Column Parallel Architectural View</span>
                                <span class="nl-parallel-issue-title">Issue #${item.issue}: ${escapeHtml(item.title)}</span>
                            </div>
                            <div class="nl-parallel-actions">
                                <button type="button" class="nl-parallel-action-btn nl-open-content-btn" data-index="${idx}" title="Open Full Screen Reader">
                                    <i class="fa-solid fa-expand"></i> Full Screen
                                </button>
                                <button type="button" class="nl-parallel-action-btn nl-parallel-close-trigger" data-id="${item.id}" title="Close Parallel View">
                                    <i class="fa-solid fa-xmark"></i> Close
                                </button>
                            </div>
                        </div>

                        <!-- 3 PARALLEL VIEWS GRID -->
                        <div class="nl-parallel-3col-grid">
                            <!-- Parallel View 1: Architecture Overview -->
                            <div class="nl-parallel-col nl-col-1-overview">
                                <div class="nl-parallel-col-header">
                                    <i class="fa-solid fa-compass-drafting"></i>
                                    <span>1. Architecture Overview</span>
                                </div>
                                <div class="nl-parallel-col-body">
                                    ${(article.overview || [item.summary]).map(p => `<p class="nl-parallel-text">${escapeHtml(p)}</p>`).join('')}
                                </div>
                            </div>

                            <!-- Parallel View 2: Technical Blueprint & Guardrails -->
                            <div class="nl-parallel-col nl-col-2-blueprint">
                                <div class="nl-parallel-col-header">
                                    <i class="fa-solid fa-list-check"></i>
                                    <span>2. Technical Blueprint &amp; Guardrails</span>
                                </div>
                                <div class="nl-parallel-col-body">
                                    ${keyPoints.length > 0 ? `
                                        <ul class="nl-inline-keypoints">
                                            ${keyPoints.map(pt => `<li>${formatKeyPoint(pt)}</li>`).join('')}
                                        </ul>
                                    ` : '<p class="nl-parallel-text">Standard enterprise operational guardrails apply.</p>'}
                                    
                                    <div class="nl-parallel-takeaway-card">
                                        <span class="nl-takeaway-label"><i class="fa-solid fa-lightbulb"></i> Architectural Takeaway:</span>
                                        <p class="nl-takeaway-text">${escapeHtml(item.takeaway)}</p>
                                    </div>
                                </div>
                            </div>

                            <!-- Parallel View 3: Production Spec & Peer Discussion -->
                            <div class="nl-parallel-col nl-col-3-spec">
                                <div class="nl-parallel-col-header">
                                    <i class="fa-solid fa-code"></i>
                                    <span>3. Production Spec &amp; Discussion</span>
                                </div>
                                <div class="nl-parallel-col-body">
                                    ${codeSnippet ? `
                                        <div class="nl-inline-snippet-wrapper">
                                            <div class="nl-snippet-header">
                                                <span><i class="fa-solid fa-terminal"></i> ${escapeHtml(article.snippetType || 'Configuration Blueprint')}</span>
                                                <button type="button" class="nl-copy-snippet-btn" onclick="navigator.clipboard.writeText(this.parentElement.nextElementSibling.innerText); this.innerHTML='<i class=\'fa-solid fa-check\'></i> Copied!'; setTimeout(() => this.innerHTML='<i class=\'fa-regular fa-copy\'></i> Copy', 2000);">
                                                    <i class="fa-regular fa-copy"></i> Copy
                                                </button>
                                            </div>
                                            <pre class="nl-snippet-code"><code>${escapeHtml(codeSnippet)}</code></pre>
                                        </div>
                                    ` : ''}

                                    ${hasComments ? `
                                        <div class="nl-inline-comments-preview">
                                            <div class="nl-comments-header-mini">
                                                <i class="fa-regular fa-comments"></i> Peer Review (${commentCount}):
                                            </div>
                                            <div class="nl-inline-comment-item">
                                                <div class="nl-comment-mini-author">
                                                    <strong>${escapeHtml(topCommentAuthor)}</strong>
                                                    <span class="nl-comment-role-mini">${escapeHtml(item.comments[0].role || 'Specialist')}</span>
                                                </div>
                                                <p class="nl-comment-mini-text">"${escapeHtml(item.comments[0].text)}"</p>
                                            </div>
                                        </div>
                                    ` : `
                                        <div class="nl-inline-no-comments">
                                            <i class="fa-regular fa-comment-dots"></i>
                                            <span>No peer reviews yet. Click 'Read Full Edition' to share feedback!</span>
                                        </div>
                                    `}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Card Action Buttons -->
                    <div class="nl-card-actions-bar">
                        <!-- Primary 'Open Full Edition' Button -->
                        <button type="button" class="btn btn-primary nl-open-content-btn" data-index="${idx}" title="Open Full Newsletter Reader">
                            <i class="fa-solid fa-book-open"></i> Read Full Edition
                        </button>

                        <!-- Secondary 'Quick View' 3-Parallel Toggle -->
                        <button type="button" class="btn btn-secondary nl-inline-toggle-btn" data-id="${item.id}" title="Open All 3 Parallel Views (Overview, Blueprint, Code)">
                            <i class="fa-solid fa-table-columns"></i> Quick View (3 Parallel)
                        </button>
                    </div>

                    <!-- Card Footer: Views Button & Discussion -->
                    <div class="nl-card-footer">
                        <!-- Interactive Views Button -->
                        <button type="button" class="nl-views-btn" data-id="${item.id}" title="Click to increment reader view count">
                            <i class="fa-regular fa-eye"></i>
                            <span class="nl-views-num">${formatNumber(item.views)}</span> views
                        </button>

                        <div class="nl-footer-actions">
                            ${hasComments ? `
                                <button type="button" class="nl-comments-badge-btn" data-index="${idx}" title="View Discussion with ${escapeHtml(topCommentAuthor)} and others">
                                    <i class="fa-regular fa-comment-dots"></i> ${commentCount} Discussion
                                </button>
                            ` : `
                                <span class="nl-no-comments-badge"><i class="fa-regular fa-comment"></i> Be 1st to Review</span>
                            `}
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        if (loadMoreContainer) {
            if (visibleCount >= filteredList.length) {
                loadMoreContainer.style.display = 'none';
            } else {
                loadMoreContainer.style.display = 'flex';
                const remaining = filteredList.length - visibleCount;
                if (loadMoreBtn) {
                    loadMoreBtn.innerHTML = `Load More Editions (+${Math.min(12, remaining)}) <i class="fa-solid fa-chevron-down"></i>`;
                }
            }
        }

        attachCardEvents();
        purgeAllAsterisksFromDOM();
    }

    function attachCardEvents() {
        // 1. Primary Open Edition Buttons & Title Links
        const openButtons = document.querySelectorAll('.nl-open-content-btn, .nl-card-title-link, .nl-comments-badge-btn');
        openButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const index = parseInt(btn.getAttribute('data-index'), 10);
                if (!isNaN(index) && filteredList[index]) {
                    openModal(index);
                }
            });
        });

        // 2. Whole Card Click (except views button or inline toggle)
        const cards = document.querySelectorAll('.nl-card');
        cards.forEach(card => {
            card.addEventListener('click', (e) => {
                // If user clicked views button or toggle, do not open modal
                if (e.target.closest('.nl-views-btn') || e.target.closest('.nl-inline-toggle-btn') || e.target.closest('.nl-inline-accordion')) {
                    return;
                }
                const index = parseInt(card.getAttribute('data-index'), 10);
                if (!isNaN(index) && filteredList[index]) {
                    openModal(index);
                }
            });
        });

        // 3. Inline Quick View Toggle (3 Parallel Views)
        const toggleButtons = document.querySelectorAll('.nl-inline-toggle-btn, .nl-parallel-close-trigger');
        toggleButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                const box = document.getElementById('nl-expand-box-' + id);
                if (!box) return;

                const card = btn.closest('.nl-card') || document.querySelector(`.nl-card[data-id="${id}"]`);
                const cardToggleBtn = card ? card.querySelector('.nl-inline-toggle-btn') : btn;

                const isExpanded = box.style.display !== 'none';
                if (isExpanded) {
                    box.style.display = 'none';
                    if (card) card.classList.remove('expanded-parallel');
                    if (cardToggleBtn) {
                        cardToggleBtn.innerHTML = '<i class="fa-solid fa-table-columns"></i> Quick View (3 Parallel)';
                        cardToggleBtn.classList.remove('active');
                    }
                } else {
                    // Close any other open parallel cards first for a clean focused view
                    document.querySelectorAll('.nl-card.expanded-parallel').forEach(c => {
                        c.classList.remove('expanded-parallel');
                        const b = c.querySelector('.nl-inline-accordion');
                        if (b) b.style.display = 'none';
                        const tBtn = c.querySelector('.nl-inline-toggle-btn');
                        if (tBtn) {
                            tBtn.innerHTML = '<i class="fa-solid fa-table-columns"></i> Quick View (3 Parallel)';
                            tBtn.classList.remove('active');
                        }
                    });

                    box.style.display = 'block';
                    if (card) {
                        card.classList.add('expanded-parallel');
                        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                    if (cardToggleBtn) {
                        cardToggleBtn.innerHTML = '<i class="fa-solid fa-chevron-up"></i> Close Parallel View';
                        cardToggleBtn.classList.add('active');
                    }
                    incrementViews(id, null);
                }
            });
        });

        // 3B. Setup Global Toggle 3 Parallel Cards Button if present
        const globalParallelBtn = document.getElementById('nl-toggle-parallel-rows-btn');
        if (globalParallelBtn && !globalParallelBtn.hasAttribute('data-bound')) {
            globalParallelBtn.setAttribute('data-bound', 'true');
            globalParallelBtn.addEventListener('click', () => {
                const firstCards = document.querySelectorAll('.nl-card');
                if (firstCards.length === 0) return;
                const targetCard = firstCards[0];
                const tBtn = targetCard.querySelector('.nl-inline-toggle-btn');
                if (tBtn) tBtn.click();
            });
        }

        // 4. Interactive Views Buttons
        const viewsBtns = document.querySelectorAll('.nl-views-btn');
        viewsBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const issueId = btn.getAttribute('data-id');
                incrementViews(issueId, btn);
            });
        });
    }

    function incrementViews(issueId, targetBtn) {
        const item = newsletters.find(n => n.id === issueId);
        if (!item) return;

        item.views = (item.views || 0) + 1;

        try {
            const stored = JSON.parse(localStorage.getItem('sapan_nl_overrides') || '{}');
            if (!stored[issueId]) stored[issueId] = {};
            stored[issueId].views = item.views;
            localStorage.setItem('sapan_nl_overrides', JSON.stringify(stored));
        } catch (e) {}

        if (targetBtn) {
            const numSpan = targetBtn.querySelector('.nl-views-num');
            if (numSpan) numSpan.textContent = formatNumber(item.views);
            targetBtn.classList.add('pulse-pop');
            setTimeout(() => targetBtn.classList.remove('pulse-pop'), 400);
            createFloatBadge(targetBtn, '+1');
        }

        updateGlobalStats();
    }

    function createFloatBadge(target, text) {
        const rect = target.getBoundingClientRect();
        const badge = document.createElement('span');
        badge.className = 'nl-float-badge';
        badge.textContent = text;
        badge.style.left = `${rect.left + rect.width / 2}px`;
        badge.style.top = `${rect.top - 10}px`;
        document.body.appendChild(badge);

        setTimeout(() => {
            if (badge.parentNode) badge.parentNode.removeChild(badge);
        }, 800);
    }

    function setupModalEvents() {
        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;

        const closeBtn = document.getElementById('nl-modal-close-btn');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);

        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        document.addEventListener('keydown', (e) => {
            if (!modal.classList.contains('active')) return;
            if (e.key === 'Escape') closeModal();
            if (e.key === 'ArrowLeft') navigateModal(-1);
            if (e.key === 'ArrowRight') navigateModal(1);
        });

        const prevBtn = document.getElementById('nl-modal-prev-btn');
        if (prevBtn) prevBtn.addEventListener('click', () => navigateModal(-1));

        const nextBtn = document.getElementById('nl-modal-next-btn');
        if (nextBtn) nextBtn.addEventListener('click', () => navigateModal(1));

        const shareBtn = document.getElementById('nl-modal-share-btn');
        if (shareBtn) {
            shareBtn.addEventListener('click', () => {
                if (currentModalIndex >= 0 && filteredList[currentModalIndex]) {
                    const item = filteredList[currentModalIndex];
                    const url = window.location.origin + window.location.pathname + '#issue-' + item.issue;
                    if (navigator.clipboard) {
                        navigator.clipboard.writeText(url).then(() => {
                            shareBtn.innerHTML = '<i class="fa-solid fa-check"></i> Link Copied!';
                            setTimeout(() => {
                                shareBtn.innerHTML = '<i class="fa-regular fa-share-from-square"></i> Share';
                            }, 2000);
                        });
                    }
                }
            });
        }

        const modalViewsBtn = document.getElementById('nl-modal-views-btn');
        if (modalViewsBtn) {
            modalViewsBtn.addEventListener('click', () => {
                if (currentModalIndex >= 0 && filteredList[currentModalIndex]) {
                    const item = filteredList[currentModalIndex];
                    incrementViews(item.id, modalViewsBtn);
                }
            });
        }

        const commentForm = document.getElementById('nl-modal-comment-form');
        if (commentForm) {
            commentForm.addEventListener('submit', function (e) {
                e.preventDefault();
                if (currentModalIndex < 0 || !filteredList[currentModalIndex]) return;

                const nameInput = document.getElementById('nl-comment-author-input');
                const roleInput = document.getElementById('nl-comment-role-input');
                const textInput = document.getElementById('nl-comment-text-input');

                const authorName = stripStars((nameInput && nameInput.value.trim()) || 'Enterprise Architect');
                const authorRole = stripStars((roleInput && roleInput.value.trim()) || 'Enterprise AI Specialist');
                const commentText = stripStars((textInput && textInput.value.trim()) || '');

                if (!commentText) return;

                const item = filteredList[currentModalIndex];
                if (!item.comments) item.comments = [];

                const newComment = {
                    author: authorName,
                    role: authorRole,
                    avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(authorName)}`,
                    text: commentText,
                    date: 'Just now'
                };

                item.comments.push(newComment);

                try {
                    const stored = JSON.parse(localStorage.getItem('sapan_nl_overrides') || '{}');
                    if (!stored[item.id]) stored[item.id] = {};
                    stored[item.id].comments = item.comments;
                    localStorage.setItem('sapan_nl_overrides', JSON.stringify(stored));
                } catch (err) {}

                // Notify Sapan via Web3Forms when a new comment is posted
                try {
                    fetch('https://api.web3forms.com/submit', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        body: JSON.stringify({
                            access_key: '67c4f6ef-32d8-49fb-85f2-0f9d3243b956',
                            subject: 'New Peer Review on Issue #' + item.issue + ' from ' + authorName,
                            from_name: 'Copilot Studio Peer Review',
                            newsletter_issue: 'Issue #' + item.issue + ' - ' + item.title,
                            commenter_name: authorName,
                            commenter_designation: authorRole,
                            comment_text: commentText,
                            timestamp: new Date().toLocaleString('en-US', { timeZoneName: 'short' }),
                            edition_link: window.location.origin + window.location.pathname + '#issue-' + item.issue
                        })
                    }).catch(function(err) {
                        console.warn('[Web3Forms] Comment notification notice:', err);
                    });
                } catch (e) {}

                if (nameInput) nameInput.value = '';
                if (roleInput) roleInput.value = '';
                if (textInput) textInput.value = '';
                renderModalComments(item);
        purgeAllAsterisksFromDOM();
                renderCardGrid();
                updateGlobalStats();
            });
        }
    }

    function navigateModal(direction) {
        const newIndex = currentModalIndex + direction;
        if (newIndex >= 0 && newIndex < filteredList.length) {
            openModal(newIndex);
        }
    }

    function openModal(index) {
        currentModalIndex = index;
        const item = filteredList[index];
        if (!item) return;

        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;

        incrementViews(item.id, null);

        // Header info
        document.getElementById('nl-modal-issue-badge').textContent = `Issue #${item.issue} • ${item.weekLabel}`;
        document.getElementById('nl-modal-date').textContent = item.dateFormatted;
        document.getElementById('nl-modal-category').textContent = item.category;

        const viewsNumEl = document.getElementById('nl-modal-views-num');
        if (viewsNumEl) viewsNumEl.textContent = formatNumber(item.views);

        // Title & Meta
        document.getElementById('nl-modal-title').textContent = item.title;

        // Populate Rich Article Content
        const summaryBox = document.getElementById('nl-modal-summary');
        const article = item.fullArticle || {};
        const overviewHtml = (article.overview || [item.summary]).map(p => `<p class="nl-article-paragraph">${escapeHtml(p)}</p>`).join('');
        
        let keyPointsHtml = '';
        if (article.keyPoints && article.keyPoints.length > 0) {
            keyPointsHtml = `
                <div class="nl-modal-section-title"><i class="fa-solid fa-list-check"></i> Core Technical Blueprint &amp; Guardrails:</div>
                <ul class="nl-modal-keypoints-list">
                    ${article.keyPoints.map(pt => `<li>${formatKeyPoint(pt)}</li>`).join('')}
                </ul>
            `;
        }

        let snippetHtml = '';
        if (article.codeSnippet) {
            snippetHtml = `
                <div class="nl-modal-snippet-box">
                    <div class="nl-snippet-header">
                        <span><i class="fa-solid fa-code"></i> ${escapeHtml(article.snippetType || 'Architecture Blueprint')}</span>
                        <button type="button" class="nl-copy-snippet-btn" onclick="navigator.clipboard.writeText(this.parentElement.nextElementSibling.innerText); this.innerHTML='<i class=\'fa-solid fa-check\'></i> Copied!'; setTimeout(() => this.innerHTML='<i class=\'fa-regular fa-copy\'></i> Copy', 2000);">
                            <i class="fa-regular fa-copy"></i> Copy
                        </button>
                    </div>
                    <pre class="nl-snippet-code"><code>${escapeHtml(article.codeSnippet)}</code></pre>
                </div>
            `;
        }

        summaryBox.innerHTML = `
            <div class="nl-modal-author-strip">
                <span><i class="fa-solid fa-user-astronaut"></i> Written by <strong>Sapan Patel</strong> (Pilot of CoPilot)</span>
                <span>•</span>
                <span><i class="fa-regular fa-clock"></i> ${escapeHtml(item.readTime || '4 min read')}</span>
                <span>•</span>
                <span><i class="fa-solid fa-calendar-day"></i> Published ${escapeHtml(item.dateFormatted)}</span>
            </div>
            ${overviewHtml}
            ${keyPointsHtml}
            ${snippetHtml}
        `;

        document.getElementById('nl-modal-takeaway').textContent = item.takeaway;

        renderModalComments(item);
        purgeAllAsterisksFromDOM();

        const prevBtn = document.getElementById('nl-modal-prev-btn');
        const nextBtn = document.getElementById('nl-modal-next-btn');

        if (prevBtn) {
            prevBtn.disabled = index <= 0;
            prevBtn.classList.toggle('disabled', index <= 0);
            if (index > 0) prevBtn.title = `Read Week ${filteredList[index - 1].issue}`;
        }

        if (nextBtn) {
            nextBtn.disabled = index >= filteredList.length - 1;
            nextBtn.classList.toggle('disabled', index >= filteredList.length - 1);
            if (index < filteredList.length - 1) nextBtn.title = `Read Week ${filteredList[index + 1].issue}`;
        }

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';

        // Update URL hash without jumping
        if (history.replaceState) {
            history.replaceState(null, null, '#issue-' + item.issue);
        }
    }

    function renderModalComments(item) {
        const commentsList = document.getElementById('nl-modal-comments-list');
        const commentsCountHeading = document.getElementById('nl-modal-comments-count');

        if (!commentsList) return;

        const count = item.comments ? item.comments.length : 0;
        if (commentsCountHeading) {
            commentsCountHeading.innerHTML = `<i class="fa-regular fa-comments"></i> Discussion &amp; Peer Reviews (${count})`;
        }

        if (count === 0) {
            commentsList.innerHTML = `
                <div class="nl-no-comments">
                    <i class="fa-regular fa-comments"></i>
                    <p>No community reviews on this archive edition yet. Start the discussion below!</p>
                </div>
            `;
            return;
        }

        commentsList.innerHTML = item.comments.map(c => `
            <div class="nl-comment-bubble">
                <div class="nl-comment-avatar">
                    <img src="${escapeHtml(c.avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=' + encodeURIComponent(c.author))}" alt="${escapeHtml(c.author)}" loading="lazy">
                </div>
                <div class="nl-comment-body">
                    <div class="nl-comment-header">
                        <span class="nl-comment-author">${escapeHtml(c.author)}</span>
                        ${c.role ? `<span class="nl-comment-role">${escapeHtml(c.role)}</span>` : ''}
                        <span class="nl-comment-date">${escapeHtml(c.date)}</span>
                    </div>
                    <div class="nl-comment-text">
                        ${escapeHtml(c.text)}
                    </div>
                </div>
            </div>
        `).join('');
    }

    function closeModal() {
        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;
        modal.classList.remove('active');
        document.body.style.overflow = '';
        currentModalIndex = -1;
    }

    function handleUrlHash() {
        const hash = window.location.hash;
        if (hash && hash.startsWith('#issue-')) {
            const issueNum = parseInt(hash.replace('#issue-', ''), 10);
            if (!isNaN(issueNum)) {
                const targetIdx = filteredList.findIndex(n => n.issue === issueNum);
                if (targetIdx >= 0) {
                    setTimeout(() => openModal(targetIdx), 300);
                }
            }
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initNewsletterEngine);
    } else {
        initNewsletterEngine();
    }

    // Comprehensive DOM Purifier - guarantees 0 asterisks anywhere on screen
    function purgeAllAsterisksFromDOM() {
        const root = document.getElementById('newsletter-archive') || document.body;
        if (!root) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
        let node;
        while (node = walker.nextNode()) {
            if (node.nodeValue && node.nodeValue.indexOf('*') !== -1) {
                node.nodeValue = node.nodeValue.split('*').join('');
            }
        }
    }

    // Run purifier periodically and on mutations
    setInterval(purgeAllAsterisksFromDOM, 500);

})();
