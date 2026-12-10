import type { ContentLifecycleStatus, ExhibitionContent } from '@/lib/content';
import { requestJson } from './http';

export async function listExhibitions(status?: ContentLifecycleStatus): Promise<ExhibitionContent[]> {
	const qs = status ? `?status=${encodeURIComponent(status)}` : '';
	const data = await requestJson<{ exhibitions: ExhibitionContent[] }>(`/api/admin/exhibitions${qs}`);
	return data.exhibitions;
}

export async function createExhibition(payload: Partial<ExhibitionContent>): Promise<ExhibitionContent> {
	const data = await requestJson<{ exhibition: ExhibitionContent }>('/api/admin/exhibitions', {
		method: 'POST',
		body: JSON.stringify(payload),
	});
	return data.exhibition;
}

export async function updateExhibition(slug: string, payload: Partial<ExhibitionContent>): Promise<ExhibitionContent> {
	const data = await requestJson<{ exhibition: ExhibitionContent }>(`/api/admin/exhibitions/${encodeURIComponent(slug)}`, {
		method: 'PUT',
		body: JSON.stringify(payload),
	});
	return data.exhibition;
}

export async function setExhibitionStatus(slug: string, status: ContentLifecycleStatus): Promise<ExhibitionContent> {
	const data = await requestJson<{ exhibition: ExhibitionContent }>(
		`/api/admin/exhibitions/${encodeURIComponent(slug)}/status`,
		{ method: 'PATCH', body: JSON.stringify({ status }) },
	);
	return data.exhibition;
}

export async function reorderExhibitions(orderedSlugs: string[]): Promise<ExhibitionContent[]> {
	const data = await requestJson<{ exhibitions: ExhibitionContent[] }>('/api/admin/exhibitions/reorder', {
		method: 'POST',
		body: JSON.stringify({ orderedSlugs }),
	});
	return data.exhibitions;
}
