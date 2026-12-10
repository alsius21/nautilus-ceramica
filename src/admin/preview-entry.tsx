import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '@/base.css';
import '@/studio.css';
import './shared/preview/preview-overlay.css';
import { PreviewDocument } from './shared/preview/preview-document';
import { previewSyncStore } from './shared/preview/preview-sync-store';

function PreviewShell() {
	const sync = useSyncExternalStore(previewSyncStore.subscribe, previewSyncStore.getSnapshot, () => null);
	return sync ? <PreviewDocument sync={sync} /> : <main className="studio-page" aria-busy="true" />;
}

const mount = document.getElementById('preview-root');
if (mount) createRoot(mount).render(<PreviewShell />);
