import { useMemo, useState, useSyncExternalStore } from 'react';
import {
	defaultSnapshot,
	type AboutContent,
	type CookiesContent,
	type HomeContent,
	type LegalContent,
	type SiteSnapshot,
} from '@/lib/content';
import type { Locale } from '@/i18n';
import { useExhibitionsQuery, usePagesQuery, useWorksQuery } from './queries/cms';

export type WorkspaceViewMode = 'split' | 'edit' | 'preview';

export function useAdminSnapshot(): SiteSnapshot {
	const { data: works } = useWorksQuery();
	const { data: exhibitions } = useExhibitionsQuery();
	const { data: pages } = usePagesQuery();

	return useMemo<SiteSnapshot>(() => {
		const publishedWorks = (works ?? []).filter((w) => (w.status ?? 'published') === 'published');
		const publishedExhibitions = (exhibitions ?? []).filter((e) => (e.status ?? 'published') === 'published');

		return {
			...defaultSnapshot,
			works: publishedWorks.length > 0 ? publishedWorks : defaultSnapshot.works,
			exhibitions: publishedExhibitions.length > 0 ? publishedExhibitions : defaultSnapshot.exhibitions,
			about: pages?.about?.content
				? (pages.about.content as Record<Locale, AboutContent>)
				: defaultSnapshot.about,
			legal: pages?.legal?.content
				? (pages.legal.content as Record<Locale, LegalContent>)
				: defaultSnapshot.legal,
			cookies: pages?.cookies?.content
				? (pages.cookies.content as Record<Locale, CookiesContent>)
				: defaultSnapshot.cookies,
			home: pages?.home?.content
				? (pages.home.content as Record<Locale, HomeContent>)
				: defaultSnapshot.home,
			studio: pages?.studio?.content ?? defaultSnapshot.studio,
		};
	}, [works, exhibitions, pages]);
}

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
