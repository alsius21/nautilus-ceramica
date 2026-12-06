import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import App from '@/App';
import {
	ContentProvider,
	defaultSnapshot,
	type ContentImage,
	type ImageUrlTarget,
	type SiteSnapshot,
} from '@/lib/content';
import { resolveRoute } from '@/routes';
import '@/base.css';
import '@/styles.css';
import '@/studio.css';
import './preview-overlay.css';

export type PreviewSyncPayload = {
	type: 'NAUTILUS_PREVIEW_SYNC';
	snapshot: SiteSnapshot;
	pathname: string;
	theme: 'light' | 'dark';
	interactive: boolean;
	activeField?: string | null;
	blobUrlMap?: Record<string, string>;
	publicSiteOrigin?: string;
};

function RouterSync({ pathname }: { pathname: string }) {
	const location = useLocation();
	const navigate = useNavigate();
	useEffect(() => {
		if (location.pathname !== pathname) {
			navigate(pathname, { replace: true });
		}
	}, [pathname, location.pathname, navigate]);
	return null;
}

function applyInteractiveRegions(
	rootEl: HTMLElement,
	pathname: string,
	snapshot: SiteSnapshot,
	interactive: boolean,
	activeField?: string | null,
) {
	rootEl.querySelectorAll<HTMLElement>('[data-cms-field]').forEach((el) => {
		delete el.dataset.cmsField;
		delete el.dataset.cmsLabel;
		delete el.dataset.cmsActive;
	});
	if (!interactive) return;

	const route = resolveRoute(pathname, snapshot);
	const { locale } = route;

	const tag = (selector: string, field: string, label: string) => {
		const el = rootEl.querySelector<HTMLElement>(selector);
		if (!el) return;
		el.dataset.cmsField = field;
		el.dataset.cmsLabel = label;
		if (activeField && activeField === field) {
			el.dataset.cmsActive = 'true';
		}
	};

	const tagEl = (el: Element | null | undefined, field: string, label: string) => {
		if (!(el instanceof HTMLElement)) return;
		el.dataset.cmsField = field;
		el.dataset.cmsLabel = label;
		if (activeField && activeField === field) {
			el.dataset.cmsActive = 'true';
		}
	};

	switch (route.kind) {
		case 'work':
		case 'shopWork': {
			tag('.studio-piece-intro h1', `title.${locale}`, `Títol (${locale.toUpperCase()})`);
			tag(
				route.kind === 'shopWork' ? '.studio-piece-description' : '.studio-piece-intro > p:not(.studio-kicker):not(.studio-archive-date)',
				`description.${locale}`,
				`Descripció (${locale.toUpperCase()})`,
			);
			tag('.studio-piece-photos', 'photos', 'Fotografies');
			tag('.studio-piece-meta', 'shop', 'Botiga');
			tag('.studio-dimensions', 'dimensions', 'Mides');
			break;
		}
		case 'exhibition': {
			tag('.studio-archive-intro .studio-kicker', `venue.${locale}`, `Lloc (${locale.toUpperCase()})`);
			tag('.studio-archive-intro h1', `title.${locale}`, `Títol (${locale.toUpperCase()})`);
			tag('.studio-archive-intro > p:not(.studio-kicker)', `description.${locale}`, `Descripció (${locale.toUpperCase()})`);
			tag('.studio-archive-photos', 'photos', 'Fotografies');
			break;
		}
		case 'home': {
			tag('.studio-intro .studio-kicker', `eyebrow.${locale}`, 'Subtítol');
			tag('.studio-intro h1', `title.${locale}`, 'Títol portada');
			tag('.studio-intro > p:not(.studio-kicker)', `description.${locale}`, 'Descripció');
			tag('.studio-explore', `exploreCta.${locale}`, 'Botó principal');
			break;
		}
		case 'about':
		case 'legal':
		case 'cookies': {
			tag('.studio-editorial-intro .studio-kicker', `eyebrow.${locale}`, 'Etiqueta');
			tag('.studio-editorial-intro h1', `title.${locale}`, 'Títol');
			tag('.studio-editorial-intro > p:not(.studio-kicker)', `lead.${locale}`, 'Introducció');
			const clauses = rootEl.querySelectorAll('.studio-clauses .studio-clause');
			const clauseStart = route.kind === 'legal' ? 2 : 1;
			clauses.forEach((clause, idx) => {
				const num = clauseStart + idx;
				tagEl(clause.querySelector('h2'), `s${num}.title.${locale}`, `Apartat ${num} · Títol`);
				tagEl(clause.querySelector('p'), `s${num}.body.${locale}`, `Apartat ${num} · Text`);
			});
			tag('.studio-updated', `updated.${locale}`, 'Data');
			break;
		}
		case 'gallery': {
			tag('.studio-archive-intro h1', `galleryTitle.${locale}`, 'Títol Galeria');
			tag('.studio-archive-intro > p', `galleryDescription.${locale}`, 'Descripció Galeria');
			break;
		}
		case 'shop': {
			tag('.studio-shop-head h1', `shopTitle.${locale}`, 'Títol Botiga');
			tag('.studio-shop-head p', `shopDescription.${locale}`, 'Descripció Botiga');
			break;
		}
		case 'exhibitions': {
			tag('.studio-archive-intro .studio-kicker', `exhibitionsEyebrow.${locale}`, 'Etiqueta Exposicions');
			tag('.studio-archive-intro h1', `exhibitionsTitle.${locale}`, 'Títol Exposicions');
			tag('.studio-archive-intro > p:not(.studio-kicker)', `exhibitionsDescription.${locale}`, 'Descripció Exposicions');
			break;
		}
	}
}

