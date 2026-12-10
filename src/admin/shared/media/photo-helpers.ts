import type { ContentImage, LocalizedText } from '@/lib/content';
import { previewImageSrc, uploadMedia } from '../../lib/api';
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

export type CropRect = { x: number; y: number; w: number; h: number };
export type CropState = { uid: string; sourceUrl: string; sourceBlob?: Blob; aspect: number; imgW: number; imgH: number; box: CropRect };
export type CropDrag = { mode: 'move' | 'resize'; corner: string; startX: number; startY: number; box: CropRect };

export const CROP_MIN = 32;

export function resetCrop(state: CropState, imgW = state.imgW, imgH = state.imgH): CropState {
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

export function resizedCrop(corner: string, start: CropRect, dx: number, dy: number, aspect: number, imgW: number, imgH: number): CropRect {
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
