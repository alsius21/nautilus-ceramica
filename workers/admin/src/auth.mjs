import { hashIp, sha256Hex } from '../../shared/inquiry-outbox.mjs';

const SESSION_COOKIE_HTTPS = '__Host-nc_admin_session';
const SESSION_COOKIE_HTTP = 'nc_admin_session';
const SESSION_TTL_SECONDS = 24 * 60 * 60;
const LOGIN_RATE_MAX = 5;
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const jwksCache = new Map();

function parseCsv(value) {
	if (typeof value !== 'string' || !value.trim()) return [];
	return value
		.split(',')
		.map((entry) => entry.trim().replace(/\/+$/, ''))
		.filter(Boolean);
}

function parseCookies(header) {
	const out = new Map();
	if (!header) return out;
	for (const part of header.split(';')) {
		const idx = part.indexOf('=');
		if (idx <= 0) continue;
		const key = part.slice(0, idx).trim();
		const value = part.slice(idx + 1).trim();
		if (key) out.set(key, decodeURIComponent(value));
	}
	return out;
}

function constantTimeEqual(a, b) {
	const bytesA = a instanceof Uint8Array ? a : new TextEncoder().encode(String(a ?? ''));
	const bytesB = b instanceof Uint8Array ? b : new TextEncoder().encode(String(b ?? ''));
	if (bytesA.length !== bytesB.length) return false;
	let diff = 0;
	for (let i = 0; i < bytesA.length; i += 1) {
		diff |= bytesA[i] ^ bytesB[i];
	}
	return diff === 0;
}

function base64ToBytes(b64) {
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
	return out;
}

function base64UrlToBytes(b64url) {
	const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
	return base64ToBytes(padded);
}

function bytesToBase64Url(bytes) {
	let bin = '';
	for (const byte of bytes) bin += String.fromCharCode(byte);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomToken(numBytes = 32) {
	return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(numBytes)));
}

export function getAuthConfig(env = {}) {
	const teamDomain = String(env.CF_ACCESS_TEAM_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
	const aud = String(env.CF_ACCESS_AUD ?? '').trim();
	const passwordHash = String(env.ADMIN_PASSWORD_HASH ?? '').trim();
	return {
		cfAccess: Boolean(teamDomain && aud),
		cfAccessTeamDomain: teamDomain,
		cfAccessAud: aud,
		passwordAuth: Boolean(passwordHash),
	};
}

export async function verifyPassword(password, storedHash) {
	if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
	const parts = storedHash.split('$');
	if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
	const iterations = Number(parts[1]);
	if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 500_000) return false;

	let salt;
	let expected;
	try {
		salt = base64ToBytes(parts[2]);
		expected = base64ToBytes(parts[3]);
	} catch {
		return false;
	}
	if (salt.length < 8 || expected.length !== 32) return false;

	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
	return constantTimeEqual(new Uint8Array(bits), expected);
}

async function fetchJwks(teamDomain, deps = {}) {
	if (deps.jwks?.keys) return deps.jwks.keys;
	const cached = jwksCache.get(teamDomain);
	if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
		return cached.keys;
	}
	const fetchImpl = deps.fetch ?? globalThis.fetch;
	const res = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, { method: 'GET' });
	if (!res.ok) throw new Error('jwks_fetch_failed');
	const data = await res.json();
	const keys = Array.isArray(data?.keys) ? data.keys : [];
	jwksCache.set(teamDomain, { keys, fetchedAt: Date.now() });
	return keys;
}

export function resetAuthCaches() {
	jwksCache.clear();
}

