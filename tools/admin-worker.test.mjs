import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import path from 'node:path';
import { createMigratedTestDb } from './d1-sqlite-shim.mjs';
import { hashAdminPassword } from './hash-admin-password.mjs';
import { handleAdminRequest } from '../workers/admin/src/handler.mjs';
import { resetAuthCaches } from '../workers/admin/src/auth.mjs';
import { createInquiryRecord, deliverInquiryEmail } from '../workers/shared/inquiry-outbox.mjs';

const root = path.resolve(import.meta.dirname, '..');

function makeMemoryR2() {
	const store = new Map();
	return {
		store,
		async put(key, value, options = {}) {
			const bytes = value instanceof Uint8Array ? value : new Uint8Array(await new Response(value).arrayBuffer());
			store.set(key, {
				bytes,
				httpMetadata: options.httpMetadata ?? {},
				uploaded: options.uploaded ?? new Date(),
			});
		},
		async get(key) {
			const item = store.get(key);
			if (!item) return null;
			return { body: item.bytes, httpMetadata: item.httpMetadata };
		},
		async list({ prefix = '' } = {}) {
			const objects = [];
			for (const [key, item] of store.entries()) {
				if (!prefix || key.startsWith(prefix)) {
					objects.push({ key, uploaded: item.uploaded, size: item.bytes.byteLength });
				}
			}
			return { objects, truncated: false };
		},
		async delete(keys) {
			const list = Array.isArray(keys) ? keys : [keys];
			for (const key of list) store.delete(key);
		},
	};
}

function makeFakeAssets() {
	return {
		async fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === '/preview.html') {
				return new Response('<!doctype html><html><body><div id="preview-root"></div></body></html>', {
					status: 200,
					headers: { 'Content-Type': 'text/html; charset=utf-8' },
				});
			}
			if (url.pathname === '/' || url.pathname === '/index.html') {
				return new Response('<!doctype html><html><body><div id="admin-root"></div></body></html>', {
					status: 200,
					headers: { 'Content-Type': 'text/html; charset=utf-8' },
				});
			}
			if (url.pathname.startsWith('/assets/')) {
				return new Response('console.log("admin");', {
					status: 200,
					headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
				});
			}
			return new Response('Not Found', { status: 404 });
		},
	};
}

function bytesToBase64Url(bytes) {
	return Buffer.from(bytes).toString('base64url');
}

