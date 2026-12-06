import { expect, test } from '@playwright/test';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { siteUrl } from '../../src/site';
import { assertLayoutGeometry, measureMediaBoxes } from './geometry-oracle';

const basePath = siteUrl.pathname.slice(0, -1);
const storybookDir = path.resolve(import.meta.dirname, '../../storybook-static');

const VIEWPORTS = [
	{ name: '320x568', width: 320, height: 568 },
	{ name: '390x844', width: 390, height: 844 },
	{ name: '768x1024', width: 768, height: 1024 },
	{ name: '1280x800', width: 1280, height: 800 },
] as const;

const MIME_TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.woff2': 'font/woff2',
	'.ico': 'image/x-icon',
};

type StoryEntry = {
	id: string;
	title: string;
	name: string;
	type: string;
};

let server: http.Server;
let storybookOrigin = '';
let storyEntries: StoryEntry[] = [];

async function startStorybookServer() {
	const srv = http.createServer(async (req, res) => {
		try {
			const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
			let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
			if (!relPath) relPath = 'index.html';
			let fullPath = path.resolve(storybookDir, relPath);
			if (!fullPath.startsWith(storybookDir)) {
				res.writeHead(403).end('Forbidden');
				return;
			}
			const info = await stat(fullPath).catch(() => null);
			if (info?.isDirectory()) {
				fullPath = path.join(fullPath, 'index.html');
			}
			const data = await readFile(fullPath);
			const ext = path.extname(fullPath).toLowerCase();
			res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
			res.end(data);
		} catch {
			res.writeHead(404).end('Not found');
		}
	});
	await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
	const address = srv.address();
	if (!address || typeof address === 'string') {
		throw new Error('Failed to bind Storybook static server');
	}
	return { srv, origin: `http://127.0.0.1:${address.port}` };
}

test.beforeAll(async () => {
	const indexRaw = await readFile(path.join(storybookDir, 'index.json'), 'utf8');
	const indexJson = JSON.parse(indexRaw) as { entries: Record<string, StoryEntry> };
	storyEntries = Object.values(indexJson.entries).filter((entry) => entry.type === 'story');
	if (!storyEntries.length) {
		throw new Error('No stories found in storybook-static/index.json. Run pnpm storybook:build first.');
	}
	const started = await startStorybookServer();
	server = started.srv;
	storybookOrigin = started.origin;
});

test.afterAll(async () => {
	if (server) {
		await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
	}
});

test.setTimeout(180_000);

async function auditStoryMatrix(page: import('@playwright/test').Page, stories: StoryEntry[], layerLabel: string) {
	const consoleErrors: string[] = [];
	const pageErrors: string[] = [];
	const failedRequests: string[] = [];
	const badResponses: string[] = [];

	await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', async (route) => {
		await route.fulfill({
			status: 200,
			contentType: 'application/javascript',
			body: `window.turnstile = {
				render(container, options) {
					const badge = document.createElement('div');
					badge.dataset.testid = 'turnstile-mock';
					badge.style.width = '100%';
					badge.style.maxWidth = '300px';
					badge.style.height = '65px';
					container.appendChild(badge);
					if (options && typeof options.callback === 'function') {
						setTimeout(() => options.callback('mock-turnstile-token'), 0);
					}
					return 'mock-widget-1';
				},
				reset() {},
				remove() {}
			};`,
		});
	});

	page.on('console', (message) => {
		if (message.type() === 'error') consoleErrors.push(message.text());
	});
	page.on('pageerror', (error) => pageErrors.push(error.message));
	page.on('requestfailed', (request) => {
		failedRequests.push(`${request.method()} ${request.url()} - ${request.failure()?.errorText ?? 'failed'}`);
	});
	page.on('response', (response) => {
		if (response.status() >= 400 && !response.url().includes('/favicon')) {
			badResponses.push(`${response.status()} ${response.url()}`);
		}
	});

	for (const viewport of VIEWPORTS) {
		await page.setViewportSize({ width: viewport.width, height: viewport.height });
		for (const story of stories) {
			const storyUrl = `${storybookOrigin}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`;
			await page.goto(storyUrl, { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(
				() => {
					const root = document.getElementById('storybook-root');
					return Boolean(root && root.children.length > 0);
				},
				{ timeout: 10_000 },
			);
			const storyError = await page.evaluate(() => {
				const errEl = document.querySelector<HTMLElement>('.sb-errordisplay');
				if (!errEl) return '';
				const style = getComputedStyle(errEl);
				return style.display !== 'none' ? (errEl.textContent ?? 'Storybook error') : '';
			});
			expect(storyError, `Storybook runtime error on ${story.id}`).toBe('');
			await assertLayoutGeometry(page, `${layerLabel} ${story.id} @ ${viewport.name}`);
		}
	}

	expect(consoleErrors).toEqual([]);
	expect(pageErrors).toEqual([]);
	expect(failedRequests).toEqual([]);
	expect(badResponses).toEqual([]);
}

test('Storybook 1. Components & 2. Compositions (incl. MorePiecePhotos) pass geometry oracle across viewports', async ({ page }) => {
	const subset = storyEntries.filter((s) => s.id.startsWith('1-components--') || s.id.startsWith('2-compositions--'));
	expect(subset.length).toBeGreaterThanOrEqual(20);
	await auditStoryMatrix(page, subset, 'SB');
});

test('Storybook 3. Pages pass geometry oracle across viewports', async ({ page }) => {
	const subset = storyEntries.filter((s) => s.id.startsWith('3-pages--'));
	expect(subset.length).toBeGreaterThanOrEqual(20);
	await auditStoryMatrix(page, subset, 'SB');
});

test('Public routes incl. setrillera-ergonomica-blava pass geometry oracle across all 4 viewports', async ({ page }) => {
	const routes = [
		'/',
		'/galeria/',
		'/galeria/setrillera-ergonomica-blava/',
		'/botiga/',
		'/es/tienda/',
		'/botiga/article/setrillera-ergonomica-blava/',
		'/exposicions/',
		'/exposicions/argilla-2026/',
		'/comanda/sollicitud/',
	];

	for (const viewport of VIEWPORTS) {
		await page.setViewportSize({ width: viewport.width, height: viewport.height });
		for (const route of routes) {
			await page.goto(`${basePath}${route}`, { waitUntil: 'networkidle' });
			await assertLayoutGeometry(page, `route ${route} @ ${viewport.name}`);
		}
	}
});

test('setrillera-ergonomica-blava detail pages render MorePiecePhotos with bounded 3:4 geometry at 390x844', async ({ page }, testInfo) => {
	await page.setViewportSize({ width: 390, height: 844 });

	for (const route of ['/botiga/article/setrillera-ergonomica-blava/', '/galeria/setrillera-ergonomica-blava/']) {
		await page.goto(`${basePath}${route}`, { waitUntil: 'networkidle' });
		await assertLayoutGeometry(page, `${route} @ 390x844`);

		const boxes = await measureMediaBoxes(page, '.studio-more-photos img');
		expect(boxes).toHaveLength(2);
		for (const box of boxes) {
			expect(box.naturalWidth).toBeGreaterThan(0);
			expect(box.width).toBeGreaterThanOrEqual(120);
			expect(box.width).toBeLessThanOrEqual(220);
			expect(box.height).toBeLessThan(300);
			expect(box.renderedRatio).toBeGreaterThanOrEqual(0.72);
			expect(box.renderedRatio).toBeLessThanOrEqual(0.78);
		}
		console.log(`[${testInfo.project.name}] ${route} .studio-more-photos img:`, JSON.stringify(boxes));
	}
});
