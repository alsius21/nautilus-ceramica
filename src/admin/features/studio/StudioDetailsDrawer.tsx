import React from 'react';
import { t, type Locale } from '@/i18n';
import type { ExhibitionContent, WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import type { EditablePhoto } from '../../ImageManager';
import { RevisionHistory } from '../../RevisionList';
import type { SeoAuditReport } from '../../seo-rules';
import { SeoAuditPanel } from '../../SeoAuditPanel';
import { SpellcheckField } from '../../SpellcheckField';
import { NEW_WORK_TEMP_ID } from '../../studio-templates';
import { AdminDialog } from '../../ui/AdminDialog';
import type { EditablePageKey } from './studio-helpers';

export function StudioDetailsDrawer({
	open,
	onClose,
	locale,
	activeRoute,
	activeWork,
	activeExhibition,
	isNewExhibition,
	activePageKey,
	activePhotos,
	seoReport,
	onPatchWork,
	onPatchExhibition,
	onNavigatePath,
	onRevertedWork,
	onRevertedExhibition,
	onRevertedPage,
}: {
	open: boolean;
	onClose: () => void;
	locale: Locale;
	activeRoute: Route;
	activeWork: WorkContent | null;
	activeExhibition: ExhibitionContent | null;
	isNewExhibition: boolean;
	activePageKey: EditablePageKey | null;
	activePhotos: EditablePhoto[];
	seoReport: SeoAuditReport | null;
	onPatchWork: (updater: (curr: WorkContent) => WorkContent) => void;
	onPatchExhibition: (updater: (curr: ExhibitionContent) => ExhibitionContent) => void;
	onNavigatePath: (path: string) => void;
	onRevertedWork: (workId: string) => Promise<void>;
	onRevertedExhibition: (slug: string) => Promise<void>;
	onRevertedPage: (key: EditablePageKey) => Promise<void>;
}) {
	return (
		<AdminDialog
			open={open}
			onClose={onClose}
			ariaLabel="Detalls, traduccions i SEO"
			variant="drawer"
		>
			<aside className="studio-drawer-panel">
				<div className="admin-toolbar" style={{ marginBottom: 0 }}>
					<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Detalls i SEO</h2>
					<button type="button" className="btn btn-quiet" onClick={onClose}>Tancar ×</button>
				</div>

				{activeWork && (
					<div className="admin-card stack-md">
						<label className="check-row">
							<input
								type="checkbox"
								checked={activeWork.showInGallery !== false}
								onChange={(e) => onPatchWork((w) => ({ ...w, showInGallery: e.target.checked }))}
							/>
							<span>Mostrar a la Galeria</span>
						</label>
						<div className="grid-2">
							{(['ca', 'es', 'en'] as const).map((code) => (
								<label className="field" key={code}>
									<span className="field-label">Slug ({code.toUpperCase()})</span>
									<input
										spellCheck={false}
										value={activeWork.slugs[code]}
										onChange={(e) => {
											const val = e.target.value;
											onPatchWork((w) => ({ ...w, slugs: { ...w.slugs, [code]: val } }));
											if (locale === code && val.trim()) {
												const prefix =
													activeRoute.kind === 'shopWork'
														? `/${t(code, 'shop.path')}/${t(code, 'shop.article.path')}`
														: `/${t(code, 'gallery.path')}`;
												onNavigatePath(localeUrl(code, `${prefix}/${val.trim()}`));
											}
										}}
									/>
								</label>
							))}
						</div>
						<SpellcheckField
							label={`Meta descripció SEO (${locale.toUpperCase()})`}
							locale={locale}
							multiline
							value={activeWork.meta[locale]}
							onChange={(val) =>
								onPatchWork((w) => ({ ...w, meta: { ...w.meta, [locale]: val } }))
							}
						/>
					</div>
				)}

				{activeExhibition && (
					<div className="admin-card stack-md">
						<label className="field">
							<span className="field-label">Slug exposició</span>
							<input
								spellCheck={false}
								disabled={!isNewExhibition}
								value={activeExhibition.slug}
								onChange={(e) => {
									const val = e.target.value;
									onPatchExhibition((ex) => ({ ...ex, slug: val }));
									if (val.trim()) {
										onNavigatePath(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${val.trim()}`));
									}
								}}
							/>
						</label>
						<SpellcheckField
							label={`Meta descripció SEO (${locale.toUpperCase()})`}
							locale={locale}
							multiline
							value={activeExhibition.meta[locale]}
							onChange={(val) =>
								onPatchExhibition((ex) => ({ ...ex, meta: { ...ex.meta, [locale]: val } }))
							}
						/>
					</div>
				)}

				{seoReport && (
					<SeoAuditPanel
						report={seoReport}
						previewImageUrl={activePhotos[0]?.previewUrl}
					/>
				)}

				{activeWork && activeWork.id !== NEW_WORK_TEMP_ID && (
					<RevisionHistory
						entityType="work"
						entityId={activeWork.id}
						onReverted={() => onRevertedWork(activeWork.id)}
					/>
				)}
				{activeExhibition && !isNewExhibition && (
					<RevisionHistory
						entityType="exhibition"
						entityId={activeExhibition.slug}
						onReverted={() => onRevertedExhibition(activeExhibition.slug)}
					/>
				)}
				{activePageKey && (
					<RevisionHistory
						entityType="page"
						entityId={activePageKey}
						onReverted={() => onRevertedPage(activePageKey)}
					/>
				)}
			</aside>
		</AdminDialog>
	);
}
