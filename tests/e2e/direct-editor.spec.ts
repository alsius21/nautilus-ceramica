import { expect, test } from '@playwright/test';
import zlib from 'node:zlib';
import { startLocalCmsServers } from '../../tools/local-cms-server.mjs';

function makePngBuffer(width = 64, height = 64) {
	const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
	function crc32(buf: Uint8Array) {
		let c = 0xffffffff;
		for (let i = 0; i < buf.length; i += 1) {
			c ^= buf[i]!;
			for (let k = 0; k < 8; k += 1) {
				c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
			}
		}
		return (c ^ 0xffffffff) >>> 0;
	}
	function chunk(type: string, data: Buffer) {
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
	ihdr[8] = 8;
	ihdr[9] = 2;
	const rawRows = Buffer.alloc(height * (1 + width * 3));
	for (let y = 0; y < height; y += 1) {
		const rowOffset = y * (1 + width * 3);
		rawRows[rowOffset] = 0;
		for (let x = 0; x < width; x += 1) {
			const px = rowOffset + 1 + x * 3;
			rawRows[px] = 178;
			rawRows[px + 1] = 192;
			rawRows[px + 2] = 180;
		}
	}
	return Buffer.concat([
		signature,
		chunk('IHDR', ihdr),
		chunk('IDAT', zlib.deflateSync(rawRows)),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

let servers: Awaited<ReturnType<typeof startLocalCmsServers>>;

test.beforeAll(async () => {
	servers = await startLocalCmsServers();
});

test.afterAll(async () => {
	if (servers) await servers.close();
});

test('Direct Visual Studio Editor supports inline drafts/publish, reorder via arrows & drag-drop, hide/show, piece templates, exhibitions, and Backoffice toggle', async ({ page, request }) => {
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

	// 1. Default landing is full-screen Editor visual directly on Portada
	await expect(page.getByText('Editor visual')).toBeVisible();
	const iframeEl = page.locator('iframe[title="Editor visual en directe de la pàgina"]');
	const frame = page.frameLocator('iframe[title="Editor visual en directe de la pàgina"]');
	await expect(frame.locator('#studio-title')).toBeVisible();
	const initialBox = await iframeEl.boundingBox();
	expect(initialBox).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
	expect(await iframeEl.evaluate((el) => getComputedStyle(el).transform)).toBe('none');

	// Enter Edit mode and edit Home hero title directly on the page
	await page.getByRole('button', { name: 'Editar' }).click();
	const homeTitle = frame.locator('#studio-title[data-cms-editable="text"]');
	await expect(homeTitle).toBeVisible();
	await homeTitle.click();
	await homeTitle.fill('Ceràmica Directa\ndel Taller');
	await homeTitle.press('Escape');

	// Save Draft -> must persist in Editor across reload while public / remains untouched
	await page.getByRole('button', { name: 'Desar esborrany' }).click();
	await expect(page.getByRole('status')).toContainText('Esborrany desat');
	const publicHomeBefore = await (await request.get(`${servers.publicOrigin}/`)).text();
	expect(publicHomeBefore).not.toContain('Ceràmica Directa');

	await page.reload();
	await expect(frame.locator('#studio-title')).toContainText('Ceràmica Directa');

	// Publish -> public SSR / updates immediately
	await page.getByRole('button', { name: 'Editar' }).click();
	await page.getByRole('button', { name: 'Publicar' }).click();
	await expect(page.getByRole('status')).toContainText('Canvis publicats al web públic.');
	const publicHomeAfter = await (await request.get(`${servers.publicOrigin}/`)).text();
	expect(publicHomeAfter).toContain('Ceràmica Directa');

	// 2. Open extra toolbar (Configuració) -> test device preview toggle -> navigate to Galeria
	await page.getByRole('button', { name: 'Configuració' }).click();
	const extraToolbar = page.getByRole('region', { name: 'Configuració i eines extres' });
	await expect(extraToolbar).toBeVisible();
	await extraToolbar.getByRole('button', { name: 'Mòbil 375' }).click();
	const devicePill = page.getByRole('region', { name: 'Vista prèvia de dispositiu' });
	await expect(devicePill).toBeVisible();
	await devicePill.getByRole('button', { name: 'Tornar a pantalla sencera' }).click();
	await expect(devicePill).toHaveCount(0);
	const fullBoxAgain = await iframeEl.boundingBox();
	expect(fullBoxAgain).toEqual({ x: 0, y: 0, width: 1440, height: 900 });

	await extraToolbar.getByRole('button', { name: 'Galeria', exact: true }).click();
	await expect(frame.locator('#gallery-title')).toBeVisible();

	const firstTitleBefore = await frame.locator('.studio-art-card h2').nth(0).innerText();
	const secondTitleBefore = await frame.locator('.studio-art-card h2').nth(1).innerText();

	// Reorder mode with explicit arrows
	await page.getByRole('button', { name: 'Mode reordenar' }).click();
	await frame.locator('.studio-art-card').nth(0).getByRole('button', { name: /^Moure després:/ }).click();
	await expect(page.getByRole('status')).toContainText('Ordre de peces desat.');
	await expect(frame.locator('.studio-art-card h2').nth(0)).toHaveText(secondTitleBefore);
	await expect(frame.locator('.studio-art-card h2').nth(1)).toHaveText(firstTitleBefore);

	// Exit Mode reordenar and test Drag & drop reordering back
	await page.getByRole('button', { name: 'Mode reordenar' }).click();
	const dragCard = frame.locator('.studio-art-card').nth(1);
	const dropCard = frame.locator('.studio-art-card').nth(0);
	await dragCard.dragTo(dropCard, { targetPosition: { x: 10, y: 20 } });
	await expect(frame.locator('.studio-art-card h2').nth(0)).toHaveText(firstTitleBefore);

	// Hide & Show a selected piece directly on Galeria
	const secondCardHref = await frame.locator('.studio-art-card a').nth(1).getAttribute('href');
	expect(secondCardHref).toBeTruthy();
	await frame.locator('.studio-art-card').nth(1).click();
	const actionRegion = page.getByRole('region', { name: 'Accions de l’element seleccionat' });
	await expect(actionRegion).toContainText(secondTitleBefore);
	await actionRegion.getByRole('button', { name: 'Amagar' }).click();
	await expect(page.getByRole('status')).toContainText('amagada del web públic');
	await expect(frame.locator('.studio-art-card').nth(1)).toHaveAttribute('data-studio-hidden', 'true');

	const hiddenRes = await request.get(`${servers.publicOrigin}${secondCardHref}`);
	expect(hiddenRes.status()).toBe(404);

	await actionRegion.getByRole('button', { name: 'Mostrar' }).click();
	await expect(page.getByRole('status')).toContainText('publicada i visible');
	const shownRes = await request.get(`${servers.publicOrigin}${secondCardHref}`);
	expect(shownRes.status()).toBe(200);
	await actionRegion.getByRole('button', { name: 'Tancar' }).click();

	// 3. Click + Afegir obra -> choose "Peça en venda" template -> edit eyebrow/title/desc/price -> draft (0 photos) -> photo + publish
	await page.getByRole('button', { name: '+ Afegir obra' }).click();
	await expect(page.getByRole('region', { name: 'Plantilla de peça' })).toBeVisible();
	await page.getByRole('button', { name: /Peça en venda/ }).click();

	const pieceH1 = frame.locator('.studio-piece-intro h1[data-cms-editable="text"]');
	await expect(pieceH1).toBeVisible();
	await pieceH1.click();
	await pieceH1.fill('Bol Directe E2E');
	await pieceH1.press('Escape');

	const pieceDesc = frame.locator('.studio-piece-description[data-cms-editable="text"]');
	await pieceDesc.click();
	await pieceDesc.fill('Bol ceràmic editat directament amb plantilla en venda.');
	await pieceDesc.press('Escape');

	await frame.locator('.studio-piece-meta').click();
	const shopPopover = page.getByRole('dialog', { name: 'Botiga, categoria i mides' });
	await shopPopover.getByLabel('Preu (€)').fill('88');
	await shopPopover.getByLabel('Mides').fill('Ø 15 · 9 cm');
	await shopPopover.getByRole('button', { name: 'Fet' }).click();

	// Save 0-photo draft -> public must stay 404
	await page.getByRole('button', { name: 'Desar esborrany' }).click();
	await expect(page.getByRole('status')).toContainText('Esborrany «Bol Directe E2E» desat');
	const draftWorkRes = await request.get(`${servers.publicOrigin}/botiga/article/bol-directe-e2e/`);
	expect(draftWorkRes.status()).toBe(404);

	// Upload photo inside modal and publish
	await frame.getByRole('button', { name: '+ Afegir fotografies' }).click();
	const photoModal = page.getByRole('dialog', { name: 'Gestió de fotografies' });
	await photoModal.locator('input[type="file"]').setInputFiles({
		name: 'bol-directe.png',
		mimeType: 'image/png',
		buffer: makePngBuffer(80, 80),
	});
	await expect(photoModal.locator('.photo-item')).toHaveCount(1);
	await photoModal.getByRole('button', { name: 'Fet' }).click();

	await page.getByRole('button', { name: 'Publicar' }).click();
	await expect(page.getByRole('status')).toContainText('Peça «Bol Directe E2E» publicada.', { timeout: 15_000 });
	const pubShopHtml = await (await request.get(`${servers.publicOrigin}/botiga/article/bol-directe-e2e/`)).text();
	expect(pubShopHtml).toContain('Bol Directe E2E');
	expect(pubShopHtml).toContain('88');

	// 4. Exhibitions inline creation & publishing (navigate via real full-screen site nav)
	await frame.locator('.studio-nav').getByRole('link', { name: 'Exposicions' }).click();
	await expect(page.getByRole('button', { name: '+ Afegir exposició' })).toBeVisible();
	await page.getByRole('button', { name: '+ Afegir exposició' }).click();

	const exVenue = frame.locator('.studio-archive-intro .studio-kicker[data-cms-editable="text"]');
	await expect(exVenue).toBeVisible();
	await exVenue.click();
	await exVenue.fill('Girona · Sala Nova');
	await exVenue.press('Escape');

	const exTitle = frame.locator('.studio-archive-intro h1[data-cms-editable="text"]');
	await exTitle.click();
	await exTitle.fill('Terra Viva E2E');
	await exTitle.press('Escape');

	await frame.getByRole('button', { name: '+ Afegir fotografies de l’exposició' }).click();
	const exPhotoModal = page.getByRole('dialog', { name: 'Gestió de fotografies' });
	await exPhotoModal.locator('input[type="file"]').setInputFiles({
		name: 'terra-viva.png',
		mimeType: 'image/png',
		buffer: makePngBuffer(90, 60),
	});
	await expect(exPhotoModal.locator('.photo-item')).toHaveCount(1);
	await exPhotoModal.getByRole('button', { name: 'Fet' }).click();

	await page.getByRole('button', { name: 'Publicar' }).click();
	await expect(page.getByRole('status')).toContainText('Exposició «Terra Viva E2E» publicada.', { timeout: 15_000 });
	const pubExHtml = await (await request.get(`${servers.publicOrigin}/exposicions/terra-viva-e2e/`)).text();
	expect(pubExHtml).toContain('Girona · Sala Nova');
	expect(pubExHtml).toContain('Terra Viva E2E');

	// 5. Collapse/restore floating dock, switch cleanly to Backoffice and back, and verify full-screen + zero overflow across viewports
	await page.getByRole('button', { name: 'Amagar barra d’eines' }).click();
	const restoreBtn = page.getByRole('button', { name: 'Mostrar barra de l’editor visual' });
	await expect(restoreBtn).toBeVisible();
	await restoreBtn.click();
	await expect(page.getByRole('navigation', { name: 'Barra de l’editor visual' })).toBeVisible();

	await page.getByRole('button', { name: 'Backoffice' }).click();
	await expect(page.getByRole('heading', { name: 'Obra i Botiga' })).toBeVisible();
	await page.getByRole('button', { name: '← Editor visual' }).click();
	await expect(page.getByText('Editor visual')).toBeVisible();

	for (const width of [1440, 768, 375]) {
		await page.setViewportSize({ width, height: 844 });
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
		expect(overflow, `StudioEditor horizontal overflow at width ${width}`).toBe(false);
		const box = await iframeEl.boundingBox();
		expect(box, `StudioEditor full-screen iframe box at width ${width}`).toEqual({ x: 0, y: 0, width, height: 844 });
	}

	expect(consoleErrors).toEqual([]);
	expect(pageErrors).toEqual([]);
});

test('StudioEditor native dialogs support Escape close, single-dialog modality, and focus restoration', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto(servers.adminOrigin);
	await page.getByLabel('Correu').fill('zara@nautilusceramica.com');
	await page.getByLabel('Contrasenya').fill('nautilus-test-pass-2026');
	await page.getByRole('button', { name: 'Entrar al taller' }).click();

	const frame = page.frameLocator('iframe[title="Editor visual en directe de la pàgina"]');
	await expect(frame.locator('#studio-title')).toBeVisible();

	// 1. Details drawer opens as modal <dialog>, closes on Escape, and restores focus to trigger
	const detailsBtn = page.getByRole('button', { name: 'Detalls i SEO' });
	await detailsBtn.focus();
	await detailsBtn.click();
	const detailsDialog = page.getByRole('dialog', { name: 'Detalls, traduccions i SEO' });
	await expect(detailsDialog).toBeVisible();
	await expect(page.locator('dialog[open]')).toHaveCount(1);

	await page.keyboard.press('Escape');
	await expect(detailsDialog).toBeHidden();
	await expect(detailsBtn).toBeFocused();

	// 2. Shop popover opens as native <dialog> and closes on Escape
	await frame.locator('.studio-nav').getByRole('link', { name: 'Botiga' }).click();
	await expect(frame.locator('.studio-card a').first()).toBeVisible();
	await frame.locator('.studio-card a').first().click();
	await expect(frame.locator('.studio-piece-meta')).toBeVisible();

	await page.getByRole('button', { name: 'Editar' }).click();
	await frame.locator('.studio-piece-meta').click();
	const shopDialog = page.getByRole('dialog', { name: 'Botiga, categoria i mides' });
	await expect(shopDialog).toBeVisible();
	await expect(page.locator('dialog[open]')).toHaveCount(1);

	await page.keyboard.press('Escape');
	await expect(shopDialog).toBeHidden();
});
