import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t, type Locale } from '@/i18n';
import {
	defaultSnapshot,
	getSlug,
	type AboutContent,
	type ContentImage,
	type ContentLifecycleStatus,
	type CookiesContent,
	type ExhibitionContent,
	type FeaturedSlot,
	type HomeContent,
	type LegalContent,
	type ShopStatus,
	type SiteSnapshot,
	type WorkContent,
} from '@/lib/content';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import { localeUrl, resolveRoute, type Route } from '@/routes';
import {
	createExhibition,
	createWork,
	discardPageDraft,
	listExhibitions,
	listPages,
	listRedirects,
	listWorks,
	patchWorkShop,
	reorderExhibitions,
	reorderWorks,
	savePage,
	savePageDraft,
	setExhibitionStatus,
	setWorkStatus,
	updateExhibition,
	updateWork,
	type AdminPageKey,
	type EditorialPagesMap,
	type SlugRedirectEntry,
} from './api';
import { finalizePhotosForSave, fromContentImages, ImageManager, type EditablePhoto } from './ImageManager';
import { slugifyClient } from './media-processor';
import type { PreviewExhibitionMeta, PreviewSyncPayload, PreviewWorkMeta } from './preview-entry';
import { RevisionHistory } from './RevisionList';
import { analyzeEditorialPageSeo, analyzeExhibitionSeo, analyzeWorkSeo, toAuditImages } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';
import { SpellcheckField } from './SpellcheckField';
import {
	applyEditorialFieldPatch,
	applyExhibitionFieldPatch,
	applyTemplateToWork,
	applyWorkFieldPatch,
	createDraftExhibition,
	createDraftWorkFromTemplate,
	makePlaceholderDraftImage,
	mergeSubsetOrder,
	NEW_EXHIBITION_TEMP_SLUG,
	NEW_WORK_TEMP_ID,
	WORK_TEMPLATES,
	type WorkTemplateId,
} from './studio-templates';
import './studio-editor.css';

type PreviewViewport = 'desktop' | 'tablet' | 'mobile';
type BackofficeTab = 'works' | 'exhibitions' | 'pages' | 'inquiries';
type EditablePageKey = Exclude<AdminPageKey, 'studio'>;

const VIEWPORT_DIMS: Record<PreviewViewport, { label: string; width: number; height: number }> = {
	mobile: { label: 'Mòbil 375', width: 375, height: 700 },
	tablet: { label: 'Tauleta 768', width: 768, height: 840 },
	desktop: { label: 'Escriptori', width: 1440, height: 880 },
};

const SHOP_STATUS_LABELS: Record<ShopStatus, string> = {
	available: 'Disponible',
	reserved: 'Reservada',
	sold: 'Venuda',
	made_to_order: 'Fet per encàrrec',
	inquiry: 'A consultar',
};

function cloneValue<T>(v: T): T {
	return JSON.parse(JSON.stringify(v)) as T;
}

function pageKeyFromRoute(kind: Route['kind']): EditablePageKey | null {
	if (kind === 'home' || kind === 'gallery' || kind === 'shop' || kind === 'exhibitions') return 'home';
	if (kind === 'about' || kind === 'legal' || kind === 'cookies') return kind;
	return null;
}

