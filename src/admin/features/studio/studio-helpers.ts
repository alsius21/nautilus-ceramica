import { t, type Locale } from '@/i18n';
import {
	defaultSnapshot,
	getSlug,
	type AboutContent,
	type ContentImage,
	type CookiesContent,
	type ExhibitionContent,
	type HomeContent,
	type LegalContent,
	type ShopStatus,
	type SiteSnapshot,
	type WorkContent,
} from '@/lib/content';
import { localeUrl, resolveRoute, type Route } from '@/routes';
import type { AdminPageKey, EditorialPagesMap, SlugRedirectEntry } from '../../api';
import type { EditablePhoto } from '../../image-manager';
import { slugifyClient } from '../../media-processor';
import type { PreviewExhibitionMeta, PreviewWorkMeta } from '../../preview-entry';
import { analyzeEditorialPageSeo, analyzeExhibitionSeo, analyzeWorkSeo, toAuditImages } from '../../seo-analyzer';
import type { SeoAuditReport } from '../../seo-rules';
import { makePlaceholderDraftImage } from '../../studio-templates';
import type { PreviewViewport } from './studio-reducer';

export type BackofficeTab = 'works' | 'exhibitions' | 'pages' | 'inquiries';
export type EditablePageKey = Exclude<AdminPageKey, 'studio'>;
export type DraftPagesState = {
	home: Record<Locale, HomeContent>;
	about: Record<Locale, AboutContent>;
	legal: Record<Locale, LegalContent>;
	cookies: Record<Locale, CookiesContent>;
};

export const VIEWPORT_DIMS: Record<PreviewViewport, { label: string; width: number | null }> = {
	full: { label: 'Pantalla sencera', width: null },
	tablet: { label: 'Tauleta 768', width: 768 },
	mobile: { label: 'Mòbil 375', width: 375 },
};

export const SHOP_STATUS_LABELS: Record<ShopStatus, string> = {
	available: 'Disponible',
	reserved: 'Reservada',
	sold: 'Venuda',
	made_to_order: 'Fet per encàrrec',
	inquiry: 'A consultar',
};

export function cloneValue<T>(v: T): T {
	return JSON.parse(JSON.stringify(v)) as T;
}

export function pageKeyFromRoute(kind: Route['kind']): EditablePageKey | null {
	if (kind === 'home' || kind === 'gallery' || kind === 'shop' || kind === 'exhibitions') return 'home';
	if (kind === 'about' || kind === 'legal' || kind === 'cookies') return kind;
	return null;
}

export function uniqueSlug(
	rawTitle: string,
	usedSlugs: ReadonlySet<string>,
	fallback: string,
): string {
	const base = slugifyClient(rawTitle) || fallback;
	if (!usedSlugs.has(base)) return base;
	let i = 2;
	while (usedSlugs.has(`${base}-${i}`)) i += 1;
	return `${base}-${i}`;
}

export function pagePathForSection(
	section: 'home' | 'gallery' | 'shop' | 'exhibitions' | 'about' | 'legal' | 'cookies',
	locale: Locale,
): string {
	switch (section) {
		case 'home':
			return localeUrl(locale, '/');
		case 'gallery':
			return localeUrl(locale, `/${t(locale, 'gallery.path')}`);
		case 'shop':
			return localeUrl(locale, `/${t(locale, 'shop.path')}`);
		case 'exhibitions':
			return localeUrl(locale, `/${t(locale, 'exhibitions.path')}`);
		case 'about':
			return localeUrl(locale, `/${t(locale, 'about.path')}`);
		case 'legal':
			return localeUrl(locale, `/${t(locale, 'legal.path')}`);
		case 'cookies':
			return localeUrl(locale, `/${t(locale, 'cookie.path')}`);
	}
}

