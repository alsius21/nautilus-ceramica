import { useCallback, useRef, useState } from 'react';
import type { SiteSnapshot } from '@/lib/content';
import type { PreviewExhibitionMeta, PreviewSyncPayload, PreviewWorkMeta } from '../../shared/preview/preview-sync-store';

type StudioBridgeHandlers = {
	onNavigate: (pathname: string) => void;
	onTextChange: (field: string, value: string) => void;
	onReorder: (entityType: 'work' | 'exhibition', orderedIds: string[]) => void;
	onSelectEntity: (entityType: 'work' | 'exhibition', id: string) => void;
	onAddEntity: (entityType: 'work' | 'exhibition', fromRoute?: string) => void;
	onAction: (action: string) => void;
	onThemeChange?: (theme: 'light' | 'dark') => void;
	onEscapeCloseTools?: () => void;
};

const entityOf = (val: unknown): 'work' | 'exhibition' => (val === 'exhibition' ? 'exhibition' : 'work');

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
	const [stageSize, setStageSize] = useState({ width: 1280, height: 800 });
	const handlersRef = useRef(handlers);
	handlersRef.current = handlers;

	const stageRef = useCallback((el: HTMLDivElement | null) => {
		if (!el) return;

		const updateSize = () => {
			if (el.clientWidth > 0 && el.clientHeight > 0) {
				setStageSize({ width: el.clientWidth, height: el.clientHeight });
			}
		};
		updateSize();
		const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
		obs?.observe(el);

		const onMessage = (event: MessageEvent<unknown>) => {
			if (event.origin !== window.location.origin) return;
			const msg = event.data as Record<string, unknown> | null;
			if (!msg || typeof msg.type !== 'string') return;
			const h = handlersRef.current;

			switch (msg.type) {
				case 'NAUTILUS_PREVIEW_READY':
					setIframeReady(true);
					break;
				case 'NAUTILUS_PREVIEW_NAVIGATE':
					if (typeof msg.pathname === 'string') h.onNavigate(msg.pathname);
					break;
				case 'NAUTILUS_STUDIO_THEME_CHANGE':
					if (msg.theme === 'light' || msg.theme === 'dark') h.onThemeChange?.(msg.theme);
					break;
				case 'NAUTILUS_STUDIO_TEXT_CHANGE':
					if (typeof msg.field === 'string' && typeof msg.value === 'string') h.onTextChange(msg.field, msg.value);
					break;
				case 'NAUTILUS_STUDIO_REORDER': {
					const orderedIds = Array.isArray(msg.orderedIds) ? msg.orderedIds.filter((x): x is string => typeof x === 'string') : [];
					if (orderedIds.length > 0) h.onReorder(entityOf(msg.entityType), orderedIds);
					break;
				}
				case 'NAUTILUS_STUDIO_SELECT_ENTITY':
					if (typeof msg.id === 'string' && msg.id) h.onSelectEntity(entityOf(msg.entityType), msg.id);
					break;
				case 'NAUTILUS_STUDIO_ADD':
					h.onAddEntity(entityOf(msg.entityType), typeof msg.fromRoute === 'string' ? msg.fromRoute : undefined);
					break;
				case 'NAUTILUS_STUDIO_ACTION':
					if (typeof msg.action === 'string') h.onAction(msg.action);
					break;
			}
		};

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
			if ((event.target as HTMLElement | null)?.tagName === 'SELECT') return;
			handlersRef.current.onEscapeCloseTools?.();
		};

		window.addEventListener('message', onMessage);
		window.addEventListener('keydown', onKeyDown);
		return () => {
			obs?.disconnect();
			window.removeEventListener('message', onMessage);
			window.removeEventListener('keydown', onKeyDown);
		};
	}, []);

	const iframeRef = useCallback(
		(node: HTMLIFrameElement | null) => {
			const win = iframeReady ? node?.contentWindow : null;
			if (!win) return;
			const timer = window.setTimeout(() => {
				const payload: PreviewSyncPayload = {
					type: 'NAUTILUS_PREVIEW_SYNC',
					mode: 'studio',
					interactive: syncInput.editMode,
					...syncInput,
				};
				win.postMessage(payload, window.location.origin);
			}, 24);
			return () => window.clearTimeout(timer);
		},
		[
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
		],
	);

	return {
		iframeRef,
		stageRef,
		stageSize,
		markIframeLoaded: () => setIframeReady(true),
	};
}
