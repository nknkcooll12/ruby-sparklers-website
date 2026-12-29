// Builds the search-engine friendly parts of the site from data/*.json:
//  - fills index.html with the product list, company details, FAQ and structured data,
//    so Google sees everything without running JavaScript
//  - writes one page per product at products/<name>/index.html
//  - writes one page per guide at guides/<name>/index.html, from data/guides.json
//  - writes sitemap.xml (with product photos) and robots.txt
// Runs automatically on GitHub after every edit (see .github/workflows/build.yml).
// Run by hand with:  node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const site = JSON.parse(read('data/site.json'));
const data = JSON.parse(read('data/products.json'));
const guides = (fs.existsSync(path.join(root, 'data/guides.json')) ? JSON.parse(read('data/guides.json')).guides || [] : [])
  .filter(g => g.title && !g.hidden);
const domain = fs.existsSync(path.join(root, 'CNAME')) ? read('CNAME').trim() : 'rubysparklers.com';
const BASE = `https://${domain}/`;
const today = new Date().toISOString().slice(0, 10);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = s => String(s || '').replace(/\D/g, '');
const abs = p => new URL(String(p).replace(/^\//, ''), BASE).href;
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const json = o => JSON.stringify(o, null, 1).replace(/</g, '\\u003c');

// Product list and page addresses
const products = (data.products || []).filter(p => !p.hidden);
const used = new Set();
for (const p of products) {
  let slug = String(p.name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
  let s = slug, n = 2;
  while (used.has(s)) s = `${slug}-${n++}`;
  used.add(s);
  p.slug = s;
  p.url = `products/${s}/`;
}
const usedGuides = new Set();
for (const g of guides) {
  const slug = String(g.slug || g.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guide';
  let s = slug, n = 2;
  while (usedGuides.has(s)) s = `${slug}-${n++}`;
  usedGuides.add(s);
  g.slug = s;
  g.url = `guides/${s}/`;
}
// Plain text from the edit forms: an empty line starts a new paragraph, lines starting with "- " become a list,
// and [words](/page/) becomes a link to another page of this website
const inline = t => esc(t).replace(/\[([^\]]+)\]\((\/[^\s)]*)\)/g, '<a href="$2">$1</a>');
const rich = t => String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => {
  let out = '', para = [], list = [];
  const flush = () => {
    if (para.length) out += `<p>${para.map(inline).join('<br>')}</p>`;
    if (list.length) out += `<ul>${list.map(l => `<li>${inline(l)}</li>`).join('')}</ul>`;
    para = []; list = [];
  };
  for (const l of b.split('\n').map(x => x.trim()).filter(Boolean)) {
    if (/^- /.test(l)) { if (para.length) flush(); list.push(l.slice(2)); }
    else { if (list.length) flush(); para.push(l); }
  }
  flush();
  return out;
}).filter(Boolean).join('\n');
const guideCard = (g, up) => `
      <a class="g-card" href="${up}${g.url}"><h3>${esc(g.title)}</h3><p>${esc(g.summary)}</p></a>`;
const fullName = p => /sparkler/i.test(p.name) ? p.name : `${p.name} Sparklers`;

// ---------- Structured data ----------
const mobiles = site.mobiles || [];
const business = {
  '@type': 'LocalBusiness',
  '@id': BASE + '#business',
  name: site.company_name || 'Ruby Sparklers',
  alternateName: ['Ruby Sparklers Sivakasi', 'Twin Eagle Sparklers'],
  description: site.tagline ? `${site.tagline} in Sivakasi, Tamil Nadu.` : undefined,
  url: BASE,
  logo: abs('images/logo-twin-eagle.png'),
  image: abs('images/logo-twin-eagle.png'),
  telephone: mobiles[0] ? '+91' + digits(mobiles[0]) : undefined,
  email: site.email || undefined,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'No. 2/28, Kammavar Kalyana Mandaba Complex Inside, Kamak Road',
    addressLocality: 'Sivakasi',
    addressRegion: 'Tamil Nadu',
    postalCode: (String(site.address).match(/\b6\d{5}\b/) || ['626189'])[0],
    addressCountry: 'IN'
  },
  areaServed: 'IN',
  hasMap: site.map_link || undefined,
  contactPoint: mobiles.map(m => ({ '@type': 'ContactPoint', telephone: '+91' + digits(m), contactType: 'customer service', areaServed: 'IN', availableLanguage: ['English', 'Tamil'] })),
  openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }],
  knowsAbout: ['Sparklers', 'Green crackers', 'Fancy sparklers', 'Sivakasi fireworks']
};
const website = { '@type': 'WebSite', '@id': BASE + '#website', name: site.company_name || 'Ruby Sparklers', url: BASE, publisher: { '@id': BASE + '#business' }, inLanguage: 'en-IN' };
const itemList = {
  '@type': 'ItemList',
  name: 'Sparklers made by Ruby Sparklers, Sivakasi',
  itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(p.url), name: fullName(p) }))
};
const faq = (site.faq || []).filter(f => f.q && f.a);
const faqLd = faq.length ? { '@type': 'FAQPage', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null;
const homeLd = { '@context': 'https://schema.org', '@graph': [business, website, itemList, faqLd].filter(Boolean) };

// ---------- Home page ----------
const card = p => `
      <article class="card" data-i="${products.indexOf(p)}">
        ${p.new ? '<span class="badge">NEW</span>' : ''}
        <div class="pic"><img loading="lazy" src="${esc(p.image)}" alt="${esc(fullName(p))} box from Ruby Sparklers"></div>
        <div class="info">
          <h3><a href="${p.url}">${esc(p.name)}</a></h3>
          <p class="meta">${esc(p.size)}${p.codes ? ' · Code ' + esc(p.codes) : ''}</p>
          <div class="tags">${(p.varieties || []).map(v => `<span class="tag">${esc(v)}</span>`).join('')}</div>
        </div>
      </article>`;
const sizes = [...new Set(products.map(p => p.size).filter(s => /^\d+\s*cm$/i.test(s)))].sort((a, b) => parseInt(a) - parseInt(b));
const certs = site.certifications || [];
const faqHtml = faq.length ? `<div class="faq-list">${faq.map(f => `
      <details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}
    </div>` : '';

function fill(html, key, content) {
  const re = new RegExp(`<!--b:${key}-->[\\s\\S]*?<!--/b:${key}-->`);
  if (!re.test(html)) throw new Error(`Marker b:${key} not found`);
  return html.replace(re, () => `<!--b:${key}-->${content}<!--/b:${key}-->`);
}
let home = read('index.html');
home = fill(home, 'jsonld', `\n<script type="application/ld+json">\n${json(homeLd)}\n</script>\n`);
home = fill(home, 'grid', products.map(card).join('') + '\n    ');
home = fill(home, 'heroPics', products.filter(p => p.featured).slice(0, 4).map(p => `<img src="${esc(p.image)}" alt="${esc(fullName(p))}">`).join(''));
home = fill(home, 'sizeRow', sizes.map(s => `<div class="size-chip" data-size="${esc(s)}">${parseInt(s)}<small>cm</small></div>`).join(''));
home = fill(home, 'certRow', certs.map(c => c.image
  ? `<div class="cert"><img src="${esc(c.image)}" alt="${esc(c.name)}"><span>${esc(c.name)}</span></div>`
  : `<div class="cert text"><span>${esc(c.name)}</span></div>`).join(''));
home = fill(home, 'mobiles', mobiles.map(m => `<a href="tel:+91${digits(m)}">${esc(m)}</a>`).join(', '));
home = fill(home, 'faq', faqHtml);
home = fill(home, 'guides', guides.map(g => guideCard(g, '')).join('') + '\n    ');
// Company text written straight into the page (the script refreshes it too)
site.mobile1 = mobiles[0] || '';
home = home.replace(/(<(\w+)([^>]*?) data-text="(\w+)"([^>]*)>)[^<]*(<\/\2>)/g, (m, open, tag, a, key, b, close) => open + esc(site[key] || '') + close);
const links = { tel: 'tel:+91' + digits(site.mobile1), office: 'tel:' + digits(site.office_phone), mail: 'mailto:' + (site.email || ''), wa: 'https://wa.me/91' + digits(site.whatsapp), map: site.map_link || '#' };
home = home.replace(/data-bind="(\w+)" href="[^"]*"/g, (m, k) => `data-bind="${k}" href="${esc(links[k] || '#')}"`);
home = home.replace(/<span id="year">\d*<\/span>/, `<span id="year">${new Date().getFullYear()}</span>`);

// ---------- Product pages ----------
const header = up => `
<div class="topbar">
  <div class="wrap topbar-in">
    <a href="${esc(links.tel)}">📞 ${esc(site.mobile1)}</a>
    <a href="${esc(links.mail)}">✉️ ${esc(site.email)}</a>
    <span>📍 Sivakasi, Tamil Nadu</span>
  </div>
