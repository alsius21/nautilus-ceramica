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
		'src/admin/StudioEditor.tsx',
		'src/admin/WorksPanel.tsx',
		'src/admin/SpellcheckField.tsx',
		'src/admin/useAdminSnapshot.ts',
	]) {
		const content = await readFile(path.join(root, coordinator), 'utf8');
		const lineCount = content.split(/\r?\n/).length;
		const maxLines = coordinator.endsWith('StudioEditor.tsx') ? 520 : 220;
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
