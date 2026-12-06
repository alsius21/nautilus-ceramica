import { useEffect, useState } from 'react';
import {
	defaultSnapshot,
	type AboutContent,
	type CookiesContent,
	type HomeContent,
	type LegalContent,
	type SiteSnapshot,
} from '@/lib/content';
import type { Locale } from '@/i18n';
import { listExhibitions, listPages, listWorks } from './api';

export type WorkspaceViewMode = 'split' | 'edit' | 'preview';

export function useAdminSnapshot(): SiteSnapshot {
	const [snapshot, setSnapshot] = useState<SiteSnapshot>(defaultSnapshot);

	useEffect(() => {
		let cancelled = false;
		void Promise.allSettled([
			listWorks('published'),
			listExhibitions('published'),
			listPages(),
		]).then(([worksRes, exRes, pagesRes]) => {
			if (cancelled) return;
			setSnapshot((curr) => ({
				...curr,
				works: worksRes.status === 'fulfilled' && worksRes.value.length > 0 ? worksRes.value : curr.works,
				exhibitions: exRes.status === 'fulfilled' && exRes.value.length > 0 ? exRes.value : curr.exhibitions,
				about:
					pagesRes.status === 'fulfilled' && pagesRes.value.about?.content
						? (pagesRes.value.about.content as Record<Locale, AboutContent>)
						: curr.about,
				legal:
					pagesRes.status === 'fulfilled' && pagesRes.value.legal?.content
						? (pagesRes.value.legal.content as Record<Locale, LegalContent>)
						: curr.legal,
				cookies:
					pagesRes.status === 'fulfilled' && pagesRes.value.cookies?.content
						? (pagesRes.value.cookies.content as Record<Locale, CookiesContent>)
						: curr.cookies,
				home:
					pagesRes.status === 'fulfilled' && pagesRes.value.home?.content
						? (pagesRes.value.home.content as Record<Locale, HomeContent>)
						: curr.home,
				studio:
					pagesRes.status === 'fulfilled' && pagesRes.value.studio?.content
						? pagesRes.value.studio.content
						: curr.studio,
			}));
		});
		return () => {
			cancelled = true;
		};
	}, []);

	return snapshot;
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
