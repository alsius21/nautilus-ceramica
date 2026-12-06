import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMigratedTestDb } from './d1-sqlite-shim.mjs';
import { handleSiteRequest } from '../workers/site/src/handler.mjs';
import {
	saveEditorialPage,
	listEditorialPagesAdmin,
	setWorkStatus,
	upsertWork,
} from '../workers/shared/d1-store.mjs';
import {
	eraseInquiryPii,
	getInquiryAdmin,
	listInquiriesAdmin,
	retryInquiryEmail,
} from '../workers/shared/inquiry-outbox.mjs';

const root = path.resolve(import.meta.dirname, '..');

function makeMemoryR2() {
	const store = new Map();
	return {
		store,
		async put(key, value, options = {}) {
			const bytes = value instanceof Uint8Array ? value : new Uint8Array(await new Response(value).arrayBuffer());
			store.set(key, { bytes, httpMetadata: options.httpMetadata ?? {}, httpEtag: `"${key.length}-${bytes.byteLength}"` });
		},
		async get(key) {
			const item = store.get(key);
			if (!item) return null;
			return {
				body: item.bytes,
				httpEtag: item.httpEtag,
				httpMetadata: item.httpMetadata,
			};
		},
	};
}

function makeMemoryCache() {
	const entries = new Map();
	return {
		entries,
		async match(req) {
			const hit = entries.get(req.url);
			return hit ? hit.clone() : undefined;
		},
		async put(req, res) {
			entries.set(req.url, res.clone());
		},
	};
}

function makeInquiryPost(fields) {
	const form = new FormData();
	for (const [k, v] of Object.entries(fields)) form.set(k, v);
	return new Request('https://nautilusceramica.com/api/inquiry', {
		method: 'POST',
		headers: {
			Origin: 'https://nautilusceramica.com',
			'CF-Connecting-IP': '198.51.100.42',
		},
		body: form,
	});
}

test('inquiry outbox persists before email failure, retries idempotently without duplicates, and erases PII for GDPR', async () => {
	const db = await createMigratedTestDb(root);
	try {
		let shouldFail = true;
		const sentEmails = [];
		const env = {
			DB: db,
			IP_HASH_SALT: 'test-salt-123',
			TURNSTILE_SECRET_KEY: 'test-secret',
			INQUIRY_FROM_EMAIL: 'info@nautilusceramica.com',
			INQUIRY_TO_EMAIL: 'info@nautilusceramica.com',
			ALLOWED_ORIGINS: 'https://nautilusceramica.com',
			ALLOWED_TURNSTILE_HOSTNAMES: 'nautilusceramica.com',
			EMAIL: {
				async send(msg) {
					if (shouldFail) throw new Error('SMTP gateway down');
					sentEmails.push(msg);
				},
			},
		};
		const deps = {
			fetch: async () => Response.json({ success: true, hostname: 'nautilusceramica.com' }),
		};

		const failedRes = await handleSiteRequest(
			makeInquiryPost({
				name: 'Laia Puig',
				email: 'laia@example.com',
				pieces: 'Setrillera terrosa',
				message: 'Voldria saber si l’envieu a Girona.',
				_language: 'ca',
				'cf-turnstile-response': 'valid-tok',
			}),
			env,
			null,
			deps,
		);
		assert.equal(failedRes.status, 502);
		const failedJson = await failedRes.json();
		assert.equal(failedJson.ok, false);
		assert.ok(failedJson.inquiryId);

		// Verify inquiry persisted in D1 despite email failure, and raw IP was never stored
		const list = await listInquiriesAdmin(db, { emailStatus: 'failed' });
		assert.equal(list.length, 1);
		assert.equal(list[0].id, failedJson.inquiryId);
		assert.equal(list[0].customerName, 'Laia Puig');
		assert.equal(list[0].customerEmail, 'laia@example.com');
		assert.equal(list[0].emailStatus, 'failed');
		assert.equal(list[0].emailAttempts, 1);

		const rawRow = await db.prepare('SELECT ip_hash FROM inquiries WHERE id = ?').bind(failedJson.inquiryId).first();
		assert.ok(rawRow.ip_hash && !rawRow.ip_hash.includes('198.51.100.42'));

		// Restore email and retry via outbox -> succeeds without creating duplicate inquiry
		shouldFail = false;
		const retryResult = await retryInquiryEmail(db, env, deps, failedJson.inquiryId, 'zara@nautilusceramica.com');
		assert.equal(retryResult.ok, true);
		assert.equal(sentEmails.length, 1);
		assert.equal(retryResult.inquiry.emailStatus, 'sent');
		assert.equal(retryResult.inquiry.emailAttempts, 2);
		assert.equal(retryResult.inquiry.emailLogs.length, 2);
		assert.equal((await listInquiriesAdmin(db)).length, 1);

		// Second retry must be refused idempotently
		await assert.rejects(
			() => retryInquiryEmail(db, env, deps, failedJson.inquiryId, 'zara@nautilusceramica.com'),
			(err) => err.status === 409,
		);
		assert.equal(sentEmails.length, 1);

		// GDPR erasure removes all PII while retaining non-PII record
		const erased = await eraseInquiryPii(db, failedJson.inquiryId);
		assert.equal(erased.customerName, null);
		assert.equal(erased.customerEmail, null);
		assert.equal(erased.message, null);
		assert.ok(erased.erasedAt);
		assert.equal(erased.piecesText, 'Setrillera terrosa');

		const checked = await getInquiryAdmin(db, failedJson.inquiryId);
		assert.equal(checked.customerEmail, null);
	} finally {
		db.close();
	}
});

