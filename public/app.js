'use strict';

const TOKEN_KEY = 'nagarbook_auth_token';

const CATEGORIES = [
  'All',
  'Plumber',
  'Electrician',
  'Carpenter',
  'AC & Appliance',
  'Painter',
  'Mechanic',
  'Mason & Civil',
  'Doctor / Clinic',
  'Tutor',
  'Key Maker',
  'Emergency'
];

const state = {
  tab: 'directory',
  city: 'All Cities',
  category: 'All',
  search: '',
  sort: 'rating',
  availableOnly: false,
  authMode: 'login',
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  userStats: { saved: 0, added: 0, reviews: 0 },
  bookmarks: [],
  cities: [],
  providers: [],
  savedProviders: [],
  activeProvider: null,
  editingProvider: null,
  searchTimer: null
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initials(name) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._nbToast);
  window._nbToast = setTimeout(() => el.classList.add('hidden'), 2600);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function starsSvg(rating, size = 13) {
  const filled = Math.round(Number(rating) || 0);
  let html = '<span style="display:inline-flex;align-items:center;gap:2px" aria-label="' + (Number(rating) || 0).toFixed(1) + ' stars">';
  for (let i = 1; i <= 5; i++) {
    const c = i <= filled ? 'var(--amber)' : 'var(--border-strong)';
    html += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${c}" stroke="${c}" stroke-width="1.2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  }
  return html + '</span>';
}

function statusPill(status) {
  if (status === 'Available Now') return '<span class="status-pill status-avail"><span class="status-dot"></span>Available</span>';
  if (status === 'Busy') return '<span class="status-pill status-busy"><span class="status-dot"></span>Busy</span>';
  return '<span class="status-pill status-appt"><span class="status-dot"></span>By Appt</span>';
}