function PreviewShell() {
	const [sync, setSync] = useState<Omit<PreviewSyncPayload, 'type'> | null>(null);

	useEffect(() => {
		const onMessage = (event: MessageEvent<unknown>) => {
			if (event.origin !== window.location.origin) return;
			const data = event.data as PreviewSyncPayload | null;
			if (!data || data.type !== 'NAUTILUS_PREVIEW_SYNC') return;
			setSync({
				snapshot: data.snapshot ?? defaultSnapshot,
				pathname: data.pathname || '/',
				theme: data.theme === 'dark' ? 'dark' : 'light',
				interactive: Boolean(data.interactive),
				activeField: data.activeField ?? null,
				blobUrlMap: data.blobUrlMap ?? {},
				publicSiteOrigin: data.publicSiteOrigin ?? 'https://nautilusceramica.com',
			});
		};
		window.addEventListener('message', onMessage);
		window.parent?.postMessage({ type: 'NAUTILUS_PREVIEW_READY' }, window.location.origin);
		return () => window.removeEventListener('message', onMessage);
	}, []);

	useEffect(() => {
		if (!sync) return;
		document.documentElement.dataset.theme = sync.theme;
	}, [sync]);

	if (!sync) {
		return <main className="studio-page" aria-busy="true" />;
	}

	return <PreviewDocument sync={sync} />;
}

function PreviewDocument({ sync }: { sync: Omit<PreviewSyncPayload, 'type'> }) {
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!rootRef.current) return;
		const id = window.requestAnimationFrame(() => {
			if (rootRef.current) {
				applyInteractiveRegions(
					rootRef.current,
					sync.pathname,
					sync.snapshot,
					sync.interactive,
					sync.activeField,
				);
			}
		});
		return () => window.cancelAnimationFrame(id);
	}, [sync]);

	const resolveImageUrl = useCallback(
		(image: ContentImage, target: ImageUrlTarget): string | undefined => {
			const blobUrl = sync.blobUrlMap?.[image.file];
			if (blobUrl) return blobUrl;
			if (image.source === 'r2') {
				if (target.kind === 'variant') return `/api/admin/media/${target.variant.r2Key}`;
				if (target.kind === 'small' && image.smallR2Key) return `/api/admin/media/${image.smallR2Key}`;
				if (image.r2Key) return `/api/admin/media/${image.r2Key}`;
			}
			const origin = (sync.publicSiteOrigin ?? 'https://nautilusceramica.com').replace(/\/+$/, '');
			if (target.kind === 'small' && image.smallWidth) {
				return `${origin}/images/${image.file}-${image.smallWidth}.webp`;
			}
			return `${origin}/images/${image.file}.webp`;
		},
		[sync.blobUrlMap, sync.publicSiteOrigin],
	);

	const initialEntries = useMemo(() => [sync.pathname], []);

	const handleCaptureClick = (event: React.MouseEvent<HTMLDivElement>) => {
		const rawTarget = event.target as HTMLElement | null;
		const anchor = rawTarget?.closest('a');
		if (anchor) {
			event.preventDefault();
		}
		if (!sync.interactive) return;
		const region = rawTarget?.closest<HTMLElement>('[data-cms-field]');
		if (region?.dataset.cmsField) {
			event.preventDefault();
			event.stopPropagation();
			window.parent?.postMessage(
				{ type: 'NAUTILUS_PREVIEW_SELECT_FIELD', field: region.dataset.cmsField },
				window.location.origin,
			);
		}
	};

	return (
		<div ref={rootRef} onClickCapture={handleCaptureClick}>
			<ContentProvider snapshot={sync.snapshot} resolveImageUrl={resolveImageUrl}>
				<MemoryRouter initialEntries={initialEntries}>
					<RouterSync pathname={sync.pathname} />
					<App />
				</MemoryRouter>
			</ContentProvider>
		</div>
	);
}

const mount = document.getElementById('preview-root');
if (mount) {
	createRoot(mount).render(<PreviewShell />);
}
