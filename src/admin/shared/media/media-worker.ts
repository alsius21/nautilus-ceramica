import { computeResponsiveWidths, lanczosResizeRaw, type RawImageBuffer } from './image-resampler';

const STUDIO_PAPER_HEX = '#f1ede4';
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_PAD_X = 48;
const OG_PAD_Y = 32;
const MAX_LANCZOS_SRC_SIDE = 3200;

export type WorkerProcessRequest = {
	id: number;
	bitmap: ImageBitmap;
	sx: number;
	sy: number;
	sw: number;
	sh: number;
	fullW: number;
	fullH: number;
};

export type WorkerVariantPayload = {
	width: number;
	height: number;
	blob: Blob;
};

export type WorkerProcessResponse =
	| {
			id: number;
			ok: true;
			fullBlob: Blob;
			ogBlob: Blob;
			variants: WorkerVariantPayload[];
			width: number;
			height: number;
	  }
	| {
			id: number;
			ok: false;
			error: string;
	  };

function toImageData(raw: RawImageBuffer): ImageData {
	const copy = new Uint8ClampedArray(raw.data.length);
	copy.set(raw.data);
	return new ImageData(copy, raw.width, raw.height);
}

async function encodeOffscreen(raw: RawImageBuffer, mimeType: string, quality: number): Promise<Blob> {
	const canvas = new OffscreenCanvas(raw.width, raw.height);
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Context 2D OffscreenCanvas no disponible.');
	ctx.putImageData(toImageData(raw), 0, 0);
	const blob = await canvas.convertToBlob({ type: mimeType, quality });
	if (!blob || blob.type !== mimeType) {
		throw new Error(`El navegador no ha pogut generar ${mimeType}.`);
	}
	return blob;
}

async function processInWorker(req: WorkerProcessRequest): Promise<WorkerProcessResponse> {
	const { id, bitmap, sx, sy, sw, sh, fullW, fullH } = req;
	try {
		const preScale = Math.min(1, MAX_LANCZOS_SRC_SIDE / Math.max(sw, sh));
		const cropW = Math.max(1, Math.round(sw * preScale));
		const cropH = Math.max(1, Math.round(sh * preScale));

		const cropCanvas = new OffscreenCanvas(cropW, cropH);
		const cropCtx = cropCanvas.getContext('2d');
		if (!cropCtx) throw new Error('Context OffscreenCanvas no disponible.');
		cropCtx.imageSmoothingEnabled = true;
		cropCtx.imageSmoothingQuality = 'high';
		cropCtx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, cropW, cropH);
		bitmap.close();

		const cropData = cropCtx.getImageData(0, 0, cropW, cropH);
		const fullRaw =
			cropW === fullW && cropH === fullH
				? { width: cropW, height: cropH, data: cropData.data }
				: lanczosResizeRaw({ width: cropW, height: cropH, data: cropData.data }, fullW, fullH);

		const fullBlob = await encodeOffscreen(fullRaw, 'image/webp', 0.84);

		const widths = computeResponsiveWidths(fullW);
		const variants: WorkerVariantPayload[] = [];
		for (const targetW of widths) {
			const targetH = Math.max(1, Math.round((fullH * targetW) / fullW));
			const resized = lanczosResizeRaw(fullRaw, targetW, targetH);
			const blob = await encodeOffscreen(resized, 'image/webp', 0.82);
			variants.push({ width: targetW, height: targetH, blob });
		}

		// Open Graph card (1200x630 JPEG on studio paper)
		const innerW = OG_WIDTH - OG_PAD_X * 2;
		const innerH = OG_HEIGHT - OG_PAD_Y * 2;
		const ogScale = Math.min(1, innerW / fullW, innerH / fullH);
		const drawW = Math.max(1, Math.round(fullW * ogScale));
		const drawH = Math.max(1, Math.round(fullH * ogScale));
		const drawX = Math.round((OG_WIDTH - drawW) / 2);
		const drawY = Math.round((OG_HEIGHT - drawH) / 2);
		const ogPieceRaw = lanczosResizeRaw(fullRaw, drawW, drawH);

		const ogCanvas = new OffscreenCanvas(OG_WIDTH, OG_HEIGHT);
		const ogCtx = ogCanvas.getContext('2d');
		if (!ogCtx) throw new Error('Context OG OffscreenCanvas no disponible.');
		ogCtx.fillStyle = STUDIO_PAPER_HEX;
		ogCtx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
		ogCtx.putImageData(toImageData(ogPieceRaw), drawX, drawY);
		const ogBlob = await ogCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
		if (!ogBlob || ogBlob.type !== 'image/jpeg') {
			throw new Error('El navegador no ha pogut generar image/jpeg.');
		}

		return { id, ok: true, fullBlob, ogBlob, variants, width: fullW, height: fullH };
	} catch (error) {
		try {
			bitmap.close();
		} catch {
			/* ignore */
		}
		return { id, ok: false, error: error instanceof Error ? error.message : 'Error processant la imatge.' };
	}
}

globalThis.addEventListener('message', (event: MessageEvent<WorkerProcessRequest>) => {
	void processInWorker(event.data).then((response) => {
		globalThis.postMessage(response);
	});
});
