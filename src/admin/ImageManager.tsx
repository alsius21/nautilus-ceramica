import React, { useEffect, useRef, useState } from 'react';
import type { ContentImage, LocalizedText } from '@/lib/content';
import { previewImageSrc, uploadMedia } from './api';
import { processImageVariants, type ProcessedMediaVariants } from './media-processor';

export type EditablePhoto = {
	uid: string;
	existing?: ContentImage;
	sourceUrl: string;
	sourceBlob?: Blob;
	previewUrl: string;
	variants?: ProcessedMediaVariants;
	cropped?: boolean;
	alt: LocalizedText;
};

type CropRect = { x: number; y: number; w: number; h: number };
type CropState = { uid: string; sourceUrl: string; sourceBlob?: Blob; aspect: number; imgW: number; imgH: number; box: CropRect };
type CropDrag = { mode: 'move' | 'resize'; corner: string; startX: number; startY: number; box: CropRect };

const CROP_MIN = 32;

function resetCrop(state: CropState, imgW = state.imgW, imgH = state.imgH): CropState {
	if (!imgW || !imgH) return { ...state, imgW, imgH };
	let w = imgW;
	let h = imgH;
	if (state.aspect) {
		if (imgW / imgH > state.aspect) {
			h = imgH * 0.92;
			w = h * state.aspect;
		} else {
			w = imgW * 0.92;
			h = w / state.aspect;
		}
	}
	return { ...state, imgW, imgH, box: { x: (imgW - w) / 2, y: (imgH - h) / 2, w, h } };
}

function resizedCrop(corner: string, start: CropRect, dx: number, dy: number, aspect: number, imgW: number, imgH: number): CropRect {
	let left = start.x;
	let top = start.y;
	let right = start.x + start.w;
	let bottom = start.y + start.h;
	if (corner.includes('e')) right = Math.min(imgW, Math.max(left + CROP_MIN, right + dx));
	if (corner.includes('w')) left = Math.max(0, Math.min(right - CROP_MIN, left + dx));
	if (corner.includes('s')) bottom = Math.min(imgH, Math.max(top + CROP_MIN, bottom + dy));
	if (corner.includes('n')) top = Math.max(0, Math.min(bottom - CROP_MIN, top + dy));
	let w = right - left;
	let h = bottom - top;
	if (aspect) {
		if (w / h > aspect) h = w / aspect;
		else w = h * aspect;
		if (corner.includes('w')) left = right - w;
		if (corner.includes('n')) top = bottom - h;
		if (left < 0) { left = 0; w = right; h = w / aspect; if (corner.includes('n')) top = bottom - h; }
		if (top < 0) { top = 0; h = bottom; w = h * aspect; if (corner.includes('w')) left = right - w; }
		if (left + w > imgW) { w = imgW - left; h = w / aspect; if (corner.includes('n')) top = bottom - h; }
		if (top + h > imgH) { h = imgH - top; w = h * aspect; if (corner.includes('w')) left = right - w; }
	}
	return { x: Math.max(0, left), y: Math.max(0, top), w: Math.max(CROP_MIN, w), h: Math.max(CROP_MIN, h) };
}

export function fromContentImages(images: readonly ContentImage[]): EditablePhoto[] {
	return images.map((image, index) => {
		const url = previewImageSrc(image);
		return {
			uid: `existing-${index}-${image.file}`,
			existing: image,
			sourceUrl: url,
			previewUrl: url,
			alt: { ...image.alt },
		};
	});
}

export async function finalizePhotosForSave({
	photos,
	entityType,
	entityId,
	fallbackTitle,
}: {
	photos: readonly EditablePhoto[];
	entityType: 'works' | 'exhibitions';
	entityId: string;
	fallbackTitle: LocalizedText;
}): Promise<ContentImage[]> {
	const result: ContentImage[] = [];
	for (let index = 0; index < photos.length; index += 1) {
		const photo = photos[index];
		const altCa = photo.alt.ca.trim() || (index === 0 ? fallbackTitle.ca : `${fallbackTitle.ca} — detall ${index}`);
		const alt: LocalizedText = {
			ca: altCa,
			es: photo.alt.es.trim() || (index === 0 ? fallbackTitle.es || altCa : `${fallbackTitle.es || altCa} — detalle ${index}`),
			en: photo.alt.en.trim() || (index === 0 ? fallbackTitle.en || altCa : `${fallbackTitle.en || altCa} — detail ${index}`),
		};

		if (photo.existing && !photo.variants) {
			result.push({ ...photo.existing, alt });
			continue;
		}

		const variants = photo.variants ?? (await processImageVariants(photo.sourceUrl, undefined, photo.sourceBlob));
		const uploaded = await uploadMedia({
			entityType,
			entityId,
			fullBlob: variants.fullBlob,
			smallBlob: variants.smallBlob,
			ogBlob: variants.ogBlob,
			width: variants.width,
			height: variants.height,
			smallWidth: variants.smallWidth,
			variants: variants.variants,
		});
		result.push({ ...uploaded, alt });
	}
	return result;
}