async function signTestJwt({ privateKey, kid, payload }) {
	const header = { alg: 'RS256', typ: 'JWT', kid };
	const input = `${bytesToBase64Url(Buffer.from(JSON.stringify(header)))}.${bytesToBase64Url(Buffer.from(JSON.stringify(payload)))}`;
	const sig = await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(input));
	return `${input}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

test('admin worker fails closed (503) when auth is unconfigured and serves security headers + robots.txt', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const env = { DB: db, ASSETS: makeFakeAssets() };
		const res = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/api/admin/works'), env);
		assert.equal(res.status, 503);
		assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive, nosnippet');
		assert.equal(res.headers.get('Cache-Control'), 'no-store, private');
		assert.match(res.headers.get('Content-Security-Policy') || '', /frame-ancestors 'none'/);

		const meRes = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/api/admin/auth/me'), env);
		assert.equal(meRes.status, 503);

		const robotsRes = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/robots.txt'), env);
		assert.equal(robotsRes.status, 200);
		assert.equal(await robotsRes.text(), 'User-agent: *\nDisallow: /\n');

		const spaRes = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/works'), env);
		assert.equal(spaRes.status, 200);
		assert.equal(spaRes.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive, nosnippet');
		assert.match(spaRes.headers.get('Content-Security-Policy') || '', /frame-ancestors 'none'/);

		const previewHtmlRes = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/preview.html'), env);
		assert.equal(previewHtmlRes.status, 200);
		assert.equal(previewHtmlRes.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive, nosnippet');
		assert.equal(previewHtmlRes.headers.get('Cache-Control'), 'no-store, private');
		assert.match(previewHtmlRes.headers.get('Content-Security-Policy') || '', /frame-ancestors 'self'/);

		const previewRouteRes = await handleAdminRequest(new Request('https://admin.nautilusceramica.com/preview'), env);
		assert.equal(previewRouteRes.status, 200);
		assert.match(previewRouteRes.headers.get('Content-Security-Policy') || '', /frame-ancestors 'self'/);
	} finally {
		db.close();
	}
});

test('PBKDF2 session auth enforces 401/403, CSRF, durable D1 lockout, media magic bytes, works/pages/inquiries APIs, and logout revocation', async () => {
	const db = await createMigratedTestDb(root);
	const media = makeMemoryR2();
	try {
		const passwordHash = await hashAdminPassword('ceramica-segura-2026');
		const env = {
			DB: db,
			MEDIA: media,
			ASSETS: makeFakeAssets(),
			ADMIN_EMAIL: 'zara@nautilusceramica.com',
			ADMIN_PASSWORD_HASH: passwordHash,
			ALLOWED_ADMIN_ORIGINS: 'https://admin.nautilusceramica.com',
			IP_HASH_SALT: 'admin-salt',
			EMAIL: {
				async send() {},
			},
		};

		// 1. All protected endpoints return 401 when unauthenticated
		for (const [method, pathUrl] of [
			['GET', '/api/admin/works'],
			['POST', '/api/admin/works'],
			['GET', '/api/admin/exhibitions'],
			['GET', '/api/admin/pages'],
			['GET', '/api/admin/inquiries'],
			['POST', '/api/admin/media/upload'],
		]) {
			const res = await handleAdminRequest(new Request(`https://admin.nautilusceramica.com${pathUrl}`, { method }), env);
			assert.equal(res.status, 401, `${method} ${pathUrl} must require auth`);
		}

		// 2. Durable lockout after 5 bad passwords
		for (let i = 0; i < 5; i++) {
			const bad = await handleAdminRequest(
				new Request('https://admin.nautilusceramica.com/api/admin/auth/login', {
					method: 'POST',
					headers: {
						Origin: 'https://admin.nautilusceramica.com',
						'CF-Connecting-IP': '198.51.100.77',
						'Content-Type': 'application/json',
					},
					body: JSON.stringify({ email: 'zara@nautilusceramica.com', password: 'wrong-password' }),
				}),
				env,
			);
			assert.equal(bad.status, i < 4 ? 401 : 429);
		}
		// Locked IP stays blocked even with the right password until lockout expires
		const blockedEvenRight = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/auth/login', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					'CF-Connecting-IP': '198.51.100.77',
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ email: 'zara@nautilusceramica.com', password: 'ceramica-segura-2026' }),
			}),
			env,
		);
		assert.equal(blockedEvenRight.status, 429);

		// 3. Valid login from clean IP sets __Host- HttpOnly Secure SameSite=Strict cookie
		const loginRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/auth/login', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					'CF-Connecting-IP': '198.51.100.88',
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ email: 'zara@nautilusceramica.com', password: 'ceramica-segura-2026' }),
			}),
			env,
		);
		assert.equal(loginRes.status, 200);
		const setCookie = loginRes.headers.get('Set-Cookie') || '';
		assert.match(setCookie, /^__Host-nc_admin_session=[^;]+/);
		assert.match(setCookie, /HttpOnly/);
		assert.match(setCookie, /Secure/);
		assert.match(setCookie, /SameSite=Strict/);
		const cookiePair = setCookie.split(';')[0];
		const { csrfToken } = await loginRes.json();
		assert.ok(csrfToken);

		// 4. Mutating requests without CSRF token or wrong Origin return 403
		const noCsrfRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({}),
			}),
			env,
		);
		assert.equal(noCsrfRes.status, 403);

		const evilOriginRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				method: 'POST',
				headers: {
					Origin: 'https://evil.example',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({}),
			}),
			env,
		);
		assert.equal(evilOriginRes.status, 403);

		// 5. Media upload rejects disguised HTML/SVG and accepts valid WebP + JPEG
		const evilForm = new FormData();
		evilForm.set('entityType', 'works');
		evilForm.set('entityId', 'bol-prova');
		evilForm.set('width', '800');
		evilForm.set('height', '800');
		evilForm.set('full', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/webp' }), 'evil.webp');
		const evilUpload = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/media/upload', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
				body: evilForm,
			}),
			env,
		);
		assert.equal(evilUpload.status, 400);

		const validWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
		const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
		const goodForm = new FormData();
		goodForm.set('entityType', 'works');
		goodForm.set('entityId', 'bol-prova');
		goodForm.set('width', '1200');
		goodForm.set('height', '1200');
		goodForm.set('smallWidth', '680');
		goodForm.set('full', new Blob([validWebp], { type: 'image/webp' }), 'full.webp');
		goodForm.set('small', new Blob([validWebp], { type: 'image/webp' }), 'small.webp');
		goodForm.set('og', new Blob([validJpeg], { type: 'image/jpeg' }), 'og.jpg');

		const goodUpload = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/media/upload', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
				body: goodForm,
			}),
			env,
		);
		assert.equal(goodUpload.status, 201);
		const uploadBody = await goodUpload.json();
		assert.equal(uploadBody.image.source, 'r2');
		assert.match(uploadBody.image.r2Key, /^works\/bol-prova\/[a-f0-9]{12}-full\.webp$/);

		// 6. Create piece, quick shop patch, and revert revision
		const createWorkRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					title: { ca: 'Bol Prova' },
					description: { ca: 'Descripció prova.' },
					made: 'hoji',
					images: [{ ...uploadBody.image, alt: { ca: 'Bol Prova' } }],
					shop: { available: true, status: 'available', price: 38 },
				}),
			}),
			env,
		);
		assert.equal(createWorkRes.status, 201);
		const { work: createdWork } = await createWorkRes.json();
		assert.equal(createdWork.id, 'bol-prova');

		const shopPatchRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works/bol-prova/shop', {
				method: 'PATCH',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ status: 'sold' }),
			}),
			env,
		);
		assert.equal(shopPatchRes.status, 200);
		assert.equal((await shopPatchRes.json()).work.shop.status, 'sold');

		// 6b. Editorial page draft PUT & DELETE
		const pagesRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/pages', {
				headers: { Cookie: cookiePair },
			}),
			env,
		);
		const { pages } = await pagesRes.json();
		const homeDraftPayload = {
			...pages.home.content,
			ca: { ...pages.home.content.ca, eyebrow: 'Esborrany Worker' },
		};
		const saveDraftRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/pages/home/draft', {
				method: 'PUT',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ content: homeDraftPayload }),
			}),
			env,
		);
		assert.equal(saveDraftRes.status, 200);
		assert.equal((await saveDraftRes.json()).page.draft.ca.eyebrow, 'Esborrany Worker');

		const delDraftRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/pages/home/draft', {
				method: 'DELETE',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
			}),
			env,
		);
		assert.equal(delDraftRes.status, 200);

		// 7. Inquiries management (retry + GDPR erase)
		const rec = await createInquiryRecord(db, {
			locale: 'ca',
			name: 'Oriol',
			email: 'oriol@example.com',
			pieces: 'Bol Prova',
			message: 'Disponible?',
		});
		await deliverInquiryEmail(
			db,
			{ EMAIL: { async send() { throw new Error('temporary error'); } } },
			{},
			rec,
			'public',
		);

		const retryRes = await handleAdminRequest(
			new Request(`https://admin.nautilusceramica.com/api/admin/inquiries/${rec.id}/retry-email`, {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
			}),
			env,
		);
		assert.equal(retryRes.status, 200);
		assert.equal((await retryRes.json()).inquiry.emailStatus, 'sent');

		const eraseRes = await handleAdminRequest(
			new Request(`https://admin.nautilusceramica.com/api/admin/inquiries/${rec.id}/erase`, {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
			}),
			env,
		);
		assert.equal(eraseRes.status, 200);
		assert.equal((await eraseRes.json()).inquiry.customerEmail, null);

		// 8. Logout revokes session so reusing cookie returns 401
		const logoutRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/auth/logout', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
			}),
			env,
		);
		assert.equal(logoutRes.status, 200);

		const afterLogout = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				headers: { Cookie: cookiePair },
			}),
			env,
		);
		assert.equal(afterLogout.status, 401);
	} finally {
		db.close();
	}
});

