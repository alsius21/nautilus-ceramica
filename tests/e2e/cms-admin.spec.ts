import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import zlib from 'node:zlib';
import { startLocalCmsServers } from '../../tools/local-cms-server.mjs';

function makePngBuffer(width = 48, height = 48) {
	const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

	function crc32(buf) {
		let c = 0xffffffff;
		for (let i = 0; i < buf.length; i += 1) {
			c ^= buf[i];
			for (let k = 0; k < 8; k += 1) {
				c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
			}
		}
		return (c ^ 0xffffffff) >>> 0;
	}

	function chunk(type, data) {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(data.length, 0);
		const typeBuf = Buffer.from(type, 'ascii');
		const crcBuf = Buffer.alloc(4);
		crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
		return Buffer.concat([len, typeBuf, data, crcBuf]);
	}

	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 2; // RGB
	ihdr[10] = 0;
	ihdr[11] = 0;
	ihdr[12] = 0;

	const rawRows = Buffer.alloc(height * (1 + width * 3));
	for (let y = 0; y < height; y += 1) {
		const rowOffset = y * (1 + width * 3);
		rawRows[rowOffset] = 0;
		for (let x = 0; x < width; x += 1) {
			const px = rowOffset + 1 + x * 3;
			rawRows[px] = 160;
			rawRows[px + 1] = 185;
			rawRows[px + 2] = 172;
		}
	}

	const idat = zlib.deflateSync(rawRows);
	return Buffer.concat([
		signature,
		chunk('IHDR', ihdr),
		chunk('IDAT', idat),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

let servers;

test.beforeAll(async () => {
	servers = await startLocalCmsServers();
});

test.afterAll(async () => {
	if (servers) await servers.close();
});

test('full CMS admin workflow publishes to public SSR HTML, OG JPEG, 301 redirects, editorial copy and inquiry RGPD outbox', async ({ page, request }) => {
	const consoleErrors = [];
	const pageErrors = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') consoleErrors.push(msg.text());
	});
	page.on('pageerror', (err) => pageErrors.push(err.message));

	// 1. Admin origin security headers, robots.txt, and fail-closed API
	const unauthApi = await request.get(`${servers.adminOrigin}/api/admin/works`);
	expect(unauthApi.status()).toBe(401);

	const adminRobots = await request.get(`${servers.adminOrigin}/robots.txt`);
	expect(adminRobots.status()).toBe(200);
	expect(await adminRobots.text()).toContain('Disallow: /');

	const adminPageRes = await page.goto(servers.adminOrigin);
	expect(adminPageRes?.headers()['x-robots-tag']).toBe('noindex, nofollow, noarchive, nosnippet');
	expect(adminPageRes?.headers()['cache-control']).toBe('no-store, private');

	// 2. Authenticate via Admin UI
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();
	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();

	const hasOverflowInitial = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
	expect(hasOverflowInitial).toBe(false);

	// 3. Create new piece uploading real PNG -> Canvas WebP + 1200x630 OG JPEG -> R2
	await page.getByRole('button', { name: '+ Nova peça' }).click();
	await page.getByLabel('Títol (CA)').fill('Gerro E2E');
	await page.getByLabel('Descripció (CA)').fill('Peça modelada a mà per a proves E2E.');
	await page.getByLabel('Slug URL (CA)').fill('gerro-e2e');
	await page.getByLabel('Visible a la botiga').check();
	await page.getByLabel('Disponibilitat').selectOption('available');
	await page.getByLabel('Preu (€ enter)').fill('75');

	const png = makePngBuffer(64, 64);
	await page.locator('input[type="file"]').setInputFiles({
		name: 'gerro-e2e.png',
		mimeType: 'image/png',
		buffer: png,
	});
	await expect(page.locator('.photo-item')).toHaveCount(1);

	await page.getByRole('button', { name: 'Publicar peça' }).click();
	await expect(page.getByRole('status')).toContainText('Peça «Gerro E2E» desada correctament.');

	// 4. Verify raw HTTP SSR HTML (no JS) + OG JPEG + sitemap-0.xml on public site
	const rawWorkRes = await request.get(`${servers.publicOrigin}/galeria/gerro-e2e/`);
	expect(rawWorkRes.status()).toBe(200);
	const rawWorkHtml = await rawWorkRes.text();
	expect(rawWorkHtml).toContain('<title>Gerro E2E · nautilusceramica</title>');
	expect(rawWorkHtml).toContain('width="64"');
	expect(rawWorkHtml).toContain('height="64"');
	const ogMatch = /<meta property="og:image" content="([^"]+)"/.exec(rawWorkHtml);
	expect(ogMatch?.[1]).toMatch(/\/media\/works\/gerro-e2e\/[a-f0-9]{12}-og\.jpg$/);

	const ogRes = await request.get(ogMatch[1]);
	expect(ogRes.status()).toBe(200);
	expect(ogRes.headers()['content-type']).toBe('image/jpeg');

	const sitemapRes = await request.get(`${servers.publicOrigin}/sitemap-0.xml`);
	const sitemapXml = await sitemapRes.text();
	expect(sitemapXml).toContain(`${servers.publicOrigin}/galeria/gerro-e2e/`);
	expect(sitemapXml).toContain(`${servers.publicOrigin}/botiga/article/gerro-e2e/`);

	// 5. Rename slug -> HTTP 301 redirect from old slug to new slug
	const pieceRow = page.locator('article.work-row', { hasText: 'Gerro E2E' });
	await pieceRow.getByRole('button', { name: 'Editar' }).click();
	await page.getByLabel('Slug URL (CA)').fill('gerro-e2e-nou');
	await page.getByRole('button', { name: 'Publicar canvis' }).click();
	await expect(page.getByRole('status')).toContainText('Peça «Gerro E2E» desada correctament.');

	const redirectRes = await request.get(`${servers.publicOrigin}/galeria/gerro-e2e/`, { maxRedirects: 0 });
	expect(redirectRes.status()).toBe(301);
	expect(redirectRes.headers()['location']).toBe(`${servers.publicOrigin}/galeria/gerro-e2e-nou/`);

	// 6. Edit About copy dynamically -> reflected immediately in public SSR HTML
	await page.getByRole('tab', { name: 'Textos i Estudi' }).click();
	await page.getByRole('button', { name: 'Sobre Zara' }).click();
	await page.getByLabel('Títol', { exact: true }).fill('Sobre Zara · Taller E2E');
	await page.getByRole('button', { name: 'Publicar canvis' }).click();
	await expect(page.getByRole('status')).toContainText('desat i publicat');

	const aboutRes = await request.get(`${servers.publicOrigin}/sobre/`);
	expect(aboutRes.status()).toBe(200);
	expect(await aboutRes.text()).toContain('Sobre Zara · Taller E2E');

	// 7. Archive piece -> removed from public site & sitemap
	await page.getByRole('tab', { name: 'Obra i Botiga' }).click();
	const updatedRow = page.locator('article.work-row', { hasText: 'Gerro E2E' });
	await updatedRow.getByRole('button', { name: 'Arxivar' }).click();
	await expect(page.getByRole('status')).toContainText('Arxivada');

	const archivedPublicRes = await request.get(`${servers.publicOrigin}/galeria/gerro-e2e-nou/`);
	expect(archivedPublicRes.status()).toBe(404);
	const updatedSitemap = await (await request.get(`${servers.publicOrigin}/sitemap-0.xml`)).text();
	expect(updatedSitemap).not.toContain('gerro-e2e-nou');

	// 8. Inquiry outbox fault-injection -> persisted as failed -> idempotent retry -> GDPR erase
	servers.setEmailShouldFail(true);
	const inquiryRes = await request.post(`${servers.publicOrigin}/api/inquiry`, {
		headers: { Origin: servers.publicOrigin },
		form: {
			name: 'Marta E2E',
			email: 'marta@example.com',
			pieces: 'Setrillera terrosa',
			message: 'Quan estaria disponible?',
			_language: 'ca',
			'cf-turnstile-response': 'local-token',
		},
	});
	expect(inquiryRes.status()).toBe(502);
	servers.setEmailShouldFail(false);

	await page.getByRole('tab', { name: /Sol·licituds/ }).click();
	await expect(page.getByRole('heading', { name: 'Sol·licituds i correus' })).toBeVisible();
	await expect(page.locator('.inquiry-card', { hasText: 'Marta E2E' })).toContainText('Error d’enviament');

	await page.getByRole('button', { name: 'Reintentar enviament' }).click();
	await expect(page.getByRole('status')).toContainText('Correu reenviat correctament.');
	expect(servers.sentEmails.length).toBe(1);

	await page.getByRole('button', { name: 'Esborrat RGPD' }).click();
	await page.getByRole('button', { name: 'Confirmar esborrat definitiu' }).click();
	await expect(page.getByRole('status')).toContainText('anonimitzades');
	await expect(page.locator('article')).toContainText('Sol·licitud anonimitzada');

	// 9. Check Exhibitions tab + layout overflow + zero runtime errors
	await page.getByRole('tab', { name: 'Exposicions' }).click();
	await expect(page.getByRole('heading', { name: 'Exposicions' })).toBeVisible();

	const hasOverflowFinal = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
	expect(hasOverflowFinal).toBe(false);
	expect(consoleErrors).toEqual([]);
	expect(pageErrors).toEqual([]);
});

