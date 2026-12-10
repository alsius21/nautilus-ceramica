import { requestJson } from './http';
import type { InquiryRecord } from './types';

export async function listInquiries(filters: {
	workflowStatus?: string;
	emailStatus?: string;
} = {}): Promise<InquiryRecord[]> {
	const params = new URLSearchParams();
	if (filters.workflowStatus) params.set('workflowStatus', filters.workflowStatus);
	if (filters.emailStatus) params.set('emailStatus', filters.emailStatus);
	const qs = params.toString() ? `?${params.toString()}` : '';
	const data = await requestJson<{ inquiries: InquiryRecord[] }>(`/api/admin/inquiries${qs}`);
	return data.inquiries;
}

export async function getInquiry(id: string): Promise<InquiryRecord> {
	const data = await requestJson<{ inquiry: InquiryRecord }>(`/api/admin/inquiries/${encodeURIComponent(id)}`);
	return data.inquiry;
}

export async function updateInquiry(
	id: string,
	patch: { workflowStatus?: InquiryRecord['workflowStatus']; adminNotes?: string },
): Promise<InquiryRecord> {
	const data = await requestJson<{ inquiry: InquiryRecord }>(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		body: JSON.stringify(patch),
	});
	return data.inquiry;
}

export async function retryInquiryEmail(id: string): Promise<{ ok: boolean; inquiry: InquiryRecord; error?: string }> {
	return requestJson<{ ok: boolean; inquiry: InquiryRecord; error?: string }>(
		`/api/admin/inquiries/${encodeURIComponent(id)}/retry-email`,
		{ method: 'POST', body: JSON.stringify({}) },
	);
}

export async function eraseInquiryPii(id: string): Promise<InquiryRecord> {
	const data = await requestJson<{ inquiry: InquiryRecord }>(
		`/api/admin/inquiries/${encodeURIComponent(id)}/erase`,
		{ method: 'POST', body: JSON.stringify({}) },
	);
	return data.inquiry;
}

export async function purgeExpiredInquiries(): Promise<{ purged: number }> {
	return requestJson<{ purged: number }>('/api/admin/inquiries/purge-expired', {
		method: 'POST',
		body: JSON.stringify({}),
	});
}
