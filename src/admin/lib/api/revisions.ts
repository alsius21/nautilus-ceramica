import { requestJson } from './http';
import type { RevisionEntry } from './types';

export async function listRevisions(
	entityType: 'work' | 'exhibition' | 'page',
	entityId: string,
): Promise<RevisionEntry[]> {
	const base =
		entityType === 'work'
			? `/api/admin/works/${encodeURIComponent(entityId)}/revisions`
			: entityType === 'exhibition'
				? `/api/admin/exhibitions/${encodeURIComponent(entityId)}/revisions`
				: `/api/admin/pages/${encodeURIComponent(entityId)}/revisions`;
	const data = await requestJson<{ revisions: RevisionEntry[] }>(base);
	return data.revisions;
}

export async function revertRevision(revisionId: number): Promise<void> {
	await requestJson(`/api/admin/revisions/${revisionId}/revert`, {
		method: 'POST',
		body: JSON.stringify({}),
	});
}