test('multi-resolution responsive pipeline respects EXIF orientation, prevents upscaling, picks tight srcSet rungs across viewports, and maintains CLS=0', async ({ browser, page, request }) => {
	const adminLogin = async (p: typeof page) => {
		await p.goto(servers.adminOrigin);
		await p.getByLabel('Correu').fill('zara@nautilusceramica.com');
		await p.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
		await p.getByRole('button', { name: 'Entrar al taller' }).click();
		await p.getByRole('button', { name: 'Backoffice' }).click();
		await expect(p.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();
	};

	// Synthesize a 1200x1800 portrait JPEG with EXIF Orientation=6 (90° CW -> upright is 1800x1200 landscape!)
	const rawWidth = 1200;
	const rawHeight = 1800;
	const rawPixels = Buffer.alloc(rawWidth * rawHeight * 3);
	for (let y = 0; y < rawHeight; y += 1) {
		for (let x = 0; x < rawWidth; x += 1) {
			const idx = (y * rawWidth + x) * 3;
			const isLeft = x < rawWidth / 2;
			rawPixels[idx] = isLeft ? 175 : 225;
			rawPixels[idx + 1] = isLeft ? 105 : 220;
			rawPixels[idx + 2] = isLeft ? 85 : 208;
		}
	}
	const exifJpeg = await sharp(rawPixels, { raw: { width: rawWidth, height: rawHeight, channels: 3 } })
		.withMetadata({ orientation: 6 })
		.jpeg({ quality: 88 })
		.toBuffer();

	await adminLogin(page);
	await page.getByRole('button', { name: '+ Nova peça' }).click();
	await page.getByLabel('Títol (CA)').fill('Expositor Exif Test');
	await page.getByLabel('Descripció (CA)').fill('Prova de variants responsives i orientació EXIF.');
	await page.getByLabel('Slug URL (CA)').fill('expositor-exif-test');

	await page.locator('input[type="file"]').setInputFiles({
		name: 'ceramic-exif.jpg',
		mimeType: 'image/jpeg',
		buffer: exifJpeg,
	});
	await expect(page.locator('.photo-item')).toHaveCount(1);

	await page.getByRole('button', { name: 'Publicar peça' }).click();
	await expect(page.getByRole('status')).toContainText('Peça «Expositor Exif Test» desada correctament.', { timeout: 15_000 });

	const ssrRes = await request.get(`${servers.publicOrigin}/galeria/expositor-exif-test/`);
	expect(ssrRes.status()).toBe(200);
	const ssrHtml = await ssrRes.text();
	// Upright rotated dimensions: 1600x1067 landscape (full scaled from 1800x1200)
	expect(ssrHtml).toContain('width="1600"');
	expect(ssrHtml).toContain('height="1067"');
	expect(ssrHtml).toContain('-w360.webp 360w');
	expect(ssrHtml).toContain('-w640.webp 640w');
	expect(ssrHtml).toContain('-w960.webp 960w');
	expect(ssrHtml).toContain('-w1280.webp 1280w');
	expect(ssrHtml).toContain('-full.webp 1600w');

	// Verify browser srcSet selection and CLS=0 across mobile 1x, mobile 2x, tablet 2x, desktop 1x
	const viewports = [
		{ width: 375, height: 812, dpr: 1, forbidFull: true },
		{ width: 390, height: 844, dpr: 2, forbidFull: true },
		{ width: 768, height: 1024, dpr: 2, forbidFull: true },
		{ width: 1440, height: 900, dpr: 1, forbidFull: true },
	];

	for (const vp of viewports) {
		const ctx = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
		});
		const vpPage = await ctx.newPage();
		await vpPage.route('**/media/**', async (route) => {
			await new Promise((r) => setTimeout(r, 450));
			await route.continue();
		});
		await vpPage.addInitScript(() => {
			const win = window as unknown as {
				__clsTotal: number;
				__clsDuringMedia: number;
				__clsSources: string[];
			};
			win.__clsTotal = 0;
			win.__clsDuringMedia = 0;
			win.__clsSources = [];
			new PerformanceObserver((list) => {
				for (const entry of list.getEntries() as Array<{ startTime: number; value?: number; hadRecentInput?: boolean; sources?: Array<{ node?: Element | null }> }>) {
					if (!entry.hadRecentInput && typeof entry.value === 'number') {
						win.__clsTotal += entry.value;
						if (entry.startTime >= 400) {
							win.__clsDuringMedia += entry.value;
						}
						const nodes = (entry.sources ?? []).map((s) => `${s.node?.tagName ?? '?'}.${s.node?.className ?? ''}`).join(', ');
						win.__clsSources.push(`${entry.value.toFixed(4)}@${Math.round(entry.startTime)}:[${nodes}]`);
					}
				}
			}).observe({ type: 'layout-shift', buffered: true });
		});

		await vpPage.goto(`${servers.publicOrigin}/galeria/expositor-exif-test/`, { waitUntil: 'networkidle' });
		const metrics = await vpPage.evaluate(() => {
			const win = window as unknown as {
				__clsTotal: number;
				__clsDuringMedia: number;
				__clsSources: string[];
			};
			const img = document.querySelector<HTMLImageElement>('.studio-front img');
			const loadedResources = performance
				.getEntriesByType('resource')
				.map((e) => e.name)
				.filter((n) => n.includes('/media/'));
			return {
				currentSrc: img?.currentSrc ?? '',
				naturalWidth: img?.naturalWidth ?? 0,
				naturalHeight: img?.naturalHeight ?? 0,
				cls: win.__clsTotal,
				clsDuringMedia: win.__clsDuringMedia,
				clsSources: win.__clsSources,
				loadedResources,
			};
		});

		expect(metrics.naturalWidth).toBeGreaterThan(0);
		expect(metrics.naturalWidth).toBeGreaterThan(metrics.naturalHeight);
		expect(metrics.cls).toBeLessThan(0.05);
		expect(metrics.clsDuringMedia, `Media load CLS sources: ${metrics.clsSources.join(' | ')}`).toBe(0);
		if (vp.forbidFull) {
			expect(metrics.currentSrc, `Viewport ${vp.width}@${vp.dpr}x picked full instead of tight rung: ${metrics.currentSrc}`).not.toContain('-full.webp');
			expect(metrics.loadedResources.some((r) => r.includes('-full.webp'))).toBe(false);
		}
		await ctx.close();
	}
});

