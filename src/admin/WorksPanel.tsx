import React, { useEffect, useMemo, useState } from 'react';
import type { ContentLifecycleStatus, FeaturedSlot, ShopStatus, SiteSnapshot, WorkContent } from '@/lib/content';
import type { Locale } from '@/i18n';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import {
	createWork,
	deleteRedirect,
	listRedirects,
	listWorks,
	patchWorkShop,
	previewImageSrc,
	reorderWorks,
	setWorkStatus,
	updateWork,
	type SlugRedirectEntry,
} from './api';
import { finalizePhotosForSave, fromContentImages, ImageManager, type EditablePhoto } from './ImageManager';
import { LivePreviewPane, type PreviewRouteOption } from './LivePreviewPane';
import { slugifyClient } from './media-processor';
import { RevisionHistory } from './RevisionList';
import { analyzeWorkSeo, toAuditImages } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';
import { SpellcheckField } from './SpellcheckField';
import { useAdminSnapshot, useWorkspaceViewMode } from './useAdminSnapshot';

const DRAFT_PLACEHOLDER_SVG =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='1200'%3E%3Crect width='100%25' height='100%25' fill='%23d7d9ce'/%3E%3C/svg%3E";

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

const SHOP_STATUS_LABELS: Record<ShopStatus, string> = {
	available: 'Disponible',
	reserved: 'Reservada',
	sold: 'Venuda',
	made_to_order: 'Fet per encàrrec',
	inquiry: 'A consultar',
};

const LIFECYCLE_LABELS: Record<ContentLifecycleStatus, string> = {
	published: 'Publicada',
	draft: 'Esborrany',
	archived: 'Arxivada',
};

type FormMode = { kind: 'list' } | { kind: 'edit'; work?: WorkContent };

