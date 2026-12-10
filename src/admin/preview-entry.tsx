import React from 'react';
import { createRoot } from 'react-dom/client';
import '@/base.css';
import '@/studio.css';
import './shared/preview/preview-overlay.css';
import { PreviewShell } from './shared/preview/preview-shell';

const mount = document.getElementById('preview-root');
if (mount) {
	createRoot(mount).render(<PreviewShell />);
}
