import React, { useCallback, useMemo, useReducer, useState } from 'react';
import type { Locale } from '@/i18n';
import type { ExhibitionContent, WorkContent } from '@/lib/content';
import { resolveRoute } from '@/routes';
import type { BackofficeTab } from '../../lib/utils';
import {
	useExhibitionsQuery,
	usePagesQuery,
	useRedirectsQuery,
	useWorksQuery,
} from '../../queries/cms';
import { cn } from '../../ui/utils';
import { StudioDetailsDrawer } from './studio-details-drawer';
import { StudioDock } from './studio-dock';
import { StudioExtraToolbar } from './studio-extra-toolbar';
import { StudioFloatingStatus } from './studio-floating-status';
import {
	buildStudioPreviewData,
	computeHasDirtyOrDraft,
	computeStudioFrameMetrics,
	computeStudioSeoReport,
	pageKeyFromRoute,
	resolveLocaleSwitchPath,
	studioStatusHint,
} from './studio-helpers';
import { StudioPhotoModal } from './studio-photo-modal';
import { StudioPopovers } from './studio-popovers';
import { initialStudioUiState, studioUiReducer } from './studio-reducer';
import { StudioSelectionBar } from './studio-selection-bar';
import { StudioTemplateRibbon } from './studio-template-ribbon';
import { NEW_WORK_TEMP_ID } from './studio-templates';
import { useStudioActions, type StudioBanner } from './use-studio-actions';
import { useStudioDrafts } from './use-studio-drafts';
import { useStudioPreviewBridge } from './use-studio-preview-bridge';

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

	const serverWorks = worksQuery.data ?? [];
	const serverExhibitions = exhibitionsQuery.data ?? [];
	const pagesMap = pagesQuery.data ?? {};
	const redirects = redirectsQuery.data ?? [];
	const loading = worksQuery.isLoading || exhibitionsQuery.isLoading || pagesQuery.isLoading;

	const [ui, dispatch] = useReducer(studioUiReducer, initialStudioUiState);
	const [banner, setBanner] = useState<StudioBanner>(null);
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
	const actions = useStudioActions({ drafts, locale, dispatch, setActivePath, setBanner });
	const editMode = ui.canvasMode !== 'browse';
	const reorderMode = ui.canvasMode === 'reorder';

	const { blobUrlMap, previewSnapshot, workMeta, exhibitionMeta } = useMemo(
		() => buildStudioPreviewData({ allWorks: drafts.allWorks, allExhibitions: drafts.allExhibitions, photosByKey: drafts.photosByKey, editMode, showHidden: ui.showHidden, activePath, locale, draftPages: drafts.draftPages, pagesMap }),
		[drafts.allWorks, drafts.allExhibitions, drafts.photosByKey, editMode, ui.showHidden, activePath, locale, drafts.draftPages, pagesMap],
	);

	const activeRoute = useMemo(() => resolveRoute(activePath, previewSnapshot), [activePath, previewSnapshot]);
	const activePageKey = useMemo(() => pageKeyFromRoute(activeRoute.kind), [activeRoute.kind]);
	const activeWork = useMemo(
		() => (activeRoute.kind === 'work' || activeRoute.kind === 'shopWork' ? drafts.allWorks.find((w) => w.id === activeRoute.work.id) ?? null : null),
		[activeRoute, drafts.allWorks],
	);
	const activeExhibition = useMemo(
		() => (activeRoute.kind === 'exhibition' ? drafts.allExhibitions.find((e) => e.slug === activeRoute.exhibition.slug) ?? null : null),
		[activeRoute, drafts.allExhibitions],
	);

	const isNewExhibition = Boolean(drafts.newExhibitionDraft && activeExhibition?.slug === drafts.newExhibitionDraft.slug);
	const isNewEntity = Boolean((activeWork && activeWork.id === NEW_WORK_TEMP_ID) || isNewExhibition);

	const hasZeroRealPhotos = useMemo(() => {
		if (activeWork) return (drafts.photosByKey[`work:${activeWork.id}`]?.length ?? activeWork.images.length) === 0;
		if (activeExhibition) return (drafts.photosByKey[`exhibition:${activeExhibition.slug}`]?.length ?? activeExhibition.images.length) === 0;
		return false;
	}, [activeWork, activeExhibition, drafts.photosByKey]);

	const activeHasDirtyOrDraft = useMemo(
		() => computeHasDirtyOrDraft({ activeWork, activeExhibition, isNewExhibition, newWorkTempId: NEW_WORK_TEMP_ID, workDrafts: drafts.workDrafts, exhibitionDrafts: drafts.exhibitionDrafts, photosByKey: drafts.photosByKey, activePageKey, pageDraftOverrides: drafts.pageDraftOverrides, pagesMap }),
		[activeWork, activeExhibition, isNewExhibition, drafts.workDrafts, drafts.exhibitionDrafts, drafts.photosByKey, activePageKey, drafts.pageDraftOverrides, pagesMap],
	);

	const switchLocale = useCallback(
		(nextLocale: Locale) => {
			setLocale(nextLocale);
			setActivePath(resolveLocaleSwitchPath({ nextLocale, activeWork, activeExhibition, activeRouteKind: activeRoute.kind }));
		},
		[activeWork, activeExhibition, activeRoute.kind],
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
			onReorder: (entityType, orderedIds) => void actions.handleReorderFromCanvas(entityType, orderedIds),
			onSelectEntity: (entityType, id) => dispatch({ type: 'SELECT_ENTITY', entity: { entityType, id } }),
			onAddEntity: actions.handleAddEntity,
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
		() => computeStudioSeoReport({ activeWork, activeExhibition, activePageKey, activePhotos, activeRoute, works: drafts.works, exhibitions: drafts.exhibitions, redirects, draftPages: drafts.draftPages, publicSiteOrigin }),
		[activeWork, activeExhibition, activePageKey, activePhotos, activeRoute, drafts.works, drafts.exhibitions, redirects, drafts.draftPages, publicSiteOrigin],
	);

	const patchCurrentWork = useCallback((updater: (curr: WorkContent) => WorkContent) => drafts.patchWork(activeWork, updater), [drafts, activeWork]);
	const patchCurrentExhibition = useCallback(
		(updater: (curr: ExhibitionContent) => ExhibitionContent) => drafts.patchExhibition(activeExhibition, isNewExhibition, updater),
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
					frame.isDevicePreview && 'grid place-items-center bg-muted p-4 pb-24',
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
						onToggleWorkStatus={actions.toggleWorkStatus}
						onToggleWorkShop={actions.toggleWorkShop}
						onChangeWorkFeatured={actions.changeWorkFeatured}
						onToggleExhibitionStatus={actions.toggleExhibitionStatus}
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
					saving={actions.saving}
					canvasMode={ui.canvasMode}
					overlay={ui.overlay}
					toolsOpen={ui.toolsOpen}
					dispatch={dispatch}
					onAddEntity={actions.handleAddEntity}
					onDiscardDraft={() => void actions.handleDiscardDraft(activePageKey)}
					onSaveOrPublish={(targetStatus) =>
						void actions.handleSaveOrPublish({
							targetStatus,
							activeRoute,
							activeWork,
							activeExhibition,
							isNewExhibition,
							activePageKey,
						})
					}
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
