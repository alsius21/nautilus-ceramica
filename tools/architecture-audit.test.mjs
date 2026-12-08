import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

async function collectFiles(dirRel, extensions = ['.ts', '.tsx']) {
	const results = [];
	const entries = await readdir(path.join(root, dirRel), { withFileTypes: true });
	for (const entry of entries) {
		const rel = `${dirRel}/${entry.name}`;
		if (entry.isDirectory()) {
			results.push(...(await collectFiles(rel, extensions)));
		} else if (extensions.some((ext) => entry.name.endsWith(ext))) {
			results.push(rel);
		}
	}
	return results;
}

test('decomposed public and admin modules obey line-count and useState ceilings', async () => {
	const strictDirs = [
		'src/components',
		'src/features',
		'src/admin/features/works',
		'src/admin/features/exhibitions',
		'src/admin/features/pages',
		'src/admin/features/studio',
		'src/admin/ui',
		'src/admin/queries',
		'src/admin/forms',
	];

	const files = [];
	for (const dir of strictDirs) {
		files.push(...(await collectFiles(dir)));
	}
	assert.ok(files.length >= 25, `Expected decomposed modules across public & admin, found ${files.length}`);

	for (const relPath of files) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		const lineCount = content.split(/\r?\n/).length;
		assert.ok(lineCount <= 400, `${relPath} has ${lineCount} lines (max 400)`);

		if (relPath.endsWith('.tsx')) {
			const stateMatches = content.match(/\buseState\b/g) ?? [];
			assert.ok(stateMatches.length <= 6, `${relPath} has ${stateMatches.length} useState calls (max 6)`);
		}
	}

	for (const coordinator of [
		'src/admin/studio-editor.tsx',
		'src/admin/works-panel.tsx',
		'src/admin/spellcheck-field.tsx',
		'src/admin/use-admin-snapshot.ts',
	]) {
		const content = await readFile(path.join(root, coordinator), 'utf8');
		const lineCount = content.split(/\r?\n/).length;
		const maxLines = coordinator.endsWith('studio-editor.tsx') ? 520 : 220;
		assert.ok(lineCount <= maxLines, `${coordinator} has ${lineCount} lines (max ${maxLines})`);
		const stateMatches = content.match(/\buseState\b/g) ?? [];
		assert.ok(stateMatches.length <= 6, `${coordinator} has ${stateMatches.length} useState calls (max 6)`);
		const effectMatches = content.match(/\buseEffect\b/g) ?? [];
		assert.equal(effectMatches.length, 0, `${coordinator} should have 0 direct useEffect calls`);
	}
});

test('src/admin contains zero raw fetch-on-mount list calls inside useEffect', async () => {
	const adminFiles = await collectFiles('src/admin');
	const effectFetchPattern = /useEffect\s*\([\s\S]{0,400}\b(listWorks|listExhibitions|listPages|listRedirects|listInquiries|listDictionary|checkSpelling)\s*\(/;

	for (const relPath of adminFiles) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		assert.equal(
			effectFetchPattern.test(content),
			false,
			`${relPath} must use shared TanStack Query hooks instead of calling list* inside useEffect`,
		);
	}
});

test('src/ avoids useEffect/useLayoutEffect unless explicitly justified with an authoritative reference link', async () => {
	const srcFiles = await collectFiles('src');
	const violations = [];

	for (const relPath of srcFiles) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		const lines = content.split(/\r?\n/);
		lines.forEach((line, idx) => {
			if (/\b(useEffect|useLayoutEffect)\s*\(/.test(line)) {
				const prev = idx > 0 ? lines[idx - 1] : '';
				if (!/\/\/\s*useEffect-justified:\s*https:\/\//.test(prev)) {
					violations.push(`${relPath}:${idx + 1}`);
				}
			}
		});
	}

	assert.deepEqual(
		violations,
		[],
		`Unjustified useEffect/useLayoutEffect found:\n${violations.join('\n')}`,
	);
});

test('all directories and code files across src/, tools/, tests/, and workers/ obey strict kebab-case and exact import casing', async () => {
	const kebabNameRe = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9-]+)*$/;
	const exactPaths = new Set();
	const nonKebab = [];

	async function scanTree(dirRel) {
		const entries = await readdir(path.join(root, dirRel), { withFileTypes: true });
		for (const entry of entries) {
			if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.wrangler' || entry.name === 'generated') continue;
			const rel = `${dirRel}/${entry.name}`;
			if (entry.isDirectory()) {
				if (!kebabNameRe.test(entry.name)) nonKebab.push(rel);
				await scanTree(rel);
			} else {
				exactPaths.add(rel);
				if (entry.name.endsWith('.md')) continue;
				if (!kebabNameRe.test(entry.name)) nonKebab.push(rel);
			}
		}
	}

	for (const topDir of ['src', 'tools', 'tests', 'workers']) {
		await scanTree(topDir);
	}
	assert.deepEqual(nonKebab, [], `Expected kebab-case filenames/folders, found:\n${nonKebab.join('\n')}`);

	const srcCode = await collectFiles('src');
	const caseMismatches = [];
	const importRe = /(?:from\s+|import\s+|import\s*\(\s*)['"]((?:\.|@\/)[^'"]+)['"]/g;

	for (const relPath of srcCode) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		const dirRel = path.posix.dirname(relPath);
		for (const match of content.matchAll(importRe)) {
			const spec = match[1];
			if (spec.endsWith('.css') || spec.endsWith('.svg') || spec.endsWith('.json')) {
				const target = spec.startsWith('@/') ? `src/${spec.slice(2)}` : path.posix.normalize(`${dirRel}/${spec}`);
				if (!exactPaths.has(target)) caseMismatches.push(`${relPath} -> ${spec} (missing ${target})`);
				continue;
			}
			const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : path.posix.normalize(`${dirRel}/${spec}`);
			const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
			if (!candidates.some((c) => exactPaths.has(c))) {
				caseMismatches.push(`${relPath} -> ${spec}`);
			}
		}
	}

	assert.deepEqual(caseMismatches, [], `Import paths with missing or wrong casing:\n${caseMismatches.join('\n')}`);
});
