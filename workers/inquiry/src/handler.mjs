const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_BODY_BYTES = 16 * 1024;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;

const DEFAULT_ALLOWED_ORIGINS = [
	'https://nautilusceramica.com',
	'https://www.nautilusceramica.com',
];

const EMAIL_PATTERN = /^[^\s@<>,"]+@[^\s@<>,"]+\.[^\s@<>,"]{2,}$/;
const ipBuckets = new Map();

function checkRateLimit(ip, now = Date.now()) {
	if (!ip) return true;
	if (ipBuckets.size > 500) {
		for (const [key, timestamps] of ipBuckets) {
			const active = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
			if (active.length === 0) ipBuckets.delete(key);
			else ipBuckets.set(key, active);
		}
	}
	const recent = (ipBuckets.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
	if (recent.length >= RATE_MAX_REQUESTS) return false;
	recent.push(now);
	ipBuckets.set(ip, recent);
	return true;
}

export function resetRateLimits() {
	ipBuckets.clear();
}

function parseCsv(value, fallback = []) {
	if (typeof value !== 'string' || !value.trim()) return fallback;
	return value
		.split(',')
		.map((entry) => entry.trim().replace(/\/+$/, ''))
		.filter(Boolean);
}

function sanitizeHeaderValue(value) {
	return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeWord(value) {
	const clean = sanitizeHeaderValue(value);
	const bytes = new TextEncoder().encode(clean);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return `=?UTF-8?B?${btoa(binary)}?=`;
}

function encodeBase64Body(text) {
	const normalized = String(text ?? '').replace(/\r?\n/g, '\r\n');
	const bytes = new TextEncoder().encode(normalized);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	const encoded = btoa(binary);
	return encoded.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

function formatDisplayName(name) {
	const clean = sanitizeHeaderValue(name).replace(/["\\]/g, '');
	return clean ? `${encodeMimeWord(clean)} ` : '';
}

export function buildRawMimeEmail({ fromEmail, fromName = 'Nautilus Ceramica', toEmail, replyToEmail, replyToName, subject, text }) {
	const safeFrom = sanitizeHeaderValue(fromEmail);
	const safeTo = sanitizeHeaderValue(toEmail);
	const safeReplyTo = sanitizeHeaderValue(replyToEmail);
	const domain = safeFrom.split('@')[1] || 'nautilusceramica.com';
	const messageId = `<${crypto.randomUUID()}@${domain}>`;
	const date = new Date().toUTCString();

	const headers = [
		`From: ${formatDisplayName(fromName)}<${safeFrom}>`,
		`To: <${safeTo}>`,
		`Reply-To: ${formatDisplayName(replyToName)}<${safeReplyTo}>`,
		`Subject: ${encodeMimeWord(subject)}`,
		`Date: ${date}`,
		`Message-ID: ${messageId}`,
		'MIME-Version: 1.0',
		'Content-Type: text/plain; charset=UTF-8',
		'Content-Transfer-Encoding: base64',
	];

	return `${headers.join('\r\n')}\r\n\r\n${encodeBase64Body(text)}\r\n`;
}

function corsHeaders(origin, allowedOrigins) {
	const headers = new Headers({
		Vary: 'Origin',
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, Accept',
		'Access-Control-Max-Age': '86400',
		'X-Content-Type-Options': 'nosniff',
	});
	if (origin && allowedOrigins.includes(origin)) {
		headers.set('Access-Control-Allow-Origin', origin);
	}
	return headers;
}

function jsonResponse(payload, status, headers) {
	const responseHeaders = new Headers(headers);
	responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
	responseHeaders.set('Cache-Control', 'no-store');
	return new Response(JSON.stringify(payload), { status, headers: responseHeaders });
}

async function readBoundedBytes(request, maxBytes) {
	const contentLength = Number(request.headers.get('content-length') || '0');
	if (Number.isFinite(contentLength) && contentLength > maxBytes) {
		const err = new Error('payload_too_large');
		err.code = 'PAYLOAD_TOO_LARGE';
		throw err;
	}
	if (!request.body) return new Uint8Array(0);
	const reader = request.body.getReader();
	const chunks = [];
	let total = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel().catch(() => {});
			const err = new Error('payload_too_large');
			err.code = 'PAYLOAD_TOO_LARGE';
			throw err;
		}
		chunks.push(value);
	}
	const combined = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		combined.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return combined;
}

async function parseSubmission(request) {
	const contentType = request.headers.get('content-type') || '';
	const lowerType = contentType.toLowerCase();
	const rawBytes = await readBoundedBytes(request, MAX_BODY_BYTES);

	if (lowerType.includes('application/json')) {
		const body = JSON.parse(new TextDecoder().decode(rawBytes));
		return typeof body === 'object' && body !== null ? body : {};
	}
	if (lowerType.includes('multipart/form-data') || lowerType.includes('application/x-www-form-urlencoded')) {
		const boundedReq = new Request(request.url, {
			method: 'POST',
			headers: { 'content-type': contentType },
			body: rawBytes,
		});
		const formData = await boundedReq.formData();
		const result = {};
		for (const [key, value] of formData.entries()) {
			if (typeof value === 'string') result[key] = value;
		}
		return result;
	}
	throw new Error('unsupported_content_type');
}

function normalizeLocale(value) {
	const clean = String(value ?? '').trim().toLowerCase();
	return clean === 'es' || clean === 'en' ? clean : 'ca';
}

export async function handleInquiryRequest(request, env = {}, deps = {}) {
	const fetchImpl = deps.fetch ?? globalThis.fetch;
	const createEmailMessage = deps.createEmailMessage;
	const allowedOrigins = parseCsv(env.ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS);
	const rawOrigin = request.headers.get('Origin');
	const origin = rawOrigin ? rawOrigin.trim().replace(/\/+$/, '') : '';
	const cors = corsHeaders(origin, allowedOrigins);

	const url = new URL(request.url);
	const cleanPath = url.pathname.replace(/\/+$/, '') || '/';
	if (cleanPath !== '/api/inquiry' && cleanPath !== '/inquiry' && cleanPath !== '/') {
		return jsonResponse({ ok: false, error: 'not_found' }, 404, cors);
	}

	if (request.method === 'OPTIONS') {
		if (origin && !allowedOrigins.includes(origin)) {
			return jsonResponse({ ok: false, error: 'origin_not_allowed' }, 403, cors);
		}
		return new Response(null, { status: 204, headers: cors });
	}

	if (request.method !== 'POST') {
		return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, cors);
	}

	if (!origin || !allowedOrigins.includes(origin)) {
		return jsonResponse({ ok: false, error: 'origin_not_allowed' }, 403, cors);
	}

	const clientIp = request.headers.get('CF-Connecting-IP') || '';
	if (!checkRateLimit(clientIp)) {
		return jsonResponse({ ok: false, error: 'rate_limited' }, 429, cors);
	}

	let fields;
	try {
		fields = await parseSubmission(request);
	} catch (err) {
		if (err?.code === 'PAYLOAD_TOO_LARGE') {
			return jsonResponse({ ok: false, error: 'payload_too_large' }, 413, cors);
		}
		return jsonResponse({ ok: false, error: 'invalid_payload' }, 400, cors);
	}

	// Silent drop on honeypot hits so automated bots do not adapt.
	if (String(fields._gotcha ?? '').trim() !== '') {
		return jsonResponse({ ok: true }, 200, cors);
	}

	const name = sanitizeHeaderValue(fields.name).slice(0, 120);
	const email = sanitizeHeaderValue(fields.email).slice(0, 254);
	const pieces = String(fields.pieces ?? '').trim().slice(0, 1500);
	const message = String(fields.message ?? '').trim().slice(0, 4000);
	const locale = normalizeLocale(fields._language);
	const turnstileToken = String(fields['cf-turnstile-response'] ?? fields.turnstileToken ?? '').trim();

	if (!name || !email || !EMAIL_PATTERN.test(email) || !pieces) {
		return jsonResponse({ ok: false, error: 'validation_error' }, 400, cors);
	}

	const turnstileSecret = String(env.TURNSTILE_SECRET_KEY ?? '').trim();
	if (!turnstileSecret) {
		return jsonResponse({ ok: false, error: 'turnstile_not_configured' }, 500, cors);
	}
	if (!turnstileToken || turnstileToken.length > 2048) {
		return jsonResponse({ ok: false, error: 'turnstile_required' }, 400, cors);
	}

	const verifyBody = new URLSearchParams({
		secret: turnstileSecret,
		response: turnstileToken,
		idempotency_key: crypto.randomUUID(),
	});
	if (clientIp) verifyBody.set('remoteip', clientIp);

	let verifyResult;
	try {
		const verifyResponse = await fetchImpl(SITEVERIFY_URL, {
			method: 'POST',
			body: verifyBody,
		});
		if (!verifyResponse.ok) throw new Error('siteverify_http');
		verifyResult = await verifyResponse.json();
	} catch {
		return jsonResponse({ ok: false, error: 'turnstile_unreachable' }, 502, cors);
	}

	if (!verifyResult?.success) {
		return jsonResponse({ ok: false, error: 'turnstile_failed' }, 403, cors);
	}

	const allowedHostnames = parseCsv(env.ALLOWED_TURNSTILE_HOSTNAMES);
	if (allowedHostnames.length > 0 && (!verifyResult.hostname || !allowedHostnames.includes(verifyResult.hostname))) {
		return jsonResponse({ ok: false, error: 'turnstile_hostname_mismatch' }, 403, cors);
	}

	const fromEmail = sanitizeHeaderValue(env.INQUIRY_FROM_EMAIL || 'info@nautilusceramica.com');
	const toEmail = sanitizeHeaderValue(env.INQUIRY_TO_EMAIL || 'info@nautilusceramica.com');
	if (!env.EMAIL || typeof env.EMAIL.send !== 'function') {
		return jsonResponse({ ok: false, error: 'email_binding_missing' }, 500, cors);
	}

	const shortPieces = sanitizeHeaderValue(pieces).slice(0, 90);
	const subject = `[Nautilus] Sol·licitud — ${shortPieces}`;
	const textLines = [
		'Nova sol·licitud de peces a Nautilus Ceramica',
		'---------------------------------------------',
		`Nom: ${name}`,
		`Correu: ${email}`,
		`Idioma: ${locale.toUpperCase()}`,
		`Peces seleccionades: ${pieces}`,
		'',
		'Missatge:',
		message || '(Sense missatge addicional)',
		'',
		'---',
		`Enviat el ${new Date().toISOString()}`,
	];
	const text = textLines.join('\n');

	try {
		try {
			await env.EMAIL.send({
				from: `Nautilus Ceramica <${fromEmail}>`,
				to: toEmail,
				replyTo: email,
				subject,
				text,
			});
		} catch (primaryErr) {
			if (typeof createEmailMessage !== 'function') throw primaryErr;
			const rawMime = buildRawMimeEmail({
				fromEmail,
				fromName: 'Nautilus Ceramica',
				toEmail,
				replyToEmail: email,
				replyToName: name,
				subject,
				text,
			});
			await env.EMAIL.send(createEmailMessage(fromEmail, toEmail, rawMime));
		}
	} catch (error) {
		console.error('[inquiry-worker] Email send failed:', error);
		return jsonResponse({ ok: false, error: 'email_send_failed' }, 502, cors);
	}

	return jsonResponse({ ok: true }, 200, cors);
}
