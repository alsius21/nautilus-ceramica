import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { loadEnv } from 'vite';

const root = path.resolve('dist');

// Expose exact client build version + .env values to SSR before importing app modules.
try {
	const versionMeta = JSON.parse(await readFile(path.join(root, '.vite', 'version.json'), 'utf8'));
	if (versionMeta.version) process.env.PUBLIC_APP_VERSION = versionMeta.version;
	if (versionMeta.detail) process.env.PUBLIC_APP_VERSION_DETAIL = versionMeta.detail;
} catch { /* Fallback to default in src/consts.ts */ }

const env = loadEnv('production', process.cwd(), '');
for (const [key, value] of Object.entries(env)) {
	if (process.env[key] === undefined) process.env[key] = value;
}

const { render } = await import('./src/ssr.tsx');
const { alternateUrl, metaFor, pageUrl, renderHead } = await import('./src/seo.ts');
const { exhibitions, getSlug, works } = await import('./src/lib/content.ts');
const { locales, t } = await import('./src/i18n/index.ts');
const { siteUrl } = await import('./src/site.ts');
const { lightThemeColor, themeBootstrap } = await import('./src/theme.ts');

const base = siteUrl.pathname;
const manifest = JSON.parse(await readFile(path.join(root, '.vite', 'manifest.json'), 'utf8'));
const entry = manifest['index.html'];
const js = `${base}${entry.file}`;
const css = entry.css?.map((file) => `${base}${file}`) ?? [`${base}assets/index.css`];

// Generate universal 1200x630 JPEG Open Graph cards for every piece and exhibition
// so iOS Share Sheet, WhatsApp, iMessage, and Telegram display full uncropped previews.
const STUDIO_PAPER = { r: 241, g: 237, b: 228, alpha: 1 };
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_PAD_X = 48;
const OG_PAD_Y = 32;

async function generateOgCard(sourceWebpRel, outRelJpg) {
	const srcFile = path.join('public', 'images', `${sourceWebpRel}.webp`);
	const destFile = path.join(root, outRelJpg);
	await mkdir(path.dirname(destFile), { recursive: true });
	const innerWidth = OG_WIDTH - OG_PAD_X * 2;
	const innerHeight = OG_HEIGHT - OG_PAD_Y * 2;
	const fitted = await sharp(srcFile)
		.resize(innerWidth, innerHeight, { fit: 'inside', withoutEnlargement: true })
		.toBuffer();
	await sharp({
		create: {
			width: OG_WIDTH,
			height: OG_HEIGHT,
			channels: 4,
			background: STUDIO_PAPER,
		},
	})
		.composite([{ input: fitted, gravity: 'center' }])
		.jpeg({ quality: 84, mozjpeg: true })
		.toFile(destFile);
}

await Promise.all([
	...works.map((work) => generateOgCard(work.images[0].file, `og/works/${work.id}.jpg`)),
	...exhibitions.map((exhibition) => generateOgCard(exhibition.images[0].file, `og/exhibitions/${exhibition.slug}.jpg`)),
]);

