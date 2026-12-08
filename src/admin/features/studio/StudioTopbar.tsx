import React from 'react';
import {
	ArrowUpDown,
	ExternalLink,
	Eye,
	LayoutDashboard,
	LogOut,
	Monitor,
	Moon,
	PanelRight,
	Pencil,
	Plus,
	Smartphone,
	Sun,
	Tablet,
	Undo2,
} from 'lucide-react';
import { t, type Locale } from '@/i18n';
import { getSlug, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { NativeSelect } from '../../ui/native-select';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { Separator } from '../../ui/separator';
import { pagePathForSection, VIEWPORT_DIMS, type BackofficeTab, type EditablePageKey } from './studio-helpers';
import type { PreviewViewport, StudioCanvasMode, StudioOverlay, StudioUiAction } from './studio-reducer';

function ViewportIcon({ vp }: { vp: PreviewViewport }) {
	if (vp === 'mobile') return <Smartphone aria-hidden="true" />;
	if (vp === 'tablet') return <Tablet aria-hidden="true" />;
	return <Monitor aria-hidden="true" />;
}

export function StudioTopbar({
	theme,
	onToggleTheme,
	publicSiteOrigin,
	failedEmails,
	canLogout,
	onOpenBackoffice,
	onLogout,
	locale,
	activeRoute,
	activeWork,
	isCollectionRoute,
	activePageKey,
	hasServerPageDraft,
	activeHasDirtyOrDraft,
	saving,
	canvasMode,
	showHidden,
	viewport,
	overlay,
	dispatch,
	onNavigatePath,
	onSwitchLocale,
	onAddEntity,
	onDiscardDraft,
	onSaveOrPublish,
}: {
	theme: 'light' | 'dark';
	onToggleTheme: () => void;
	publicSiteOrigin: string;
	failedEmails: number;
	canLogout: boolean;
	onOpenBackoffice: (tab?: BackofficeTab) => void;
	onLogout: () => Promise<void>;
	locale: Locale;
	activeRoute: Route;
	activeWork: WorkContent | null;
	isCollectionRoute: boolean;
	activePageKey: EditablePageKey | null;
	hasServerPageDraft: boolean;
	activeHasDirtyOrDraft: boolean;
	saving: boolean;
	canvasMode: StudioCanvasMode;
	showHidden: boolean;
	viewport: PreviewViewport;
	overlay: StudioOverlay;
	dispatch: React.Dispatch<StudioUiAction>;
	onNavigatePath: (path: string) => void;
	onSwitchLocale: (next: Locale) => void;
	onAddEntity: (entityType: 'work' | 'exhibition', fromRoute?: string) => void;
	onDiscardDraft: () => void;
	onSaveOrPublish: (status: 'draft' | 'published') => void;
}) {
	const editMode = canvasMode !== 'browse';
	const reorderMode = canvasMode === 'reorder';
	const detailsOpen = overlay.kind === 'details';

	return (
		<header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
			<div className="mx-auto flex max-w-[96rem] flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-6">
				<div className="flex items-center gap-2.5">
					<span className="font-display text-xl tracking-tight text-foreground">nautilusceramica</span>
					<Badge variant="outline" className="text-[10px] uppercase tracking-wider">Editor visual</Badge>
				</div>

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

				<div className="flex flex-wrap items-center gap-1.5">
					<Button variant="ghost" size="sm" onClick={onToggleTheme}>
						{theme === 'dark' ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
						<span>{theme === 'dark' ? 'Clar' : 'Fosc'}</span>
					</Button>
					<a
						href={publicSiteOrigin}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
					>
						<span>Web públic</span>
						<ExternalLink className="size-3 opacity-75" aria-hidden="true" />
						<span className="sr-only"> ↗</span>
					</a>
					<Button variant="outline" size="sm" onClick={() => onOpenBackoffice('works')}>
						<LayoutDashboard className="size-3.5" aria-hidden="true" />
						<span>Backoffice</span>
						{failedEmails > 0 && <Badge variant="failed" className="px-1.5 py-0 text-[10px] tabular-nums">{failedEmails}</Badge>}
					</Button>
					{canLogout && (
						<Button variant="ghost" size="sm" onClick={() => void onLogout()}>
							<LogOut className="size-3.5" aria-hidden="true" />
							<span>Tancar sessió</span>
						</Button>
					)}
				</div>
			</div>

			<div className="border-t border-border bg-background/85">
				<div className="mx-auto flex max-w-[96rem] flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
					<div className="flex flex-wrap items-center gap-2">
						<Button
							variant={editMode ? 'default' : 'outline'}
							size="sm"
							aria-pressed={editMode}
							onClick={() => dispatch({ type: 'TOGGLE_EDIT' })}
						>
							<Pencil className="size-3.5" aria-hidden="true" />
							{editMode ? 'Editant' : 'Editar'}
						</Button>

						{isCollectionRoute && (
							<>
								<Separator orientation="vertical" className="hidden sm:block" />
								<Button
									variant={reorderMode ? 'secondary' : 'outline'}
									size="sm"
									aria-pressed={reorderMode}
									className={reorderMode ? 'border-accent bg-accent/15 text-foreground' : ''}
									onClick={() => dispatch({ type: 'TOGGLE_REORDER' })}
								>
									<ArrowUpDown className="size-3.5" aria-hidden="true" />
									Mode reordenar
								</Button>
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
								<Button
									variant="outline"
									size="sm"
									onClick={() =>
										onAddEntity(
											activeRoute.kind === 'exhibitions' ? 'exhibition' : 'work',
											activeRoute.kind,
										)
									}
								>
									<Plus className="size-3.5" aria-hidden="true" />
									<span className="sr-only">+ </span>
									{activeRoute.kind === 'exhibitions' ? 'Afegir exposició' : 'Afegir obra'}
								</Button>
							</>
						)}

						{activeWork && activeWork.shop.available && (
							<SegmentedControl aria-label="Vista de peça">
								<SegmentedOption
									active={activeRoute.kind === 'work'}
									onClick={() =>
										onNavigatePath(localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`))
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

					<div className="flex flex-wrap items-center gap-2">
						<SegmentedControl aria-label="Idioma">
							{(['ca', 'es', 'en'] as const).map((code) => (
								<SegmentedOption key={code} active={locale === code} onClick={() => onSwitchLocale(code)}>
									{code.toUpperCase()}
								</SegmentedOption>
							))}
						</SegmentedControl>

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

						{(editMode || activeHasDirtyOrDraft) && !isCollectionRoute && (
							<>
								<Separator orientation="vertical" className="hidden sm:block" />
								{activePageKey && hasServerPageDraft && (
									<Button variant="ghost" size="sm" disabled={saving} onClick={onDiscardDraft}>
										<Undo2 className="size-3.5" aria-hidden="true" />
										Descartar esborrany
									</Button>
								)}
								<Button variant="outline" size="sm" disabled={saving} onClick={() => onSaveOrPublish('draft')}>
									Desar esborrany
								</Button>
								<Button variant="default" size="sm" disabled={saving} onClick={() => onSaveOrPublish('published')}>
									{saving ? 'Desant…' : 'Publicar'}
								</Button>
							</>
						)}

						<Button
							variant={detailsOpen ? 'secondary' : 'outline'}
							size="sm"
							aria-expanded={detailsOpen}
							onClick={() => dispatch({ type: 'TOGGLE_DETAILS' })}
						>
							<PanelRight className="size-3.5" aria-hidden="true" />
							Detalls i SEO
						</Button>
					</div>
				</div>
			</div>
		</header>
	);
}
