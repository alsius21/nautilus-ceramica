import { resolveRoute } from '@/routes';
import { applyStudioCollectionOverlays } from './studio-collection-overlays';
import { applyStudioTextOverlays } from './studio-text-overlays';
import type { SyncState } from './preview-types';

export function applyStudioOverlays(
	rootEl: HTMLElement,
	sync: SyncState,
	signal: AbortSignal,
) {
	const route = resolveRoute(sync.pathname, sync.snapshot);
	const editMode = Boolean(sync.editMode);
	const reorderMode = Boolean(sync.reorderMode);

	if (editMode && !reorderMode) {
		applyStudioTextOverlays(rootEl, sync, route, signal);
	}

	const isCollectionRoute = route.kind === 'gallery' || route.kind === 'shop' || route.kind === 'exhibitions';
	if (isCollectionRoute && (editMode || reorderMode)) {
		applyStudioCollectionOverlays(rootEl, sync, route, signal);
	}
}
