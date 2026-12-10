import {
	addDictionaryTerm,
	deleteDictionaryTerm,
	deleteRedirect,
	discardEditorialPageDraft,
	getExhibitionAdmin,
	getWorkAdmin,
	listDictionaryTerms,
	listEditorialPagesAdmin,
	listExhibitionsAdmin,
	listRedirects,
	listRevisions,
	listWorksAdmin,
	reorderExhibitions,
	reorderWorks,
	revertRevision,
	saveEditorialPage,
	saveEditorialPageDraft,
	setExhibitionStatus,
	setWorkStatus,
	upsertExhibition,
	upsertWork,
} from '../../shared/d1-store.mjs';
import {
	eraseInquiryPii,
	getInquiryAdmin,
	listInquiriesAdmin,
	purgeExpiredInquiries,
	retryInquiryEmail,
	updateInquiryAdmin,
} from '../../shared/inquiry-outbox.mjs';
import {
	authenticateRequest,
	getAuthConfig,
	handleLogin,
	handleLogout,
	resolveAllowedAdminOrigins,
	verifyCsrfAndOrigin,
} from './auth.mjs';
import { handleAdminMediaGet, handleMediaCleanup, handleMediaUpload } from './media.mjs';
import { handleSpellcheckRequest } from './spellcheck.mjs';
import { handleAgentDraftRequest } from './agent-api.mjs';

function buildAdminCsp(env = {}, { allowSelfFrame = false } = {}) {
	const publicOrigin = String(env.PUBLIC_SITE_ORIGIN ?? 'https://nautilusceramica.com').trim().replace(/\/+$/, '');
	return [
		"default-src 'self'",
		"script-src 'self' https://challenges.cloudflare.com",
		"worker-src 'self'",
		"style-src 'self' 'unsafe-inline'",
		`img-src 'self' data: blob: ${publicOrigin}`,
		"font-src 'self'",
		"connect-src 'self' https://challenges.cloudflare.com",
		"frame-src 'self' https://challenges.cloudflare.com",
		"base-uri 'self'",
		"form-action 'self'",
		`frame-ancestors ${allowSelfFrame ? "'self'" : "'none'"}`,
	].join('; ');
}

