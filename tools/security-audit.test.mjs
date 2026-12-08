import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');

test('public dist bundle and SEO files leak zero admin/editor code or paths', async () => {
	const distDir = path.join(root, 'dist');
	const assetsDir = path.join(distDir, 'assets');
	const assetFiles = (await readdir(assetsDir)).filter((f) => f.endsWith('.js'));
	assert.ok(assetFiles.length > 0, 'Expected built JS assets in dist/assets');

	const forbiddenSymbols = [
		'AdminApp',
		'WorksPanel',
		'InquiriesPanel',
		'ExhibitionsPanel',
		'PagesPanel',
		'PieceEditor',
		'PageEditor',
		'SeoAuditPanel',
		'analyzeWorkSeo',
		'runSeoAudit',
		'measureSerpPixels',
		'SpellcheckField',
		'studio_dictionary',
		'/api/admin/spellcheck',
		'/api/admin/dictionary',
		'LivePreviewPane',
		'preview-entry',
		'NAUTILUS_PREVIEW_SYNC',
		'useAdminSnapshot',
		'StudioEditor',
		'studio-templates',
		'NAUTILUS_STUDIO_TEXT_CHANGE',
		'NAUTILUS_STUDIO_REORDER',
		'lanczosResizeRaw',
		'computeResponsiveWidths',
		'QueryClient',
		'useQueryClient',
		'react-hook-form',
		'valibot',
		'createAdminQueryClient',
		'workFormSchema',
		'exhibitionFormSchema',
		'lucide-react',
		'tailwind-merge',
		'class-variance-authority',
		'@tailwindcss',
		'/api/admin/',
		'/__content/',
	];
	let totalPublicGzipBytes = 0;
	for (const file of assetFiles) {
		const code = await readFile(path.join(assetsDir, file), 'utf8');
		totalPublicGzipBytes += gzipSync(code).length;
		for (const sym of forbiddenSymbols) {
			assert.equal(code.includes(sym), false, `Public bundle ${file} must not contain ${sym}`);
		}
	}
	assert.ok(
		totalPublicGzipBytes <= 110 * 1024,
		`Public JS gzipped size (${totalPublicGzipBytes} B) exceeded 110 KiB budget`,
	);

	const robots = await readFile(path.join(distDir, 'robots.txt'), 'utf8');
	assert.equal(/admin|contingut|editor/i.test(robots), false, 'Public robots.txt must not reveal admin or editor paths');

	const sitemap = await readFile(path.join(distDir, 'sitemap-0.xml'), 'utf8');
	assert.equal(/admin|contingut|editor/i.test(sitemap), false, 'Public sitemap must not reveal admin or editor paths');

	const headers = await readFile(path.join(distDir, '_headers'), 'utf8');
	const scriptSrcMatch = /script-src ([^;]+)/.exec(headers);
	assert.ok(scriptSrcMatch && !scriptSrcMatch[1].includes("'unsafe-inline'"), 'Public CSP script-src must not allow unsafe-inline');
	assert.ok(headers.includes("frame-ancestors 'none'"));
});

test('admin dist-admin build is non-indexed and registers no Service Worker', async () => {
	const adminDir = path.join(root, 'dist-admin');
	for (const htmlFile of ['index.html', 'preview.html']) {
		const html = await readFile(path.join(adminDir, htmlFile), 'utf8');
		assert.ok(html.includes('noindex, nofollow, noarchive, nosnippet'), `${htmlFile} must declare noindex`);
		assert.equal(html.includes('manifest.webmanifest'), false, `${htmlFile} must not reference manifest`);
	}

	const adminAssets = (await readdir(path.join(adminDir, 'assets'))).filter((f) => f.endsWith('.js'));
	assert.ok(adminAssets.length > 0);
	for (const file of adminAssets) {
		const code = await readFile(path.join(adminDir, 'assets', file), 'utf8');
		assert.equal(code.includes('serviceWorker'), false, 'Admin bundle must not register a Service Worker');
	}
});
