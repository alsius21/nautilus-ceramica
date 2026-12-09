import React from 'react';
import { ExternalLink, Eye, LogOut, Maximize2, Moon, Smartphone, Sun, Tablet, X } from 'lucide-react';
import { t, type Locale } from '@/i18n';
import { getSlug, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { Button, buttonVariants } from '../../ui/button';
import { Card } from '../../ui/card';
import { NativeSelect } from '../../ui/native-select';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { cn } from '../../ui/utils';
import { pagePathForSection, VIEWPORT_DIMS } from './studio-helpers';
import type { PreviewViewport, StudioUiAction } from './studio-reducer';

function ViewportIcon({ vp }: { vp: PreviewViewport }) {
	if (vp === 'mobile') return <Smartphone aria-hidden="true" />;
	if (vp === 'tablet') return <Tablet aria-hidden="true" />;
	return <Maximize2 aria-hidden="true" />;
}

export function StudioExtraToolbar({
	activePath,
	studioHint,
	theme,
	onToggleTheme,
	publicSiteOrigin,
	canLogout,
	onLogout,
	locale,
	activeRoute,
	activeWork,
	isCollectionRoute,
	showHidden,
	viewport,
	dispatch,
	onNavigatePath,
	onSwitchLocale,
}: {
	activePath: string;
	studioHint: string;
	theme: 'light' | 'dark';
	onToggleTheme: () => void;
	publicSiteOrigin: string;
	canLogout: boolean;
	onLogout: () => Promise<void>;
	locale: Locale;
	activeRoute: Route;
	activeWork: WorkContent | null;
	isCollectionRoute: boolean;
	showHidden: boolean;
	viewport: PreviewViewport;
	dispatch: React.Dispatch<StudioUiAction>;
	onNavigatePath: (path: string) => void;
	onSwitchLocale: (next: Locale) => void;
}) {
	return (
		<Card
			id="studio-extra-toolbar"
			role="region"
			aria-label="Configuració i eines extres"
			className="pointer-events-auto w-full max-w-4xl border-border bg-card/95 p-4 shadow-2xl backdrop-blur-md space-y-3"
		>
			<div className="flex items-start justify-between gap-3 border-b border-border pb-2.5">
				<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground min-w-0">
					<code className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-foreground">
						{activePath}
					</code>
					<span>{studioHint}</span>
				</div>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label="Tancar configuració"
					onClick={() => dispatch({ type: 'CLOSE_TOOLS' })}
				>
					<X className="size-4" aria-hidden="true" />
				</Button>
			</div>

			<div className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 text-xs">
				<span className="font-semibold text-muted-foreground">Pàgines</span>
				<nav className="flex flex-wrap items-center gap-2" aria-label="Pàgines del web">
					<SegmentedControl>
						{(
							[
								['home', 'Portada'],
								['gallery', 'Galeria'],
								['shop', 'Botiga'],
								['exhibitions', 'Exposicions'],
								['about', 'Sobre'],
							] as const
						).map(([kind, label]) => {
							const active =
								activeRoute.kind === kind ||
								(kind === 'gallery' && activeRoute.kind === 'work') ||
								(kind === 'shop' && activeRoute.kind === 'shopWork') ||
								(kind === 'exhibitions' && activeRoute.kind === 'exhibition');
							return (
								<SegmentedOption
									key={kind}
									active={active}
									onClick={() => {
										dispatch({ type: 'NAVIGATE_SECTION' });
										onNavigatePath(pagePathForSection(kind, locale));
									}}
								>
									{label}
								</SegmentedOption>
							);
						})}
					</SegmentedControl>

					<NativeSelect
						size="sm"
						containerClassName="w-36"
						aria-label="Pàgines legals"
						value={activeRoute.kind === 'legal' || activeRoute.kind === 'cookies' ? activeRoute.kind : ''}
						onChange={(e) => {
							const val = e.target.value;
							if (val === 'legal' || val === 'cookies') {
								dispatch({ type: 'NAVIGATE_SECTION' });
								onNavigatePath(pagePathForSection(val, locale));
							}
						}}
					>
						<option value="">Legals…</option>
						<option value="legal">Avís legal</option>
						<option value="cookies">Política de cookies</option>
					</NativeSelect>
				</nav>

				<span className="font-semibold text-muted-foreground">Idioma</span>
				<div>
					<SegmentedControl aria-label="Idioma">
						{(['ca', 'es', 'en'] as const).map((code) => (
							<SegmentedOption key={code} active={locale === code} onClick={() => onSwitchLocale(code)}>
								{code.toUpperCase()}
							</SegmentedOption>
						))}
					</SegmentedControl>
				</div>

				<span className="font-semibold text-muted-foreground">Pantalla</span>
				<div>
					<SegmentedControl aria-label="Mida de pantalla">
						{(Object.keys(VIEWPORT_DIMS) as PreviewViewport[]).map((vp) => (
							<SegmentedOption
								key={vp}
								active={viewport === vp}
								onClick={() => dispatch({ type: 'SET_VIEWPORT', viewport: vp })}
							>
								<ViewportIcon vp={vp} />
								{VIEWPORT_DIMS[vp].label}
							</SegmentedOption>
						))}
					</SegmentedControl>
				</div>

				{(isCollectionRoute || (activeWork && activeWork.shop.available)) && (
					<>
						<span className="font-semibold text-muted-foreground">Vista</span>
						<div className="flex flex-wrap items-center gap-2">
							{isCollectionRoute && (
								<Button
									variant={showHidden ? 'secondary' : 'outline'}
									size="sm"
									aria-pressed={showHidden}
									className={showHidden ? 'border-accent bg-accent/15 text-foreground' : ''}
									onClick={() => dispatch({ type: 'TOGGLE_SHOW_HIDDEN' })}
								>
									<Eye className="size-3.5" aria-hidden="true" />
									Mostrar ocultes
								</Button>
							)}
							{activeWork && activeWork.shop.available && (
								<SegmentedControl aria-label="Vista de peça">
									<SegmentedOption
										active={activeRoute.kind === 'work'}
										onClick={() =>
											onNavigatePath(
												localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`),
											)
										}
									>
										Fitxa galeria
									</SegmentedOption>
									<SegmentedOption
										active={activeRoute.kind === 'shopWork'}
										onClick={() =>
											onNavigatePath(
												localeUrl(
													locale,
													`/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(activeWork, locale)}`,
												),
											)
										}
									>
										Fitxa botiga
									</SegmentedOption>
								</SegmentedControl>
							)}
						</div>
					</>
				)}

				<span className="font-semibold text-muted-foreground">Estudi</span>
				<div className="flex flex-wrap items-center gap-1.5">
					<Button variant="ghost" size="sm" onClick={onToggleTheme}>
						{theme === 'dark' ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
						<span>{theme === 'dark' ? 'Clar' : 'Fosc'}</span>
					</Button>
					<a
						href={publicSiteOrigin}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
					>
						<span>Web públic</span>
						<ExternalLink className="size-3 opacity-75" aria-hidden="true" />
						<span className="sr-only"> ↗</span>
					</a>
					{canLogout && (
						<Button variant="ghost" size="sm" onClick={() => void onLogout()}>
							<LogOut className="size-3.5" aria-hidden="true" />
							<span>Tancar sessió</span>
						</Button>
					)}
				</div>
			</div>
		</Card>
	);
}