export function ImageManager({
	photos,
	onChange,
}: {
	photos: EditablePhoto[];
	onChange: React.Dispatch<React.SetStateAction<EditablePhoto[]>>;
}) {
	const [crop, setCrop] = useState<CropState | null>(null);
	const [cropBusy, setCropBusy] = useState(false);
	const [cropError, setCropError] = useState('');
	const dragRef = useRef<CropDrag | null>(null);

	useEffect(() => {
		if (!crop) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setCrop(null);
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, [crop]);

	const addFiles = (files: FileList | null) => {
		if (!files) return;
		const added: EditablePhoto[] = Array.from(files)
			.filter((file) => file.type.startsWith('image/'))
			.map((file) => {
				const url = URL.createObjectURL(file);
				return {
					uid: `new-${crypto.randomUUID()}`,
					sourceUrl: url,
					sourceBlob: file,
					previewUrl: url,
					alt: { ca: '', es: '', en: '' },
				};
			});
		if (added.length > 0) onChange((current) => [...current, ...added]);
	};

	const movePhoto = (index: number, dir: -1 | 1) => {
		onChange((current) => {
			const target = index + dir;
			if (target < 0 || target >= current.length) return current;
			const copy = [...current];
			[copy[index], copy[target]] = [copy[target], copy[index]];
			return copy;
		});
	};

	const removePhoto = (index: number) => {
		onChange((current) => current.filter((_, i) => i !== index));
	};

	const openCrop = (photo: EditablePhoto) => {
		setCropError('');
		setCrop({ uid: photo.uid, sourceUrl: photo.sourceUrl, sourceBlob: photo.sourceBlob, aspect: 0, imgW: 0, imgH: 0, box: { x: 0, y: 0, w: 0, h: 0 } });
	};

	const applyCrop = async () => {
		if (!crop || !crop.imgW || !crop.imgH || cropBusy) return;
		setCropBusy(true);
		setCropError('');
		try {
			const rect = {
				x: crop.box.x / crop.imgW,
				y: crop.box.y / crop.imgH,
				w: crop.box.w / crop.imgW,
				h: crop.box.h / crop.imgH,
			};
			const variants = await processImageVariants(crop.sourceUrl, rect, crop.sourceBlob);
			onChange((current) =>
				current.map((photo) =>
					photo.uid === crop.uid
						? { ...photo, previewUrl: variants.previewUrl, variants, cropped: true }
						: photo,
				),
			);
			setCrop(null);
		} catch (err) {
			setCropError(err instanceof Error ? err.message : 'Error en aplicar el retall.');
		} finally {
			setCropBusy(false);
		}
	};

	return (
		<div className="stack-md">
			<label
				className="dropzone"
				onDragOver={(e) => e.preventDefault()}
				onDrop={(e) => {
					e.preventDefault();
					addFiles(e.dataTransfer.files);
				}}
			>
				<input
					type="file"
					accept="image/*"
					multiple
					onChange={(e) => {
						addFiles(e.target.files);
						e.currentTarget.value = '';
					}}
				/>
				<strong>Afegir fotografies</strong>
				<span className="field-hint">WebP/JPEG/PNG · Es generaran automàticament variants WebP i targeta OG 1200×630.</span>
			</label>

			<ul className="photo-list">
				{photos.map((photo, index) => (
					<li className="photo-item" key={photo.uid}>
						<img src={photo.previewUrl} alt="" />
						<div className="stack-sm">
							<div className="work-row-meta">
								{index === 0 && <span className="tag" data-tone="published">Portada</span>}
								{photo.cropped && <span className="tag">Retallada</span>}
								{photo.variants && (
									<>
										<span className="tag">{photo.variants.width}×{photo.variants.height} px</span>
										{photo.variants.variants.length > 0 && (
											<span className="tag">
												{photo.variants.variants.map((v) => `${v.width}w`).join(' · ')} · {photo.variants.width}w · OG
											</span>
										)}
										<span className="tag">{Math.round(photo.variants.totalBytes / 1024)} KB</span>
									</>
								)}
								{photo.existing?.width && !photo.variants && (
									<>
										<span className="tag">{photo.existing.width}×{photo.existing.height} px</span>
										{photo.existing.variants && photo.existing.variants.length > 0 && (
											<span className="tag">
												{photo.existing.variants.map((v) => `${v.width}w`).join(' · ')} · {photo.existing.width}w
											</span>
										)}
									</>
								)}
							</div>
							<div className="grid-3">
								<label className="field">
									<span className="field-label">Alt (CA)</span>
									<input
										type="text"
										data-field-key={`images.${index}.alt.ca`}
										value={photo.alt.ca}
										onChange={(e) => {
											const val = e.target.value;
											onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, ca: val } } : p)));
										}}
									/>
								</label>
								<label className="field">
									<span className="field-label">Alt (ES)</span>
									<input
										type="text"
										data-field-key={`images.${index}.alt.es`}
										value={photo.alt.es}
										onChange={(e) => {
											const val = e.target.value;
											onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, es: val } } : p)));
										}}
									/>
								</label>
								<label className="field">
									<span className="field-label">Alt (EN)</span>
									<input
										type="text"
										data-field-key={`images.${index}.alt.en`}
										value={photo.alt.en}
										onChange={(e) => {
											const val = e.target.value;
											onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, en: val } } : p)));
										}}
									/>
								</label>
							</div>
							<div>
								<button type="button" className="btn btn-quiet" onClick={() => openCrop(photo)}>
									{photo.cropped ? 'Tornar a retallar' : 'Retallar'}
								</button>
							</div>
						</div>
						<div className="photo-item-actions stack-sm">
							<button type="button" className="btn btn-icon" disabled={index === 0} aria-label="Pujar foto" onClick={() => movePhoto(index, -1)}>↑</button>
							<button type="button" className="btn btn-icon" disabled={index === photos.length - 1} aria-label="Baixar foto" onClick={() => movePhoto(index, 1)}>↓</button>
							<button type="button" className="btn btn-icon btn-danger" aria-label="Treure foto" onClick={() => removePhoto(index)}>×</button>
						</div>
					</li>
				))}
			</ul>

			{crop && (
				<div className="crop-layer" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setCrop(null); }}>
					<div className="crop-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-crop-title">
						<div className="admin-toolbar" style={{ marginBottom: 0 }}>
							<h3 id="admin-crop-title" style={{ margin: 0, fontFamily: 'var(--display)', fontSize: '1.5rem', fontWeight: 400 }}>Retallar imatge</h3>
							<div className="admin-pills">
								{[
									[0, 'Lliure'],
									[1, '1:1'],
									[0.8, '4:5'],
									[0.75, '3:4'],
									[1.7778, '16:9'],
								].map(([aspect, label]) => (
									<button
										key={String(aspect)}
										type="button"
										className="pill-btn"
										aria-pressed={crop.aspect === Number(aspect)}
										onClick={() => setCrop((curr) => (curr ? resetCrop({ ...curr, aspect: Number(aspect) }) : curr))}
									>
										{label}
									</button>
								))}
							</div>
						</div>
						<div className="crop-stage">
							<div className="crop-frame">
								<img
									src={crop.sourceUrl}
									alt=""
									crossOrigin="anonymous"
									draggable={false}
									onLoad={(e) => {
										const { clientWidth, clientHeight } = e.currentTarget;
										setCrop((curr) => (curr ? resetCrop(curr, clientWidth, clientHeight) : curr));
									}}
								/>
								<div
									className="crop-box"
									style={{ left: crop.box.x, top: crop.box.y, width: crop.box.w, height: crop.box.h }}
									onPointerDown={(e) => {
										const handle = (e.target as HTMLElement).dataset.handle ?? '';
										dragRef.current = {
											mode: handle ? 'resize' : 'move',
											corner: handle,
											startX: e.clientX,
											startY: e.clientY,
											box: { ...crop.box },
										};
										e.currentTarget.setPointerCapture(e.pointerId);
										e.preventDefault();
									}}
									onPointerMove={(e) => {
										const drag = dragRef.current;
										if (!drag) return;
										setCrop((curr) => {
											if (!curr) return curr;
											const dx = e.clientX - drag.startX;
											const dy = e.clientY - drag.startY;
											const box =
												drag.mode === 'move'
													? {
															...drag.box,
															x: Math.max(0, Math.min(curr.imgW - drag.box.w, drag.box.x + dx)),
															y: Math.max(0, Math.min(curr.imgH - drag.box.h, drag.box.y + dy)),
														}
													: resizedCrop(drag.corner, drag.box, dx, dy, curr.aspect, curr.imgW, curr.imgH);
											return { ...curr, box };
										});
									}}
									onPointerUp={(e) => {
										dragRef.current = null;
										if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
									}}
								>
									{['nw', 'ne', 'sw', 'se'].map((handle) => (
										<span className="crop-h" data-handle={handle} key={handle} />
									))}
								</div>
							</div>
						</div>
						{cropError && <p className="status-banner" data-tone="error" role="alert">{cropError}</p>}
						<div className="admin-actions-bar" style={{ justifyContent: 'flex-end' }}>
							<button type="button" className="btn" onClick={() => setCrop(null)}>Cancel·lar</button>
							<button type="button" className="btn btn-primary" disabled={cropBusy} onClick={applyCrop}>
								{cropBusy ? 'Processant…' : 'Aplicar retall'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
