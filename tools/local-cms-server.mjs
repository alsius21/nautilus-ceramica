import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createMigratedTestDb } from './d1-sqlite-shim.mjs';
import { hashAdminPassword } from './hash-admin-password.mjs';
import { handleSiteRequest } from '../workers/site/src/handler.mjs';
import { handleAdminRequest } from '../workers/admin/src/handler.mjs';

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.xml': 'application/xml; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
	'.woff2': 'font/woff2',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
};

function makeDirAssets(dirPath) {
	const resolvedDir = path.resolve(dirPath);
	return {
		async fetch(request) {
			const url = new URL(request.url);
			let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
			if (!rel || url.pathname.endsWith('/')) rel = `${rel}index.html`;
			let filePath = path.resolve(resolvedDir, rel);
			if (!filePath.startsWith(resolvedDir)) {
				return new Response('Forbidden', { status: 403 });
			}
			try {
				const st = await stat(filePath);
				if (st.isDirectory()) {
					filePath = path.join(filePath, 'index.html');
				}
				const bytes = await readFile(filePath);
				const ext = path.extname(filePath).toLowerCase();
				return new Response(request.method === 'HEAD' ? null : bytes, {
					status: 200,
					headers: { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' },
				});
			} catch {
				const fallback404 = path.join(resolvedDir, '404.html');
				try {
					const bytes = await readFile(fallback404);
					return new Response(request.method === 'HEAD' ? null : bytes, {
						status: 404,
						headers: { 'Content-Type': 'text/html; charset=utf-8' },
					});
				} catch {
					return new Response('Not Found', { status: 404 });
				}
			}
		},
	};
}

function makeMemoryR2() {
	const store = new Map();
	return {
		store,
		async put(key, value, options = {}) {
			const bytes = value instanceof Uint8Array ? value : new Uint8Array(await new Response(value).arrayBuffer());
			store.set(key, {
				bytes,
				httpMetadata: options.httpMetadata ?? {},
				httpEtag: `"${key.length}-${bytes.byteLength}"`,
				uploaded: options.uploaded ?? new Date(),
			});
		},
		async get(key) {
			const item = store.get(key);
			if (!item) return null;
			return {
				body: item.bytes,
				httpEtag: item.httpEtag,
				httpMetadata: item.httpMetadata,
			};
		},
		async list({ prefix = '' } = {}) {
			const objects = [];
			for (const [key, item] of store.entries()) {
				if (!prefix || key.startsWith(prefix)) {
					objects.push({ key, uploaded: item.uploaded, size: item.bytes.byteLength });
				}
			}
			return { objects, truncated: false };
		},
		async delete(keys) {
			const list = Array.isArray(keys) ? keys : [keys];
			for (const key of list) store.delete(key);
		},
	};
}

function makeMemoryCache() {
	const entries = new Map();
	return {
		async match(req) {
			const hit = entries.get(req.url);
			return hit ? hit.clone() : undefined;
		},
		async put(req, res) {
			entries.set(req.url, res.clone());
		},
	};
}

async function nodeReqToWebRequest(req, origin) {
	const headers = new Headers();
	for (const [k, v] of Object.entries(req.headers)) {
		if (Array.isArray(v)) {
			for (const item of v) headers.append(k, item);
		} else if (v !== undefined) {
			headers.set(k, v);
		}
	}
	const method = (req.method ?? 'GET').toUpperCase();
	let body;
	if (method !== 'GET' && method !== 'HEAD') {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		body = Buffer.concat(chunks);
	}
	return new Request(`${origin}${req.url ?? '/'}`, { method, headers, body });
}

async function writeWebResponse(res, webRes) {
	res.statusCode = webRes.status;
	const setCookies = typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : [];
	webRes.headers.forEach((value, key) => {
		if (key.toLowerCase() === 'set-cookie') return;
		res.setHeader(key, value);
	});
	if (setCookies.length > 0) {
		res.setHeader('Set-Cookie', setCookies);
	}
	if (!webRes.body) {
		res.end();
		return;
	}
	const buf = Buffer.from(await webRes.arrayBuffer());
	res.end(buf);
}

export async function startLocalCmsServers({
	rootDir = path.resolve(import.meta.dirname, '..'),
	adminEmail = 'zara@nautilusceramica.com',
	adminPassword = 'nautilus-test-pass-2026',
	publicPort = 0,
	adminPort = 0,
} = {}) {
	const db = await createMigratedTestDb(rootDir);
	const media = makeMemoryR2();
	const cache = makeMemoryCache();
	const passwordHash = await hashAdminPassword(adminPassword);

	let emailShouldFail = false;
	const sentEmails = [];
	const EMAIL = {
		async send(msg) {
			if (emailShouldFail) throw new Error('Simulated mail delivery failure');
			sentEmails.push(msg);
		},
	};

	const turnstileMockFetch = async () => Response.json({ success: true, hostname: '127.0.0.1' });

	const publicAssets = makeDirAssets(path.join(rootDir, 'dist'));
	const adminAssets = makeDirAssets(path.join(rootDir, 'dist-admin'));

	let publicOrigin = '';
	let adminOrigin = '';

	const publicServer = http.createServer(async (req, res) => {
		try {
			const webReq = await nodeReqToWebRequest(req, publicOrigin);
			const env = {
				DB: db,
				MEDIA: media,
				ASSETS: publicAssets,
				EMAIL,
				IP_HASH_SALT: 'local-e2e-salt',
				TURNSTILE_SECRET_KEY: 'local-turnstile-secret',
				INQUIRY_FROM_EMAIL: 'info@nautilusceramica.com',
				INQUIRY_TO_EMAIL: 'info@nautilusceramica.com',
				ALLOWED_ORIGINS: publicOrigin,
				ALLOWED_TURNSTILE_HOSTNAMES: '127.0.0.1,localhost',
			};
			const webRes = await handleSiteRequest(webReq, env, null, { fetch: turnstileMockFetch, cache });
			await writeWebResponse(res, webRes);
		} catch (error) {
			res.statusCode = 500;
			res.end(String(error?.message || error));
		}
	});

	const adminServer = http.createServer(async (req, res) => {
		try {
			const webReq = await nodeReqToWebRequest(req, adminOrigin);
			const env = {
				DB: db,
				MEDIA: media,
				ASSETS: adminAssets,
				EMAIL,
				IP_HASH_SALT: 'local-e2e-salt',
				ADMIN_EMAIL: adminEmail,
				ADMIN_PASSWORD_HASH: passwordHash,
				ALLOWED_ADMIN_ORIGINS: adminOrigin,
				PUBLIC_SITE_ORIGIN: publicOrigin,
				INQUIRY_FROM_EMAIL: 'info@nautilusceramica.com',
				INQUIRY_TO_EMAIL: 'info@nautilusceramica.com',
				SPELLCHECK_UPSTREAM_DISABLED: 'true',
			};
			const webRes = await handleAdminRequest(webReq, env, { fetch: turnstileMockFetch });
			await writeWebResponse(res, webRes);
		} catch (error) {
			res.statusCode = 500;
			res.end(String(error?.message || error));
		}
	});

	await new Promise((resolve) => publicServer.listen(publicPort, '127.0.0.1', resolve));
	await new Promise((resolve) => adminServer.listen(adminPort, '127.0.0.1', resolve));

	const pAddr = publicServer.address();
	const aAddr = adminServer.address();
	publicOrigin = `http://127.0.0.1:${pAddr.port}`;
	adminOrigin = `http://127.0.0.1:${aAddr.port}`;

	return {
		db,
		media,
		publicOrigin,
		adminOrigin,
		sentEmails,
		setEmailShouldFail(value) {
			emailShouldFail = Boolean(value);
		},
		async close() {
			await Promise.all([
				new Promise((resolve) => publicServer.close(resolve)),
				new Promise((resolve) => adminServer.close(resolve)),
			]);
			db.close();
		},
	};
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isEntrypoint) {
	const publicPort = Number(process.env.PUBLIC_PORT ?? 4180);
	const adminPort = Number(process.env.ADMIN_PORT ?? 4181);
	const servers = await startLocalCmsServers({ publicPort, adminPort });
	console.log(`Public CMS server: ${servers.publicOrigin}`);
	console.log(`Admin CMS server:  ${servers.adminOrigin}`);
	console.log('Login: zara@nautilusceramica.com / nautilus-test-pass-2026');
}
