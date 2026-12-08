import React from 'react';
import { Eye, EyeOff, Pencil, ShoppingBag, X } from 'lucide-react';
import { t, type Locale } from '@/i18n';
import { getSlug, type ContentLifecycleStatus, type ExhibitionContent, type FeaturedSlot, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { NativeSelect } from '../../ui/native-select';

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
		<div
			role="region"
			aria-label="Accions de l’element seleccionat"
			className="sticky bottom-3.5 z-25 mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-accent/45 bg-card/95 px-4 py-2.5 shadow-xl backdrop-blur"
		>
			<div className="flex items-center gap-2 text-sm min-w-0">
				<strong className="truncate text-foreground">
					{selectedWork ? selectedWork.title[locale] : selectedExhibition!.title[locale]}
				</strong>
				<Badge variant={currentStatus}>
					{currentStatus === 'published'
						? 'Publicada'
						: currentStatus === 'draft'
							? 'Esborrany'
							: 'Arxivada'}
				</Badge>
			</div>

			<div className="flex flex-wrap items-center gap-1.5">
				<Button
					variant="default"
					size="sm"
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
					<Pencil className="size-3.5" aria-hidden="true" />
					Obrir i editar
				</Button>

				{selectedWork && (
					<>
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								const nextStatus: ContentLifecycleStatus =
									currentStatus === 'published' ? 'archived' : 'published';
								void onToggleWorkStatus(selectedWork, nextStatus);
							}}
						>
							{currentStatus === 'published' ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
							{currentStatus === 'published' ? 'Amagar' : 'Mostrar'}
						</Button>

						<Button variant="outline" size="sm" onClick={() => void onToggleWorkShop(selectedWork)}>
							<ShoppingBag className="size-3.5" aria-hidden="true" />
							{selectedWork.shop.available ? 'Treure de botiga' : 'Posar a botiga'}
						</Button>

						<NativeSelect
							size="sm"
							containerClassName="w-40"
							aria-label="Espai de portada"
							value={selectedWork.featuredSlot ?? ''}
							onChange={(e) => {
								const val = (e.target.value || undefined) as FeaturedSlot | undefined;
								void onChangeWorkFeatured(selectedWork, val);
							}}
						>
							<option value="">Portada: Cap</option>
							<option value="primary">Portada: Principal</option>
							<option value="secondary">Portada: Secundària</option>
						</NativeSelect>
					</>
				)}

				{selectedExhibition && (
					<Button
						variant="outline"
						size="sm"
						onClick={() => {
							const nextStatus: ContentLifecycleStatus =
								currentStatus === 'published' ? 'archived' : 'published';
							void onToggleExhibitionStatus(selectedExhibition, nextStatus);
						}}
					>
						{currentStatus === 'published' ? 'Amagar' : 'Mostrar'}
					</Button>
				)}

				<Button variant="ghost" size="sm" onClick={onClose}>
					<X className="size-3.5" aria-hidden="true" />
					Tancar
				</Button>
			</div>
		</div>
	);
}
