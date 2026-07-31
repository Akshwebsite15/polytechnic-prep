/* ============================================================================
   STUDENT LIFE MODULE — Bihar Polytechnic Hub
   Adds the "living away from home" side of student life:
     🏠 Flat & Room Search        (shared listings)
     💼 Part-Time Jobs & Tuition  (shared listings)
     🍽️ Mess Management           (shared messes + personal meal/fee tracker)
     👨‍🍳 Maid & Catering Services  (shared listings)
     💰 Expense & Financial Tracker (private, on-device)
     📊 Budget Analytics          (private, on-device)
     📍 Nearby Accommodation      (live map data from OpenStreetMap)

   Listings use the same shared cloud DB helper as the rest of the app, so
   anything a student posts shows up for every other student on every device.
   Money data stays on the device (nobody's spending should be public).
   ========================================================================= */

(function(){
  const SL_LS = {
    expenses: 'beu_expenses',
    budget: 'beu_budget',
    messLog: 'beu_mess_log',
  };

  const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const monthKey = d => (d || todayISO()).slice(0, 7);
  const who = () => (store.get(LS.studentName, '') || 'Anonymous student');
  const esc = s => escapeHtml(String(s == null ? '' : s));

  /* ======================= GENERIC SHARED LISTING BOARD ==================== */
  /* Each board = one shared collection + one post form + one filterable list. */
  function board(cfg){
    const state = { items: [], q: '', loaded: false };

    async function load(force){
      if(state.loaded && !force) return;
      state.items = await DB.list(cfg.collection, cfg.localKey);
      state.loaded = true;
    }

    function matches(it){
      if(!state.q) return true;
      const hay = cfg.fields.map(f => it[f.id] || '').join(' ').toLowerCase();
      return hay.includes(state.q.toLowerCase());
    }

    function render(){
      const list = $('#' + cfg.listId);
      if(!list) return;
      const items = state.items.filter(matches);
      list.innerHTML = items.length ? items.map(it => `
        <div class="card mt-8">
          <div class="flex gap-8" style="justify-content:space-between; align-items:flex-start;">
            <div>
              <h3 style="font-size:.95rem;">${esc(it.title)}</h3>
              <p class="muted" style="font-size:.72rem;">${cfg.meta(it).filter(Boolean).map(esc).join(' · ')}</p>
            </div>
            ${it.price ? `<span class="badge">${esc(money(it.price))}${cfg.priceSuffix || ''}</span>` : ''}
          </div>
          ${it.desc ? `<p class="mt-8" style="font-size:.84rem;">${esc(it.desc)}</p>` : ''}
          <p class="muted mt-8" style="font-size:.72rem;">Posted by ${esc(it.postedBy || 'Anonymous')} · ${esc((it.date || '').slice(0, 10))}</p>
          ${it.contact ? `<a class="btn btn-primary btn-sm mt-8" href="tel:${esc(it.contact)}">📞 Contact ${esc(it.contact)}</a>` : ''}
        </div>
      `).join('') : `<p class="muted">${esc(cfg.empty)}</p>`;
    }

    async function submit(){
      const data = {};
      for(const f of cfg.fields){
        const el = $('#' + cfg.formPrefix + f.id);
        data[f.id] = el ? el.value.trim() : '';
        if(f.required && !data[f.id]){ toast('Please fill: ' + f.label); return; }
      }
      const btn = $('#' + cfg.submitId);
      btn.disabled = true; btn.textContent = 'Posting…';
      try{
        await DB.add(cfg.collection, cfg.localKey, { ...data, postedBy: who(), date: new Date().toISOString() });
        toast('Posted — every student can see it now');
        cfg.fields.forEach(f => { const el = $('#' + cfg.formPrefix + f.id); if(el && el.tagName !== 'SELECT') el.value = ''; });
        await load(true); render();
      }catch(err){
        console.error(err); toast('Could not post — try again');
      }finally{
        btn.disabled = false; btn.textContent = cfg.submitLabel;
      }
    }

    function init(){
      const btn = $('#' + cfg.submitId);
      if(btn) btn.addEventListener('click', submit);
      const search = $('#' + cfg.searchId);
      if(search) search.addEventListener('input', () => { state.q = search.value; render(); });
      load().then(render);
    }

    return { init, refresh: () => load(true).then(render) };
  }

  const flatBoard = board({
    collection: 'flatListings', localKey: 'beu_flat_listings',
    formPrefix: 'flat', listId: 'flatList', submitId: 'flatSubmitBtn', searchId: 'flatSearch',
    submitLabel: 'Post Room / Flat',
    empty: 'No rooms or flats posted yet. Be the first to list one.',
    priceSuffix: '/mo',
    fields: [
      { id: 'title', label: 'Title', required: true },
      { id: 'type', label: 'Type' },
      { id: 'city', label: 'Area / City', required: true },
      { id: 'price', label: 'Rent' },
      { id: 'contact', label: 'Contact' },
      { id: 'desc', label: 'Details' },
    ],
    meta: it => [it.type, it.city, it.desc ? null : null],
  });

  const jobBoard = board({
    collection: 'partTimeJobs', localKey: 'beu_parttime_jobs',
    formPrefix: 'ptj', listId: 'ptjList', submitId: 'ptjSubmitBtn', searchId: 'ptjSearch',
    submitLabel: 'Post Opening',
    empty: 'No part-time work or tuition posted yet.',
    priceSuffix: '/mo',
    fields: [
      { id: 'title', label: 'Role / Subject', required: true },
      { id: 'type', label: 'Type' },
      { id: 'city', label: 'Location', required: true },
      { id: 'price', label: 'Pay' },
      { id: 'contact', label: 'Contact' },
      { id: 'desc', label: 'Details' },
    ],
    meta: it => [it.type, it.city],
  });

  const messBoard = board({
    collection: 'messListings', localKey: 'beu_mess_listings',
    formPrefix: 'mess', listId: 'messList', submitId: 'messSubmitBtn', searchId: 'messSearch',
    submitLabel: 'Add Mess / Tiffin',
    empty: 'No mess or tiffin service listed yet.',
    priceSuffix: '/mo',
    fields: [
      { id: 'title', label: 'Mess name', required: true },
      { id: 'type', label: 'Food type' },
      { id: 'city', label: 'Area', required: true },
      { id: 'price', label: 'Monthly fee' },
      { id: 'contact', label: 'Contact' },
      { id: 'desc', label: 'Menu / timings' },
    ],
    meta: it => [it.type, it.city],
  });

  const serviceBoard = board({
    collection: 'homeServices', localKey: 'beu_home_services',
    formPrefix: 'svc', listId: 'svcList', submitId: 'svcSubmitBtn', searchId: 'svcSearch',
    submitLabel: 'Add Service Provider',
    empty: 'No maid, cook or catering service listed yet.',
    priceSuffix: '',
    fields: [
      { id: 'title', label: 'Name', required: true },
      { id: 'type', label: 'Service' },
      { id: 'city', label: 'Area', required: true },
      { id: 'price', label: 'Charges' },
      { id: 'contact', label: 'Contact' },
      { id: 'desc', label: 'Work details / timings' },
    ],
    meta: it => [it.type, it.city],
  });

  /* ============================ MESS MEAL TRACKER ========================= */
  /* Personal side of mess management: tick the meals you actually ate, and
     the page works out what you owe at your per-meal rate this month. */
  function messLog(){ return store.get(SL_LS.messLog, { rate: 60, days: {} }); }

  function initMessTracker(){
    const rate = $('#messRate'), date = $('#messDate');
    if(!rate) return;
    const log = messLog();
    rate.value = log.rate;
    date.value = todayISO();
    rate.addEventListener('change', () => { const l = messLog(); l.rate = Number(rate.value) || 0; store.set(SL_LS.messLog, l); renderMessTracker(); });
    date.addEventListener('change', renderMessTracker);
    $$('.mess-meal-btn').forEach(b => b.addEventListener('click', () => {
      const l = messLog();
      const d = date.value || todayISO();
      l.days[d] = l.days[d] || {};
      l.days[d][b.dataset.meal] = !l.days[d][b.dataset.meal];
      store.set(SL_LS.messLog, l);
      renderMessTracker();
    }));
    renderMessTracker();
  }

  function renderMessTracker(){
    const wrap = $('#messSummary');
    if(!wrap) return;
    const l = messLog();
    const d = ($('#messDate') && $('#messDate').value) || todayISO();
    const today = l.days[d] || {};
    $$('.mess-meal-btn').forEach(b => {
      const on = !!today[b.dataset.meal];
      b.classList.toggle('btn-primary', on);
      b.classList.toggle('btn-ghost', !on);
    });
    const mk = monthKey(d);
    let meals = 0, skipped = 0;
    Object.keys(l.days).filter(k => k.startsWith(mk)).forEach(k => {
      ['breakfast', 'lunch', 'dinner'].forEach(m => { if(l.days[k][m]) meals++; else skipped++; });
    });
    wrap.innerHTML = `
      <div class="form-row cols-3">
        <div class="card"><p class="muted" style="font-size:.72rem;">Meals eaten (${esc(mk)})</p><h3>${meals}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">Meals skipped</p><h3>${skipped}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">Estimated bill</p><h3>${money(meals * (l.rate || 0))}</h3></div>
      </div>`;
  }

  /* ========================= EXPENSE & BUDGET ============================= */
  const CATEGORIES = ['Mess/Food', 'Rent', 'Travel', 'Books/Study', 'Mobile/Internet', 'Laundry', 'Fun', 'Other'];

  function expenses(){ return store.get(SL_LS.expenses, []); }
  function saveExpenses(v){ store.set(SL_LS.expenses, v); }
  function budget(){ return store.get(SL_LS.budget, { monthly: 0 }); }

  function initExpenses(){
    const cat = $('#expCat');
    if(!cat) return;
    cat.innerHTML = CATEGORIES.map(c => `<option>${c}</option>`).join('');
    $('#expDate').value = todayISO();
    $('#expAddBtn').addEventListener('click', () => {
      const amt = Number($('#expAmount').value);
      if(!amt || amt <= 0){ toast('Enter an amount'); return; }
      const items = expenses();
      items.push({
        id: 'e_' + Date.now(),
        amount: amt,
        cat: $('#expCat').value,
        note: $('#expNote').value.trim(),
        date: $('#expDate').value || todayISO(),
      });
      saveExpenses(items);
      $('#expAmount').value = ''; $('#expNote').value = '';
      toast('Expense saved');
      renderExpenses(); renderBudget();
    });
    const bIn = $('#budgetMonthly');
    bIn.value = budget().monthly || '';
    bIn.addEventListener('change', () => { store.set(SL_LS.budget, { monthly: Number(bIn.value) || 0 }); renderBudget(); });
    renderExpenses();
  }

  function renderExpenses(){
    const list = $('#expList');
    if(!list) return;
    const mk = monthKey();
    const items = expenses().slice().sort((a, b) => b.date.localeCompare(a.date));
    const thisMonth = items.filter(i => monthKey(i.date) === mk);
    const total = thisMonth.reduce((s, i) => s + i.amount, 0);
    const b = budget().monthly || 0;
    $('#expSummary').innerHTML = `
      <div class="form-row cols-3">
        <div class="card"><p class="muted" style="font-size:.72rem;">Spent this month</p><h3>${money(total)}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">Monthly budget</p><h3>${b ? money(b) : '—'}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">${b && total > b ? 'Over budget by' : 'Left to spend'}</p><h3 style="color:${b && total > b ? 'var(--danger)' : 'inherit'};">${b ? money(Math.abs(b - total)) : '—'}</h3></div>
      </div>`;
    list.innerHTML = items.length ? items.slice(0, 60).map(i => `
      <div class="card mt-8" style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <div>
          <h3 style="font-size:.88rem;">${esc(i.cat)}${i.note ? ' — ' + esc(i.note) : ''}</h3>
          <p class="muted" style="font-size:.72rem;">${esc(i.date)}</p>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <strong>${money(i.amount)}</strong>
          <button class="btn btn-ghost btn-sm exp-del" data-id="${esc(i.id)}" style="color:var(--danger);">✕</button>
        </div>
      </div>`).join('') : '<p class="muted">No expenses added yet. Track your first one above.</p>';
    $$('.exp-del').forEach(btn => btn.addEventListener('click', () => {
      saveExpenses(expenses().filter(e => e.id !== btn.dataset.id));
      renderExpenses(); renderBudget();
    }));
  }

  function renderBudget(){
    const wrap = $('#budgetAnalytics');
    if(!wrap) return;
    const items = expenses();
    if(!items.length){ wrap.innerHTML = '<p class="muted">Add a few expenses in the tracker and your analytics will build up here.</p>'; return; }

    const mk = monthKey();
    const month = items.filter(i => monthKey(i.date) === mk);
    const total = month.reduce((s, i) => s + i.amount, 0) || 1;
    const byCat = CATEGORIES.map(c => ({ c, v: month.filter(i => i.cat === c).reduce((s, i) => s + i.amount, 0) }))
      .filter(x => x.v > 0).sort((a, b) => b.v - a.v);

    // Last 6 months trend
    const months = [];
    const now = new Date();
    for(let k = 5; k >= 0; k--){
      const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      const key = d.toISOString().slice(0, 7);
      months.push({ key, label: d.toLocaleString('en-IN', { month: 'short' }), v: items.filter(i => monthKey(i.date) === key).reduce((s, i) => s + i.amount, 0) });
    }
    const peak = Math.max(...months.map(m => m.v), 1);
    const b = budget().monthly || 0;
    const daysIn = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const perDay = total / Math.max(now.getDate(), 1);
    const projected = perDay * daysIn;

    wrap.innerHTML = `
      <div class="form-row cols-3">
        <div class="card"><p class="muted" style="font-size:.72rem;">Avg per day</p><h3>${money(perDay)}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">Projected month-end</p><h3>${money(projected)}</h3></div>
        <div class="card"><p class="muted" style="font-size:.72rem;">Biggest category</p><h3 style="font-size:1rem;">${byCat[0] ? esc(byCat[0].c) : '—'}</h3></div>
      </div>

      <div class="card mt-16">
        <h3 style="font-size:.95rem;">Where your money went this month</h3>
        ${byCat.map(x => `
          <div class="mt-8">
            <div style="display:flex; justify-content:space-between; font-size:.8rem;"><span>${esc(x.c)}</span><span>${money(x.v)} · ${Math.round(x.v / total * 100)}%</span></div>
            <div style="height:8px; border-radius:99px; background:var(--surface-2); overflow:hidden; margin-top:4px;">
              <div style="height:100%; width:${(x.v / total * 100).toFixed(1)}%; background:var(--primary);"></div>
            </div>
          </div>`).join('') || '<p class="muted mt-8">Nothing spent this month yet.</p>'}
      </div>

      <div class="card mt-16">
        <h3 style="font-size:.95rem;">Last 6 months</h3>
        <div style="display:flex; align-items:flex-end; gap:10px; height:130px; margin-top:12px;">
          ${months.map(m => `
            <div style="flex:1; text-align:center;">
              <div title="${money(m.v)}" style="height:${Math.round(m.v / peak * 100)}px; min-height:3px; border-radius:6px 6px 0 0; background:${m.key === mk ? 'var(--primary)' : 'var(--surface-2)'};"></div>
              <p class="muted" style="font-size:.68rem; margin-top:6px;">${esc(m.label)}</p>
            </div>`).join('')}
        </div>
      </div>

      ${b ? `<p class="muted mt-16" style="font-size:.8rem;">${projected > b
        ? `⚠️ At this pace you'll end the month around ${money(projected)} — that's ${money(projected - b)} over your ${money(b)} budget. Try trimming ${byCat[0] ? esc(byCat[0].c) : 'your top category'}.`
        : `✅ On track — projected ${money(projected)} against a ${money(b)} budget.`}</p>` : '<p class="muted mt-16" style="font-size:.8rem;">Set a monthly budget in the Expense Tracker to get over/under-spend warnings.</p>'}
    `;
  }

  /* ========================== NEARBY PLACES (OSM) ========================= */
  /* Live data from OpenStreetMap via Overpass — no API key, works anywhere. */
  const NEARBY_FILTERS = {
    stay: { label: 'PG / Hostel / Rooms', q: `nwr["tourism"~"hostel|guest_house|apartment"](around:{r},{lat},{lon});nwr["building"="dormitory"](around:{r},{lat},{lon});nwr["amenity"="hotel"](around:{r},{lat},{lon});` },
    food: { label: 'Mess / Restaurants / Tiffin', q: `nwr["amenity"~"restaurant|fast_food|cafe|food_court"](around:{r},{lat},{lon});` },
    grocery: { label: 'Grocery & Daily Needs', q: `nwr["shop"~"supermarket|convenience|grocery|general"](around:{r},{lat},{lon});` },
    money: { label: 'ATM & Banks', q: `nwr["amenity"~"atm|bank"](around:{r},{lat},{lon});` },
    health: { label: 'Hospital & Pharmacy', q: `nwr["amenity"~"hospital|clinic|doctors|pharmacy"](around:{r},{lat},{lon});` },
    study: { label: 'Colleges & Libraries', q: `nwr["amenity"~"college|university|library"](around:{r},{lat},{lon});` },
    laundry: { label: 'Laundry & Repair', q: `nwr["shop"~"laundry|dry_cleaning|tailor|mobile_phone"](around:{r},{lat},{lon});nwr["amenity"="laundry"](around:{r},{lat},{lon});` },
    transport: { label: 'Bus / Rail / Auto stand', q: `nwr["amenity"="bus_station"](around:{r},{lat},{lon});nwr["railway"~"station|halt"](around:{r},{lat},{lon});nwr["highway"="bus_stop"](around:{r},{lat},{lon});` },
  };

  let nearbyCenter = null;

  function distKm(a, b, c, d){
    const R = 6371, toRad = x => x * Math.PI / 180;
    const dLat = toRad(c - a), dLon = toRad(d - b);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  function initNearby(){
    const btn = $('#nearbyLocateBtn');
    if(!btn) return;
    const sel = $('#nearbyType');
    sel.innerHTML = Object.entries(NEARBY_FILTERS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    btn.addEventListener('click', useMyLocation);
    $('#nearbyCityBtn').addEventListener('click', useTypedCity);
    sel.addEventListener('change', () => { if(nearbyCenter) searchNearby(); });
    $('#nearbyRadius').addEventListener('change', () => { if(nearbyCenter) searchNearby(); });
  }

  function nearbyStatus(html){ const el = $('#nearbyStatus'); if(el) el.innerHTML = html; }

  function useMyLocation(){
    if(!navigator.geolocation){ nearbyStatus('<span class="muted">Your browser can\'t share location — type your city instead.</span>'); return; }
    nearbyStatus('<span class="muted">Getting your location…</span>');
    navigator.geolocation.getCurrentPosition(
      pos => { nearbyCenter = { lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'your current location' }; searchNearby(); },
      () => nearbyStatus('<span class="muted">Location blocked. Type your city or area below instead.</span>'),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function useTypedCity(){
    const q = $('#nearbyCity').value.trim();
    if(!q){ toast('Type an area or city'); return; }
    nearbyStatus('<span class="muted">Finding ' + esc(q) + '…</span>');
    try{
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q));
      const data = await res.json();
      if(!data.length){ nearbyStatus('<span class="muted">Couldn\'t find that place. Try adding the district, e.g. "Patna Kankarbagh".</span>'); return; }
      nearbyCenter = { lat: Number(data[0].lat), lon: Number(data[0].lon), name: data[0].display_name.split(',').slice(0, 2).join(',') };
      searchNearby();
    }catch(err){
      console.error(err);
      nearbyStatus('<span class="muted">Search failed — check your internet and try again.</span>');
    }
  }

  async function searchNearby(){
    if(!nearbyCenter) return;
    const type = $('#nearbyType').value;
    const radius = Number($('#nearbyRadius').value) || 3000;
    const body = NEARBY_FILTERS[type].q
      .replaceAll('{r}', String(radius))
      .replaceAll('{lat}', String(nearbyCenter.lat))
      .replaceAll('{lon}', String(nearbyCenter.lon));
    nearbyStatus('<span class="muted">Searching ' + esc(NEARBY_FILTERS[type].label) + ' near ' + esc(nearbyCenter.name) + '…</span>');
    $('#nearbyResults').innerHTML = '';
    try{
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: '[out:json][timeout:25];(' + body + ');out center 60;',
      });
      if(!res.ok) throw new Error('Overpass ' + res.status);
      const data = await res.json();
      const rows = (data.elements || []).map(e => {
        const lat = e.lat || (e.center && e.center.lat), lon = e.lon || (e.center && e.center.lon);
        if(!lat) return null;
        const t = e.tags || {};
        return {
          name: t.name || t.operator || t.brand || '(unnamed)',
          kind: t.amenity || t.tourism || t.shop || t.railway || t.building || '',
          addr: [t['addr:street'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', '),
          phone: t.phone || t['contact:phone'] || '',
          km: distKm(nearbyCenter.lat, nearbyCenter.lon, lat, lon),
          lat, lon,
        };
      }).filter(Boolean).sort((a, b) => a.km - b.km).slice(0, 40);

      nearbyStatus(`<span class="muted">${rows.length} place${rows.length === 1 ? '' : 's'} within ${(radius / 1000)} km of ${esc(nearbyCenter.name)}.</span>`);
      $('#nearbyResults').innerHTML = rows.length ? rows.map(r => `
        <div class="card mt-8">
          <div style="display:flex; justify-content:space-between; gap:10px; align-items:flex-start;">
            <div>
              <h3 style="font-size:.9rem;">${esc(r.name)}</h3>
              <p class="muted" style="font-size:.72rem;">${[r.kind.replace(/_/g, ' '), r.addr].filter(Boolean).map(esc).join(' · ')}</p>
            </div>
            <span class="badge">${r.km.toFixed(1)} km</span>
          </div>
          <div class="flex gap-8 mt-8">
            <a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}">🧭 Directions</a>
            ${r.phone ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(r.phone)}">📞 Call</a>` : ''}
          </div>
        </div>`).join('') : '<p class="muted">Nothing mapped here yet — try a bigger radius or a different category.</p>';
    }catch(err){
      console.error(err);
      nearbyStatus('<span class="muted">Live map search failed just now. Try again in a moment or widen the radius.</span>');
    }
  }

  /* ================================ WIRING ================================ */
  function initStudentLife(){
    flatBoard.init(); jobBoard.init(); messBoard.init(); serviceBoard.init();
    initMessTracker(); initExpenses(); renderBudget(); initNearby();
  }

  // Re-render / refresh data whenever one of these pages is opened.
  const REFRESH = {
    flats: () => flatBoard.refresh(),
    parttime: () => jobBoard.refresh(),
    mess: () => { messBoard.refresh(); renderMessTracker(); },
    services: () => serviceBoard.refresh(),
    expenses: () => renderExpenses(),
    budget: () => renderBudget(),
  };

  document.addEventListener('DOMContentLoaded', () => {
    initStudentLife();
    if(typeof window.showPage === 'function'){
      const original = window.showPage;
      window.showPage = function(id, opts){
        original(id, opts);
        const page = document.getElementById(id);
        const pid = page && page.classList.contains('page-section') ? id : (page && page.closest('.page-section') ? page.closest('.page-section').id : id);
        if(REFRESH[pid]) REFRESH[pid]();
      };
    }
    // Handle a direct #hash landing on one of the new pages.
    const initial = location.hash.replace('#', '');
    if(REFRESH[initial]) REFRESH[initial]();
  });
})();