export function buildStudioPreviewData({
	allWorks,
	allExhibitions,
	photosByKey,
	editMode,
	showHidden,
	activePath,
	locale,
	draftPages,
	pagesMap,
}: {
	allWorks: WorkContent[];
	allExhibitions: ExhibitionContent[];
	photosByKey: Record<string, EditablePhoto[]>;
	editMode: boolean;
	showHidden: boolean;
	activePath: string;
	locale: Locale;
	draftPages: DraftPagesState;
	pagesMap: EditorialPagesMap;
}): {
	blobUrlMap: Record<string, string>;
	previewSnapshot: SiteSnapshot;
	workMeta: Record<string, PreviewWorkMeta>;
	exhibitionMeta: Record<string, PreviewExhibitionMeta>;
} {
	const urls: Record<string, string> = {};
	const wMeta: Record<string, PreviewWorkMeta> = {};
	const exMeta: Record<string, PreviewExhibitionMeta> = {};

	const resolveEntityPhotos = (
		key: string,
		fallbackImages: ContentImage[],
		titleLabel: string,
		wide = false,
	): ContentImage[] => {
		const edited = photosByKey[key];
		const sourceList: ContentImage[] = edited
			? edited.map((p, idx) => {
					if (p.existing && !p.variants) {
						return { ...p.existing, alt: p.alt };
					}
					const tempFile = `works/local/${p.uid}`;
					urls[tempFile] = p.previewUrl;
					return {
						file: tempFile,
						source: 'r2',
						r2Key: tempFile,
						width: p.variants?.width ?? 1200,
						height: p.variants?.height ?? 1600,
						alt: {
							ca: p.alt.ca || (idx === 0 ? titleLabel : `${titleLabel} — detall ${idx}`),
							es: p.alt.es || (idx === 0 ? titleLabel : `${titleLabel} — detalle ${idx}`),
							en: p.alt.en || (idx === 0 ? titleLabel : `${titleLabel} — detail ${idx}`),
						},
					};
				})
			: fallbackImages;

		if (sourceList.length === 0) {
			return [makePlaceholderDraftImage(titleLabel, wide)];
		}
		return sourceList;
	};

	const includeHiddenInCollection = editMode && showHidden;
	const activeRouteProbe = resolveRoute(activePath, {
		...defaultSnapshot,
		works: allWorks,
		exhibitions: allExhibitions,
	});

	const mappedWorks: WorkContent[] = [];
	for (const w of allWorks) {
		const status = w.status ?? 'published';
		wMeta[w.id] = {
			status,
			showInGallery: w.showInGallery !== false,
			shopAvailable: w.shop.available,
			featuredSlot: w.featuredSlot,
		};
		const isActiveDetail =
			(activeRouteProbe.kind === 'work' || activeRouteProbe.kind === 'shopWork') &&
			activeRouteProbe.work.id === w.id;
		if (!includeHiddenInCollection && !isActiveDetail && status !== 'published') {
			continue;
		}
		const images = resolveEntityPhotos(
			`work:${w.id}`,
			w.images,
			w.title[locale],
			w.category === 'sculpture',
		);
		const revealInGallery =
			includeHiddenInCollection && activeRouteProbe.kind === 'gallery' ? true : w.showInGallery !== false;
		mappedWorks.push({
			...w,
			showInGallery: revealInGallery,
			images,
		});
	}

	const mappedExhibitions: ExhibitionContent[] = [];
	for (const ex of allExhibitions) {
		const status = ex.status ?? 'published';
		exMeta[ex.slug] = { status };
		const isActiveDetail =
			activeRouteProbe.kind === 'exhibition' &&
			activeRouteProbe.exhibition.slug === ex.slug;
		if (!includeHiddenInCollection && !isActiveDetail && status !== 'published') {
			continue;
		}
		const images = resolveEntityPhotos(`exhibition:${ex.slug}`, ex.images, ex.title[locale], true);
		mappedExhibitions.push({
			...ex,
			images,
		});
	}

	const previewSnapshot: SiteSnapshot = {
		version: 999,
		works: mappedWorks,
		exhibitions: mappedExhibitions,
		home: draftPages.home,
		about: draftPages.about,
		legal: draftPages.legal,
		cookies: draftPages.cookies,
		studio: pagesMap.studio?.content ?? defaultSnapshot.studio,
	};

	return { blobUrlMap: urls, previewSnapshot, workMeta: wMeta, exhibitionMeta: exMeta };
}

export function computeStudioSeoReport({
	activeWork,
	activeExhibition,
	activePageKey,
	activePhotos,
	activeRoute,
	works,
	exhibitions,
	redirects,
	draftPages,
	publicSiteOrigin,
}: {
	activeWork: WorkContent | null;
	activeExhibition: ExhibitionContent | null;
	activePageKey: EditablePageKey | null;
	activePhotos: EditablePhoto[];
	activeRoute: Route;
	works: WorkContent[];
	exhibitions: ExhibitionContent[];
	redirects: SlugRedirectEntry[];
	draftPages: DraftPagesState;
	publicSiteOrigin: string;
}): SeoAuditReport | null {
	if (activeWork) {
		return analyzeWorkSeo({
			work: activeWork,
			rawFields: { title: activeWork.title, description: activeWork.description, meta: activeWork.meta },
			images: toAuditImages(activePhotos),
			catalogWorks: works,
			catalogExhibitions: exhibitions,
			redirects,
			routeMode: activeRoute.kind === 'shopWork' && activeWork.shop.available ? 'shop' : 'gallery',
			origin: publicSiteOrigin,
		});
	}
	if (activeExhibition) {
		return analyzeExhibitionSeo({
			exhibition: activeExhibition,
			rawFields: { title: activeExhibition.title, description: activeExhibition.description, meta: activeExhibition.meta },
			images: toAuditImages(activePhotos),
			catalogWorks: works,
			catalogExhibitions: exhibitions,
			origin: publicSiteOrigin,
		});
	}
	if (activePageKey) {
		return analyzeEditorialPageSeo({
			pageKey: activePageKey,
			draftContent: draftPages[activePageKey],
			origin: publicSiteOrigin,
		});
	}
	return null;
}