</div>
<header class="header">
  <div class="wrap header-in">
    <a href="${up}" class="brand">
      <img src="${up}images/logo-twin-eagle.png" alt="Twin Eagle trade mark" class="brand-logo">
      <img src="${up}images/ruby-wordmark.png" alt="Ruby" class="brand-word">
      <span class="brand-sub">SPARKLERS</span>
    </a>
    <nav class="nav nav-static">
      <a href="${up}">Home</a>
      <a href="${up}#products">Products</a>
      ${guides.length ? `<a href="${up}guides/">Guides</a>
      ` : ''}<a href="${up}#about">About Us</a>
      <a href="${up}#contact">Contact</a>
    </nav>
  </div>
</header>`;
const footer = up => `
<footer class="footer">
  <div class="wrap">
    <p><strong>${esc(site.company_name)}</strong> · ${esc(site.address)}</p>
    <p>Office: <a href="${esc(links.office)}">${esc(site.office_phone)}</a> · Mobile: ${mobiles.map(m => `<a href="tel:+91${digits(m)}">${esc(m)}</a>`).join(', ')}</p>
    <p class="notice">${esc(site.notice)}</p>
    <p>© ${new Date().getFullYear()} Ruby Sparklers, Sivakasi · Twin Eagle Trade Mark</p>
  </div>
