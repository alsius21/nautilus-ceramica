import { locales, t, type Locale } from '@/i18n';
import {
	defaultSnapshot,
	getAbout,
	getCookies,
	getLegal,
	getSlug,
	type AboutContent,
	type ContentImage,
	type ContentLifecycleStatus,
	type CookiesContent,
	type ExhibitionContent,
	type HomeContent,
	type LegalContent,
	type SiteSnapshot,
	type WorkContent,
} from '@/lib/content';
import { metaFor, pageUrl, renderHead } from '@/seo';
import { getPublicSiteOrigin, type AdminPageKey, type SlugRedirectEntry } from '../../lib/api';
import {
	runSeoAudit,
	type SeoAuditReport,
	type SeoImageAuditInput,
	type SeoLocaleInput,
	type SeoPeerEntry,
} from './seo-rules';

export type { SeoAuditReport, SeoIssue, SeoLocaleSummary, SeoSeverity } from './seo-rules';

function collectPeers(
	snapshot: SiteSnapshot,
	locale: Locale,
	excludeKey: string,
	origin: string,
): SeoPeerEntry[] {
	const peers: SeoPeerEntry[] = [];
	const pushRoute = (key: string, label: string, pathname: string) => {
		if (key === excludeKey) return;
		const meta = metaFor(pathname, snapshot);
		const brandName = snapshot.studio.brandName || 'nautilusceramica';
		const fullTitle = meta.title ? `${meta.title} · ${brandName}` : brandName;
		const description = meta.description ?? t(locale, 'meta.description');
		peers.push({ id: key, label, title: fullTitle, description });
	};

	const prefix = locale === 'ca' ? '' : `/${locale}`;
	pushRoute('page:home', 'Portada', `${prefix}/`);
	pushRoute('page:gallery', 'Galeria', `${prefix}/${t(locale, 'gallery.path')}/`);
	pushRoute('page:exhibitions', 'Exposicions', `${prefix}/${t(locale, 'exhibitions.path')}/`);
	pushRoute('page:shop', 'Botiga', `${prefix}/${t(locale, 'shop.path')}/`);
	pushRoute('page:about', 'Sobre', `${prefix}/${t(locale, 'about.path')}/`);
	pushRoute('page:legal', 'Avís legal', `${prefix}/${t(locale, 'legal.path')}/`);
	pushRoute('page:cookies', 'Cookies', `${prefix}/${t(locale, 'cookie.path')}/`);

	for (const work of snapshot.works) {
		if ((work.status ?? 'published') !== 'published') continue;
		const slug = getSlug(work, locale);
		pushRoute(`work:${work.id}`, work.title[locale], `${prefix}/${t(locale, 'gallery.path')}/${slug}/`);
	}
	for (const ex of snapshot.exhibitions) {
		if ((ex.status ?? 'published') !== 'published') continue;
		pushRoute(`exhibition:${ex.slug}`, ex.title[locale], `${prefix}/${t(locale, 'exhibitions.path')}/${ex.slug}/`);
	}
	void origin;
	return peers;
}

export function analyzeWorkSeo({
	work,
	rawFields,
	images,
	catalogWorks = [],
	catalogExhibitions = [],
	baseSnapshot = defaultSnapshot,
	redirects = [],
	routeMode = 'gallery',
	origin = getPublicSiteOrigin(),
}: {
	work: WorkContent;
	rawFields: {
		title: Record<Locale, string>;
		description: Record<Locale, string>;
		meta: Record<Locale, string>;
	};
	images: SeoImageAuditInput[];
	catalogWorks?: WorkContent[];
	catalogExhibitions?: ExhibitionContent[];
	baseSnapshot?: SiteSnapshot;
	redirects?: SlugRedirectEntry[];
	routeMode?: 'gallery' | 'shop';
	origin?: string;
}): SeoAuditReport {
	const mergedWorks = [
		work,
		...(catalogWorks.length > 0 ? catalogWorks : baseSnapshot.works).filter((item) => item.id !== work.id),
	];
	const snapshot: SiteSnapshot = {
		...baseSnapshot,
		works: mergedWorks,
		exhibitions: catalogExhibitions.length > 0 ? catalogExhibitions : baseSnapshot.exhibitions,
	};

	const localeInputs = {} as Record<Locale, SeoLocaleInput>;
	for (const code of locales) {
		const prefix = code === 'ca' ? '' : `/${code}`;
		const slug = getSlug(work, code);
		const pathname =
			routeMode === 'shop' && work.shop.available
				? `${prefix}/${t(code, 'shop.path')}/${t(code, 'shop.article.path')}/${slug}/`
				: `${prefix}/${t(code, 'gallery.path')}/${slug}/`;
		const meta = metaFor(pathname, snapshot);
		meta.imageWidth = 1200;
		meta.imageHeight = 630;
		const headHtml = renderHead(meta, snapshot, origin);
		const url = pageUrl(code, meta.path, snapshot, origin);
		const expectedSchemaType =
			routeMode === 'shop' && work.shop.available && work.shop.price !== undefined ? 'Product' : 'VisualArtwork';

		localeInputs[code] = {
			locale: code,
			url,
			headHtml,
			expectedSchemaType,
			activeSlug: slug,
			rawTitle: rawFields.title[code],
			rawDescription: rawFields.description[code],
			rawMeta: rawFields.meta[code],
			peers: collectPeers(snapshot, code, `work:${work.id}`, origin),
		};
	}

	return runSeoAudit({
		entityStatus: (work.status ?? 'published') as ContentLifecycleStatus,
		checkTranslationParity: true,
		locales: localeInputs,
		images,
		redirects: redirects.filter((r) => r.entityType === 'work' && r.entityId === work.id),
		entityType: 'work',
	});
}