export function studioStatusHint({
	loading,
	reorderMode,
	editMode,
	isCollectionRoute,
}: {
	loading: boolean;
	reorderMode: boolean;
	editMode: boolean;
	isCollectionRoute: boolean;
}): string {
	if (loading) return 'Carregant contingut…';
	if (reorderMode) return 'Arrossega qualsevol targeta o fes servir les fletxes ← → per reordenar';
	if (!editMode) return 'Navega pel web o prem «Editar» per escriure directament sobre la pàgina';
	if (isCollectionRoute) return 'Clica una peça per amagar/mostrar o destacar-la · Doble clic per obrir-la · Arrossega per reordenar';
	return 'Clica directament sobre qualsevol text per editar-lo · Prem Desar esborrany o Publicar';
}

export function computeStudioFrameMetrics(
	viewport: PreviewViewport,
	stageSize: { width: number; height: number },
) {
	const dims = VIEWPORT_DIMS[viewport];
	const isDevicePreview = dims.width !== null;
	const scale = isDevicePreview ? Math.min(1, Math.max(0.35, (stageSize.width - 32) / dims.width!)) : 1;
	const deviceW = isDevicePreview ? dims.width! : stageSize.width;
	const deviceH = isDevicePreview ? Math.max(420, Math.round((stageSize.height - 120) / scale)) : stageSize.height;
	return {
		label: dims.label,
		isDevicePreview,
		scale,
		deviceW,
		deviceH,
		scaledW: Math.round(deviceW * scale),
		scaledH: Math.round(deviceH * scale),
	};
}

export function resolveLocaleSwitchPath({
	nextLocale,
	activeWork,
	activeExhibition,
	activeRouteKind,
}: {
	nextLocale: Locale;
	activeWork: WorkContent | null;
	activeExhibition: ExhibitionContent | null;
	activeRouteKind: Route['kind'];
}): string {
	if (activeWork) {
		const seg =
			activeRouteKind === 'shopWork'
				? `/${t(nextLocale, 'shop.path')}/${t(nextLocale, 'shop.article.path')}/${getSlug(activeWork, nextLocale)}`
				: `/${t(nextLocale, 'gallery.path')}/${getSlug(activeWork, nextLocale)}`;
		return localeUrl(nextLocale, seg);
	}
	if (activeExhibition) {
		return localeUrl(nextLocale, `/${t(nextLocale, 'exhibitions.path')}/${activeExhibition.slug}`);
	}
	const kind = activeRouteKind === 'notfound' ? 'home' : activeRouteKind;
	return kind === 'home' || kind === 'gallery' || kind === 'shop' || kind === 'exhibitions' || kind === 'about' || kind === 'legal' || kind === 'cookies'
		? pagePathForSection(kind, nextLocale)
		: localeUrl(nextLocale, '/');
}

export function computeHasDirtyOrDraft({
	activeWork,
	activeExhibition,
	isNewExhibition,
	newWorkTempId,
	workDrafts,
	exhibitionDrafts,
	photosByKey,
	activePageKey,
	pageDraftOverrides,
	pagesMap,
}: {
	activeWork: WorkContent | null;
	activeExhibition: ExhibitionContent | null;
	isNewExhibition: boolean;
	newWorkTempId: string;
	workDrafts: Record<string, WorkContent>;
	exhibitionDrafts: Record<string, ExhibitionContent>;
	photosByKey: Record<string, EditablePhoto[]>;
	activePageKey: EditablePageKey | null;
	pageDraftOverrides: Partial<Record<EditablePageKey, unknown>>;
	pagesMap: EditorialPagesMap;
}): boolean {
	if (activeWork) {
		return (
			activeWork.id === newWorkTempId ||
			Boolean(workDrafts[activeWork.id]) ||
			Boolean(photosByKey[`work:${activeWork.id}`]) ||
			(activeWork.status ?? 'published') !== 'published'
		);
	}
	if (activeExhibition) {
		return (
			isNewExhibition ||
			Boolean(exhibitionDrafts[activeExhibition.slug]) ||
			Boolean(photosByKey[`exhibition:${activeExhibition.slug}`]) ||
			(activeExhibition.status ?? 'published') !== 'published'
		);
	}
	if (activePageKey) {
		return Boolean(pageDraftOverrides[activePageKey]) || Boolean(pagesMap[activePageKey]?.draft);
	}
	return false;
}
