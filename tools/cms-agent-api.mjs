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
		'  node tools/cms-agent-api.mjs create-exhibition <json-file>',
		'  node tools/cms-agent-api.mjs update-exhibition <slug> <json-file>',
		'  node tools/cms-agent-api.mjs update-page <page-key> <json-file>',
	].join('\n'));
	process.exit(2);
}

let method = 'GET';
let endpoint = '/api/agent/v1/drafts';
let payload;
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
	headers: {
		Authorization: `Bearer ${token}`,
		...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
	},
	...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
});
const text = await response.text();
try {
	console.log(JSON.stringify(JSON.parse(text), null, 2));
} catch {
	console.log(text);
}
if (!response.ok) process.exitCode = 1;