export function WorksPanel() {
	const [works, setWorks] = useState<WorkContent[]>([]);
	const [redirects, setRedirects] = useState<SlugRedirectEntry[]>([]);
	const [filter, setFilter] = useState<'all' | ContentLifecycleStatus>('all');
	const [query, setQuery] = useState('');
	const [loading, setLoading] = useState(true);
	const [mode, setMode] = useState<FormMode>({ kind: 'list' });
	const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'ok' | 'error' | 'warn' } | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);

	const loadAll = async () => {
		setLoading(true);
		try {
			const [w, r] = await Promise.all([listWorks(), listRedirects()]);
			setWorks(w);
			setRedirects(r);
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'Error carregant les peces.', tone: 'error' });
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void loadAll();
	}, []);

	const visible = works.filter((work) => {
		if (filter !== 'all' && (work.status ?? 'published') !== filter) return false;
		if (query.trim()) {
			const q = query.trim().toLowerCase();
			return (
				work.title.ca.toLowerCase().includes(q) ||
				work.slugs.ca.toLowerCase().includes(q) ||
				work.id.toLowerCase().includes(q)
			);
		}
		return true;
	});

	const handleMove = async (index: number, dir: -1 | 1) => {
		const target = index + dir;
		if (target < 0 || target >= works.length) return;
		const copy = [...works];
		[copy[index], copy[target]] = [copy[target], copy[index]];
		setWorks(copy);
		try {
			const saved = await reorderWorks(copy.map((w) => w.id));
			setWorks(saved);
			setStatusBanner({ text: 'Ordre actualitzat.', tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'No s’ha pogut desar l’ordre.', tone: 'error' });
			void loadAll();
		}
	};

	const handleQuickShopStatus = async (work: WorkContent, nextStatus: ShopStatus) => {
		setBusyId(work.id);
		try {
			const updated = await patchWorkShop(work.id, { status: nextStatus });
			setWorks((curr) => curr.map((item) => (item.id === work.id ? updated : item)));
			setStatusBanner({ text: `«${updated.title.ca}» marcada com a ${SHOP_STATUS_LABELS[nextStatus].toLowerCase()}.`, tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'Error actualitzant l’estat de botiga.', tone: 'error' });
		} finally {
			setBusyId(null);
		}
	};

	const handleLifecycleChange = async (work: WorkContent, nextStatus: ContentLifecycleStatus) => {
		setBusyId(work.id);
		try {
			const updated = await setWorkStatus(work.id, nextStatus);
			setWorks((curr) => curr.map((item) => (item.id === work.id ? updated : item)));
			setStatusBanner({ text: `«${updated.title.ca}» → ${LIFECYCLE_LABELS[nextStatus]}.`, tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'Error canviant l’estat.', tone: 'error' });
		} finally {
			setBusyId(null);
		}
	};

	if (mode.kind === 'edit') {
		return (
			<WorkForm
				work={mode.work}
				catalogWorks={works}
				redirects={redirects}
				onBack={() => setMode({ kind: 'list' })}
				onSaved={async (savedWork) => {
					await loadAll();
					setStatusBanner({ text: `Peça «${savedWork.title.ca}» desada correctament.`, tone: 'ok' });
					setMode({ kind: 'list' });
				}}
			/>
		);
	}

	return (
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<h1 className="admin-title">Obra i Botiga</h1>
					<p className="admin-subtitle">Afegeix peces, actualitza disponibilitat des del taller i ordena el catàleg.</p>
				</div>
				<button type="button" className="btn btn-primary" onClick={() => setMode({ kind: 'edit' })}>
					+ Nova peça
				</button>
			</div>

			{statusBanner && (
				<p className="status-banner" data-tone={statusBanner.tone} role="status" aria-live="polite">
					{statusBanner.text}
				</p>
			)}

			<div className="admin-toolbar">
				<div className="admin-pills">
					{(['all', 'published', 'draft', 'archived'] as const).map((key) => (
						<button
							key={key}
							type="button"
							className="pill-btn"
							aria-pressed={filter === key}
							onClick={() => setFilter(key)}
						>
							{key === 'all' ? 'Totes' : LIFECYCLE_LABELS[key]}
						</button>
					))}
				</div>
				<label className="field" style={{ minWidth: '14rem' }}>
					<span className="sr-only">Cercar peça</span>
					<input
						type="search"
						spellCheck={false}
						placeholder="Cercar per títol o slug…"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</label>
			</div>

			{loading ? (
				<p className="field-hint">Carregant catàleg…</p>
			) : visible.length === 0 ? (
				<div className="admin-card">
					<p className="field-hint" style={{ margin: 0 }}>No hi ha peces que coincideixin amb aquest filtre.</p>
				</div>
			) : (
				<div className="work-rows">
					{visible.map((work) => {
						const fullIndex = works.findIndex((w) => w.id === work.id);
						const status = work.status ?? 'published';
						const cover = work.images[0];
						return (
							<article className="work-row" key={work.id}>
								{cover ? (
									<img className="work-row-thumb" src={previewImageSrc(cover)} alt={cover.alt.ca} />
								) : (
									<div className="work-row-thumb" />
								)}
								<div className="work-row-info">
									<h2 className="work-row-title">{work.title.ca}</h2>
									<div className="work-row-meta">
										<span className="tag" data-tone={status}>{LIFECYCLE_LABELS[status]}</span>
										{work.featuredSlot && (
											<span className="tag">
												{work.featuredSlot === 'primary' ? 'Portada principal' : 'Portada secundària'}
											</span>
										)}
										{work.shop.available && (
											<span>Botiga · {work.shop.price !== undefined ? `${work.shop.price} €` : 'A consultar'}</span>
										)}
										<span>/{work.slugs.ca}</span>
									</div>
								</div>
								<div className="work-row-controls">
									<label>
										<span className="sr-only">Estat botiga per a {work.title.ca}</span>
										<select
											className="inline-select"
											value={work.shop.status}
											disabled={busyId === work.id}
											onChange={(e) => handleQuickShopStatus(work, e.target.value as ShopStatus)}
										>
											{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
												<option key={sKey} value={sKey}>
													{SHOP_STATUS_LABELS[sKey]}
												</option>
											))}
										</select>
									</label>
									{filter === 'all' && !query && (
										<>
											<button type="button" className="btn btn-icon" disabled={fullIndex <= 0} aria-label="Pujar peça" onClick={() => handleMove(fullIndex, -1)}>↑</button>
											<button type="button" className="btn btn-icon" disabled={fullIndex >= works.length - 1} aria-label="Baixar peça" onClick={() => handleMove(fullIndex, 1)}>↓</button>
										</>
									)}
									<button type="button" className="btn" onClick={() => setMode({ kind: 'edit', work })}>
										Editar
									</button>
									{status !== 'archived' ? (
										<button
											type="button"
											className="btn btn-quiet"
											disabled={busyId === work.id}
											onClick={() => handleLifecycleChange(work, 'archived')}
										>
											Arxivar
										</button>
									) : (
										<button
											type="button"
											className="btn"
											disabled={busyId === work.id}
											onClick={() => handleLifecycleChange(work, 'published')}
										>
											Restaurar
										</button>
									)}
								</div>
							</article>
						);
					})}
				</div>
			)}

			{redirects.length > 0 && (
				<section className="admin-card stack-sm">
					<strong>Redireccions 301 actives ({redirects.length})</strong>
					<ul className="photo-list">
						{redirects.map((r) => (
							<li key={r.id} className="work-row-meta" style={{ justifyContent: 'space-between', padding: '0.35rem 0', borderBottom: '1px solid var(--hairline)' }}>
								<span>
									<code>[{r.locale}] /{r.oldSlug}</code> → <code>/{r.newSlug}</code>
								</span>
								<button
									type="button"
									className="btn btn-quiet"
									onClick={async () => {
										await deleteRedirect(r.id);
										setRedirects((curr) => curr.filter((x) => x.id !== r.id));
									}}
								>
									Eliminar
								</button>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	);
}

function WorkForm({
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
	const [titleCa, setTitleCa] = useState(work?.title.ca ?? '');
	const [titleEs, setTitleEs] = useState(work?.title.es ?? '');
	const [titleEn, setTitleEn] = useState(work?.title.en ?? '');
	const [descCa, setDescCa] = useState(work?.description.ca ?? '');
	const [descEs, setDescEs] = useState(work?.description.es ?? '');
	const [descEn, setDescEn] = useState(work?.description.en ?? '');
	const [metaCa, setMetaCa] = useState(work?.meta.ca ?? '');
	const [metaEs, setMetaEs] = useState(work?.meta.es ?? '');
	const [metaEn, setMetaEn] = useState(work?.meta.en ?? '');
	const [slugCa, setSlugCa] = useState(work?.slugs.ca ?? '');
	const [slugEs, setSlugEs] = useState(work?.slugs.es ?? '');
	const [slugEn, setSlugEn] = useState(work?.slugs.en ?? '');
	const [made, setMade] = useState<'hoji' | 'llotja'>(work?.made ?? 'hoji');
	const [madeAt, setMadeAt] = useState(work?.madeAt ?? '');
	const [category, setCategory] = useState(work?.category ?? '');
	const [size, setSize] = useState(work?.size ?? '');
	const [tagsCa, setTagsCa] = useState(work?.tags?.ca ?? '');
	const [tagsEs, setTagsEs] = useState(work?.tags?.es ?? '');
	const [tagsEn, setTagsEn] = useState(work?.tags?.en ?? '');
	const [showInGallery, setShowInGallery] = useState(work?.showInGallery ?? true);
	const [featuredSlot, setFeaturedSlot] = useState<'' | FeaturedSlot>(work?.featuredSlot ?? '');
	const [shopAvailable, setShopAvailable] = useState(work?.shop.available ?? false);
	const [shopStatus, setShopStatus] = useState<ShopStatus>(work?.shop.status ?? 'inquiry');
	const [price, setPrice] = useState(work?.shop.price !== undefined ? String(work.shop.price) : '');
	const [dimensions, setDimensions] = useState(work?.shop.dimensions ?? '');
	const [photos, setPhotos] = useState<EditablePhoto[]>(() => (work ? fromContentImages(work.images) : []));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [previewLocale, setPreviewLocale] = useState<Locale>('ca');
	const [activeField, setActiveField] = useState<string | null>(null);
	const baseSnapshot = useAdminSnapshot();
	const { isWide, viewMode, setViewMode } = useWorkspaceViewMode();

	const { draftWork, blobUrlMap } = useMemo(() => {
		const fallbackCa = titleCa.trim() || 'Nova peça';
		const resolvedId = work?.id ?? (slugifyClient(slugCa || fallbackCa) || 'nova-peca');
		const resolvedSlugCa = slugifyClient(slugCa || fallbackCa) || resolvedId;
		const blobs: Record<string, string> = {};

		const draftImages =
			photos.length > 0
				? photos.map((p, idx) => {
						const file = p.existing?.file ?? `works/${resolvedId}/draft-${idx}`;
						if (!p.existing || p.variants) {
							blobs[file] = p.previewUrl;
						}
						return {
							file,
							width: p.variants?.width ?? p.existing?.width ?? 1200,
							height: p.variants?.height ?? p.existing?.height ?? 1200,
							smallWidth: p.variants?.smallWidth ?? p.existing?.smallWidth,
							source: p.variants ? undefined : p.existing?.source,
							r2Key: p.variants ? undefined : p.existing?.r2Key,
							smallR2Key: p.variants ? undefined : p.existing?.smallR2Key,
							ogR2Key: p.variants ? undefined : p.existing?.ogR2Key,
							variants: p.variants ? undefined : p.existing?.variants,
							alt: {
								ca: p.alt.ca.trim() || fallbackCa,
								es: p.alt.es.trim() || titleEs.trim() || fallbackCa,
								en: p.alt.en.trim() || titleEn.trim() || fallbackCa,
							},
						};
					})
				: [
						(() => {
							const file = `works/${resolvedId}/draft-0`;
							blobs[file] = DRAFT_PLACEHOLDER_SVG;
							return { file, width: 1200, height: 1200, alt: { ca: fallbackCa, es: fallbackCa, en: fallbackCa } };
						})(),
					];

		const nextWork: WorkContent = {
			id: resolvedId,
			status: work?.status ?? 'published',
			showInGallery,
			featuredSlot: featuredSlot || undefined,
			slugs: {
				ca: resolvedSlugCa,
				es: slugifyClient(slugEs) || resolvedSlugCa,
				en: slugifyClient(slugEn) || resolvedSlugCa,
			},
			title: {
				ca: titleCa.trim() || fallbackCa,
				es: titleEs.trim() || titleCa.trim() || fallbackCa,
				en: titleEn.trim() || titleCa.trim() || fallbackCa,
			},
			description: {
				ca: descCa.trim() || fallbackCa,
				es: descEs.trim() || descCa.trim() || fallbackCa,
				en: descEn.trim() || descCa.trim() || fallbackCa,
			},
			meta: {
				ca: metaCa.trim() || descCa.trim().slice(0, 158),
				es: metaEs.trim() || (descEs.trim() || descCa.trim()).slice(0, 158),
				en: metaEn.trim() || (descEn.trim() || descCa.trim()).slice(0, 158),
			},
			made,
			madeAt: madeAt.trim() || undefined,
			category: (category || undefined) as WorkContent['category'],
			size: (size || undefined) as WorkContent['size'],
			images: draftImages,
			shop: {
				available: shopAvailable,
				status: shopStatus,
				price: price.trim() !== '' ? Number(price) : undefined,
				dimensions: dimensions.trim() || undefined,
			},
		};

		return { draftWork: nextWork, blobUrlMap: blobs };
	}, [
		work,
		titleCa,
		titleEs,
		titleEn,
		descCa,
		descEs,
		descEn,
		metaCa,
		metaEs,
		metaEn,
		slugCa,
		slugEs,
		slugEn,
		made,
		madeAt,
		category,
		size,
		showInGallery,
		featuredSlot,
		shopAvailable,
		shopStatus,
		price,
		dimensions,
		photos,
	]);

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
		if (shopAvailable) {
			list.push({
				label: 'Botiga',
				pathByLocale: {
					ca: `/botiga/article/${draftWork.slugs.ca}/`,
					es: `/es/tienda/articulo/${draftWork.slugs.es}/`,
					en: `/en/shop/article/${draftWork.slugs.en}/`,
				},
			});
		}
		if (featuredSlot) {
			list.push({
				label: 'Portada',
				pathByLocale: { ca: '/', es: '/es/', en: '/en/' },
			});
		}
		return list;
	}, [draftWork.slugs.ca, draftWork.slugs.es, draftWork.slugs.en, shopAvailable, featuredSlot]);

	const seoReport = useMemo(
		() =>
			analyzeWorkSeo({
				work: draftWork,
				rawFields: {
					title: { ca: titleCa, es: titleEs, en: titleEn },
					description: { ca: descCa, es: descEs, en: descEn },
					meta: { ca: metaCa, es: metaEs, en: metaEn },
				},
				images: toAuditImages(photos),
				catalogWorks,
				redirects,
				routeMode: shopAvailable ? 'shop' : 'gallery',
			}),
		[draftWork, titleCa, titleEs, titleEn, descCa, descEs, descEn, metaCa, metaEs, metaEn, photos, catalogWorks, redirects, shopAvailable],
	);

	const handleSelectField = (fieldKey: string) => {
		setActiveField(fieldKey);
		if (viewMode === 'preview') {
			setViewMode('edit');
		}
		window.requestAnimationFrame(() => focusFieldByKey(fieldKey));
	};

	const autoFillSlug = () => {
		if (!slugCa.trim() && titleCa.trim()) {
			setSlugCa(slugifyClient(titleCa));
		}
	};

	const slugChanged = Boolean(
		isEdit &&
			work &&
			(slugCa.trim() !== work.slugs.ca ||
				(slugEs.trim() && slugEs.trim() !== work.slugs.es) ||
				(slugEn.trim() && slugEn.trim() !== work.slugs.en)),
	);

	const submitWithStatus = async (targetStatus: ContentLifecycleStatus) => {
		setError('');
		if (!titleCa.trim()) {
			setError('Cal indicar el títol en català.');
			return;
		}
		if (!descCa.trim()) {
			setError('Cal indicar la descripció en català.');
			return;
		}
		if (photos.length === 0) {
			setError('Cal afegir almenys una fotografia.');
			return;
		}
		const resolvedId = work?.id ?? (slugifyClient(slugCa || titleCa) || 'peca');
		setBusy(true);
		try {
			const fallbackTitle = {
				ca: titleCa.trim(),
				es: titleEs.trim() || titleCa.trim(),
				en: titleEn.trim() || titleCa.trim(),
			};
			const images = await finalizePhotosForSave({
				photos,
				entityType: 'works',
				entityId: resolvedId,
				fallbackTitle,
			});

			const payload: Partial<WorkContent> = {
				...(work ? { id: work.id } : { id: resolvedId }),
				status: targetStatus,
				showInGallery,
				featuredSlot: featuredSlot || undefined,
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
				slugs: {
					ca: slugifyClient(slugCa || titleCa),
					es: slugifyClient(slugEs || slugCa || titleCa),
					en: slugifyClient(slugEn || slugCa || titleCa),
				},
				made,
				madeAt: madeAt.trim() || undefined,
				category: (category || undefined) as WorkContent['category'],
				size: (size || undefined) as WorkContent['size'],
				tags: tagsCa.trim()
					? {
							ca: tagsCa.trim(),
							es: tagsEs.trim() || tagsCa.trim(),
							en: tagsEn.trim() || tagsCa.trim(),
						}
					: undefined,
				images,
				shop: {
					available: shopAvailable,
					status: shopStatus,
					price: price.trim() !== '' ? Number(price) : undefined,
					dimensions: dimensions.trim() || undefined,
				},
			};

			const saved = isEdit && work ? await updateWork(work.id, payload) : await createWork(payload);
			await onSaved(saved);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No s’ha pogut desar la peça.');
		} finally {
			setBusy(false);
		}
	};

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
						<SpellcheckField
							label="Títol (CA)"
							locale="ca"
							fieldKey="title.ca"
							value={titleCa}
							onChange={setTitleCa}
							onBlur={autoFillSlug}
							required
						/>
						<SpellcheckField
							label="Descripció (CA)"
							locale="ca"
							multiline
							rows={4}
							fieldKey="description.ca"
							value={descCa}
							onChange={setDescCa}
							required
						/>
						<SpellcheckField
							label="Meta descripció SEO (CA)"
							locale="ca"
							fieldKey="meta.ca"
							value={metaCa}
							onChange={setMetaCa}
							placeholder="Opcional · Si es deixa buit, es resumeix de la descripció"
						/>
						<div className="grid-3">
							<label className="field">
								<span className="field-label">Slug URL (CA)</span>
								<input spellCheck={false} data-field-key="slug.ca" value={slugCa} onChange={(e) => setSlugCa(e.target.value)} placeholder="gerro-nou" />
							</label>
							<label className="field">
								<span className="field-label">Slug URL (ES)</span>
								<input spellCheck={false} data-field-key="slug.es" value={slugEs} onChange={(e) => setSlugEs(e.target.value)} placeholder="Opcional" />
							</label>
							<label className="field">
								<span className="field-label">Slug URL (EN)</span>
								<input spellCheck={false} data-field-key="slug.en" value={slugEn} onChange={(e) => setSlugEn(e.target.value)} placeholder="Opcional" />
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
							<SpellcheckField label="Títol (ES)" locale="es" fieldKey="title.es" value={titleEs} onChange={setTitleEs} />
							<SpellcheckField label="Títol (EN)" locale="en" fieldKey="title.en" value={titleEn} onChange={setTitleEn} />
						</div>
						<SpellcheckField label="Descripció (ES)" locale="es" multiline rows={3} fieldKey="description.es" value={descEs} onChange={setDescEs} />
						<SpellcheckField label="Descripció (EN)" locale="en" multiline rows={3} fieldKey="description.en" value={descEn} onChange={setDescEn} />
						<div className="grid-2">
							<SpellcheckField label="Meta descripció SEO (ES)" locale="es" fieldKey="meta.es" value={metaEs} onChange={setMetaEs} placeholder="Opcional" />
							<SpellcheckField label="Meta descripció SEO (EN)" locale="en" fieldKey="meta.en" value={metaEn} onChange={setMetaEn} placeholder="Opcional" />
						</div>
						<div className="grid-3">
							<label className="field">
								<span className="field-label">Etiquetes (CA)</span>
								<input lang="ca" spellCheck value={tagsCa} onChange={(e) => setTagsCa(e.target.value)} placeholder="blau, gres" />
							</label>
							<label className="field">
								<span className="field-label">Etiquetes (ES)</span>
								<input lang="es" spellCheck value={tagsEs} onChange={(e) => setTagsEs(e.target.value)} />
							</label>
							<label className="field">
								<span className="field-label">Etiquetes (EN)</span>
								<input lang="en" spellCheck value={tagsEn} onChange={(e) => setTagsEn(e.target.value)} />
							</label>
						</div>
					</section>
				</div>

				<aside className="stack-lg">
					<section className="admin-card stack-md">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Catalogació i portada</h2>
						<label className="field">
							<span className="field-label">Taller</span>
							<select value={made} onChange={(e) => setMade(e.target.value as 'hoji' | 'llotja')}>
								<option value="hoji">Taller de Hoji</option>
								<option value="llotja">La Llotja</option>
							</select>
						</label>
						<div className="grid-2">
							<label className="field">
								<span className="field-label">Categoria</span>
								<select value={category} onChange={(e) => setCategory(e.target.value)}>
									<option value="">Cap</option>
									{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
								</select>
							</label>
							<label className="field">
								<span className="field-label">Mida</span>
								<select value={size} onChange={(e) => setSize(e.target.value)}>
									<option value="">Cap</option>
									{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
								</select>
							</label>
						</div>
						<label className="field">
							<span className="field-label">Data de fabricació</span>
							<input type="date" value={madeAt} onChange={(e) => setMadeAt(e.target.value)} />
						</label>
						<label className="check-row">
							<input type="checkbox" checked={showInGallery} onChange={(e) => setShowInGallery(e.target.checked)} />
							<span>Mostrar a la pàgina Galeria</span>
						</label>
						<label className="field">
							<span className="field-label">Destacat a la portada</span>
							<select value={featuredSlot} onChange={(e) => setFeaturedSlot(e.target.value as '' | FeaturedSlot)}>
								<option value="">No destacada</option>
								<option value="primary">Imatge principal</option>
								<option value="secondary">Imatge secundària</option>
							</select>
						</label>
					</section>

					<section className="admin-card stack-md" data-field-key="shop">
						<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>Botiga</h2>
						<label className="check-row">
							<input type="checkbox" checked={shopAvailable} onChange={(e) => setShopAvailable(e.target.checked)} />
							<span>Visible a la botiga</span>
						</label>
						<label className="field">
							<span className="field-label">Disponibilitat</span>
							<select value={shopStatus} onChange={(e) => setShopStatus(e.target.value as ShopStatus)}>
								{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
									<option key={sKey} value={sKey}>{SHOP_STATUS_LABELS[sKey]}</option>
								))}
							</select>
						</label>
						<label className="field">
							<span className="field-label">Preu (€ enter)</span>
							<input type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Buit = A consultar" />
						</label>
						<label className="field">
							<span className="field-label">Mides</span>
							<input spellCheck={false} data-field-key="dimensions" value={dimensions} onChange={(e) => setDimensions(e.target.value)} placeholder="Ø 12 · 20 cm" />
						</label>
					</section>

					<SeoAuditPanel
						report={seoReport}
						previewImageUrl={photos[0]?.previewUrl}
						onFocusField={handleSelectField}
					/>

					{isEdit && work && (
						<RevisionHistory
							entityType="work"
							entityId={work.id}
							onReverted={async () => {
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
