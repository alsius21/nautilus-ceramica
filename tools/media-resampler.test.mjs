import test from 'node:test';
import assert from 'node:assert/strict';
import { computeResponsiveWidths, lanczosResizeRaw } from '../src/admin/shared/media/image-resampler.ts';

test('computeResponsiveWidths generates non-upscaling geometric ladder with zero near-duplicate rungs', () => {
	assert.deepEqual(computeResponsiveWidths(1600), [360, 640, 960, 1280]);
	assert.deepEqual(computeResponsiveWidths(1200), [360, 640, 960]);
	assert.deepEqual(computeResponsiveWidths(800), [360, 640]);
	assert.deepEqual(computeResponsiveWidths(680), [360]);
	assert.deepEqual(computeResponsiveWidths(380), []);
	assert.deepEqual(computeResponsiveWidths(64), []);
});

test('lanczosResizeRaw preserves uniform tones without ringing and cleanly downscales asymmetric quadrants', () => {
	// Flat celadon glaze (RGBA) -> downscaled 800x600 -> 360x270 stays uniform
	const w = 120;
	const h = 90;
	const data = new Uint8ClampedArray(w * h * 4);
	for (let i = 0; i < data.length; i += 4) {
		data[i] = 178;
		data[i + 1] = 194;
		data[i + 2] = 181;
		data[i + 3] = 255;
	}
	const out = lanczosResizeRaw({ width: w, height: h, data }, 60, 45);
	assert.equal(out.width, 60);
	assert.equal(out.height, 45);
	for (let i = 0; i < out.data.length; i += 4) {
		assert.ok(Math.abs(out.data[i] - 178) <= 1);
		assert.ok(Math.abs(out.data[i + 1] - 194) <= 1);
		assert.ok(Math.abs(out.data[i + 2] - 181) <= 1);
		assert.equal(out.data[i + 3], 255);
	}

	// Top half terracotta, bottom half ivory -> downscaled preserves top/bottom order
	const splitW = 80;
	const splitH = 80;
	const splitData = new Uint8ClampedArray(splitW * splitH * 4);
	for (let y = 0; y < splitH; y += 1) {
		for (let x = 0; x < splitW; x += 1) {
			const idx = (y * splitW + x) * 4;
			if (y < splitH / 2) {
				splitData[idx] = 180;
				splitData[idx + 1] = 90;
				splitData[idx + 2] = 60;
			} else {
				splitData[idx] = 240;
				splitData[idx + 1] = 235;
				splitData[idx + 2] = 225;
			}
			splitData[idx + 3] = 255;
		}
	}
	const resizedSplit = lanczosResizeRaw({ width: splitW, height: splitH, data: splitData }, 40, 40);
	// Top row (y=2) terracotta
	assert.ok(resizedSplit.data[(2 * 40 + 20) * 4] > resizedSplit.data[(2 * 40 + 20) * 4 + 2] + 60);
	// Bottom row (y=37) ivory
	assert.ok(resizedSplit.data[(37 * 40 + 20) * 4 + 2] > 200);
});
