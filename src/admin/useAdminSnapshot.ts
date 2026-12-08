import { useEffect, useMemo, useState } from 'react';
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

export function useWorkspaceViewMode(): {
	isWide: boolean;
	viewMode: WorkspaceViewMode;
	setViewMode: (mode: WorkspaceViewMode) => void;
} {
	const [isWide, setIsWide] = useState(() =>
		typeof window !== 'undefined' ? window.innerWidth >= 1180 : true,
	);
	const [viewMode, setViewMode] = useState<WorkspaceViewMode>(() =>
		typeof window !== 'undefined' && window.innerWidth < 1180 ? 'edit' : 'split',
	);

	useEffect(() => {
		const onResize = () => {
			const wide = window.innerWidth >= 1180;
			setIsWide(wide);
			setViewMode((curr) => (!wide && curr === 'split' ? 'edit' : curr));
		};
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	}, []);

	return { isWide, viewMode, setViewMode };
}
