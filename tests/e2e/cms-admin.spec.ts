import { expect, test } from '@playwright/test';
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