export async function verifyCloudflareAccessJwt(token, env = {}, deps = {}) {
	const cfg = getAuthConfig(env);
	if (!cfg.cfAccess) return { ok: false, status: 503, error: 'cf_access_not_configured' };
	if (typeof token !== 'string' || !token.trim()) return { ok: false, status: 401, error: 'missing_access_jwt' };

	const segments = token.trim().split('.');
	if (segments.length !== 3) return { ok: false, status: 401, error: 'malformed_access_jwt' };

	let header;
	let payload;
	try {
		header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(segments[0])));
		payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(segments[1])));
	} catch {
		return { ok: false, status: 401, error: 'invalid_jwt_encoding' };
	}

	if (header?.alg !== 'RS256') return { ok: false, status: 401, error: 'unsupported_jwt_alg' };

	const expectedIssuer = `https://${cfg.cfAccessTeamDomain}`;
	if (String(payload?.iss ?? '').replace(/\/+$/, '') !== expectedIssuer) {
		return { ok: false, status: 401, error: 'invalid_jwt_issuer' };
	}
	const audClaim = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
	if (!audClaim.includes(cfg.cfAccessAud)) {
		return { ok: false, status: 401, error: 'invalid_jwt_audience' };
	}
	const nowSec = Math.floor((deps.now ?? Date.now()) / 1000);
	if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) {
		return { ok: false, status: 401, error: 'expired_access_jwt' };
	}
	if (typeof payload?.nbf === 'number' && payload.nbf > nowSec + 30) {
		return { ok: false, status: 401, error: 'jwt_not_yet_valid' };
	}

	const keys = await fetchJwks(cfg.cfAccessTeamDomain, deps);
	const candidates = header.kid ? keys.filter((k) => k.kid === header.kid) : keys;
	const signatureBytes = base64UrlToBytes(segments[2]);
	const signingInput = new TextEncoder().encode(`${segments[0]}.${segments[1]}`);

	let verified = false;
	for (const jwk of candidates) {
		if (jwk.kty !== 'RSA') continue;
		try {
			const cryptoKey = await crypto.subtle.importKey(
				'jwk',
				jwk,
				{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
				false,
				['verify'],
			);
			if (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signatureBytes, signingInput)) {
				verified = true;
				break;
			}
		} catch { /* Try next candidate */ }
	}
	if (!verified) return { ok: false, status: 401, error: 'invalid_jwt_signature' };

	const email = String(payload?.email ?? payload?.sub ?? '').trim().toLowerCase();
	const allowedEmails = parseCsv(env.ALLOWED_ADMIN_EMAILS).map((e) => e.toLowerCase());
	if (allowedEmails.length > 0 && !allowedEmails.includes(email)) {
		return { ok: false, status: 403, error: 'admin_email_not_allowed' };
	}

	return {
		ok: true,
		method: 'cf_access',
		email: email || 'cf-access-admin',
		csrfRequired: false,
	};
}

export function resolveAllowedAdminOrigins(request, env = {}) {
	const configured = parseCsv(env.ALLOWED_ADMIN_ORIGINS);
	if (configured.length > 0) return configured;
	const reqOrigin = new URL(request.url).origin;
	return [reqOrigin];
}

function sessionCookieName(requestUrl) {
	return requestUrl.protocol === 'https:' ? SESSION_COOKIE_HTTPS : SESSION_COOKIE_HTTP;
}

function buildSetSessionCookie(requestUrl, rawToken) {
	const name = sessionCookieName(requestUrl);
	const parts = [`${name}=${encodeURIComponent(rawToken)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${SESSION_TTL_SECONDS}`];
	if (requestUrl.protocol === 'https:') parts.push('Secure');
	return parts.join('; ');
}

function buildClearCookies(requestUrl) {
	const cookies = [];
	const names = [SESSION_COOKIE_HTTPS, SESSION_COOKIE_HTTP];
	for (const name of names) {
		const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
		if (name.startsWith('__Host-') || requestUrl.protocol === 'https:') parts.push('Secure');
		cookies.push(parts.join('; '));
	}
	return cookies;
}

