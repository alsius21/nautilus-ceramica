import { useState, useSyncExternalStore } from 'react';

export type WorkspaceViewMode = 'split' | 'edit' | 'preview';

const WIDE_MEDIA_QUERY = '(min-width: 1180px)';

function subscribeWideViewport(onStoreChange: () => void): () => void {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		return () => {};
	}
	const mq = window.matchMedia(WIDE_MEDIA_QUERY);
	mq.addEventListener('change', onStoreChange);
	return () => mq.removeEventListener('change', onStoreChange);
}

function getWideViewportSnapshot(): boolean {
	if (typeof window === 'undefined') return true;
	if (typeof window.matchMedia === 'function') {
		return window.matchMedia(WIDE_MEDIA_QUERY).matches;
	}
	return window.innerWidth >= 1180;
}

function getWideViewportServerSnapshot(): boolean {
	return true;
}

export function useWorkspaceViewMode(): {
	isWide: boolean;
	viewMode: WorkspaceViewMode;
	setViewMode: (mode: WorkspaceViewMode) => void;
} {
	const isWide = useSyncExternalStore(
		subscribeWideViewport,
		getWideViewportSnapshot,
		getWideViewportServerSnapshot,
	);
	const [preferredMode, setPreferredMode] = useState<WorkspaceViewMode | null>(null);
	const viewMode: WorkspaceViewMode = !isWide
		? (preferredMode === 'preview' ? 'preview' : 'edit')
		: (preferredMode ?? 'split');

	return { isWide, viewMode, setViewMode: setPreferredMode };
}
