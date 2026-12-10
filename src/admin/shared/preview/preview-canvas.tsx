import React, { useCallback } from 'react';
import { Navigate, useLocation } from 'react-router';
import App from '@/app';
import { resolveRoute } from '@/routes';
import { applyBackofficeRegions } from './backoffice-overlays';
import { clearOverlays } from './preview-dom-utils';
import type { SyncState } from './preview-sync-store';
import { applyStudioCollectionOverlays } from './studio-collection-overlays';
import { applyStudioTextOverlays } from './studio-text-overlays';

export function PreviewCanvas({
	sync,
	domGeneration,
	savedScrollRef,
}: {
	sync: SyncState;
	domGeneration: number;
	savedScrollRef: React.MutableRefObject<{ x: number; y: number } | null>;
}) {
	const location = useLocation();
	const canvasRef = useCallback(
		(rootEl: HTMLDivElement | null) => {
			if (!rootEl) return;
			if (savedScrollRef.current) {
				window.scrollTo(savedScrollRef.current.x, savedScrollRef.current.y);
				savedScrollRef.current = null;
			}
			if (location.pathname !== sync.pathname) return;
			const controller = new AbortController();
			const id = window.requestAnimationFrame(() => {
				clearOverlays(rootEl);
				const route = resolveRoute(sync.pathname, sync.snapshot);
				if (sync.mode === 'studio') {
					const editMode = Boolean(sync.editMode);
					const reorderMode = Boolean(sync.reorderMode);
					if (editMode && !reorderMode) {
						applyStudioTextOverlays(rootEl, sync, route, controller.signal);
					}
					const isCollection = route.kind === 'gallery' || route.kind === 'shop' || route.kind === 'exhibitions';
					if (isCollection && (editMode || reorderMode)) {
						applyStudioCollectionOverlays(rootEl, sync, route, controller.signal);
					}
				} else if (sync.interactive) {
					applyBackofficeRegions(rootEl, route, sync.activeField);
				}
			});
			return () => {
				window.cancelAnimationFrame(id);
				controller.abort();
			};
		},
		[sync, domGeneration, location.pathname, savedScrollRef],
	);

	return (
		<>
			{location.pathname !== sync.pathname && <Navigate to={sync.pathname} replace />}
			<div ref={canvasRef}>
				<App />
			</div>
		</>
	);
}
