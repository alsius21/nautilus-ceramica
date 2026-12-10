import { defaultSnapshot, type ContentLifecycleStatus, type FeaturedSlot, type SiteSnapshot } from '@/lib/content';
import { getActiveTheme, subscribeToTheme, themeChangeEvent } from '@/theme';

export type PreviewWorkMeta = {
	status: ContentLifecycleStatus;
	showInGallery: boolean;
	shopAvailable: boolean;
	featuredSlot?: FeaturedSlot;
};

export type PreviewExhibitionMeta = {
	status: ContentLifecycleStatus;
};

export type PreviewSyncPayload = {
	type: 'NAUTILUS_PREVIEW_SYNC';
	snapshot: SiteSnapshot;
	pathname: string;
	theme: 'light' | 'dark';
	interactive: boolean;
	activeField?: string | null;
	blobUrlMap?: Record<string, string>;
	publicSiteOrigin?: string;
	mode?: 'preview' | 'studio';
	editMode?: boolean;
	reorderMode?: boolean;
	showHidden?: boolean;
	selectedEntityId?: string | null;
	workMeta?: Record<string, PreviewWorkMeta>;
	exhibitionMeta?: Record<string, PreviewExhibitionMeta>;
	isNewEntity?: boolean;
	hasZeroRealPhotos?: boolean;
};

export type SyncState = Omit<PreviewSyncPayload, 'type'>;

export function postParent(payload: Record<string, unknown>) {
	window.parent?.postMessage(payload, window.location.origin);
}

export const previewSyncStore = (() => {
	let currentSync: SyncState | null = null;
	let pendingSync: SyncState | null = null;
	let editingField: string | null = null;
	let unsubscribeTheme: (() => void) | null = null;
	const listeners = new Set<() => void>();

	const notify = () => {
		for (const listener of listeners) listener();
	};

	const applyDocumentFlags = (next: SyncState) => {
		const root = document.documentElement;
		if (root.dataset.theme !== next.theme) {
			root.dataset.theme = next.theme;
			window.dispatchEvent(new Event(themeChangeEvent));
		}
		if (next.mode === 'studio') {
			root.dataset.studioMode = 'true';
			if (next.isNewEntity) root.dataset.studioNewEntity = 'true';
			else delete root.dataset.studioNewEntity;
		} else {
			delete root.dataset.studioMode;
			delete root.dataset.studioNewEntity;
		}
	};

	const onMessage = (event: MessageEvent<unknown>) => {
		if (event.origin !== window.location.origin) return;
		const data = event.data as PreviewSyncPayload | null;
		if (!data || data.type !== 'NAUTILUS_PREVIEW_SYNC') return;
		const next: SyncState = {
			snapshot: data.snapshot ?? defaultSnapshot,
			pathname: data.pathname || '/',
			theme: data.theme === 'dark' ? 'dark' : 'light',
			interactive: Boolean(data.interactive),
			activeField: data.activeField ?? null,
			blobUrlMap: data.blobUrlMap ?? {},
			publicSiteOrigin: data.publicSiteOrigin ?? 'https://nautilusceramica.com',
			mode: data.mode ?? 'preview',
			editMode: Boolean(data.editMode),
			reorderMode: Boolean(data.reorderMode),
			showHidden: Boolean(data.showHidden),
			selectedEntityId: data.selectedEntityId ?? null,
			workMeta: data.workMeta,
			exhibitionMeta: data.exhibitionMeta,
			isNewEntity: Boolean(data.isNewEntity),
			hasZeroRealPhotos: Boolean(data.hasZeroRealPhotos),
		};

		applyDocumentFlags(next);

		if (
			editingField !== null &&
			currentSync &&
			currentSync.pathname === next.pathname &&
			currentSync.theme === next.theme &&
			currentSync.mode === next.mode &&
			currentSync.editMode === next.editMode &&
			currentSync.reorderMode === next.reorderMode &&
			currentSync.isNewEntity === next.isNewEntity
		) {
			pendingSync = next;
			return;
		}
		pendingSync = null;
		currentSync = next;
		notify();
	};

	return {
		subscribe(listener: () => void) {
			if (listeners.size === 0) {
				window.addEventListener('message', onMessage);
				unsubscribeTheme = subscribeToTheme(() => {
					if (!currentSync || currentSync.mode !== 'studio') return;
					const active = getActiveTheme();
					if (active !== currentSync.theme) {
						postParent({ type: 'NAUTILUS_STUDIO_THEME_CHANGE', theme: active });
					}
				});
				postParent({ type: 'NAUTILUS_PREVIEW_READY' });
			}
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
				if (listeners.size === 0) {
					window.removeEventListener('message', onMessage);
					unsubscribeTheme?.();
					unsubscribeTheme = null;
				}
			};
		},
		getSnapshot: () => currentSync,
		setEditingField(field: string | null) {
			editingField = field;
		},
		flushPending() {
			editingField = null;
			if (!pendingSync) return;
			currentSync = pendingSync;
			pendingSync = null;
			notify();
		},
	};
})();
