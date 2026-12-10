import React, { useSyncExternalStore } from 'react';
import { PreviewDocument } from './preview-document';
import { previewSyncStore } from './preview-sync-store';

export function PreviewShell() {
	const sync = useSyncExternalStore(
		previewSyncStore.subscribe,
		previewSyncStore.getSnapshot,
		() => null,
	);

	if (!sync) {
		return <main className="studio-page" aria-busy="true" />;
	}

	return <PreviewDocument sync={sync} />;
}
