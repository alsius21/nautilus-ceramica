import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
	type WorkContent,
} from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import type { EditorialPagesMap } from '../../lib/api';
import { finalizePhotosForSave, fromContentImages, type EditablePhoto } from '../../shared/media/image-manager';
import { adminQueryKeys } from '../../queries/client';
import {
	useDiscardPageDraftMutation,
	useSaveExhibitionMutation,
	useSavePageDraftMutation,
	useSavePageMutation,
	useSaveWorkMutation,
} from '../../queries/cms';
import {
	applyEditorialFieldPatch,
	applyExhibitionFieldPatch,
	applyWorkFieldPatch,
	NEW_WORK_TEMP_ID,
} from './studio-templates';
import { uniqueSlug, type DraftPagesState, type EditablePageKey } from './studio-helpers';

export function useStudioDrafts({
	serverWorks,
	serverExhibitions,
	pagesMap,
	locale,
	onSavedPath,
	onRequirePhotos,
}: {
	serverWorks: WorkContent[];
	serverExhibitions: ExhibitionContent[];
	pagesMap: EditorialPagesMap;
	locale: Locale;
	onSavedPath: (path: string) => void;
	onRequirePhotos: () => void;
}) {
	const queryClient = useQueryClient();
	const saveWorkMutation = useSaveWorkMutation();
	const saveExhibitionMutation = useSaveExhibitionMutation();
	const savePageMutation = useSavePageMutation();
	const savePageDraftMutation = useSavePageDraftMutation();
	const discardPageDraftMutation = useDiscardPageDraftMutation();

	const [workDrafts, setWorkDrafts] = useState<Record<string, WorkContent>>({});
	const [exhibitionDrafts, setExhibitionDrafts] = useState<Record<string, ExhibitionContent>>({});
	const [pageDraftOverrides, setPageDraftOverrides] = useState<Partial<DraftPagesState>>({});
	const [photosByKey, setPhotosByKey] = useState<Record<string, EditablePhoto[]>>({});
	const [newWorkDraft, setNewWorkDraft] = useState<WorkContent | null>(null);
	const [newExhibitionDraft, setNewExhibitionDraft] = useState<ExhibitionContent | null>(null);

	const works = useMemo(() => serverWorks.map((w) => workDrafts[w.id] ?? w), [serverWorks, workDrafts]);
	const exhibitions = useMemo(
		() => serverExhibitions.map((e) => exhibitionDrafts[e.slug] ?? e),
		[serverExhibitions, exhibitionDrafts],
	);
	const draftPages = useMemo<DraftPagesState>(
		() => ({
			home:
				pageDraftOverrides.home ??
				structuredClone((pagesMap.home?.draft ?? pagesMap.home?.content ?? defaultSnapshot.home) as Record<Locale, HomeContent>),
			about:
				pageDraftOverrides.about ??
				structuredClone((pagesMap.about?.draft ?? pagesMap.about?.content ?? defaultSnapshot.about) as Record<Locale, AboutContent>),
			legal:
				pageDraftOverrides.legal ??
				structuredClone((pagesMap.legal?.draft ?? pagesMap.legal?.content ?? defaultSnapshot.legal) as Record<Locale, LegalContent>),
			cookies:
				pageDraftOverrides.cookies ??
				structuredClone((pagesMap.cookies?.draft ?? pagesMap.cookies?.content ?? defaultSnapshot.cookies) as Record<Locale, CookiesContent>),
		}),
		[pageDraftOverrides, pagesMap],
	);

	const allWorks = useMemo(() => (newWorkDraft ? [newWorkDraft, ...works] : works), [newWorkDraft, works]);
	const allExhibitions = useMemo(
		() => (newExhibitionDraft ? [newExhibitionDraft, ...exhibitions] : exhibitions),
		[newExhibitionDraft, exhibitions],
	);

	const ensurePhotosList = useCallback(
		(key: string, fallback: ContentImage[]): EditablePhoto[] => photosByKey[key] ?? fromContentImages(fallback),
		[photosByKey],
	);

	const patchWork = useCallback(
		(activeWork: WorkContent | null, updater: (curr: WorkContent) => WorkContent) => {
			if (!activeWork) return;
			if (activeWork.id === NEW_WORK_TEMP_ID) {
				setNewWorkDraft((curr) => (curr ? updater(curr) : curr));
			} else {
				setWorkDrafts((curr) => {
					const base = curr[activeWork.id] ?? serverWorks.find((w) => w.id === activeWork.id) ?? activeWork;
					return { ...curr, [activeWork.id]: updater(base) };
				});
			}
		},
		[serverWorks],
	);

	const patchExhibition = useCallback(
		(activeExhibition: ExhibitionContent | null, isNewExhibition: boolean, updater: (curr: ExhibitionContent) => ExhibitionContent) => {
			if (!activeExhibition) return;
			if (isNewExhibition) {
				setNewExhibitionDraft((curr) => (curr ? updater(curr) : curr));
			} else {
				setExhibitionDrafts((curr) => {
					const base =
						curr[activeExhibition.slug] ??
						serverExhibitions.find((e) => e.slug === activeExhibition.slug) ??
						activeExhibition;
					return { ...curr, [activeExhibition.slug]: updater(base) };
				});
			}
		},
		[serverExhibitions],
	);

	const applyInlineTextChange = useCallback(
		({
			activeWork,
			activeExhibition,
			isNewExhibition,
			activePageKey,
			field,
			value,
		}: {
			activeWork: WorkContent | null;
			activeExhibition: ExhibitionContent | null;
			isNewExhibition: boolean;
			activePageKey: EditablePageKey | null;
			field: string;
			value: string;
		}) => {
			if (activeWork) {
				patchWork(activeWork, (w) => applyWorkFieldPatch(w, field, value, locale));
			} else if (activeExhibition) {
				patchExhibition(activeExhibition, isNewExhibition, (e) => applyExhibitionFieldPatch(e, field, value, locale));
			} else if (activePageKey) {
				setPageDraftOverrides((curr) => ({
					...curr,
					[activePageKey]: applyEditorialFieldPatch(
						activePageKey,
						curr[activePageKey] ?? draftPages[activePageKey],
						field,
						value,
						locale,
					),
				}));
			}
		},
		[patchWork, patchExhibition, draftPages, locale],
	);

	const setPhotosForKey = useCallback(
		(photoKey: string | null, fallbackImages: ContentImage[], updater: React.SetStateAction<EditablePhoto[]>) => {
			if (!photoKey) return;
			setPhotosByKey((curr) => {
				const prev = curr[photoKey] ?? fromContentImages(fallbackImages);
				return { ...curr, [photoKey]: typeof updater === 'function' ? updater(prev) : updater };
			});
		},
		[],
	);

	const saveOrPublishActive = async ({
		targetStatus,
		activeRoute,
		activeWork,
		activeExhibition,
		isNewExhibition,
		activePageKey,
	}: {
		targetStatus: 'draft' | 'published';
		activeRoute: Route;
		activeWork: WorkContent | null;
		activeExhibition: ExhibitionContent | null;
		isNewExhibition: boolean;
		activePageKey: EditablePageKey | null;
	}): Promise<{ text: string; tone: 'ok' | 'error' | 'warn' } | null> => {
		if (activeWork) {
			const photoKey = `work:${activeWork.id}`;
			const photos = ensurePhotosList(photoKey, activeWork.images);
			if (targetStatus === 'published' && photos.length === 0) {
				onRequirePhotos();
				return {
					text: 'Cal afegir almenys una fotografia per publicar una peça (o desa-la com a esborrany).',
					tone: 'warn',
				};
			}
			const isNew = activeWork.id === NEW_WORK_TEMP_ID;
			const usedCa = new Set(works.filter((w) => w.id !== activeWork.id).flatMap((w) => [w.id, w.slugs.ca]));
			const usedEs = new Set(works.filter((w) => w.id !== activeWork.id).map((w) => w.slugs.es));
			const usedEn = new Set(works.filter((w) => w.id !== activeWork.id).map((w) => w.slugs.en));
			const titleCa = activeWork.title.ca.trim() || 'Nova peça';
			const titleEs = activeWork.title.es.trim() && !(isNew && activeWork.title.es === 'Nueva pieza' && titleCa !== 'Nova peça') ? activeWork.title.es.trim() : titleCa;
			const titleEn = activeWork.title.en.trim() && !(isNew && activeWork.title.en === 'New piece' && titleCa !== 'Nova peça') ? activeWork.title.en.trim() : titleCa;
			const autoSlugCa = isNew && activeWork.slugs.ca.startsWith('nova-peca') ? uniqueSlug(titleCa, usedCa, 'peca') : activeWork.slugs.ca;
			const autoSlugEs = isNew && activeWork.slugs.es.startsWith('nova-peca') ? uniqueSlug(titleEs, usedEs, autoSlugCa) : activeWork.slugs.es;
			const autoSlugEn = isNew && activeWork.slugs.en.startsWith('nova-peca') ? uniqueSlug(titleEn, usedEn, autoSlugCa) : activeWork.slugs.en;
			const resolvedId = isNew ? autoSlugCa : activeWork.id;
			const fallbackTitle = { ca: titleCa, es: titleEs, en: titleEn };
			const uploadedImages = photos.length > 0 ? await finalizePhotosForSave({ photos, entityType: 'works', entityId: resolvedId, fallbackTitle }) : [];
			const descCa = activeWork.description.ca.trim() || 'Descripció de la peça.';
			const payload: Partial<WorkContent> = {
				...activeWork,
				id: resolvedId,
				status: targetStatus,
				title: fallbackTitle,
				description: { ca: descCa, es: activeWork.description.es.trim() || descCa, en: activeWork.description.en.trim() || descCa },
				slugs: { ca: autoSlugCa, es: autoSlugEs, en: autoSlugEn },
				images: uploadedImages,
			};
			const saved = await saveWorkMutation.mutateAsync({ isEdit: !isNew, id: resolvedId, payload });
			setNewWorkDraft(null);
			setWorkDrafts((curr) => {
				const copy = { ...curr };
				delete copy[activeWork.id];
				return copy;
			});
			setPhotosByKey((curr) => {
				const copy = { ...curr };
				delete copy[photoKey];
				return copy;
			});
			onSavedPath(
				activeRoute.kind === 'shopWork' && saved.shop.available
					? localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(saved, locale)}`)
					: localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(saved, locale)}`),
			);
			return {
				text: targetStatus === 'draft' ? `Esborrany «${saved.title.ca}» desat (no visible al web públic).` : `Peça «${saved.title.ca}» publicada.`,
				tone: 'ok',
			};
		}

		if (activeExhibition) {
			const photoKey = `exhibition:${activeExhibition.slug}`;
			const photos = ensurePhotosList(photoKey, activeExhibition.images);
			if (targetStatus === 'published' && photos.length === 0) {
				onRequirePhotos();
				return {
					text: 'Cal afegir almenys una fotografia per publicar l’exposició (o desa-la com a esborrany).',
					tone: 'warn',
				};
			}
			const used = new Set(exhibitions.map((e) => e.slug));
			const titleCa = activeExhibition.title.ca.trim() || 'Nova exposició';
			const resolvedSlug = isNewExhibition && activeExhibition.slug.startsWith('nova-exposicio') ? uniqueSlug(titleCa, used, 'exposicio') : activeExhibition.slug;
			const fallbackTitle = {
				ca: titleCa,
				es: activeExhibition.title.es.trim() || titleCa,
				en: activeExhibition.title.en.trim() || titleCa,
			};
			const uploadedImages = photos.length > 0 ? await finalizePhotosForSave({ photos, entityType: 'exhibitions', entityId: resolvedSlug, fallbackTitle }) : [];
			const saved = await saveExhibitionMutation.mutateAsync({
				isEdit: !isNewExhibition,
				slug: resolvedSlug,
				payload: { ...activeExhibition, slug: resolvedSlug, status: targetStatus, title: fallbackTitle, images: uploadedImages },
			});
			setNewExhibitionDraft(null);
			setExhibitionDrafts((curr) => {
				const copy = { ...curr };
				delete copy[activeExhibition.slug];
				return copy;
			});
			setPhotosByKey((curr) => {
				const copy = { ...curr };
				delete copy[photoKey];
				return copy;
			});
			onSavedPath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${saved.slug}`));
			return {
				text: targetStatus === 'draft' ? `Esborrany d’exposició «${saved.title.ca}» desat.` : `Exposició «${saved.title.ca}» publicada.`,
				tone: 'ok',
			};
		}

		if (activePageKey) {
			const content = draftPages[activePageKey];
			if (targetStatus === 'draft') {
				await savePageDraftMutation.mutateAsync({ key: activePageKey, content });
			} else {
				await savePageMutation.mutateAsync({ key: activePageKey, content });
			}
			setPageDraftOverrides((curr) => {
				const copy = { ...curr };
				delete copy[activePageKey];
				return copy;
			});
			return {
				text: targetStatus === 'draft' ? 'Esborrany desat (només visible a l’editor).' : 'Canvis publicats al web públic.',
				tone: 'ok',
			};
		}

		return null;
	};

	const discardPageDraft = async (activePageKey: EditablePageKey) => {
		await discardPageDraftMutation.mutateAsync(activePageKey);
		setPageDraftOverrides((curr) => {
			const copy = { ...curr };
			delete copy[activePageKey];
			return copy;
		});
	};

	const clearEntityDraft = useCallback(
		async (kind: 'work' | 'exhibition' | 'page', id: string) => {
			if (kind === 'work') {
				setWorkDrafts((curr) => {
					const copy = { ...curr };
					delete copy[id];
					return copy;
				});
				setPhotosByKey((curr) => {
					const copy = { ...curr };
					delete copy[`work:${id}`];
					return copy;
				});
				await Promise.all([
					queryClient.invalidateQueries({ queryKey: adminQueryKeys.works() }),
					queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
				]);
			} else if (kind === 'exhibition') {
				setExhibitionDrafts((curr) => {
					const copy = { ...curr };
					delete copy[id];
					return copy;
				});
				setPhotosByKey((curr) => {
					const copy = { ...curr };
					delete copy[`exhibition:${id}`];
					return copy;
				});
				await Promise.all([
					queryClient.invalidateQueries({ queryKey: adminQueryKeys.exhibitions() }),
					queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
				]);
			} else {
				setPageDraftOverrides((curr) => {
					const copy = { ...curr };
					delete copy[id as EditablePageKey];
					return copy;
				});
				await queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() });
			}
		},
		[queryClient],
	);

	return {
		works,
		exhibitions,
		allWorks,
		allExhibitions,
		draftPages,
		photosByKey,
		workDrafts,
		exhibitionDrafts,
		pageDraftOverrides,
		newExhibitionDraft,
		setNewWorkDraft,
		setNewExhibitionDraft,
		ensurePhotosList,
		patchWork,
		patchExhibition,
		applyInlineTextChange,
		setPhotosForKey,
		saveOrPublishActive,
		discardPageDraft,
		clearEntityDraft,
	};
}
