import { useCallback, useState } from 'react';
import { t, type Locale } from '@/i18n';
import { getSlug, type ContentLifecycleStatus, type ExhibitionContent, type FeaturedSlot, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import {
	usePatchWorkShopMutation,
	useReorderExhibitionsMutation,
	useReorderWorksMutation,
	useSaveWorkMutation,
	useSetExhibitionStatusMutation,
	useSetWorkStatusMutation,
} from '../../queries/cms';
import type { EditablePageKey } from './studio-helpers';
import type { StudioUiAction } from './studio-reducer';
import { createDraftExhibition, createDraftWorkFromTemplate, mergeSubsetOrder, type WorkTemplateId } from './studio-templates';
import type { useStudioDrafts } from './use-studio-drafts';

export type StudioBanner = { text: string; tone: 'ok' | 'error' | 'warn' } | null;

export function useStudioActions({
	drafts,
	locale,
	dispatch,
	setActivePath,
	setBanner,
}: {
	drafts: ReturnType<typeof useStudioDrafts>;
	locale: Locale;
	dispatch: React.Dispatch<StudioUiAction>;
	setActivePath: (path: string) => void;
	setBanner: (banner: StudioBanner) => void;
}) {
	const [saving, setSaving] = useState(false);

	const saveWorkMutation = useSaveWorkMutation();
	const reorderWorksMutation = useReorderWorksMutation();
	const setWorkStatusMutation = useSetWorkStatusMutation();
	const patchWorkShopMutation = usePatchWorkShopMutation();
	const reorderExhibitionsMutation = useReorderExhibitionsMutation();
	const setExhibitionStatusMutation = useSetExhibitionStatusMutation();

	const handleReorderFromCanvas = useCallback(
		async (entityType: 'work' | 'exhibition', orderedSubset: string[]) => {
			if (entityType === 'work') {
				const merged = mergeSubsetOrder(drafts.works.map((w) => w.id), orderedSubset);
				try {
					await reorderWorksMutation.mutateAsync(merged);
					setBanner({ text: 'Ordre de peces desat.', tone: 'ok' });
				} catch (err) {
					setBanner({ text: err instanceof Error ? err.message : 'Error reordenant peces.', tone: 'error' });
				}
			} else {
				const merged = mergeSubsetOrder(drafts.exhibitions.map((e) => e.slug), orderedSubset);
				try {
					await reorderExhibitionsMutation.mutateAsync(merged);
					setBanner({ text: 'Ordre d’exposicions desat.', tone: 'ok' });
				} catch (err) {
					setBanner({ text: err instanceof Error ? err.message : 'Error reordenant exposicions.', tone: 'error' });
				}
			}
		},
		[drafts.works, drafts.exhibitions, reorderWorksMutation, reorderExhibitionsMutation, setBanner],
	);

	const handleAddEntity = useCallback(
		(entityType: 'work' | 'exhibition', fromRoute?: string) => {
			setBanner(null);
			if (entityType === 'work') {
				const tmpl: WorkTemplateId = fromRoute === 'shop' ? 'shop' : 'gallery';
				const draft = createDraftWorkFromTemplate(tmpl, drafts.works);
				dispatch({ type: 'START_ADD_ENTITY', template: tmpl });
				drafts.setNewWorkDraft(draft);
				const target =
					tmpl === 'shop'
						? `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(draft, locale)}`
						: `/${t(locale, 'gallery.path')}/${getSlug(draft, locale)}`;
				setActivePath(localeUrl(locale, target));
			} else {
				const draft = createDraftExhibition(drafts.exhibitions);
				dispatch({ type: 'START_ADD_ENTITY' });
				drafts.setNewExhibitionDraft(draft);
				setActivePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${draft.slug}`));
			}
		},
		[drafts, locale, dispatch, setActivePath, setBanner],
	);

	const handleSaveOrPublish = async ({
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
	}) => {
		setBanner(null);
		setSaving(true);
		try {
			const msg = await drafts.saveOrPublishActive({
				targetStatus,
				activeRoute,
				activeWork,
				activeExhibition,
				isNewExhibition,
				activePageKey,
			});
			if (msg) setBanner(msg);
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error desant canvis.', tone: 'error' });
		} finally {
			setSaving(false);
		}
	};

	const handleDiscardDraft = async (activePageKey: EditablePageKey | null) => {
		if (!activePageKey) return;
		setSaving(true);
		setBanner(null);
		try {
			await drafts.discardPageDraft(activePageKey);
			setBanner({ text: 'Esborrany descartat; restaurada la versió publicada.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error descartant l’esborrany.', tone: 'error' });
		} finally {
			setSaving(false);
		}
	};

	const toggleWorkStatus = async (work: WorkContent, nextStatus: ContentLifecycleStatus) => {
		const updated = await setWorkStatusMutation.mutateAsync({ id: work.id, status: nextStatus });
		setBanner({
			text: nextStatus === 'archived' ? `«${updated.title.ca}» amagada del web públic.` : `«${updated.title.ca}» publicada i visible.`,
			tone: 'ok',
		});
	};

	const toggleWorkShop = async (work: WorkContent) => {
		const updated = await patchWorkShopMutation.mutateAsync({ id: work.id, patch: { available: !work.shop.available } });
		setBanner({ text: updated.shop.available ? 'Peça activada a la botiga.' : 'Peça treta de la botiga.', tone: 'ok' });
	};

	const changeWorkFeatured = async (work: WorkContent, slot: FeaturedSlot | undefined) => {
		const updated = await saveWorkMutation.mutateAsync({ isEdit: true, id: work.id, payload: { ...work, featuredSlot: slot } });
		setBanner({ text: updated.featuredSlot ? `«${updated.title.ca}» destacada a portada.` : 'Tret de portada.', tone: 'ok' });
	};

	const toggleExhibitionStatus = async (exhibition: ExhibitionContent, nextStatus: ContentLifecycleStatus) => {
		const updated = await setExhibitionStatusMutation.mutateAsync({ slug: exhibition.slug, status: nextStatus });
		setBanner({
			text: nextStatus === 'archived' ? `Exposició «${updated.title.ca}» amagada.` : `Exposició «${updated.title.ca}» publicada.`,
			tone: 'ok',
		});
	};

	return {
		saving,
		handleReorderFromCanvas,
		handleAddEntity,
		handleSaveOrPublish,
		handleDiscardDraft,
		toggleWorkStatus,
		toggleWorkShop,
		changeWorkFeatured,
		toggleExhibitionStatus,
	};
}