test('public SSR worker renders updated D1 content, serves R2 media, emits 301 redirects, updates sitemap and enforces CSP', async () => {
	const db = await createMigratedTestDb(root);
	const media = makeMemoryR2();
	const cache = makeMemoryCache();
	try {
		const fakeWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
		const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
		const r2Key = 'works/gerro-mar/abcdef123456-full.webp';
		const smallR2Key = 'works/gerro-mar/abcdef123456-small.webp';
		const ogR2Key = 'works/gerro-mar/abcdef123456-og.jpg';
		await media.put(r2Key, fakeWebp);
		await media.put(smallR2Key, fakeWebp);
		await media.put(ogR2Key, fakeJpg);

		const created = await upsertWork(
			db,
			{
				title: { ca: 'Gerro de Mar', es: 'Jarrón de Mar', en: 'Sea Vase' },
				description: { ca: 'Esmalt celadon del taller.', es: 'Esmalte celadón.', en: 'Celadon glaze.' },
				slugs: { ca: 'gerro-de-mar', es: 'jarron-de-mar', en: 'sea-vase' },
				made: 'hoji',
				status: 'published',
				category: 'vase',
				shop: { available: true, status: 'available', price: 85, dimensions: '25 × 12 cm' },
				images: [
					{
						file: 'works/gerro-mar/abcdef123456',
						source: 'r2',
						r2Key,
						smallR2Key,
						ogR2Key,
						width: 1200,
						height: 1600,
						smallWidth: 680,
						alt: { ca: 'Gerro de Mar alt', es: 'Jarrón alt', en: 'Sea Vase alt' },
					},
				],
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);

		const pages = await listEditorialPagesAdmin(db);
		await saveEditorialPage(
			db,
			'about',
			{ ...pages.about.content, ca: { ...pages.about.content.ca, title: 'Sobre la Zara — Estudi Actualitzat' } },
			'zara@nautilusceramica.com',
		);

		const env = { DB: db, MEDIA: media };
		const deps = { cache };

		// 1. Raw SSR HTML contains updated work, OG image URL, dimensions, and strict CSP
		const workRes = await handleSiteRequest(new Request('https://nautilusceramica.com/galeria/gerro-de-mar/'), env, null, deps);
		assert.equal(workRes.status, 200);
		const workHtml = await workRes.text();
		assert.match(workHtml, /<title>Gerro de Mar · nautilusceramica<\/title>/);
		assert.match(workHtml, /og:image" content="https:\/\/nautilusceramica\.com\/media\/works\/gerro-mar\/abcdef123456-og\.jpg"/);
		assert.match(workHtml, /"@type":"VisualArtwork"/);
		assert.match(workHtml, /width="1200"/);
		assert.match(workHtml, /height="1600"/);
		assert.match(workHtml, /srcSet="\/media\/works\/gerro-mar\/abcdef123456-small\.webp 680w/i);

		const shopWorkRes = await handleSiteRequest(new Request('https://nautilusceramica.com/botiga/article/gerro-de-mar/'), env, null, deps);
		assert.equal(shopWorkRes.status, 200);
		assert.match(await shopWorkRes.text(), /"@type":"Product"/);

		const exRes = await handleSiteRequest(new Request('https://nautilusceramica.com/exposicions/argilla-2026/'), env, null, deps);
		assert.equal(exRes.status, 200);
		assert.match(await exRes.text(), /"@type":"ExhibitionEvent"/);

		// Multi-variant srcSet emission & serving
		const v360Key = 'works/gerro-mar/fedcba654321-w360.webp';
		const v640Key = 'works/gerro-mar/fedcba654321-w640.webp';
		const v960Key = 'works/gerro-mar/fedcba654321-w960.webp';
		const v1280Key = 'works/gerro-mar/fedcba654321-w1280.webp';
		const vFullKey = 'works/gerro-mar/fedcba654321-full.webp';
		const vOgKey = 'works/gerro-mar/fedcba654321-og.jpg';
		for (const k of [v360Key, v640Key, v960Key, v1280Key, vFullKey]) await media.put(k, fakeWebp);
		await media.put(vOgKey, fakeJpg);

		await upsertWork(
			db,
			{
				title: { ca: 'Gerro Multi SSR', es: 'Jarrón Multi SSR', en: 'Multi SSR Vase' },
				description: { ca: 'Amb totes les variants.', es: 'Con todas las variantes.', en: 'With all variants.' },
				slugs: { ca: 'gerro-multi-ssr', es: 'jarron-multi-ssr', en: 'multi-ssr-vase' },
				made: 'hoji',
				status: 'published',
				shop: { available: false, status: 'sold' },
				images: [
					{
						file: 'works/gerro-mar/fedcba654321',
						source: 'r2',
						r2Key: vFullKey,
						smallR2Key: v640Key,
						ogR2Key: vOgKey,
						width: 1600,
						height: 1200,
						smallWidth: 640,
						variants: [
							{ width: 360, height: 270, r2Key: v360Key },
							{ width: 640, height: 480, r2Key: v640Key },
							{ width: 960, height: 720, r2Key: v960Key },
							{ width: 1280, height: 960, r2Key: v1280Key },
						],
						alt: { ca: 'Gerro Multi', es: 'Jarrón Multi', en: 'Multi Vase' },
					},
				],
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);

		const multiRes = await handleSiteRequest(new Request('https://nautilusceramica.com/galeria/gerro-multi-ssr/'), env, null, deps);
		assert.equal(multiRes.status, 200);
		const multiHtml = await multiRes.text();
		assert.match(
			multiHtml,
			/srcSet="\/media\/works\/gerro-mar\/fedcba654321-w360\.webp 360w, \/media\/works\/gerro-mar\/fedcba654321-w640\.webp 640w, \/media\/works\/gerro-mar\/fedcba654321-w960\.webp 960w, \/media\/works\/gerro-mar\/fedcba654321-w1280\.webp 1280w, \/media\/works\/gerro-mar\/fedcba654321-full\.webp 1600w"/i,
		);
		const variantMediaRes = await handleSiteRequest(new Request(`https://nautilusceramica.com/media/${v360Key}`), env, null, deps);
		assert.equal(variantMediaRes.status, 200);
		assert.equal(variantMediaRes.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');

		const csp = workRes.headers.get('Content-Security-Policy') || '';
		const scriptSrcMatch = /script-src ([^;]+)/.exec(csp);
		assert.ok(scriptSrcMatch && !scriptSrcMatch[1].includes("'unsafe-inline'"));

		// 2. Media endpoint serves R2 OG JPEG and immutable caching
		const ogRes = await handleSiteRequest(new Request(`https://nautilusceramica.com/media/${ogR2Key}`), env, null, deps);
		assert.equal(ogRes.status, 200);
		assert.equal(ogRes.headers.get('Content-Type'), 'image/jpeg');
		assert.equal(ogRes.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');

		// 3. About edit appears in SSR HTML and query-string requests reuse versioned edge cache
		const aboutRes = await handleSiteRequest(new Request('https://nautilusceramica.com/sobre/'), env, null, deps);
		assert.equal(aboutRes.status, 200);
		assert.equal(aboutRes.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
		assert.match(await aboutRes.text(), /Sobre la Zara — Estudi Actualitzat/);

		const cachedEntryKey = [...cache.entries.keys()].find((k) => k.endsWith('/sobre/'));
		assert.ok(cachedEntryKey, 'Expected /sobre/ to be cached in edgeCache under versioned key');
		assert.equal(cache.entries.get(cachedEntryKey).headers.get('Cache-Control'), 'public, max-age=3600');

		let dbCallsOnCacheHit = 0;
		const cachedDb = {
			prepare(sql) {
				dbCallsOnCacheHit += 1;
				return db.prepare(sql);
			},
		};
		const cachedHitRes = await handleSiteRequest(
			new Request('https://nautilusceramica.com/sobre/?utm_source=instagram'),
			{ ...env, DB: cachedDb },
			null,
			deps,
		);
		assert.equal(cachedHitRes.status, 200);
		assert.equal(cachedHitRes.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
		assert.match(await cachedHitRes.text(), /Sobre la Zara — Estudi Actualitzat/);
		assert.equal(dbCallsOnCacheHit, 1, 'Cache hit should only query getContentVersion and skip loadPublicSnapshot');

		// 4. Sitemap includes new piece and robots.txt has zero admin/editor paths
		const sitemapRes = await handleSiteRequest(new Request('https://nautilusceramica.com/sitemap-0.xml'), env, null, deps);
		assert.equal(sitemapRes.status, 200);
		const sitemapXml = await sitemapRes.text();
		assert.ok(sitemapXml.includes('https://nautilusceramica.com/galeria/gerro-de-mar/'));
		assert.ok(sitemapXml.includes('https://nautilusceramica.com/botiga/article/gerro-de-mar/'));

		const robotsRes = await handleSiteRequest(new Request('https://nautilusceramica.com/robots.txt'), env, null, deps);
		const robotsText = await robotsRes.text();
		assert.ok(!robotsText.includes('admin') && !robotsText.includes('contingut'));

		// 5. Slug rename emits HTTP 301 for both gallery and shop routes
		await upsertWork(
			db,
			{ ...created, slugs: { ca: 'gerro-blau-mar', es: 'jarron-de-mar', en: 'sea-vase' } },
			'zara@nautilusceramica.com',
		);

		const oldGalleryRes = await handleSiteRequest(new Request('https://nautilusceramica.com/galeria/gerro-de-mar/'), env, null, deps);
		assert.equal(oldGalleryRes.status, 301);
		assert.equal(oldGalleryRes.headers.get('Location'), 'https://nautilusceramica.com/galeria/gerro-blau-mar/');

		const oldShopRes = await handleSiteRequest(new Request('https://nautilusceramica.com/botiga/article/gerro-de-mar/'), env, null, deps);
		assert.equal(oldShopRes.status, 301);
		assert.equal(oldShopRes.headers.get('Location'), 'https://nautilusceramica.com/botiga/article/gerro-blau-mar/');

		// 6. Archiving removes piece from public site (404) and sitemap
		await setWorkStatus(db, created.id, 'archived', 'zara@nautilusceramica.com');
		const archivedRes = await handleSiteRequest(new Request('https://nautilusceramica.com/galeria/gerro-blau-mar/'), env, null, deps);
		assert.equal(archivedRes.status, 404);
		const updatedSitemap = await (await handleSiteRequest(new Request('https://nautilusceramica.com/sitemap-0.xml'), env, null, deps)).text();
		assert.ok(!updatedSitemap.includes('gerro-blau-mar'));
	} finally {
		db.close();
	}
});
