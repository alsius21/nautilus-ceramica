import type { ContentLifecycleStatus, FeaturedSlot, SiteSnapshot } from '@/lib/content';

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
