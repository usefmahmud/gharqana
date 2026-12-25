(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NF0 = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 });
  const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : NF0.format(n));
  const STATUS_AR = { flooded: 'غرقان', water: 'مياه متجمعة', clear: 'سالك' };
  const STATUS_COLOR = { flooded: '#1a6fb8', water: '#c47a16', clear: '#1a7a50' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const timeAgo = (iso) => {
    const m = Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'دلوقتي';
    if (m < 60) return `من ${fmt(m)} دقيقة`;
    const h = Math.floor(m / 60);
    return h < 24 ? `من ${fmt(h)} ساعة` : `من ${fmt(Math.floor(h / 24))} يوم`;
  };

  const state = { stats: null, hours: 12, map: null, markers: null, addingMode: false, point: null };

  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 3500);
  }
  function openModal() { $('#reportModal').hidden = false; document.body.classList.add('modal-open'); }
  function closeModal() { $('#reportModal').hidden = true; document.body.classList.remove('modal-open'); state.point = null; }
  function stopAdding() {
    state.addingMode = false; $('#addHint').hidden = true;
    if (state.map) state.map.getContainer().style.cursor = '';
    if (state.stats) $('#mapEmpty').hidden = state.stats.hotspots.length > 0;
  }
  function startAdding() {
    closeModal(); state.addingMode = true; $('#mapEmpty').hidden = true; $('#addHint').hidden = false;
    if (state.map) state.map.getContainer().style.cursor = 'crosshair';
    $('#map').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!state.map) toast('الخريطة مش محمّلة — جرّب refresh');
  }

  function initMap() {
    if (!window.L) {
      $('#mapCanvas').innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#526b76;font-size:13px;padding:24px;text-align:center">الخريطة محتاجة اتصال بالنت لتحميل Leaflet.</div>';
      return;
    }
    state.map = L.map('mapCanvas', { scrollWheelZoom: false, zoomControl: true }).setView([26.7, 30.2], 6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 17,
    }).addTo(state.map);
    state.markers = L.layerGroup().addTo(state.map);
    state.map.zoomControl.setPosition('bottomleft');
    state.map.on('click', e => {
      if (!state.addingMode) return;
      stopAdding();
      openReport({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
  }

  function renderMap(stats) {
    if (!state.map || !state.markers) return;
    state.markers.clearLayers();
    $('#mapEmpty').hidden = stats.hotspots.length > 0;
    stats.hotspots.forEach(h => {
      const radius = 7 + Math.min(18, Math.sqrt(h.count) * 4.2);
      const m = L.circleMarker([h.lat, h.lon], {
        radius, fillColor: STATUS_COLOR[h.status] || STATUS_COLOR.water, color: '#fff', weight: 2.2, opacity: .95, fillOpacity: .86,
      });
      const note = h.note ? `<br><span style="color:#526b76">${esc(h.note)}</span>` : '';
      m.bindPopup(`<strong>قرب ${esc(h.governorate_ar)}</strong>الحالة: ${STATUS_AR[h.status] || h.status}<br>بلاغات: ${fmt(h.count)} · آخر بلاغ: ${timeAgo(h.last_ts)}${note}<br><span style="direction:ltr;display:inline-block;font-size:11.5px;color:#526b76">${h.lat.toFixed(4)}, ${h.lon.toFixed(4)}</span>`);
      m.addTo(state.markers);
    });
  }

  function renderAll(stats) {
    const total = stats.total || 0;
    const flood = stats.by_status.flooded || 0, water = stats.by_status.water || 0, clear = stats.by_status.clear || 0;
    $('#heroFlooded').textContent = fmt(flood);
    $('#heroSub').textContent = total ? `من إجمالي ${fmt(total)} بلاغ` : 'لسه مفيش بلاغات';
    $('#numFlooded').textContent = fmt(flood); $('#numWater').textContent = fmt(water); $('#numClear').textContent = fmt(clear);
    const pct = n => total ? `${(n / total * 100).toFixed(1)}%` : '0%';
    $('#barFlooded').style.width = pct(flood); $('#barWater').style.width = pct(water); $('#barClear').style.width = pct(clear);
    $('#statTotal').textContent = fmt(total);
    $('#statFlooded').textContent = fmt(flood);
    $('#statWater').textContent = fmt(water);
    $('#statGovs').textContent = fmt(stats.by_governorate.length);
    $('#mapUpdated').textContent = `آخر تحديث ${new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit' }).format(new Date(stats.generated_at))}`;

    renderMap(stats);

    const feed = $('#recentFeed');
    if (!stats.recent.length) feed.innerHTML = '<p class="muted">مفيش بلاغات لسه.</p>';
    else feed.innerHTML = stats.recent.map(r => `
      <div class="feed-item">
        <div class="feed-meta">
          <strong>قرب ${esc(r.governorate_ar)}</strong>
          <small>${r.source === 'gps' ? 'موقعي' : 'من الخريطة'} · ${timeAgo(r.ts)}</small>
        </div>
        <span class="feed-badge ${r.status}">${STATUS_AR[r.status] || r.status}</span>
      </div>`).join('');
  }

  async function loadStats() {
    try {
      const res = await fetch(`/api/stats?hours=${state.hours}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('stats');
      state.stats = await res.json();
      renderAll(state.stats);
    } catch (e) { toast('مش قادر أحمّل البلاغات دلوقتي'); }
  }

  function openReport(pt) {
    state.point = { lat: pt.lat, lng: pt.lng };
    $('#reportCoord').textContent = `${Number(pt.lat).toFixed(5)}, ${Number(pt.lng).toFixed(5)}`;
    $('#reportNote').value = '';
    const defaultStatus = document.querySelector('input[name=status][value=water]');
    if (defaultStatus) defaultStatus.checked = true;
    openModal();
    setTimeout(() => $('#reportSubmit').focus(), 60);
  }
  function useGps() {
    if (!navigator.geolocation) { toast('المتصفح مش بيدعم تحديد الموقع — اختار من الخريطة'); startAdding(); return; }
    toast('بنجيب موقعك…');
    navigator.geolocation.getCurrentPosition(
      p => openReport({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => { toast('معرفناش نحدد موقعك — اختار من الخريطة'); startAdding(); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }
  async function submitReport(ev) {
    ev.preventDefault();
    if (!state.point) return;
    const status = (document.querySelector('input[name=status]:checked') || {}).value || 'water';
    const btn = $('#reportSubmit'); btn.disabled = true; btn.textContent = 'بنحفظ…';
    const pt = { ...state.point };
    try {
      const res = await fetch('/api/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: pt.lat, lon: pt.lng, status, source: state.source || 'map', note: $('#reportNote').value.trim() || null }),
      });
      if (!res.ok) throw new Error('submit');
      closeModal(); toast('تم — البلاغ ظهر على الخريطة');
      if (state.map) state.map.setView([pt.lat, pt.lng], 15);
      await loadStats();
    } catch (e) { toast('مش قادر أحفظ البلاغ — جرّب تاني'); }
    finally { btn.disabled = false; btn.textContent = 'احفظ البلاغ'; }
  }

  $('#useGps').addEventListener('click', () => { state.source = 'gps'; useGps(); });
  $('#pickOnMap').addEventListener('click', () => { state.source = 'map'; startAdding(); });
  $$('[data-gps]').forEach(b => b.addEventListener('click', () => { state.source = 'gps'; useGps(); }));
  $$('[data-pick]').forEach(b => b.addEventListener('click', () => { state.source = 'map'; startAdding(); }));
  $$('[data-close-report]').forEach(b => b.addEventListener('click', closeModal));
  $('#reportForm').addEventListener('submit', submitReport);
  $('#hoursSelect').addEventListener('change', e => { state.hours = Number(e.target.value) || 12; loadStats(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('#reportModal').hidden) closeModal(); else stopAdding(); }
  });
  $('#year').textContent = new Date().getFullYear();
  initMap();
  loadStats();
})();
