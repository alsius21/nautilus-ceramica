import { APP_VERSION, BRAND_NAME } from '@/consts';
import { exhibitionOgImage, getAbout, getCookies, getLegal, getSlug, workOgImage } from '@/lib/content';
import { locales, t, type Locale } from '@/i18n';
import { resolveRoute } from './routes';
import { siteUrl } from './site';
import { lightThemeColor, themeBootstrap } from './theme';

const { origin: ORIGIN, pathname: BASE } = siteUrl;

type TextKey = Parameters<typeof t>[1];

const PATH_KEYS: TextKey[] = [
	'gallery.path',
	'exhibitions.path',
	'shop.path',
	'shop.article.path',
	'order.path',
	'shop.contact.path',
	'cookie.path',
	'legal.path',
	'about.path',
	'work.path',
];

export type MetaInput = {
	locale: Locale;
	title?: string;
	description?: string;
	path: string;
	image?: string;
	imageAlt?: string;
	imageWidth?: number;
	imageHeight?: number;
	ogType?: 'website' | 'article' | 'product';
	product?: { price?: number; availability?: string; sku?: string };
	noindex?: boolean;
};

function translatePath(locale: Locale, target: Locale, path: string): string {
	if (path === '/') return '/';
	const segments = path.split('/').filter(Boolean);
	const translated = segments.map((segment) => {
		for (const key of PATH_KEYS) {
			if (t(locale, key) === segment) return t(target, key);
		}
		const route = resolveRoute(`${locale === 'ca' ? '' : `/${locale}`}/${path.replace(/^\//, '')}`);
		if (route.kind === 'work') return getSlug(route.work, target);
		if (route.kind === 'shopWork') return getSlug(route.work, target);
		return segment;
	});
	return `/${translated.join('/')}`;
}

function withTrailingSlash(path: string): string {
	return path === '/' ? '/' : `${path.replace(/\/+$/, '')}/`;
}

export function pageUrl(locale: Locale, path: string): string {
	const prefix = locale === 'ca' ? '' : `/${locale}`;
	const translated = withTrailingSlash(translatePath(locale, locale, path));
	return `${ORIGIN}${BASE.replace(/\/$/, '')}${prefix}${translated}`;
}

export function alternateUrl(locale: Locale, target: Locale, path: string): string {
	const prefix = target === 'ca' ? '' : `/${target}`;
	const translated = withTrailingSlash(translatePath(locale, target, path));
	return `${ORIGIN}${BASE.replace(/\/$/, '')}${prefix}${translated}`;
}

