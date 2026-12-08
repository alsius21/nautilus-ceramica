import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Crop, ImagePlus, Trash2 } from 'lucide-react';
import type { ContentImage, LocalizedText } from '@/lib/content';
import { previewImageSrc, uploadMedia } from './api';
import { processImageVariants, type ProcessedMediaVariants } from './media-processor';
import { SpellcheckField } from './spellcheck-field';
import { AdminDialog } from './ui/admin-dialog';
import { Alert } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { SegmentedControl, SegmentedOption } from './ui/segmented-control';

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
			[copy[index], copy[target]] = [copy[target]!, copy[index]!];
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
		<div className="space-y-4">
			<label
				className="relative grid place-items-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-background/70 px-4 py-6 text-center cursor-pointer transition-colors hover:border-accent hover:bg-muted/40"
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
					className="sr-only"
					onChange={(e) => {
						addFiles(e.target.files);
						e.currentTarget.value = '';
					}}
				/>
				<ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />
				<span className="text-sm font-semibold text-foreground">Afegir fotografies</span>
				<span className="text-xs text-muted-foreground">
					WebP/JPEG/PNG · Es generaran automàticament variants WebP i targeta OG 1200×630.
				</span>
			</label>

			<ul className="space-y-3 m-0 p-0 list-none">
				{photos.map((photo, index) => (
					<li
						className="photo-item grid grid-cols-1 gap-3.5 rounded-xl border border-border bg-background/80 p-3.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:items-start"
						key={photo.uid}
					>
						<img
							src={photo.previewUrl}
							alt=""
							className="size-20 sm:size-[5.5rem] rounded-lg border border-border object-cover bg-muted"
						/>
						<div className="min-w-0 space-y-3 @container">
							<div className="flex flex-wrap items-center gap-1.5">
								{index === 0 && <Badge variant="published">Portada</Badge>}
								{photo.cropped && <Badge variant="accent">Retallada</Badge>}
								{photo.variants && (
									<>
										<Badge variant="outline" className="tabular-nums">{photo.variants.width}×{photo.variants.height} px</Badge>
										{photo.variants.variants.length > 0 && (
											<Badge variant="outline" className="tabular-nums">
												{photo.variants.variants.map((v) => `${v.width}w`).join(' · ')} · {photo.variants.width}w · OG
											</Badge>
										)}
										<Badge variant="outline" className="tabular-nums">{Math.round(photo.variants.totalBytes / 1024)} KB</Badge>
									</>
								)}
								{photo.existing?.width && !photo.variants && (
									<>
										<Badge variant="outline" className="tabular-nums">{photo.existing.width}×{photo.existing.height} px</Badge>
										{photo.existing.variants && photo.existing.variants.length > 0 && (
											<Badge variant="outline" className="tabular-nums">
												{photo.existing.variants.map((v) => `${v.width}w`).join(' · ')} · {photo.existing.width}w
											</Badge>
										)}
									</>
								)}
							</div>
							<div className="grid grid-cols-1 @xl:grid-cols-3 gap-3">
								<SpellcheckField
									label="Alt (CA)"
									locale="ca"
									fieldKey={`images.${index}.alt.ca`}
									value={photo.alt.ca}
									onChange={(val) =>
										onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, ca: val } } : p)))
									}
								/>
								<SpellcheckField
									label="Alt (ES)"
									locale="es"
									fieldKey={`images.${index}.alt.es`}
									value={photo.alt.es}
									onChange={(val) =>
										onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, es: val } } : p)))
									}
								/>
								<SpellcheckField
									label="Alt (EN)"
									locale="en"
									fieldKey={`images.${index}.alt.en`}
									value={photo.alt.en}
									onChange={(val) =>
										onChange((curr) => curr.map((p) => (p.uid === photo.uid ? { ...p, alt: { ...p.alt, en: val } } : p)))
									}
								/>
							</div>
							<div>
								<Button variant="ghost" size="sm" onClick={() => openCrop(photo)}>
									<Crop className="size-3.5" aria-hidden="true" />
									{photo.cropped ? 'Tornar a retallar' : 'Retallar'}
								</Button>
							</div>
						</div>
						<div className="flex sm:flex-col items-center gap-1.5">
							<Button variant="outline" size="icon-sm" disabled={index === 0} aria-label="Pujar foto" onClick={() => movePhoto(index, -1)}>
								<ArrowUp className="size-3.5" aria-hidden="true" />
							</Button>
							<Button variant="outline" size="icon-sm" disabled={index === photos.length - 1} aria-label="Baixar foto" onClick={() => movePhoto(index, 1)}>
								<ArrowDown className="size-3.5" aria-hidden="true" />
							</Button>
							<Button variant="destructive" size="icon-sm" aria-label="Treure foto" onClick={() => removePhoto(index)}>
								<Trash2 className="size-3.5" aria-hidden="true" />
							</Button>
						</div>
					</li>
				))}
			</ul>

			<AdminDialog open={Boolean(crop)} onClose={() => setCrop(null)} ariaLabel="Retallar imatge" variant="modal">
				{crop && (
					<div className="w-full max-h-[90dvh] overflow-auto rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<h3 className="font-display text-2xl font-normal m-0">Retallar imatge</h3>
							<SegmentedControl aria-label="Relació d'aspecte">
								{[
									[0, 'Lliure'],
									[1, '1:1'],
									[0.8, '4:5'],
									[0.75, '3:4'],
									[1.7778, '16:9'],
								].map(([aspect, label]) => (
									<SegmentedOption
										key={String(aspect)}
										active={crop.aspect === Number(aspect)}
										onClick={() => setCrop((curr) => (curr ? resetCrop({ ...curr, aspect: Number(aspect) }) : curr))}
									>
										{label}
									</SegmentedOption>
								))}
							</SegmentedControl>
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
						{cropError && <Alert tone="error">{cropError}</Alert>}
						<div className="flex items-center justify-end gap-2">
							<Button variant="outline" onClick={() => setCrop(null)}>Cancel·lar</Button>
							<Button variant="default" disabled={cropBusy} onClick={applyCrop}>
								{cropBusy ? 'Processant…' : 'Aplicar retall'}
							</Button>
						</div>
					</div>
				)}
			</AdminDialog>
		</div>
	);
}
