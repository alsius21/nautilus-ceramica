import {
	getExhibitionAdmin,
	getWorkAdmin,
	listEditorialPagesAdmin,
	listExhibitionsAdmin,
	listWorksAdmin,
	saveEditorialPageDraft,
	upsertExhibition,
	upsertWork,
} from '../../shared/d1-store.mjs';
import { handleMediaUpload } from './media.mjs';

const API_PREFIX = '/api/agent/v1';
const MAX_BODY_BYTES = 1_000_000;
const SERVICE_ACTOR = 'llm-service';

function json(payload, status = 200) {
	return new Response(JSON.stringify(payload), {
		status,
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Cache-Control': 'no-store, private',
		},
	});
}

async function constantTimeEqual(a, b) {
	const encoder = new TextEncoder();
	const [digestA, digestB] = await Promise.all([
		crypto.subtle.digest('SHA-256', encoder.encode(a)),
		crypto.subtle.digest('SHA-256', encoder.encode(b)),
	]);
	const bytesA = new Uint8Array(digestA);
	const bytesB = new Uint8Array(digestB);
	let difference = 0;
	for (let index = 0; index < bytesA.length; index += 1) difference |= bytesA[index] ^ bytesB[index];
	return difference === 0 && a.length === b.length;
}

function matchPath(pathname, pattern) {
	const actual = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
	const expected = pattern.split('/').filter(Boolean);
	if (actual.length !== expected.length) return null;
	const params = {};
	for (let index = 0; index < expected.length; index += 1) {
		if (expected[index].startsWith(':')) {
			try {
				params[expected[index].slice(1)] = decodeURIComponent(actual[index]);
			} catch {
				return null;
			}
		} else if (actual[index] !== expected[index]) return null;
	}
	return params;
}

async function readJson(request) {
	if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
		const error = new Error('content_type_must_be_application_json');
		error.status = 415;
		throw error;
	}
	const contentLength = Number(request.headers.get('content-length') ?? 0);
	if (contentLength > MAX_BODY_BYTES) {
		const error = new Error('payload_too_large');
		error.status = 413;
		throw error;
	}
	const text = await request.text();
	if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
		const error = new Error('payload_too_large');
		error.status = 413;
		throw error;
	}
	try {
		const body = JSON.parse(text);
		if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid_json_object');
		return body;
	} catch {
		const error = new Error('invalid_json');
		error.status = 400;
		throw error;
	}
}

function validateDraftStatus(body) {
	if (body.status !== undefined && body.status !== 'draft') {
		const error = new Error('only_draft_status_is_allowed');
		error.status = 403;
		throw error;
	}
	return { ...body, status: 'draft' };
}

export async function handleAgentDraftRequest(request, env = {}) {
	const token = String(env.LLM_CMS_API_TOKEN ?? '');
	const authorization = request.headers.get('authorization') ?? '';
	const match = /^Bearer\s+(.+)$/i.exec(authorization);
	if (token.length < 32) return json({ ok: false, error: 'agent_api_not_configured' }, 503);
	if (!match || !(await constantTimeEqual(match[1], token))) {
		return json({ ok: false, error: 'unauthorized' }, 401);
	}
	if (!env.DB) return json({ ok: false, error: 'db_binding_missing' }, 500);

	const url = new URL(request.url);
	const pathname = url.pathname;
	const method = request.method;
	if (pathname === `${API_PREFIX}/drafts` && method === 'GET') {
		const [works, exhibitions, pages] = await Promise.all([
			listWorksAdmin(env.DB, { status: 'draft' }),
			listExhibitionsAdmin(env.DB, { status: 'draft' }),
			listEditorialPagesAdmin(env.DB),
		]);
		return json({
			ok: true,
			drafts: {
				works,
				exhibitions,
				pages: Object.fromEntries(Object.entries(pages).filter(([, page]) => page.draft !== null)),
			},
		});
	}

	try {
		const mediaParams = matchPath(pathname, `${API_PREFIX}/drafts/works/:id/media`);
		if (mediaParams && method === 'POST') {
			const existing = await getWorkAdmin(env.DB, mediaParams.id);
			if (!existing) return json({ ok: false, error: 'work_not_found' }, 404);
			if (existing.status !== 'draft') return json({ ok: false, error: 'only_existing_drafts_can_be_updated' }, 403);
			const result = await handleMediaUpload(request, env, {
				bundleHash: true,
				validateTarget: ({ entityType, entityId }) => entityType === 'works' && entityId === mediaParams.id
					? null : { status: 400, body: { ok: false, error: 'invalid_entity_target' } },
			});
			return json(result.body, result.status);
		}
		if (pathname === `${API_PREFIX}/drafts/works` && method === 'POST') {
			const payload = validateDraftStatus(await readJson(request));
			const work = await upsertWork(env.DB, payload, SERVICE_ACTOR, { isCreate: true });
			return json({ ok: true, work }, 201);
		}
		let params = matchPath(pathname, `${API_PREFIX}/drafts/works/:id`);
		if (params && method === 'PUT') {
			const existing = await getWorkAdmin(env.DB, params.id);
			if (!existing) return json({ ok: false, error: 'work_not_found' }, 404);
			if (existing.status !== 'draft') return json({ ok: false, error: 'only_existing_drafts_can_be_updated' }, 403);
			const payload = validateDraftStatus(await readJson(request));
			const work = await upsertWork(env.DB, { ...payload, id: params.id }, SERVICE_ACTOR);
			return json({ ok: true, work });
		}
		if (pathname === `${API_PREFIX}/drafts/exhibitions` && method === 'POST') {
			const payload = validateDraftStatus(await readJson(request));
			const exhibition = await upsertExhibition(env.DB, payload, SERVICE_ACTOR, { isCreate: true });
			return json({ ok: true, exhibition }, 201);
		}
		params = matchPath(pathname, `${API_PREFIX}/drafts/exhibitions/:slug`);
		if (params && method === 'PUT') {
			const existing = await getExhibitionAdmin(env.DB, params.slug);
			if (!existing) return json({ ok: false, error: 'exhibition_not_found' }, 404);
			if (existing.status !== 'draft') return json({ ok: false, error: 'only_existing_drafts_can_be_updated' }, 403);
			const payload = validateDraftStatus(await readJson(request));
			const exhibition = await upsertExhibition(env.DB, { ...payload, slug: params.slug }, SERVICE_ACTOR);
			return json({ ok: true, exhibition });
		}
		params = matchPath(pathname, `${API_PREFIX}/drafts/pages/:pageKey`);
		if (params && method === 'PUT') {
			const body = await readJson(request);
			const page = await saveEditorialPageDraft(env.DB, params.pageKey, body.content ?? body, SERVICE_ACTOR);
			return json({ ok: true, page });
		}
		return json({ ok: false, error: 'not_found' }, 404);
	} catch (error) {
		return json({ ok: false, error: error?.message || 'internal_error' }, Number.isInteger(error?.status) ? error.status : 500);
	}
}
