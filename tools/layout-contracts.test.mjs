import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
	auditCssContracts,
	auditLegacyStylesheetImports,
	auditTsxMediaContracts,
} from './static-parsers.mjs';
import * as ssrBundle from '../workers/site/generated/ssr-bundle.mjs';

const root = path.resolve(import.meta.dirname, '..');

async function readRepoFile(relPath) {
	return readFile(path.join(root, relPath), 'utf8');
}

function collectContentIdentifiers(works, exhibitions) {
	const ids = new Set();
	for (const work of works) {
		ids.add(work.id);
		for (const slug of Object.values(work.slugs ?? {})) ids.add(slug);
		for (const img of work.images ?? []) {
			if (img.file) {
				ids.add(img.file);
				ids.add(img.file.split('/').pop());
			}
		}
	}
	for (const exhibition of exhibitions) {
		ids.add(exhibition.slug);
		for (const img of exhibition.images ?? []) {
			if (img.file) {
				ids.add(img.file);
				ids.add(img.file.split('/').pop());
			}
		}
	}
	return [...ids].filter(Boolean);
}

test('public stylesheets obey replaced-element height rules and zero piece-specific or max-content hacks', async () => {
	const cssFiles = await Promise.all(
		['src/base.css', 'src/studio.css'].map(async (relPath) => ({
			path: relPath,
			content: await readRepoFile(relPath),
		})),
	);

	const violations = auditCssContracts(cssFiles);
	assert.deepEqual(violations, []);
});

test('legacy src/styles.css is deleted and unimported across public, admin preview, and Storybook', async () => {
	assert.equal(existsSync(path.join(root, 'src/styles.css')), false, 'src/styles.css must be removed');

	const entries = await Promise.all(
		['src/main.tsx', 'src/admin/preview-entry.tsx', '.storybook/preview.ts'].map(async (relPath) => ({
			path: relPath,
			content: await readRepoFile(relPath),
		})),
	);

	const violations = auditLegacyStylesheetImports(entries);
	assert.deepEqual(violations, []);
});

async function collectTsxFiles(dirRel) {
	const results = [];
	const entries = await readdir(path.join(root, dirRel), { withFileTypes: true });
	for (const entry of entries) {
		const rel = `${dirRel}/${entry.name}`;
		if (entry.isDirectory()) {
			results.push(...(await collectTsxFiles(rel)));
		} else if (entry.name.endsWith('.tsx')) {
			results.push(rel);
		}
	}
	return results;
}

test('public UI components and features use StudioImage for all content images and contain zero hardcoded piece references', async () => {
	const [componentFiles, featureFiles, worksRaw, exhibitionsRaw] = await Promise.all([
		collectTsxFiles('src/components'),
		collectTsxFiles('src/features'),
		readRepoFile('src/content/works.json'),
		readRepoFile('src/content/exhibitions.json'),
	]);
	const tsxFiles = ['src/components.tsx', ...componentFiles, ...featureFiles];
	assert.ok(tsxFiles.length >= 10, `Expected at least 10 public TSX modules, found ${tsxFiles.length}`);

	const works = JSON.parse(worksRaw);
	const exhibitions = JSON.parse(exhibitionsRaw);
	const identifiers = collectContentIdentifiers(works, exhibitions);

	const allViolations = [];
	for (const relPath of tsxFiles) {
		const content = await readRepoFile(relPath);
		const violations = auditTsxMediaContracts(content, identifiers);
		for (const v of violations) {
			allViolations.push({ file: relPath, ...v });
		}
	}
	assert.deepEqual(allViolations, []);
});

