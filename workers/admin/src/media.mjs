import { sha256Hex } from '../../shared/inquiry-outbox.mjs';

const MAX_FULL_BYTES = 10 * 1024 * 1024;
const MAX_VARIANT_BYTES = 2 * 1024 * 1024;
const VALID_ENTITY_TYPES = ['works', 'exhibitions'];
const VALID_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,59}$/;
const VALID_R2_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-(full|small|og)\.(webp|jpg)$/;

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

export async function handleMediaUpload(request, env = {}) {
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
	if (!Number.isInteger(width) || width <= 0 || width > 10000 || !Number.isInteger(height) || height <= 0 || height > 10000) {
		return { status: 400, body: { ok: false, error: 'invalid_dimensions' } };
	}
	if (smallWidth !== undefined && (!Number.isInteger(smallWidth) || smallWidth <= 0 || smallWidth > 10000)) {
		return { status: 400, body: { ok: false, error: 'invalid_small_width' } };
	}

	let fullBytes;
	let smallBytes;
	let ogBytes;
	try {
		fullBytes = await readValidatedFile(form.get('full'), 'webp', MAX_FULL_BYTES, 'full');
		if (!fullBytes) {
			return { status: 400, body: { ok: false, error: 'missing_full_image' } };
		}
		smallBytes = await readValidatedFile(form.get('small'), 'webp', MAX_VARIANT_BYTES, 'small');
		ogBytes = await readValidatedFile(form.get('og'), 'jpeg', MAX_VARIANT_BYTES, 'og');
	} catch (error) {
		return { status: error?.status ?? 400, body: { ok: false, error: error?.message ?? 'invalid_media' } };
	}

	const sha256 = await sha256Hex(fullBytes);
	const hash12 = sha256.slice(0, 12);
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
	await Promise.all(puts);

	const image = {
		source: 'r2',
		file,
		r2Key,
		width,
		height,
		sha256,
	};
	if (smallR2Key && smallWidth) {
		image.smallR2Key = smallR2Key;
		image.smallWidth = smallWidth;
	}
	if (ogR2Key) {
		image.ogR2Key = ogR2Key;
	}

	return { status: 201, body: { ok: true, image } };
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
