import type { ContentLifecycleStatus, WorkContent } from '@/lib/content';
import { requestJson } from './http';
import type { SlugRedirectEntry } from './types';

export async function listWorks(status?: ContentLifecycleStatus): Promise<WorkContent[]> {
	const qs = status ? `?status=${encodeURIComponent(status)}` : '';
	const data = await requestJson<{ works: WorkContent[] }>(`/api/admin/works${qs}`);
	return data.works;
}

export async function createWork(payload: Partial<WorkContent>): Promise<WorkContent> {
	const data = await requestJson<{ work: WorkContent }>('/api/admin/works', {
		method: 'POST',
		body: JSON.stringify(payload),
	});
	return data.work;
}

export async function updateWork(id: string, payload: Partial<WorkContent>): Promise<WorkContent> {
	const data = await requestJson<{ work: WorkContent }>(`/api/admin/works/${encodeURIComponent(id)}`, {
		method: 'PUT',
		body: JSON.stringify(payload),
	});
	return data.work;
}

export async function setWorkStatus(id: string, status: ContentLifecycleStatus): Promise<WorkContent> {
	const data = await requestJson<{ work: WorkContent }>(`/api/admin/works/${encodeURIComponent(id)}/status`, {
		method: 'PATCH',
		body: JSON.stringify({ status }),
	});
	return data.work;
}

export async function patchWorkShop(
	id: string,
	patch: Partial<WorkContent['shop']>,
): Promise<WorkContent> {
	const data = await requestJson<{ work: WorkContent }>(`/api/admin/works/${encodeURIComponent(id)}/shop`, {
		method: 'PATCH',
		body: JSON.stringify(patch),
	});
	return data.work;
}

export async function reorderWorks(orderedIds: string[]): Promise<WorkContent[]> {
	const data = await requestJson<{ works: WorkContent[] }>('/api/admin/works/reorder', {
		method: 'POST',
		body: JSON.stringify({ orderedIds }),
	});
	return data.works;
}

export async function listRedirects(): Promise<SlugRedirectEntry[]> {
	const data = await requestJson<{ redirects: SlugRedirectEntry[] }>('/api/admin/redirects');
	return data.redirects;
}

export async function deleteRedirect(id: number): Promise<void> {
	await requestJson(`/api/admin/redirects/${id}`, { method: 'DELETE' });
}