export async function authenticateRequest(request, env = {}, deps = {}) {
	const cfg = getAuthConfig(env);
	if (!cfg.cfAccess && !cfg.passwordAuth) {
		return { ok: false, status: 503, error: 'admin_auth_not_configured' };
	}

	const cookies = parseCookies(request.headers.get('Cookie'));
	const cfToken = request.headers.get('CF-Access-Jwt-Assertion') || cookies.get('CF_Authorization') || '';

	if (cfg.cfAccess && cfToken) {
		return verifyCloudflareAccessJwt(cfToken, env, deps);
	}
	if (cfg.cfAccess && !cfg.passwordAuth) {
		return { ok: false, status: 401, error: 'missing_access_jwt' };
	}

	const rawSessionToken = cookies.get(SESSION_COOKIE_HTTPS) || cookies.get(SESSION_COOKIE_HTTP) || '';
	if (!rawSessionToken || !env.DB) {
		return { ok: false, status: 401, error: 'unauthenticated' };
	}

	const tokenHash = await sha256Hex(rawSessionToken);
	const session = await env.DB
		.prepare('SELECT id, email, csrf_token, expires_at, revoked_at FROM admin_sessions WHERE token_hash = ?')
		.bind(tokenHash)
		.first();

	if (!session || session.revoked_at) {
		return { ok: false, status: 401, error: 'session_invalid' };
	}
	if (new Date(session.expires_at).getTime() <= Date.now()) {
		return { ok: false, status: 401, error: 'session_expired' };
	}

	return {
		ok: true,
		method: 'session',
		sessionId: session.id,
		email: session.email,
		csrfToken: session.csrf_token,
		csrfRequired: true,
	};
}

export function verifyCsrfAndOrigin(request, authResult, allowedOrigins) {
	const rawOrigin = request.headers.get('Origin');
	const origin = rawOrigin ? rawOrigin.trim().replace(/\/+$/, '') : '';
	if (!origin || !allowedOrigins.includes(origin)) {
		return { ok: false, status: 403, error: 'origin_not_allowed' };
	}
	if (authResult?.csrfRequired) {
		const headerToken = request.headers.get('X-CSRF-Token') || '';
		if (!headerToken || !constantTimeEqual(headerToken, authResult.csrfToken)) {
			return { ok: false, status: 403, error: 'csrf_invalid' };
		}
	}
	return { ok: true };
}

