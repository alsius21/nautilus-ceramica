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

test('decomposed public and admin modules obey line-count, useState, and zero-useEffect ceilings', async () => {
	const strictDirs = [
		'src/components',
		'src/features',
		'src/admin',
	];

	const files = [];
	for (const dir of strictDirs) {
		files.push(...(await collectFiles(dir)));
	}
	assert.ok(files.length >= 40, `Expected decomposed modules across public & admin, found ${files.length}`);

	for (const relPath of files) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		const lineCount = content.split(/\r?\n/).length;
		assert.ok(lineCount <= 400, `${relPath} has ${lineCount} lines (max 400)`);

		if (relPath.endsWith('.tsx')) {
			const stateMatches = content.match(/\buseState\s*(?:<|\()/g) ?? [];
			assert.ok(stateMatches.length <= 6, `${relPath} has ${stateMatches.length} useState calls (max 6)`);
		}

		if (relPath.startsWith('src/admin/')) {
			const effectMatches = content.match(/\buseEffect\b/g) ?? [];
			assert.equal(effectMatches.length, 0, `${relPath} should have 0 direct useEffect calls`);
		}
	}
});

test('every admin .tsx file outside src/admin/ui/ declares at most one React component', async () => {
	const adminTsxFiles = (await collectFiles('src/admin', ['.tsx'])).filter(
		(relPath) => !relPath.startsWith('src/admin/ui/'),
	);
	const componentDeclRe =
		/^(?:export\s+(?:default\s+)?)?(?:function\s+([A-Z][A-Za-z0-9_]*)\s*\(|const\s+([A-Z][A-Za-z0-9_]*)\s*=\s*(?:\([^)]*\)\s*=>|(?:React\.)?(?:forwardRef|memo)\b))/gm;

	const violations = [];
	for (const relPath of adminTsxFiles) {
		const content = await readFile(path.join(root, relPath), 'utf8');
		const names = [];
		for (const match of content.matchAll(componentDeclRe)) {
			names.push(match[1] ?? match[2]);
		}
		if (names.length > 1) {
			violations.push(`${relPath}: ${names.join(', ')}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Admin .tsx files outside src/admin/ui/ must contain at most 1 component:\n${violations.join('\n')}`,
	);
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