function uniqueSlug(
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

function pagePathForSection(section: 'home' | 'gallery' | 'shop' | 'exhibitions' | 'about' | 'legal' | 'cookies', locale: Locale): string {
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

export function StudioEditor({
	theme,
	onToggleTheme,
	publicSiteOrigin,
	failedEmails,
	canLogout,
	onOpenBackoffice,
	onLogout,
}: {
	theme: 'light' | 'dark';
	onToggleTheme: () => void;
	publicSiteOrigin: string;
	failedEmails: number;
	canLogout: boolean;
	onOpenBackoffice: (tab?: BackofficeTab) => void;
	onLogout: () => Promise<void>;
}) {
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' | 'warn' } | null>(null);

	const [works, setWorks] = useState<WorkContent[]>([]);
	const [exhibitions, setExhibitions] = useState<ExhibitionContent[]>([]);
	const [pagesMap, setPagesMap] = useState<EditorialPagesMap>({});
	const [redirects, setRedirects] = useState<SlugRedirectEntry[]>([]);
	const [draftPages, setDraftPages] = useState<{
		home: Record<Locale, HomeContent>;
		about: Record<Locale, AboutContent>;
		legal: Record<Locale, LegalContent>;
		cookies: Record<Locale, CookiesContent>;
	}>(() => ({
		home: cloneValue(defaultSnapshot.home),
		about: cloneValue(defaultSnapshot.about),
		legal: cloneValue(defaultSnapshot.legal),
		cookies: cloneValue(defaultSnapshot.cookies),
	}));

	const [dirtyPages, setDirtyPages] = useState<Record<EditablePageKey, boolean>>({
		home: false,
		about: false,
		legal: false,
		cookies: false,
	});
	const [dirtyWorks, setDirtyWorks] = useState<Record<string, boolean>>({});
	const [dirtyExhibitions, setDirtyExhibitions] = useState<Record<string, boolean>>({});
	const [photosByKey, setPhotosByKey] = useState<Record<string, EditablePhoto[]>>({});

	const [newWorkDraft, setNewWorkDraft] = useState<WorkContent | null>(null);
	const [activeTemplate, setActiveTemplate] = useState<WorkTemplateId>('gallery');
	const [newExhibitionDraft, setNewExhibitionDraft] = useState<ExhibitionContent | null>(null);

	const [activePath, setActivePath] = useState<string>('/');
	const [locale, setLocale] = useState<Locale>('ca');
	const [viewport, setViewport] = useState<PreviewViewport>('desktop');
	const [editMode, setEditMode] = useState(false);
	const [reorderMode, setReorderMode] = useState(false);
	const [showHidden, setShowHidden] = useState(true);
	const [selectedEntity, setSelectedEntity] = useState<{ entityType: 'work' | 'exhibition'; id: string } | null>(null);
	const [activePopover, setActivePopover] = useState<'kicker' | 'shop' | 'url' | null>(null);
	const [photoModalOpen, setPhotoModalOpen] = useState(false);
	const [detailsOpen, setDetailsOpen] = useState(false);

	const [iframeReady, setIframeReady] = useState(false);
	const [stageWidth, setStageWidth] = useState(1280);
	const iframeRef = useRef<HTMLIFrameElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [w, ex, p, r] = await Promise.all([
				listWorks(),
				listExhibitions(),
				listPages(),
				listRedirects(),
			]);
			setWorks(w);
			setExhibitions(ex);
			setPagesMap(p);
			setRedirects(r);
			setDraftPages({
				home: cloneValue((p.home?.draft ?? p.home?.content ?? defaultSnapshot.home) as Record<Locale, HomeContent>),
				about: cloneValue((p.about?.draft ?? p.about?.content ?? defaultSnapshot.about) as Record<Locale, AboutContent>),
				legal: cloneValue((p.legal?.draft ?? p.legal?.content ?? defaultSnapshot.legal) as Record<Locale, LegalContent>),
				cookies: cloneValue((p.cookies?.draft ?? p.cookies?.content ?? defaultSnapshot.cookies) as Record<Locale, CookiesContent>),
			});
			setDirtyPages({ home: false, about: false, legal: false, cookies: false });
			setDirtyWorks({});
			setDirtyExhibitions({});
		} catch (err) {
			setBanner({
				text: err instanceof Error ? err.message : 'Error carregant les dades de l’estudi.',
				tone: 'error',
			});
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadAll();
	}, [loadAll]);

	useEffect(() => {
		const el = stageRef.current;
		if (!el || typeof ResizeObserver === 'undefined') return;
		const update = () => {
			if (el.clientWidth > 0) setStageWidth(el.clientWidth);
		};
		update();
		const obs = new ResizeObserver(update);
		obs.observe(el);
		return () => obs.disconnect();
	}, []);

	// Build working works & exhibitions list including unsaved transient items and local photo previews
	const allWorks = useMemo(
		() => (newWorkDraft ? [newWorkDraft, ...works] : works),
		[newWorkDraft, works],
	);
	const allExhibitions = useMemo(
		() => (newExhibitionDraft ? [newExhibitionDraft, ...exhibitions] : exhibitions),
		[newExhibitionDraft, exhibitions],
	);

	const { blobUrlMap, previewSnapshot, workMeta, exhibitionMeta } = useMemo(() => {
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
			const revealInGallery = includeHiddenInCollection && activeRouteProbe.kind === 'gallery' ? true : w.showInGallery !== false;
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

		const snap: SiteSnapshot = {
			version: 999,
			works: mappedWorks,
			exhibitions: mappedExhibitions,
			home: draftPages.home,
			about: draftPages.about,
			legal: draftPages.legal,
			cookies: draftPages.cookies,
			studio: pagesMap.studio?.content ?? defaultSnapshot.studio,
		};

		return { blobUrlMap: urls, previewSnapshot: snap, workMeta: wMeta, exhibitionMeta: exMeta };
	}, [allWorks, allExhibitions, photosByKey, editMode, showHidden, activePath, locale, draftPages, pagesMap]);

	const activeRoute = useMemo(() => resolveRoute(activePath, previewSnapshot), [activePath, previewSnapshot]);
	const activePageKey = useMemo(() => pageKeyFromRoute(activeRoute.kind), [activeRoute.kind]);

	const activeWork = useMemo(() => {
		if (activeRoute.kind !== 'work' && activeRoute.kind !== 'shopWork') return null;
		return allWorks.find((w) => w.id === activeRoute.work.id) ?? null;
	}, [activeRoute, allWorks]);

	const activeExhibition = useMemo(() => {
		if (activeRoute.kind !== 'exhibition') return null;
		return allExhibitions.find((e) => e.slug === activeRoute.exhibition.slug) ?? null;
	}, [activeRoute, allExhibitions]);

	const hasZeroRealPhotos = useMemo(() => {
		if (activeWork) {
			const edited = photosByKey[`work:${activeWork.id}`];
			return (edited ? edited.length : activeWork.images.length) === 0;
		}
		if (activeExhibition) {
			const edited = photosByKey[`exhibition:${activeExhibition.slug}`];
			return (edited ? edited.length : activeExhibition.images.length) === 0;
		}
		return false;
	}, [activeWork, activeExhibition, photosByKey]);

	const isNewEntity = Boolean(
		(activeWork && activeWork.id === NEW_WORK_TEMP_ID) ||
			(activeExhibition && newExhibitionDraft && activeExhibition.slug === newExhibitionDraft.slug),
	);

	const activeHasDirtyOrDraft = useMemo(() => {
		if (activeWork) {
			return (
				activeWork.id === NEW_WORK_TEMP_ID ||
				Boolean(dirtyWorks[activeWork.id]) ||
				(activeWork.status ?? 'published') !== 'published'
			);
		}
		if (activeExhibition) {
			return (
				Boolean(newExhibitionDraft && activeExhibition.slug === newExhibitionDraft.slug) ||
				Boolean(dirtyExhibitions[activeExhibition.slug]) ||
				(activeExhibition.status ?? 'published') !== 'published'
			);
		}
		if (activePageKey) {
			return dirtyPages[activePageKey] || Boolean(pagesMap[activePageKey]?.draft);
		}
		return false;
	}, [activeWork, activeExhibition, newExhibitionDraft, dirtyWorks, dirtyExhibitions, activePageKey, dirtyPages, pagesMap]);

	const switchLocale = useCallback(
		(nextLocale: Locale) => {
			setLocale(nextLocale);
			if (activeWork) {
				const seg =
					activeRoute.kind === 'shopWork'
						? `/${t(nextLocale, 'shop.path')}/${t(nextLocale, 'shop.article.path')}/${getSlug(activeWork, nextLocale)}`
						: `/${t(nextLocale, 'gallery.path')}/${getSlug(activeWork, nextLocale)}`;
				setActivePath(localeUrl(nextLocale, seg));
				return;
			}
			if (activeExhibition) {
				setActivePath(localeUrl(nextLocale, `/${t(nextLocale, 'exhibitions.path')}/${activeExhibition.slug}`));
				return;
			}
			const kind = activeRoute.kind === 'notfound' ? 'home' : activeRoute.kind;
			if (
				kind === 'home' ||
				kind === 'gallery' ||
				kind === 'shop' ||
				kind === 'exhibitions' ||
				kind === 'about' ||
				kind === 'legal' ||
				kind === 'cookies'
			) {
				setActivePath(pagePathForSection(kind, nextLocale));
			} else {
				setActivePath(localeUrl(nextLocale, '/'));
			}
		},
		[activeWork, activeExhibition, activeRoute.kind],
	);

	const patchCurrentWork = useCallback((updater: (curr: WorkContent) => WorkContent) => {
		if (!activeWork) return;
		if (activeWork.id === NEW_WORK_TEMP_ID) {
			setNewWorkDraft((curr) => (curr ? updater(curr) : curr));
		} else {
			setWorks((curr) => curr.map((w) => (w.id === activeWork.id ? updater(w) : w)));
			setDirtyWorks((d) => ({ ...d, [activeWork.id]: true }));
		}
	}, [activeWork]);

	const patchCurrentExhibition = useCallback((updater: (curr: ExhibitionContent) => ExhibitionContent) => {
		if (!activeExhibition) return;
		if (newExhibitionDraft && activeExhibition.slug === newExhibitionDraft.slug) {
			setNewExhibitionDraft((curr) => (curr ? updater(curr) : curr));
		} else {
			setExhibitions((curr) => curr.map((e) => (e.slug === activeExhibition.slug ? updater(e) : e)));
			setDirtyExhibitions((d) => ({ ...d, [activeExhibition.slug]: true }));
		}
	}, [activeExhibition, newExhibitionDraft]);

	const handleReorderFromCanvas = useCallback(
		async (entityType: 'work' | 'exhibition', orderedSubset: string[]) => {
			if (entityType === 'work') {
				const allIds = works.map((w) => w.id);
				const merged = mergeSubsetOrder(allIds, orderedSubset);
				const reorderedLocal = merged
					.map((id) => works.find((w) => w.id === id))
					.filter((w): w is WorkContent => Boolean(w));
				setWorks(reorderedLocal);
				try {
					const persisted = await reorderWorks(merged);
					setWorks(persisted);
					setBanner({ text: 'Ordre de peces desat.', tone: 'ok' });
				} catch (err) {
					setBanner({ text: err instanceof Error ? err.message : 'Error reordenant peces.', tone: 'error' });
					await loadAll();
				}
			} else {
				const allSlugs = exhibitions.map((e) => e.slug);
				const merged = mergeSubsetOrder(allSlugs, orderedSubset);
				const reorderedLocal = merged
					.map((slug) => exhibitions.find((e) => e.slug === slug))
					.filter((e): e is ExhibitionContent => Boolean(e));
				setExhibitions(reorderedLocal);
				try {
					const persisted = await reorderExhibitions(merged);
					setExhibitions(persisted);
					setBanner({ text: 'Ordre d’exposicions desat.', tone: 'ok' });
				} catch (err) {
					setBanner({ text: err instanceof Error ? err.message : 'Error reordenant exposicions.', tone: 'error' });
					await loadAll();
				}
			}
		},
		[works, exhibitions, loadAll],
	);

	const handleAddEntity = useCallback(
		(entityType: 'work' | 'exhibition', fromRoute?: string) => {
			setBanner(null);
			setSelectedEntity(null);
			setActivePopover(null);
			setReorderMode(false);
			setEditMode(true);
			if (entityType === 'work') {
				const tmpl: WorkTemplateId = fromRoute === 'shop' ? 'shop' : 'gallery';
				const draft = createDraftWorkFromTemplate(tmpl, works);
				setActiveTemplate(tmpl);
				setNewWorkDraft(draft);
				const target =
					tmpl === 'shop'
						? `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(draft, locale)}`
						: `/${t(locale, 'gallery.path')}/${getSlug(draft, locale)}`;
				setActivePath(localeUrl(locale, target));
			} else {
				const draft = createDraftExhibition(exhibitions);
				setNewExhibitionDraft(draft);
				setActivePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${draft.slug}`));
			}
		},
		[works, exhibitions, locale],
	);

	// Listen for iframe messages
	useEffect(() => {
		const onMessage = (event: MessageEvent<unknown>) => {
			if (event.origin !== window.location.origin) return;
			const msg = event.data as Record<string, unknown> | null;
			if (!msg || typeof msg.type !== 'string') return;

			if (msg.type === 'NAUTILUS_PREVIEW_READY') {
				setIframeReady(true);
				return;
			}

			if (msg.type === 'NAUTILUS_PREVIEW_NAVIGATE' && typeof msg.pathname === 'string') {
				setSelectedEntity(null);
				setActivePopover(null);
				setActivePath(msg.pathname);
				const nextRoute = resolveRoute(msg.pathname, previewSnapshot);
				if (nextRoute.locale !== locale) {
					setLocale(nextRoute.locale);
				}
				return;
			}

			if (msg.type === 'NAUTILUS_STUDIO_TEXT_CHANGE' && typeof msg.field === 'string' && typeof msg.value === 'string') {
				const field = msg.field;
				const value = msg.value;
				if (activeWork) {
					patchCurrentWork((w) => applyWorkFieldPatch(w, field, value, locale));
				} else if (activeExhibition) {
					patchCurrentExhibition((e) => applyExhibitionFieldPatch(e, field, value, locale));
				} else if (activePageKey) {
					setDraftPages((curr) => ({
						...curr,
						[activePageKey]: applyEditorialFieldPatch(activePageKey, curr[activePageKey], field, value, locale),
					}));
					setDirtyPages((d) => ({ ...d, [activePageKey]: true }));
				}
				return;
			}

			if (msg.type === 'NAUTILUS_STUDIO_REORDER') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const orderedIds = Array.isArray(msg.orderedIds) ? msg.orderedIds.filter((x): x is string => typeof x === 'string') : [];
				if (orderedIds.length > 0) {
					void handleReorderFromCanvas(entityType, orderedIds);
				}
				return;
			}

			if (msg.type === 'NAUTILUS_STUDIO_SELECT_ENTITY') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const id = typeof msg.id === 'string' ? msg.id : '';
				if (id) setSelectedEntity({ entityType, id });
				return;
			}

			if (msg.type === 'NAUTILUS_STUDIO_ADD') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const fromRoute = typeof msg.fromRoute === 'string' ? msg.fromRoute : undefined;
				handleAddEntity(entityType, fromRoute);
				return;
			}

			if (msg.type === 'NAUTILUS_STUDIO_ACTION' && typeof msg.action === 'string') {
				if (msg.action === 'edit-photos') {
					setActivePopover(null);
					setPhotoModalOpen(true);
				} else if (msg.action === 'edit-kicker') {
					setActivePopover('kicker');
				} else if (msg.action === 'edit-shop') {
					setActivePopover('shop');
				} else if (msg.action === 'edit-url') {
					setActivePopover('url');
				}
			}
		};

		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, [
		previewSnapshot,
		locale,
		activeWork,
		activeExhibition,
		activePageKey,
		patchCurrentWork,
		patchCurrentExhibition,
		handleReorderFromCanvas,
		handleAddEntity,
	]);

	// Push live state to iframe
	useEffect(() => {
		if (!iframeReady) return;
		const win = iframeRef.current?.contentWindow;
		if (!win) return;
		const payload: PreviewSyncPayload = {
			type: 'NAUTILUS_PREVIEW_SYNC',
			mode: 'studio',
			snapshot: previewSnapshot,
			pathname: activePath,
			theme,
			interactive: editMode,
			editMode,
			reorderMode,
			showHidden,
			selectedEntityId: selectedEntity?.id ?? null,
			workMeta,
			exhibitionMeta,
			blobUrlMap,
			publicSiteOrigin,
			isNewEntity,
			hasZeroRealPhotos,
		};
		win.postMessage(payload, window.location.origin);
	}, [
		iframeReady,
		previewSnapshot,
		activePath,
		theme,
		editMode,
		reorderMode,
		showHidden,
		selectedEntity,
		workMeta,
		exhibitionMeta,
		blobUrlMap,
		publicSiteOrigin,
		isNewEntity,
		hasZeroRealPhotos,
	]);

	const ensurePhotosList = useCallback((key: string, fallback: ContentImage[]): EditablePhoto[] => {
		return photosByKey[key] ?? fromContentImages(fallback);
	}, [photosByKey]);

	const saveOrPublishActive = async (targetStatus: 'draft' | 'published') => {
		setBanner(null);

		if (activeWork) {
			const photoKey = `work:${activeWork.id}`;
			const photos = ensurePhotosList(photoKey, activeWork.images);
			if (targetStatus === 'published' && photos.length === 0) {
				setPhotoModalOpen(true);
				setBanner({
					text: 'Cal afegir almenys una fotografia per publicar una peça (o desa-la com a esborrany).',
					tone: 'warn',
				});
				return;
			}

			setSaving(true);
			try {
				const isNew = activeWork.id === NEW_WORK_TEMP_ID;
				const usedCa = new Set(works.filter((w) => w.id !== activeWork.id).flatMap((w) => [w.id, w.slugs.ca]));
				const usedEs = new Set(works.filter((w) => w.id !== activeWork.id).map((w) => w.slugs.es));
				const usedEn = new Set(works.filter((w) => w.id !== activeWork.id).map((w) => w.slugs.en));

				const titleCa = activeWork.title.ca.trim() || 'Nova peça';
				const titleEs =
					activeWork.title.es.trim() && !(isNew && activeWork.title.es === 'Nueva pieza' && titleCa !== 'Nova peça')
						? activeWork.title.es.trim()
						: titleCa;
				const titleEn =
					activeWork.title.en.trim() && !(isNew && activeWork.title.en === 'New piece' && titleCa !== 'Nova peça')
						? activeWork.title.en.trim()
						: titleCa;

				const autoSlugCa = isNew && activeWork.slugs.ca.startsWith('nova-peca')
					? uniqueSlug(titleCa, usedCa, 'peca')
					: activeWork.slugs.ca;
				const autoSlugEs = isNew && activeWork.slugs.es.startsWith('nova-peca')
					? uniqueSlug(titleEs, usedEs, autoSlugCa)
					: activeWork.slugs.es;
				const autoSlugEn = isNew && activeWork.slugs.en.startsWith('nova-peca')
					? uniqueSlug(titleEn, usedEn, autoSlugCa)
					: activeWork.slugs.en;

				const resolvedId = isNew ? autoSlugCa : activeWork.id;
				const fallbackTitle = { ca: titleCa, es: titleEs, en: titleEn };
				const uploadedImages = photos.length > 0
					? await finalizePhotosForSave({
							photos,
							entityType: 'works',
							entityId: resolvedId,
							fallbackTitle,
						})
					: [];

				const descCa = activeWork.description.ca.trim() || 'Descripció de la peça.';
				const descEs = activeWork.description.es.trim() || descCa;
				const descEn = activeWork.description.en.trim() || descCa;

				const payload: Partial<WorkContent> = {
					...activeWork,
					id: resolvedId,
					status: targetStatus,
					title: fallbackTitle,
					description: { ca: descCa, es: descEs, en: descEn },
					slugs: { ca: autoSlugCa, es: autoSlugEs, en: autoSlugEn },
					images: uploadedImages,
				};

				const saved = isNew ? await createWork(payload) : await updateWork(resolvedId, payload);
				setNewWorkDraft(null);
				setPhotosByKey((curr) => {
					const copy = { ...curr };
					delete copy[photoKey];
					return copy;
				});
				await loadAll();
				const nextPath =
					activeRoute.kind === 'shopWork' && saved.shop.available
						? localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(saved, locale)}`)
						: localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(saved, locale)}`);
				setActivePath(nextPath);
				setBanner({
					text: targetStatus === 'draft'
						? `Esborrany «${saved.title.ca}» desat (no visible al web públic).`
						: `Peça «${saved.title.ca}» publicada.`,
					tone: 'ok',
				});
			} catch (err) {
				setBanner({ text: err instanceof Error ? err.message : 'Error desant la peça.', tone: 'error' });
			} finally {
				setSaving(false);
			}
			return;
		}

		if (activeExhibition) {
			const photoKey = `exhibition:${activeExhibition.slug}`;
			const photos = ensurePhotosList(photoKey, activeExhibition.images);
			if (targetStatus === 'published' && photos.length === 0) {
				setPhotoModalOpen(true);
				setBanner({
					text: 'Cal afegir almenys una fotografia per publicar l’exposició (o desa-la com a esborrany).',
					tone: 'warn',
				});
				return;
			}

			setSaving(true);
			try {
				const isNew = Boolean(newExhibitionDraft && activeExhibition.slug === newExhibitionDraft.slug);
				const used = new Set(exhibitions.map((e) => e.slug));
				const titleCa = activeExhibition.title.ca.trim() || 'Nova exposició';
				const resolvedSlug = isNew && activeExhibition.slug.startsWith('nova-exposicio')
					? uniqueSlug(titleCa, used, 'exposicio')
					: activeExhibition.slug;

				const fallbackTitle = {
					ca: titleCa,
					es: activeExhibition.title.es.trim() || titleCa,
					en: activeExhibition.title.en.trim() || titleCa,
				};
				const uploadedImages = photos.length > 0
					? await finalizePhotosForSave({
							photos,
							entityType: 'exhibitions',
							entityId: resolvedSlug,
							fallbackTitle,
						})
					: [];

				const payload: Partial<ExhibitionContent> = {
					...activeExhibition,
					slug: resolvedSlug,
					status: targetStatus,
					title: fallbackTitle,
					images: uploadedImages,
				};
				const saved = isNew
					? await createExhibition(payload)
					: await updateExhibition(resolvedSlug, payload);
				setNewExhibitionDraft(null);
				setPhotosByKey((curr) => {
					const copy = { ...curr };
					delete copy[photoKey];
					return copy;
				});
				await loadAll();
				setActivePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${saved.slug}`));
				setBanner({
					text: targetStatus === 'draft'
						? `Esborrany d’exposició «${saved.title.ca}» desat.`
						: `Exposició «${saved.title.ca}» publicada.`,
					tone: 'ok',
				});
			} catch (err) {
				setBanner({ text: err instanceof Error ? err.message : 'Error desant l’exposició.', tone: 'error' });
			} finally {
				setSaving(false);
			}
			return;
		}

		if (activePageKey) {
			setSaving(true);
			try {
				const content = draftPages[activePageKey];
				if (targetStatus === 'draft') {
					await savePageDraft(activePageKey, content);
					await loadAll();
					setBanner({ text: 'Esborrany desat (només visible a l’editor).', tone: 'ok' });
				} else {
					await savePage(activePageKey, content);
					await loadAll();
					setBanner({ text: 'Canvis publicats al web públic.', tone: 'ok' });
				}
			} catch (err) {
				setBanner({ text: err instanceof Error ? err.message : 'Error desant la pàgina.', tone: 'error' });
			} finally {
				setSaving(false);
			}
		}
	};

	const handleDiscardDraft = async () => {
		if (!activePageKey) return;
		setSaving(true);
		setBanner(null);
		try {
			await discardPageDraft(activePageKey);
			await loadAll();
			setBanner({ text: 'Esborrany descartat; restaurada la versió publicada.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error descartant l’esborrany.', tone: 'error' });
		} finally {
			setSaving(false);
		}
	};

	const selectedWork = selectedEntity?.entityType === 'work'
		? works.find((w) => w.id === selectedEntity.id) ?? null
		: null;
	const selectedExhibition = selectedEntity?.entityType === 'exhibition'
		? exhibitions.find((e) => e.slug === selectedEntity.id) ?? null
		: null;

	const isCollectionRoute = activeRoute.kind === 'gallery' || activeRoute.kind === 'shop' || activeRoute.kind === 'exhibitions';

	// Compute iframe sizing & scale cleanly without horizontal overflow
	const dims = VIEWPORT_DIMS[viewport];
	const scale = viewport === 'desktop'
		? Math.min(1, Math.max(0.24, (stageWidth - 16) / dims.width))
		: Math.min(1, Math.max(0.4, (stageWidth - 16) / dims.width));
	const scaledW = Math.round(dims.width * scale);
	const scaledH = Math.round(dims.height * scale);

	const activePhotoKey = activeWork ? `work:${activeWork.id}` : activeExhibition ? `exhibition:${activeExhibition.slug}` : null;
	const activePhotos = useMemo(
		() => (activePhotoKey ? ensurePhotosList(activePhotoKey, activeWork?.images ?? activeExhibition?.images ?? []) : []),
		[activePhotoKey, ensurePhotosList, activeWork, activeExhibition],
	);

	const seoReport = useMemo(() => {
		if (activeWork) {
			return analyzeWorkSeo({
				work: activeWork,
				rawFields: {
					title: activeWork.title,
					description: activeWork.description,
					meta: activeWork.meta,
				},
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
				rawFields: {
					title: activeExhibition.title,
					description: activeExhibition.description,
					meta: activeExhibition.meta,
				},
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
	}, [activeWork, activeExhibition, activePageKey, activePhotos, activeRoute.kind, works, exhibitions, redirects, draftPages, publicSiteOrigin]);

	const setActivePhotos = (updater: React.SetStateAction<EditablePhoto[]>) => {
		if (!activePhotoKey) return;
		setPhotosByKey((curr) => {
			const prev = curr[activePhotoKey] ?? fromContentImages(activeWork?.images ?? activeExhibition?.images ?? []);
			const next = typeof updater === 'function' ? updater(prev) : updater;
			return { ...curr, [activePhotoKey]: next };
		});
		if (activeWork && activeWork.id !== NEW_WORK_TEMP_ID) {
			setDirtyWorks((d) => ({ ...d, [activeWork.id]: true }));
		}
		if (activeExhibition && (!newExhibitionDraft || activeExhibition.slug !== newExhibitionDraft.slug)) {
			setDirtyExhibitions((d) => ({ ...d, [activeExhibition.slug]: true }));
		}
	};

	return (
		<div className="studio-editor-shell">
			<header className="studio-topbar">
				<div className="studio-topbar-row">
					<div className="admin-brand-group">
						<span className="admin-brand">nautilusceramica</span>
						<span className="admin-badge">Editor visual</span>
					</div>

					<nav className="studio-nav-strip" aria-label="Pàgines del web">
						{(
							[
								['home', 'Portada'],
								['gallery', 'Galeria'],
								['shop', 'Botiga'],
								['exhibitions', 'Exposicions'],
								['about', 'Sobre'],
							] as const
						).map(([kind, label]) => {
							const active = activeRoute.kind === kind ||
								(kind === 'gallery' && activeRoute.kind === 'work') ||
								(kind === 'shop' && activeRoute.kind === 'shopWork') ||
								(kind === 'exhibitions' && activeRoute.kind === 'exhibition');
							return (
								<button
									key={kind}
									type="button"
									className="pill-btn"
									aria-pressed={active}
									onClick={() => {
										setSelectedEntity(null);
										setActivePopover(null);
										setActivePath(pagePathForSection(kind, locale));
									}}
								>
									{label}
								</button>
							);
						})}
						<select
							aria-label="Pàgines legals"
							className="studio-nav-select"
							value={activeRoute.kind === 'legal' || activeRoute.kind === 'cookies' ? activeRoute.kind : ''}
							onChange={(e) => {
								const val = e.target.value;
								if (val === 'legal' || val === 'cookies') {
									setSelectedEntity(null);
									setActivePopover(null);
									setActivePath(pagePathForSection(val, locale));
								}
							}}
						>
							<option value="">Legals…</option>
							<option value="legal">Avís legal</option>
							<option value="cookies">Política de cookies</option>
						</select>
					</nav>

					<div className="admin-actions-bar">
						<button type="button" className="btn btn-quiet" onClick={onToggleTheme}>
							{theme === 'dark' ? 'Clar' : 'Fosc'}
						</button>
						<a className="btn" href={publicSiteOrigin} target="_blank" rel="noopener noreferrer">
							Web públic ↗
						</a>
						<button
							type="button"
							className="btn"
							onClick={() => onOpenBackoffice('works')}
						>
							Backoffice
							{failedEmails > 0 && <span className="admin-count-pill">{failedEmails}</span>}
						</button>
						{canLogout && (
							<button type="button" className="btn" onClick={() => void onLogout()}>
								Tancar sessió
							</button>
						)}
					</div>
				</div>

				<div className="studio-topbar-row">
					<div className="studio-controls-group">
						<button
							type="button"
							className={`pill-btn ${editMode ? 'btn-primary' : ''}`}
							aria-pressed={editMode}
							onClick={() => {
								const next = !editMode;
								setEditMode(next);
								if (next) {
									setShowHidden(true);
								} else {
									setReorderMode(false);
									setSelectedEntity(null);
									setActivePopover(null);
								}
							}}
						>
							{editMode ? 'Editant' : 'Editar'}
						</button>

						{isCollectionRoute && (
							<>
								<button
									type="button"
									className="pill-btn"
									aria-pressed={reorderMode}
									onClick={() => {
										const next = !reorderMode;
										setReorderMode(next);
										if (next) setEditMode(true);
										setSelectedEntity(null);
									}}
								>
									Mode reordenar
								</button>
								<button
									type="button"
									className="pill-btn"
									aria-pressed={showHidden}
									onClick={() => {
										setShowHidden((v) => !v);
										setEditMode(true);
									}}
								>
									Mostrar ocultes
								</button>
								<button
									type="button"
									className="btn"
									onClick={() =>
										handleAddEntity(
											activeRoute.kind === 'exhibitions' ? 'exhibition' : 'work',
											activeRoute.kind,
										)
									}
								>
									{activeRoute.kind === 'exhibitions' ? '+ Afegir exposició' : '+ Afegir obra'}
								</button>
							</>
						)}

						{activeWork && activeWork.shop.available && (
							<div className="admin-pills" role="group" aria-label="Vista de peça">
								<button
									type="button"
									className="pill-btn preview-pill"
									aria-pressed={activeRoute.kind === 'work'}
									onClick={() =>
										setActivePath(localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`))
									}
								>
									Fitxa galeria
								</button>
								<button
									type="button"
									className="pill-btn preview-pill"
									aria-pressed={activeRoute.kind === 'shopWork'}
									onClick={() =>
										setActivePath(
											localeUrl(
												locale,
												`/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(activeWork, locale)}`,
											),
										)
									}
								>
									Fitxa botiga
								</button>
							</div>
						)}
					</div>

					<div className="studio-publish-group">
						<div className="admin-pills" role="group" aria-label="Idioma">
							{(['ca', 'es', 'en'] as const).map((code) => (
								<button
									key={code}
									type="button"
									className="pill-btn preview-pill"
									aria-pressed={locale === code}
									onClick={() => switchLocale(code)}
								>
									{code.toUpperCase()}
								</button>
							))}
						</div>

						<div className="admin-pills" role="group" aria-label="Mida de pantalla">
							{(Object.keys(VIEWPORT_DIMS) as PreviewViewport[]).map((vp) => (
								<button
									key={vp}
									type="button"
									className="pill-btn preview-pill"
									aria-pressed={viewport === vp}
									onClick={() => setViewport(vp)}
								>
									{VIEWPORT_DIMS[vp].label}
								</button>
							))}
						</div>

						{(editMode || activeHasDirtyOrDraft) && !isCollectionRoute && (
							<>
								{activePageKey && Boolean(pagesMap[activePageKey]?.draft) && (
									<button
										type="button"
										className="btn btn-quiet"
										disabled={saving}
										onClick={() => void handleDiscardDraft()}
									>
										Descartar esborrany
									</button>
								)}
								<button
									type="button"
									className="btn"
									disabled={saving}
									onClick={() => void saveOrPublishActive('draft')}
								>
									Desar esborrany
								</button>
								<button
									type="button"
									className="btn btn-primary"
									disabled={saving}
									onClick={() => void saveOrPublishActive('published')}
								>
									{saving ? 'Desant…' : 'Publicar'}
								</button>
							</>
						)}

						<button
							type="button"
							className="btn"
							aria-expanded={detailsOpen}
							onClick={() => setDetailsOpen((o) => !o)}
						>
							Detalls i SEO
						</button>
					</div>
				</div>
			</header>

			<div className="studio-stage-wrap">
				{banner && (
					<p className="status-banner" data-tone={banner.tone} role="status">
						{banner.text}
					</p>
				)}

				{activeWork && activeWork.id === NEW_WORK_TEMP_ID && (
					<section className="studio-template-ribbon" aria-label="Plantilla de peça">
						<div className="studio-template-head">
							<strong>Plantilla de peça</strong>
							<div className="admin-pills">
								{activeTemplate === 'wide-square' && (
									<>
										<button
											type="button"
											className="pill-btn preview-pill"
											aria-pressed={activeWork.category === 'bowl'}
											onClick={() => patchCurrentWork((w) => ({ ...w, category: 'bowl' }))}
										>
											Quadrada 1:1 (bol)
										</button>
										<button
											type="button"
											className="pill-btn preview-pill"
											aria-pressed={activeWork.category === 'sculpture'}
											onClick={() => patchCurrentWork((w) => ({ ...w, category: 'sculpture' }))}
										>
											Panoràmica (escultura)
										</button>
									</>
								)}
								<button type="button" className="btn" onClick={() => setPhotoModalOpen(true)}>
									Fotografies ({activePhotos.length})
								</button>
							</div>
						</div>
						<div className="studio-template-grid">
							{WORK_TEMPLATES.map((tmpl) => (
								<button
									key={tmpl.id}
									type="button"
									className="studio-template-card"
									aria-pressed={activeTemplate === tmpl.id}
									onClick={() => {
										setActiveTemplate(tmpl.id);
										patchCurrentWork((w) => applyTemplateToWork(w, tmpl.id));
										if (tmpl.id === 'shop') {
											setActivePath(
												localeUrl(
													locale,
													`/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(activeWork, locale)}`,
												),
											);
										} else if (activeRoute.kind === 'shopWork') {
											setActivePath(
												localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`),
											);
										}
									}}
								>
									<span>{tmpl.label}</span>
									<small>{tmpl.summary}</small>
								</button>
							))}
						</div>
					</section>
				)}

				<div className="studio-hint-bar">
					<code>{activePath}</code>
					<span>
						{loading
							? 'Carregant contingut…'
							: reorderMode
								? 'Arrossega qualsevol targeta o fes servir les fletxes ← → per reordenar'
								: editMode
									? isCollectionRoute
										? 'Clica una peça per amagar/mostrar o destaca-la · Doble clic per obrir-la · Arrossega per reordenar'
										: 'Clica directament sobre qualsevol text per editar-lo · Prem Desar esborrany o Publicar'
									: 'Navega pel web o prem «Editar» per escriure directament sobre la pàgina'}
					</span>
				</div>

				<div className="studio-canvas-stage" ref={stageRef}>
					<div className="studio-canvas-frame" style={{ width: scaledW, height: scaledH }}>
						<iframe
							ref={iframeRef}
							src="/preview.html"
							title="Editor visual en directe de la pàgina"
							className="studio-canvas-iframe"
							onLoad={() => setIframeReady(true)}
							style={{
								width: dims.width,
								height: dims.height,
								transform: `scale(${scale})`,
							}}
						/>
					</div>
				</div>

				{(selectedWork || selectedExhibition) && (
					<div className="studio-floating-bar" role="region" aria-label="Accions de l’element seleccionat">
						<div className="studio-floating-title">
							<strong>{selectedWork ? selectedWork.title[locale] : selectedExhibition!.title[locale]}</strong>
							<span className="tag" data-tone={selectedWork ? (selectedWork.status ?? 'published') : (selectedExhibition!.status ?? 'published')}>
								{(selectedWork ? (selectedWork.status ?? 'published') : (selectedExhibition!.status ?? 'published')) === 'published'
									? 'Publicada'
									: (selectedWork ? selectedWork.status : selectedExhibition!.status) === 'draft'
										? 'Esborrany'
										: 'Arxivada'}
							</span>
						</div>

						<div className="studio-floating-actions">
							<button
								type="button"
								className="btn btn-primary"
								onClick={() => {
									if (selectedWork) {
										const nextPath =
											activeRoute.kind === 'shop' && selectedWork.shop.available
												? localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(selectedWork, locale)}`)
												: localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(selectedWork, locale)}`);
										setActivePath(nextPath);
									} else if (selectedExhibition) {
										setActivePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${selectedExhibition.slug}`));
									}
									setSelectedEntity(null);
								}}
							>
								Obrir i editar
							</button>

							{selectedWork && (
								<>
									<button
										type="button"
										className="btn"
										onClick={async () => {
											const currStatus = selectedWork.status ?? 'published';
											const nextStatus: ContentLifecycleStatus = currStatus === 'published' ? 'archived' : 'published';
											const updated = await setWorkStatus(selectedWork.id, nextStatus);
											setWorks((list) => list.map((w) => (w.id === updated.id ? updated : w)));
											setBanner({
												text: nextStatus === 'archived'
													? `«${updated.title.ca}» amagada del web públic.`
													: `«${updated.title.ca}» publicada i visible.`,
												tone: 'ok',
											});
										}}
									>
										{(selectedWork.status ?? 'published') === 'published' ? 'Amagar' : 'Mostrar'}
									</button>

									<button
										type="button"
										className="btn"
										onClick={async () => {
											const updated = await patchWorkShop(selectedWork.id, { available: !selectedWork.shop.available });
											setWorks((list) => list.map((w) => (w.id === updated.id ? updated : w)));
											setBanner({
												text: updated.shop.available ? 'Peça activada a la botiga.' : 'Peça treta de la botiga.',
												tone: 'ok',
											});
										}}
									>
										{selectedWork.shop.available ? 'Treure de botiga' : 'Posar a botiga'}
									</button>

									<select
										aria-label="Espai de portada"
										className="studio-nav-select"
										value={selectedWork.featuredSlot ?? ''}
										onChange={async (e) => {
											const val = (e.target.value || undefined) as FeaturedSlot | undefined;
											const updated = await updateWork(selectedWork.id, { ...selectedWork, featuredSlot: val });
											await loadAll();
											setBanner({
												text: updated.featuredSlot ? `«${updated.title.ca}» destacada a portada.` : 'Tret de portada.',
												tone: 'ok',
											});
										}}
									>
										<option value="">Portada: Cap</option>
										<option value="primary">Portada: Principal</option>
										<option value="secondary">Portada: Secundària</option>
									</select>
								</>
							)}

							{selectedExhibition && (
								<button
									type="button"
									className="btn"
									onClick={async () => {
										const currStatus = selectedExhibition.status ?? 'published';
										const nextStatus: ContentLifecycleStatus = currStatus === 'published' ? 'archived' : 'published';
										const updated = await setExhibitionStatus(selectedExhibition.slug, nextStatus);
										setExhibitions((list) => list.map((e) => (e.slug === updated.slug ? updated : e)));
										setBanner({
											text: nextStatus === 'archived'
												? `Exposició «${updated.title.ca}» amagada.`
												: `Exposició «${updated.title.ca}» publicada.`,
											tone: 'ok',
										});
									}}
								>
									{(selectedExhibition.status ?? 'published') === 'published' ? 'Amagar' : 'Mostrar'}
								</button>
							)}

							<button type="button" className="btn btn-quiet" onClick={() => setSelectedEntity(null)}>
								Tancar
							</button>
						</div>
					</div>
				)}
			</div>

			{activePopover === 'kicker' && activeWork && (
				<div className="studio-popover-card stack-md" role="dialog" aria-label="Origen i data de la peça">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Origen i data</strong>
						<button type="button" className="btn btn-quiet" onClick={() => setActivePopover(null)}>×</button>
					</div>
					<label className="field">
						<span className="field-label">Taller / Eyebrow</span>
						<select
							value={activeWork.made}
							onChange={(e) => patchCurrentWork((w) => ({ ...w, made: e.target.value as 'hoji' | 'llotja' }))}
						>
							<option value="hoji">Taller de Hoji</option>
							<option value="llotja">La Llotja</option>
						</select>
					</label>
					<label className="field">
						<span className="field-label">Data de fabricació (opcional)</span>
						<input
							type="date"
							value={activeWork.madeAt ?? ''}
							onChange={(e) => patchCurrentWork((w) => ({ ...w, madeAt: e.target.value || undefined }))}
						/>
					</label>
					<label className="field">
						<span className="field-label">Portada</span>
						<select
							value={activeWork.featuredSlot ?? ''}
							onChange={(e) =>
								patchCurrentWork((w) => ({ ...w, featuredSlot: (e.target.value || undefined) as FeaturedSlot | undefined }))
							}
						>
							<option value="">Cap</option>
							<option value="primary">Imatge principal</option>
							<option value="secondary">Imatge secundària</option>
						</select>
					</label>
					<button type="button" className="btn btn-primary" onClick={() => setActivePopover(null)}>Fet</button>
				</div>
			)}

			{activePopover === 'shop' && activeWork && (
				<div className="studio-popover-card stack-md" role="dialog" aria-label="Botiga, categoria i mides">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Botiga i fitxa tècnica</strong>
						<button type="button" className="btn btn-quiet" onClick={() => setActivePopover(null)}>×</button>
					</div>
					<label className="check-row">
						<input
							type="checkbox"
							checked={activeWork.shop.available}
							onChange={(e) =>
								patchCurrentWork((w) => ({
									...w,
									shop: {
										...w.shop,
										available: e.target.checked,
										status: e.target.checked && w.shop.status === 'sold' ? 'available' : w.shop.status,
									},
								}))
							}
						/>
						<span>Visible a la botiga</span>
					</label>
					<div className="grid-2">
						<label className="field">
							<span className="field-label">Estat botiga</span>
							<select
								value={activeWork.shop.status}
								onChange={(e) =>
									patchCurrentWork((w) => ({ ...w, shop: { ...w.shop, status: e.target.value as ShopStatus } }))
								}
							>
								{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((k) => (
									<option key={k} value={k}>{SHOP_STATUS_LABELS[k]}</option>
								))}
							</select>
						</label>
						<label className="field">
							<span className="field-label">Preu (€)</span>
							<input
								type="number"
								min="0"
								step="1"
								value={activeWork.shop.price ?? ''}
								placeholder="A consultar"
								onChange={(e) => {
									const raw = e.target.value.trim();
									const n = raw === '' ? undefined : Number(raw);
									patchCurrentWork((w) => ({
										...w,
										shop: { ...w.shop, price: n !== undefined && Number.isFinite(n) ? Math.round(n) : undefined },
									}));
								}}
							/>
						</label>
					</div>
					<label className="field">
						<span className="field-label">Mides</span>
						<input
							value={activeWork.shop.dimensions ?? ''}
							placeholder="Ø 12 · 20 cm"
							onChange={(e) =>
								patchCurrentWork((w) => ({ ...w, shop: { ...w.shop, dimensions: e.target.value || undefined } }))
							}
						/>
					</label>
					<div className="grid-2">
						<label className="field">
							<span className="field-label">Categoria</span>
							<select
								value={activeWork.category ?? ''}
								onChange={(e) =>
									patchCurrentWork((w) => ({ ...w, category: (e.target.value || undefined) as WorkContent['category'] }))
								}
							>
								<option value="">Cap</option>
								{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
							</select>
						</label>
						<label className="field">
							<span className="field-label">Mida</span>
							<select
								value={activeWork.size ?? ''}
								onChange={(e) =>
									patchCurrentWork((w) => ({ ...w, size: (e.target.value || undefined) as WorkContent['size'] }))
								}
							>
								<option value="">Cap</option>
								{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
							</select>
						</label>
					</div>
					<button type="button" className="btn btn-primary" onClick={() => setActivePopover(null)}>Fet</button>
				</div>
			)}

			{activePopover === 'url' && activeExhibition && (
				<div className="studio-popover-card stack-md" role="dialog" aria-label="Enllaç de l’exposició">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Enllaç extern</strong>
						<button type="button" className="btn btn-quiet" onClick={() => setActivePopover(null)}>×</button>
					</div>
					<label className="field">
						<span className="field-label">URL de la mostra (opcional)</span>
						<input
							type="url"
							spellCheck={false}
							value={activeExhibition.url ?? ''}
							placeholder="https://…"
							onChange={(e) => patchCurrentExhibition((ex) => ({ ...ex, url: e.target.value || undefined }))}
						/>
					</label>
					<button type="button" className="btn btn-primary" onClick={() => setActivePopover(null)}>Fet</button>
				</div>
			)}

			{photoModalOpen && activePhotoKey && (
				<div className="studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Gestió de fotografies">
					<div className="studio-modal-dialog">
						<div className="admin-toolbar" style={{ marginBottom: 0 }}>
							<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>
								Fotografies ({activePhotos.length})
							</h2>
							<button type="button" className="btn btn-primary" onClick={() => setPhotoModalOpen(false)}>
								Fet
							</button>
						</div>
						<ImageManager photos={activePhotos} onChange={setActivePhotos} />
					</div>
				</div>
			)}

			{detailsOpen && (
				<div className="studio-drawer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setDetailsOpen(false); }}>
					<aside className="studio-drawer-panel" aria-label="Detalls, traduccions i SEO">
						<div className="admin-toolbar" style={{ marginBottom: 0 }}>
							<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Detalls i SEO</h2>
							<button type="button" className="btn btn-quiet" onClick={() => setDetailsOpen(false)}>Tancar ×</button>
						</div>

						{activeWork && (
							<div className="admin-card stack-md">
								<label className="check-row">
									<input
										type="checkbox"
										checked={activeWork.showInGallery !== false}
										onChange={(e) => patchCurrentWork((w) => ({ ...w, showInGallery: e.target.checked }))}
									/>
									<span>Mostrar a la Galeria</span>
								</label>
								<div className="grid-2">
									<label className="field">
										<span className="field-label">Slug (CA)</span>
										<input
											spellCheck={false}
											value={activeWork.slugs.ca}
											onChange={(e) => {
												const val = e.target.value;
												patchCurrentWork((w) => ({ ...w, slugs: { ...w.slugs, ca: val } }));
												if (locale === 'ca' && val.trim()) {
													const prefix = activeRoute.kind === 'shopWork' ? `/${t('ca', 'shop.path')}/${t('ca', 'shop.article.path')}` : `/${t('ca', 'gallery.path')}`;
													setActivePath(localeUrl('ca', `${prefix}/${val.trim()}`));
												}
											}}
										/>
									</label>
									<label className="field">
										<span className="field-label">Slug (ES)</span>
										<input
											spellCheck={false}
											value={activeWork.slugs.es}
											onChange={(e) => {
												const val = e.target.value;
												patchCurrentWork((w) => ({ ...w, slugs: { ...w.slugs, es: val } }));
												if (locale === 'es' && val.trim()) {
													const prefix = activeRoute.kind === 'shopWork' ? `/${t('es', 'shop.path')}/${t('es', 'shop.article.path')}` : `/${t('es', 'gallery.path')}`;
													setActivePath(localeUrl('es', `${prefix}/${val.trim()}`));
												}
											}}
										/>
									</label>
								</div>
								<label className="field">
									<span className="field-label">Slug (EN)</span>
									<input
										spellCheck={false}
										value={activeWork.slugs.en}
										onChange={(e) => {
											const val = e.target.value;
											patchCurrentWork((w) => ({ ...w, slugs: { ...w.slugs, en: val } }));
											if (locale === 'en' && val.trim()) {
												const prefix = activeRoute.kind === 'shopWork' ? `/${t('en', 'shop.path')}/${t('en', 'shop.article.path')}` : `/${t('en', 'gallery.path')}`;
												setActivePath(localeUrl('en', `${prefix}/${val.trim()}`));
											}
										}}
									/>
								</label>
								<SpellcheckField
									label={`Meta descripció SEO (${locale.toUpperCase()})`}
									locale={locale}
									multiline
									value={activeWork.meta[locale]}
									onChange={(val) =>
										patchCurrentWork((w) => ({ ...w, meta: { ...w.meta, [locale]: val } }))
									}
								/>
							</div>
						)}

						{activeExhibition && (
							<div className="admin-card stack-md">
								<label className="field">
									<span className="field-label">Slug exposició</span>
									<input
										spellCheck={false}
										disabled={!newExhibitionDraft || activeExhibition.slug !== newExhibitionDraft.slug}
										value={activeExhibition.slug}
										onChange={(e) => {
											const val = e.target.value;
											patchCurrentExhibition((ex) => ({ ...ex, slug: val }));
											if (val.trim()) {
												setActivePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${val.trim()}`));
											}
										}}
									/>
								</label>
								<SpellcheckField
									label={`Meta descripció SEO (${locale.toUpperCase()})`}
									locale={locale}
									multiline
									value={activeExhibition.meta[locale]}
									onChange={(val) =>
										patchCurrentExhibition((ex) => ({ ...ex, meta: { ...ex.meta, [locale]: val } }))
									}
								/>
							</div>
						)}

						{seoReport && (
							<SeoAuditPanel
								report={seoReport}
								previewImageUrl={activePhotos[0]?.previewUrl}
							/>
						)}

						{activeWork && activeWork.id !== NEW_WORK_TEMP_ID && (
							<RevisionHistory entityType="work" entityId={activeWork.id} onReverted={loadAll} />
						)}
						{activeExhibition && (!newExhibitionDraft || activeExhibition.slug !== newExhibitionDraft.slug) && (
							<RevisionHistory entityType="exhibition" entityId={activeExhibition.slug} onReverted={loadAll} />
						)}
						{activePageKey && (
							<RevisionHistory entityType="page" entityId={activePageKey} onReverted={loadAll} />
						)}
					</aside>
				</div>
			)}
		</div>
	);
}
