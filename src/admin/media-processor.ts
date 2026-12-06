import { computeResponsiveWidths, lanczosResizeRaw, type RawImageBuffer } from './image-resampler';
import type { WorkerProcessResponse, WorkerVariantPayload } from './media-worker';

export type NormalizedCropRect = { x: number; y: number; w: number; h: number };

export type ProcessedVariant = WorkerVariantPayload;

export type ProcessedMediaVariants = {
	fullBlob: Blob;
	smallBlob?: Blob;
	ogBlob: Blob;
	width: number;
	height: number;
	smallWidth?: number;
	variants: ProcessedVariant[];
	totalBytes: number;
	previewUrl: string;
};

const STUDIO_PAPER_HEX = '#f1ede4';
const FULL_MAX_SIDE = 1600;
const MAX_LANCZOS_SRC_SIDE = 3200;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_PAD_X = 48;
const OG_PAD_Y = 32;

export function slugifyClient(value: string): string {
	return value
		.trim()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
}

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.crossOrigin = 'anonymous';
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error('No s’ha pogut llegir la imatge seleccionada.'));
		image.src = src;
	});
}

async function decodeUprightBitmap(sourceUrl: string, sourceBlob?: Blob): Promise<ImageBitmap | null> {
	if (typeof createImageBitmap !== 'function') return null;
	try {
		if (sourceBlob) {
			return await createImageBitmap(sourceBlob, {
				imageOrientation: 'from-image',
				colorSpaceConversion: 'default',
			});
		}
		if (sourceUrl.startsWith('blob:') || sourceUrl.startsWith('data:')) {
			return null;
		}
		const res = await fetch(sourceUrl);
		if (!res.ok) return null;
		const blob = await res.blob();
		return await createImageBitmap(blob, {
			imageOrientation: 'from-image',
			colorSpaceConversion: 'default',
		});
	} catch {
		return null;
	}
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob || blob.type !== mimeType) {
					reject(new Error(`El navegador no ha pogut generar ${mimeType}.`));
					return;
				}
				resolve(blob);
			},
			mimeType,
			quality,
		);
	});
}

function toImageData(raw: RawImageBuffer): ImageData {
	const copy = new Uint8ClampedArray(raw.data.length);
	copy.set(raw.data);
	return new ImageData(copy, raw.width, raw.height);
}

async function encodeHtmlCanvas(raw: RawImageBuffer, mimeType: string, quality: number): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = raw.width;
	canvas.height = raw.height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Context Canvas no disponible.');
	ctx.putImageData(toImageData(raw), 0, 0);
	return canvasToBlob(canvas, mimeType, quality);
}

let workerInstance: Worker | null = null;
let workerUnavailable = false;
let nextRequestId = 1;

function runInWorker(payload: {
	bitmap: ImageBitmap;
	sx: number;
	sy: number;
	sw: number;
	sh: number;
	fullW: number;
	fullH: number;
}): Promise<Omit<WorkerProcessResponse & { ok: true }, 'id' | 'ok'>> {
	if (workerUnavailable || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
		return Promise.reject(new Error('worker_unavailable'));
	}
	return new Promise((resolve, reject) => {
		try {
			if (!workerInstance) {
				workerInstance = new Worker(new URL('./media-worker.ts', import.meta.url), { type: 'module' });
			}
			const id = nextRequestId++;
			const onMessage = (event: MessageEvent<WorkerProcessResponse>) => {
				if (event.data?.id !== id) return;
				cleanup();
				if (event.data.ok) {
					resolve({
						fullBlob: event.data.fullBlob,
						ogBlob: event.data.ogBlob,
						variants: event.data.variants,
						width: event.data.width,
						height: event.data.height,
					});
				} else {
					reject(new Error(event.data.error));
				}
			};
			const onError = () => {
				cleanup();
				workerUnavailable = true;
				try {
					workerInstance?.terminate();
				} catch {
					/* ignore */
				}
				workerInstance = null;
				reject(new Error('worker_failed'));
			};
			const cleanup = () => {
				workerInstance?.removeEventListener('message', onMessage);
				workerInstance?.removeEventListener('error', onError);
			};
			workerInstance.addEventListener('message', onMessage);
			workerInstance.addEventListener('error', onError);
			workerInstance.postMessage({ id, ...payload }, [payload.bitmap]);
		} catch (err) {
			workerUnavailable = true;
			reject(err instanceof Error ? err : new Error('worker_init_failed'));
		}
	});
}

