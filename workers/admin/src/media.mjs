import { collectReferencedR2Keys } from '../../shared/d1-store.mjs';
import { sha256Hex } from '../../shared/inquiry-outbox.mjs';

const MAX_FULL_BYTES = 10 * 1024 * 1024;
const MAX_VARIANT_BYTES = 2 * 1024 * 1024;
const MAX_VARIANTS = 8;
const VALID_ENTITY_TYPES = ['works', 'exhibitions'];
const VALID_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,59}$/;
const VALID_R2_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-(full|small|og|w[1-9]\d{1,3})\.(webp|jpg)$/;

export function detectImageMagic(bytes) {
	if (!(bytes instanceof Uint8Array) || bytes.byteLength < 3) return null;
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
	if (bytes.byteLength < 12) return null;
	const isRiff = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
	const isWebp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
	if (isRiff && isWebp) return 'webp';
	return null;
}

async function readValidatedFile(entry, expectedKind, maxBytes, label) {
	if (!entry || typeof entry.arrayBuffer !== 'function') return null;
	if (entry.size === 0 || entry.size > maxBytes) {
		const err = new Error(`Mida no permesa per a «${label}».`);
		err.status = 400;
		throw err;
	}
	const bytes = new Uint8Array(await entry.arrayBuffer());
	if (bytes.byteLength > maxBytes) {
		const err = new Error(`Mida no permesa per a «${label}».`);
		err.status = 400;
		throw err;
	}
	const kind = detectImageMagic(bytes);
	if (kind !== expectedKind) {
		const err = new Error(`Format invàlid per a «${label}»: cal ${expectedKind.toUpperCase()}.`);
		err.status = 400;
		throw err;
	}
	return bytes;
}

export async function handleMediaUpload(request, env = {}, { validateTarget, bundleHash = false } = {}) {
	if (!env.MEDIA || typeof env.MEDIA.put !== 'function') {
		return { status: 500, body: { ok: false, error: 'media_binding_missing' } };
	}

	let form;
	try {
		form = await request.formData();
	} catch {
		return { status: 400, body: { ok: false, error: 'invalid_multipart' } };
	}

	const entityType = String(form.get('entityType') ?? 'works').trim();
	const entityId = String(form.get('entityId') ?? '').trim();
	const width = Number(form.get('width'));
	const height = Number(form.get('height'));
	const rawSmallWidth = form.get('smallWidth');
	const smallWidth = rawSmallWidth !== null && `${rawSmallWidth}`.trim() !== '' ? Number(rawSmallWidth) : undefined;

	if (!VALID_ENTITY_TYPES.includes(entityType) || !VALID_ID_PATTERN.test(entityId)) {
		return { status: 400, body: { ok: false, error: 'invalid_entity_target' } };
	}
	if (validateTarget) {
		const rejected = await validateTarget({ entityType, entityId });
		if (rejected) return rejected;
	}
	if (!Number.isInteger(width) || width <= 0 || width > 10000 || !Number.isInteger(height) || height <= 0 || height > 10000) {
		return { status: 400, body: { ok: false, error: 'invalid_dimensions' } };
	}
	if (smallWidth !== undefined && (!Number.isInteger(smallWidth) || smallWidth <= 0 || smallWidth > 10000)) {
		return { status: 400, body: { ok: false, error: 'invalid_small_width' } };
	}

	let variantSpecs = [];
	const rawVariantMeta = form.get('variantMeta');
	if (rawVariantMeta !== null && `${rawVariantMeta}`.trim() !== '') {
		let parsed;
		try {
			parsed = JSON.parse(String(rawVariantMeta));
		} catch {
			return { status: 400, body: { ok: false, error: 'invalid_variant_meta' } };
		}
		if (!Array.isArray(parsed) || parsed.length > MAX_VARIANTS) {
			return { status: 400, body: { ok: false, error: 'invalid_variant_meta' } };
		}
		const seenWidths = new Set();
		for (const item of parsed) {
			const vWidth = Number(item?.width);
			const vHeight = Number(item?.height);
			if (!Number.isInteger(vWidth) || vWidth <= 0 || vWidth >= width || !Number.isInteger(vHeight) || vHeight <= 0 || vHeight > 10000) {
				return { status: 400, body: { ok: false, error: 'invalid_variant_dimensions' } };
			}
			if (seenWidths.has(vWidth)) {
				return { status: 400, body: { ok: false, error: 'duplicate_variant_width' } };
			}
			seenWidths.add(vWidth);
			variantSpecs.push({ width: vWidth, height: vHeight });
		}
		variantSpecs.sort((a, b) => a.width - b.width);
	}

	let fullBytes;
	let smallBytes;
	let ogBytes;
	const variantPayloads = [];
	try {
		fullBytes = await readValidatedFile(form.get('full'), 'webp', MAX_FULL_BYTES, 'full');
		if (!fullBytes) {
			return { status: 400, body: { ok: false, error: 'missing_full_image' } };
		}
		smallBytes = await readValidatedFile(form.get('small'), 'webp', MAX_VARIANT_BYTES, 'small');
		ogBytes = await readValidatedFile(form.get('og'), 'jpeg', MAX_VARIANT_BYTES, 'og');
		for (const spec of variantSpecs) {
			const vBytes = await readValidatedFile(form.get(`variant_${spec.width}`), 'webp', MAX_VARIANT_BYTES, `w${spec.width}`);
			if (!vBytes) {
				return { status: 400, body: { ok: false, error: `missing_variant_${spec.width}` } };
			}
			variantPayloads.push({ ...spec, bytes: vBytes });
		}
	} catch (error) {
		return { status: error?.status ?? 400, body: { ok: false, error: error?.message ?? 'invalid_media' } };
	}

	const sha256 = await sha256Hex(fullBytes);
	// Include every variant in agent uploads so immutable URLs never overwrite a different bundle.
	const bundleParts = [fullBytes, smallBytes, ogBytes, ...variantPayloads.map((item) => item.bytes)];
	const bundleDigests = bundleHash ? await Promise.all(bundleParts.map((part) => part ? sha256Hex(part) : '')) : [];
	const hash12 = bundleHash ? (await sha256Hex(new TextEncoder().encode(JSON.stringify([bundleDigests, variantSpecs])))).slice(0, 12) : sha256.slice(0, 12);
	const file = `${entityType}/${entityId}/${hash12}`;
	const r2Key = `${file}-full.webp`;
	const smallR2Key = smallBytes ? `${file}-small.webp` : undefined;
	const ogR2Key = ogBytes ? `${file}-og.jpg` : undefined;

	const puts = [
		env.MEDIA.put(r2Key, fullBytes, {
			httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
		}),
	];
	if (smallBytes && smallR2Key) {
		puts.push(
			env.MEDIA.put(smallR2Key, smallBytes, {
				httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
			}),
		);
	}
	if (ogBytes && ogR2Key) {
		puts.push(
			env.MEDIA.put(ogR2Key, ogBytes, {
				httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' },
			}),
		);
	}

	const variants = [];
	for (const payload of variantPayloads) {
		const vKey = `${file}-w${payload.width}.webp`;
		puts.push(
			env.MEDIA.put(vKey, payload.bytes, {
				httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
			}),
		);
		variants.push({
			width: payload.width,
			height: payload.height,
			r2Key: vKey,
			bytes: payload.bytes.byteLength,
		});
	}
	await Promise.all(puts);

	const image = {
		source: 'r2',
		file,
		r2Key,
		width,
		height,
		sha256,
	};
	if (variants.length > 0) {
		image.variants = variants;
	}
	if (smallR2Key && smallWidth) {
		image.smallR2Key = smallR2Key;
		image.smallWidth = smallWidth;
	} else if (variants.length > 0) {
		const candidates = variants.filter((v) => v.width <= 760);
		if (candidates.length > 0) {
			const preferred = candidates.reduce((best, item) =>
				Math.abs(item.width - 640) < Math.abs(best.width - 640) ? item : best,
			);
			image.smallR2Key = preferred.r2Key;
			image.smallWidth = preferred.width;
		}
	}
	if (ogR2Key) {
		image.ogR2Key = ogR2Key;
	}

	return { status: 201, body: { ok: true, image } };
}

