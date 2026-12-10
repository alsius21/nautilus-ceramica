import React, { useCallback, useRef, useState } from 'react';
import { Moon, MousePointerClick, Sun } from 'lucide-react';
import type { Locale } from '@/i18n';
import type { SiteSnapshot } from '@/lib/content';
import { getPublicSiteOrigin } from '../../lib/api';
import { Card } from '../../ui/card';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { ViewportIcon } from '../../ui/viewport-icon';
import type { PreviewSyncPayload } from './preview-sync-store';

export type PreviewRouteOption = {
	label: string;
	pathByLocale: Record<Locale, string>;
};

type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

const VIEWPORT_DIMS: Record<PreviewViewport, { label: string; width: number; height: number }> = {
	mobile: { label: 'Mòbil 375', width: 375, height: 700 },
	tablet: { label: 'Tauleta 768', width: 768, height: 840 },
	desktop: { label: 'Escriptori 1440', width: 1440, height: 840 },
};

export function LivePreviewPane({
	snapshot,
	routeOptions,
	locale,
	onChangeLocale,
	blobUrlMap,
	activeField,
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
	const [options, setOptions] = useState<{
		viewport: PreviewViewport;
		routeIdx: number;
		theme: 'light' | 'dark';
		interactive: boolean;
	}>(() => ({
		viewport: 'desktop',
		routeIdx: 0,
		theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
		interactive: true,
	}));
	const [iframeReady, setIframeReady] = useState(false);
	const [stageWidth, setStageWidth] = useState(640);
	const { viewport, routeIdx, theme, interactive } = options;

	const onSelectRef = useRef(onSelectField);
	onSelectRef.current = onSelectField;

	const safeIdx = Math.min(routeIdx, Math.max(0, routeOptions.length - 1));
	const activeOption = routeOptions[safeIdx];
	const pathname = activeOption?.pathByLocale[locale] ?? '/';

	const stageRef = useCallback((el: HTMLDivElement | null) => {
		if (!el) return;
		const update = () => {
			if (el.clientWidth > 0) setStageWidth(el.clientWidth);
		};
		update();
		const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
		observer?.observe(el);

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

		return () => {
			observer?.disconnect();
			window.removeEventListener('message', onMessage);
		};
	}, []);

	const iframeRef = useCallback(
		(node: HTMLIFrameElement | null) => {
			if (!node || !iframeReady) return;
			const win = node.contentWindow;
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
		},
		[iframeReady, snapshot, pathname, theme, interactive, activeField, blobUrlMap],
	);

	const dims = VIEWPORT_DIMS[viewport];
	const scale = Math.min(1, Math.max(0.2, (stageWidth - 16) / dims.width));
	const scaledW = Math.round(dims.width * scale);
	const scaledH = Math.round(dims.height * scale);

	return (
		<Card className="preview-pane min-w-0 p-3.5 space-y-3" aria-label="Previsualització real de la pàgina">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<SegmentedControl aria-label="Mida de pantalla">
					{(Object.keys(VIEWPORT_DIMS) as PreviewViewport[]).map((vp) => (
						<SegmentedOption key={vp} active={viewport === vp} onClick={() => setOptions((curr) => ({ ...curr, viewport: vp }))}>
							<ViewportIcon vp={vp} />
							{VIEWPORT_DIMS[vp].label}
						</SegmentedOption>
					))}
				</SegmentedControl>

				<SegmentedControl aria-label="Idioma de previsualització">
					{(['ca', 'es', 'en'] as const).map((code) => (
						<SegmentedOption key={code} active={locale === code} onClick={() => onChangeLocale(code)}>
							{code.toUpperCase()}
						</SegmentedOption>
					))}
				</SegmentedControl>

				{routeOptions.length > 1 && (
					<SegmentedControl aria-label="Vista">
						{routeOptions.map((opt, idx) => (
							<SegmentedOption key={opt.label} active={safeIdx === idx} onClick={() => setOptions((curr) => ({ ...curr, routeIdx: idx }))}>
								{opt.label}
							</SegmentedOption>
						))}
					</SegmentedControl>
				)}

				<SegmentedControl aria-label="Opcions de previsualització">
					<SegmentedOption
						active={theme === 'dark'}
						onClick={() => setOptions((curr) => ({ ...curr, theme: curr.theme === 'dark' ? 'light' : 'dark' }))}
					>
						{theme === 'dark' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
						{theme === 'dark' ? 'Fosc' : 'Clar'}
					</SegmentedOption>
					<SegmentedOption active={interactive} onClick={() => setOptions((curr) => ({ ...curr, interactive: !curr.interactive }))}>
						<MousePointerClick aria-hidden="true" />
						Edició visual
					</SegmentedOption>
				</SegmentedControl>
			</div>

			<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/75 px-3 py-1.5 text-xs">
				<code className="font-mono text-foreground">{pathname}</code>
				<span className="text-muted-foreground">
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
		</Card>
	);
}
