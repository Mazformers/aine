// Recorded-style responses for the collector's tests. Plain objects, no network.

export const shopFeed = (n = 2) => ({
  products: Array.from({ length: n }, (_, i) => ({
    id: 1000 + i,
    title: i === 0 ? 'The Ava Oval Lab Grown Diamond Solitaire Engagement Ring' : 'Classic Tennis Bracelet Lab Diamond',
    handle: i === 0 ? 'ava-oval' : 'classic-tennis',
    product_type: i === 0 ? 'Engagement Rings' : 'Bracelets',
    tags: i === 0 ? ['Lab Grown', 'Oval'] : 'Lab Diamond, Tennis',
    body_html: '<p>Lovely.</p>',
    options: [{ name: 'Carat', values: ['1ct', '1.5ct'] }, { name: 'Metal', values: ['18K Yellow Gold'] }],
    variants: i === 0
      ? [{ id: 11, title: '1ct / 18K Yellow Gold', price: '2950.00', option1: '1ct', option2: '18K Yellow Gold' },
         { id: 12, title: '1.5ct / 18K Yellow Gold', price: '3450.00', option1: '1.5ct', option2: '18K Yellow Gold' }]
      : [{ id: 21, title: 'Default Title', price: '1999.00', option1: 'Default Title' }],
  })),
});

export const jsonLdPage = (name, price, currency = 'AUD') => `<!doctype html><html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},{"@type":"Product","name":"${name}","category":"Rings","sku":"SKU-${price}","offers":[{"@type":"Offer","price":"${price}","priceCurrency":"${currency}","name":"18ct yellow gold","sku":"V-${price}"}]}]}</script>
</head><body>Product</body></html>`;

export const sitemapIndex = (origin) => `<?xml version="1.0"?><sitemapindex><sitemap><loc>${origin}/sitemap_products_1.xml</loc></sitemap><sitemap><loc>${origin}/sitemap_pages_1.xml</loc></sitemap></sitemapindex>`;
export const productSitemap = (origin) => `<?xml version="1.0"?><urlset><url><loc>${origin}/products/round-lab-1ct</loc></url><url><loc>${origin}/products/pear-lab-2ct</loc></url></urlset>`;

/** A fetch that answers from a table of address → { status, body }. Records every address asked for. */
export function fakeFetch(routes) {
  const asked = [];
  const fetch = async (url, opts = {}) => {
    asked.push({ url: String(url), headers: opts.headers ?? {} });
    const r = routes[String(url)];
    if (!r) return { ok: false, status: 404, text: async () => 'Not found', json: async () => { throw new Error('not json'); }, headers: new Map() };
    const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, text: async () => body, json: async () => JSON.parse(body), headers: new Map() };
  };
  return { fetch, asked };
}
