import React, { useCallback } from 'react';
import { useLocation } from 'react-router';
import App from '@/app';
import { resolveRoute } from '@/routes';
import { applyBackofficeRegions } from './backoffice-overlays';
import { clearOverlays } from './preview-dom-utils';
import type { SyncState } from './preview-types';
import { applyStudioOverlays } from './studio-overlays';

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
				if (sync.mode === 'studio') {
					applyStudioOverlays(rootEl, sync, controller.signal);
				} else if (sync.interactive) {
					const route = resolveRoute(sync.pathname, sync.snapshot);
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
		<div ref={canvasRef}>
			<App />
		</div>
	);
}