test('SEO analyzer audits real SSR JSON-LD and cross-locale parity while preserving handcrafted meta descriptions', async ({ page, request }) => {
	await page.goto(servers.adminOrigin);
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();
	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();

	await page.getByRole('button', { name: '+ Nova peça' }).click();
	await page.getByLabel('Títol (CA)').fill('Copa Celadon');
	await page.getByLabel('Descripció (CA)').fill('Copa feta a mà al torn amb esmalt celadon suau de taller.');
	await page.getByLabel('Meta descripció SEO (CA)').fill('Copa Celadon de gres fet a mà per Nautilus Ceràmica.');
	await page.getByLabel('Slug URL (CA)').fill('copa-celadon');
	await page.getByLabel('Visible a la botiga').check();
	await page.getByLabel('Disponibilitat').selectOption('available');
	await page.getByLabel('Preu (€ enter)').fill('48');

	await page.locator('input[type="file"]').setInputFiles({
		name: 'copa-celadon.png',
		mimeType: 'image/png',
		buffer: makePngBuffer(64, 64),
	});
	await expect(page.locator('.photo-item')).toHaveCount(1);

	// Open SEO panel while ES/EN are blank -> warnings should appear
	await page.getByRole('button', { name: 'Revisar SEO' }).click();
	const seoCard = page.locator('.seo-audit-card');
	await expect(seoCard).toContainText('avis');
	await seoCard.getByRole('button', { name: /^ES/ }).click();
	await expect(seoCard).toContainText('Falta traduir el títol a ES');

	// Translate ES/EN + handcrafted meta + unique alt
	await page.getByLabel('Títol (ES)').fill('Copa Celadón');
	await page.getByLabel('Títol (EN)').fill('Celadon Cup');
	await page.getByLabel('Descripció (ES)').fill('Copa hecha a mano al torno con esmalte celadón suave.');
	await page.getByLabel('Descripció (EN)').fill('Wheel-thrown stoneware cup with soft celadon glaze.');
	await page.getByLabel('Meta descripció SEO (ES)').fill('Copa Celadón artesanal de gres hecha a mano.');
	await page.getByLabel('Meta descripció SEO (EN)').fill('Handmade stoneware Celadon Cup by Nautilus Ceràmica.');
	await page.getByLabel('Alt (CA)').fill('Vista frontal de la copa celadon sobre fusta clara');
	await page.getByLabel('Alt (ES)').fill('Vista frontal de la copa celadón sobre madera clara');
	await page.getByLabel('Alt (EN)').fill('Front view of the celadon cup on light wood');

	await page.getByRole('button', { name: 'Publicar peça' }).click();
	await expect(page.getByRole('status')).toContainText('Peça «Copa Celadon» desada correctament.');

	// Handcrafted meta description must survive save verbatim, and JSON-LD types match route kind
	const galleryHtml = await (await request.get(`${servers.publicOrigin}/galeria/copa-celadon/`)).text();
	expect(galleryHtml).toContain('content="Copa Celadon de gres fet a mà per Nautilus Ceràmica."');
	expect(galleryHtml).toContain('"@type":"VisualArtwork"');

	const shopHtml = await (await request.get(`${servers.publicOrigin}/botiga/article/copa-celadon/`)).text();
	expect(shopHtml).toContain('"@type":"Product"');
	expect(shopHtml).toContain('"price":48');

	const exHtml = await (await request.get(`${servers.publicOrigin}/exposicions/argilla-2026/`)).text();
	expect(exHtml).toContain('"@type":"ExhibitionEvent"');

	// Re-open piece and confirm handcrafted meta persists in form
	await page.locator('article.work-row', { hasText: 'Copa Celadon' }).getByRole('button', { name: 'Editar' }).click();
	await expect(page.getByLabel('Meta descripció SEO (CA)')).toHaveValue('Copa Celadon de gres fet a mà per Nautilus Ceràmica.');
	await expect(page.getByLabel('Meta descripció SEO (ES)')).toHaveValue('Copa Celadón artesanal de gres hecha a mano.');
});