function applyAdminSecurityHeaders(response, pathname, env = {}) {
	const isPreview = pathname === '/preview.html' || pathname === '/preview';
	const headers = new Headers(response.headers);
	headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
	headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('Referrer-Policy', 'no-referrer');
	headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
	headers.set('Content-Security-Policy', buildAdminCsp(env, { allowSelfFrame: isPreview }));
	if (pathname.startsWith('/assets/')) {
		headers.set('Cache-Control', 'public, max-age=31536000, immutable');
	} else {
		headers.set('Cache-Control', 'no-store, private');
	}
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function json(payload, status = 200, extraHeaders = []) {
	const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
	for (const [k, v] of extraHeaders) headers.append(k, v);
	return new Response(JSON.stringify(payload), { status, headers });
}

async function readJson(request) {
	try {
		const data = await request.json();
		return data ?? {};
	} catch {
		const err = new Error('El cos de la petició no és JSON vàlid.');
		err.status = 400;
		throw err;
	}
}

function matchPath(pathname, pattern) {
	const clean = pathname.replace(/\/+$/, '') || '/';
	const pSegs = pattern.split('/').filter(Boolean);
	const uSegs = clean.split('/').filter(Boolean);
	if (pSegs.length !== uSegs.length) return null;
	const params = {};
	for (let i = 0; i < pSegs.length; i += 1) {
		if (pSegs[i].startsWith(':')) params[pSegs[i].slice(1)] = decodeURIComponent(uSegs[i]);
		else if (pSegs[i] !== uSegs[i]) return null;
	}
	return params;
}

export async function handleAdminRequest(request, env = {}, deps = {}) {
	const url = new URL(request.url);
	const pathname = url.pathname;
	const method = request.method;

	const finalize = (res) => applyAdminSecurityHeaders(res, pathname, env);

	if (pathname === '/robots.txt') {
		return finalize(
			new Response('User-agent: *\nDisallow: /\n', {
				status: 200,
				headers: { 'Content-Type': 'text/plain; charset=utf-8' },
			}),
		);
	}

	if (pathname === '/api/agent/v1' || pathname.startsWith('/api/agent/v1/')) {
		return finalize(await handleAgentDraftRequest(request, env));
	}

	if (!pathname.startsWith('/api/admin')) {
		if (!env.ASSETS) {
			return finalize(new Response('Admin assets not configured', { status: 404 }));
		}
		if (pathname === '/preview') {
			const previewReq = new Request(new URL('/preview.html', url.origin), { method: 'GET', headers: request.headers });
			return finalize(await env.ASSETS.fetch(previewReq));
		}
		const assetRes = await env.ASSETS.fetch(request);
		if (assetRes.status !== 404 || pathname.includes('.')) {
			return finalize(assetRes);
		}
		// SPA fallback to admin index.html for client-side views
		const indexReq = new Request(new URL('/index.html', url.origin), { method: 'GET', headers: request.headers });
		const fallbackRes = await env.ASSETS.fetch(indexReq);
		return finalize(fallbackRes);
	}

	// Auth status & session endpoints
	if (pathname === '/api/admin/auth/me' && method === 'GET') {
		const cfg = getAuthConfig(env);
		if (!cfg.cfAccess && !cfg.passwordAuth) {
			return finalize(json({ ok: false, error: 'admin_auth_not_configured' }, 503));
		}
		const auth = await authenticateRequest(request, env, deps);
		if (!auth.ok) {
			return finalize(
				json(
					{
						ok: true,
						authenticated: false,
						methods: { cfAccess: cfg.cfAccess, passwordAuth: cfg.passwordAuth },
						turnstileSiteKey: env.PUBLIC_TURNSTILE_SITE_KEY || '',
					},
					200,
				),
			);
		}
		return finalize(
			json({
				ok: true,
				authenticated: true,
				email: auth.email,
				method: auth.method,
				csrfToken: auth.csrfToken ?? null,
				publicSiteOrigin: String(env.PUBLIC_SITE_ORIGIN ?? 'https://nautilusceramica.com').trim().replace(/\/+$/, ''),
			}),
		);
	}

	if (pathname === '/api/admin/auth/login' && method === 'POST') {
		const result = await handleLogin(request, env, deps);
		const extra = result.setCookie ? [['Set-Cookie', result.setCookie]] : [];
		return finalize(json(result.body, result.status, extra));
	}

	if (pathname === '/api/admin/auth/logout' && method === 'POST') {
		const auth = await authenticateRequest(request, env, deps);
		if (auth.ok) {
			const csrfCheck = verifyCsrfAndOrigin(request, auth, resolveAllowedAdminOrigins(request, env));
			if (!csrfCheck.ok) return finalize(json({ ok: false, error: csrfCheck.error }, csrfCheck.status));
		}
		const result = await handleLogout(request, env);
		const extra = result.clearCookies.map((cookie) => ['Set-Cookie', cookie]);
		return finalize(json(result.body, result.status, extra));
	}

	// All remaining /api/admin/* endpoints require authentication
	const auth = await authenticateRequest(request, env, deps);
	if (!auth.ok) {
		return finalize(json({ ok: false, error: auth.error }, auth.status));
	}

	if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
		const csrfCheck = verifyCsrfAndOrigin(request, auth, resolveAllowedAdminOrigins(request, env));
		if (!csrfCheck.ok) {
			return finalize(json({ ok: false, error: csrfCheck.error }, csrfCheck.status));
		}
	}

	if (pathname.startsWith('/api/admin/media/')) {
		if (pathname === '/api/admin/media/upload' && method === 'POST') {
			const result = await handleMediaUpload(request, env);
			return finalize(json(result.body, result.status));
		}
		if (pathname === '/api/admin/media/cleanup' && method === 'POST') {
			const body = await readJson(request).catch(() => ({}));
			const minAgeMs = Number.isInteger(body?.minAgeMs) && body.minAgeMs >= 0 ? body.minAgeMs : 3600_000;
			const result = await handleMediaCleanup(env.DB, env.MEDIA, { minAgeMs });
			return finalize(json(result.body, result.status));
		}
		if (method === 'GET' || method === 'HEAD') {
			const key = pathname.slice('/api/admin/media/'.length);
			return finalize(await handleAdminMediaGet(env, key));
		}
	}

	if (!env.DB) {
		return finalize(json({ ok: false, error: 'db_binding_missing' }, 500));
	}

	const actor = auth.email || 'admin';

	try {
		// Spellcheck & studio dictionary
		if (pathname === '/api/admin/spellcheck' && method === 'POST') {
			const result = await handleSpellcheckRequest(request, env, deps, actor);
			return finalize(json(result.body, result.status));
		}
		if (pathname === '/api/admin/dictionary' && method === 'GET') {
			return finalize(json({ ok: true, terms: await listDictionaryTerms(env.DB) }));
		}
		if (pathname === '/api/admin/dictionary' && method === 'POST') {
			const body = await readJson(request);
			const entry = await addDictionaryTerm(env.DB, body, actor);
			return finalize(json({ ok: true, entry }, 201));
		}
		let dictParams = matchPath(pathname, '/api/admin/dictionary/:term');
		if (dictParams && method === 'DELETE') {
			const deleted = await deleteDictionaryTerm(env.DB, dictParams.term);
			return finalize(json({ ok: deleted }, deleted ? 200 : 404));
		}

		// Works
		if (pathname === '/api/admin/works' && method === 'GET') {
			const status = url.searchParams.get('status') || undefined;
			return finalize(json({ ok: true, works: await listWorksAdmin(env.DB, { status }) }));
		}
		if (pathname === '/api/admin/works' && method === 'POST') {
			const body = await readJson(request);
			const work = await upsertWork(env.DB, body, actor, { isCreate: true });
			return finalize(json({ ok: true, work }, 201));
		}
		if (pathname === '/api/admin/works/reorder' && method === 'POST') {
			const body = await readJson(request);
			const works = await reorderWorks(env.DB, body.orderedIds);
			return finalize(json({ ok: true, works }));
		}
		let params = matchPath(pathname, '/api/admin/works/:id');
		if (params && method === 'GET') {
			const work = await getWorkAdmin(env.DB, params.id);
			if (!work) return finalize(json({ ok: false, error: 'Peça no trobada.' }, 404));
			return finalize(json({ ok: true, work }));
		}
		if (params && method === 'PUT') {
			const body = await readJson(request);
			const work = await upsertWork(env.DB, { ...body, id: params.id }, actor, { isCreate: false });
			return finalize(json({ ok: true, work }));
		}
		params = matchPath(pathname, '/api/admin/works/:id/status');
		if (params && method === 'PATCH') {
			const body = await readJson(request);
			const work = await setWorkStatus(env.DB, params.id, body.status, actor);
			return finalize(json({ ok: true, work }));
		}
		params = matchPath(pathname, '/api/admin/works/:id/shop');
		if (params && method === 'PATCH') {
			const existing = await getWorkAdmin(env.DB, params.id);
			if (!existing) return finalize(json({ ok: false, error: 'Peça no trobada.' }, 404));
			const body = await readJson(request);
			const work = await upsertWork(
				env.DB,
				{ ...existing, shop: { ...existing.shop, ...body } },
				actor,
				{ isCreate: false },
			);
			return finalize(json({ ok: true, work }));
		}
		params = matchPath(pathname, '/api/admin/works/:id/revisions');
		if (params && method === 'GET') {
			return finalize(json({ ok: true, revisions: await listRevisions(env.DB, 'work', params.id) }));
		}

		// Exhibitions
		if (pathname === '/api/admin/exhibitions' && method === 'GET') {
			const status = url.searchParams.get('status') || undefined;
			return finalize(json({ ok: true, exhibitions: await listExhibitionsAdmin(env.DB, { status }) }));
		}
		if (pathname === '/api/admin/exhibitions' && method === 'POST') {
			const body = await readJson(request);
			const exhibition = await upsertExhibition(env.DB, body, actor, { isCreate: true });
			return finalize(json({ ok: true, exhibition }, 201));
		}
		if (pathname === '/api/admin/exhibitions/reorder' && method === 'POST') {
			const body = await readJson(request);
			const exhibitions = await reorderExhibitions(env.DB, body.orderedSlugs);
			return finalize(json({ ok: true, exhibitions }));
		}
		params = matchPath(pathname, '/api/admin/exhibitions/:slug');
		if (params && method === 'GET') {
			const exhibition = await getExhibitionAdmin(env.DB, params.slug);
			if (!exhibition) return finalize(json({ ok: false, error: 'Exposició no trobada.' }, 404));
			return finalize(json({ ok: true, exhibition }));
		}
		if (params && method === 'PUT') {
			const body = await readJson(request);
			const exhibition = await upsertExhibition(env.DB, { ...body, slug: params.slug }, actor, { isCreate: false });
			return finalize(json({ ok: true, exhibition }));
		}
		params = matchPath(pathname, '/api/admin/exhibitions/:slug/status');
		if (params && method === 'PATCH') {
			const body = await readJson(request);
			const exhibition = await setExhibitionStatus(env.DB, params.slug, body.status, actor);
			return finalize(json({ ok: true, exhibition }));
		}
		params = matchPath(pathname, '/api/admin/exhibitions/:slug/revisions');
		if (params && method === 'GET') {
			return finalize(json({ ok: true, revisions: await listRevisions(env.DB, 'exhibition', params.slug) }));
		}

		// Editorial pages
		if (pathname === '/api/admin/pages' && method === 'GET') {
			return finalize(json({ ok: true, pages: await listEditorialPagesAdmin(env.DB) }));
		}
		params = matchPath(pathname, '/api/admin/pages/:pageKey/draft');
		if (params && method === 'PUT') {
			const body = await readJson(request);
			const saved = await saveEditorialPageDraft(env.DB, params.pageKey, body.content ?? body);
			return finalize(json({ ok: true, page: saved }));
		}
		if (params && method === 'DELETE') {
			const result = await discardEditorialPageDraft(env.DB, params.pageKey);
			return finalize(json({ ok: true, ...result }));
		}
		params = matchPath(pathname, '/api/admin/pages/:pageKey');
		if (params && method === 'PUT') {
			const body = await readJson(request);
			const saved = await saveEditorialPage(env.DB, params.pageKey, body.content ?? body, actor);
			return finalize(json({ ok: true, page: saved }));
		}
		params = matchPath(pathname, '/api/admin/pages/:pageKey/revisions');
		if (params && method === 'GET') {
			return finalize(json({ ok: true, revisions: await listRevisions(env.DB, 'page', params.pageKey) }));
		}

		// Revisions rollback & slug redirects
		params = matchPath(pathname, '/api/admin/revisions/:id/revert');
		if (params && method === 'POST') {
			const revisionId = Number(params.id);
			if (!Number.isInteger(revisionId) || revisionId <= 0) {
				return finalize(json({ ok: false, error: 'ID de revisió invàlid.' }, 400));
			}
			const reverted = await revertRevision(env.DB, revisionId, actor);
			return finalize(json({ ok: true, reverted }));
		}
		if (pathname === '/api/admin/redirects' && method === 'GET') {
			return finalize(json({ ok: true, redirects: await listRedirects(env.DB) }));
		}
		params = matchPath(pathname, '/api/admin/redirects/:id');
		if (params && method === 'DELETE') {
			const deleted = await deleteRedirect(env.DB, Number(params.id));
			return finalize(json({ ok: deleted }, deleted ? 200 : 404));
		}

		// Inquiries backoffice & GDPR
		if (pathname === '/api/admin/inquiries' && method === 'GET') {
			const workflowStatus = url.searchParams.get('workflowStatus') || undefined;
			const emailStatus = url.searchParams.get('emailStatus') || undefined;
			return finalize(json({ ok: true, inquiries: await listInquiriesAdmin(env.DB, { workflowStatus, emailStatus }) }));
		}
		if (pathname === '/api/admin/inquiries/purge-expired' && method === 'POST') {
			return finalize(json({ ok: true, ...(await purgeExpiredInquiries(env.DB)) }));
		}
		params = matchPath(pathname, '/api/admin/inquiries/:id');
		if (params && method === 'GET') {
			const inquiry = await getInquiryAdmin(env.DB, params.id);
			if (!inquiry) return finalize(json({ ok: false, error: 'Sol·licitud no trobada.' }, 404));
			return finalize(json({ ok: true, inquiry }));
		}
		if (params && method === 'PATCH') {
			const body = await readJson(request);
			const inquiry = await updateInquiryAdmin(env.DB, params.id, body);
			if (!inquiry) return finalize(json({ ok: false, error: 'Sol·licitud no trobada.' }, 404));
			return finalize(json({ ok: true, inquiry }));
		}
		params = matchPath(pathname, '/api/admin/inquiries/:id/retry-email');
		if (params && method === 'POST') {
			const result = await retryInquiryEmail(env.DB, env, deps, params.id, actor);
			return finalize(json(result, result.ok ? 200 : 502));
		}
		params = matchPath(pathname, '/api/admin/inquiries/:id/erase');
		if (params && method === 'POST') {
			const inquiry = await eraseInquiryPii(env.DB, params.id);
			return finalize(json({ ok: true, inquiry }));
		}

		return finalize(json({ ok: false, error: 'not_found' }, 404));
	} catch (error) {
		const status = Number.isInteger(error?.status) ? error.status : 500;
		const message = error?.message || 'Error intern del servidor d’administració.';
		return finalize(json({ ok: false, error: message }, status));
	}
}
