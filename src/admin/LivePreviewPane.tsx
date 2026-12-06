import React, { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import type { SiteSnapshot } from '@/lib/content';
import { getPublicSiteOrigin } from './api';
import type { PreviewSyncPayload } from './preview-entry';

export type PreviewViewport = 'mobile' | 'tablet' | 'desktop';

export type PreviewRouteOption = {
	label: string;
	pathByLocale: Record<Locale, string>;
};

const VIEWPORT_DIMS: Record<PreviewViewport, { label: string; width: number; height: number }> = {
	mobile: { label: 'Mòbil 375', width: 375, height: 700 },
	tablet: { label: 'Tauleta 768', width: 768, height: 840 },
	desktop: { label: 'Escriptori 1440', width: 1440, height: 900 },
};

export function LivePreviewPane({
	snapshot,
	routeOptions,
	locale,
	onChangeLocale,
	blobUrlMap = {},
	activeField = null,
	onSelectField,
}: {
	snapshot: SiteSnapshot;
	routeOptions: PreviewRouteOption[];
	locale: Locale;
	onChangeLocale: (code: Locale) => void;
	blobUrlMap?: Record<string, string>;
	activeField?: string | null;
	onSelectField?: (fieldKey: string) => void;
}) {
	const [viewport, setViewport] = useState<PreviewViewport>('desktop');
	const [routeIdx, setRouteIdx] = useState(0);
	const [theme, setTheme] = useState<'light' | 'dark'>(() =>
		document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
	);
	const [interactive, setInteractive] = useState(true);
	const [iframeReady, setIframeReady] = useState(false);
	const [stageWidth, setStageWidth] = useState(640);

	const iframeRef = useRef<HTMLIFrameElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const onSelectRef = useRef(onSelectField);
	onSelectRef.current = onSelectField;

	const safeIdx = Math.min(routeIdx, Math.max(0, routeOptions.length - 1));
	const activeOption = routeOptions[safeIdx];
	const pathname = activeOption?.pathByLocale[locale] ?? '/';

	useEffect(() => {
		const el = stageRef.current;
		if (!el || typeof ResizeObserver === 'undefined') return;
		const update = () => {
			if (el.clientWidth > 0) setStageWidth(el.clientWidth);
		};
		update();
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const onMessage = (event: MessageEvent<unknown>) => {
			if (event.origin !== window.location.origin) return;
			const msg = event.data as { type?: string; field?: string } | null;
			if (!msg) return;
			if (msg.type === 'NAUTILUS_PREVIEW_READY') {
				setIframeReady(true);
			} else if (msg.type === 'NAUTILUS_PREVIEW_SELECT_FIELD' && typeof msg.field === 'string') {
				onSelectRef.current?.(msg.field);
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, []);

	useEffect(() => {
		if (!iframeReady) return;
		const win = iframeRef.current?.contentWindow;
		if (!win) return;
		const timer = window.setTimeout(() => {
			const payload: PreviewSyncPayload = {
				type: 'NAUTILUS_PREVIEW_SYNC',
				snapshot,
				pathname,
				theme,
				interactive,
				activeField,
				blobUrlMap,
				publicSiteOrigin: getPublicSiteOrigin(),
			};
			win.postMessage(payload, window.location.origin);
		}, 40);
		return () => window.clearTimeout(timer);
	}, [iframeReady, snapshot, pathname, theme, interactive, activeField, blobUrlMap]);

	const dims = VIEWPORT_DIMS[viewport];
	const scale = Math.min(1, Math.max(0.2, (stageWidth - 16) / dims.width));
	const scaledW = Math.round(dims.width * scale);
	const scaledH = Math.round(dims.height * scale);

	return (
		<section className="admin-card stack-sm preview-pane" aria-label="Previsualització real de la pàgina">
			<div className="preview-toolbar">
				<div className="admin-pills" role="group" aria-label="Mida de pantalla">
					{(Object.keys(VIEWPORT_DIMS) as PreviewViewport[]).map((vp) => (
						<button
							key={vp}
							type="button"
							className="pill-btn preview-pill"
							aria-pressed={viewport === vp}
							onClick={() => setViewport(vp)}
						>
							{VIEWPORT_DIMS[vp].label}
						</button>
					))}
				</div>

				<div className="admin-pills" role="group" aria-label="Idioma de previsualització">
					{(['ca', 'es', 'en'] as const).map((code) => (
						<button
							key={code}
							type="button"
							className="pill-btn preview-pill"
							aria-pressed={locale === code}
							onClick={() => onChangeLocale(code)}
						>
							{code.toUpperCase()}
						</button>
					))}
				</div>

				{routeOptions.length > 1 && (
					<div className="admin-pills" role="group" aria-label="Vista">
						{routeOptions.map((opt, idx) => (
							<button
								key={opt.label}
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={safeIdx === idx}
								onClick={() => setRouteIdx(idx)}
							>
								{opt.label}
							</button>
						))}
					</div>
				)}

				<div className="admin-pills">
					<button
						type="button"
						className="pill-btn preview-pill"
						aria-pressed={theme === 'dark'}
						onClick={() => setTheme((curr) => (curr === 'dark' ? 'light' : 'dark'))}
					>
						{theme === 'dark' ? 'Fosc' : 'Clar'}
					</button>
					<button
						type="button"
						className="pill-btn preview-pill"
						aria-pressed={interactive}
						onClick={() => setInteractive((curr) => !curr)}
					>
						Edició visual
					</button>
				</div>
			</div>

			<div className="preview-url-bar">
				<code>{pathname}</code>
				<span className="field-hint">
					{interactive ? 'Clica un text o foto per anar al seu camp' : 'Només lectura'}
				</span>
			</div>

			<div className="preview-stage" ref={stageRef}>
				<div className="preview-frame-wrap" style={{ width: scaledW, height: scaledH }}>
					<iframe
						ref={iframeRef}
						src="/preview.html"
						title="Previsualització real de la pàgina"
						className="preview-iframe"
						onLoad={() => setIframeReady(true)}
						style={{
							width: dims.width,
							height: dims.height,
							transform: `scale(${scale})`,
						}}
					/>
				</div>
			</div>
		</section>
	);
}
