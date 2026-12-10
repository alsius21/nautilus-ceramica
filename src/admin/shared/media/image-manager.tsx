import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Crop, ImagePlus, Trash2 } from 'lucide-react';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { SpellcheckField } from '../spellcheck/spellcheck-field';
import { ImageCropDialog } from './image-crop-dialog';
import { processImageVariants } from './media-processor';
import type { CropState, EditablePhoto } from './photo-helpers';

export type { EditablePhoto } from './photo-helpers';
export { finalizePhotosForSave, fromContentImages } from './photo-helpers';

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

			<ImageCropDialog
				crop={crop}
				setCrop={setCrop}
				cropBusy={cropBusy}
				cropError={cropError}
				onApply={() => void applyCrop()}
				onClose={() => setCrop(null)}
			/>
		</div>
	);
}
