import React from 'react';
import { renderToString } from 'react-dom/server.edge';
import { MemoryRouter } from 'react-router';
import {
	ContentProvider,
	defaultSnapshot,
	getSlug,
	type SiteSnapshot,
} from '@/lib/content';
import { locales, t, type Locale } from '@/i18n';
import App from './App';
import { resolveRoute } from './routes';
import { alternateUrl, buildStructuredData, metaFor, pageUrl, renderHead } from './seo';
import { siteUrl } from './site';

function localizedPrefix(locale: Locale) {
	return locale === 'ca' ? '' : `/${locale}`;
}

export function renderDocument({
	pathname,
	snapshot = defaultSnapshot,
	js,
	css,
	siteOrigin = siteUrl.origin,
}: {
	pathname: string;
	snapshot?: SiteSnapshot;
	js: string;
	css: readonly string[];
	siteOrigin?: string;
}) {
	const route = resolveRoute(pathname, snapshot);
	const status = route.kind === 'notfound' ? 404 : 200;
	const html = renderToString(
		<ContentProvider snapshot={snapshot}>
			<MemoryRouter initialEntries={[pathname]}>
				<App />
			</MemoryRouter>
		</ContentProvider>,
	);

	const meta = metaFor(pathname, snapshot);
	meta.imageWidth = 1200;
	meta.imageHeight = 630;
	const head = `${renderHead(meta, snapshot, siteOrigin)}${css.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}`;
	const safeSnapshot = JSON.stringify(snapshot).replace(/</g, '\\u003c');
	const dataScript = `<script id="nautilus-cms-data" type="application/json">${safeSnapshot}</script>`;
	const document = `<!doctype html><html lang="${meta.locale}"><head>${head}</head><body><div id="root">${html}</div>${dataScript}<script type="module" src="${js}"></script></body></html>`;

	return { status, html: document, meta };
}

export function buildSitemapXml(snapshot: SiteSnapshot = defaultSnapshot, origin = siteUrl.origin): string {
	const entries: Array<{ loc: string; locale: Locale; path: string }> = [];
	const seen = new Set<string>();

	const addEntry = (locale: Locale, metaPath: string) => {
		const loc = pageUrl(locale, metaPath, snapshot, origin);
		if (seen.has(loc)) return;
		seen.add(loc);
		entries.push({ loc, locale, path: metaPath });
	};

	for (const locale of locales) {
		addEntry(locale, '/');
		for (const key of ['gallery.path', 'exhibitions.path', 'about.path', 'legal.path', 'cookie.path', 'shop.path'] as const) {
			addEntry(locale, `/${t(locale, key)}`);
		}
		addEntry(locale, `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`);
		for (const work of snapshot.works) {
			const slug = getSlug(work, locale);
			addEntry(locale, `/${t(locale, 'gallery.path')}/${slug}`);
			if (work.shop.available) {
				addEntry(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${slug}`);
			}
		}
		for (const exhibition of snapshot.exhibitions) {
			addEntry(locale, `/${t(locale, 'exhibitions.path')}/${exhibition.slug}`);
		}
	}

	const urls = entries
		.map(({ loc, locale, path: metaPath }) => {
			const altLinks = locales
				.map((code) => `<xhtml:link rel="alternate" hreflang="${code}" href="${alternateUrl(locale, code, metaPath, snapshot, origin)}"/>`)
				.join('');
			const xDefault = `<xhtml:link rel="alternate" hreflang="x-default" href="${alternateUrl(locale, 'ca', metaPath, snapshot, origin)}"/>`;
			return `<url><loc>${loc}</loc>${altLinks}${xDefault}</url>`;
		})
		.join('');

	return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`;
}

export function buildSitemapIndexXml(origin = siteUrl.origin): string {
	const base = siteUrl.pathname;
	const sitemapUrl = new URL('sitemap-0.xml', `${origin}${base}`).href;
	return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${sitemapUrl}</loc></sitemap></sitemapindex>`;
}

export function buildRobotsTxt(origin = siteUrl.origin): string {
	const base = siteUrl.pathname;
	const sitemapIndexUrl = new URL('sitemap-index.xml', `${origin}${base}`).href;
	return ['User-agent: *', 'Allow: /', '', `Sitemap: ${sitemapIndexUrl}`, ''].join('\n');
}

export { buildStructuredData, defaultSnapshot, localizedPrefix, metaFor, renderHead };
