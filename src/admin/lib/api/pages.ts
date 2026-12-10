import { requestJson } from './http';
import type { AdminPageKey, EditorialPagesMap } from './types';

export async function listPages(): Promise<EditorialPagesMap> {
	const data = await requestJson<{ pages: EditorialPagesMap }>('/api/admin/pages');
	return data.pages;
}

export async function savePage(pageKey: AdminPageKey, content: unknown): Promise<void> {
	await requestJson(`/api/admin/pages/${encodeURIComponent(pageKey)}`, {
		method: 'PUT',
		body: JSON.stringify({ content }),
	});
}

export async function savePageDraft(pageKey: AdminPageKey, content: unknown): Promise<{ pageKey: AdminPageKey; draft: unknown; draftUpdatedAt: string }> {
	const data = await requestJson<{ page: { pageKey: AdminPageKey; draft: unknown; draftUpdatedAt: string } }>(
		`/api/admin/pages/${encodeURIComponent(pageKey)}/draft`,
		{
			method: 'PUT',
			body: JSON.stringify({ content }),
		},
	);
	return data.page;
}

export async function discardPageDraft(pageKey: AdminPageKey): Promise<void> {
	await requestJson(`/api/admin/pages/${encodeURIComponent(pageKey)}/draft`, {
		method: 'DELETE',
	});
}
