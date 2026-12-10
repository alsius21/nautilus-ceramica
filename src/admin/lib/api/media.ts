import type { ContentImage } from '@/lib/content';
import { requestJson } from './http';

export async function uploadMedia({
	entityType,
	entityId,
	fullBlob,
	smallBlob,
	ogBlob,
	width,
	height,
	smallWidth,
	variants,
}: {
	entityType: 'works' | 'exhibitions';
	entityId: string;
	fullBlob: Blob;
	smallBlob?: Blob;
	ogBlob?: Blob;
	width: number;
	height: number;
	smallWidth?: number;
	variants?: Array<{ width: number; height: number; blob: Blob }>;
}): Promise<ContentImage> {
	const form = new FormData();
	form.set('entityType', entityType);
	form.set('entityId', entityId);
	form.set('width', String(width));
	form.set('height', String(height));
	form.set('full', fullBlob, 'full.webp');
	if (variants && variants.length > 0) {
		form.set(
			'variantMeta',
			JSON.stringify(variants.map((v) => ({ width: v.width, height: v.height }))),
		);
		for (const variant of variants) {
			form.set(`variant_${variant.width}`, variant.blob, `w${variant.width}.webp`);
		}
	} else {
		if (smallWidth) form.set('smallWidth', String(smallWidth));
		if (smallBlob) form.set('small', smallBlob, 'small.webp');
	}
	if (ogBlob) form.set('og', ogBlob, 'og.jpg');

	const data = await requestJson<{ image: ContentImage }>('/api/admin/media/upload', {
		method: 'POST',
		body: form,
	});
	return data.image;
}

export async function cleanupOrphanMedia(): Promise<{ deleted: number; deletedKeys: string[] }> {
	return requestJson<{ deleted: number; deletedKeys: string[] }>('/api/admin/media/cleanup', {
		method: 'POST',
		body: JSON.stringify({}),
	});
}
