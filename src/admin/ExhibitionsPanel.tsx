import React, { useEffect, useState } from 'react';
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
	onBack,
	onSaved,
}: {
	exhibition?: ExhibitionContent;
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
	const [photos, setPhotos] = useState<EditablePhoto[]>(() => (exhibition ? fromContentImages(exhibition.images) : []));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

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
								<input value={titleCa} onChange={(e) => setTitleCa(e.target.value)} onBlur={() => { if (!slug.trim() && titleCa.trim()) setSlug(slugifyClient(titleCa)); }} required />
							</label>
							<label className="field">
								<span className="field-label">Lloc (CA)</span>
								<input value={venueCa} onChange={(e) => setVenueCa(e.target.value)} required />
							</label>
						</div>
						<div className="grid-2">
							<label className="field">
								<span className="field-label">Slug URL</span>
								<input value={slug} onChange={(e) => setSlug(e.target.value)} disabled={isEdit} required />
							</label>
							<label className="field">
								<span className="field-label">Web externa (opcional)</span>
								<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
							</label>
						</div>
						<label className="field">
							<span className="field-label">Descripció (CA)</span>
							<textarea rows={4} value={descCa} onChange={(e) => setDescCa(e.target.value)} required />
						</label>
					</section>

					<section className="admin-card stack-md">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Fotografies</h2>
						<ImageManager photos={photos} onChange={setPhotos} />
					</section>

					<section className="admin-card stack-md">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Traduccions (ES / EN)</h2>
						<div className="grid-2">
							<label className="field"><span className="field-label">Títol (ES)</span><input value={titleEs} onChange={(e) => setTitleEs(e.target.value)} /></label>
							<label className="field"><span className="field-label">Títol (EN)</span><input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} /></label>
							<label className="field"><span className="field-label">Lloc (ES)</span><input value={venueEs} onChange={(e) => setVenueEs(e.target.value)} /></label>
							<label className="field"><span className="field-label">Lloc (EN)</span><input value={venueEn} onChange={(e) => setVenueEn(e.target.value)} /></label>
						</div>
						<label className="field"><span className="field-label">Descripció (ES)</span><textarea rows={3} value={descEs} onChange={(e) => setDescEs(e.target.value)} /></label>
						<label className="field"><span className="field-label">Descripció (EN)</span><textarea rows={3} value={descEn} onChange={(e) => setDescEn(e.target.value)} /></label>
					</section>
				</div>

				<aside className="stack-lg">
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
