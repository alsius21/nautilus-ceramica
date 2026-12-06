export const RESPONSIVE_WIDTHS = [360, 640, 960, 1280, 1600] as const;

export type RawImageBuffer = {
	width: number;
	height: number;
	data: Uint8ClampedArray;
};

/**
 * Computes a non-upscaling geometric width ladder for a cropped full image width,
 * omitting rungs too close to `fullWidth` (> 88%) so `srcSet` never wastes storage.
 */
export function computeResponsiveWidths(fullWidth: number): number[] {
	if (!Number.isFinite(fullWidth) || fullWidth <= 0) return [];
	const maxVariantWidth = Math.floor(fullWidth * 0.88);
	return RESPONSIVE_WIDTHS.filter((w) => w < fullWidth && w <= maxVariantWidth);
}

const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i += 1) {
	const v = i / 255;
	SRGB_TO_LINEAR[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

const LINEAR_LUT_MAX = 4095;
const LINEAR_TO_SRGB = new Uint8Array(LINEAR_LUT_MAX + 1);
for (let i = 0; i <= LINEAR_LUT_MAX; i += 1) {
	const v = i / LINEAR_LUT_MAX;
	const srgb = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
	LINEAR_TO_SRGB[i] = Math.max(0, Math.min(255, Math.round(srgb * 255)));
}

function linearToSrgbByte(value: number): number {
	if (value <= 0) return 0;
	if (value >= 1) return 255;
	return LINEAR_TO_SRGB[Math.round(value * LINEAR_LUT_MAX)];
}

function lanczos3(x: number): number {
	if (x === 0) return 1;
	const ax = Math.abs(x);
	if (ax >= 3) return 0;
	const px = Math.PI * ax;
	return (Math.sin(px) / px) * (Math.sin(px / 3) / (px / 3));
}

type FilterRow = {
	start: number;
	weights: Float32Array;
};

function buildLanczosPlan(srcLen: number, dstLen: number): FilterRow[] {
	const scale = srcLen / dstLen;
	const supportScale = Math.max(1, scale);
	const radius = 3 * supportScale;
	const plan: FilterRow[] = new Array(dstLen);

	for (let dst = 0; dst < dstLen; dst += 1) {
		const center = (dst + 0.5) * scale - 0.5;
		const start = Math.max(0, Math.floor(center - radius));
		const end = Math.min(srcLen - 1, Math.ceil(center + radius));
		const len = Math.max(1, end - start + 1);
		const weights = new Float32Array(len);
		let sum = 0;
		for (let i = 0; i < len; i += 1) {
			const w = lanczos3((start + i - center) / supportScale);
			weights[i] = w;
			sum += w;
		}
		if (sum > 0) {
			for (let i = 0; i < len; i += 1) weights[i] /= sum;
		} else {
			weights[0] = 1;
		}
		plan[dst] = { start, weights };
	}
	return plan;
}

/**
 * Separable 2-pass gamma-aware Lanczos-3 resampler that preserves matte ceramic
 * glaze gradients without ringing or moiré artifacts.
 */
export function lanczosResizeRaw(src: RawImageBuffer, targetW: number, targetH: number): RawImageBuffer {
	const dstW = Math.max(1, Math.round(targetW));
	const dstH = Math.max(1, Math.round(targetH));
	if (src.width === dstW && src.height === dstH) {
		return { width: dstW, height: dstH, data: new Uint8ClampedArray(src.data) };
	}

	const srcW = src.width;
	const srcH = src.height;
	const srcData = src.data;

	// Pass 1: convert sRGB to premultiplied linear RGBA and resample horizontally.
	const horiz = new Float32Array(dstW * srcH * 4);
	const xPlan = buildLanczosPlan(srcW, dstW);

	for (let y = 0; y < srcH; y += 1) {
		const srcRowOffset = y * srcW * 4;
		const dstRowOffset = y * dstW * 4;
		for (let x = 0; x < dstW; x += 1) {
			const { start, weights } = xPlan[x];
			let r = 0;
			let g = 0;
			let b = 0;
			let a = 0;
			for (let k = 0; k < weights.length; k += 1) {
				const w = weights[k];
				if (w === 0) continue;
				const idx = srcRowOffset + (start + k) * 4;
				const alpha = srcData[idx + 3] / 255;
				const wa = w * alpha;
				r += SRGB_TO_LINEAR[srcData[idx]] * wa;
				g += SRGB_TO_LINEAR[srcData[idx + 1]] * wa;
				b += SRGB_TO_LINEAR[srcData[idx + 2]] * wa;
				a += alpha * w;
			}
			const outIdx = dstRowOffset + x * 4;
			horiz[outIdx] = r;
			horiz[outIdx + 1] = g;
			horiz[outIdx + 2] = b;
			horiz[outIdx + 3] = a;
		}
	}

	// Pass 2: resample vertically and convert linear RGBA back to sRGB bytes.
	const out = new Uint8ClampedArray(dstW * dstH * 4);
	const yPlan = buildLanczosPlan(srcH, dstH);

	for (let y = 0; y < dstH; y += 1) {
		const { start, weights } = yPlan[y];
		const outRowOffset = y * dstW * 4;
		for (let x = 0; x < dstW; x += 1) {
			let r = 0;
			let g = 0;
			let b = 0;
			let a = 0;
			for (let k = 0; k < weights.length; k += 1) {
				const w = weights[k];
				if (w === 0) continue;
				const hIdx = ((start + k) * dstW + x) * 4;
				r += horiz[hIdx] * w;
				g += horiz[hIdx + 1] * w;
				b += horiz[hIdx + 2] * w;
				a += horiz[hIdx + 3] * w;
			}
			const outIdx = outRowOffset + x * 4;
			const clampedA = Math.max(0, Math.min(1, a));
			if (clampedA > 1e-4) {
				out[outIdx] = linearToSrgbByte(r / clampedA);
				out[outIdx + 1] = linearToSrgbByte(g / clampedA);
				out[outIdx + 2] = linearToSrgbByte(b / clampedA);
				out[outIdx + 3] = Math.max(0, Math.min(255, Math.round(clampedA * 255)));
			} else {
				out[outIdx] = 0;
				out[outIdx + 1] = 0;
				out[outIdx + 2] = 0;
				out[outIdx + 3] = 0;
			}
		}
	}

	return { width: dstW, height: dstH, data: out };
}