test('negative mutation tests detect the IMG_5733 raw-img and missing-height CSS bugs deterministically', () => {
	const mutatedCss = `
		.studio-more-photos img {
			width: 100%;
			aspect-ratio: 3 / 4;
			object-fit: cover;
		}
		.studio-card[data-piece='setrillera-ergonomica-blava'] img {
			object-position: center 32%;
		}
		.studio-intro h1 {
			width: max-content;
		}
	`;
	const cssViolations = auditCssContracts([{ path: 'mutated.css', content: mutatedCss }]);
	const cssKinds = new Set(cssViolations.map((v) => v.kind));
	assert.equal(cssKinds.has('img-missing-height'), true, 'Expected img-missing-height violation on unguarded img rule');
	assert.equal(cssKinds.has('data-piece-selector'), true, 'Expected data-piece-selector violation');
	assert.equal(cssKinds.has('unbounded-max-content'), true, 'Expected unbounded-max-content violation');

	const mutatedTsx = `
		export function MorePiecePhotos({ images }: { images: ContentImage[] }) {
			return (
				<div className="studio-more-photos">
					{images.map((image) => (
						<img key={image.file} src={image.file} width={image.width} height={image.height} alt="" />
					))}
				</div>
			);
		}
		export function ShopJournal({ work }: { work: Work }) {
			const lateral = work.images.find((image) => image.file.endsWith('/setrillera-ergonomica-blava-04'));
			return <div data-x={lateral ? '1' : '0'} />;
		}
	`;
	const tsxViolations = auditTsxMediaContracts(mutatedTsx, ['setrillera-ergonomica-blava-04']);
	const tsxKinds = new Set(tsxViolations.map((v) => v.kind));
	assert.equal(tsxKinds.has('raw-img-outside-primitive'), true, 'Expected raw-img-outside-primitive violation');
	assert.equal(tsxKinds.has('hardcoded-content-identifier'), true, 'Expected hardcoded-content-identifier violation');
});

test('SSR renders safely across empty, shop-disabled, and image-less boundary snapshots with no raw img outside StudioImage', () => {
	const baseSnapshot = structuredClone(ssrBundle.defaultSnapshot);
	assert.ok(baseSnapshot, 'Expected ssr-bundle to export defaultSnapshot');

	const emptySnapshot = {
		...baseSnapshot,
		works: [],
		exhibitions: [],
		studio: { ...baseSnapshot.studio, shopEnabled: false },
	};

	for (const pathname of ['/', '/galeria/', '/exposicions/', '/botiga/', '/comanda/sollicitud/']) {
		const res = ssrBundle.renderDocument({
			pathname,
			snapshot: emptySnapshot,
			js: '/assets/app.js',
			css: ['/assets/app.css'],
		});
		assert.equal(res.status, 200, `Expected 200 for empty snapshot route ${pathname}`);
		assert.equal(res.html.includes('<ul class="studio-art-grid"></ul>'), false, `Empty gallery grid must not render at ${pathname}`);
		assert.equal(res.html.includes('<section class="studio-grid"'), false, `Empty shop grid must not render at ${pathname}`);
	}

	const imagelessWork = {
		...baseSnapshot.works[0],
		id: 'obra-sense-fotos',
		slugs: { ca: 'obra-sense-fotos', es: 'obra-sin-fotos', en: 'work-without-photos' },
		images: [],
		shop: { available: true, status: 'inquiry' },
	};
	const edgeSnapshot = {
		...baseSnapshot,
		works: [imagelessWork],
		exhibitions: [{ ...baseSnapshot.exhibitions[0], slug: 'expo-sense-fotos', images: [] }],
	};

	for (const pathname of [
		'/',
		'/galeria/',
		'/galeria/obra-sense-fotos/',
		'/botiga/',
		'/botiga/article/obra-sense-fotos/',
		'/exposicions/',
		'/exposicions/expo-sense-fotos/',
	]) {
		const res = ssrBundle.renderDocument({
			pathname,
			snapshot: edgeSnapshot,
			js: '/assets/app.js',
			css: ['/assets/app.css'],
		});
		assert.equal(res.status, 200, `Expected 200 for image-less snapshot route ${pathname}`);
	}

	// Verify real snapshot detail pages render every content <img> inside .studio-image
	for (const pathname of ['/galeria/setrillera-ergonomica-blava/', '/botiga/article/setrillera-ergonomica-blava/']) {
		const res = ssrBundle.renderDocument({
			pathname,
			snapshot: baseSnapshot,
			js: '/assets/app.js',
			css: ['/assets/app.css'],
		});
		assert.equal(res.status, 200);
		assert.equal(res.html.includes('studio-more-photos'), true);
		const imgTags = [...res.html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
		assert.ok(imgTags.length >= 4);
		// Every non-SVG image in SSR output must sit immediately inside <div class="studio-image"...>
		const contentImgs = imgTags.filter((tag) => !tag.includes('nautilus-horizontal.svg') && !tag.includes('nautilus-loader.svg'));
		for (const tag of contentImgs) {
			const idx = res.html.indexOf(tag);
			const prefix = res.html.slice(Math.max(0, idx - 120), idx);
			assert.equal(prefix.includes('class="studio-image"'), true, `Content <img> in ${pathname} must be wrapped by .studio-image`);
		}
	}
});