test('multi-variant media upload validates variant magic bytes and orphan cleanup protects revision-referenced R2 keys', async () => {
	const db = await createMigratedTestDb(root);
	const media = makeMemoryR2();
	try {
		const passwordHash = await hashAdminPassword('ceramica-segura-2026');
		const env = {
			DB: db,
			MEDIA: media,
			ASSETS: makeFakeAssets(),
			ADMIN_EMAIL: 'zara@nautilusceramica.com',
			ADMIN_PASSWORD_HASH: passwordHash,
			ALLOWED_ADMIN_ORIGINS: 'https://admin.nautilusceramica.com',
			IP_HASH_SALT: 'admin-salt',
		};

		const loginRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/auth/login', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					'CF-Connecting-IP': '198.51.100.90',
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ email: 'zara@nautilusceramica.com', password: 'ceramica-segura-2026' }),
			}),
			env,
		);
		const cookiePair = (loginRes.headers.get('Set-Cookie') || '').split(';')[0];
		const { csrfToken } = await loginRes.json();

		const validWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
		const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

		// Reject spoofed SVG inside a responsive variant
		const badVariantForm = new FormData();
		badVariantForm.set('entityType', 'works');
		badVariantForm.set('entityId', 'gerro-multi');
		badVariantForm.set('width', '1600');
		badVariantForm.set('height', '1200');
		badVariantForm.set('variantMeta', JSON.stringify([{ width: 360, height: 270 }]));
		badVariantForm.set('full', new Blob([validWebp], { type: 'image/webp' }), 'full.webp');
		badVariantForm.set('variant_360', new Blob(['<svg></svg>'], { type: 'image/webp' }), 'w360.webp');
		const badRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/media/upload', {
				method: 'POST',
				headers: { Origin: 'https://admin.nautilusceramica.com', Cookie: cookiePair, 'X-CSRF-Token': csrfToken },
				body: badVariantForm,
			}),
			env,
		);
		assert.equal(badRes.status, 400);

		// Valid multi-width upload
		const meta = [
			{ width: 360, height: 270 },
			{ width: 640, height: 480 },
			{ width: 960, height: 720 },
			{ width: 1280, height: 960 },
		];
		const multiForm = new FormData();
		multiForm.set('entityType', 'works');
		multiForm.set('entityId', 'gerro-multi');
		multiForm.set('width', '1600');
		multiForm.set('height', '1200');
		multiForm.set('variantMeta', JSON.stringify(meta));
		multiForm.set('full', new Blob([validWebp], { type: 'image/webp' }), 'full.webp');
		multiForm.set('og', new Blob([validJpeg], { type: 'image/jpeg' }), 'og.jpg');
		for (const item of meta) {
			multiForm.set(`variant_${item.width}`, new Blob([validWebp], { type: 'image/webp' }), `w${item.width}.webp`);
		}
		const okRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/media/upload', {
				method: 'POST',
				headers: { Origin: 'https://admin.nautilusceramica.com', Cookie: cookiePair, 'X-CSRF-Token': csrfToken },
				body: multiForm,
			}),
			env,
		);
		assert.equal(okRes.status, 201);
		const { image } = await okRes.json();
		assert.equal(image.variants.length, 4);
		assert.deepEqual(image.variants.map((v) => v.width), [360, 640, 960, 1280]);
		assert.equal(image.smallWidth, 640);
		assert.match(image.smallR2Key, /-w640\.webp$/);

		// Create work using uploaded image -> creates revision #1 referencing these keys
		const createWork = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					title: { ca: 'Gerro Multi' },
					description: { ca: 'Prova de variants.' },
					made: 'hoji',
					images: [{ ...image, alt: { ca: 'Gerro Multi' } }],
					shop: { available: false, status: 'sold' },
				}),
			}),
			env,
		);
		assert.equal(createWork.status, 201);

		// Seed a stale unreferenced orphan object and a second revision-only object (should stay protected)
		const staleOrphanKey = 'works/gerro-multi/deadbeef0001-full.webp';
		const recentOrphanKey = 'works/gerro-multi/deadbeef0002-full.webp';
		await media.put(staleOrphanKey, validWebp, { uploaded: new Date(Date.now() - 3 * 3600_000) });
		await media.put(recentOrphanKey, validWebp, { uploaded: new Date() });

		// Update work to drop active reference to the first image, keeping only revision reference
		const revOnlyKey = image.variants[0].r2Key;
		await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works/gerro-multi', {
				method: 'PUT',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					title: { ca: 'Gerro Multi' },
					description: { ca: 'Actualitzat.' },
					made: 'hoji',
					images: [{ file: 'works/bol-de-taller/bol_en_taller_de_hoji', alt: { ca: 'Static' } }],
					shop: { available: false, status: 'sold' },
				}),
			}),
			env,
		);

		const cleanupRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/media/cleanup', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({}),
			}),
			env,
		);
		assert.equal(cleanupRes.status, 200);
		const cleanupBody = await cleanupRes.json();
		assert.deepEqual(cleanupBody.deletedKeys, [staleOrphanKey]);
		assert.equal(media.store.has(staleOrphanKey), false);
		assert.equal(media.store.has(recentOrphanKey), true, 'Recent upload must wait past grace window');
		assert.equal(media.store.has(revOnlyKey), true, 'Revision-referenced key must never be deleted');
	} finally {
		db.close();
	}
});

