/**
 * The Copilot Studio Dispatch - Weekly Newsletter Architecture Engine
 * Author: Sapan Patel (Pilot of CoPilot)
 * Handles: 100-week newsletter archive rendering, real-time search, filters,
 *          views counter interactivity, modal reader with week-by-week navigation,
 *          community comments (Arnav, Muskan, Ben, Staski, etc.), and newsletter subscriptions.
 */

(function () {
    'use strict';

    let newsletters = [];
    let currentFilter = 'all'; // 'all', '2026', '2025', 'comments'
    let searchQuery = '';
    let sortOrder = 'newest'; // 'newest', 'oldest', 'views'
    let visibleCount = 12; // Initial batch
    let currentModalIndex = -1; // Index in currently filtered list
    let filteredList = [];

    // Helper: Format number with commas
    function formatNumber(num) {
        return Number(num).toLocaleString('en-US');
    }

    // Helper: Escape HTML
    function escapeHtml(str) {
        if (!str) return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Init Engine
    function initNewsletterEngine() {
        if (!window.COPILOT_NEWSLETTERS || !Array.isArray(window.COPILOT_NEWSLETTERS)) {
            console.warn('[Newsletter] No COPILOT_NEWSLETTERS data found.');
            return;
        }

        // Clone dataset and check localStorage for user added comments or view increments
        const storedOverrides = localStorage.getItem('sapan_nl_overrides');
        const overrides = storedOverrides ? JSON.parse(storedOverrides) : {};

        newsletters = window.COPILOT_NEWSLETTERS.map(item => {
            const clone = Object.assign({}, item);
            if (overrides[clone.id]) {
                if (overrides[clone.id].views) {
                    clone.views = overrides[clone.id].views;
                }
                if (overrides[clone.id].comments) {
                    clone.comments = overrides[clone.id].comments;
                }
            }
            return clone;
        });

        setupSubscriptionForm();
        setupFilterEvents();
        setupModalEvents();
        applyFiltersAndRender();
        updateGlobalStats();
    }

    // Update Section Stats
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

    // Setup Subscription Form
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
                
                // Animate button state
                const origBtnText = submitBtn.innerHTML;
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Subscribing...';

                setTimeout(() => {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Subscribed!';
                    submitBtn.classList.add('btn-success-glow');

                    if (feedbackEl && feedbackEl.classList.contains('nl-sub-feedback')) {
                        feedbackEl.innerHTML = `
                            <div class="nl-success-banner">
                                <i class="fa-solid fa-circle-check"></i>
                                <div>
                                    <strong>Welcome to The Copilot Studio Dispatch!</strong>
                                    <p>Confirmation sent to <code>${escapeHtml(email)}</code>. Expect your architectural briefings every Sunday at 08:00 UTC.</p>
                                </div>
                            </div>
                        `;
                        feedbackEl.style.display = 'block';
                    }

                    // Save subscriber in localStorage
                    try {
                        const subs = JSON.parse(localStorage.getItem('sapan_subscribers') || '[]');
                        if (!subs.includes(email)) subs.push(email);
                        localStorage.setItem('sapan_subscribers', JSON.stringify(subs));
                    } catch (err) {}

                    emailInput.value = '';

                    setTimeout(() => {
                        submitBtn.innerHTML = origBtnText;
                        submitBtn.classList.remove('btn-success-glow');
                    }, 4000);
                }, 600);
            });
        });
    }

    // Setup Filters, Search, and Sort Controls
    function setupFilterEvents() {
        // Tab buttons (All, 2026, 2025, With Comments)
        const filterBtns = document.querySelectorAll('.nl-filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.getAttribute('data-filter') || 'all';
                visibleCount = 12; // Reset pagination on filter change
                applyFiltersAndRender();
            });
        });

        // Search Input
        const searchInput = document.getElementById('nl-search-input');
        if (searchInput) {
            let debounceTimer;
            searchInput.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    searchQuery = e.target.value.toLowerCase().trim();
                    visibleCount = 12;
                    applyFiltersAndRender();
                }, 200);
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

        // Sort Select
        const sortSelect = document.getElementById('nl-sort-select');
        if (sortSelect) {
            sortSelect.addEventListener('change', (e) => {
                sortOrder = e.target.value;
                applyFiltersAndRender();
            });
        }

        // Load More Button
        const loadMoreBtn = document.getElementById('nl-load-more-btn');
        if (loadMoreBtn) {
            loadMoreBtn.addEventListener('click', () => {
                visibleCount += 12;
                renderCardGrid();
            });
        }

        // View All Button
        const viewAllBtn = document.getElementById('nl-view-all-btn');
        if (viewAllBtn) {
            viewAllBtn.addEventListener('click', () => {
                visibleCount = filteredList.length;
                renderCardGrid();
            });
        }
    }

    // Apply Filter Logic
    function applyFiltersAndRender() {
        filteredList = newsletters.filter(item => {
            // Year / Comment filter
            if (currentFilter === '2026' && item.year !== 2026) return false;
            if (currentFilter === '2025' && item.year !== 2025) return false;
            if (currentFilter === 'comments' && (!item.comments || item.comments.length === 0)) return false;

            // Search query filter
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

                if (!searchCorpus.includes(searchQuery)) {
                    return false;
                }
            }
            return true;
        });

        // Apply Sorting
        filteredList.sort((a, b) => {
            if (sortOrder === 'newest') return b.issue - a.issue;
            if (sortOrder === 'oldest') return a.issue - b.issue;
            if (sortOrder === 'views') return (b.views || 0) - (a.views || 0);
            return 0;
        });

        // Update result counts
        const resultCountEl = document.getElementById('nl-results-count');
        if (resultCountEl) {
            resultCountEl.textContent = `Showing ${Math.min(visibleCount, filteredList.length)} of ${filteredList.length} editions`;
        }

        renderCardGrid();
    }

    // Render Cards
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

            return `
                <article class="nl-card" data-issue="${item.issue}" data-id="${item.id}">
                    <div class="nl-card-header">
                        <div class="nl-issue-pill">
                            <i class="fa-solid fa-newspaper"></i> Issue #${item.issue}
                            <span class="nl-dot-sep">•</span>
                            <span>${escapeHtml(item.dateFormatted)}</span>
                        </div>
                        <span class="nl-category-tag">${escapeHtml(item.category)}</span>
                    </div>

                    <h3 class="nl-card-title">
                        <a href="javascript:void(0)" class="nl-open-link" data-index="${idx}">
                            ${escapeHtml(item.title)}
                        </a>
                    </h3>

                    <p class="nl-card-summary">
                        ${escapeHtml(item.summary)}
                    </p>

                    <div class="nl-takeaway-box">
                        <span class="nl-takeaway-label"><i class="fa-solid fa-lightbulb"></i> Key Takeaway:</span>
                        <p class="nl-takeaway-text">${escapeHtml(item.takeaway)}</p>
                    </div>

                    <div class="nl-card-footer">
                        <!-- Views Interactive Button -->
                        <button class="nl-views-btn" data-id="${item.id}" title="Click to increment reader view count">
                            <i class="fa-regular fa-eye"></i>
                            <span class="nl-views-num">${formatNumber(item.views)}</span> views
                        </button>

                        <div class="nl-footer-actions">
                            ${hasComments ? `
                                <button class="nl-comments-badge-btn nl-open-link" data-index="${idx}" title="Discussion with ${escapeHtml(topCommentAuthor)} and others">
                                    <i class="fa-regular fa-comment-dots"></i> ${commentCount}
                                </button>
                            ` : ''}

                            <button class="nl-read-btn nl-open-link" data-index="${idx}">
                                Read <i class="fa-solid fa-arrow-right"></i>
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        // Update pagination visibility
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

        // Attach Card Click Events
        attachCardEvents();
    }

    // Attach card event listeners
    function attachCardEvents() {
        // Open modal links
        const openLinks = document.querySelectorAll('.nl-open-link');
        openLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const index = parseInt(link.getAttribute('data-index'), 10);
                if (!isNaN(index) && filteredList[index]) {
                    openModal(index);
                }
            });
        });

        // Views buttons
        const viewsBtns = document.querySelectorAll('.nl-views-btn');
        viewsBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const issueId = btn.getAttribute('data-id');
                incrementViews(issueId, btn);
            });
        });
    }

    // Increment Views Interactive Logic
    function incrementViews(issueId, targetBtn) {
        const item = newsletters.find(n => n.id === issueId);
        if (!item) return;

        item.views = (item.views || 0) + 1;

        // Persist override in localStorage
        try {
            const stored = JSON.parse(localStorage.getItem('sapan_nl_overrides') || '{}');
            if (!stored[issueId]) stored[issueId] = {};
            stored[issueId].views = item.views;
            localStorage.setItem('sapan_nl_overrides', JSON.stringify(stored));
        } catch (e) {}

        // Visual feedback animation
        if (targetBtn) {
            const numSpan = targetBtn.querySelector('.nl-views-num');
            if (numSpan) numSpan.textContent = formatNumber(item.views);
            
            targetBtn.classList.add('pulse-pop');
            setTimeout(() => targetBtn.classList.remove('pulse-pop'), 400);

            // Floating +1 particle
            createFloatBadge(targetBtn, '+1');
        }

        updateGlobalStats();
    }

    // Float badge helper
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

    // Setup Modal Events
    function setupModalEvents() {
        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;

        const closeBtn = document.getElementById('nl-modal-close-btn');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeModal);
        }

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeModal();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (!modal.classList.contains('active')) return;
            if (e.key === 'Escape') closeModal();
            if (e.key === 'ArrowLeft') navigateModal(-1);
            if (e.key === 'ArrowRight') navigateModal(1);
        });

        // Prev / Next Week navigation buttons
        const prevBtn = document.getElementById('nl-modal-prev-btn');
        if (prevBtn) {
            prevBtn.addEventListener('click', () => navigateModal(-1));
        }

        const nextBtn = document.getElementById('nl-modal-next-btn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => navigateModal(1));
        }

        // Share button in modal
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

        // Modal Views Button
        const modalViewsBtn = document.getElementById('nl-modal-views-btn');
        if (modalViewsBtn) {
            modalViewsBtn.addEventListener('click', () => {
                if (currentModalIndex >= 0 && filteredList[currentModalIndex]) {
                    const item = filteredList[currentModalIndex];
                    incrementViews(item.id, modalViewsBtn);
                }
            });
        }

        // New Comment Form in Modal
        const commentForm = document.getElementById('nl-modal-comment-form');
        if (commentForm) {
            commentForm.addEventListener('submit', function (e) {
                e.preventDefault();
                if (currentModalIndex < 0 || !filteredList[currentModalIndex]) return;

                const nameInput = document.getElementById('nl-comment-author-input');
                const textInput = document.getElementById('nl-comment-text-input');

                const authorName = (nameInput && nameInput.value.trim()) || 'Enterprise Architect';
                const commentText = (textInput && textInput.value.trim()) || '';

                if (!commentText) return;

                const item = filteredList[currentModalIndex];
                if (!item.comments) item.comments = [];

                const newComment = {
                    author: authorName,
                    role: 'Enterprise AI Specialist',
                    avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(authorName)}`,
                    text: commentText,
                    date: 'Just now'
                };

                item.comments.push(newComment);

                // Save to localStorage
                try {
                    const stored = JSON.parse(localStorage.getItem('sapan_nl_overrides') || '{}');
                    if (!stored[item.id]) stored[item.id] = {};
                    stored[item.id].comments = item.comments;
                    localStorage.setItem('sapan_nl_overrides', JSON.stringify(stored));
                } catch (err) {}

                // Clear input
                textInput.value = '';

                // Re-render modal comments
                renderModalComments(item);

                // Refresh card grid badges
                renderCardGrid();
                updateGlobalStats();
            });
        }
    }

    // Navigate Prev / Next Week in Modal
    function navigateModal(direction) {
        const newIndex = currentModalIndex + direction;
        if (newIndex >= 0 && newIndex < filteredList.length) {
            openModal(newIndex);
        }
    }

    // Open Reader Modal
    function openModal(index) {
        currentModalIndex = index;
        const item = filteredList[index];
        if (!item) return;

        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;

        // Auto increment view on read
        incrementViews(item.id, null);

        // Populate header details
        document.getElementById('nl-modal-issue-badge').textContent = `Issue #${item.issue} • ${item.weekLabel}`;
        document.getElementById('nl-modal-date').textContent = item.dateFormatted;
        document.getElementById('nl-modal-category').textContent = item.category;

        const viewsNumEl = document.getElementById('nl-modal-views-num');
        if (viewsNumEl) viewsNumEl.textContent = formatNumber(item.views);

        // Populate article content
        document.getElementById('nl-modal-title').textContent = item.title;
        document.getElementById('nl-modal-summary').innerHTML = escapeHtml(item.summary).replace(/\n/g, '<br>');
        document.getElementById('nl-modal-takeaway').textContent = item.takeaway;

        // Render Comments Thread
        renderModalComments(item);

        // Prev / Next button states
        const prevBtn = document.getElementById('nl-modal-prev-btn');
        const nextBtn = document.getElementById('nl-modal-next-btn');

        if (prevBtn) {
            prevBtn.disabled = index <= 0;
            prevBtn.classList.toggle('disabled', index <= 0);
            if (index > 0) {
                prevBtn.title = `Read Week ${filteredList[index - 1].issue}`;
            }
        }

        if (nextBtn) {
            nextBtn.disabled = index >= filteredList.length - 1;
            nextBtn.classList.toggle('disabled', index >= filteredList.length - 1);
            if (index < filteredList.length - 1) {
                nextBtn.title = `Read Week ${filteredList[index + 1].issue}`;
            }
        }

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    // Render Comments in Modal
    function renderModalComments(item) {
        const commentsList = document.getElementById('nl-modal-comments-list');
        const commentsCountHeading = document.getElementById('nl-modal-comments-count');

        if (!commentsList) return;

        const count = item.comments ? item.comments.length : 0;
        if (commentsCountHeading) {
            commentsCountHeading.textContent = `Discussion & Peer Reviews (${count})`;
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

    // Close Modal
    function closeModal() {
        const modal = document.getElementById('nl-reader-modal');
        if (!modal) return;
        modal.classList.remove('active');
        document.body.style.overflow = '';
        currentModalIndex = -1;
    }

    // Expose init to DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initNewsletterEngine);
    } else {
        initNewsletterEngine();
    }

})();