test('trilingual spellcheck enforces field lang attributes, catches Catalan/Spanish/English errors with one-click fixes, and persists D1 studio dictionary', async ({ page }) => {
	await page.goto(servers.adminOrigin);
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();
	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();

	await page.getByRole('button', { name: '+ Nova peça' }).click();

	// Verify explicit lang and spellcheck hygiene
	await expect(page.getByLabel('Descripció (CA)')).toHaveAttribute('lang', 'ca');
	await expect(page.getByLabel('Descripció (ES)')).toHaveAttribute('lang', 'es');
	await expect(page.getByLabel('Descripció (EN)')).toHaveAttribute('lang', 'en');
	await expect(page.getByLabel('Slug URL (CA)')).toHaveAttribute('spellcheck', 'false');

	// Type Catalan text with real errors + ceramic terms (Hoji, celadon, Argillà)
	const descField = page.getByLabel('Descripció (CA)');
	await descField.fill('Una ceramica de tamany petit per a la col·leccio de Hoji i celadon.');

	const spellStrip = page.locator('[data-field-key="description.ca"] .spell-strip');
	await expect(spellStrip).toBeVisible();
	await expect(spellStrip).toContainText('ceramica');
	await expect(spellStrip).toContainText('tamany');
	await expect(spellStrip).toContainText('col·leccio');
	await expect(spellStrip).not.toContainText('Hoji');
	await expect(spellStrip).not.toContainText('celadon');

	// One-click replacement chips fix the text cleanly without corrupting surrounding copy
	await spellStrip.getByRole('button', { name: 'ceràmica', exact: true }).click();
	await spellStrip.getByRole('button', { name: 'mida', exact: true }).click();
	await spellStrip.getByRole('button', { name: 'col·lecció', exact: true }).click();
	await expect(descField).toHaveValue('Una ceràmica de mida petit per a la col·lecció de Hoji i celadon.');
	await expect(spellStrip).toHaveCount(0);

	// Persist custom term to D1 studio dictionary and verify across full page reload
	await page.getByRole('tab', { name: 'Textos i Estudi' }).click();
	await page.getByRole('button', { name: 'Estudi i botiga' }).click();
	const dictCard = page.getByRole('region', { name: 'Diccionari del taller' });
	await expect(dictCard).toContainText('Hoji');
	await dictCard.getByPlaceholder('Nou terme (p. ex. RakuNou)').fill('EsmaltNautilus');
	await dictCard.getByRole('button', { name: 'Afegir terme' }).click();
	await expect(dictCard).toContainText('EsmaltNautilus');

	await page.reload();
	await page.getByRole('button', { name: 'Backoffice' }).click();
	await page.getByRole('tab', { name: 'Textos i Estudi' }).click();
	await page.getByRole('button', { name: 'Estudi i botiga' }).click();
	await expect(page.getByRole('region', { name: 'Diccionari del taller' })).toContainText('EsmaltNautilus');
});