test('spellcheck proxy enforces auth/CSRF, detects ca/es/en errors, falls back gracefully on upstream errors, and respects D1 studio dictionary', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const passwordHash = await hashAdminPassword('ceramica-segura-2026');
		const env = {
			DB: db,
			ASSETS: makeFakeAssets(),
			ADMIN_EMAIL: 'zara@nautilusceramica.com',
			ADMIN_PASSWORD_HASH: passwordHash,
			ALLOWED_ADMIN_ORIGINS: 'https://admin.nautilusceramica.com',
			IP_HASH_SALT: 'admin-salt',
		};

		// 1. Unauthenticated requests fail closed (401)
		assert.equal(
			(await handleAdminRequest(new Request('https://admin.nautilusceramica.com/api/admin/dictionary'), env)).status,
			401,
		);
		assert.equal(
			(
				await handleAdminRequest(
					new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ text: 'tamany', locale: 'ca' }),
					}),
					env,
				)
			).status,
			401,
		);

		const loginRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/auth/login', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					'CF-Connecting-IP': '198.51.100.91',
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ email: 'zara@nautilusceramica.com', password: 'ceramica-segura-2026' }),
			}),
			env,
		);
		const cookiePair = (loginRes.headers.get('Set-Cookie') || '').split(';')[0];
		const { csrfToken } = await loginRes.json();

		// 2. CSRF missing -> 403
		assert.equal(
			(
				await handleAdminRequest(
					new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
						method: 'POST',
						headers: {
							Origin: 'https://admin.nautilusceramica.com',
							Cookie: cookiePair,
							'Content-Type': 'application/json',
						},
						body: JSON.stringify({ text: 'tamany', locale: 'ca' }),
					}),
					env,
				)
			).status,
			403,
		);

		// 3. Upstream LanguageTool response merges with local rules and filters seeded dictionary (Hoji, Argillà, d’Argillà, celadon)
		const upstreamMockDeps = {
			fetch: async () =>
				Response.json({
					matches: [
						{
							offset: 48,
							length: 9,
							shortMessage: 'Desconegut',
							message: 'Paraula desconeguda',
							replacements: [],
							rule: { id: 'HUNSPELL_CA', issueType: 'misspelling' },
						},
						{
							offset: 59,
							length: 6,
							shortMessage: 'Desconegut',
							message: 'Paraula desconeguda',
							replacements: [],
							rule: { id: 'HUNSPELL_CA', issueType: 'misspelling' },
						},
					],
				}),
		};
		const textCa = 'Una ceramica de tamany mitjà per a la col·leccio d’Argillà, Hoji i celadon.';
		// Note positions: "d’Argillà" starts at 49 length 9 -> let's test exact token slicing cleanly
		const exactTextCa = 'Una ceramica de tamany mitjà per la col·leccio d’Argillà i Hoji i celadon.';
		const argIdx = exactTextCa.indexOf('d’Argillà');
		const hojiIdx = exactTextCa.indexOf('Hoji');
		const mockDeps = {
			fetch: async () =>
				Response.json({
					matches: [
						{
							offset: argIdx,
							length: 'd’Argillà'.length,
							shortMessage: 'Nom propi',
							replacements: [],
							rule: { id: 'MORFOLOGIK_RULE_CA_ES' },
						},
						{
							offset: hojiIdx,
							length: 'Hoji'.length,
							shortMessage: 'Nom propi',
							replacements: [],
							rule: { id: 'MORFOLOGIK_RULE_CA_ES' },
						},
					],
				}),
		};

		const caRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ text: exactTextCa, locale: 'ca' }),
			}),
			env,
			mockDeps,
		);
		assert.equal(caRes.status, 200);
		const caBody = await caRes.json();
		assert.equal(caBody.engine, 'softcatala');
		const tokens = caBody.matches.map((m) => m.token);
		assert.deepEqual(tokens, ['ceramica', 'tamany', 'col·leccio']);
		assert.equal(caBody.matches[1].replacements[0], 'mida');
		assert.equal(caBody.matches[2].replacements[0], 'col·lecció');

		// 4. Upstream network failure falls back gracefully to local-fallback without 500
		const failingDeps = {
			fetch: async () => {
				throw new Error('Upstream timeout');
			},
		};
		const esRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ text: 'Un jarron de ceramica hecho a mano.', locale: 'es' }),
			}),
			env,
			failingDeps,
		);
		assert.equal(esRes.status, 200);
		const esBody = await esRes.json();
		assert.equal(esBody.engine, 'local-fallback');
		assert.deepEqual(
			esBody.matches.map((m) => m.token),
			['jarron', 'ceramica'],
		);

		const enRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ text: 'Handamde cermaic bowl for exibition.', locale: 'en' }),
			}),
			env,
			failingDeps,
		);
		const enBody = await enRes.json();
		assert.deepEqual(
			enBody.matches.map((m) => m.token),
			['Handamde', 'cermaic', 'exibition'],
		);
		assert.equal(enBody.matches[0].replacements[0], 'Handmade');

		// 5. Add custom studio dictionary term -> suppresses upstream match -> delete removes it
		const addRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/dictionary', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ term: 'RakuNou', locale: 'all', notes: 'Prova taller' }),
			}),
			env,
		);
		assert.equal(addRes.status, 201);

		const dictRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/dictionary', { headers: { Cookie: cookiePair } }),
			env,
		);
		const dictBody = await dictRes.json();
		assert.equal(dictBody.terms.some((t) => t.term === 'RakuNou'), true);

		const customCheckRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/spellcheck', {
				method: 'POST',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ text: 'Peça RakuNou de taller.', locale: 'ca' }),
			}),
			env,
			{
				fetch: async () =>
					Response.json({
						matches: [{ offset: 5, length: 7, shortMessage: 'Desconegut', replacements: [], rule: { id: 'R' } }],
					}),
			},
		);
		assert.deepEqual((await customCheckRes.json()).matches, []);

		const delRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/dictionary/RakuNou', {
				method: 'DELETE',
				headers: {
					Origin: 'https://admin.nautilusceramica.com',
					Cookie: cookiePair,
					'X-CSRF-Token': csrfToken,
				},
			}),
			env,
		);
		assert.equal(delRes.status, 200);
		void textCa;
		void upstreamMockDeps;
	} finally {
		db.close();
	}
});

