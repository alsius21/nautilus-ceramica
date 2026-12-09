import React, { useCallback, useMemo, useReducer, useState } from 'react';
import { t, type Locale } from '@/i18n';
import { getSlug, type ExhibitionContent, type WorkContent } from '@/lib/content';
import { localeUrl, resolveRoute } from '@/routes';
import {
	useExhibitionsQuery,
	usePagesQuery,
	usePatchWorkShopMutation,
	useRedirectsQuery,
	useReorderExhibitionsMutation,
	useReorderWorksMutation,
	useSaveWorkMutation,
	useSetExhibitionStatusMutation,
	useSetWorkStatusMutation,
	useWorksQuery,
} from './queries/cms';
import {
	createDraftExhibition,
	createDraftWorkFromTemplate,
	mergeSubsetOrder,
	NEW_WORK_TEMP_ID,
	type WorkTemplateId,
} from './studio-templates';
import {
	buildStudioPreviewData,
	computeHasDirtyOrDraft,
	computeStudioFrameMetrics,
	computeStudioSeoReport,
	pageKeyFromRoute,
	resolveLocaleSwitchPath,
	studioStatusHint,
	type BackofficeTab,
} from './features/studio/studio-helpers';
import { initialStudioUiState, studioUiReducer } from './features/studio/studio-reducer';
import { StudioDetailsDrawer } from './features/studio/studio-details-drawer';
import { StudioDock } from './features/studio/studio-dock';
import { StudioExtraToolbar } from './features/studio/studio-extra-toolbar';
import { StudioFloatingStatus } from './features/studio/studio-floating-status';
import { StudioPhotoModal } from './features/studio/studio-photo-modal';
import { StudioPopovers } from './features/studio/studio-popovers';
import { StudioSelectionBar } from './features/studio/studio-selection-bar';
import { StudioTemplateRibbon } from './features/studio/studio-template-ribbon';
import { useStudioDrafts } from './features/studio/use-studio-drafts';
import { useStudioPreviewBridge } from './features/studio/use-studio-preview-bridge';
import { cn } from './ui/utils';
import './studio-editor.css';

