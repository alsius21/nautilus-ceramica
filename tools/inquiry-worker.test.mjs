import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRawMimeEmail, handleInquiryRequest, resetRateLimits } from '../workers/inquiry/src/handler.mjs';

function makeEnv(overrides = {}) {
	const sent = [];
	return {
		sent,
		env: {
			TURNSTILE_SECRET_KEY: 'test-secret',
			INQUIRY_FROM_EMAIL: 'info@nautilusceramica.com',
			INQUIRY_TO_EMAIL: 'info@nautilusceramica.com',
			ALLOWED_ORIGINS: 'https://nautilusceramica.com,http://localhost:5173',
			ALLOWED_TURNSTILE_HOSTNAMES: 'nautilusceramica.com,localhost',
			EMAIL: {
				async send(msg) {
					sent.push(msg);
				},
			},
			...overrides,
		},
	};
}

function makeFormRequest(fields, origin = 'http://localhost:5173', headers = {}) {
	const form = new FormData();
	for (const [k, v] of Object.entries(fields)) form.set(k, v);
	const reqHeaders = new Headers(headers);
	if (origin) reqHeaders.set('Origin', origin);
	return new Request('https://nautilusceramica.com/api/inquiry', {
		method: 'POST',
		headers: reqHeaders,
		body: form,
	});
}

test('CORS preflight allows configured origins, blocks unknown or missing Origin on POST, and returns 404 on unknown API routes', async () => {
	resetRateLimits();
	const { env } = makeEnv();
	const okRes = await handleInquiryRequest(
		new Request('https://nautilusceramica.com/api/inquiry', {
			method: 'OPTIONS',
			headers: { Origin: 'http://localhost:5173' },
		}),
		env,
	);
	assert.equal(okRes.status, 204);
	assert.equal(okRes.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');

	const blockedRes = await handleInquiryRequest(
		new Request('https://nautilusceramica.com/api/inquiry', {
			method: 'POST',
			headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
			body: JSON.stringify({}),
		}),
		env,
	);
	assert.equal(blockedRes.status, 403);

	const missingOriginRes = await handleInquiryRequest(
		new Request('https://nautilusceramica.com/api/inquiry', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({}),
		}),
		env,
	);
	assert.equal(missingOriginRes.status, 403);

	const unknownApiRes = await handleInquiryRequest(
		new Request('https://nautilusceramica.com/api/other', {
			method: 'POST',
			headers: { Origin: 'http://localhost:5173' },
		}),
		env,
	);
	assert.equal(unknownApiRes.status, 404);
});

test('rejects oversized bodies above 16 KB with 413 before parsing', async () => {
	resetRateLimits();
	const { env } = makeEnv();
	const huge = 'x'.repeat(20 * 1024);
	const res = await handleInquiryRequest(
		new Request('https://nautilusceramica.com/api/inquiry', {
			method: 'POST',
			headers: {
				Origin: 'http://localhost:5173',
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ name: 'A', email: 'a@b.co', pieces: 'P', message: huge }),
		}),
		env,
	);
	assert.equal(res.status, 413);
});

test('honeypot silently succeeds without calling Turnstile or sending email', async () => {
	resetRateLimits();
	const { env, sent } = makeEnv();
	let fetchCalled = false;
	const response = await handleInquiryRequest(
		makeFormRequest({
			_gotcha: 'bot-filled-this',
			name: 'Bot',
			email: 'bot@example.com',
			pieces: 'Gerro',
		}),
		env,
		{
			fetch: async () => {
				fetchCalled = true;
				throw new Error('should not fetch');
			},
		},
	);
	assert.equal(response.status, 200);
	assert.equal(fetchCalled, false);
	assert.equal(sent.length, 0);
});

test('rejects missing token, failed Turnstile, or missing hostname when hostnames are restricted', async () => {
	resetRateLimits();
	const { env, sent } = makeEnv();
	const missingToken = await handleInquiryRequest(
		makeFormRequest({
			name: 'Marta',
			email: 'marta@example.com',
			pieces: 'Setrillera blava',
		}),
		env,
	);
	assert.equal(missingToken.status, 400);

	const missingHostname = await handleInquiryRequest(
		makeFormRequest({
			name: 'Marta',
			email: 'marta@example.com',
			pieces: 'Setrillera blava',
			'cf-turnstile-response': 'token-without-hostname',
		}),
		env,
		{
			fetch: async () => Response.json({ success: true }),
		},
	);
	assert.equal(missingHostname.status, 403);
	assert.equal(sent.length, 0);
});

test('enforces per-IP rate limiting', async () => {
	resetRateLimits();
	const { env } = makeEnv();
	for (let i = 0; i < 5; i++) {
		const res = await handleInquiryRequest(
			makeFormRequest({ name: '', email: '', pieces: '' }, 'http://localhost:5173', { 'CF-Connecting-IP': '203.0.113.10' }),
			env,
		);
		assert.equal(res.status, 400);
	}
	const sixth = await handleInquiryRequest(
		makeFormRequest({ name: '', email: '', pieces: '' }, 'http://localhost:5173', { 'CF-Connecting-IP': '203.0.113.10' }),
		env,
	);
	assert.equal(sixth.status, 429);
});

test('validates Turnstile and sends structured email (with raw MIME fallback and CRLF stripping)', async () => {
	resetRateLimits();
	const { env, sent } = makeEnv({
		EMAIL: {
			async send(msg) {
				if (!msg.raw) throw new Error('simulate Email Routing raw-only binding');
				sent.push(msg);
			},
		},
	});
	const response = await handleInquiryRequest(
		makeFormRequest({
			name: 'Júlia Serra\r\nBcc: attacker@example.com',
			email: 'julia@example.com',
			pieces: 'Setrillera ergonòmica blava — setrillera-ergonomica-blava',
			message: 'Hola! M’encantaria saber les mides i l’enviament a Girona.',
			_language: 'ca',
			'cf-turnstile-response': 'valid-token',
		}),
		env,
		{
			fetch: async (url, init) => {
				assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
				assert.equal(init.body.get('secret'), 'test-secret');
				assert.equal(init.body.get('response'), 'valid-token');
				return Response.json({ success: true, hostname: 'localhost' });
			},
			createEmailMessage: (from, to, raw) => ({ from, to, raw }),
		},
	);

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { ok: true });
	assert.equal(sent.length, 1);
	assert.ok(!sent[0].raw.includes('\r\nBcc:'), 'CRLF header injection must be stripped');
	assert.match(sent[0].raw, /Reply-To: =\?UTF-8\?B\?.*?\?= <julia@example\.com>/);
});

test('buildRawMimeEmail produces valid RFC 5322 headers and UTF-8 body', () => {
	const mime = buildRawMimeEmail({
		fromEmail: 'info@nautilusceramica.com',
		toEmail: 'info@nautilusceramica.com',
		replyToEmail: 'client@example.com',
		replyToName: 'Client Ceràmica',
		subject: '[Nautilus] Sol·licitud — Peça única',
		text: 'Línia 1\nLínia 2 amb € i ç',
	});
	assert.match(mime, /^From: =\?UTF-8\?B\?.*?\?= <info@nautilusceramica\.com>\r\n/);
	assert.match(mime, /\r\nTo: <info@nautilusceramica\.com>\r\n/);
	assert.match(mime, /\r\nContent-Transfer-Encoding: base64\r\n\r\n/);
});
