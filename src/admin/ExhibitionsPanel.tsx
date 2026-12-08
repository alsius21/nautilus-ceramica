import React, { useDeferredValue, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import type { ContentLifecycleStatus, ExhibitionContent, SiteSnapshot } from '@/lib/content';
import type { Locale } from '@/i18n';
import { previewImageSrc } from './api';
import { ControlledSpellcheckField } from './forms/ControlledSpellcheckField';
import {
	buildExhibitionDraftPreview,
	buildExhibitionPayload,
	exhibitionFormSchema,
	exhibitionToFormValues,
	type ExhibitionFormValues,
} from './forms/exhibition-schema';
import { firstFormErrorMessage, valibotResolver } from './forms/valibot-resolver';
import { fromContentImages, ImageManager, type EditablePhoto } from './ImageManager';
import { LivePreviewPane, type PreviewRouteOption } from './LivePreviewPane';
import { slugifyClient } from './media-processor';
import { adminQueryKeys } from './queries/client';
import {
	useExhibitionsQuery,
	useReorderExhibitionsMutation,
	useSaveExhibitionMutation,
	useSetExhibitionStatusMutation,
} from './queries/cms';
import { RevisionHistory } from './RevisionList';
import { analyzeExhibitionSeo, toAuditImages } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';
import { useAdminSnapshot, useWorkspaceViewMode } from './useAdminSnapshot';

function focusFieldByKey(fieldKey: string) {
	const target = document.querySelector<HTMLElement>(`[data-field-key="${CSS.escape(fieldKey)}"]`);
	if (!target) return;
	target.scrollIntoView({ behavior: 'smooth', block: 'center' });
	const focusable = target.matches('input, textarea, select, button')
		? target
		: target.querySelector<HTMLElement>('input, textarea, select, button');
	focusable?.focus({ preventScroll: true });
	target.classList.add('field-highlight');
	window.setTimeout(() => target.classList.remove('field-highlight'), 1400);
}

const STATUS_LABELS: Record<ContentLifecycleStatus, string> = {
	published: 'Publicada',
	draft: 'Esborrany',
	archived: 'Arxivada',
};

export function ExhibitionsPanel() {
	const exhibitionsQuery = useExhibitionsQuery();
	const reorderMutation = useReorderExhibitionsMutation();
	const setStatusMutation = useSetExhibitionStatusMutation();

	const items = exhibitionsQuery.data ?? [];
	const loading = exhibitionsQuery.isLoading;

	const [editing, setEditing] = useState<{ open: boolean; item?: ExhibitionContent }>({ open: false });
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
	const [busySlug, setBusySlug] = useState<string | null>(null);

	const move = async (index: number, dir: -1 | 1) => {
		const target = index + dir;
		if (target < 0 || target >= items.length) return;
		const copy = [...items];
		[copy[index], copy[target]] = [copy[target]!, copy[index]!];
		try {
			await reorderMutation.mutateAsync(copy.map((e) => e.slug));
			setBanner({ text: 'Ordre d’exposicions actualitzat.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error ordenant exposicions.', tone: 'error' });
		}
	};

	if (editing.open) {
		return (
			<ExhibitionForm
				exhibition={editing.item}
				catalogExhibitions={items}
				onBack={() => setEditing({ open: false })}
				onSaved={async (saved) => {
					setBanner({ text: `Exposició «${saved.title.ca}» desada.`, tone: 'ok' });
					setEditing({ open: false });
				}}
			/>
		);
	}

	const loadError = exhibitionsQuery.error instanceof Error ? exhibitionsQuery.error.message : null;
	const activeBanner = banner ?? (loadError ? { text: loadError, tone: 'error' as const } : null);

	return (
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<h1 className="admin-title">Exposicions</h1>
					<p className="admin-subtitle">Mostres, fires i projectes fora del taller.</p>
				</div>
				<button type="button" className="btn btn-primary" onClick={() => setEditing({ open: true })}>
					+ Nova exposició
				</button>
			</div>

			{activeBanner && <p className="status-banner" data-tone={activeBanner.tone} role="status">{activeBanner.text}</p>}

			{loading ? (
				<p className="field-hint">Carregant exposicions…</p>
			) : (
				<div className="work-rows">
					{items.map((ex, index) => {
						const status = ex.status ?? 'published';
						const cover = ex.images[0];
						return (
							<article className="work-row" key={ex.slug}>
								{cover ? <img className="work-row-thumb" src={previewImageSrc(cover)} alt={cover.alt.ca} /> : <div className="work-row-thumb" />}
								<div className="work-row-info">
									<h2 className="work-row-title">{ex.title.ca}</h2>
									<div className="work-row-meta">
										<span className="tag" data-tone={status}>{STATUS_LABELS[status]}</span>
										<span>{ex.venue.ca}</span>
										<span>/{ex.slug}</span>
									</div>
								</div>
								<div className="work-row-controls">
									<button type="button" className="btn btn-icon" disabled={index === 0} aria-label="Pujar exposició" onClick={() => void move(index, -1)}>↑</button>
									<button type="button" className="btn btn-icon" disabled={index === items.length - 1} aria-label="Baixar exposició" onClick={() => void move(index, 1)}>↓</button>
									<button type="button" className="btn" onClick={() => setEditing({ open: true, item: ex })}>Editar</button>
									<button
										type="button"
										className="btn btn-quiet"
										disabled={busySlug === ex.slug}
										onClick={async () => {
											setBusySlug(ex.slug);
											try {
												const nextStatus = status === 'archived' ? 'published' : 'archived';
												await setStatusMutation.mutateAsync({ slug: ex.slug, status: nextStatus });
											} finally {
												setBusySlug(null);
											}
										}}
									>
										{status === 'archived' ? 'Restaurar' : 'Arxivar'}
									</button>
								</div>
							</article>
						);
					})}
				</div>
			)}
		</div>
	);
}

function ExhibitionForm({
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
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<button type="button" className="btn btn-quiet" onClick={onBack}>← Tornar</button>
					<h1 className="admin-title" style={{ marginTop: '0.4rem' }}>
						{isEdit ? `Editar · ${exhibition?.title.ca}` : 'Nova exposició'}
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
					<button type="button" className="btn" disabled={busy} onClick={() => submitWithStatus('draft')}>Esborrany</button>
					<button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitWithStatus('published')}>
						{busy ? 'Desant…' : 'Publicar'}
					</button>
				</div>
			</div>

			{error && <p className="status-banner" data-tone="error" role="alert">{error}</p>}

			<div className={viewMode === 'split' ? 'workspace-split' : 'stack-lg'}>
				{viewMode !== 'preview' && (
					<div className={viewMode === 'split' ? 'stack-lg' : 'editor-layout'}>
						<div className="stack-lg">
							<section className="admin-card stack-md">
								<div className="grid-2">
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
								<div className="grid-2">
									<label className="field">
										<span className="field-label">Slug URL</span>
										<input spellCheck={false} data-field-key="slug.ca" disabled={isEdit} required {...register('slug')} />
									</label>
									<label className="field">
										<span className="field-label">Web externa (opcional)</span>
										<input spellCheck={false} type="url" placeholder="https://…" {...register('url')} />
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
									<ControlledSpellcheckField control={control} name="venueEs" label="Lloc (ES)" locale="es" />
									<ControlledSpellcheckField control={control} name="venueEn" label="Lloc (EN)" locale="en" />
								</div>
								<ControlledSpellcheckField control={control} name="descEs" label="Descripció (ES)" locale="es" multiline rows={3} fieldKey="description.es" />
								<ControlledSpellcheckField control={control} name="descEn" label="Descripció (EN)" locale="en" multiline rows={3} fieldKey="description.en" />
								<div className="grid-2">
									<ControlledSpellcheckField control={control} name="metaEs" label="Meta descripció SEO (ES)" locale="es" fieldKey="meta.es" placeholder="Opcional" />
									<ControlledSpellcheckField control={control} name="metaEn" label="Meta descripció SEO (EN)" locale="en" fieldKey="meta.en" placeholder="Opcional" />
								</div>
							</section>
						</div>

						<aside className="stack-lg">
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