export function analyzeExhibitionSeo({
	exhibition,
	rawFields,
	images,
	catalogWorks = [],
	catalogExhibitions = [],
	baseSnapshot = defaultSnapshot,
	origin = getPublicSiteOrigin(),
}: {
	exhibition: ExhibitionContent;
	rawFields: {
		title: Record<Locale, string>;
		description: Record<Locale, string>;
		meta: Record<Locale, string>;
	};
	images: SeoImageAuditInput[];
	catalogWorks?: WorkContent[];
	catalogExhibitions?: ExhibitionContent[];
	baseSnapshot?: SiteSnapshot;
	origin?: string;
}): SeoAuditReport {
	const mergedExhibitions = [
		exhibition,
		...(catalogExhibitions.length > 0 ? catalogExhibitions : baseSnapshot.exhibitions).filter(
			(item) => item.slug !== exhibition.slug,
		),
	];
	const snapshot: SiteSnapshot = {
		...baseSnapshot,
		works: catalogWorks.length > 0 ? catalogWorks : baseSnapshot.works,
		exhibitions: mergedExhibitions,
	};

	const localeInputs = {} as Record<Locale, SeoLocaleInput>;
	for (const code of locales) {
		const prefix = code === 'ca' ? '' : `/${code}`;
		const pathname = `${prefix}/${t(code, 'exhibitions.path')}/${exhibition.slug}/`;
		const meta = metaFor(pathname, snapshot);
		meta.imageWidth = 1200;
		meta.imageHeight = 630;
		const headHtml = renderHead(meta, snapshot, origin);
		const url = pageUrl(code, meta.path, snapshot, origin);

		localeInputs[code] = {
			locale: code,
			url,
			headHtml,
			expectedSchemaType: 'ExhibitionEvent',
			activeSlug: exhibition.slug,
			rawTitle: rawFields.title[code],
			rawDescription: rawFields.description[code],
			rawMeta: rawFields.meta[code],
			peers: collectPeers(snapshot, code, `exhibition:${exhibition.slug}`, origin),
		};
	}

	return runSeoAudit({
		entityStatus: (exhibition.status ?? 'published') as ContentLifecycleStatus,
		checkTranslationParity: true,
		locales: localeInputs,
		images,
		entityType: 'exhibition',
	});
}

export function analyzeEditorialPageSeo({
	pageKey,
	draftContent,
	baseSnapshot = defaultSnapshot,
	origin = getPublicSiteOrigin(),
}: {
	pageKey: Exclude<AdminPageKey, 'studio'>;
	draftContent:
		| Record<Locale, HomeContent>
		| Record<Locale, AboutContent>
		| Record<Locale, LegalContent>
		| Record<Locale, CookiesContent>;
	baseSnapshot?: SiteSnapshot;
	origin?: string;
}): SeoAuditReport {
	const snapshot: SiteSnapshot = {
		...baseSnapshot,
		...(pageKey === 'home' ? { home: draftContent as Record<Locale, HomeContent> } : {}),
		...(pageKey === 'about' ? { about: draftContent as Record<Locale, AboutContent> } : {}),
		...(pageKey === 'legal' ? { legal: draftContent as Record<Locale, LegalContent> } : {}),
		...(pageKey === 'cookies' ? { cookies: draftContent as Record<Locale, CookiesContent> } : {}),
	};

	const localeInputs = {} as Record<Locale, SeoLocaleInput>;
	for (const code of locales) {
		const prefix = code === 'ca' ? '' : `/${code}`;
		const suffix =
			pageKey === 'home'
				? '/'
				: pageKey === 'about'
					? `/${t(code, 'about.path')}/`
					: pageKey === 'legal'
						? `/${t(code, 'legal.path')}/`
						: `/${t(code, 'cookie.path')}/`;
		const pathname = `${prefix}${suffix}`;
		const meta = metaFor(pathname, snapshot);
		meta.imageWidth = 1200;
		meta.imageHeight = 630;
		const headHtml = renderHead(meta, snapshot, origin);
		const url = pageUrl(code, meta.path, snapshot, origin);

		const titleVal =
			pageKey === 'home'
				? meta.title ?? ''
				: pageKey === 'about'
					? getAbout(code, snapshot).title
					: pageKey === 'legal'
						? getLegal(code, snapshot).title
						: getCookies(code, snapshot).title;
		const descVal =
			pageKey === 'home'
				? meta.description ?? t(code, 'meta.description')
				: pageKey === 'about'
					? getAbout(code, snapshot).lead
					: pageKey === 'legal'
						? getLegal(code, snapshot).lead
						: getCookies(code, snapshot).lead;

		localeInputs[code] = {
			locale: code,
			url,
			headHtml,
			expectedSchemaType: 'WebSite',
			rawTitle: titleVal,
			rawDescription: descVal,
			rawMeta: descVal,
			peers: collectPeers(snapshot, code, `page:${pageKey}`, origin),
		};
	}

	return runSeoAudit({
		entityStatus: 'published',
		checkTranslationParity: pageKey !== 'home',
		locales: localeInputs,
	});
}

export function toAuditImages(
	photos: ReadonlyArray<{ existing?: ContentImage; variants?: { width: number; height: number }; previewUrl?: string; alt: Record<Locale, string> }>,
): SeoImageAuditInput[] {
	return photos.map((p) => ({
		width: p.variants?.width ?? p.existing?.width,
		height: p.variants?.height ?? p.existing?.height,
		alt: p.alt,
		previewUrl: p.previewUrl,
	}));
}
