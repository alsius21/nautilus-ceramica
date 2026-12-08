import { useEffect, useRef, useState } from 'react';
import type { SiteSnapshot } from '@/lib/content';
import type { PreviewExhibitionMeta, PreviewSyncPayload, PreviewWorkMeta } from '../../preview-entry';

export type StudioBridgeHandlers = {
	onNavigate: (pathname: string) => void;
	onTextChange: (field: string, value: string) => void;
	onReorder: (entityType: 'work' | 'exhibition', orderedIds: string[]) => void;
	onSelectEntity: (entityType: 'work' | 'exhibition', id: string) => void;
	onAddEntity: (entityType: 'work' | 'exhibition', fromRoute?: string) => void;
	onAction: (action: string) => void;
};

export function useStudioPreviewBridge({
	handlers,
	syncInput,
}: {
	handlers: StudioBridgeHandlers;
	syncInput: {
		snapshot: SiteSnapshot;
		pathname: string;
		theme: 'light' | 'dark';
		editMode: boolean;
		reorderMode: boolean;
		showHidden: boolean;
		selectedEntityId: string | null;
		workMeta: Record<string, PreviewWorkMeta>;
		exhibitionMeta: Record<string, PreviewExhibitionMeta>;
		blobUrlMap: Record<string, string>;
		publicSiteOrigin: string;
		isNewEntity: boolean;
		hasZeroRealPhotos: boolean;
	};
}) {
	const [iframeReady, setIframeReady] = useState(false);
	const [stageWidth, setStageWidth] = useState(1280);
	const iframeRef = useRef<HTMLIFrameElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const handlersRef = useRef(handlers);
	handlersRef.current = handlers;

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

	// Bind window message listener once; always dispatch against latest handlersRef.
	useEffect(() => {
		const onMessage = (event: MessageEvent<unknown>) => {
			if (event.origin !== window.location.origin) return;
			const msg = event.data as Record<string, unknown> | null;
			if (!msg || typeof msg.type !== 'string') return;
			const h = handlersRef.current;

			if (msg.type === 'NAUTILUS_PREVIEW_READY') {
				setIframeReady(true);
				return;
			}
			if (msg.type === 'NAUTILUS_PREVIEW_NAVIGATE' && typeof msg.pathname === 'string') {
				h.onNavigate(msg.pathname);
				return;
			}
			if (msg.type === 'NAUTILUS_STUDIO_TEXT_CHANGE' && typeof msg.field === 'string' && typeof msg.value === 'string') {
				h.onTextChange(msg.field, msg.value);
				return;
			}
			if (msg.type === 'NAUTILUS_STUDIO_REORDER') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const orderedIds = Array.isArray(msg.orderedIds)
					? msg.orderedIds.filter((x): x is string => typeof x === 'string')
					: [];
				if (orderedIds.length > 0) h.onReorder(entityType, orderedIds);
				return;
			}
			if (msg.type === 'NAUTILUS_STUDIO_SELECT_ENTITY') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const id = typeof msg.id === 'string' ? msg.id : '';
				if (id) h.onSelectEntity(entityType, id);
				return;
			}
			if (msg.type === 'NAUTILUS_STUDIO_ADD') {
				const entityType = msg.entityType === 'exhibition' ? 'exhibition' : 'work';
				const fromRoute = typeof msg.fromRoute === 'string' ? msg.fromRoute : undefined;
				h.onAddEntity(entityType, fromRoute);
				return;
			}
			if (msg.type === 'NAUTILUS_STUDIO_ACTION' && typeof msg.action === 'string') {
				h.onAction(msg.action);
			}
		};

		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, []);

	useEffect(() => {
		if (!iframeReady) return;
		const win = iframeRef.current?.contentWindow;
		if (!win) return;

		const timer = window.setTimeout(() => {
			const payload: PreviewSyncPayload = {
				type: 'NAUTILUS_PREVIEW_SYNC',
				mode: 'studio',
				snapshot: syncInput.snapshot,
				pathname: syncInput.pathname,
				theme: syncInput.theme,
				interactive: syncInput.editMode,
				editMode: syncInput.editMode,
				reorderMode: syncInput.reorderMode,
				showHidden: syncInput.showHidden,
				selectedEntityId: syncInput.selectedEntityId,
				workMeta: syncInput.workMeta,
				exhibitionMeta: syncInput.exhibitionMeta,
				blobUrlMap: syncInput.blobUrlMap,
				publicSiteOrigin: syncInput.publicSiteOrigin,
				isNewEntity: syncInput.isNewEntity,
				hasZeroRealPhotos: syncInput.hasZeroRealPhotos,
			};
			win.postMessage(payload, window.location.origin);
		}, 24);
		return () => window.clearTimeout(timer);
	}, [
		iframeReady,
		syncInput.snapshot,
		syncInput.pathname,
		syncInput.theme,
		syncInput.editMode,
		syncInput.reorderMode,
		syncInput.showHidden,
		syncInput.selectedEntityId,
		syncInput.workMeta,
		syncInput.exhibitionMeta,
		syncInput.blobUrlMap,
		syncInput.publicSiteOrigin,
		syncInput.isNewEntity,
		syncInput.hasZeroRealPhotos,
	]);

	return {
		iframeRef,
		stageRef,
		stageWidth,
		markIframeLoaded: () => setIframeReady(true),
	};
}