</footer>
<a class="wa-float" href="${esc(links.wa)}" target="_blank" rel="noopener" aria-label="WhatsApp us">
  <svg viewBox="0 0 32 32" width="30" height="30"><path fill="#fff" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6a10.6 10.6 0 0 1-5.4-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.6 10.6 0 1 1 16 26.6z"/></svg>
</a>`;

// ---------- Page frame shared by product and guide pages ----------
function layout({ up, title, desc, url, image, ld, main, ogType = 'website' }) {
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#9B111E">
<link rel="canonical" href="${abs(url)}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Ruby Sparklers">
<meta property="og:locale" content="en_IN">
<meta property="og:url" content="${abs(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${abs(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}images/logo-twin-eagle.png">
<link rel="apple-touch-icon" href="${up}images/logo-twin-eagle.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}assets/style.css">
<script type="application/ld+json">
${json(ld)}
</script>
</head>
<body>
${header(up)}
${main}
${footer(up)}
</body>
</html>
`;
}

function productPage(p) {
  const up = '../../';
  const name = fullName(p);
  const title = `${name}${p.size && !name.includes(p.size) ? ' (' + p.size + ')' : ''} | Ruby Sparklers, Sivakasi`;
  const desc = cut(`${name} by Ruby Sparklers, Sivakasi. ${(p.varieties || []).length > 1 ? `Varieties: ${p.varieties.join(', ')}. ` : ''}${p.description || ''}`.replace(/\s+/g, ' '), 158);
  const pics = [p.image, ...(p.more_images || [])].filter(Boolean);
  const others = products.filter(o => o !== p);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': abs(p.url), url: abs(p.url), name: title, description: desc, isPartOf: { '@id': BASE + '#website' }, about: { '@id': BASE + '#business' }, primaryImageOfPage: abs(pics[0]), inLanguage: 'en-IN' },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
        { '@type': 'ListItem', position: 2, name: 'Products', item: BASE + '#products' },
        { '@type': 'ListItem', position: 3, name: p.name, item: abs(p.url) }] }
    ]
  };
  const main = `<main class="pp wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Home</a> › <a href="${up}#products">Products</a> › <span>${esc(p.name)}</span></nav>
  <div class="pp-grid">
    <div class="pp-pics">
      ${pics.map((s, i) => `<img src="${up}${esc(s)}" alt="${esc(name)}${i ? ' master carton' : ' box'} by Ruby Sparklers, Sivakasi"${i ? ' loading="lazy"' : ''}>`).join('\n      ')}
    </div>
    <div class="pp-info">
      <p class="eyebrow dark">${esc(p.category)}</p>
      <h1>${esc(name)}</h1>
      <p>${esc(p.description)}</p>
      <dl>
        <dt>Size</dt><dd>${esc(p.size)}</dd>
        ${p.codes ? `<dt>Code</dt><dd>${esc(p.codes)}</dd>` : ''}
        ${(p.varieties || []).length ? `<dt>Varieties</dt><dd>${esc(p.varieties.join(', '))}</dd>` : ''}
        ${p.pieces ? `<dt>In the box</dt><dd>${esc(p.pieces)}</dd>` : ''}
        ${p.packing ? `<dt>Packing</dt><dd>${esc(p.packing)}</dd>` : ''}
        <dt>Brand</dt><dd>Twin Eagle (Ruby Sparklers)</dd>
        <dt>Made in</dt><dd>Sivakasi, Tamil Nadu</dd>
      </dl>
      <p class="pp-note">${esc(site.company_name)} manufactures ${esc(name.toLowerCase().includes('sparkler') ? name : name + ' sparklers')} in our Sivakasi factory. ${certs.length ? esc(certs.map(c => c.name).join(' · ')) + '.' : ''}</p>
      <div class="contact-btns">
        <a class="btn btn-gold" href="${esc(links.tel)}">Call us</a>
        <a class="btn btn-wa" href="${esc(links.wa)}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
    </div>
  </div>
  ${p.details ? `<section class="pp-text">
    <h2>About ${esc(name)}</h2>
    ${rich(p.details)}
  </section>` : ''}
  ${guides.length ? `<section class="pp-guides">
    <h2>Helpful guides</h2>
    <div class="g-grid">${guides.map(g => guideCard(g, up)).join('')}
    </div>
  </section>` : ''}
  <section class="pp-more">
    <h2 class="title">More sparklers from Ruby Sparklers</h2>
    <div class="grid">${others.map(o => `
      <a class="card" href="${up}${o.url}">
        <div class="pic"><img loading="lazy" src="${up}${esc(o.image)}" alt="${esc(fullName(o))}"></div>
        <div class="info"><h3>${esc(o.name)}</h3><p class="meta">${esc(o.size)}</p></div>
      </a>`).join('')}
    </div>
  </section>
</main>`;
  return layout({ up, title, desc, url: p.url, image: pics[0], ld, main });
}

