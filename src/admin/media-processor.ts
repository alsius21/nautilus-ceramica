export type NormalizedCropRect = { x: number; y: number; w: number; h: number };

export type ProcessedMediaVariants = {
	fullBlob: Blob;
	smallBlob?: Blob;
	ogBlob: Blob;
	width: number;
	height: number;
	smallWidth?: number;
	previewUrl: string;
};

const STUDIO_PAPER_HEX = '#f1ede4';
const FULL_MAX_SIDE = 1600;
const SMALL_TARGET_WIDTH = 680;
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

export async function processImageVariants(
	sourceUrl: string,
	rect: NormalizedCropRect = { x: 0, y: 0, w: 1, h: 1 },
): Promise<ProcessedMediaVariants> {
	const image = await loadImage(sourceUrl);
	const sx = Math.max(0, Math.round(rect.x * image.naturalWidth));
	const sy = Math.max(0, Math.round(rect.y * image.naturalHeight));
	const sw = Math.max(1, Math.min(image.naturalWidth - sx, Math.round(rect.w * image.naturalWidth)));
	const sh = Math.max(1, Math.min(image.naturalHeight - sy, Math.round(rect.h * image.naturalHeight)));

	const fullScale = Math.min(1, FULL_MAX_SIDE / Math.max(sw, sh));
	const fullW = Math.max(1, Math.round(sw * fullScale));
	const fullH = Math.max(1, Math.round(sh * fullScale));

	const fullCanvas = document.createElement('canvas');
	fullCanvas.width = fullW;
	fullCanvas.height = fullH;
	const fullCtx = fullCanvas.getContext('2d');
	if (!fullCtx) throw new Error('Context Canvas no disponible.');
	fullCtx.drawImage(image, sx, sy, sw, sh, 0, 0, fullW, fullH);
	const fullBlob = await canvasToBlob(fullCanvas, 'image/webp', 0.84);

	let smallBlob: Blob | undefined;
	let smallWidth: number | undefined;
	if (fullW > SMALL_TARGET_WIDTH) {
		smallWidth = SMALL_TARGET_WIDTH;
		const smallH = Math.max(1, Math.round((fullH * SMALL_TARGET_WIDTH) / fullW));
		const smallCanvas = document.createElement('canvas');
		smallCanvas.width = SMALL_TARGET_WIDTH;
		smallCanvas.height = smallH;
		const smallCtx = smallCanvas.getContext('2d');
		if (smallCtx) {
			smallCtx.drawImage(fullCanvas, 0, 0, SMALL_TARGET_WIDTH, smallH);
			smallBlob = await canvasToBlob(smallCanvas, 'image/webp', 0.82);
		}
	}

	const ogCanvas = document.createElement('canvas');
	ogCanvas.width = OG_WIDTH;
	ogCanvas.height = OG_HEIGHT;
	const ogCtx = ogCanvas.getContext('2d');
	if (!ogCtx) throw new Error('Context OG Canvas no disponible.');
	ogCtx.fillStyle = STUDIO_PAPER_HEX;
	ogCtx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
	const innerW = OG_WIDTH - OG_PAD_X * 2;
	const innerH = OG_HEIGHT - OG_PAD_Y * 2;
	const ogScale = Math.min(1, innerW / fullW, innerH / fullH);
	const drawW = Math.round(fullW * ogScale);
	const drawH = Math.round(fullH * ogScale);
	const drawX = Math.round((OG_WIDTH - drawW) / 2);
	const drawY = Math.round((OG_HEIGHT - drawH) / 2);
	ogCtx.drawImage(fullCanvas, drawX, drawY, drawW, drawH);
	const ogBlob = await canvasToBlob(ogCanvas, 'image/jpeg', 0.86);

	return {
		fullBlob,
		smallBlob,
		ogBlob,
		width: fullW,
		height: fullH,
		smallWidth,
		previewUrl: URL.createObjectURL(fullBlob),
	};
}