function localizedPrefix(locale) { return locale === 'ca' ? '' : `/${locale}`; }
function addRoute(routes, route) {
	if (route.endsWith('.html')) routes.add(route);
	else routes.add(`${route.replace(/\/+$/, '') || ''}/`);
}
function aliases(work, locale) { return new Set([getSlug(work, locale), work.id]); }
function generateRoutes() {
	const routes = new Set(['/', '/404.html']);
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

const routes = generateRoutes();
const canonicalEntries = [];

for (const route of routes) {
	const pathname = `${base}${route.slice(1)}`;
	const html = render(pathname);
	const meta = metaFor(pathname);
	meta.imageWidth = OG_WIDTH;
	meta.imageHeight = OG_HEIGHT;
	const head = `${renderHead(meta)}${css.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}`;
	const document = `<!doctype html><html lang="${meta.locale}"><head>${head}</head><body><div id="root">${html}</div><script type="module" src="${js}"></script></body></html>`;
	const relative = route.slice(1);
	if (relative.endsWith('.html')) {
		await writeFile(path.join(root, relative), document);
	} else {
		const folder = path.join(root, relative.replace(/\/$/, ''));
		await mkdir(folder, { recursive: true });
		await writeFile(path.join(folder, 'index.html'), document);
		const servedUrl = new URL(relative, siteUrl).href;
		const canonicalUrl = pageUrl(meta.locale, meta.path);
		if (!meta.noindex && servedUrl === canonicalUrl) {
			canonicalEntries.push({ loc: canonicalUrl, locale: meta.locale, path: meta.path });
		}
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
	background_color: lightThemeColor,
	theme_color: lightThemeColor,
	icons: [
		{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
		{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
		{ src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
	],
};
await writeFile(path.join(root, 'manifest.webmanifest'), JSON.stringify(manifestJson));

// Sitemap — strictly canonical public routes (zero aliases) with reciprocal hreflang alternates.
const sitemapUrls = canonicalEntries
	.map(({ loc, locale, path: metaPath }) => {
		const altLinks = locales
			.map((code) => `<xhtml:link rel="alternate" hreflang="${code}" href="${alternateUrl(locale, code, metaPath)}"/>`)
			.join('');
		const xDefault = `<xhtml:link rel="alternate" hreflang="x-default" href="${alternateUrl(locale, 'ca', metaPath)}"/>`;
		return `<url><loc>${loc}</loc>${altLinks}${xDefault}</url>`;
	})
	.join('');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${sitemapUrls}</urlset>`;
await writeFile(path.join(root, 'sitemap-0.xml'), sitemap);
await writeFile(
	path.join(root, 'sitemap-index.xml'),
	`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${new URL('sitemap-0.xml', siteUrl)}</loc></sitemap></sitemapindex>`,
);

await writeFile(
	path.join(root, 'robots.txt'),
	['User-agent: *', 'Allow: /', '', `Sitemap: ${new URL('sitemap-index.xml', siteUrl)}`, ''].join('\n'),
);

// Cloudflare Static Assets HTTP security & cache headers (_headers).
const themeScriptSha256 = createHash('sha256').update(themeBootstrap, 'utf8').digest('base64');
const csp = [
	"default-src 'self'",
	`script-src 'self' 'sha256-${themeScriptSha256}' https://challenges.cloudflare.com`,
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self'",
	"connect-src 'self' https://challenges.cloudflare.com",
	"frame-src https://challenges.cloudflare.com",
	"worker-src 'self'",
	"manifest-src 'self'",
	"base-uri 'self'",
	"form-action 'self'",
	"frame-ancestors 'none'",
].join('; ');

const headersFile = [
	'/*',
	'  Strict-Transport-Security: max-age=31536000; includeSubDomains',
	'  X-Content-Type-Options: nosniff',
	'  Referrer-Policy: strict-origin-when-cross-origin',
	'  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
	`  Content-Security-Policy: ${csp}`,
	'',
	'/assets/*',
	'  Cache-Control: public, max-age=31536000, immutable',
	'',
	'/images/*',
	'  Cache-Control: public, max-age=604800, stale-while-revalidate=86400',
	'',
	'/og/*',
	'  Cache-Control: public, max-age=604800, stale-while-revalidate=86400',
	'',
].join('\n');
await writeFile(path.join(root, '_headers'), headersFile);

const generatedDir = path.resolve('workers', 'site', 'generated');
await mkdir(generatedDir, { recursive: true });
await writeFile(
	path.join(generatedDir, 'asset-manifest.mjs'),
	`export const assetManifest = ${JSON.stringify({ js, css, csp }, null, 2)};\n`,
	'utf8',
);

// Service worker — lean app-shell precache + on-demand runtime caching.
const { generateSW } = await import('workbox-build');
await generateSW({
	globDirectory: root,
	globPatterns: [
		'assets/*.{js,css,woff2}',
		'*.{ico,png,svg,webmanifest}',
		'index.html',
		'404.html',
		'es/index.html',
		'en/index.html',
	],
	swDest: path.join(root, 'sw.js'),
	sourcemap: false,
	cleanupOutdatedCaches: true,
	skipWaiting: true,
	clientsClaim: true,
	runtimeCaching: [
		{
			urlPattern: ({ request, sameOrigin }) => sameOrigin && request.mode === 'navigate',
			handler: 'NetworkFirst',
			options: {
				cacheName: 'nautilus-pages',
				networkTimeoutSeconds: 3,
				expiration: { maxEntries: 60, maxAgeSeconds: 7 * 24 * 60 * 60 },
			},
		},
		{
			urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
			handler: 'CacheFirst',
			options: {
				cacheName: 'nautilus-images',
				expiration: { maxEntries: 90, maxAgeSeconds: 30 * 24 * 60 * 60 },
			},
		},
	],
});

console.log(`React prerendered ${routes.length} routes (${canonicalEntries.length} canonical in sitemap) to ${root}`);
