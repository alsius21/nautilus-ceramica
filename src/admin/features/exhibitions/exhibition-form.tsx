import React, { useDeferredValue, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import type { ContentLifecycleStatus, ExhibitionContent, SiteSnapshot } from '@/lib/content';
import type { Locale } from '@/i18n';
import { focusFieldByKey } from '../../lib/dom';
import { slugifyClient } from '../../lib/slug';
import { useAdminSnapshot } from '../../lib/use-admin-snapshot';
import { useWorkspaceViewMode } from '../../lib/use-workspace-view-mode';
import { adminQueryKeys } from '../../queries/client';
import { useSaveExhibitionMutation } from '../../queries/cms';
import { firstFormErrorMessage, valibotResolver } from '../../shared/forms/valibot-resolver';
import { fromContentImages, ImageManager, type EditablePhoto } from '../../shared/media/image-manager';
import { LivePreviewPane, type PreviewRouteOption } from '../../shared/preview/live-preview-pane';
import { RevisionHistory } from '../../shared/revision-history';
import { analyzeExhibitionSeo, toAuditImages } from '../../shared/seo/seo-analyzer';
import { SeoAuditPanel } from '../../shared/seo/seo-audit-panel';
import { ControlledSpellcheckField } from '../../shared/spellcheck/controlled-spellcheck-field';
import {
	buildExhibitionDraftPreview,
	buildExhibitionPayload,
	exhibitionFormSchema,
	exhibitionToFormValues,
	type ExhibitionFormValues,
} from './exhibition-schema';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../ui/card';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { ViewModeSwitch } from '../../ui/view-mode-switch';

export function ExhibitionForm({
	exhibition,
	catalogExhibitions,
	onBack,
	onSaved,
}: {
	exhibition?: ExhibitionContent;
	catalogExhibitions: ExhibitionContent[];
	onBack: () => void;
	onSaved: (saved: ExhibitionContent) => Promise<void>;
}) {
	const isEdit = Boolean(exhibition);
	const queryClient = useQueryClient();
	const saveMutation = useSaveExhibitionMutation();
	const defaultValues = useMemo(() => exhibitionToFormValues(exhibition), [exhibition]);

	const {
		control,
		register,
		handleSubmit,
		getValues,
		setValue,
	} = useForm<ExhibitionFormValues>({
		resolver: valibotResolver(exhibitionFormSchema),
		defaultValues,
	});

	const watchedValues = useWatch({ control, defaultValue: defaultValues }) as ExhibitionFormValues;
	const deferredValues = useDeferredValue(watchedValues);

	const [photos, setPhotos] = useState<EditablePhoto[]>(() => (exhibition ? fromContentImages(exhibition.images) : []));
	const deferredPhotos = useDeferredValue(photos);
	const [error, setError] = useState('');
	const [previewLocale, setPreviewLocale] = useState<Locale>('ca');
	const [activeField, setActiveField] = useState<string | null>(null);
	const baseSnapshot = useAdminSnapshot();
	const { isWide, viewMode, setViewMode } = useWorkspaceViewMode();

	const { draftEx, blobUrlMap } = useMemo(
		() => buildExhibitionDraftPreview({ values: deferredValues, photos: deferredPhotos, exhibition }),
		[deferredValues, deferredPhotos, exhibition],
	);

	const previewSnapshot = useMemo<SiteSnapshot>(() => {
		const others = (catalogExhibitions.length > 0 ? catalogExhibitions : baseSnapshot.exhibitions).filter(
			(item) => item.slug !== draftEx.slug && (item.status ?? 'published') === 'published',
		);
		return {
			...baseSnapshot,
			exhibitions: [draftEx, ...others],
		};
	}, [baseSnapshot, catalogExhibitions, draftEx]);

	const routeOptions = useMemo<PreviewRouteOption[]>(
		() => [
			{
				label: 'Exposició',
				pathByLocale: {
					ca: `/exposicions/${draftEx.slug}/`,
					es: `/es/exposiciones/${draftEx.slug}/`,
					en: `/en/exhibitions/${draftEx.slug}/`,
				},
			},
			{
				label: 'Llistat',
				pathByLocale: {
					ca: '/exposicions/',
					es: '/es/exposiciones/',
					en: '/en/exhibitions/',
				},
			},
		],
		[draftEx.slug],
	);

	const seoReport = useMemo(
		() =>
			analyzeExhibitionSeo({
				exhibition: draftEx,
				rawFields: {
					title: { ca: deferredValues.titleCa ?? '', es: deferredValues.titleEs ?? '', en: deferredValues.titleEn ?? '' },
					description: { ca: deferredValues.descCa ?? '', es: deferredValues.descEs ?? '', en: deferredValues.descEn ?? '' },
					meta: { ca: deferredValues.metaCa ?? '', es: deferredValues.metaEs ?? '', en: deferredValues.metaEn ?? '' },
				},
				images: toAuditImages(deferredPhotos),
				catalogExhibitions,
			}),
		[draftEx, deferredValues, deferredPhotos, catalogExhibitions],
	);

	const handleSelectField = (fieldKey: string) => {
		setActiveField(fieldKey);
		if (viewMode === 'preview') setViewMode('edit');
		window.requestAnimationFrame(() => focusFieldByKey(fieldKey));
	};

	const submitWithStatus = (status: ContentLifecycleStatus) => {
		setError('');
		void handleSubmit(
			async (values) => {
				if (photos.length === 0) {
					setError('Cal almenys una fotografia.');
					return;
				}
				try {
					const payload = await buildExhibitionPayload({ values, photos, exhibition, status });
					const saved = await saveMutation.mutateAsync({
						isEdit,
						slug: exhibition?.slug,
						payload,
					});
					await onSaved(saved);
				} catch (err) {
					setError(err instanceof Error ? err.message : 'No s’ha pogut desar l’exposició.');
				}
			},
			(formErrors) => {
				setError(firstFormErrorMessage(formErrors) ?? 'Cal indicar títol, lloc i descripció en català.');
			},
		)();
	};

	const busy = saveMutation.isPending;

	return (
		<div className="space-y-6">
			<div className="sticky top-0 z-20 -mt-6 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 bg-background/95 backdrop-blur border-b border-border flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-3 min-w-0">
					<Button variant="ghost" size="sm" onClick={onBack}>
						<ArrowLeft className="size-4" aria-hidden="true" />
						<span className="sr-only">← </span>
						Tornar
					</Button>
					<h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-foreground truncate m-0">
						{isEdit ? `Editar · ${exhibition?.title.ca}` : 'Nova exposició'}
					</h1>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<ViewModeSwitch isWide={isWide} viewMode={viewMode} onChange={setViewMode} />
					<Button variant="outline" disabled={busy} onClick={() => submitWithStatus('draft')}>Esborrany</Button>
					<Button variant="default" disabled={busy} onClick={() => submitWithStatus('published')}>
						{busy ? 'Desant…' : 'Publicar'}
					</Button>
				</div>
			</div>

			{error && <Alert tone="error">{error}</Alert>}

			<div className={viewMode === 'split' ? 'workspace-split grid gap-6 items-start xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]' : 'space-y-6'}>
				{viewMode !== 'preview' && (
					<div className={viewMode === 'split' ? 'space-y-6' : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] gap-6 items-start'}>
						<div className="space-y-6">
							<Card>
								<CardHeader><CardTitle>Dades principals (Català)</CardTitle></CardHeader>
								<CardContent className="space-y-4">
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<ControlledSpellcheckField
											control={control}
											name="titleCa"
											label="Títol (CA)"
											locale="ca"
											fieldKey="title.ca"
											onBlurExtra={() => {
												if (!getValues('slug').trim() && getValues('titleCa').trim()) {
													setValue('slug', slugifyClient(getValues('titleCa')), { shouldDirty: true });
												}
											}}
											required
										/>
										<ControlledSpellcheckField
											control={control}
											name="venueCa"
											label="Lloc (CA)"
											locale="ca"
											fieldKey="venue.ca"
											required
										/>
									</div>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<label className="space-y-1.5">
											<Label>Slug URL</Label>
											<Input spellCheck={false} data-field-key="slug.ca" disabled={isEdit} required {...register('slug')} />
										</label>
										<label className="space-y-1.5">
											<Label>Web externa (opcional)</Label>
											<Input spellCheck={false} type="url" placeholder="https://…" {...register('url')} />
										</label>
									</div>
									<ControlledSpellcheckField
										control={control}
										name="descCa"
										label="Descripció (CA)"
										locale="ca"
										multiline
										rows={4}
										fieldKey="description.ca"
										required
									/>
									<ControlledSpellcheckField
										control={control}
										name="metaCa"
										label="Meta descripció SEO (CA)"
										locale="ca"
										fieldKey="meta.ca"
										placeholder="Opcional · Si es deixa buit, es resumeix de la descripció"
									/>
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
										<ControlledSpellcheckField control={control} name="venueEs" label="Lloc (ES)" locale="es" />
										<ControlledSpellcheckField control={control} name="venueEn" label="Lloc (EN)" locale="en" />
									</div>
									<ControlledSpellcheckField control={control} name="descEs" label="Descripció (ES)" locale="es" multiline rows={3} fieldKey="description.es" />
									<ControlledSpellcheckField control={control} name="descEn" label="Descripció (EN)" locale="en" multiline rows={3} fieldKey="description.en" />
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
										<ControlledSpellcheckField control={control} name="metaEs" label="Meta descripció SEO (ES)" locale="es" fieldKey="meta.es" placeholder="Opcional" />
										<ControlledSpellcheckField control={control} name="metaEn" label="Meta descripció SEO (EN)" locale="en" fieldKey="meta.en" placeholder="Opcional" />
									</div>
								</CardContent>
							</Card>
						</div>

						<aside className="space-y-6">
							<SeoAuditPanel
								report={seoReport}
								previewImageUrl={photos[0]?.previewUrl}
								onFocusField={handleSelectField}
							/>
							{isEdit && exhibition && (
								<RevisionHistory
									entityType="exhibition"
									entityId={exhibition.slug}
									onReverted={async () => {
										await Promise.all([
											queryClient.invalidateQueries({ queryKey: adminQueryKeys.exhibitions() }),
											queryClient.invalidateQueries({ queryKey: adminQueryKeys.redirects() }),
										]);
										await onSaved(exhibition);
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
