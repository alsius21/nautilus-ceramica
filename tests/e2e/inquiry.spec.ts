import { expect, test } from '@playwright/test';
import { siteUrl } from '../../src/site';

const basePath = siteUrl.pathname.slice(0, -1);

test('validates piece selection and submits an inquiry end-to-end without layout overflow', async ({ page }) => {
	let postedFields: Record<string, string> | null = null;

	await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', async (route) => {
		await route.fulfill({
			status: 200,
			contentType: 'application/javascript',
			body: `window.turnstile = {
				render(container, options) {
					const badge = document.createElement('div');
					badge.dataset.testid = 'turnstile-mock';
					badge.style.height = '65px';
					container.appendChild(badge);
					setTimeout(() => options.callback && options.callback('mock-turnstile-token'), 10);
					return 'mock-widget-1';
				},
				reset() {},
				remove(id) {}
			};`,
		});
	});

	await page.route('**/api/inquiry', async (route) => {
		const request = route.request();
		const body = request.postDataBuffer();
		const contentType = request.headers()['content-type'] ?? '';
		const parsed = new Response(body, { headers: { 'Content-Type': contentType } });
		const formData = await parsed.formData();
		postedFields = {};
		for (const [key, value] of formData.entries()) {
			if (typeof value === 'string') postedFields[key] = value;
		}
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ ok: true }),
		});
	});

	await page.goto(`${basePath}/comanda/sollicitud/`);
	await page.getByLabel('Nom').fill('Clara Rovira');
	await page.getByLabel('Correu').fill('clara@example.com');
	await page.getByRole('button', { name: 'Confirmar sol·licitud' }).click();
	await expect(page.getByRole('status')).toContainText('Selecciona almenys una peça.');
	expect(postedFields).toBeNull();

	await page.goto(`${basePath}/botiga/`);
	await page.locator('.studio-card a').first().click();
	await page.getByRole('button', { name: 'Afegir a la selecció' }).click();
	await expect(page.locator('.studio-go-to-form')).toBeVisible();

	const menuButton = page.getByRole('button', { name: 'Menú' });
	if (await menuButton.isVisible()) {
		await menuButton.click();
	}
	await page.getByRole('button', { name: /Selecció \(1\)/ }).click();
	await page.locator('dialog.studio-cart').getByRole('link', { name: /Anar al formulari/ }).click();

	await expect(page).toHaveURL(new RegExp(`${basePath}/comanda/sollicitud/?$`));
	await expect(page.locator('.studio-request-items li')).toHaveCount(1);

	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth,
	);
	expect(hasHorizontalOverflow).toBe(false);

	await page.getByLabel('Nom').fill('Clara Rovira');
	await page.getByLabel('Correu').fill('clara@example.com');
	await page.getByLabel('Missatge').fill('Voldria confirmar disponibilitat i enviament a Barcelona.');
	await page.getByRole('button', { name: 'Confirmar sol·licitud' }).click();

	await expect(page.getByRole('status')).toContainText('Sol·licitud rebuda');
	await expect(page.locator('.studio-request-items li')).toHaveCount(0);
	expect(postedFields).not.toBeNull();
	expect(postedFields).toMatchObject({
		name: 'Clara Rovira',
		email: 'clara@example.com',
		message: 'Voldria confirmar disponibilitat i enviament a Barcelona.',
		_language: 'ca',
	});
	expect(postedFields?.pieces ?? '').not.toBe('');
});
