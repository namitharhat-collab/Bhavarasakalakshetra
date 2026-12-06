/**
 * Bhavarasa Kalakshetra — Modular Admin & Lead Management Frontend
 * Structured around pluggable module views for future expansion
 * (Landing Page Leads, Resource Leads, Event Registrations, Students, etc.)
 */
(function () {
  'use strict';

  const state = {
    user: null,
    activeView: 'dashboard',
    statuses: [],
    sourceTypes: [],
    filters: {
      search: '',
      status: 'all',
      program: 'all',
      sourceType: 'all',
      followUp: 'all',
      dateFrom: '',
      dateTo: '',
      sort: 'newest',
      page: 1,
      pageSize: 15,
    },
    currentLeadId: null,
  };

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function statusClass(status) {
    return `status-${String(status || '').toLowerCase().replace(/\s+/g, '-')}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function sanitizePhoneForWa(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    return digits;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    if (res.status === 401) {
      window.location.href = '/admin/login';
      throw new Error('Unauthorized');
    }
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;
    if (!res.ok) {
      throw new Error(data?.error || 'Request failed');
    }
    return data;
  }

  function showAlert(el, message, isError = false) {
    if (!el) return;
    el.textContent = message;
    el.className = `admin-alert is-visible ${isError ? 'admin-alert--error' : 'admin-alert--success'}`;
  }

  function hideAlert(el) {
    if (!el) return;
    el.className = 'admin-alert';
    el.textContent = '';
  }

  /* ------------------------------------------------------------------------
     Modular View Switching
     ------------------------------------------------------------------------ */
  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    enquiries: 'Website Enquiries',
    settings: 'Settings',
  };

  function switchView(viewName) {
    state.activeView = viewName;
    document.getElementById('topbar-title').textContent = VIEW_TITLES[viewName] || 'Admin';

    Object.keys(VIEW_TITLES).forEach((name) => {
      const sec = document.getElementById(`view-${name}`);
      if (sec) sec.hidden = name !== viewName;
    });

    document.querySelectorAll('#sidebar-nav [data-view]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-view') === viewName);
    });

    // Close mobile sidebar
    document.getElementById('admin-sidebar')?.classList.remove('is-open');

    if (viewName === 'dashboard') loadDashboard();
    if (viewName === 'enquiries') loadEnquiries();
    if (viewName === 'settings') loadSettings();
  }

  /* ------------------------------------------------------------------------
     1. Dashboard Module
     ------------------------------------------------------------------------ */
  async function loadDashboard() {
    const data = await api('/api/admin/dashboard');
    populateFilterOptions(data.statuses, data.sourceTypes);

    Object.entries(data.counts).forEach(([key, val]) => {
      const el = document.querySelector(`[data-stat="${key}"]`);
      if (el) el.textContent = String(val ?? 0);
    });

    // Follow-up alerts
    const fuContainer = document.getElementById('followup-alerts');
    const allAlerts = [
      ...data.overdueFollowUps.map((r) => ({ ...r, overdue: true })),
      ...data.upcomingFollowUps.map((r) => ({ ...r, overdue: false })),
    ];

    if (allAlerts.length === 0) {
      fuContainer.innerHTML = '<p class="empty-state">No pending or overdue follow-ups scheduled.</p>';
    } else {
      fuContainer.innerHTML = allAlerts
        .map((item) => `
          <button class="followup-item ${item.overdue ? 'followup-item--overdue' : 'followup-item--pending'}" type="button" data-open-lead="${escapeHtml(item.lead_id)}">
            <div>
              <strong>${escapeHtml(item.student_name)}</strong>
              <div style="font-size: 0.8rem; color: var(--admin-muted);">
                ${escapeHtml(item.preferred_program)} &middot; ${escapeHtml(item.phone)}
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 0.78rem; font-weight: 700; color: ${item.overdue ? '#B02A37' : '#855200'};">
                ${item.overdue ? 'OVERDUE' : 'SCHEDULED'}: ${escapeHtml(item.follow_up_date)}
              </div>
              <span class="status-badge ${statusClass(item.lead_status)}">${escapeHtml(item.lead_status)}</span>
            </div>
          </button>
        `)
        .join('');
    }

    // Program distribution chart (only rendered when records exist)
    const breakdownEl = document.getElementById('program-breakdown');
    if (!data.byProgram || data.byProgram.length === 0) {
      breakdownEl.innerHTML = '<p class="empty-state">Enquiry statistics will appear here once submissions are received.</p>';
    } else {
      const maxCount = Math.max(...data.byProgram.map((p) => p.count), 1);
      breakdownEl.innerHTML = data.byProgram
        .map((p) => `
          <div class="bar-row">
            <div class="bar-meta">
              <span>${escapeHtml(p.label)}</span>
              <strong>${p.count}</strong>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width: ${Math.round((p.count / maxCount) * 100)}%"></div>
            </div>
          </div>
        `)
        .join('');
    }

    // Recent leads table
    const recentBody = document.getElementById('recent-leads-body');
    if (!data.recentLeads || data.recentLeads.length === 0) {
      recentBody.innerHTML = '<tr><td colspan="8" class="empty-state">No enquiries received yet.</td></tr>';
    } else {
      recentBody.innerHTML = data.recentLeads
        .map((r) => `
          <tr>
            <td><span class="lead-id-code">${escapeHtml(r.lead_id)}</span></td>
            <td><strong>${escapeHtml(r.student_name)}</strong></td>
            <td>${escapeHtml(r.phone)}</td>
            <td>${escapeHtml(r.preferred_program)}</td>
            <td>${escapeHtml(r.preferred_format)}</td>
            <td><span class="status-badge ${statusClass(r.lead_status)}">${escapeHtml(r.lead_status)}</span></td>
            <td>${escapeHtml(formatDateTime(r.created_at))}</td>
            <td><button class="abtn abtn--outline abtn--sm" type="button" data-open-lead="${escapeHtml(r.lead_id)}">Open</button></td>
          </tr>
        `)
        .join('');
    }
  }

  /* ------------------------------------------------------------------------
     2. Website Enquiries Module
     ------------------------------------------------------------------------ */
  function populateFilterOptions(statuses = [], sourceTypes = []) {
    if (statuses.length > 0 && state.statuses.length === 0) {
      state.statuses = statuses;
      const filterStatus = document.getElementById('filter-status');
      const detailStatus = document.getElementById('dl-status');
      statuses.forEach((st) => {
        filterStatus?.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`);
        detailStatus?.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`);
      });
    }

    if (sourceTypes.length > 0 && state.sourceTypes.length === 0) {
      state.sourceTypes = sourceTypes;
      const filterSource = document.getElementById('filter-source');
      sourceTypes.forEach((src) => {
        filterSource?.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(src)}">${escapeHtml(src)}</option>`);
      });
    }
  }

  function buildFilterQueryString(includePagination = true) {
    const params = new URLSearchParams();
    const f = state.filters;
    if (f.search) params.set('search', f.search);
    if (f.status && f.status !== 'all') params.set('status', f.status);
    if (f.program && f.program !== 'all') params.set('program', f.program);
    if (f.sourceType && f.sourceType !== 'all') params.set('sourceType', f.sourceType);
    if (f.followUp && f.followUp !== 'all') params.set('followUp', f.followUp);
    if (f.dateFrom) params.set('dateFrom', f.dateFrom);
    if (f.dateTo) params.set('dateTo', f.dateTo);
    if (f.sort) params.set('sort', f.sort);
    if (includePagination) {
      params.set('page', String(f.page));
      params.set('pageSize', String(f.pageSize));
    }
    return params.toString();
  }

  async function loadEnquiries() {
    const qs = buildFilterQueryString(true);
    const data = await api(`/api/admin/leads?${qs}`);
    populateFilterOptions(data.statuses, data.sourceTypes);

    const tbody = document.getElementById('leads-table-body');
    if (!data.items || data.items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" class="empty-state">No enquiries match your current filters.</td></tr>';
    } else {
      tbody.innerHTML = data.items
        .map((r) => `
          <tr>
            <td><span class="lead-id-code">${escapeHtml(r.lead_id)}</span></td>
            <td><strong>${escapeHtml(r.student_name)}</strong></td>
            <td>${escapeHtml(r.phone)}</td>
            <td>${escapeHtml(r.email)}</td>
            <td>${r.age ?? '—'}</td>
            <td>${escapeHtml(r.preferred_program)}</td>
            <td>${escapeHtml(r.preferred_format)}</td>
            <td>${escapeHtml(formatDateTime(r.created_at))}</td>
            <td><span class="status-badge ${statusClass(r.lead_status)}">${escapeHtml(r.lead_status)}</span></td>
            <td><button class="abtn abtn--outline abtn--sm" type="button" data-open-lead="${escapeHtml(r.lead_id)}">Manage</button></td>
          </tr>
        `)
        .join('');
    }

    const { total, page, totalPages } = data.pagination;
    document.getElementById('pagination-info').textContent = `Showing page ${page} of ${totalPages} (${total} total enquiries)`;
    document.getElementById('prev-page-btn').disabled = page <= 1;
    document.getElementById('next-page-btn').disabled = page >= totalPages;
  }

  function syncFiltersFromDom(resetPage = true) {
    state.filters.search = document.getElementById('filter-search').value.trim();
    state.filters.status = document.getElementById('filter-status').value;
    state.filters.program = document.getElementById('filter-program').value;
    state.filters.sourceType = document.getElementById('filter-source').value;
    state.filters.followUp = document.getElementById('filter-followup').value;
    state.filters.dateFrom = document.getElementById('filter-date-from').value;
    state.filters.dateTo = document.getElementById('filter-date-to').value;
    state.filters.sort = document.getElementById('filter-sort').value;
    if (resetPage) state.filters.page = 1;
  }

  /* ------------------------------------------------------------------------
     3. Lead Detail Drawer
     ------------------------------------------------------------------------ */
  const drawerBackdrop = document.getElementById('lead-drawer-backdrop');
  const drawerAlert = document.getElementById('drawer-alert');

  async function openLeadDrawer(leadId) {
    hideAlert(drawerAlert);
    const data = await api(`/api/admin/leads/${encodeURIComponent(leadId)}`);
    const lead = data.lead;
    state.currentLeadId = lead.lead_id;

    document.getElementById('drawer-lead-id').textContent = lead.lead_id;
    document.getElementById('drawer-lead-title').textContent = lead.student_name;
    document.getElementById('dl-student-name').value = lead.student_name || '';
    document.getElementById('dl-parent-name').value = lead.parent_name || '';
    document.getElementById('dl-phone').value = lead.phone || '';
    document.getElementById('dl-email').value = lead.email || '';
    document.getElementById('dl-age').value = lead.age ?? '';
    document.getElementById('dl-program').value = lead.preferred_program || '';
    document.getElementById('dl-format').value = lead.preferred_format || '';
    document.getElementById('dl-experience').value = lead.previous_experience || '';
    document.getElementById('dl-status').value = lead.lead_status || 'New Lead';
    document.getElementById('dl-followup-date').value = lead.follow_up_date || '';
    document.getElementById('dl-followup-notes').value = lead.follow_up_notes || '';
    document.getElementById('dl-admin-notes').value = lead.admin_notes || '';

    document.getElementById('dl-message').textContent = lead.message ? lead.message : 'No message supplied.';
    document.getElementById('dl-meta').textContent = `Source: ${lead.source_type} (${lead.source_name}) · Created: ${formatDateTime(lead.created_at)} · Updated: ${formatDateTime(lead.updated_at)}`;

    const waPhone = sanitizePhoneForWa(lead.phone);
    const waText = encodeURIComponent(`Namaskaram ${lead.student_name}, thank you for enquiring with Bhavarasa Kalakshetra regarding ${lead.preferred_program}.`);
    document.getElementById('drawer-call-link').href = `tel:${lead.phone}`;
    document.getElementById('drawer-whatsapp-link').href = `https://wa.me/${waPhone}?text=${waText}`;

    const actEl = document.getElementById('dl-activities');
    actEl.innerHTML = (data.activities || [])
      .map((a) => `<li><strong>${escapeHtml(a.actor_name)}:</strong> ${escapeHtml(a.summary)} <span style="color: var(--admin-muted);">(${escapeHtml(formatDateTime(a.created_at))})</span></li>`)
      .join('');

    drawerBackdrop.classList.add('is-open');
  }

  function closeLeadDrawer() {
    drawerBackdrop.classList.remove('is-open');
    state.currentLeadId = null;
  }

  /* ------------------------------------------------------------------------
     4. Settings Module
     ------------------------------------------------------------------------ */
  async function loadSettings() {
    hideAlert(document.getElementById('settings-alert'));
    hideAlert(document.getElementById('password-alert'));
    const data = await api('/api/admin/settings');
    const s = data.settings;
    document.getElementById('set-inst-name').value = s.institutionName || '';
    document.getElementById('set-phone').value = s.contactPhone || '';
    document.getElementById('set-location').value = s.location || '';
    document.getElementById('set-default-sort').value = s.defaultLeadSort || 'newest';
  }

  /* ------------------------------------------------------------------------
     Event Wiring & Boot
     ------------------------------------------------------------------------ */
  function bindEvents() {
    document.querySelectorAll('#sidebar-nav [data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    document.getElementById('sidebar-toggle').addEventListener('click', () => {
      document.getElementById('admin-sidebar').classList.toggle('is-open');
    });

    document.getElementById('go-enquiries-btn').addEventListener('click', () => switchView('enquiries'));
    document.getElementById('go-followups-btn').addEventListener('click', () => switchView('enquiries'));

    document.getElementById('logout-btn').addEventListener('click', async () => {
      await fetch('/api/admin/logout', { method: 'POST' });
      window.location.href = '/admin/login';
    });

    // Global delegated click for opening lead details
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-open-lead]');
      if (trigger) {
        openLeadDrawer(trigger.getAttribute('data-open-lead'));
      }
    });

    // Filter controls
    document.getElementById('apply-filters-btn').addEventListener('click', () => {
      syncFiltersFromDom(true);
      loadEnquiries();
    });

    document.getElementById('filter-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        syncFiltersFromDom(true);
        loadEnquiries();
      }
    });

    ['filter-status', 'filter-program', 'filter-followup', 'filter-sort', 'filter-source', 'filter-date-from', 'filter-date-to'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        syncFiltersFromDom(true);
        loadEnquiries();
      });
    });

    document.getElementById('reset-filters-btn').addEventListener('click', () => {
      document.getElementById('filter-search').value = '';
      document.getElementById('filter-status').value = 'all';
      document.getElementById('filter-program').value = 'all';
      document.getElementById('filter-source').value = 'all';
      document.getElementById('filter-followup').value = 'all';
      document.getElementById('filter-date-from').value = '';
      document.getElementById('filter-date-to').value = '';
      document.getElementById('filter-sort').value = 'newest';
      syncFiltersFromDom(true);
      loadEnquiries();
    });

    document.getElementById('prev-page-btn').addEventListener('click', () => {
      if (state.filters.page > 1) {
        state.filters.page -= 1;
        loadEnquiries();
      }
    });

    document.getElementById('next-page-btn').addEventListener('click', () => {
      state.filters.page += 1;
      loadEnquiries();
    });

    document.getElementById('export-csv-btn').addEventListener('click', () => {
      syncFiltersFromDom(false);
      const qs = buildFilterQueryString(false);
      window.location.href = `/api/admin/leads/export.csv?${qs}`;
    });

    // Lead Drawer Close & Save/Delete
    document.getElementById('drawer-close-btn').addEventListener('click', closeLeadDrawer);
    drawerBackdrop.addEventListener('click', (e) => {
      if (e.target === drawerBackdrop) closeLeadDrawer();
    });

    document.getElementById('lead-detail-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.currentLeadId) return;
      hideAlert(drawerAlert);

      const formData = new FormData(e.target);
      const payload = Object.fromEntries(formData.entries());

      try {
        await api(`/api/admin/leads/${encodeURIComponent(state.currentLeadId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        await openLeadDrawer(state.currentLeadId);
        showAlert(drawerAlert, 'Lead details and notes updated.');
        if (state.activeView === 'dashboard') loadDashboard();
        if (state.activeView === 'enquiries') loadEnquiries();
      } catch (err) {
        showAlert(drawerAlert, err.message || 'Could not update lead.', true);
      }
    });

    document.getElementById('dl-delete-btn').addEventListener('click', async () => {
      if (!state.currentLeadId) return;
      if (!window.confirm(`Delete lead ${state.currentLeadId}? This action cannot be undone.`)) {
        return;
      }
      try {
        await api(`/api/admin/leads/${encodeURIComponent(state.currentLeadId)}`, { method: 'DELETE' });
        closeLeadDrawer();
        if (state.activeView === 'dashboard') loadDashboard();
        if (state.activeView === 'enquiries') loadEnquiries();
      } catch (err) {
        showAlert(drawerAlert, err.message || 'Could not delete lead.', true);
      }
    });

    // Settings Form
    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('settings-alert');
      hideAlert(alertEl);
      const payload = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
        showAlert(alertEl, 'Institution settings saved.');
      } catch (err) {
        showAlert(alertEl, err.message || 'Failed to save settings.', true);
      }
    });

    // Password Change Form
    document.getElementById('password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('password-alert');
      hideAlert(alertEl);
      const formData = new FormData(e.target);
      const currentPassword = formData.get('currentPassword');
      const newPassword = formData.get('newPassword');
      const confirmPassword = formData.get('confirmPassword');

      if (newPassword !== confirmPassword) {
        showAlert(alertEl, 'New password and confirmation do not match.', true);
        return;
      }

      try {
        await api('/api/admin/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        e.target.reset();
        showAlert(alertEl, 'Admin password updated successfully.');
      } catch (err) {
        showAlert(alertEl, err.message || 'Password update failed.', true);
      }
    });
  }

  async function init() {
    try {
      const me = await api('/api/admin/me');
      state.user = me.user;
      document.getElementById('admin-user-name').textContent = me.user.displayName || me.user.username;
      document.getElementById('admin-user-email').textContent = me.user.email || '';

      const settingsData = await api('/api/admin/settings');
      if (settingsData?.settings?.defaultLeadSort) {
        state.filters.sort = settingsData.settings.defaultLeadSort;
        document.getElementById('filter-sort').value = state.filters.sort;
      }

      bindEvents();
      await loadDashboard();
    } catch {
      // Redirect handled inside api() on 401
    }
  }

  init();
})();