test('unified live preview iframe renders real public components across viewports/themes/locales, supports click-to-edit, isolates drafts, and matches published SSR parity', async ({ page, request }) => {
	const consoleErrors: string[] = [];
	const pageErrors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') consoleErrors.push(msg.text());
	});
	page.on('pageerror', (err) => pageErrors.push(err.message));

	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto(servers.adminOrigin);
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();
	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();

	// 1. Draft work updates live in real preview iframe without leaking to public site
	await page.getByRole('button', { name: '+ Nova peça' }).click();
	await page.getByLabel('Títol (CA)').fill('Bol Esborrany Live');
	await page.getByLabel('Descripció (CA)').fill('Text d’esborrany abans de publicar.');
	await page.getByLabel('Slug URL (CA)').fill('bol-esborrany-live');
	await page.getByLabel('Títol (ES)').fill('Cuenco Borrador Live');
	await page.getByLabel('Descripció (ES)').fill('Texto en castellano antes de publicar.');

	const previewFrame = page.frameLocator('iframe[title="Previsualització real de la pàgina"]');
	await expect(previewFrame.locator('.studio-piece-intro h1')).toHaveText('Bol Esborrany Live');
	await expect(previewFrame.locator('.studio-piece-intro')).toContainText('Text d’esborrany abans de publicar.');

	// Click-to-edit inside iframe focuses the corresponding form input
	await previewFrame.locator('.studio-piece-intro h1').click();
	await expect(page.getByLabel('Títol (CA)')).toBeFocused();
	await page.getByLabel('Títol (CA)').fill('Bol Clicat Des De Preview');
	await expect(previewFrame.locator('.studio-piece-intro h1')).toHaveText('Bol Clicat Des De Preview');

	// Verify responsive viewport presets change real iframe CSS width (375 / 768 / 1440)
	const previewSection = page.locator('.preview-pane');
	await previewSection.getByRole('button', { name: 'Mòbil 375' }).click();
	expect(await previewFrame.locator('html').evaluate((el) => el.ownerDocument.defaultView?.innerWidth)).toBe(375);
	await previewSection.getByRole('button', { name: 'Tauleta 768' }).click();
	expect(await previewFrame.locator('html').evaluate((el) => el.ownerDocument.defaultView?.innerWidth)).toBe(768);
	await previewSection.getByRole('button', { name: 'Escriptori 1440' }).click();
	expect(await previewFrame.locator('html').evaluate((el) => el.ownerDocument.defaultView?.innerWidth)).toBe(1440);

	// Switch locale & dark theme in preview
	await previewSection.getByRole('button', { name: 'ES', exact: true }).click();
	await expect(previewFrame.locator('.studio-piece-intro h1')).toHaveText('Cuenco Borrador Live');
	await previewSection.getByRole('button', { name: 'Clar' }).click();
	await expect(previewFrame.locator('html')).toHaveAttribute('data-theme', 'dark');

	// Save as draft -> public site must still return 404 and omit from sitemap-0.xml
	await page.locator('input[type="file"]').setInputFiles({
		name: 'draft-bowl.png',
		mimeType: 'image/png',
		buffer: makePngBuffer(64, 64),
	});
	await page.getByRole('button', { name: 'Desar esborrany' }).click();
	await expect(page.getByRole('status')).toContainText('desada correctament');

	const draftPublicRes = await request.get(`${servers.publicOrigin}/galeria/bol-esborrany-live/`);
	expect(draftPublicRes.status()).toBe(404);
	const sitemapXml = await (await request.get(`${servers.publicOrigin}/sitemap-0.xml`)).text();
	expect(sitemapXml).not.toContain('bol-esborrany-live');

	// 2. Edit About page with live preview and check visual/typography parity against published SSR /sobre/
	await page.getByRole('tab', { name: 'Textos i Estudi' }).click();
	await page.getByRole('button', { name: 'Sobre Zara' }).click();
	await page.getByLabel('Títol', { exact: true }).fill('Sobre Zara · Paritat Visual');
	await expect(previewFrame.locator('.studio-editorial-intro h1')).toHaveText('Sobre Zara · Paritat Visual');
	const previewHeadingStyle = await previewFrame.locator('.studio-editorial-intro h1').evaluate((el) => {
		const cs = getComputedStyle(el);
		return { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight };
	});

	await page.getByRole('button', { name: 'Publicar canvis' }).click();
	await expect(page.getByRole('status')).toContainText('desat i publicat');

	// Check zero horizontal overflow on admin at 1440px, 768px, and 375px
	for (const width of [1440, 768, 375]) {
		await page.setViewportSize({ width, height: 844 });
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
		expect(overflow, `Admin overflow at width ${width}`).toBe(false);
	}

	// Verify published SSR /sobre/ matches preview heading & typography
	await page.goto(`${servers.publicOrigin}/sobre/`);
	await expect(page.locator('.studio-editorial-intro h1')).toHaveText('Sobre Zara · Paritat Visual');
	const publishedHeadingStyle = await page.locator('.studio-editorial-intro h1').evaluate((el) => {
		const cs = getComputedStyle(el);
		return { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight };
	});
	expect(publishedHeadingStyle.fontFamily).toBe(previewHeadingStyle.fontFamily);
	expect(publishedHeadingStyle.fontWeight).toBe(previewHeadingStyle.fontWeight);

	expect(consoleErrors).toEqual([]);
	expect(pageErrors).toEqual([]);
});

test('shared TanStack Query cache deduplicates GET /api/admin/works across StudioEditor, WorksPanel, and WorkForm', async ({ page }) => {
	const worksGetRequests: string[] = [];
	page.on('request', (req) => {
		if (req.method() !== 'GET') return;
		const u = new URL(req.url());
		if (u.pathname === '/api/admin/works') {
			worksGetRequests.push(req.url());
		}
	});

	await page.goto(servers.adminOrigin);
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();

	const frame = page.frameLocator('iframe[title="Editor visual en directe de la pàgina"]');
	await expect(frame.locator('#studio-title')).toBeVisible();

	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();
	await expect(page.locator('.work-row').first()).toBeVisible();

	await page.locator('.work-row').first().getByRole('button', { name: 'Editar' }).click();
	await expect(page.getByLabel('Títol (CA)')).toBeVisible();

	await page.getByRole('button', { name: '← Tornar al catàleg' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();

	await page.getByRole('button', { name: '← Editor visual' }).click();
	await expect(frame.locator('#studio-title')).toBeVisible();

	expect(worksGetRequests).toHaveLength(1);
});