async function processOnMainThread(
	source: CanvasImageSource,
	sx: number,
	sy: number,
	sw: number,
	sh: number,
	fullW: number,
	fullH: number,
) {
	const preScale = Math.min(1, MAX_LANCZOS_SRC_SIDE / Math.max(sw, sh));
	const cropW = Math.max(1, Math.round(sw * preScale));
	const cropH = Math.max(1, Math.round(sh * preScale));

	const cropCanvas = document.createElement('canvas');
	cropCanvas.width = cropW;
	cropCanvas.height = cropH;
	const cropCtx = cropCanvas.getContext('2d');
	if (!cropCtx) throw new Error('Context Canvas no disponible.');
	cropCtx.imageSmoothingEnabled = true;
	cropCtx.imageSmoothingQuality = 'high';
	cropCtx.drawImage(source, sx, sy, sw, sh, 0, 0, cropW, cropH);

	const cropData = cropCtx.getImageData(0, 0, cropW, cropH);
	const fullRaw =
		cropW === fullW && cropH === fullH
			? { width: cropW, height: cropH, data: cropData.data }
			: lanczosResizeRaw({ width: cropW, height: cropH, data: cropData.data }, fullW, fullH);

	const fullBlob = await encodeHtmlCanvas(fullRaw, 'image/webp', 0.84);
	const widths = computeResponsiveWidths(fullW);
	const variants: ProcessedVariant[] = [];
	for (const targetW of widths) {
		const targetH = Math.max(1, Math.round((fullH * targetW) / fullW));
		const resized = lanczosResizeRaw(fullRaw, targetW, targetH);
		const blob = await encodeHtmlCanvas(resized, 'image/webp', 0.82);
		variants.push({ width: targetW, height: targetH, blob });
	}

	const innerW = OG_WIDTH - OG_PAD_X * 2;
	const innerH = OG_HEIGHT - OG_PAD_Y * 2;
	const ogScale = Math.min(1, innerW / fullW, innerH / fullH);
	const drawW = Math.max(1, Math.round(fullW * ogScale));
	const drawH = Math.max(1, Math.round(fullH * ogScale));
	const drawX = Math.round((OG_WIDTH - drawW) / 2);
	const drawY = Math.round((OG_HEIGHT - drawH) / 2);
	const ogPieceRaw = lanczosResizeRaw(fullRaw, drawW, drawH);

	const ogCanvas = document.createElement('canvas');
	ogCanvas.width = OG_WIDTH;
	ogCanvas.height = OG_HEIGHT;
	const ogCtx = ogCanvas.getContext('2d');
	if (!ogCtx) throw new Error('Context OG Canvas no disponible.');
	ogCtx.fillStyle = STUDIO_PAPER_HEX;
	ogCtx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
	ogCtx.putImageData(toImageData(ogPieceRaw), drawX, drawY);
	const ogBlob = await canvasToBlob(ogCanvas, 'image/jpeg', 0.86);

	return { fullBlob, ogBlob, variants, width: fullW, height: fullH };
}

function pickPreferredSmall(variants: readonly ProcessedVariant[]): ProcessedVariant | undefined {
	if (variants.length === 0) return undefined;
	return variants.reduce((best, item) =>
		Math.abs(item.width - 640) < Math.abs(best.width - 640) ? item : best,
	);
}

export async function processImageVariants(
	sourceUrl: string,
	rect: NormalizedCropRect = { x: 0, y: 0, w: 1, h: 1 },
	sourceBlob?: Blob,
): Promise<ProcessedMediaVariants> {
	const bitmap = await decodeUprightBitmap(sourceUrl, sourceBlob);
	let srcWidth: number;
	let srcHeight: number;
	let fallbackImage: HTMLImageElement | null = null;

	if (bitmap) {
		srcWidth = bitmap.width;
		srcHeight = bitmap.height;
	} else {
		fallbackImage = await loadImage(sourceUrl);
		srcWidth = fallbackImage.naturalWidth;
		srcHeight = fallbackImage.naturalHeight;
	}

	const sx = Math.max(0, Math.round(rect.x * srcWidth));
	const sy = Math.max(0, Math.round(rect.y * srcHeight));
	const sw = Math.max(1, Math.min(srcWidth - sx, Math.round(rect.w * srcWidth)));
	const sh = Math.max(1, Math.min(srcHeight - sy, Math.round(rect.h * srcHeight)));

	const fullScale = Math.min(1, FULL_MAX_SIDE / Math.max(sw, sh));
	const fullW = Math.max(1, Math.round(sw * fullScale));
	const fullH = Math.max(1, Math.round(sh * fullScale));

	let processed;
	if (bitmap) {
		try {
			processed = await runInWorker({ bitmap, sx, sy, sw, sh, fullW, fullH });
		} catch {
			// If worker failed before or during bitmap transfer, re-decode safely for main-thread fallback.
			const retryBitmap = await decodeUprightBitmap(sourceUrl, sourceBlob);
			if (retryBitmap) {
				try {
					processed = await processOnMainThread(retryBitmap, sx, sy, sw, sh, fullW, fullH);
				} finally {
					retryBitmap.close();
				}
			} else {
				const img = await loadImage(sourceUrl);
				processed = await processOnMainThread(img, sx, sy, sw, sh, fullW, fullH);
			}
		}
	} else {
		processed = await processOnMainThread(fallbackImage!, sx, sy, sw, sh, fullW, fullH);
	}

	const preferredSmall = pickPreferredSmall(processed.variants);
	const totalBytes =
		processed.fullBlob.size +
		processed.ogBlob.size +
		processed.variants.reduce((acc, v) => acc + v.blob.size, 0);

	return {
		fullBlob: processed.fullBlob,
		smallBlob: preferredSmall?.blob,
		smallWidth: preferredSmall?.width,
		ogBlob: processed.ogBlob,
		width: processed.width,
		height: processed.height,
		variants: processed.variants,
		totalBytes,
		previewUrl: URL.createObjectURL(processed.fullBlob),
	};
}