export function StudioEditor({
	theme,
	onToggleTheme,
	onSetTheme,
	publicSiteOrigin,
	failedEmails,
	canLogout,
	onOpenBackoffice,
	onLogout,
}: {
	theme: 'light' | 'dark';
	onToggleTheme: () => void;
	onSetTheme: (theme: 'light' | 'dark') => void;
	publicSiteOrigin: string;
	failedEmails: number;
	canLogout: boolean;
	onOpenBackoffice: (tab?: BackofficeTab) => void;
	onLogout: () => Promise<void>;
}) {
	const worksQuery = useWorksQuery();
	const exhibitionsQuery = useExhibitionsQuery();
	const pagesQuery = usePagesQuery();
	const redirectsQuery = useRedirectsQuery();

	const saveWorkMutation = useSaveWorkMutation();
	const reorderWorksMutation = useReorderWorksMutation();
	const setWorkStatusMutation = useSetWorkStatusMutation();
	const patchWorkShopMutation = usePatchWorkShopMutation();
	const reorderExhibitionsMutation = useReorderExhibitionsMutation();
	const setExhibitionStatusMutation = useSetExhibitionStatusMutation();

	const serverWorks = worksQuery.data ?? [];
	const serverExhibitions = exhibitionsQuery.data ?? [];
	const pagesMap = pagesQuery.data ?? {};
	const redirects = redirectsQuery.data ?? [];
	const loading = worksQuery.isLoading || exhibitionsQuery.isLoading || pagesQuery.isLoading;

	const [ui, dispatch] = useReducer(studioUiReducer, initialStudioUiState);
	const [saving, setSaving] = useState(false);
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' | 'warn' } | null>(null);
	const [activePath, setActivePath] = useState<string>('/');
	const [locale, setLocale] = useState<Locale>('ca');

	const drafts = useStudioDrafts({
		serverWorks,
		serverExhibitions,
		pagesMap,
		locale,
		onSavedPath: setActivePath,
		onRequirePhotos: () => dispatch({ type: 'OPEN_OVERLAY', overlay: { kind: 'photos' } }),
	});

	const editMode = ui.canvasMode !== 'browse';
	const reorderMode = ui.canvasMode === 'reorder';

	const { blobUrlMap, previewSnapshot, workMeta, exhibitionMeta } = useMemo(
		() =>
			buildStudioPreviewData({
				allWorks: drafts.allWorks,
				allExhibitions: drafts.allExhibitions,
				photosByKey: drafts.photosByKey,
				editMode,
				showHidden: ui.showHidden,
				activePath,
				locale,
				draftPages: drafts.draftPages,
				pagesMap,
			}),
		[drafts.allWorks, drafts.allExhibitions, drafts.photosByKey, editMode, ui.showHidden, activePath, locale, drafts.draftPages, pagesMap],
	);

	const activeRoute = useMemo(() => resolveRoute(activePath, previewSnapshot), [activePath, previewSnapshot]);
	const activePageKey = useMemo(() => pageKeyFromRoute(activeRoute.kind), [activeRoute.kind]);

	const activeWork = useMemo(() => {
		if (activeRoute.kind !== 'work' && activeRoute.kind !== 'shopWork') return null;
		return drafts.allWorks.find((w) => w.id === activeRoute.work.id) ?? null;
	}, [activeRoute, drafts.allWorks]);

	const activeExhibition = useMemo(() => {
		if (activeRoute.kind !== 'exhibition') return null;
		return drafts.allExhibitions.find((e) => e.slug === activeRoute.exhibition.slug) ?? null;
	}, [activeRoute, drafts.allExhibitions]);

	const isNewExhibition = Boolean(drafts.newExhibitionDraft && activeExhibition?.slug === drafts.newExhibitionDraft.slug);
	const isNewEntity = Boolean((activeWork && activeWork.id === NEW_WORK_TEMP_ID) || isNewExhibition);

	const hasZeroRealPhotos = useMemo(() => {
		if (activeWork) {
			const edited = drafts.photosByKey[`work:${activeWork.id}`];
			return (edited ? edited.length : activeWork.images.length) === 0;
		}
		if (activeExhibition) {
			const edited = drafts.photosByKey[`exhibition:${activeExhibition.slug}`];
			return (edited ? edited.length : activeExhibition.images.length) === 0;
		}
		return false;
	}, [activeWork, activeExhibition, drafts.photosByKey]);

	const activeHasDirtyOrDraft = useMemo(
		() =>
			computeHasDirtyOrDraft({
				activeWork,
				activeExhibition,
				isNewExhibition,
				newWorkTempId: NEW_WORK_TEMP_ID,
				workDrafts: drafts.workDrafts,
				exhibitionDrafts: drafts.exhibitionDrafts,
				photosByKey: drafts.photosByKey,
				activePageKey,
				pageDraftOverrides: drafts.pageDraftOverrides,
				pagesMap,
			}),
		[activeWork, activeExhibition, isNewExhibition, drafts.workDrafts, drafts.exhibitionDrafts, drafts.photosByKey, activePageKey, drafts.pageDraftOverrides, pagesMap],
	);

	const switchLocale = useCallback(
		(nextLocale: Locale) => {
			setLocale(nextLocale);
			setActivePath(
				resolveLocaleSwitchPath({
					nextLocale,
					activeWork,
					activeExhibition,
					activeRouteKind: activeRoute.kind,
				}),
			);
		},
		[activeWork, activeExhibition, activeRoute.kind],
	);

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
		[drafts.works, drafts.exhibitions, reorderWorksMutation, reorderExhibitionsMutation],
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
		[drafts, locale],
	);

	const { iframeRef, stageRef, stageSize, markIframeLoaded } = useStudioPreviewBridge({
		handlers: {
			onNavigate: (pathname) => {
				dispatch({ type: 'NAVIGATE_SECTION' });
				setActivePath(pathname);
				const nextRoute = resolveRoute(pathname, previewSnapshot);
				if (nextRoute.locale !== locale) setLocale(nextRoute.locale);
			},
			onTextChange: (field, value) =>
				drafts.applyInlineTextChange({ activeWork, activeExhibition, isNewExhibition, activePageKey, field, value }),
			onReorder: (entityType, orderedIds) => void handleReorderFromCanvas(entityType, orderedIds),
			onSelectEntity: (entityType, id) => dispatch({ type: 'SELECT_ENTITY', entity: { entityType, id } }),
			onAddEntity: handleAddEntity,
			onAction: (action) => {
				if (action === 'edit-photos') dispatch({ type: 'OPEN_OVERLAY', overlay: { kind: 'photos' } });
				else if (action === 'edit-kicker' || action === 'edit-shop' || action === 'edit-url') {
					const panel = action.replace('edit-', '') as 'kicker' | 'shop' | 'url';
					dispatch({ type: 'OPEN_OVERLAY', overlay: { kind: 'popover', panel } });
				}
			},
			onThemeChange: onSetTheme,
			onEscapeCloseTools: () => dispatch({ type: 'CLOSE_TOOLS' }),
		},
		syncInput: {
			snapshot: previewSnapshot,
			pathname: activePath,
			theme,
			editMode,
			reorderMode,
			showHidden: ui.showHidden,
			selectedEntityId: ui.selectedEntity?.id ?? null,
			workMeta,
			exhibitionMeta,
			blobUrlMap,
			publicSiteOrigin,
			isNewEntity,
			hasZeroRealPhotos,
		},
	});

	const handleSaveOrPublish = async (targetStatus: 'draft' | 'published') => {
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

	const handleDiscardDraft = async () => {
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

	const selectedWork = ui.selectedEntity?.entityType === 'work' ? drafts.works.find((w) => w.id === ui.selectedEntity!.id) ?? null : null;
	const selectedExhibition = ui.selectedEntity?.entityType === 'exhibition' ? drafts.exhibitions.find((e) => e.slug === ui.selectedEntity!.id) ?? null : null;
	const isCollectionRoute = activeRoute.kind === 'gallery' || activeRoute.kind === 'shop' || activeRoute.kind === 'exhibitions';
	const frame = computeStudioFrameMetrics(ui.viewport, stageSize);

	const activePhotoKey = activeWork ? `work:${activeWork.id}` : activeExhibition ? `exhibition:${activeExhibition.slug}` : null;
	const activePhotos = useMemo(
		() => (activePhotoKey ? drafts.ensurePhotosList(activePhotoKey, activeWork?.images ?? activeExhibition?.images ?? []) : []),
		[activePhotoKey, drafts, activeWork, activeExhibition],
	);

	const seoReport = useMemo(
		() =>
			computeStudioSeoReport({
				activeWork,
				activeExhibition,
				activePageKey,
				activePhotos,
				activeRoute,
				works: drafts.works,
				exhibitions: drafts.exhibitions,
				redirects,
				draftPages: drafts.draftPages,
				publicSiteOrigin,
			}),
		[activeWork, activeExhibition, activePageKey, activePhotos, activeRoute, drafts.works, drafts.exhibitions, redirects, drafts.draftPages, publicSiteOrigin],
	);

	const patchCurrentWork = useCallback(
		(updater: (curr: WorkContent) => WorkContent) => drafts.patchWork(activeWork, updater),
		[drafts, activeWork],
	);
	const patchCurrentExhibition = useCallback(
		(updater: (curr: ExhibitionContent) => ExhibitionContent) =>
			drafts.patchExhibition(activeExhibition, isNewExhibition, updater),
		[drafts, activeExhibition, isNewExhibition],
	);

	const queryLoadError = worksQuery.error ?? exhibitionsQuery.error ?? pagesQuery.error ?? redirectsQuery.error;
	const studioHint = studioStatusHint({ loading, reorderMode, editMode, isCollectionRoute });

	return (
		<div className="fixed inset-0 w-screen h-dvh overflow-hidden bg-background text-foreground">
			<div
				ref={stageRef}
				className={cn(
					'w-full h-full overflow-hidden',
					frame.isDevicePreview && 'grid place-items-center bg-muted px-4 pt-14 pb-24',
				)}
			>
				<div
					className={cn(
						'overflow-hidden',
						frame.isDevicePreview
							? 'rounded-xl border border-border bg-[#eee9e1] shadow-2xl'
							: 'w-full h-full border-0 rounded-none bg-[#eee9e1]',
					)}
					style={frame.isDevicePreview ? { width: frame.scaledW, height: frame.scaledH } : undefined}
				>
					<iframe
						ref={iframeRef}
						src="/preview.html"
						title="Editor visual en directe de la pàgina"
						className="studio-canvas-iframe"
						onLoad={markIframeLoaded}
						style={
							frame.isDevicePreview
								? { width: frame.deviceW, height: frame.deviceH, transform: `scale(${frame.scale})` }
								: { width: '100%', height: '100%', transform: 'none' }
						}
					/>
				</div>
			</div>

			<StudioFloatingStatus
				isDevicePreview={frame.isDevicePreview}
				viewportLabel={frame.label}
				onResetFullScreen={() => dispatch({ type: 'SET_VIEWPORT', viewport: 'full' })}
				banner={banner}
				loadErrorMessage={queryLoadError instanceof Error ? queryLoadError.message : null}
				onDismissBanner={() => setBanner(null)}
			/>

			<div className="pointer-events-none fixed bottom-3 inset-x-0 z-30 flex flex-col items-center gap-2 px-3">
				{!ui.dockCollapsed && activeWork && activeWork.id === NEW_WORK_TEMP_ID && (
					<StudioTemplateRibbon
						activeWork={activeWork}
						activeTemplate={ui.activeTemplate}
						activePhotosCount={activePhotos.length}
						activeRoute={activeRoute}
						locale={locale}
						collapsed={ui.templateCollapsed}
						onToggleCollapsed={() => dispatch({ type: 'TOGGLE_TEMPLATE_COLLAPSED' })}
						onChangeTemplate={(template) => dispatch({ type: 'SET_TEMPLATE', template })}
						onPatchWork={patchCurrentWork}
						onOpenPhotos={() => dispatch({ type: 'OPEN_OVERLAY', overlay: { kind: 'photos' } })}
						onNavigatePath={setActivePath}
					/>
				)}

				{!ui.dockCollapsed && (
					<StudioSelectionBar
						selectedWork={selectedWork}
						selectedExhibition={selectedExhibition}
						locale={locale}
						activeRoute={activeRoute}
						onOpenEntity={(path) => {
							setActivePath(path);
							dispatch({ type: 'CLEAR_SELECTION' });
						}}
						onToggleWorkStatus={async (work, nextStatus) => {
							const updated = await setWorkStatusMutation.mutateAsync({ id: work.id, status: nextStatus });
							setBanner({
								text: nextStatus === 'archived' ? `«${updated.title.ca}» amagada del web públic.` : `«${updated.title.ca}» publicada i visible.`,
								tone: 'ok',
							});
						}}
						onToggleWorkShop={async (work) => {
							const updated = await patchWorkShopMutation.mutateAsync({ id: work.id, patch: { available: !work.shop.available } });
							setBanner({ text: updated.shop.available ? 'Peça activada a la botiga.' : 'Peça treta de la botiga.', tone: 'ok' });
						}}
						onChangeWorkFeatured={async (work, slot) => {
							const updated = await saveWorkMutation.mutateAsync({ isEdit: true, id: work.id, payload: { ...work, featuredSlot: slot } });
							setBanner({ text: updated.featuredSlot ? `«${updated.title.ca}» destacada a portada.` : 'Tret de portada.', tone: 'ok' });
						}}
						onToggleExhibitionStatus={async (exhibition, nextStatus) => {
							const updated = await setExhibitionStatusMutation.mutateAsync({ slug: exhibition.slug, status: nextStatus });
							setBanner({
								text: nextStatus === 'archived' ? `Exposició «${updated.title.ca}» amagada.` : `Exposició «${updated.title.ca}» publicada.`,
								tone: 'ok',
							});
						}}
						onClose={() => dispatch({ type: 'CLEAR_SELECTION' })}
					/>
				)}

				{!ui.dockCollapsed && ui.toolsOpen && (
					<StudioExtraToolbar
						activePath={activePath}
						studioHint={studioHint}
						theme={theme}
						onToggleTheme={onToggleTheme}
						publicSiteOrigin={publicSiteOrigin}
						canLogout={canLogout}
						onLogout={onLogout}
						locale={locale}
						activeRoute={activeRoute}
						activeWork={activeWork}
						isCollectionRoute={isCollectionRoute}
						showHidden={ui.showHidden}
						viewport={ui.viewport}
						dispatch={dispatch}
						onNavigatePath={setActivePath}
						onSwitchLocale={switchLocale}
					/>
				)}

				<StudioDock
					dockCollapsed={ui.dockCollapsed}
					failedEmails={failedEmails}
					onOpenBackoffice={onOpenBackoffice}
					activeRoute={activeRoute}
					isCollectionRoute={isCollectionRoute}
					activePageKey={activePageKey}
					hasServerPageDraft={Boolean(activePageKey && pagesMap[activePageKey]?.draft)}
					activeHasDirtyOrDraft={activeHasDirtyOrDraft}
					saving={saving}
					canvasMode={ui.canvasMode}
					overlay={ui.overlay}
					toolsOpen={ui.toolsOpen}
					dispatch={dispatch}
					onAddEntity={handleAddEntity}
					onDiscardDraft={() => void handleDiscardDraft()}
					onSaveOrPublish={(status) => void handleSaveOrPublish(status)}
				/>
			</div>

			<StudioPopovers
				panel={ui.overlay.kind === 'popover' ? ui.overlay.panel : null}
				activeWork={activeWork}
				activeExhibition={activeExhibition}
				onPatchWork={patchCurrentWork}
				onPatchExhibition={patchCurrentExhibition}
				onClose={() => dispatch({ type: 'CLOSE_OVERLAY' })}
			/>

			<StudioPhotoModal
				open={ui.overlay.kind === 'photos' && Boolean(activePhotoKey)}
				photos={activePhotos}
				onChangePhotos={(updater) =>
					drafts.setPhotosForKey(activePhotoKey, activeWork?.images ?? activeExhibition?.images ?? [], updater)
				}
				onClose={() => dispatch({ type: 'CLOSE_OVERLAY' })}
			/>

			<StudioDetailsDrawer
				open={ui.overlay.kind === 'details'}
				onClose={() => dispatch({ type: 'CLOSE_OVERLAY' })}
				locale={locale}
				activeRoute={activeRoute}
				activeWork={activeWork}
				activeExhibition={activeExhibition}
				isNewExhibition={isNewExhibition}
				activePageKey={activePageKey}
				activePhotos={activePhotos}
				seoReport={seoReport}
				onPatchWork={patchCurrentWork}
				onPatchExhibition={patchCurrentExhibition}
				onNavigatePath={setActivePath}
				onRevertedWork={(workId) => drafts.clearEntityDraft('work', workId)}
				onRevertedExhibition={(slug) => drafts.clearEntityDraft('exhibition', slug)}
				onRevertedPage={(key) => drafts.clearEntityDraft('page', key)}
			/>
		</div>
	);
}