// ---------- Guide pages ----------
const inches = cm => { const n = cm / 2.54; return n >= 10 ? Math.round(n) : Math.round(n * 10) / 10; };
function sizeTable(up) {
  return `<div class="table-wrap"><table>
      <thead><tr><th>Size</th><th>In inches</th><th>Products</th></tr></thead>
      <tbody>${sizes.map(s => `
        <tr><td>${esc(s)}</td><td>about ${inches(parseInt(s))}</td><td>${products.filter(p => p.size === s).map(p => `<a href="${up}${p.url}">${esc(p.name)}</a>`).join(', ')}</td></tr>`).join('')}
      </tbody>
    </table></div>`;
}
const crumbsLd = (...items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
function guidePage(g) {
  const up = '../../';
  const title = g.title.length > 43 ? g.title : `${g.title} | Ruby Sparklers`;
  const desc = cut(g.meta || g.summary || g.title, 160);
  const image = g.image || 'images/logo-twin-eagle.png';
  const others = guides.filter(o => o !== g);
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', '@id': abs(g.url) + '#article', headline: g.title, description: desc, image: abs(image), datePublished: g.date || undefined, mainEntityOfPage: abs(g.url), author: { '@type': 'Organization', name: site.company_name || 'Ruby Sparklers', url: BASE }, publisher: { '@id': BASE + '#business' }, isPartOf: { '@id': BASE + '#website' }, inLanguage: 'en-IN' },
    crumbsLd(['Home', BASE], ['Guides', abs('guides/')], [g.title, abs(g.url)])
  ] };
  const main = `<main class="pp wrap guide">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Home</a> › <a href="${up}guides/">Guides</a> › <span>${esc(g.title)}</span></nav>
  <article>
    <h1>${esc(g.title)}</h1>
    ${(g.sections || []).map((s, i) => [
      s.heading ? `<h2>${esc(s.heading)}</h2>` : '',
      rich(s.text),
      s.show === 'size table' ? sizeTable(up) : '',
      i === 0 && g.image ? `<img class="g-pic" src="${up}${esc(g.image)}" alt="Sparkler boxes made by Ruby Sparklers, Sivakasi">` : ''
    ].filter(Boolean).join('\n    ')).join('\n    ')}
    ${(g.sources || []).length ? `<h2>Sources</h2>
    <ul>${g.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join('')}</ul>` : ''}
    <p class="pp-note">Written by ${esc(site.company_name)}, sparklers manufacturer in Sivakasi. ${esc(site.notice)}</p>
    <p><a class="btn btn-gold" href="${up}#products">See our sparklers</a></p>
  </article>
  <section class="pp-guides">
    <h2>More guides</h2>
    <div class="g-grid">${others.map(o => guideCard(o, up)).join('')}
    </div>
  </section>
</main>`;
  return layout({ up, title, desc, url: g.url, image, ld, main, ogType: 'article' });
}
function guideIndex() {
  const up = '../';
  const title = 'Sparkler guides: sizes, types, safety | Ruby Sparklers';
  const desc = 'Simple guides to sparklers from a Sivakasi manufacturer: sizes in cm and inches, types of sparklers, green crackers, safety and wedding sparklers.';
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', '@id': abs('guides/'), url: abs('guides/'), name: title, description: desc, isPartOf: { '@id': BASE + '#website' }, inLanguage: 'en-IN' },
    crumbsLd(['Home', BASE], ['Guides', abs('guides/')])
  ] };
  const main = `<main class="pp wrap guide">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Home</a> › <span>Guides</span></nav>
  <h1>Sparkler guides</h1>
  <p>Simple answers about sparklers, from the people who make them in Sivakasi.</p>
  <div class="g-grid">${guides.map(g => guideCard(g, up)).join('')}
  </div>
</main>`;
  return layout({ up, title, desc, url: 'guides/', image: 'images/products/30cm-uv-print-box.jpg', ld, main });
}