async function loadSession() {
  if (!state.token) {
    state.user = null;
    state.bookmarks = [];
    return;
  }
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    state.userStats = data.stats;
    state.bookmarks = data.bookmarks || [];
  } catch {
    state.token = '';
    state.user = null;
    state.bookmarks = [];
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function loadCities() {
  const data = await api('/api/cities');
  state.cities = data.cities || [];
}

async function loadProviders() {
  const params = new URLSearchParams();
  if (state.city !== 'All Cities') params.set('city', state.city);
  if (state.category !== 'All') params.set('category', state.category);
  if (state.search.trim()) params.set('q', state.search.trim());
  if (state.availableOnly) params.set('available', '1');
  params.set('sort', state.sort);
  const data = await api(`/api/providers?${params.toString()}`);
  state.providers = data.providers || [];
}

async function loadSaved() {
  if (!state.user) {
    state.savedProviders = [];
    return;
  }
  const data = await api('/api/bookmarks');
  state.bookmarks = data.bookmarks || [];
  state.savedProviders = data.providers || [];
}

function updateChrome() {
  const citySelect = document.getElementById('city-select');
  citySelect.innerHTML =
    `<option value="All Cities">All Cities (${state.cities.length})</option>` +
    state.cities.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
  citySelect.value = state.cities.some((c) => c.name === state.city) ? state.city : 'All Cities';

  const accountEl = document.getElementById('account-trigger');
  if (state.user) {
    accountEl.innerHTML = `<span class="avatar-sm">${esc(initials(state.user.name))}</span><span>${esc(state.user.name.split(' ')[0])}</span>`;
  } else {
    accountEl.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg><span>Sign In</span>`;
  }

  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === state.tab);
  });
  document.querySelectorAll('[data-mnav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.mnav === state.tab);
  });
  const savedBadge = document.getElementById('nav-saved-badge');
  if (savedBadge) savedBadge.textContent = state.bookmarks.length ? `(${state.bookmarks.length})` : '';
}

function providerCardHtml(p) {
  const saved = state.bookmarks.includes(p.id);
  const feeText = p.visitFee === 0 ? 'Free / Quote' : `₹${p.visitFee} visit`;
  const telHref = 'tel:' + String(p.phone || '').replace(/[^+\d]/g, '');
  const waHref = p.whatsapp
    ? `https://wa.me/${p.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${p.name}, I found your contact on NagarBook.`)}`
    : '';

  return `
    <article class="card" onclick="app.openDetail('${esc(p.id)}')">
      <div class="card-top">
        <div class="provider-avatar">${esc(initials(p.name))}</div>
        <div class="provider-meta">
          <div class="provider-name-row">
            <h3 class="provider-name">${esc(p.name)}</h3>
            ${p.verified ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="var(--primary)" aria-label="Verified"><path d="M12 2l2.4 2.4 3.4-.3 1.1 3.2 2.9 1.7-.9 3.3.9 3.3-2.9 1.7-1.1 3.2-3.4-.3L12 22l-2.4-2.4-3.4.3-1.1-3.2-2.9-1.7.9-3.3-.9-3.3 2.9-1.7 1.1-3.2 3.4.3L12 2z"/><path d="m9 12 2 2 4-4" fill="none" stroke="var(--primary-ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ''}
          </div>
          <div class="provider-sub">${esc(p.category)} · ${esc(p.locality)}, ${esc(p.city)}</div>
          <div class="provider-badges">
            <span class="rating-inline">${starsSvg(p.avgRating, 12)} <span>${p.avgRating ? p.avgRating.toFixed(1) : 'New'}</span> <span class="rating-count">(${p.reviewCount})</span></span>
            ${statusPill(p.availability)}
          </div>
        </div>
        <button type="button" class="bookmark-btn ${saved ? 'saved' : ''}" aria-label="${saved ? 'Remove bookmark' : 'Save contact'}" onclick="event.stopPropagation(); app.toggleBookmark('${esc(p.id)}')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        </button>
      </div>

      ${p.skills?.length ? `<div class="skill-tags">${p.skills.slice(0, 3).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}</div>` : ''}

      <div class="card-foot">
        <div class="card-fee">${p.experience} yrs exp · <strong>${esc(feeText)}</strong></div>
        <div class="card-actions" onclick="event.stopPropagation()">
          <a href="${telHref}" class="btn btn-sm btn-primary">Call</a>
          ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener" class="btn btn-sm btn-wa">WA</a>` : ''}
        </div>
      </div>
    </article>
  `;
}

function renderDirectory() {
  const totalReviews = state.cities.reduce((sum, c) => sum + c.reviewCount, 0);
  const totalProviders = state.cities.reduce((sum, c) => sum + c.providerCount, 0);

  return `
    <section>
      <div class="page-head">
        <div>
          <h1 class="page-title">${state.city === 'All Cities' ? 'Trusted local contacts, city by city' : `Local contacts in ${esc(state.city)}`}</h1>
          <p class="page-sub">${totalProviders} saved contacts · ${state.cities.length} cities/towns · ${totalReviews} past reviews</p>
        </div>
        <button type="button" class="btn btn-primary" onclick="app.openAddModal()">+ Add Local Contact</button>
      </div>

      <div class="controls-bar">
        <div class="search-box">
          <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="search-box-input" type="search" class="search-input" value="${esc(state.search)}"
            placeholder="Search plumber, area, pincode, or skill..." oninput="app.onSearchInput(this.value)" />
        </div>
        <div class="filter-row">
          <select class="sort-select" aria-label="Sort contacts" onchange="app.setSort(this.value)">
            <option value="rating" ${state.sort === 'rating' ? 'selected' : ''}>Top Rated</option>
            <option value="reviews" ${state.sort === 'reviews' ? 'selected' : ''}>Most Reviewed</option>
            <option value="experience" ${state.sort === 'experience' ? 'selected' : ''}>Most Experienced</option>
            <option value="fee" ${state.sort === 'fee' ? 'selected' : ''}>Lowest Visit Fee</option>
            <option value="newest" ${state.sort === 'newest' ? 'selected' : ''}>Recently Added</option>
          </select>
          <button type="button" class="toggle-chip ${state.availableOnly ? 'active' : ''}" onclick="app.toggleAvailable()">Available now</button>
        </div>
      </div>

      <div class="chip-strip">
        ${CATEGORIES.map((cat) => `<button type="button" class="cat-chip ${state.category === cat ? 'active' : ''}" onclick="app.setCategory('${esc(cat)}')">${esc(cat)}</button>`).join('')}
      </div>

      <div id="results-grid" class="grid-cards">
        ${state.providers.length ? state.providers.map(providerCardHtml).join('') : `
          <div class="empty-state">
            <strong>No local contacts matched your filters</strong>
            <span class="page-sub">Clear your filters or add a new service provider for this area.</span>
            <div style="display:flex;gap:8px;margin-top:8px">
              <button type="button" class="btn btn-sm" onclick="app.resetFilters()">Reset Filters</button>
              <button type="button" class="btn btn-sm btn-primary" onclick="app.openAddModal()">+ Add Contact</button>
            </div>
          </div>
        `}
      </div>
    </section>
  `;
}

function renderCities() {
  return `
    <section>
      <div class="page-head">
        <div>
          <h1 class="page-title">Browse by City & Town</h1>
          <p class="page-sub">Pick any city to inspect saved service providers, localities, and community reviews.</p>
        </div>
        <form onsubmit="app.addCity(event)" style="display:flex;gap:8px">
          <input id="new-city-field" class="input" type="text" required placeholder="Add city or town..." style="width:190px" />
          <button type="submit" class="btn btn-primary">Add City</button>
        </form>
      </div>

      <div class="grid-cities">
        ${state.cities.map((c) => `
          <button type="button" class="city-card" onclick="app.openCity('${esc(c.name)}')">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;width:100%">
              <div>
                <div class="city-name">${esc(c.name)}</div>
                <div class="city-stats">${c.providerCount} contacts · ${c.reviewCount} reviews</div>
              </div>
              <span class="tag" style="color:var(--primary);background:var(--primary-soft)">Open</span>
            </div>
            <div class="city-stats">${c.localities.length ? 'Areas: ' + esc(c.localities.slice(0, 3).join(', ')) : 'No contacts added yet'}</div>
            <div class="skill-tags">${c.categories.slice(0, 4).map((cat) => `<span class="tag">${esc(cat)}</span>`).join('')}</div>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}

function renderSaved() {
  if (!state.user) {
    return `
      <section class="panel" style="max-width:460px;margin:24px auto;text-align:center">
        <h1 class="page-title" style="font-size:22px">Sign in to view saved contacts</h1>
        <p class="page-sub" style="margin-bottom:16px">Bookmark trusted plumbers, electricians, and emergency contacts to your account so they sync everywhere.</p>
        <button type="button" class="btn btn-primary" onclick="app.setTab('account')">Sign In / Create Account</button>
      </section>
    `;
  }
  const list = state.city === 'All Cities' ? state.savedProviders : state.savedProviders.filter((p) => p.city === state.city);
  return `
    <section>
      <div class="page-head">
        <div>
          <h1 class="page-title">Saved Contacts</h1>
          <p class="page-sub">Your personal quick-dial list stored in the NagarBook database.</p>
        </div>
      </div>
      <div class="grid-cards">
        ${list.length ? list.map(providerCardHtml).join('') : `
          <div class="empty-state">
            <strong>No saved contacts yet</strong>
            <span class="page-sub">Tap the bookmark icon on any card to save it here.</span>
            <button type="button" class="btn btn-sm btn-primary" onclick="app.setTab('directory')">Explore Directory</button>
          </div>
        `}
      </div>
    </section>
  `;
}

function renderAccount() {
  if (state.user) {
    const mine = state.providers.filter((p) => p.addedBy === state.user.id);
    return `
      <section style="max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:16px">
        <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:14px">
            <div class="provider-avatar" style="width:52px;height:52px;font-size:18px">${esc(initials(state.user.name))}</div>
            <div>
              <h1 class="page-title" style="font-size:20px">${esc(state.user.name)}</h1>
              <div class="page-sub">${esc(state.user.email)} · ${esc(state.user.city)}</div>
              ${state.user.phone ? `<div class="page-sub">${esc(state.user.phone)}</div>` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-danger" onclick="app.logout()">Sign Out</button>
        </div>

        <div class="stats-row">
          <div class="stat-box"><div class="stat-val">${state.userStats.saved}</div><div class="stat-lbl">Saved Contacts</div></div>
          <div class="stat-box"><div class="stat-val">${state.userStats.added}</div><div class="stat-lbl">Contacts Added</div></div>
          <div class="stat-box"><div class="stat-val">${state.userStats.reviews}</div><div class="stat-lbl">Reviews Posted</div></div>
        </div>

        ${mine.length ? `
          <div style="display:flex;flex-direction:column;gap:10px">
            <h2 style="margin:4px 0 0;font-size:16px;font-family:var(--font-display)">Listings You Added</h2>
            <div class="grid-cards">${mine.map(providerCardHtml).join('')}</div>
          </div>
        ` : ''}

        <div class="panel" style="display:flex;flex-direction:column;gap:10px">
          <div style="font-weight:700;font-size:14px">Privacy & Account Controls</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <a href="/privacy" target="_blank" rel="noopener" class="btn btn-sm">Privacy Policy</a>
            <a href="/delete-account" target="_blank" rel="noopener" class="btn btn-sm">Data Deletion Info</a>
            <button type="button" class="btn btn-sm btn-danger" onclick="app.deleteAccount()">Delete My Account</button>
          </div>
        </div>
      </section>
    `;
  }

  const isLogin = state.authMode === 'login';
  return `
    <section class="auth-wrap">
      <div style="text-align:center">
        <h1 class="page-title" style="font-size:24px">${isLogin ? 'Sign in to NagarBook' : 'Create your account'}</h1>
        <p class="page-sub">Save favorites, add important local contacts, and share past reviews.</p>
      </div>

      <div class="panel" style="display:flex;flex-direction:column;gap:14px">
        <div class="segmented">
          <button type="button" class="seg-btn ${isLogin ? 'active' : ''}" onclick="app.setAuthMode('login')">Sign In</button>
          <button type="button" class="seg-btn ${!isLogin ? 'active' : ''}" onclick="app.setAuthMode('signup')">Create Account</button>
        </div>

        <form class="form-grid" onsubmit="app.submitAuth(event)">
          ${!isLogin ? `
            <div class="field"><label for="auth-name">Full Name</label><input id="auth-name" class="input" required placeholder="e.g. Rohan Verma" /></div>
            <div class="field-row field-row-2">
              <div class="field"><label for="auth-phone">Phone</label><input id="auth-phone" class="input" type="tel" placeholder="+91 98..." /></div>
              <div class="field"><label for="auth-city">City / Town</label><input id="auth-city" class="input" value="${state.city !== 'All Cities' ? esc(state.city) : 'Jaipur'}" /></div>
            </div>
          ` : ''}
          <div class="field"><label for="auth-email">Email</label><input id="auth-email" class="input" type="email" required placeholder="you@example.com" /></div>
          <div class="field"><label for="auth-password">Password</label><input id="auth-password" class="input" type="password" required minlength="4" placeholder="••••••••" /></div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px">${isLogin ? 'Sign In' : 'Create Account'}</button>
        </form>

        <button type="button" class="btn" style="width:100%" onclick="app.demoLogin()">Quick Demo Login (demo@nagarbook.in)</button>
        <div style="display:flex;justify-content:center;gap:14px;font-size:12px;color:var(--ink-muted)">
          <a href="/privacy" target="_blank" rel="noopener" style="text-decoration:underline">Privacy Policy</a>
          <a href="/delete-account" target="_blank" rel="noopener" style="text-decoration:underline">Delete Account</a>
        </div>
      </div>
    </section>
  `;
}

function render() {
  updateChrome();
  const main = document.getElementById('main-view');
  if (state.tab === 'directory') main.innerHTML = renderDirectory();
  else if (state.tab === 'cities') main.innerHTML = renderCities();
  else if (state.tab === 'saved') main.innerHTML = renderSaved();
  else if (state.tab === 'account') main.innerHTML = renderAccount();
}

function renderDetailSheet(p) {
  const saved = state.bookmarks.includes(p.id);
  const canEdit = state.user && p.addedBy === state.user.id;
  const revs = p.reviews || [];
  const telHref = 'tel:' + String(p.phone || '').replace(/[^+\d]/g, '');
  const waHref = p.whatsapp
    ? `https://wa.me/${p.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${p.name}, I found your details on NagarBook.`)}`
    : '';
  const bars = [5, 4, 3, 2, 1].map((s) => ({ s, n: revs.filter((r) => Number(r.rating) === s).length }));

  document.getElementById('detail-sheet').innerHTML = `
    <div class="sheet-head">
      <span class="page-sub" style="margin:0;font-weight:600">${esc(p.category)} · ${esc(p.city)}</span>
      <div style="display:flex;align-items:center;gap:6px">
        ${canEdit ? `<button type="button" class="btn btn-sm" onclick="app.openEditModal('${esc(p.id)}')">Edit</button>` : ''}
        ${canEdit ? `<button type="button" class="btn btn-sm btn-danger" onclick="app.deleteProvider('${esc(p.id)}')">Delete</button>` : ''}
        <button type="button" class="bookmark-btn" aria-label="Close" onclick="app.closeDetail()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
    </div>

    <div class="sheet-body">
      <div style="display:flex;align-items:flex-start;gap:14px">
        <div class="provider-avatar" style="width:58px;height:58px;font-size:20px">${esc(initials(p.name))}</div>
        <div style="flex:1;min-width:0">
          <div class="provider-name-row">
            <h2 style="margin:0;font-family:var(--font-display);font-size:20px">${esc(p.name)}</h2>
            ${p.verified ? `<span class="tag" style="color:var(--primary);background:var(--primary-soft)">Verified</span>` : ''}
          </div>
          ${p.businessName ? `<div class="provider-sub">${esc(p.businessName)}</div>` : ''}
          <div class="provider-badges">
            <span class="rating-inline">${starsSvg(p.avgRating, 14)} ${p.avgRating ? p.avgRating.toFixed(1) : 'New'} <span class="rating-count">(${revs.length} reviews)</span></span>
            ${statusPill(p.availability)}
          </div>
        </div>
      </div>

      <div class="action-grid">
        <a href="${telHref}" class="btn btn-primary">Call Now</a>
        ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener" class="btn btn-wa">WhatsApp</a>` : `<button type="button" class="btn" disabled style="opacity:0.5">No WhatsApp</button>`}
        <button type="button" class="btn" onclick="app.copy('${esc(p.phone)}', 'Phone')">Copy Phone</button>
        <button type="button" class="btn" onclick="app.toggleBookmark('${esc(p.id)}')">${saved ? 'Saved ✓' : 'Save Contact'}</button>
      </div>

      <div class="detail-grid">
        <div><span class="detail-label">Primary Phone</span><span class="detail-val">${esc(p.phone)}</span></div>
        ${p.altPhone ? `<div><span class="detail-label">Alternate Phone</span><span class="detail-val">${esc(p.altPhone)}</span></div>` : ''}
        <div><span class="detail-label">Working Hours</span><span class="detail-val">${esc(p.hours || 'Call to confirm')}</span></div>
        <div><span class="detail-label">Experience & Visit Fee</span><span class="detail-val">${p.experience} yrs · ${p.visitFee === 0 ? 'Free / On Quote' : '₹' + p.visitFee}</span></div>
        ${p.email ? `<div><span class="detail-label">Email</span><span class="detail-val">${esc(p.email)}</span></div>` : ''}
        ${p.languages?.length ? `<div><span class="detail-label">Languages</span><span class="detail-val">${esc(p.languages.join(', '))}</span></div>` : ''}
        <div style="grid-column:1/-1;padding-top:10px;border-top:1px solid var(--border)">
          <span class="detail-label">Full Address</span>
          <span class="detail-val">${esc(p.address)}${p.landmark ? ' · Landmark: ' + esc(p.landmark) : ''}<br>${esc(p.locality)}, ${esc(p.city)}${p.pincode ? ' – ' + esc(p.pincode) : ''}</span>
        </div>
        ${p.about ? `<div style="grid-column:1/-1;padding-top:10px;border-top:1px solid var(--border);color:var(--ink-muted)">${esc(p.about)}</div>` : ''}
      </div>

      ${p.skills?.length ? `<div><div class="detail-label" style="margin-bottom:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em">Services & Skills</div><div class="skill-tags">${p.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join('')}</div></div>` : ''}

      <div style="border-top:1px solid var(--border);padding-top:16px;display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <h3 style="margin:0;font-family:var(--font-display);font-size:16px">Past Reviews (${revs.length})</h3>
          <span class="page-sub" style="margin:0">Average ${p.avgRating ? p.avgRating.toFixed(1) : '—'} / 5</span>
        </div>

        ${revs.length ? `
          <div class="rating-bars">
            ${bars.map((b) => {
              const pct = Math.round((b.n / revs.length) * 100);
              return `<div class="rbar-row"><span style="width:24px">${b.s}★</span><div class="rbar-track"><div class="rbar-fill" style="width:${pct}%"></div></div><span style="width:20px;text-align:right">${b.n}</span></div>`;
            }).join('')}
          </div>
        ` : ''}

        <form class="panel" style="padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg)" onsubmit="app.submitReview(event, '${esc(p.id)}')">
          <div style="font-size:12.5px;font-weight:700">${state.user ? `Write a review as ${esc(state.user.name)}` : 'Sign in to post a review'}</div>
          <div class="field-row field-row-2">
            <select id="rev-rating" class="input">
              <option value="5">★★★★★ — Excellent (5)</option>
              <option value="4">★★★★☆ — Good (4)</option>
              <option value="3">★★★☆☆ — Average (3)</option>
              <option value="2">★★☆☆☆ — Below Average (2)</option>
              <option value="1">★☆☆☆☆ — Poor (1)</option>
            </select>
            <input id="rev-tag" class="input" placeholder="Work done (e.g. Tap Repair)" />
          </div>
          <textarea id="rev-comment" class="input" required placeholder="Share punctuality, pricing, and quality of work..."></textarea>
          <div><button type="submit" class="btn btn-sm btn-primary">Post Review</button></div>
        </form>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${revs.length ? revs.map((r) => `
            <div class="review-card">
              <div class="review-head">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong>${esc(r.author)}</strong>
                  ${starsSvg(r.rating, 11)}
                  ${r.tag ? `<span class="tag">${esc(r.tag)}</span>` : ''}
                </div>
                <span class="page-sub" style="margin:0">${esc(r.date)}</span>
              </div>
              <p class="review-text">${esc(r.comment)}</p>
            </div>
          `).join('') : '<p class="page-sub" style="text-align:center">No reviews yet. Share the first review!</p>'}
        </div>

        <div style="display:flex;justify-content:center;padding-top:8px;border-top:1px solid var(--border)">
          <button type="button" class="btn btn-sm" style="color:var(--ink-muted)" onclick="app.reportListing('${esc(p.id)}')">Report inaccurate or abusive listing</button>
        </div>
      </div>
    </div>
  `;
}

function renderFormSheet(p) {
  const isEdit = Boolean(p);
  const cats = CATEGORIES.filter((c) => c !== 'All');
  document.getElementById('form-sheet').innerHTML = `
    <div class="sheet-head">
      <h2 style="margin:0;font-family:var(--font-display);font-size:17px">${isEdit ? 'Edit Local Contact' : 'Add Important Local Contact'}</h2>
      <button type="button" class="bookmark-btn" aria-label="Close" onclick="app.closeForm()">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>

    <form class="sheet-body form-grid" onsubmit="app.saveProvider(event)">
      <div class="field-row field-row-2">
        <div class="field"><label for="f-name">Full Name *</label><input id="f-name" class="input" required value="${esc(p?.name || '')}" placeholder="e.g. Suresh Kumawat" /></div>
        <div class="field"><label for="f-biz">Shop / Business Name</label><input id="f-biz" class="input" value="${esc(p?.businessName || '')}" placeholder="Optional" /></div>
      </div>
      <div class="field-row field-row-2">
        <div class="field"><label for="f-cat">Category *</label><select id="f-cat" class="input">${cats.map((c) => `<option value="${esc(c)}" ${(p?.category || 'Plumber') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="field"><label for="f-avail">Availability</label><select id="f-avail" class="input">${['Available Now', 'By Appointment', 'Busy'].map((a) => `<option value="${a}" ${(p?.availability || 'Available Now') === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
      </div>
      <div class="field-row field-row-3">
        <div class="field">
          <label for="f-city">City / Town *</label>
          <input id="f-city" class="input" list="city-datalist" required value="${esc(p?.city || (state.city !== 'All Cities' ? state.city : ''))}" placeholder="e.g. Jaipur" />
          <datalist id="city-datalist">${state.cities.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>
        </div>
        <div class="field"><label for="f-locality">Area / Locality *</label><input id="f-locality" class="input" required value="${esc(p?.locality || '')}" placeholder="e.g. Malviya Nagar" /></div>
        <div class="field"><label for="f-pin">Pincode</label><input id="f-pin" class="input" value="${esc(p?.pincode || '')}" placeholder="302017" /></div>
      </div>
      <div class="field-row field-row-2">
        <div class="field"><label for="f-addr">Full Address *</label><input id="f-addr" class="input" required value="${esc(p?.address || '')}" placeholder="Shop / House no., street" /></div>
        <div class="field"><label for="f-landmark">Landmark</label><input id="f-landmark" class="input" value="${esc(p?.landmark || '')}" placeholder="Near square / ATM" /></div>
      </div>
      <div class="field-row field-row-3">
        <div class="field"><label for="f-phone">Phone *</label><input id="f-phone" class="input" type="tel" required value="${esc(p?.phone || '')}" placeholder="+91 98..." /></div>
        <div class="field"><label for="f-alt">Alt Phone</label><input id="f-alt" class="input" type="tel" value="${esc(p?.altPhone || '')}" placeholder="Optional" /></div>
        <div class="field"><label for="f-wa">WhatsApp No.</label><input id="f-wa" class="input" type="tel" value="${esc(p?.whatsapp || '')}" placeholder="9198..." /></div>
      </div>
      <div class="field-row field-row-3">
        <div class="field"><label for="f-exp">Experience (yrs)</label><input id="f-exp" class="input" type="number" min="0" value="${esc(p?.experience ?? 5)}" /></div>
        <div class="field"><label for="f-fee">Visit Fee (₹)</label><input id="f-fee" class="input" type="number" min="0" value="${esc(p?.visitFee ?? 200)}" /></div>
        <div class="field"><label for="f-hours">Hours</label><input id="f-hours" class="input" value="${esc(p?.hours || '9:00 AM – 8:00 PM')}" /></div>
      </div>
      <div class="field"><label for="f-skills">Skills / Services (comma separated)</label><input id="f-skills" class="input" value="${esc((p?.skills || []).join(', '))}" placeholder="Leak Repair, Geyser Fitting" /></div>
      <div class="field"><label for="f-lang">Languages (comma separated)</label><input id="f-lang" class="input" value="${esc((p?.languages || ['Hindi']).join(', '))}" /></div>
      <div class="field"><label for="f-about">About / Notes</label><textarea id="f-about" class="input" placeholder="Specialties, coverage area, notes...">${esc(p?.about || '')}</textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:10px;border-top:1px solid var(--border)">
        <button type="button" class="btn" onclick="app.closeForm()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save Contact'}</button>
      </div>
    </form>
  `;
}

const app = {
  async init() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    try {
      await loadSession();
      await Promise.all([loadCities(), loadProviders()]);
      if (state.user) await loadSaved();
    } catch (err) {
      toast('Could not load directory: ' + err.message);
    }
    render();
  },
  async setTab(tab) {
    state.tab = tab;
    render();
    try {
      if (tab === 'cities') await loadCities();
      if (tab === 'saved') await loadSaved();
      if (tab === 'directory') await loadProviders();
      if (tab === 'account' && state.user) {
        await Promise.all([loadSession(), loadProviders()]);
      }
      render();
    } catch (err) {
      toast(err.message);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  async setCity(city) {
    state.city = city;
    try {
      await loadProviders();
    } catch (err) {
      toast(err.message);
    }
    render();
  },
  async openCity(city) {
    state.city = city;
    state.category = 'All';
    state.tab = 'directory';
    try {
      await loadProviders();
    } catch (err) {
      toast(err.message);
    }
    render();
  },
  async setCategory(cat) {
    state.category = cat;
    try {
      await loadProviders();
    } catch (err) {
      toast(err.message);
    }
    render();
  },
  async setSort(sort) {
    state.sort = sort;
    try {
      await loadProviders();
    } catch (err) {
      toast(err.message);
    }
    render();
  },
  async toggleAvailable() {
    state.availableOnly = !state.availableOnly;
    try {
      await loadProviders();
    } catch (err) {
      toast(err.message);
    }
    render();
  },
  onSearchInput(val) {
    state.search = val;
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(async () => {
      await loadProviders();
      const grid = document.getElementById('results-grid');
      if (grid) {
        grid.innerHTML = state.providers.length
          ? state.providers.map(providerCardHtml).join('')
          : '<div class="empty-state"><strong>No contacts matched your search</strong><button type="button" class="btn btn-sm" onclick="app.resetFilters()">Reset Filters</button></div>';
      }
    }, 180);
  },
  async resetFilters() {
    state.city = 'All Cities';
    state.category = 'All';
    state.search = '';
    state.availableOnly = false;
    await loadProviders();
    render();
  },
  setAuthMode(mode) {
    state.authMode = mode;
    render();
  },
  async submitAuth(e) {
    e.preventDefault();
    try {
      const email = document.getElementById('auth-email').value.trim();
      const password = document.getElementById('auth-password').value;
      const endpoint = state.authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = state.authMode === 'login'
        ? { email, password }
        : {
            name: document.getElementById('auth-name').value.trim(),
            phone: document.getElementById('auth-phone').value.trim(),
            city: document.getElementById('auth-city').value.trim(),
            email,
            password
          };
      const data = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      state.token = data.token;
      localStorage.setItem(TOKEN_KEY, data.token);
      await Promise.all([loadSession(), loadCities(), loadProviders(), loadSaved()]);
      toast(`Welcome, ${state.user.name.split(' ')[0]}!`);
      state.tab = 'directory';
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async demoLogin() {
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'demo@nagarbook.in', password: 'demo1234' })
      });
      state.token = data.token;
      localStorage.setItem(TOKEN_KEY, data.token);
      await Promise.all([loadSession(), loadSaved(), loadProviders()]);
      toast('Signed in as Aarav Sharma (Demo)');
      state.tab = 'directory';
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async logout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    state.token = '';
    state.user = null;
    state.bookmarks = [];
    state.savedProviders = [];
    localStorage.removeItem(TOKEN_KEY);
    toast('Signed out');
    render();
  },
  async addCity(e) {
    e.preventDefault();
    const field = document.getElementById('new-city-field');
    const name = field.value.trim();
    if (!name) return;
    try {
      const data = await api('/api/cities', { method: 'POST', body: JSON.stringify({ name }) });
      await loadCities();
      toast(data.existed ? `${data.name} is already listed` : `Added ${data.name}`);
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async toggleBookmark(id) {
    if (!state.user) {
      toast('Sign in to save contacts');
      app.closeDetail();
      app.setTab('account');
      return;
    }
    try {
      const data = await api(`/api/bookmarks/${encodeURIComponent(id)}`, { method: 'POST' });
      state.bookmarks = data.bookmarks || [];
      state.userStats.saved = state.bookmarks.length;
      if (state.tab === 'saved') await loadSaved();
      toast(data.saved ? 'Saved to your contacts' : 'Removed from saved');
      render();
      if (state.activeProvider && state.activeProvider.id === id) renderDetailSheet(state.activeProvider);
    } catch (err) {
      toast(err.message);
    }
  },
  async openDetail(id) {
    try {
      const data = await api(`/api/providers/${encodeURIComponent(id)}`);
      state.activeProvider = data.provider;
      renderDetailSheet(data.provider);
      document.getElementById('detail-overlay').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    } catch (err) {
      toast(err.message);
    }
  },
  closeDetail() {
    state.activeProvider = null;
    document.getElementById('detail-overlay').classList.add('hidden');
    document.body.style.overflow = '';
  },
  openAddModal() {
    if (!state.user) {
      toast('Please sign in first to add contacts');
      app.setTab('account');
      return;
    }
    state.editingProvider = null;
    renderFormSheet(null);
    document.getElementById('form-overlay').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  },
  async openEditModal(id) {
    try {
      const data = await api(`/api/providers/${encodeURIComponent(id)}`);
      app.closeDetail();
      state.editingProvider = data.provider;
      renderFormSheet(data.provider);
      document.getElementById('form-overlay').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    } catch (err) {
      toast(err.message);
    }
  },
  closeForm() {
    state.editingProvider = null;
    document.getElementById('form-overlay').classList.add('hidden');
    document.body.style.overflow = '';
  },
  async saveProvider(e) {
    e.preventDefault();
    const payload = {
      name: document.getElementById('f-name').value.trim(),
      businessName: document.getElementById('f-biz').value.trim(),
      category: document.getElementById('f-cat').value,
      availability: document.getElementById('f-avail').value,
      city: document.getElementById('f-city').value.trim(),
      locality: document.getElementById('f-locality').value.trim(),
      pincode: document.getElementById('f-pin').value.trim(),
      address: document.getElementById('f-addr').value.trim(),
      landmark: document.getElementById('f-landmark').value.trim(),
      phone: document.getElementById('f-phone').value.trim(),
      altPhone: document.getElementById('f-alt').value.trim(),
      whatsapp: document.getElementById('f-wa').value.trim(),
      experience: Number(document.getElementById('f-exp').value) || 0,
      visitFee: Number(document.getElementById('f-fee').value) || 0,
      hours: document.getElementById('f-hours').value.trim(),
      skills: document.getElementById('f-skills').value.split(',').map((s) => s.trim()).filter(Boolean),
      languages: document.getElementById('f-lang').value.split(',').map((s) => s.trim()).filter(Boolean),
      about: document.getElementById('f-about').value.trim()
    };
    try {
      if (state.editingProvider) {
        await api(`/api/providers/${encodeURIComponent(state.editingProvider.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Contact updated');
      } else {
        await api('/api/providers', { method: 'POST', body: JSON.stringify(payload) });
        toast(`${payload.name} saved to ${payload.city}`);
      }
      app.closeForm();
      await Promise.all([loadCities(), loadProviders(), loadSession()]);
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async deleteProvider(id) {
    if (!confirm('Delete this contact permanently?')) return;
    try {
      await api(`/api/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      app.closeDetail();
      await Promise.all([loadCities(), loadProviders(), loadSession(), loadSaved()]);
      toast('Contact deleted');
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async submitReview(e, id) {
    e.preventDefault();
    if (!state.user) {
      toast('Please sign in first to post a review');
      app.closeDetail();
      app.setTab('account');
      return;
    }
    try {
      const payload = {
        rating: Number(document.getElementById('rev-rating').value),
        tag: document.getElementById('rev-tag').value.trim(),
        comment: document.getElementById('rev-comment').value.trim()
      };
      const data = await api(`/api/providers/${encodeURIComponent(id)}/reviews`, { method: 'POST', body: JSON.stringify(payload) });
      state.activeProvider = data.provider;
      renderDetailSheet(data.provider);
      await Promise.all([loadProviders(), loadCities(), loadSession()]);
      toast('Review posted!');
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  async reportListing(id) {
    const reason = prompt('Why are you reporting this listing?\n(e.g., Wrong phone number, Spam/Fake, Abusive content)');
    if (!reason || !reason.trim()) return;
    try {
      await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ providerId: id, reason: reason.trim() })
      });
      toast('Report submitted for review. Thank you!');
    } catch (err) {
      toast(err.message);
    }
  },
  async deleteAccount() {
    if (!confirm('Permanently delete your account, saved contacts, and profile data? This cannot be undone.')) return;
    try {
      await api('/api/auth/me', { method: 'DELETE' });
      state.token = '';
      state.user = null;
      state.bookmarks = [];
      state.savedProviders = [];
      localStorage.removeItem(TOKEN_KEY);
      toast('Your account has been permanently deleted.');
      await loadProviders();
      state.tab = 'directory';
      render();
    } catch (err) {
      toast(err.message);
    }
  },
  copy(text, label) {
    navigator.clipboard?.writeText(text).then(() => toast(`${label} copied`)).catch(() => toast(text));
  }
};

window.app = app;
app.init();
