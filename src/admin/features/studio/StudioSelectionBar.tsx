import React from 'react';
import { t, type Locale } from '@/i18n';
import { getSlug, type ContentLifecycleStatus, type ExhibitionContent, type FeaturedSlot, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';

export function StudioSelectionBar({
	selectedWork,
	selectedExhibition,
	locale,
	activeRoute,
	onOpenEntity,
	onToggleWorkStatus,
	onToggleWorkShop,
	onChangeWorkFeatured,
	onToggleExhibitionStatus,
	onClose,
}: {
	selectedWork: WorkContent | null;
	selectedExhibition: ExhibitionContent | null;
	locale: Locale;
	activeRoute: Route;
	onOpenEntity: (path: string) => void;
	onToggleWorkStatus: (work: WorkContent, nextStatus: ContentLifecycleStatus) => Promise<void>;
	onToggleWorkShop: (work: WorkContent) => Promise<void>;
	onChangeWorkFeatured: (work: WorkContent, slot: FeaturedSlot | undefined) => Promise<void>;
	onToggleExhibitionStatus: (exhibition: ExhibitionContent, nextStatus: ContentLifecycleStatus) => Promise<void>;
	onClose: () => void;
}) {
	if (!selectedWork && !selectedExhibition) return null;

	const currentStatus = selectedWork
		? (selectedWork.status ?? 'published')
		: (selectedExhibition!.status ?? 'published');

	return (
		<div className="studio-floating-bar" role="region" aria-label="Accions de l’element seleccionat">
			<div className="studio-floating-title">
				<strong>{selectedWork ? selectedWork.title[locale] : selectedExhibition!.title[locale]}</strong>
				<span className="tag" data-tone={currentStatus}>
					{currentStatus === 'published'
						? 'Publicada'
						: currentStatus === 'draft'
							? 'Esborrany'
							: 'Arxivada'}
				</span>
			</div>

			<div className="studio-floating-actions">
				<button
					type="button"
					className="btn btn-primary"
					onClick={() => {
						if (selectedWork) {
							const nextPath =
								activeRoute.kind === 'shop' && selectedWork.shop.available
									? localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(selectedWork, locale)}`)
									: localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(selectedWork, locale)}`);
							onOpenEntity(nextPath);
						} else if (selectedExhibition) {
							onOpenEntity(localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${selectedExhibition.slug}`));
						}
					}}
				>
					Obrir i editar
				</button>

				{selectedWork && (
					<>
						<button
							type="button"
							className="btn"
							onClick={() => {
								const nextStatus: ContentLifecycleStatus =
									currentStatus === 'published' ? 'archived' : 'published';
								void onToggleWorkStatus(selectedWork, nextStatus);
							}}
						>
							{currentStatus === 'published' ? 'Amagar' : 'Mostrar'}
						</button>

						<button
							type="button"
							className="btn"
							onClick={() => void onToggleWorkShop(selectedWork)}
						>
							{selectedWork.shop.available ? 'Treure de botiga' : 'Posar a botiga'}
						</button>

						<select
							aria-label="Espai de portada"
							className="studio-nav-select"
							value={selectedWork.featuredSlot ?? ''}
							onChange={(e) => {
								const val = (e.target.value || undefined) as FeaturedSlot | undefined;
								void onChangeWorkFeatured(selectedWork, val);
							}}
						>
							<option value="">Portada: Cap</option>
							<option value="primary">Portada: Principal</option>
							<option value="secondary">Portada: Secundària</option>
						</select>
					</>
				)}

				{selectedExhibition && (
					<button
						type="button"
						className="btn"
						onClick={() => {
							const nextStatus: ContentLifecycleStatus =
								currentStatus === 'published' ? 'archived' : 'published';
							void onToggleExhibitionStatus(selectedExhibition, nextStatus);
						}}
					>
						{currentStatus === 'published' ? 'Amagar' : 'Mostrar'}
					</button>
				)}

				<button type="button" className="btn btn-quiet" onClick={onClose}>
					Tancar
				</button>
			</div>
		</div>
	);
}