// ---------- Write files ----------
const changed = new Set();
function write(rel, content) {
  const f = path.join(root, rel);
  const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  if (old === content) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  changed.add(rel);
}
write('index.html', home);

// Remove pages of products that were deleted or hidden
const pdir = path.join(root, 'products');
const keep = new Set(products.map(p => p.slug));
if (fs.existsSync(pdir)) for (const d of fs.readdirSync(pdir)) if (!keep.has(d)) { fs.rmSync(path.join(pdir, d), { recursive: true }); changed.add('products/' + d); }
for (const p of products) write(p.url + 'index.html', productPage(p));

// Guides: same clean-up, then the guide pages and their list
const gdir = path.join(root, 'guides');
if (fs.existsSync(gdir)) for (const d of fs.readdirSync(gdir)) if (guides.length ? d !== 'index.html' && !usedGuides.has(d) : true) { fs.rmSync(path.join(gdir, d), { recursive: true }); changed.add('guides/' + d); }
for (const g of guides) write(g.url + 'index.html', guidePage(g));
if (guides.length) write('guides/index.html', guideIndex());

// Sitemap: keep the old date for pages that did not change
const oldMap = fs.existsSync(path.join(root, 'sitemap.xml')) ? read('sitemap.xml') : '';
const lastmod = {};
for (const m of oldMap.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) lastmod[m[1]] = m[2];
const entry = (rel, file, imgs, pri) => {
  const loc = abs(rel);
  const mod = changed.has(file) || !lastmod[loc] ? today : lastmod[loc];
  return `  <url>
    <loc>${esc(loc)}</loc>
    <lastmod>${mod}</lastmod>
    <priority>${pri}</priority>${imgs.map(i => `
    <image:image><image:loc>${esc(abs(i))}</image:loc></image:image>`).join('')}
  </url>`;
};
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${[entry('', 'index.html', ['images/logo-twin-eagle.png'], '1.0'),
  ...products.map(p => entry(p.url, p.url + 'index.html', [p.image, ...(p.more_images || [])].filter(Boolean), '0.8')),
  ...(guides.length ? [entry('guides/', 'guides/index.html', [], '0.6')] : []),
  ...guides.map(g => entry(g.url, g.url + 'index.html', [g.image].filter(Boolean), '0.7'))].join('\n')}
</urlset>
`;
write('sitemap.xml', sitemap);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);

console.log(changed.size ? 'Updated:\n  ' + [...changed].join('\n  ') : 'Nothing to update.');
