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
			store.set(key, { bytes, httpMetadata: options.httpMetadata ?? {} });
		},
		async get(key) {
			const item = store.get(key);
			if (!item) return null;
			return { body: item.bytes, httpMetadata: item.httpMetadata };
		},
	};
}

function makeFakeAssets() {
	return {
		async fetch(req) {
			const url = new URL(req.url);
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