export async function handleMediaCleanup(db, media, { minAgeMs = 3600_000, nowMs = Date.now() } = {}) {
	if (!db) {
		return { status: 500, body: { ok: false, error: 'db_binding_missing' } };
	}
	if (!media || typeof media.list !== 'function' || typeof media.delete !== 'function') {
		return { status: 500, body: { ok: false, error: 'media_binding_missing' } };
	}

	const referenced = await collectReferencedR2Keys(db);
	const orphanKeys = [];

	for (const prefix of ['works/', 'exhibitions/']) {
		let cursor;
		let truncated = true;
		while (truncated) {
			const page = await media.list(cursor ? { prefix, cursor } : { prefix });
			for (const entry of page?.objects ?? []) {
				const key = entry?.key;
				if (!key || !VALID_R2_KEY_PATTERN.test(key) || referenced.has(key)) continue;
				if (minAgeMs > 0) {
					const uploadedMs =
						entry.uploaded instanceof Date
							? entry.uploaded.getTime()
							: typeof entry.uploaded === 'string'
								? Date.parse(entry.uploaded)
								: Number.isNaN(Number(entry.uploaded))
									? NaN
									: Number(entry.uploaded);
					if (Number.isNaN(uploadedMs) || nowMs - uploadedMs < minAgeMs) continue;
				}
				orphanKeys.push(key);
			}
			truncated = Boolean(page?.truncated && page?.cursor);
			cursor = page?.cursor;
		}
	}

	if (orphanKeys.length > 0) {
		await Promise.all(orphanKeys.map((key) => media.delete(key)));
	}

	return {
		status: 200,
		body: {
			ok: true,
			deleted: orphanKeys.length,
			deletedKeys: orphanKeys,
			keptReferenced: referenced.size,
		},
	};
}

export async function handleAdminMediaGet(env, key) {
	if (!VALID_R2_KEY_PATTERN.test(key) || !env.MEDIA || typeof env.MEDIA.get !== 'function') {
		return new Response('Not Found', { status: 404 });
	}
	const object = await env.MEDIA.get(key);
	if (!object) return new Response('Not Found', { status: 404 });
	return new Response(object.body, {
		status: 200,
		headers: {
			'Content-Type': key.endsWith('.jpg') ? 'image/jpeg' : 'image/webp',
			'Cache-Control': 'private, max-age=3600',
			'X-Content-Type-Options': 'nosniff',
		},
	});
}
