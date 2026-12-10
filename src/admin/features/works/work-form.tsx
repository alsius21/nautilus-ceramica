import React, { useDeferredValue, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import type { ContentLifecycleStatus, ShopStatus, SiteSnapshot, WorkContent } from '@/lib/content';
import type { Locale } from '@/i18n';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import type { SlugRedirectEntry } from '../../lib/api';
import { SHOP_STATUS_LABELS } from '../../lib/constants';
import { focusFieldByKey } from '../../lib/dom';
import { slugifyClient } from '../../lib/slug';
import { useAdminSnapshot } from '../../lib/use-admin-snapshot';
import { useWorkspaceViewMode } from '../../lib/use-workspace-view-mode';
import { adminQueryKeys } from '../../queries/client';
import { useSaveWorkMutation } from '../../queries/cms';
import { firstFormErrorMessage, valibotResolver } from '../../shared/forms/valibot-resolver';
import { fromContentImages, ImageManager, type EditablePhoto } from '../../shared/media/image-manager';
import { LivePreviewPane, type PreviewRouteOption } from '../../shared/preview/live-preview-pane';
import { RevisionHistory } from '../../shared/revision-history';
import { analyzeWorkSeo, toAuditImages } from '../../shared/seo/seo-analyzer';
import { SeoAuditPanel } from '../../shared/seo/seo-audit-panel';
import { ControlledSpellcheckField } from '../../shared/spellcheck/controlled-spellcheck-field';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../ui/card';
import { Checkbox, CheckboxRow } from '../../ui/checkbox';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import { ViewModeSwitch } from '../../ui/view-mode-switch';
import {
	buildWorkDraftPreview,
	buildWorkPayload,
	workFormSchema,
	workToFormValues,
	type WorkFormValues,
} from './work-schema';

export function WorkForm({
	work,
	catalogWorks,
	redirects,
	onBack,
	onSaved,
}: {
	work?: WorkContent;
	catalogWorks: WorkContent[];
	redirects: SlugRedirectEntry[];
	onBack: () => void;
	onSaved: (saved: WorkContent) => Promise<void>;
}) {
	const isEdit = Boolean(work);
	const queryClient = useQueryClient();
	const saveWorkMutation = useSaveWorkMutation();
	const defaultValues = useMemo(() => workToFormValues(work), [work]);

	const {
		control,
		register,
		handleSubmit,
		getValues,
		setValue,
	} = useForm<WorkFormValues>({
		resolver: valibotResolver(workFormSchema),
		defaultValues,
	});

	const watchedValues = useWatch({ control, defaultValue: defaultValues }) as WorkFormValues;
	const deferredValues = useDeferredValue(watchedValues);

	const [photos, setPhotos] = useState<EditablePhoto[]>(() => (work ? fromContentImages(work.images) : []));
	const deferredPhotos = useDeferredValue(photos);
	const [error, setError] = useState('');
	const [previewLocale, setPreviewLocale] = useState<Locale>('ca');
	const [activeField, setActiveField] = useState<string | null>(null);
	const baseSnapshot = useAdminSnapshot();
	const { isWide, viewMode, setViewMode } = useWorkspaceViewMode();

	const { draftWork, blobUrlMap } = useMemo(
		() => buildWorkDraftPreview({ values: deferredValues, photos: deferredPhotos, work }),
		[deferredValues, deferredPhotos, work],
	);

	const previewSnapshot = useMemo<SiteSnapshot>(() => {
		const others = (catalogWorks.length > 0 ? catalogWorks : baseSnapshot.works).filter(
			(item) => item.id !== draftWork.id && (item.status ?? 'published') === 'published',
		);
		const sanitizedOthers = draftWork.featuredSlot
			? others.map((item) =>
					item.featuredSlot === draftWork.featuredSlot ? { ...item, featuredSlot: undefined } : item,
				)
			: others;
		return {
			...baseSnapshot,
			works: [draftWork, ...sanitizedOthers],
		};
	}, [baseSnapshot, catalogWorks, draftWork]);

	const routeOptions = useMemo<PreviewRouteOption[]>(() => {
		const list: PreviewRouteOption[] = [
			{
				label: 'Galeria',
				pathByLocale: {
					ca: `/galeria/${draftWork.slugs.ca}/`,
					es: `/es/galeria/${draftWork.slugs.es}/`,
					en: `/en/gallery/${draftWork.slugs.en}/`,
				},
			},
		];
		if (deferredValues.shopAvailable) {
			list.push({
				label: 'Botiga',
				pathByLocale: {
					ca: `/botiga/article/${draftWork.slugs.ca}/`,
					es: `/es/tienda/articulo/${draftWork.slugs.es}/`,
					en: `/en/shop/article/${draftWork.slugs.en}/`,
				},
			});
		}
		if (deferredValues.featuredSlot) {
			list.push({ label: 'Portada', pathByLocale: { ca: '/', es: '/es/', en: '/en/' } });
		}
		return list;
	}, [draftWork.slugs.ca, draftWork.slugs.es, draftWork.slugs.en, deferredValues.shopAvailable, deferredValues.featuredSlot]);

	const seoReport = useMemo(
		() =>
			analyzeWorkSeo({
				work: draftWork,
				rawFields: {
					title: { ca: deferredValues.titleCa ?? '', es: deferredValues.titleEs ?? '', en: deferredValues.titleEn ?? '' },
					description: { ca: deferredValues.descCa ?? '', es: deferredValues.descEs ?? '', en: deferredValues.descEn ?? '' },
					meta: { ca: deferredValues.metaCa ?? '', es: deferredValues.metaEs ?? '', en: deferredValues.metaEn ?? '' },
				},
				images: toAuditImages(deferredPhotos),
				catalogWorks,
				redirects,
				routeMode: deferredValues.shopAvailable ? 'shop' : 'gallery',
			}),
		[draftWork, deferredValues, deferredPhotos, catalogWorks, redirects],
	);

	const handleSelectField = (fieldKey: string) => {
		setActiveField(fieldKey);
		if (viewMode === 'preview') setViewMode('edit');
		window.requestAnimationFrame(() => focusFieldByKey(fieldKey));
	};

	const autoFillSlug = () => {
		const currentSlug = getValues('slugCa');
		const currentTitle = getValues('titleCa');
		if (!currentSlug.trim() && currentTitle.trim()) {
			setValue('slugCa', slugifyClient(currentTitle), { shouldDirty: true });
		}
	};

	const slugCaNow = watchedValues.slugCa ?? '';
	const slugEsNow = watchedValues.slugEs ?? '';
	const slugEnNow = watchedValues.slugEn ?? '';
	const slugChanged = Boolean(
		isEdit &&
			work &&
			(slugCaNow.trim() !== work.slugs.ca ||
				(slugEsNow.trim() && slugEsNow.trim() !== work.slugs.es) ||
				(slugEnNow.trim() && slugEnNow.trim() !== work.slugs.en)),
	);

	const submitWithStatus = (targetStatus: ContentLifecycleStatus) => {
		setError('');
		void handleSubmit(
			async (values) => {
				if (photos.length === 0) {
					setError('Cal afegir almenys una fotografia.');
					return;
				}
				try {
					const payload = await buildWorkPayload({ values, photos, work, targetStatus });
					const saved = await saveWorkMutation.mutateAsync({ isEdit, id: work?.id, payload });
					await onSaved(saved);
				} catch (err) {
					setError(err instanceof Error ? err.message : 'No s’ha pogut desar la peça.');
				}
			},
			(formErrors) => {
				setError(firstFormErrorMessage(formErrors) ?? 'Cal revisar els camps obligatoris.');
			},
		)();
	};

	const busy = saveWorkMutation.isPending;

	return (
		<div className="space-y-6">
			<div className="sticky top-0 z-20 -mt-6 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 bg-background/95 backdrop-blur border-b border-border flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-3 min-w-0">
					<Button variant="ghost" size="sm" onClick={onBack}>
						<ArrowLeft className="size-4" aria-hidden="true" />
						<span className="sr-only">← </span>
						Tornar al catàleg
					</Button>
					<h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-foreground truncate m-0">
						{isEdit ? `Editar · ${work?.title.ca}` : 'Nova peça'}
					</h1>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<ViewModeSwitch isWide={isWide} viewMode={viewMode} onChange={setViewMode} />
					<Button variant="outline" disabled={busy} onClick={() => submitWithStatus('draft')}>
						Desar esborrany
					</Button>
					<Button variant="default" disabled={busy} onClick={() => submitWithStatus('published')}>
						{busy ? 'Desant…' : isEdit ? 'Publicar canvis' : 'Publicar peça'}
					</Button>
				</div>
			</div>

			{error && <Alert tone="error">{error}</Alert>}
			{slugChanged && (
				<Alert tone="warn">
					En canviar l’URL (slug) d’una peça existent, es crearà automàticament una redirecció HTTP 301 perquè cap enllaç compartit es perdi.
				</Alert>
			)}

			<div className={viewMode === 'split' ? 'workspace-split grid gap-6 items-start xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]' : 'space-y-6'}>
				{viewMode !== 'preview' && (
					<div className={viewMode === 'split' ? 'space-y-6' : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] gap-6 items-start'}>
						<div className="space-y-6">
							<Card>
								<CardHeader><CardTitle>Textos principals (Català)</CardTitle></CardHeader>
								<CardContent className="space-y-4 @container">
									<ControlledSpellcheckField control={control} name="titleCa" label="Títol (CA)" locale="ca" fieldKey="title.ca" onBlurExtra={autoFillSlug} required />
									<ControlledSpellcheckField control={control} name="descCa" label="Descripció (CA)" locale="ca" multiline rows={4} fieldKey="description.ca" required />
									<ControlledSpellcheckField control={control} name="metaCa" label="Meta descripció SEO (CA)" locale="ca" fieldKey="meta.ca" placeholder="Opcional · Si es deixa buit, es resumeix de la descripció" />
									<div className="grid grid-cols-1 @lg:grid-cols-3 gap-3.5">
										<label className="space-y-1.5">
											<Label>Slug URL (CA)</Label>
											<Input spellCheck={false} data-field-key="slug.ca" placeholder="gerro-nou" {...register('slugCa')} />
										</label>
										<label className="space-y-1.5">
											<Label>Slug URL (ES)</Label>
											<Input spellCheck={false} data-field-key="slug.es" placeholder="Opcional" {...register('slugEs')} />
										</label>
										<label className="space-y-1.5">
											<Label>Slug URL (EN)</Label>
											<Input spellCheck={false} data-field-key="slug.en" placeholder="Opcional" {...register('slugEn')} />
										</label>
									</div>
								</CardContent>
							</Card>

							<Card data-field-key="photos">
								<CardHeader><CardTitle>Fotografies</CardTitle></CardHeader>
								<CardContent>
									<ImageManager photos={photos} onChange={setPhotos} />
								</CardContent>
							</Card>

							<Card>
								<CardHeader><CardTitle>Traduccions (ES / EN)</CardTitle></CardHeader>
								<CardContent className="space-y-4">
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<ControlledSpellcheckField control={control} name="titleEs" label="Títol (ES)" locale="es" fieldKey="title.es" />
										<ControlledSpellcheckField control={control} name="titleEn" label="Títol (EN)" locale="en" fieldKey="title.en" />
									</div>
									<ControlledSpellcheckField control={control} name="descEs" label="Descripció (ES)" locale="es" multiline rows={3} fieldKey="description.es" />
									<ControlledSpellcheckField control={control} name="descEn" label="Descripció (EN)" locale="en" multiline rows={3} fieldKey="description.en" />
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<ControlledSpellcheckField control={control} name="metaEs" label="Meta descripció SEO (ES)" locale="es" fieldKey="meta.es" placeholder="Opcional" />
										<ControlledSpellcheckField control={control} name="metaEn" label="Meta descripció SEO (EN)" locale="en" fieldKey="meta.en" placeholder="Opcional" />
									</div>
									<div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
										<label className="space-y-1.5">
											<Label>Etiquetes (CA)</Label>
											<Input lang="ca" spellCheck placeholder="blau, gres" {...register('tagsCa')} />
										</label>
										<label className="space-y-1.5">
											<Label>Etiquetes (ES)</Label>
											<Input lang="es" spellCheck {...register('tagsEs')} />
										</label>
										<label className="space-y-1.5">
											<Label>Etiquetes (EN)</Label>
											<Input lang="en" spellCheck {...register('tagsEn')} />
										</label>
									</div>
								</CardContent>
							</Card>
						</div>

						<aside className="space-y-6">
							<Card>
								<CardHeader><CardTitle>Catalogació i portada</CardTitle></CardHeader>
								<CardContent className="space-y-4">
									<label className="block space-y-1.5">
										<Label>Taller</Label>
										<NativeSelect {...register('made')}>
											<option value="hoji">Taller de Hoji</option>
											<option value="llotja">La Llotja</option>
										</NativeSelect>
									</label>
									<div className="grid grid-cols-2 gap-3">
										<label className="block space-y-1.5">
											<Label>Categoria</Label>
											<NativeSelect {...register('category')}>
												<option value="">Cap</option>
												{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
											</NativeSelect>
										</label>
										<label className="block space-y-1.5">
											<Label>Mida</Label>
											<NativeSelect {...register('size')}>
												<option value="">Cap</option>
												{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
											</NativeSelect>
										</label>
									</div>
									<label className="block space-y-1.5">
										<Label>Data de fabricació</Label>
										<Input type="date" {...register('madeAt')} />
									</label>
									<CheckboxRow>
										<Checkbox {...register('showInGallery')} />
										<span>Mostrar a la pàgina Galeria</span>
									</CheckboxRow>
									<label className="block space-y-1.5">
										<Label>Destacat a la portada</Label>
										<NativeSelect {...register('featuredSlot')}>
											<option value="">No destacada</option>
											<option value="primary">Imatge principal</option>
											<option value="secondary">Imatge secundària</option>
										</NativeSelect>
									</label>
								</CardContent>
							</Card>

							<Card data-field-key="shop">
								<CardHeader><CardTitle>Botiga</CardTitle></CardHeader>
								<CardContent className="space-y-4">
									<CheckboxRow>
										<Checkbox {...register('shopAvailable')} />
										<span>Visible a la botiga</span>
									</CheckboxRow>
									<label className="block space-y-1.5">
										<Label>Disponibilitat</Label>
										<NativeSelect {...register('shopStatus')}>
											{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
												<option key={sKey} value={sKey}>{SHOP_STATUS_LABELS[sKey]}</option>
											))}
										</NativeSelect>
									</label>
									<label className="block space-y-1.5">
										<Label>Preu (€ enter)</Label>
										<Input type="number" min="0" step="1" placeholder="Buit = A consultar" {...register('price')} />
									</label>
									<label className="block space-y-1.5">
										<Label>Mides</Label>
										<Input spellCheck={false} data-field-key="dimensions" placeholder="Ø 12 · 20 cm" {...register('dimensions')} />
									</label>
								</CardContent>
							</Card>

							<SeoAuditPanel report={seoReport} previewImageUrl={photos[0]?.previewUrl} onFocusField={handleSelectField} />

							{isEdit && work && (
								<RevisionHistory
									entityType="work"
									entityId={work.id}
									onReverted={async () => {
										await Promise.all([
											queryClient.invalidateQueries({ queryKey: adminQueryKeys.works() }),
											queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
										]);
										await onSaved(work);
									}}
								/>
							)}
						</aside>
					</div>
				)}

				{viewMode !== 'edit' && (
					<aside className={viewMode === 'split' ? 'workspace-preview-sticky' : ''}>
						<LivePreviewPane
							snapshot={previewSnapshot}
							routeOptions={routeOptions}
							locale={previewLocale}
							onChangeLocale={setPreviewLocale}
							blobUrlMap={blobUrlMap}
							activeField={activeField}
							onSelectField={handleSelectField}
						/>
					</aside>
				)}
			</div>
		</div>
	);
}
