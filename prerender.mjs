import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { loadEnv } from 'vite';

// tsx executes the SSR module outside Vite, so expose the same .env values
// before importing modules that read import.meta.env at module initialisation.
const env = loadEnv('production', process.cwd(), '');
for (const [key, value] of Object.entries(env)) {
	if (process.env[key] === undefined) process.env[key] = value;
}

const { render } = await import('./src/ssr.tsx');
const { metaFor, renderHead } = await import('./src/seo.ts');
const { exhibitions, getSlug, works } = await import('./src/lib/content.ts');
const { locales, t } = await import('./src/i18n/index.ts');
const { siteUrl } = await import('./src/site.ts');

const root = path.resolve('dist');
const base = siteUrl.pathname;
const manifest = JSON.parse(await readFile(path.join(root, '.vite', 'manifest.json'), 'utf8'));
const entry = manifest['index.html'];
const js = `${base}${entry.file}`;
const css = entry.css?.map((file) => `${base}${file}`) ?? [`${base}assets/index.css`];

function localizedPrefix(locale) { return locale === 'ca' ? '' : `/${locale}`; }
function addRoute(routes, route) {
	if (route.endsWith('.html')) routes.add(route);
	else routes.add(`${route.replace(/\/+$/, '') || ''}/`);
}
function aliases(work, locale) { return new Set([getSlug(work, locale), work.id]); }
function generateRoutes() {
	const routes = new Set(['/','/404.html']);
	for (const locale of locales) {
		const prefix = localizedPrefix(locale);
		addRoute(routes, prefix || '/');
		for (const key of ['gallery.path', 'exhibitions.path', 'about.path', 'legal.path', 'cookie.path', 'shop.path']) {
			addRoute(routes, `${prefix}/${t(locale, key)}`);
		}
		addRoute(routes, `${prefix}/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`);
		for (const work of works) {
			for (const slug of aliases(work, locale)) addRoute(routes, `${prefix}/${t(locale, 'gallery.path')}/${slug}`);
			if (work.shop.available) {
				for (const slug of aliases(work, locale)) addRoute(routes, `${prefix}/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${slug}`);
			}
		}
		for (const exhibition of exhibitions) addRoute(routes, `${prefix}/${t(locale, 'exhibitions.path')}/${exhibition.slug}`);
	}
	return [...routes].sort();
}

// The route list is derived from the React content source.
const routes = generateRoutes();

const dimensionCache = new Map();
async function dimensions(image) {
	if (!image) return {};
	if (dimensionCache.has(image)) return dimensionCache.get(image);
	let value = {};
	try {
		const metadata = await sharp(path.join('public', image)).metadata();
		value = { imageWidth: metadata.width, imageHeight: metadata.height };
	} catch {
		value = {};
	}
	dimensionCache.set(image, value);
	return value;
}

for (const route of routes) {
	const pathname = `${base}${route.slice(1)}`;
	const html = render(pathname);
	const meta = metaFor(pathname);
	// Work and shop pages receive explicit social image dimensions.
	if (meta.image && (meta.ogType === 'article' || meta.ogType === 'product')) {
		Object.assign(meta, await dimensions(meta.image));
	}
	const head = `${renderHead(meta)}${css.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}`;
	const document = `<!doctype html><html lang="${meta.locale}"><head>${head}</head><body><div id="root">${html}</div><script type="module" src="${js}"></script></body></html>`;
	const relative = route.slice(1);
	if (relative.endsWith('.html')) {
		await writeFile(path.join(root, relative), document);
	} else {
		const folder = path.join(root, relative.replace(/\/$/, ''));
		await mkdir(folder, { recursive: true });
		await writeFile(path.join(folder, 'index.html'), document);
	}
}

// PWA manifest.
const manifestJson = {
	name: 'nautilusceramica',
	short_name: 'nautilusceramica',
	description: 'Ceràmica artesanal de Zara Castillo Martínez. Peces úniques fetes a mà, del taller a l’exposició.',
	start_url: '.',
	scope: '.',
	lang: 'ca',
	display: 'standalone',
	background_color: '#eee9e1',
	theme_color: '#eee9e1',
	icons: [
		{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
		{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
		{ src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
	],
};
await writeFile(path.join(root, 'manifest.webmanifest'), JSON.stringify(manifestJson));

// Sitemap — public route set (404 and editors excluded).
const publicRoutes = routes.filter((route) => !route.endsWith('.html'));
const locs = publicRoutes.map((route) => new URL(route.slice(1), siteUrl).href);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">${locs.map((loc) => `<url><loc>${loc}</loc></url>`).join('')}</urlset>`;
await writeFile(path.join(root, 'sitemap-0.xml'), sitemap);
await writeFile(
	path.join(root, 'sitemap-index.xml'),
	`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${new URL('sitemap-0.xml', siteUrl)}</loc></sitemap></sitemapindex>`,
);

const editorPaths = locales.map((locale) => `${base.slice(0, -1)}${localizedPrefix(locale)}/${t(locale, 'editor.path')}/`);
await writeFile(
	path.join(root, 'robots.txt'),
	['User-agent: *', 'Allow: /', ...editorPaths.map((route) => `Disallow: ${route}`),
		'', `Sitemap: ${new URL('sitemap-index.xml', siteUrl)}`, ''].join('\n'),
);

// Service worker — workbox precache generated after every HTML page exists.
const { generateSW } = await import('workbox-build');
await generateSW({
	globDirectory: root,
	globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
	swDest: path.join(root, 'sw.js'),
	sourcemap: false,
	cleanupOutdatedCaches: true,
	skipWaiting: true,
	clientsClaim: true,
});

console.log(`React prerendered ${routes.length} routes to ${root}`);
