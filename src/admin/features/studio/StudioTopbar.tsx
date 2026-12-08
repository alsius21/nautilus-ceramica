import React from 'react';
import { t, type Locale } from '@/i18n';
import { getSlug, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { pagePathForSection, VIEWPORT_DIMS, type BackofficeTab, type EditablePageKey } from './studio-helpers';
import type { PreviewViewport, StudioCanvasMode, StudioOverlay, StudioUiAction } from './studio-reducer';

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
		<header className="studio-topbar">
			<div className="studio-topbar-row">
				<div className="admin-brand-group">
					<span className="admin-brand">nautilusceramica</span>
					<span className="admin-badge">Editor visual</span>
				</div>

				<nav className="studio-nav-strip" aria-label="Pàgines del web">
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
							<button
								key={kind}
								type="button"
								className="pill-btn"
								aria-pressed={active}
								onClick={() => {
									dispatch({ type: 'NAVIGATE_SECTION' });
									onNavigatePath(pagePathForSection(kind, locale));
								}}
							>
								{label}
							</button>
						);
					})}
					<select
						aria-label="Pàgines legals"
						className="studio-nav-select"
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
					</select>
				</nav>

				<div className="admin-actions-bar">
					<button type="button" className="btn btn-quiet" onClick={onToggleTheme}>
						{theme === 'dark' ? 'Clar' : 'Fosc'}
					</button>
					<a className="btn" href={publicSiteOrigin} target="_blank" rel="noopener noreferrer">
						Web públic ↗
					</a>
					<button type="button" className="btn" onClick={() => onOpenBackoffice('works')}>
						Backoffice
						{failedEmails > 0 && <span className="admin-count-pill">{failedEmails}</span>}
					</button>
					{canLogout && (
						<button type="button" className="btn" onClick={() => void onLogout()}>
							Tancar sessió
						</button>
					)}
				</div>
			</div>

			<div className="studio-topbar-row">
				<div className="studio-controls-group">
					<button
						type="button"
						className={`pill-btn ${editMode ? 'btn-primary' : ''}`}
						aria-pressed={editMode}
						onClick={() => dispatch({ type: 'TOGGLE_EDIT' })}
					>
						{editMode ? 'Editant' : 'Editar'}
					</button>

					{isCollectionRoute && (
						<>
							<button
								type="button"
								className="pill-btn"
								aria-pressed={reorderMode}
								onClick={() => dispatch({ type: 'TOGGLE_REORDER' })}
							>
								Mode reordenar
							</button>
							<button
								type="button"
								className="pill-btn"
								aria-pressed={showHidden}
								onClick={() => dispatch({ type: 'TOGGLE_SHOW_HIDDEN' })}
							>
								Mostrar ocultes
							</button>
							<button
								type="button"
								className="btn"
								onClick={() =>
									onAddEntity(
										activeRoute.kind === 'exhibitions' ? 'exhibition' : 'work',
										activeRoute.kind,
									)
								}
							>
								{activeRoute.kind === 'exhibitions' ? '+ Afegir exposició' : '+ Afegir obra'}
							</button>
						</>
					)}

					{activeWork && activeWork.shop.available && (
						<div className="admin-pills" role="group" aria-label="Vista de peça">
							<button
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={activeRoute.kind === 'work'}
								onClick={() =>
									onNavigatePath(localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`))
								}
							>
								Fitxa galeria
							</button>
							<button
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={activeRoute.kind === 'shopWork'}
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
							</button>
						</div>
					)}
				</div>

				<div className="studio-publish-group">
					<div className="admin-pills" role="group" aria-label="Idioma">
						{(['ca', 'es', 'en'] as const).map((code) => (
							<button
								key={code}
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={locale === code}
								onClick={() => onSwitchLocale(code)}
							>
								{code.toUpperCase()}
							</button>
						))}
					</div>

					<div className="admin-pills" role="group" aria-label="Mida de pantalla">
						{(Object.keys(VIEWPORT_DIMS) as PreviewViewport[]).map((vp) => (
							<button
								key={vp}
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={viewport === vp}
								onClick={() => dispatch({ type: 'SET_VIEWPORT', viewport: vp })}
							>
								{VIEWPORT_DIMS[vp].label}
							</button>
						))}
					</div>

					{(editMode || activeHasDirtyOrDraft) && !isCollectionRoute && (
						<>
							{activePageKey && hasServerPageDraft && (
								<button
									type="button"
									className="btn btn-quiet"
									disabled={saving}
									onClick={onDiscardDraft}
								>
									Descartar esborrany
								</button>
							)}
							<button
								type="button"
								className="btn"
								disabled={saving}
								onClick={() => onSaveOrPublish('draft')}
							>
								Desar esborrany
							</button>
							<button
								type="button"
								className="btn btn-primary"
								disabled={saving}
								onClick={() => onSaveOrPublish('published')}
							>
								{saving ? 'Desant…' : 'Publicar'}
							</button>
						</>
					)}

					<button
						type="button"
						className="btn"
						aria-expanded={detailsOpen}
						onClick={() => dispatch({ type: 'TOGGLE_DETAILS' })}
					>
						Detalls i SEO
					</button>
				</div>
			</div>
		</header>
	);
}
