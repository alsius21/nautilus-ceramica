import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createMigratedTestDb } from './d1-sqlite-shim.mjs';
import { handleAdminRequest } from '../workers/admin/src/handler.mjs';
import { listEditorialPagesAdmin } from '../workers/shared/d1-store.mjs';

const root = path.resolve(import.meta.dirname, '..');
const token = 'agent-api-test-token-that-is-at-least-32-characters';

function request(pathname, { method = 'GET', body, tokenValue = token } = {}) {
	const headers = {};
	if (tokenValue) headers.Authorization = `Bearer ${tokenValue}`;
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	return new Request(`https://admin.nautilusceramica.com${pathname}`, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

test('agent API is a separate, draft-only identity for works and editorial pages', async () => {
	const db = await createMigratedTestDb(root);
	const env = { DB: db, LLM_CMS_API_TOKEN: token };
	try {
		const missingToken = await handleAdminRequest(request('/api/agent/v1/drafts', { tokenValue: '' }), env);
		assert.equal(missingToken.status, 401);
		const notConfigured = await handleAdminRequest(request('/api/agent/v1/drafts'), { DB: db });
		assert.equal(notConfigured.status, 503);

		const create = await handleAdminRequest(
			request('/api/agent/v1/drafts/works', {
				method: 'POST',
				body: {
					id: 'agent-draft-vase',
					title: { ca: 'Gerro de prova', es: 'Jarrón de prueba', en: 'Test vase' },
					description: { ca: 'Peça de prova.' },
					images: [],
				},
			}),
			env,
		);
		assert.equal(create.status, 201);
		const created = await create.json();
		assert.equal(created.work.status, 'draft');

		const list = await handleAdminRequest(request('/api/agent/v1/drafts'), env);
		const drafts = await list.json();
		assert.ok(drafts.drafts.works.some((work) => work.id === 'agent-draft-vase'));
		assert.equal(drafts.drafts.works.some((work) => work.id === 'plat-de-taller'), false);

		const update = await handleAdminRequest(
			request('/api/agent/v1/drafts/works/agent-draft-vase', {
				method: 'PUT',
				body: {
					id: 'agent-draft-vase',
					title: { ca: 'Gerro editat', es: 'Jarrón editado', en: 'Edited vase' },
					description: { ca: 'Peça de prova editada.' },
					images: [],
				},
			}),
			env,
		);
		assert.equal(update.status, 200);
		assert.equal((await update.json()).work.title.en, 'Edited vase');

		const publishAttempt = await handleAdminRequest(
			request('/api/agent/v1/drafts/works/agent-draft-vase', {
				method: 'PUT',
				body: { status: 'published' },
			}),
			env,
		);
		assert.equal(publishAttempt.status, 403);
		const publishedEdit = await handleAdminRequest(
			request('/api/agent/v1/drafts/works/plat-de-taller', {
				method: 'PUT',
				body: { status: 'draft' },
			}),
			env,
		);
		assert.equal(publishedEdit.status, 403);

		const pages = await listEditorialPagesAdmin(db);
		const pageDraft = {
			...pages.home.content,
			ca: { ...pages.home.content.ca, eyebrow: 'Draft from agent' },
		};
		const savePage = await handleAdminRequest(
			request('/api/agent/v1/drafts/pages/home', { method: 'PUT', body: { content: pageDraft } }),
			env,
		);
		assert.equal(savePage.status, 200);
		assert.equal((await savePage.json()).page.draft.ca.eyebrow, 'Draft from agent');
		const audit = await db.prepare('SELECT actor FROM editorial_draft_revisions WHERE page_key = ? ORDER BY id DESC LIMIT 1').bind('home').first();
		assert.equal(audit.actor, 'llm-service');
		assert.equal((await db.prepare("SELECT status FROM works WHERE id = 'agent-draft-vase'").first()).status, 'draft');
	} finally {
		db.close();
	}
});
