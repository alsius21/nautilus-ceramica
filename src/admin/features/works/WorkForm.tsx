import React, { useDeferredValue, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import type { ContentLifecycleStatus, ShopStatus, SiteSnapshot, WorkContent } from '@/lib/content';
import type { Locale } from '@/i18n';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import type { SlugRedirectEntry } from '../../api';
import { ControlledSpellcheckField } from '../../forms/ControlledSpellcheckField';
import { firstFormErrorMessage, valibotResolver } from '../../forms/valibot-resolver';
import {
	buildWorkDraftPreview,
	buildWorkPayload,
	workFormSchema,
	workToFormValues,
	type WorkFormValues,
} from '../../forms/work-schema';
import { fromContentImages, ImageManager, type EditablePhoto } from '../../ImageManager';
import { LivePreviewPane, type PreviewRouteOption } from '../../LivePreviewPane';
import { slugifyClient } from '../../media-processor';
import { adminQueryKeys } from '../../queries/client';
import { useSaveWorkMutation } from '../../queries/cms';
import { RevisionHistory } from '../../RevisionList';
import { analyzeWorkSeo, toAuditImages } from '../../seo-analyzer';
import { SeoAuditPanel } from '../../SeoAuditPanel';
import { useAdminSnapshot, useWorkspaceViewMode } from '../../useAdminSnapshot';
import { focusFieldByKey, SHOP_STATUS_LABELS } from './constants';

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
			list.push({
				label: 'Portada',
				pathByLocale: { ca: '/', es: '/es/', en: '/en/' },
			});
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
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<button type="button" className="btn btn-quiet" onClick={onBack}>← Tornar al catàleg</button>
					<h1 className="admin-title" style={{ marginTop: '0.4rem' }}>
						{isEdit ? `Editar · ${work?.title.ca}` : 'Nova peça'}
					</h1>
				</div>
				<div className="admin-actions-bar">
					<div className="admin-pills" role="group" aria-label="Mode de vista">
						{isWide && (
							<button type="button" className="pill-btn" aria-pressed={viewMode === 'split'} onClick={() => setViewMode('split')}>
								Dividit
							</button>
						)}
						<button type="button" className="pill-btn" aria-pressed={viewMode === 'edit'} onClick={() => setViewMode('edit')}>
							Formulari
						</button>
						<button type="button" className="pill-btn" aria-pressed={viewMode === 'preview'} onClick={() => setViewMode('preview')}>
							Previsualització
						</button>
					</div>
					<button type="button" className="btn" disabled={busy} onClick={() => submitWithStatus('draft')}>
						Desar esborrany
					</button>
					<button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitWithStatus('published')}>
						{busy ? 'Desant…' : isEdit ? 'Publicar canvis' : 'Publicar peça'}
					</button>
				</div>
			</div>

			{error && <p className="status-banner" data-tone="error" role="alert">{error}</p>}
			{slugChanged && (
				<p className="status-banner" data-tone="warn">
					En canviar l’URL (slug) d’una peça existent, es crearà automàticament una redirecció HTTP 301 perquè cap enllaç compartit es perdi.
				</p>
			)}

			<div className={viewMode === 'split' ? 'workspace-split' : 'stack-lg'}>
				{viewMode !== 'preview' && (
					<div className={viewMode === 'split' ? 'stack-lg' : 'editor-layout'}>
						<div className="stack-lg">
							<section className="admin-card stack-md">
								<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Textos principals (Català)</h2>
								<ControlledSpellcheckField control={control} name="titleCa" label="Títol (CA)" locale="ca" fieldKey="title.ca" onBlurExtra={autoFillSlug} required />
								<ControlledSpellcheckField control={control} name="descCa" label="Descripció (CA)" locale="ca" multiline rows={4} fieldKey="description.ca" required />
								<ControlledSpellcheckField control={control} name="metaCa" label="Meta descripció SEO (CA)" locale="ca" fieldKey="meta.ca" placeholder="Opcional · Si es deixa buit, es resumeix de la descripció" />
								<div className="grid-3">
									<label className="field">
										<span className="field-label">Slug URL (CA)</span>
										<input spellCheck={false} data-field-key="slug.ca" placeholder="gerro-nou" {...register('slugCa')} />
									</label>
									<label className="field">
										<span className="field-label">Slug URL (ES)</span>
										<input spellCheck={false} data-field-key="slug.es" placeholder="Opcional" {...register('slugEs')} />
									</label>
									<label className="field">
										<span className="field-label">Slug URL (EN)</span>
										<input spellCheck={false} data-field-key="slug.en" placeholder="Opcional" {...register('slugEn')} />
									</label>
								</div>
							</section>

							<section className="admin-card stack-md" data-field-key="photos">
								<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Fotografies</h2>
								<ImageManager photos={photos} onChange={setPhotos} />
							</section>

							<section className="admin-card stack-md">
								<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Traduccions (ES / EN)</h2>
								<div className="grid-2">
									<ControlledSpellcheckField control={control} name="titleEs" label="Títol (ES)" locale="es" fieldKey="title.es" />
									<ControlledSpellcheckField control={control} name="titleEn" label="Títol (EN)" locale="en" fieldKey="title.en" />
								</div>
								<ControlledSpellcheckField control={control} name="descEs" label="Descripció (ES)" locale="es" multiline rows={3} fieldKey="description.es" />
								<ControlledSpellcheckField control={control} name="descEn" label="Descripció (EN)" locale="en" multiline rows={3} fieldKey="description.en" />
								<div className="grid-2">
									<ControlledSpellcheckField control={control} name="metaEs" label="Meta descripció SEO (ES)" locale="es" fieldKey="meta.es" placeholder="Opcional" />
									<ControlledSpellcheckField control={control} name="metaEn" label="Meta descripció SEO (EN)" locale="en" fieldKey="meta.en" placeholder="Opcional" />
								</div>
								<div className="grid-3">
									<label className="field">
										<span className="field-label">Etiquetes (CA)</span>
										<input lang="ca" spellCheck placeholder="blau, gres" {...register('tagsCa')} />
									</label>
									<label className="field">
										<span className="field-label">Etiquetes (ES)</span>
										<input lang="es" spellCheck {...register('tagsEs')} />
									</label>
									<label className="field">
										<span className="field-label">Etiquetes (EN)</span>
										<input lang="en" spellCheck {...register('tagsEn')} />
									</label>
								</div>
							</section>
						</div>

						<aside className="stack-lg">
							<section className="admin-card stack-md">
								<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Catalogació i portada</h2>
								<label className="field">
									<span className="field-label">Taller</span>
									<select {...register('made')}>
										<option value="hoji">Taller de Hoji</option>
										<option value="llotja">La Llotja</option>
									</select>
								</label>
								<div className="grid-2">
									<label className="field">
										<span className="field-label">Categoria</span>
										<select {...register('category')}>
											<option value="">Cap</option>
											{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
										</select>
									</label>
									<label className="field">
										<span className="field-label">Mida</span>
										<select {...register('size')}>
											<option value="">Cap</option>
											{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
										</select>
									</label>
								</div>
								<label className="field">
									<span className="field-label">Data de fabricació</span>
									<input type="date" {...register('madeAt')} />
								</label>
								<label className="check-row">
									<input type="checkbox" {...register('showInGallery')} />
									<span>Mostrar a la pàgina Galeria</span>
								</label>
								<label className="field">
									<span className="field-label">Destacat a la portada</span>
									<select {...register('featuredSlot')}>
										<option value="">No destacada</option>
										<option value="primary">Imatge principal</option>
										<option value="secondary">Imatge secundària</option>
									</select>
								</label>
							</section>

							<section className="admin-card stack-md" data-field-key="shop">
								<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Botiga</h2>
								<label className="check-row">
									<input type="checkbox" {...register('shopAvailable')} />
									<span>Visible a la botiga</span>
								</label>
								<label className="field">
									<span className="field-label">Disponibilitat</span>
									<select {...register('shopStatus')}>
										{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
											<option key={sKey} value={sKey}>{SHOP_STATUS_LABELS[sKey]}</option>
										))}
									</select>
								</label>
								<label className="field">
									<span className="field-label">Preu (€ enter)</span>
									<input type="number" min="0" step="1" placeholder="Buit = A consultar" {...register('price')} />
								</label>
								<label className="field">
									<span className="field-label">Mides</span>
									<input spellCheck={false} data-field-key="dimensions" placeholder="Ø 12 · 20 cm" {...register('dimensions')} />
								</label>
							</section>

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
