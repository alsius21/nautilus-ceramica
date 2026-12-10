import React from 'react';
import { X } from 'lucide-react';
import { t, type Locale } from '@/i18n';
import type { ExhibitionContent, WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import type { EditablePhoto } from '../../shared/media/image-manager';
import { RevisionHistory } from '../../shared/revision-history';
import { SeoAuditPanel } from '../../shared/seo/seo-audit-panel';
import type { SeoAuditReport } from '../../shared/seo/seo-rules';
import { SpellcheckField } from '../../shared/spellcheck/spellcheck-field';
import { NEW_WORK_TEMP_ID } from './studio-templates';
import { AdminDialog } from '../../ui/admin-dialog';
import { Button } from '../../ui/button';
import { Card, CardContent } from '../../ui/card';
import { Checkbox, CheckboxRow } from '../../ui/checkbox';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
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
			<aside className="h-full w-full overflow-y-auto border-l border-border bg-background p-5 space-y-5 shadow-2xl">
				<div className="flex items-center justify-between gap-3">
					<h2 className="font-display text-2xl font-normal m-0 text-foreground">Detalls i SEO</h2>
					<Button variant="ghost" size="sm" onClick={onClose}>
						Tancar
						<X className="size-4" aria-hidden="true" />
					</Button>
				</div>

				{activeWork && (
					<Card>
						<CardContent className="pt-5 space-y-4">
							<CheckboxRow>
								<Checkbox
									checked={activeWork.showInGallery !== false}
									onChange={(e) => onPatchWork((w) => ({ ...w, showInGallery: e.target.checked }))}
								/>
								<span>Mostrar a la Galeria</span>
							</CheckboxRow>
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
								{(['ca', 'es', 'en'] as const).map((code) => (
									<label className="block space-y-1.5" key={code}>
										<Label>Slug ({code.toUpperCase()})</Label>
										<Input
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
						</CardContent>
					</Card>
				)}

				{activeExhibition && (
					<Card>
						<CardContent className="pt-5 space-y-4">
							<label className="block space-y-1.5">
								<Label>Slug exposició</Label>
								<Input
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
						</CardContent>
					</Card>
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
