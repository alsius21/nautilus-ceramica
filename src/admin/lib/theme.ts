import { useSyncExternalStore } from 'react';

export type AdminTheme = 'light' | 'dark';

const THEME_KEY = 'nautilus-admin-theme';
const listeners = new Set<() => void>();

function readInitialTheme(): AdminTheme {
	if (typeof window === 'undefined') return 'light';
	try {
		const saved = window.localStorage.getItem(THEME_KEY);
		if (saved === 'light' || saved === 'dark') return saved;
	} catch { /* ignore */ }
	return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let currentTheme: AdminTheme = readInitialTheme();
if (typeof document !== 'undefined') {
	document.documentElement.dataset.theme = currentTheme;
}

function subscribeTheme(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function getThemeSnapshot(): AdminTheme {
	return currentTheme;
}

export function useAdminTheme(): AdminTheme {
	return useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => 'light');
}

export function setAdminTheme(next: AdminTheme): void {
	if (currentTheme === next && typeof document !== 'undefined' && document.documentElement.dataset.theme === next) {
		return;
	}
	currentTheme = next;
	if (typeof document !== 'undefined') {
		document.documentElement.dataset.theme = currentTheme;
	}
	try {
		window.localStorage.setItem(THEME_KEY, currentTheme);
	} catch { /* ignore */ }
	for (const listener of listeners) listener();
}

export function toggleAdminTheme(): void {
	setAdminTheme(currentTheme === 'dark' ? 'light' : 'dark');
}
