import React from 'react';
import { t, type Locale } from '@/i18n';
import { getSlug, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { applyTemplateToWork, WORK_TEMPLATES, type WorkTemplateId } from '../../studio-templates';

export function StudioTemplateRibbon({
	activeWork,
	activeTemplate,
	activePhotosCount,
	activeRoute,
	locale,
	onChangeTemplate,
	onPatchWork,
	onOpenPhotos,
	onNavigatePath,
}: {
	activeWork: WorkContent;
	activeTemplate: WorkTemplateId;
	activePhotosCount: number;
	activeRoute: Route;
	locale: Locale;
	onChangeTemplate: (template: WorkTemplateId) => void;
	onPatchWork: (updater: (curr: WorkContent) => WorkContent) => void;
	onOpenPhotos: () => void;
	onNavigatePath: (path: string) => void;
}) {
	return (
		<section className="studio-template-ribbon" aria-label="Plantilla de peça">
			<div className="studio-template-head">
				<strong>Plantilla de peça</strong>
				<div className="admin-pills">
					{activeTemplate === 'wide-square' && (
						<>
							<button
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={activeWork.category === 'bowl'}
								onClick={() => onPatchWork((w) => ({ ...w, category: 'bowl' }))}
							>
								Quadrada 1:1 (bol)
							</button>
							<button
								type="button"
								className="pill-btn preview-pill"
								aria-pressed={activeWork.category === 'sculpture'}
								onClick={() => onPatchWork((w) => ({ ...w, category: 'sculpture' }))}
							>
								Panoràmica (escultura)
							</button>
						</>
					)}
					<button type="button" className="btn" onClick={onOpenPhotos}>
						Fotografies ({activePhotosCount})
					</button>
				</div>
			</div>
			<div className="studio-template-grid">
				{WORK_TEMPLATES.map((tmpl) => (
					<button
						key={tmpl.id}
						type="button"
						className="studio-template-card"
						aria-pressed={activeTemplate === tmpl.id}
						onClick={() => {
							onChangeTemplate(tmpl.id);
							onPatchWork((w) => applyTemplateToWork(w, tmpl.id));
							if (tmpl.id === 'shop') {
								onNavigatePath(
									localeUrl(
										locale,
										`/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(activeWork, locale)}`,
									),
								);
							} else if (activeRoute.kind === 'shopWork') {
								onNavigatePath(
									localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`),
								);
							}
						}}
					>
						<span>{tmpl.label}</span>
						<small>{tmpl.summary}</small>
					</button>
				))}
			</div>
		</section>
	);
}
