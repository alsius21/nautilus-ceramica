import React, { useEffect, useMemo, useState } from 'react';
import type { ContentLifecycleStatus, ExhibitionContent } from '@/lib/content';
import {
	createExhibition,
	listExhibitions,
	previewImageSrc,
	reorderExhibitions,
	setExhibitionStatus,
	updateExhibition,
} from './api';
import { finalizePhotosForSave, fromContentImages, ImageManager, type EditablePhoto } from './ImageManager';
import { slugifyClient } from './media-processor';
import { RevisionHistory } from './RevisionList';
import { analyzeExhibitionSeo, toAuditImages } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';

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
	const [items, setItems] = useState<ExhibitionContent[]>([]);
	const [loading, setLoading] = useState(true);
	const [editing, setEditing] = useState<{ open: boolean; item?: ExhibitionContent }>({ open: false });
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
	const [busySlug, setBusySlug] = useState<string | null>(null);

	const load = async () => {
		setLoading(true);
		try {
			setItems(await listExhibitions());
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error carregant exposicions.', tone: 'error' });
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void load();
	}, []);

	const move = async (index: number, dir: -1 | 1) => {
		const target = index + dir;
		if (target < 0 || target >= items.length) return;
		const copy = [...items];
		[copy[index], copy[target]] = [copy[target], copy[index]];
		setItems(copy);
		try {
			setItems(await reorderExhibitions(copy.map((e) => e.slug)));
			setBanner({ text: 'Ordre d’exposicions actualitzat.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error ordenant exposicions.', tone: 'error' });
			void load();
		}
	};

	if (editing.open) {
		return (
			<ExhibitionForm
				exhibition={editing.item}
				catalogExhibitions={items}
				onBack={() => setEditing({ open: false })}
				onSaved={async (saved) => {
					await load();
					setBanner({ text: `Exposició «${saved.title.ca}» desada.`, tone: 'ok' });
					setEditing({ open: false });
				}}
			/>
		);
	}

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

			{banner && <p className="status-banner" data-tone={banner.tone} role="status">{banner.text}</p>}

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
									<button type="button" className="btn btn-icon" disabled={index === 0} aria-label="Pujar exposició" onClick={() => move(index, -1)}>↑</button>
									<button type="button" className="btn btn-icon" disabled={index === items.length - 1} aria-label="Baixar exposició" onClick={() => move(index, 1)}>↓</button>
									<button type="button" className="btn" onClick={() => setEditing({ open: true, item: ex })}>Editar</button>
									<button
										type="button"
										className="btn btn-quiet"
										disabled={busySlug === ex.slug}
										onClick={async () => {
											setBusySlug(ex.slug);
											try {
												const nextStatus = status === 'archived' ? 'published' : 'archived';
												await setExhibitionStatus(ex.slug, nextStatus);
												await load();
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
	const [slug, setSlug] = useState(exhibition?.slug ?? '');
	const [url, setUrl] = useState(exhibition?.url ?? '');
	const [venueCa, setVenueCa] = useState(exhibition?.venue.ca ?? '');
	const [venueEs, setVenueEs] = useState(exhibition?.venue.es ?? '');
	const [venueEn, setVenueEn] = useState(exhibition?.venue.en ?? '');
	const [titleCa, setTitleCa] = useState(exhibition?.title.ca ?? '');
	const [titleEs, setTitleEs] = useState(exhibition?.title.es ?? '');
	const [titleEn, setTitleEn] = useState(exhibition?.title.en ?? '');
	const [descCa, setDescCa] = useState(exhibition?.description.ca ?? '');
	const [descEs, setDescEs] = useState(exhibition?.description.es ?? '');
	const [descEn, setDescEn] = useState(exhibition?.description.en ?? '');
	const [metaCa, setMetaCa] = useState(exhibition?.meta.ca ?? '');
	const [metaEs, setMetaEs] = useState(exhibition?.meta.es ?? '');
	const [metaEn, setMetaEn] = useState(exhibition?.meta.en ?? '');
	const [photos, setPhotos] = useState<EditablePhoto[]>(() => (exhibition ? fromContentImages(exhibition.images) : []));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const seoReport = useMemo(() => {
		const fallbackTitle = titleCa.trim() || 'Nova exposició';
		const resolvedSlug = exhibition?.slug ?? (slugifyClient(slug || fallbackTitle) || 'nova-exposicio');
		const draftImages =
			photos.length > 0
				? photos.map((p, idx) => ({
						file: p.existing?.file ?? `exhibitions/${resolvedSlug}-${idx}`,
						width: p.variants?.width ?? p.existing?.width ?? 1200,
						height: p.variants?.height ?? p.existing?.height ?? 800,
						source: p.existing?.source,
						r2Key: p.existing?.r2Key,
						ogR2Key: p.existing?.ogR2Key,
						alt: {
							ca: p.alt.ca.trim() || fallbackTitle,
							es: p.alt.es.trim() || titleEs.trim() || fallbackTitle,
							en: p.alt.en.trim() || titleEn.trim() || fallbackTitle,
						},
					}))
				: [{ file: `exhibitions/${resolvedSlug}-0`, width: 1200, height: 800, alt: { ca: fallbackTitle, es: fallbackTitle, en: fallbackTitle } }];

		const draftEx: ExhibitionContent = {
			slug: resolvedSlug,
			status: exhibition?.status ?? 'published',
			url: url.trim() || undefined,
			venue: {
				ca: venueCa.trim() || 'Barcelona',
				es: venueEs.trim() || venueCa.trim() || 'Barcelona',
				en: venueEn.trim() || venueCa.trim() || 'Barcelona',
			},
			title: {
				ca: fallbackTitle,
				es: titleEs.trim() || fallbackTitle,
				en: titleEn.trim() || fallbackTitle,
			},
			description: {
				ca: descCa.trim() || fallbackTitle,
				es: descEs.trim() || descCa.trim() || fallbackTitle,
				en: descEn.trim() || descCa.trim() || fallbackTitle,
			},
			meta: {
				ca: metaCa.trim() || descCa.trim().slice(0, 158),
				es: metaEs.trim() || (descEs.trim() || descCa.trim()).slice(0, 158),
				en: metaEn.trim() || (descEn.trim() || descCa.trim()).slice(0, 158),
			},
			images: draftImages,
		};

		return analyzeExhibitionSeo({
			exhibition: draftEx,
			rawFields: {
				title: { ca: titleCa, es: titleEs, en: titleEn },
				description: { ca: descCa, es: descEs, en: descEn },
				meta: { ca: metaCa, es: metaEs, en: metaEn },
			},
			images: toAuditImages(photos),
			catalogExhibitions,
		});
	}, [
		exhibition,
		slug,
		url,
		venueCa,
		venueEs,
		venueEn,
		titleCa,
		titleEs,
		titleEn,
		descCa,
		descEs,
		descEn,
		metaCa,
		metaEs,
		metaEn,
		photos,
		catalogExhibitions,
	]);

	const submitWithStatus = async (status: ContentLifecycleStatus) => {
		setError('');
		if (!titleCa.trim() || !venueCa.trim() || !descCa.trim()) {
			setError('Cal indicar títol, lloc i descripció en català.');
			return;
		}
		if (photos.length === 0) {
			setError('Cal almenys una fotografia.');
			return;
		}
		const resolvedSlug = exhibition?.slug ?? (slugifyClient(slug || titleCa) || 'exposicio');
		setBusy(true);
		try {
			const fallbackTitle = {
				ca: titleCa.trim(),
				es: titleEs.trim() || titleCa.trim(),
				en: titleEn.trim() || titleCa.trim(),
			};
			const images = await finalizePhotosForSave({
				photos,
				entityType: 'exhibitions',
				entityId: resolvedSlug,
				fallbackTitle,
			});
			const payload: Partial<ExhibitionContent> = {
				slug: resolvedSlug,
				status,
				url: url.trim() || undefined,
				venue: {
					ca: venueCa.trim(),
					es: venueEs.trim() || venueCa.trim(),
					en: venueEn.trim() || venueCa.trim(),
				},
				title: fallbackTitle,
				description: {
					ca: descCa.trim(),
					es: descEs.trim() || descCa.trim(),
					en: descEn.trim() || descCa.trim(),
				},
				meta:
					metaCa.trim() || metaEs.trim() || metaEn.trim()
						? {
								ca: metaCa.trim(),
								es: metaEs.trim(),
								en: metaEn.trim(),
							}
						: undefined,
				images,
			};
			const saved = isEdit && exhibition ? await updateExhibition(exhibition.slug, payload) : await createExhibition(payload);
			await onSaved(saved);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No s’ha pogut desar l’exposició.');
		} finally {
			setBusy(false);
		}
	};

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
					<button type="button" className="btn" disabled={busy} onClick={() => submitWithStatus('draft')}>Esborrany</button>
					<button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitWithStatus('published')}>
						{busy ? 'Desant…' : 'Publicar'}
					</button>
				</div>
			</div>

			{error && <p className="status-banner" data-tone="error" role="alert">{error}</p>}

			<div className="editor-layout">
				<div className="stack-lg">
					<section className="admin-card stack-md">
						<div className="grid-2">
							<label className="field">
								<span className="field-label">Títol (CA)</span>
								<input data-field-key="title.ca" value={titleCa} onChange={(e) => setTitleCa(e.target.value)} onBlur={() => { if (!slug.trim() && titleCa.trim()) setSlug(slugifyClient(titleCa)); }} required />
							</label>
							<label className="field">
								<span className="field-label">Lloc (CA)</span>
								<input data-field-key="venue.ca" value={venueCa} onChange={(e) => setVenueCa(e.target.value)} required />
							</label>
						</div>
						<div className="grid-2">
							<label className="field">
								<span className="field-label">Slug URL</span>
								<input data-field-key="slug.ca" value={slug} onChange={(e) => setSlug(e.target.value)} disabled={isEdit} required />
							</label>
							<label className="field">
								<span className="field-label">Web externa (opcional)</span>
								<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
							</label>
						</div>
						<label className="field">
							<span className="field-label">Descripció (CA)</span>
							<textarea data-field-key="description.ca" rows={4} value={descCa} onChange={(e) => setDescCa(e.target.value)} required />
						</label>
						<label className="field">
							<span className="field-label">Meta descripció SEO (CA)</span>
							<input data-field-key="meta.ca" value={metaCa} onChange={(e) => setMetaCa(e.target.value)} placeholder="Opcional · Si es deixa buit, es resumeix de la descripció" />
						</label>
					</section>

					<section className="admin-card stack-md" data-field-key="photos">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Fotografies</h2>
						<ImageManager photos={photos} onChange={setPhotos} />
					</section>

					<section className="admin-card stack-md">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Traduccions (ES / EN)</h2>
						<div className="grid-2">
							<label className="field"><span className="field-label">Títol (ES)</span><input data-field-key="title.es" value={titleEs} onChange={(e) => setTitleEs(e.target.value)} /></label>
							<label className="field"><span className="field-label">Títol (EN)</span><input data-field-key="title.en" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} /></label>
							<label className="field"><span className="field-label">Lloc (ES)</span><input value={venueEs} onChange={(e) => setVenueEs(e.target.value)} /></label>
							<label className="field"><span className="field-label">Lloc (EN)</span><input value={venueEn} onChange={(e) => setVenueEn(e.target.value)} /></label>
						</div>
						<label className="field"><span className="field-label">Descripció (ES)</span><textarea data-field-key="description.es" rows={3} value={descEs} onChange={(e) => setDescEs(e.target.value)} /></label>
						<label className="field"><span className="field-label">Descripció (EN)</span><textarea data-field-key="description.en" rows={3} value={descEn} onChange={(e) => setDescEn(e.target.value)} /></label>
						<div className="grid-2">
							<label className="field"><span className="field-label">Meta descripció SEO (ES)</span><input data-field-key="meta.es" value={metaEs} onChange={(e) => setMetaEs(e.target.value)} placeholder="Opcional" /></label>
							<label className="field"><span className="field-label">Meta descripció SEO (EN)</span><input data-field-key="meta.en" value={metaEn} onChange={(e) => setMetaEn(e.target.value)} placeholder="Opcional" /></label>
						</div>
					</section>
				</div>

				<aside className="stack-lg">
					<SeoAuditPanel
						report={seoReport}
						previewImageUrl={photos[0]?.previewUrl}
						onFocusField={focusFieldByKey}
					/>
					{isEdit && exhibition && (
						<RevisionHistory
							entityType="exhibition"
							entityId={exhibition.slug}
							onReverted={async () => {
								await onSaved(exhibition);
							}}
						/>
					)}
				</aside>
			</div>
		</div>
	);
}
