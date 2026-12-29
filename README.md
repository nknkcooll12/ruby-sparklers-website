# Ruby Sparklers website

A simple showcase website for Ruby Sparklers (Twin Eagle Trade Mark), Sivakasi.
It shows the products we manufacture. There is no cart, no prices and no online selling.

## What is inside

| File | What it holds |
|---|---|
| `index.html` | The page layout |
| `assets/style.css` | Colours and design |
| `assets/app.js` | Builds the product cards, filters and pop-ups |
| `data/products.json` | **All products** (name, size, code, varieties, packing, photos) |
| `data/guides.json` | **Guides** (sizes, types, green crackers, safety, weddings) |
| `data/site.json` | **Company details** (phone, email, address, about text, certification logos) |
| `images/products/` | Product photos |
| `.pages.yml` | Settings for the easy editor (Pages CMS) |

## How to update products (no coding)

1. Go to https://app.pagescms.org and sign in with the GitHub account that holds this website.
2. Open the website, then **Products**.
3. To **change a design**: open the product, click **Main photo**, upload the new box photo, and click **Save**.
4. To **add a product**: click **Add an entry** at the bottom of the list, fill in the boxes, upload a photo, and click **Save**.
5. To **remove a product**: tick **Hide from website** (you can bring it back later), or delete the entry.
6. To change phone numbers, address or certification logos: open **Company details**.

The live website updates by itself about one minute after you click Save.

## Photo tips

* Use a clear photo of the box on a plain white background.
* Landscape (wider than tall) photos look best. About 1200 pixels wide is enough.
* Name files simply, for example `15cm-grand-master.jpg`.

## Search engines (SEO)

`tools/build.mjs` turns `data/products.json` and `data/site.json` into plain HTML that Google can read without JavaScript:
the product list and company details on the home page, one page per product under `products/`, one page per guide under `guides/`, structured data,
`sitemap.xml` and `robots.txt`. A GitHub Action (`.github/workflows/build.yml`) runs it after every edit, including edits
made in Pages CMS, so nothing needs to be done by hand. To run it yourself: `node tools/build.mjs`.