test('Cloudflare Access RS256 JWT verification accepts valid token and rejects expired, wrong aud, bad signature or unauthorized email', async () => {
	resetAuthCaches();
	const db = await createMigratedTestDb(root);
	try {
		const { publicKey, privateKey } = await webcrypto.subtle.generateKey(
			{
				name: 'RSASSA-PKCS1-v1_5',
				modulusLength: 2048,
				publicExponent: new Uint8Array([1, 0, 1]),
				hash: 'SHA-256',
			},
			true,
			['sign', 'verify'],
		);
		const publicJwk = { ...(await webcrypto.subtle.exportKey('jwk', publicKey)), kid: 'key-1', alg: 'RS256', use: 'sig' };
		const env = {
			DB: db,
			CF_ACCESS_TEAM_DOMAIN: 'nautilus.cloudflareaccess.com',
			CF_ACCESS_AUD: 'aud-nautilus-admin',
			ALLOWED_ADMIN_EMAILS: 'zara@nautilusceramica.com',
		};
		const deps = {
			fetch: async () => Response.json({ keys: [publicJwk] }),
		};

		const nowSec = Math.floor(Date.now() / 1000);
		const validJwt = await signTestJwt({
			privateKey,
			kid: 'key-1',
			payload: {
				iss: 'https://nautilus.cloudflareaccess.com',
				aud: ['aud-nautilus-admin'],
				email: 'zara@nautilusceramica.com',
				exp: nowSec + 300,
			},
		});

		const okRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				headers: { 'CF-Access-Jwt-Assertion': validJwt },
			}),
			env,
			deps,
		);
		assert.equal(okRes.status, 200);

		const expiredJwt = await signTestJwt({
			privateKey,
			kid: 'key-1',
			payload: {
				iss: 'https://nautilus.cloudflareaccess.com',
				aud: ['aud-nautilus-admin'],
				email: 'zara@nautilusceramica.com',
				exp: nowSec - 10,
			},
		});
		const expiredRes = await handleAdminRequest(
			new Request('https://admin.nautilusceramica.com/api/admin/works', {
				headers: { 'CF-Access-Jwt-Assertion': expiredJwt },
			}),
			env,
			deps,
		);
		assert.equal(expiredRes.status, 401);

		const wrongAudJwt = await signTestJwt({
			privateKey,
			kid: 'key-1',
			payload: {
				iss: 'https://nautilus.cloudflareaccess.com',
				aud: ['other-app'],
				email: 'zara@nautilusceramica.com',
				exp: nowSec + 300,
			},
		});
		assert.equal(
			(
				await handleAdminRequest(
					new Request('https://admin.nautilusceramica.com/api/admin/works', {
						headers: { 'CF-Access-Jwt-Assertion': wrongAudJwt },
					}),
					env,
					deps,
				)
			).status,
			401,
		);

		const tamperedJwt = `${validJwt.slice(0, -4)}AAAA`;
		assert.equal(
			(
				await handleAdminRequest(
					new Request('https://admin.nautilusceramica.com/api/admin/works', {
						headers: { 'CF-Access-Jwt-Assertion': tamperedJwt },
					}),
					env,
					deps,
				)
			).status,
			401,
		);

		const strangerJwt = await signTestJwt({
			privateKey,
			kid: 'key-1',
			payload: {
				iss: 'https://nautilus.cloudflareaccess.com',
				aud: ['aud-nautilus-admin'],
				email: 'intruder@example.com',
				exp: nowSec + 300,
			},
		});
		assert.equal(
			(
				await handleAdminRequest(
					new Request('https://admin.nautilusceramica.com/api/admin/works', {
						headers: { 'CF-Access-Jwt-Assertion': strangerJwt },
					}),
					env,
					deps,
				)
			).status,
			403,
		);
	} finally {
		db.close();
	}
});