export function metaFor(pathname: string): MetaInput {
	const route = resolveRoute(pathname);
	const { locale } = route;
	switch (route.kind) {
		case 'home':
			return { locale, path: '/', title: t(locale, 'home.title') };
		case 'gallery':
			return { locale, path: `/${t(locale, 'gallery.path')}`, title: t(locale, 'gallery.page.title'), description: t(locale, 'gallery.page.meta') };
		case 'work': {
			const work = route.work;
			return {
				locale,
				path: `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`,
				title: work.title[locale],
				description: work.meta[locale],
				image: workOgImage(work),
				imageAlt: work.images[0].alt[locale],
				ogType: 'article',
			};
		}
		case 'exhibitions':
			return { locale, path: `/${t(locale, 'exhibitions.path')}`, title: t(locale, 'exhibitions.page.title'), description: t(locale, 'exhibitions.page.meta') };
		case 'exhibition': {
			const exhibition = route.exhibition;
			return {
				locale,
				path: `/${t(locale, 'exhibitions.path')}/${exhibition.slug}`,
				title: exhibition.title[locale],
				description: exhibition.meta[locale],
				image: exhibitionOgImage(exhibition),
			};
		}
		case 'shop':
			return { locale, path: `/${t(locale, 'shop.path')}`, title: t(locale, 'shop.page.title'), description: t(locale, 'shop.page.meta') };
		case 'shopWork': {
			const work = route.work;
			const status = work.shop.status;
			const availability = status === 'available' ? 'InStock' : status === 'made_to_order' ? 'PreOrder' : 'OutOfStock';
			return {
				locale,
				path: `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(work, locale)}`,
				title: work.title[locale],
				description: work.meta[locale],
				image: workOgImage(work),
				imageAlt: work.images[0].alt[locale],
				ogType: 'product',
				product: { price: work.shop.price, availability, sku: work.id },
			};
		}
		case 'order':
			return { locale, path: `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`, title: t(locale, 'shop.contact.title'), description: t(locale, 'shop.contact.meta') };
		case 'about': {
			const about = getAbout(locale);
			return { locale, path: `/${t(locale, 'about.path')}`, title: about.title, description: about.lead };
		}
		case 'legal': {
			const legal = getLegal(locale);
			return { locale, path: `/${t(locale, 'legal.path')}`, title: legal.title, description: legal.lead };
		}
		case 'cookies': {
			const cookies = getCookies(locale);
			return { locale, path: `/${t(locale, 'cookie.path')}`, title: cookies.title, description: cookies.lead };
		}
		case 'pageEditor': {
			const page = route.page;
			const data = page === 'about' ? getAbout(locale) : page === 'legal' ? getLegal(locale) : getCookies(locale);
			const pathKey = page === 'about' ? 'about.path' : page === 'legal' ? 'legal.path' : 'cookie.path';
			return { locale, path: `/${t(locale, pathKey)}`, title: data.title, description: data.lead };
		}
		case 'pieceEditor':
			return { locale, path: `/${t(locale, 'gallery.path')}`, title: route.work?.title[locale] ?? t(locale, 'editor.add.path'), noindex: true };
		default:
			return { locale, path: '/', title: t(locale, 'notfound.title'), noindex: true };
	}
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Full document head contents for a route. */
export function renderHead(meta: MetaInput): string {
	const locale = meta.locale;
	const title = meta.title ?? BRAND_NAME;
	const description = meta.description ?? t(locale, 'meta.description');
	const fullTitle = meta.title ? `${title} · ${BRAND_NAME}` : BRAND_NAME;
	const ogImage = `${ORIGIN}${BASE}${meta.image ?? 'og-image.jpg'}`;
	const url = pageUrl(locale, meta.path);
	const alternates = locales.map((code) => ({ code, href: alternateUrl(locale, code, meta.path) }));
	const product = meta.product;
	const artformLabel = locale === 'ca' ? 'Ceràmica artesanal' : locale === 'es' ? 'Cerámica artesanal' : 'Handmade ceramics';
	const structuredData =
		product && product.price !== undefined
			? {
					'@context': 'https://schema.org',
					'@type': 'Product',
					name: title,
					description,
					image: [ogImage],
					url,
					sku: product.sku,
					brand: { '@type': 'Brand', name: BRAND_NAME },
					offers: {
						'@type': 'Offer',
						url,
						price: product.price,
						priceCurrency: 'EUR',
						availability: `https://schema.org/${product.availability ?? 'InStock'}`,
					},
				}
			: product
				? {
						'@context': 'https://schema.org',
						'@type': 'VisualArtwork',
						name: title,
						description,
						image: [ogImage],
						url,
						artform: artformLabel,
						creator: { '@type': 'Person', name: 'Zara Castillo Martínez' },
					}
				: {
						'@context': 'https://schema.org',
						'@type': 'WebSite',
						name: BRAND_NAME,
						url: `${ORIGIN}${BASE}`,
						inLanguage: locale,
						description,
						image: ogImage,
						author: { '@type': 'Person', name: 'Zara Castillo Martínez' },
					};

	const tags: string[] = [];
	tags.push('<meta charset="utf-8">');
	tags.push('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
	tags.push('<meta name="color-scheme" content="light dark">');
	tags.push(`<link rel="icon" href="${BASE}favicon.ico" sizes="16x16 32x32 48x48">`);
	tags.push(`<link rel="icon" type="image/png" href="${BASE}favicon.png" sizes="48x48">`);
	tags.push(`<link rel="icon" type="image/svg+xml" href="${BASE}favicon.svg" sizes="any">`);
	tags.push(`<title>${escape(fullTitle)}</title>`);
	tags.push(`<meta name="description" content="${escape(description)}">`);
	if (meta.noindex) tags.push('<meta name="robots" content="noindex, follow">');
	if (!meta.noindex) {
		tags.push(`<link rel="canonical" href="${url}">`);
		for (const alt of alternates) tags.push(`<link rel="alternate" hreflang="${alt.code}" href="${alt.href}">`);
		tags.push(`<link rel="alternate" hreflang="x-default" href="${alternateUrl(locale, 'ca', meta.path)}">`);
	}
	tags.push(`<meta property="og:site_name" content="${BRAND_NAME}">`);
	tags.push(`<meta property="og:type" content="${meta.ogType ?? 'website'}">`);
	tags.push(`<meta property="og:title" content="${escape(fullTitle)}">`);
	tags.push(`<meta property="og:description" content="${escape(description)}">`);
	tags.push(`<meta property="og:url" content="${url}">`);
	tags.push(`<meta property="og:image" content="${ogImage}">`);
	tags.push('<meta property="og:image:type" content="image/jpeg">');
	tags.push(`<meta property="og:image:width" content="${meta.imageWidth ?? 1200}">`);
	tags.push(`<meta property="og:image:height" content="${meta.imageHeight ?? 630}">`);
	if (meta.imageAlt) tags.push(`<meta property="og:image:alt" content="${escape(meta.imageAlt)}">`);
	tags.push(`<meta property="og:locale" content="${locale}">`);
	for (const alt of alternates.filter((entry) => entry.code !== locale)) tags.push(`<meta property="og:locale:alternate" content="${alt.code}">`);
	tags.push('<meta name="twitter:card" content="summary_large_image">');
	tags.push(`<meta name="twitter:title" content="${escape(fullTitle)}">`);
	tags.push(`<meta name="twitter:description" content="${escape(description)}">`);
	tags.push(`<meta name="twitter:image" content="${ogImage}">`);
	if (meta.imageAlt) tags.push(`<meta name="twitter:image:alt" content="${escape(meta.imageAlt)}">`);
	tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData)}</script>`);
	tags.push(`<link rel="manifest" href="${BASE}manifest.webmanifest">`);
	tags.push(`<meta name="theme-color" content="${lightThemeColor}">`);
	tags.push(`<script>${themeBootstrap}</script>`);
	tags.push('<meta name="mobile-web-app-capable" content="yes">');
	tags.push('<meta name="apple-mobile-web-app-capable" content="yes">');
	tags.push('<meta name="apple-mobile-web-app-status-bar-style" content="default">');
	tags.push(`<meta name="apple-mobile-web-app-title" content="${BRAND_NAME}">`);
	tags.push(`<meta name="version" content="${escape(APP_VERSION)}">`);
	tags.push(`<link rel="apple-touch-icon" href="${BASE}apple-touch-icon.png" sizes="180x180">`);
	return tags.join('');
}

function setMetaAttr(selector: string, attr: string, value: string) {
	const el = document.head.querySelector(selector);
	if (el) el.setAttribute(attr, value);
}

/** Synchronise document title, canonical URL, and Open Graph tags on client-side SPA navigation. */
export function syncDocumentMeta(pathname: string): void {
	const meta = metaFor(pathname);
	const locale = meta.locale;
	const title = meta.title ?? BRAND_NAME;
	const description = meta.description ?? t(locale, 'meta.description');
	const fullTitle = meta.title ? `${title} · ${BRAND_NAME}` : BRAND_NAME;
	const ogImage = `${ORIGIN}${BASE}${meta.image ?? 'og-image.jpg'}`;
	const url = pageUrl(locale, meta.path);

	document.documentElement.lang = locale;
	document.title = fullTitle;
	setMetaAttr('meta[name="description"]', 'content', description);
	setMetaAttr('link[rel="canonical"]', 'href', url);
	setMetaAttr('meta[property="og:type"]', 'content', meta.ogType ?? 'website');
	setMetaAttr('meta[property="og:title"]', 'content', fullTitle);
	setMetaAttr('meta[property="og:description"]', 'content', description);
	setMetaAttr('meta[property="og:url"]', 'content', url);
	setMetaAttr('meta[property="og:image"]', 'content', ogImage);
	setMetaAttr('meta[property="og:locale"]', 'content', locale);
	setMetaAttr('meta[name="twitter:title"]', 'content', fullTitle);
	setMetaAttr('meta[name="twitter:description"]', 'content', description);
	setMetaAttr('meta[name="twitter:image"]', 'content', ogImage);

	const altText = meta.imageAlt ?? '';
	for (const [prop, attrName] of [
		['og:image:alt', 'property'],
		['twitter:image:alt', 'name'],
	] as const) {
		const existing = document.head.querySelector(`meta[${attrName}="${prop}"]`);
		if (altText) {
			if (existing) existing.setAttribute('content', altText);
			else {
				const tag = document.createElement('meta');
				tag.setAttribute(attrName, prop);
				tag.setAttribute('content', altText);
				document.head.appendChild(tag);
			}
		} else if (existing) {
			existing.remove();
		}
	}
}
