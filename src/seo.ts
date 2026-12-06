import { APP_VERSION, BRAND_NAME } from '@/consts';
import {
	defaultSnapshot,
	exhibitionOgImage,
	getAbout,
	getCookies,
	getHome,
	getLegal,
	getSlug,
	getStudio,
	workOgImage,
	type SiteSnapshot,
} from '@/lib/content';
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
	entityKind?: 'work' | 'exhibition' | 'shopWork' | 'page';
	artwork?: { made?: string; category?: string; madeAt?: string; dimensions?: string };
	exhibition?: { venue: string; url?: string };
	product?: { price?: number; availability?: string; sku?: string };
	noindex?: boolean;
};

function translatePath(locale: Locale, target: Locale, path: string, snapshot: SiteSnapshot): string {
	if (path === '/') return '/';
	const segments = path.split('/').filter(Boolean);
	const translated = segments.map((segment) => {
		for (const key of PATH_KEYS) {
			if (t(locale, key) === segment) return t(target, key);
		}
		const route = resolveRoute(`${locale === 'ca' ? '' : `/${locale}`}/${path.replace(/^\//, '')}`, snapshot);
		if (route.kind === 'work') return getSlug(route.work, target);
		if (route.kind === 'shopWork') return getSlug(route.work, target);
		return segment;
	});
	return `/${translated.join('/')}`;
}

function withTrailingSlash(path: string): string {
	return path === '/' ? '/' : `${path.replace(/\/+$/, '')}/`;
}

export function pageUrl(locale: Locale, path: string, snapshot: SiteSnapshot = defaultSnapshot, origin = ORIGIN): string {
	const prefix = locale === 'ca' ? '' : `/${locale}`;
	const translated = withTrailingSlash(translatePath(locale, locale, path, snapshot));
	return `${origin}${BASE.replace(/\/$/, '')}${prefix}${translated}`;
}

export function alternateUrl(locale: Locale, target: Locale, path: string, snapshot: SiteSnapshot = defaultSnapshot, origin = ORIGIN): string {
	const prefix = target === 'ca' ? '' : `/${target}`;
	const translated = withTrailingSlash(translatePath(locale, target, path, snapshot));
	return `${origin}${BASE.replace(/\/$/, '')}${prefix}${translated}`;
}

export function metaFor(pathname: string, snapshot: SiteSnapshot = defaultSnapshot): MetaInput {
	const route = resolveRoute(pathname, snapshot);
	const { locale } = route;
	const home = getHome(locale, snapshot);
	switch (route.kind) {
		case 'home':
			return { locale, path: '/', title: t(locale, 'home.title'), entityKind: 'page' };
		case 'gallery':
			return { locale, path: `/${t(locale, 'gallery.path')}`, title: home.galleryTitle, description: t(locale, 'gallery.page.meta'), entityKind: 'page' };
		case 'work': {
			const work = route.work;
			return {
				locale,
				path: `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`,
				title: work.title[locale],
				description: work.meta[locale],
				image: workOgImage(work),
				imageAlt: work.images[0]?.alt?.[locale],
				ogType: 'article',
				entityKind: 'work',
				artwork: {
					made: work.made,
					category: work.category,
					madeAt: work.madeAt,
					dimensions: work.shop.dimensions,
				},
			};
		}
		case 'exhibitions':
			return { locale, path: `/${t(locale, 'exhibitions.path')}`, title: home.exhibitionsTitle, description: t(locale, 'exhibitions.page.meta'), entityKind: 'page' };
		case 'exhibition': {
			const exhibition = route.exhibition;
			return {
				locale,
				path: `/${t(locale, 'exhibitions.path')}/${exhibition.slug}`,
				title: exhibition.title[locale],
				description: exhibition.meta[locale],
				image: exhibitionOgImage(exhibition),
				imageAlt: exhibition.images[0]?.alt?.[locale],
				ogType: 'article',
				entityKind: 'exhibition',
				exhibition: {
					venue: exhibition.venue[locale],
					url: exhibition.url,
				},
			};
		}
		case 'shop':
			return { locale, path: `/${t(locale, 'shop.path')}`, title: home.shopTitle, description: t(locale, 'shop.page.meta'), entityKind: 'page' };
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
				imageAlt: work.images[0]?.alt?.[locale],
				ogType: 'product',
				entityKind: 'shopWork',
				artwork: {
					made: work.made,
					category: work.category,
					madeAt: work.madeAt,
					dimensions: work.shop.dimensions,
				},
				product: { price: work.shop.price, availability, sku: work.id },
			};
		}
		case 'order':
			return { locale, path: `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`, title: t(locale, 'shop.contact.title'), description: t(locale, 'shop.contact.meta'), entityKind: 'page' };
		case 'about': {
			const about = getAbout(locale, snapshot);
			return { locale, path: `/${t(locale, 'about.path')}`, title: about.title, description: about.lead, entityKind: 'page' };
		}
		case 'legal': {
			const legal = getLegal(locale, snapshot);
			return { locale, path: `/${t(locale, 'legal.path')}`, title: legal.title, description: legal.lead, entityKind: 'page' };
		}
		case 'cookies': {
			const cookies = getCookies(locale, snapshot);
			return { locale, path: `/${t(locale, 'cookie.path')}`, title: cookies.title, description: cookies.lead, entityKind: 'page' };
		}
		default:
			return { locale, path: '/', title: t(locale, 'notfound.title'), noindex: true, entityKind: 'page' };
	}
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildStructuredData(meta: MetaInput, snapshot: SiteSnapshot = defaultSnapshot, origin = ORIGIN): Record<string, unknown> {
	const locale = meta.locale;
	const brandName = getStudio(snapshot).brandName || BRAND_NAME;
	const title = meta.title ?? brandName;
	const description = meta.description ?? t(locale, 'meta.description');
	const ogImage = `${origin}${BASE}${meta.image ?? 'og-image.jpg'}`;
	const url = pageUrl(locale, meta.path, snapshot, origin);
	const artformLabel = locale === 'ca' ? 'Ceràmica artesanal' : locale === 'es' ? 'Cerámica artesanal' : 'Handmade ceramics';
	const artMediumLabel = locale === 'ca' ? 'Gres i ceràmica modelada a mà' : locale === 'es' ? 'Gres y cerámica modelada a mano' : 'Stoneware and handmade ceramics';
	const product = meta.product;

	if (product && product.price !== undefined) {
		return {
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: title,
			description,
			image: [ogImage],
			url,
			sku: product.sku,
			brand: { '@type': 'Brand', name: brandName },
			offers: {
				'@type': 'Offer',
				url,
				price: product.price,
				priceCurrency: 'EUR',
				availability: `https://schema.org/${product.availability ?? 'InStock'}`,
			},
		};
	}

	if (meta.entityKind === 'work' || meta.entityKind === 'shopWork' || product) {
		const artwork: Record<string, unknown> = {
			'@context': 'https://schema.org',
			'@type': 'VisualArtwork',
			name: title,
			description,
			image: [ogImage],
			url,
			artform: artformLabel,
			artMedium: artMediumLabel,
			creator: { '@type': 'Person', name: 'Zara Castillo Martínez' },
		};
		if (meta.artwork?.madeAt) artwork.dateCreated = meta.artwork.madeAt;
		return artwork;
	}

	if (meta.entityKind === 'exhibition' && meta.exhibition) {
		const event: Record<string, unknown> = {
			'@context': 'https://schema.org',
			'@type': 'ExhibitionEvent',
			name: title,
			description,
			image: [ogImage],
			url,
			location: {
				'@type': 'Place',
				name: meta.exhibition.venue,
			},
			organizer: { '@type': 'Person', name: 'Zara Castillo Martínez' },
		};
		if (meta.exhibition.url) event.sameAs = meta.exhibition.url;
		return event;
	}

	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: brandName,
		url: `${origin}${BASE}`,
		inLanguage: locale,
		description,
		image: ogImage,
		author: { '@type': 'Person', name: 'Zara Castillo Martínez' },
	};
}