export async function handleLogin(request, env = {}, deps = {}) {
	const cfg = getAuthConfig(env);
	if (!cfg.passwordAuth) {
		return { status: 503, body: { ok: false, error: 'password_auth_not_configured' } };
	}
	if (!env.DB) {
		return { status: 500, body: { ok: false, error: 'db_binding_missing' } };
	}

	const allowedOrigins = resolveAllowedAdminOrigins(request, env);
	const rawOrigin = request.headers.get('Origin');
	const origin = rawOrigin ? rawOrigin.trim().replace(/\/+$/, '') : '';
	if (!origin || !allowedOrigins.includes(origin)) {
		return { status: 403, body: { ok: false, error: 'origin_not_allowed' } };
	}

	const clientIp = request.headers.get('CF-Connecting-IP') || '';
	const ipHash = clientIp ? await hashIp(clientIp, env.IP_HASH_SALT || '') : 'global';
	const rateKey = `login:${ipHash}`;
	const now = Date.now();

	const existingLimit = await env.DB
		.prepare('SELECT failures, window_started_at, locked_until FROM auth_rate_limits WHERE rate_key = ?')
		.bind(rateKey)
		.first();

	if (existingLimit?.locked_until && Number(existingLimit.locked_until) > now) {
		return { status: 429, body: { ok: false, error: 'login_rate_limited' } };
	}

	let body;
	try {
		body = await request.json();
	} catch {
		return { status: 400, body: { ok: false, error: 'invalid_json' } };
	}

	const email = String(body?.email ?? '').trim().toLowerCase();
	const password = String(body?.password ?? '');
	const turnstileToken = String(body?.turnstileToken ?? '').trim();

	if (env.TURNSTILE_SECRET_KEY) {
		if (!turnstileToken) return { status: 400, body: { ok: false, error: 'turnstile_required' } };
		const fetchImpl = deps.fetch ?? globalThis.fetch;
		const verifyBody = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: turnstileToken });
		if (clientIp) verifyBody.set('remoteip', clientIp);
		const verifyRes = await fetchImpl(TURNSTILE_VERIFY_URL, { method: 'POST', body: verifyBody });
		const verifyData = verifyRes.ok ? await verifyRes.json() : null;
		if (!verifyData?.success) {
			return { status: 403, body: { ok: false, error: 'turnstile_failed' } };
		}
	}

	const configuredEmail = String(env.ADMIN_EMAIL ?? '').trim().toLowerCase();
	const emailMatches = !configuredEmail || (email !== '' && constantTimeEqual(email, configuredEmail));
	const passwordMatches = await verifyPassword(password, env.ADMIN_PASSWORD_HASH);

	if (!emailMatches || !passwordMatches) {
		const windowExpired = !existingLimit || now - Number(existingLimit.window_started_at) >= LOGIN_RATE_WINDOW_MS;
		const failures = (windowExpired ? 0 : Number(existingLimit.failures ?? 0)) + 1;
		const windowStart = windowExpired ? now : Number(existingLimit.window_started_at);
		const lockedUntil = failures >= LOGIN_RATE_MAX ? now + LOGIN_RATE_WINDOW_MS : null;
		await env.DB
			.prepare(
				'INSERT INTO auth_rate_limits (rate_key, failures, window_started_at, locked_until, updated_at) VALUES (?, ?, ?, ?, ?) ' +
					'ON CONFLICT(rate_key) DO UPDATE SET failures = excluded.failures, window_started_at = excluded.window_started_at, locked_until = excluded.locked_until, updated_at = excluded.updated_at',
			)
			.bind(rateKey, failures, windowStart, lockedUntil, now)
			.run();
		return {
			status: lockedUntil ? 429 : 401,
			body: { ok: false, error: lockedUntil ? 'login_rate_limited' : 'invalid_credentials' },
		};
	}

	await env.DB.prepare('DELETE FROM auth_rate_limits WHERE rate_key = ?').bind(rateKey).run();

	const sessionId = crypto.randomUUID();
	const rawToken = randomToken(32);
	const csrfToken = randomToken(24);
	const tokenHash = await sha256Hex(rawToken);
	const createdAt = new Date(now).toISOString();
	const expiresAt = new Date(now + SESSION_TTL_SECONDS * 1000).toISOString();
	const resolvedEmail = email || configuredEmail || 'admin@nautilusceramica.com';

	await env.DB
		.prepare('INSERT INTO admin_sessions (id, token_hash, csrf_token, email, ip_hash, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)')
		.bind(sessionId, tokenHash, csrfToken, resolvedEmail, ipHash, createdAt, expiresAt)
		.run();

	const reqUrl = new URL(request.url);
	return {
		status: 200,
		setCookie: buildSetSessionCookie(reqUrl, rawToken),
		body: { ok: true, authenticated: true, email: resolvedEmail, method: 'session', csrfToken },
	};
}

export async function handleLogout(request, env = {}) {
	const reqUrl = new URL(request.url);
	const cookies = parseCookies(request.headers.get('Cookie'));
	const rawToken = cookies.get(SESSION_COOKIE_HTTPS) || cookies.get(SESSION_COOKIE_HTTP) || '';
	if (rawToken && env.DB) {
		const tokenHash = await sha256Hex(rawToken);
		await env.DB
			.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
			.bind(new Date().toISOString(), tokenHash)
			.run();
	}
	return {
		status: 200,
		clearCookies: buildClearCookies(reqUrl),
		body: { ok: true },
	};
}
