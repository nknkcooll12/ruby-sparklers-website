(async function () {
  const [site, data] = await Promise.all([
    fetch('data/site.json').then(r => r.json()),
    fetch('data/products.json').then(r => r.json())
  ]);
  const products = (data.products || []).filter(p => !p.hidden);
  // Same page addresses as tools/build.mjs (products/<name>/)
  const used = new Set();
  products.forEach(p => {
    const slug = String(p.name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    let s = slug, n = 2;
    while (used.has(s)) s = `${slug}-${n++}`;
    used.add(s); p.url = `products/${s}/`;
  });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Company details
  site.mobile1 = (site.mobiles || [])[0] || '';
  document.querySelectorAll('[data-text]').forEach(el => { el.textContent = site[el.dataset.text] || ''; });
  const digits = s => String(s || '').replace(/\D/g, '');
  const links = {
    tel: 'tel:+91' + digits(site.mobile1),
    office: 'tel:' + digits(site.office_phone),
    mail: 'mailto:' + (site.email || ''),
    wa: 'https://wa.me/91' + digits(site.whatsapp),
    map: site.map_link || '#'
  };
  document.querySelectorAll('[data-bind]').forEach(el => { el.href = links[el.dataset.bind]; });
  document.getElementById('mobiles').innerHTML = (site.mobiles || [])
    .map(m => `<a href="tel:+91${digits(m)}">${esc(m)}</a>`).join(', ');
  if (!site.hours) document.getElementById('hoursRow').remove();
  document.getElementById('year').textContent = new Date().getFullYear();

  // Certification logos (shows the name in a badge until a logo image is added)
  const certs = site.certifications || [];
  const certRow = document.getElementById('certRow');
  if (!certs.length) document.getElementById('certificates').remove();
  else certRow.innerHTML = certs.map(c => c.image
    ? `<div class="cert"><img src="${esc(c.image)}" alt="${esc(c.name)}"><span>${esc(c.name)}</span></div>`
    : `<div class="cert text"><span>${esc(c.name)}</span></div>`).join('');

  // Hero pictures: first four featured products
  const feat = products.filter(p => p.featured).slice(0, 4);
  document.getElementById('heroPics').innerHTML = feat.map(p => `<img src="${esc(p.image)}" alt="${esc(p.name)}">`).join('');

  // Size circles, built from product sizes that end in "cm"
  const sizes = [...new Set(products.map(p => p.size).filter(s => /^\d+\s*cm$/i.test(s)))]
    .sort((a, b) => parseInt(a) - parseInt(b));
  document.getElementById('sizeRow').innerHTML = sizes
    .map(s => `<div class="size-chip" data-size="${esc(s)}">${parseInt(s)}<small>cm</small></div>`).join('');

  // Filters
  const cats = (data.categories && data.categories.length ? data.categories : [...new Set(products.map(p => p.category))])
    .filter(c => products.some(p => p.category === c));
  const filters = document.getElementById('filters');
  let current = { type: 'all' };
  function drawFilters() {
    const btn = (label, f) => {
      const on = (f.type === current.type && f.value === current.value);
      return `<button class="${on ? 'on' : ''}" data-type="${f.type}" data-value="${esc(f.value || '')}">${esc(label)}</button>`;
    };
    filters.innerHTML = btn('All products', { type: 'all' }) +
      cats.map(c => btn(c, { type: 'cat', value: c })).join('') +
      (products.some(p => p.new) ? btn('New arrivals', { type: 'new', value: '' }) : '');
  }
  filters.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    current = { type: b.dataset.type, value: b.dataset.value || undefined };
    if (current.type === 'all' || current.type === 'new') current.value = undefined;
    draw();
  });
  document.getElementById('sizeRow').addEventListener('click', e => {
    const c = e.target.closest('.size-chip'); if (!c) return;
    current = { type: 'size', value: c.dataset.size };
    draw();
    document.getElementById('products').scrollIntoView();
  });

  // Product grid
  const grid = document.getElementById('grid');
  function draw() {
    drawFilters();
    let list = products;
    if (current.type === 'cat') list = products.filter(p => p.category === current.value);
    if (current.type === 'size') list = products.filter(p => p.size === current.value);
    if (current.type === 'new') list = products.filter(p => p.new);
    grid.innerHTML = list.length ? list.map(p => `
      <article class="card" data-i="${products.indexOf(p)}">
        ${p.new ? '<span class="badge">NEW</span>' : ''}
        <div class="pic"><img loading="lazy" src="${esc(p.image)}" alt="${esc(p.name)}"></div>
        <div class="info">
          <h3><a href="${p.url}">${esc(p.name)}</a></h3>
          <p class="meta">${esc(p.size)}${p.codes ? ' · Code ' + esc(p.codes) : ''}</p>
          <div class="tags">${(p.varieties || []).map(v => `<span class="tag">${esc(v)}</span>`).join('')}</div>
        </div>
      </article>`).join('') : '<p class="empty">No products in this group yet.</p>';
  }
  draw();

  // Product details pop-up
  const modal = document.getElementById('modal');
  const body = document.getElementById('modalBody');
  grid.addEventListener('click', e => {
    const c = e.target.closest('.card'); if (!c) return;
    if (e.target.closest('a') && (e.ctrlKey || e.metaKey || e.shiftKey || e.button)) return;
    e.preventDefault();
    const p = products[c.dataset.i];
    const pics = [p.image, ...(p.more_images || [])].filter(Boolean);
    body.innerHTML = `
      <div>
        <img class="m-main" src="${esc(pics[0])}" alt="${esc(p.name)}">
        ${pics.length > 1 ? `<div class="m-thumbs">${pics.map((s, i) => `<img src="${esc(s)}" class="${i ? '' : 'on'}" alt="">`).join('')}</div>` : ''}
      </div>
      <div>
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.description)}</p>
        <dl>
          <dt>Size</dt><dd>${esc(p.size)}</dd>
          ${p.codes ? `<dt>Code</dt><dd>${esc(p.codes)}</dd>` : ''}
          <dt>Varieties</dt><dd>${esc((p.varieties || []).join(', '))}</dd>
          ${p.packing ? `<dt>Packing</dt><dd>${esc(p.packing)}</dd>` : ''}
          <dt>Category</dt><dd>${esc(p.category)}</dd>
        </dl>
        <a class="m-link" href="${p.url}">Open product page ›</a>
      </div>`;
    modal.hidden = false;
  });
  body.addEventListener('click', e => {
    if (e.target.matches('.m-thumbs img')) {
      body.querySelector('.m-main').src = e.target.src;
      body.querySelectorAll('.m-thumbs img').forEach(t => t.classList.toggle('on', t === e.target));
    }
  });
  modal.addEventListener('click', e => { if (e.target === modal || e.target.matches('.modal-close')) modal.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') modal.hidden = true; });

  // Mobile menu
  const nav = document.querySelector('.nav');
  document.querySelector('.menu-btn').addEventListener('click', () => nav.classList.toggle('open'));
  nav.addEventListener('click', () => nav.classList.remove('open'));
})();

// Gentle sparkle animation in the top banner
(function () {
  const cv = document.getElementById('sparks'); if (!cv) return;
  const ctx = cv.getContext('2d');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let W, H, pts = [];
  function size() { W = cv.width = cv.offsetWidth; H = cv.height = cv.offsetHeight; }
  size(); window.addEventListener('resize', size);
  function spawn() {
    const a = Math.random() * Math.PI * 2, s = 0.3 + Math.random() * 1.2;
    return { x: Math.random() * W, y: Math.random() * H, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 60 + Math.random() * 90, age: 0,
      c: Math.random() < 0.7 ? '255,200,60' : '255,120,110' };
  }
  for (let i = 0; i < 90; i++) { const p = spawn(); p.age = Math.random() * p.life; pts.push(p); }
  (function tick() {
    ctx.clearRect(0, 0, W, H);
    pts.forEach((p, i) => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.005; p.age++;
      const a = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = `rgba(${p.c},${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, 7); ctx.fill();
      if (p.age > p.life) pts[i] = spawn();
    });
    requestAnimationFrame(tick);
  })();
})();