/** Full document head contents for a route. */
export function renderHead(meta: MetaInput, snapshot: SiteSnapshot = defaultSnapshot, origin = ORIGIN): string {
	const locale = meta.locale;
	const brandName = getStudio(snapshot).brandName || BRAND_NAME;
	const title = meta.title ?? brandName;
	const description = meta.description ?? t(locale, 'meta.description');
	const fullTitle = meta.title ? `${title} · ${brandName}` : brandName;
	const ogImage = `${origin}${BASE}${meta.image ?? 'og-image.jpg'}`;
	const url = pageUrl(locale, meta.path, snapshot, origin);
	const alternates = locales.map((code) => ({ code, href: alternateUrl(locale, code, meta.path, snapshot, origin) }));
	const structuredData = buildStructuredData(meta, snapshot, origin);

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
		tags.push(`<link rel="alternate" hreflang="x-default" href="${alternateUrl(locale, 'ca', meta.path, snapshot, origin)}">`);
	}
	tags.push(`<meta property="og:site_name" content="${escape(brandName)}">`);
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
	tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`);
	tags.push(`<link rel="manifest" href="${BASE}manifest.webmanifest">`);
	tags.push(`<meta name="theme-color" content="${lightThemeColor}">`);
	tags.push(`<script>${themeBootstrap}</script>`);
	tags.push('<meta name="mobile-web-app-capable" content="yes">');
	tags.push('<meta name="apple-mobile-web-app-capable" content="yes">');
	tags.push('<meta name="apple-mobile-web-app-status-bar-style" content="default">');
	tags.push(`<meta name="apple-mobile-web-app-title" content="${escape(brandName)}">`);
	tags.push(`<meta name="version" content="${escape(APP_VERSION)}">`);
	tags.push(`<link rel="apple-touch-icon" href="${BASE}apple-touch-icon.png" sizes="180x180">`);
	return tags.join('');
}

function setMetaAttr(selector: string, attr: string, value: string) {
	const el = document.head.querySelector(selector);
	if (el) el.setAttribute(attr, value);
}

/** Synchronise document title, canonical URL, and Open Graph tags on client-side SPA navigation. */
export function syncDocumentMeta(pathname: string, snapshot: SiteSnapshot = defaultSnapshot): void {
	const meta = metaFor(pathname, snapshot);
	const locale = meta.locale;
	const brandName = getStudio(snapshot).brandName || BRAND_NAME;
	const title = meta.title ?? brandName;
	const description = meta.description ?? t(locale, 'meta.description');
	const fullTitle = meta.title ? `${title} · ${brandName}` : brandName;
	const ogImage = `${ORIGIN}${BASE}${meta.image ?? 'og-image.jpg'}`;
	const url = pageUrl(locale, meta.path, snapshot);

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
