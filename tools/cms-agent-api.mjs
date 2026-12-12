import { readFile } from 'node:fs/promises';

const DEV_VARS_PATH = new URL('../.dev.vars', import.meta.url);
const [command, kind, key, file] = process.argv.slice(2);

async function loadDevVars() {
	try {
		const source = await readFile(DEV_VARS_PATH, 'utf8');
		return Object.fromEntries(
			source.split(/\r?\n/).flatMap((line) => {
				const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
				return match ? [[match[1], match[2].replace(/^(['"])(.*)\1$/, '$2')]] : [];
			}),
		);
	} catch {
		return {};
	}
}

const devVars = await loadDevVars();
const token = process.env.LLM_CMS_API_TOKEN || devVars.LLM_CMS_API_TOKEN;
const apiOrigin = (process.env.LLM_CMS_API_URL || devVars.LLM_CMS_API_URL || 'https://cms-api.nautilusceramica.com').replace(/\/+$/, '');
if (!token || token.length < 32) {
	console.error('Set LLM_CMS_API_TOKEN (at least 32 characters) in .dev.vars or the process environment.');
	process.exit(2);
}

function usage() {
	console.error([
		'Usage:',
		'  node tools/cms-agent-api.mjs drafts',
		'  node tools/cms-agent-api.mjs create-work <json-file>',
		'  node tools/cms-agent-api.mjs update-work <id> <json-file>',
		'  node tools/cms-agent-api.mjs upload-media <id> <image-file>',
		'  node tools/cms-agent-api.mjs create-exhibition <json-file>',
		'  node tools/cms-agent-api.mjs update-exhibition <slug> <json-file>',
		'  node tools/cms-agent-api.mjs update-page <page-key> <json-file>',
	].join('\n'));
	process.exit(2);
}

let method = 'GET';
let endpoint = '/api/agent/v1/drafts';
let payload;
let form;
if (command === 'drafts' && process.argv.length === 3) {
	// List draft objects.
} else if (command === 'create-work' && process.argv.length === 4) {
	method = 'POST';
	endpoint += '/works';
	payload = JSON.parse(await readFile(kind, 'utf8'));
} else if (command === 'update-work' && process.argv.length === 5) {
	method = 'PUT';
	endpoint += `/works/${encodeURIComponent(kind)}`;
	payload = JSON.parse(await readFile(key, 'utf8'));
} else if (command === 'upload-media' && process.argv.length === 5) {
	const { default: sharp } = await import('sharp');
	const source = await readFile(key);
	const full = await sharp(source).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
	const { width, height } = full.info;
	form = new FormData();
	form.set('entityType', 'works');
	form.set('entityId', kind);
	form.set('width', String(width));
	form.set('height', String(height));
	form.set('full', new Blob([full.data], { type: 'image/webp' }), 'full.webp');
	const variants = [];
	for (const variantWidth of [360, 640, 960, 1280, 1600].filter((value) => value < width && value <= Math.floor(width * 0.88))) {
		const variant = await sharp(full.data).resize({ width: variantWidth }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
		variants.push({ width: variant.info.width, height: variant.info.height });
		form.set(`variant_${variantWidth}`, new Blob([variant.data], { type: 'image/webp' }), `w${variantWidth}.webp`);
	}
	form.set('variantMeta', JSON.stringify(variants));
	const ogPiece = await sharp(full.data).resize({ width: 1104, height: 566, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
	const og = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#f1ede4' } })
		.composite([{ input: ogPiece, gravity: 'centre' }]).jpeg({ quality: 86 }).toBuffer();
	form.set('og', new Blob([og], { type: 'image/jpeg' }), 'og.jpg');
	method = 'POST';
	endpoint += `/works/${encodeURIComponent(kind)}/media`;
} else if (command === 'create-exhibition' && process.argv.length === 4) {
	method = 'POST';
	endpoint += '/exhibitions';
	payload = JSON.parse(await readFile(kind, 'utf8'));
} else if (command === 'update-exhibition' && process.argv.length === 5) {
	method = 'PUT';
	endpoint += `/exhibitions/${encodeURIComponent(kind)}`;
	payload = JSON.parse(await readFile(key, 'utf8'));
} else if (command === 'update-page' && process.argv.length === 5) {
	method = 'PUT';
	endpoint += `/pages/${encodeURIComponent(kind)}`;
	payload = JSON.parse(await readFile(key, 'utf8'));
} else usage();

const response = await fetch(`${apiOrigin}${endpoint}`, {
	method,
	redirect: 'error',
	headers: {
		Authorization: `Bearer ${token}`,
		...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
	},
	...(form ? { body: form } : payload === undefined ? {} : { body: JSON.stringify(payload) }),
});
const text = await response.text();
try {
	console.log(JSON.stringify(JSON.parse(text), null, 2));
} catch {
	console.log(text);
}
if (!response.ok) process.exitCode = 1;
