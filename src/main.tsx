import React, { startTransition, useSyncExternalStore } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { Router, UNSAFE_createBrowserHistory } from 'react-router';
import { ContentProvider, readHydratedSnapshot } from '@/lib/content';
import App from './App';
import { syncDocumentMeta } from './seo';
import './base.css';
import './studio.css';

const root = document.getElementById('root')!;
const snapshot = readHydratedSnapshot();
const history = UNSAFE_createBrowserHistory({ v5Compat: true });

let routerState = { action: history.action, location: history.location };
const listeners = new Set<() => void>();

history.listen((next) => {
	routerState = { action: next.action, location: next.location };
	syncDocumentMeta(next.location.pathname, snapshot);
	startTransition(() => {
		for (const listener of listeners) listener();
	});
});

function subscribeRouter(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function getRouterSnapshot() {
	return routerState;
}

function ClientRouter() {
	const state = useSyncExternalStore(subscribeRouter, getRouterSnapshot, getRouterSnapshot);
	return (
		<Router location={state.location} navigationType={state.action} navigator={history}>
			<App />
		</Router>
	);
}

if (!root.hasChildNodes()) {
	syncDocumentMeta(history.location.pathname, snapshot);
}

const app = (
	<ContentProvider snapshot={snapshot}>
		<ClientRouter />
	</ContentProvider>
);

// Vite dev serves an empty root; prerendered or SSR pages contain markup.
// Use the matching client API in each mode to avoid hydration mismatches.
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
	window.addEventListener('load', () => {
		navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
	});
}
