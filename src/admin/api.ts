import type {
	AboutContent,
	ContentImage,
	ContentLifecycleStatus,
	CookiesContent,
	ExhibitionContent,
	HomeContent,
	LegalContent,
	StudioSettings,
	WorkContent,
} from '@/lib/content';
import type { Locale } from '@/i18n';

export type AdminPageKey = 'home' | 'about' | 'legal' | 'cookies' | 'studio';

export type AdminSessionState =
	| { configured: false; error: string }
	| {
			configured: true;
			authenticated: false;
			methods: { cfAccess: boolean; passwordAuth: boolean };
			turnstileSiteKey: string;
	  }
	| {
			configured: true;
			authenticated: true;
			email: string;
			method: 'cf_access' | 'session';
			publicSiteOrigin: string;
	  };

export type RevisionEntry<T = unknown> = {
	id: number;
	entityType: 'work' | 'exhibition' | 'page';
	entityId: string;
	action: 'create' | 'update' | 'status' | 'revert';
	snapshot: T;
	actor: string;
	createdAt: string;
};

export type SlugRedirectEntry = {
	id: number;
	entityType: 'work' | 'exhibition';
	entityId: string;
	locale: Locale;
	oldSlug: string;
	newSlug: string;
	createdAt: string;
};

export type EditorialPagesMap = {
	home?: { content: Record<Locale, HomeContent>; updatedAt: string; draft?: Record<Locale, HomeContent> | null; draftUpdatedAt?: string | null };
	about?: { content: Record<Locale, AboutContent>; updatedAt: string; draft?: Record<Locale, AboutContent> | null; draftUpdatedAt?: string | null };
	legal?: { content: Record<Locale, LegalContent>; updatedAt: string; draft?: Record<Locale, LegalContent> | null; draftUpdatedAt?: string | null };
	cookies?: { content: Record<Locale, CookiesContent>; updatedAt: string; draft?: Record<Locale, CookiesContent> | null; draftUpdatedAt?: string | null };
	studio?: { content: StudioSettings; updatedAt: string; draft?: StudioSettings | null; draftUpdatedAt?: string | null };
};

export type InquiryEmailLog = {
	id: number;
	attemptNo: number;
	status: 'sent' | 'failed';
	providerMessageId: string | null;
	errorMessage: string | null;
	triggeredBy: string;
	createdAt: string;
};

export type InquiryRecord = {
	id: string;
	createdAt: string;
	updatedAt: string;
	locale: Locale;
	customerName: string | null;
	customerEmail: string | null;
	piecesText: string;
	pieceIds: string[];
	message: string | null;
	turnstileHostname: string | null;
	emailStatus: 'pending' | 'sent' | 'failed';
	emailAttempts: number;
	emailLastError: string | null;
	emailMessageId: string | null;
	emailSentAt: string | null;
	workflowStatus: 'new' | 'replied' | 'reserved' | 'closed' | 'spam';
	adminNotes: string;
	retentionUntil: string;
	erasedAt: string | null;
	emailLogs?: InquiryEmailLog[];
};

let currentCsrfToken: string | null = null;
let currentPublicSiteOrigin = 'https://nautilusceramica.com';

export function getPublicSiteOrigin(): string {
	return currentPublicSiteOrigin;
}

export function previewImageSrc(image: ContentImage): string {
	if (image.source === 'r2' && image.r2Key) {
		return `/api/admin/media/${image.r2Key}`;
	}
	return `${currentPublicSiteOrigin}/images/${image.file}.webp`;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
	const headers = new Headers(init.headers);
	const method = (init.method ?? 'GET').toUpperCase();
	if (method !== 'GET' && method !== 'HEAD' && currentCsrfToken) {
		headers.set('X-CSRF-Token', currentCsrfToken);
	}
	if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const res = await fetch(url, {
		...init,
		headers,
		credentials: 'same-origin',
	});

	const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
	if (!res.ok) {
		const errMsg =
			typeof data?.error === 'string' && data.error ? data.error : `Error HTTP ${res.status}`;
		const error = new Error(errMsg) as Error & { status?: number };
		error.status = res.status;
		throw error;
	}
	return data as T;
}

export async function getSession(): Promise<AdminSessionState> {
	const res = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
	const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
	if (res.status === 503) {
		currentCsrfToken = null;
		return {
			configured: false,
			error: String(data.error ?? 'admin_auth_not_configured'),
		};
	}
	if (!res.ok) {
		throw new Error(String(data.error ?? `Error HTTP ${res.status}`));
	}
	if (data.authenticated === true) {
		currentCsrfToken = typeof data.csrfToken === 'string' ? data.csrfToken : null;
		if (typeof data.publicSiteOrigin === 'string' && data.publicSiteOrigin) {
			currentPublicSiteOrigin = data.publicSiteOrigin;
		}
		return {
			configured: true,
			authenticated: true,
			email: String(data.email ?? 'admin'),
			method: data.method === 'cf_access' ? 'cf_access' : 'session',
			publicSiteOrigin: currentPublicSiteOrigin,
		};
	}
	currentCsrfToken = null;
	return {
		configured: true,
		authenticated: false,
		methods: (data.methods as { cfAccess: boolean; passwordAuth: boolean }) ?? {
			cfAccess: false,
			passwordAuth: true,
		},
		turnstileSiteKey: typeof data.turnstileSiteKey === 'string' ? data.turnstileSiteKey : '',
	};
}

export async function login(email: string, password: string, turnstileToken?: string): Promise<void> {
	const data = await requestJson<{ ok: boolean; csrfToken?: string }>('/api/admin/auth/login', {
		method: 'POST',
		body: JSON.stringify({ email, password, turnstileToken: turnstileToken || undefined }),
	});
	currentCsrfToken = data.csrfToken ?? null;
}

export async function logout(): Promise<void> {
	await requestJson('/api/admin/auth/logout', { method: 'POST', body: JSON.stringify({}) });
	currentCsrfToken = null;
}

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

export async function listRedirects(): Promise<SlugRedirectEntry[]> {
	const data = await requestJson<{ redirects: SlugRedirectEntry[] }>('/api/admin/redirects');
	return data.redirects;
}

export async function deleteRedirect(id: number): Promise<void> {
	await requestJson(`/api/admin/redirects/${id}`, { method: 'DELETE' });
}

export async function uploadMedia({
	entityType,
	entityId,
	fullBlob,
	smallBlob,
	ogBlob,
	width,
	height,
	smallWidth,
	variants,
}: {
	entityType: 'works' | 'exhibitions';
	entityId: string;
	fullBlob: Blob;
	smallBlob?: Blob;
	ogBlob?: Blob;
	width: number;
	height: number;
	smallWidth?: number;
	variants?: Array<{ width: number; height: number; blob: Blob }>;
}): Promise<ContentImage> {
	const form = new FormData();
	form.set('entityType', entityType);
	form.set('entityId', entityId);
	form.set('width', String(width));
	form.set('height', String(height));
	form.set('full', fullBlob, 'full.webp');
	if (variants && variants.length > 0) {
		form.set(
			'variantMeta',
			JSON.stringify(variants.map((v) => ({ width: v.width, height: v.height }))),
		);
		for (const variant of variants) {
			form.set(`variant_${variant.width}`, variant.blob, `w${variant.width}.webp`);
		}
	} else {
		if (smallWidth) form.set('smallWidth', String(smallWidth));
		if (smallBlob) form.set('small', smallBlob, 'small.webp');
	}
	if (ogBlob) form.set('og', ogBlob, 'og.jpg');

	const data = await requestJson<{ image: ContentImage }>('/api/admin/media/upload', {
		method: 'POST',
		body: form,
	});
	return data.image;
}

export async function cleanupOrphanMedia(): Promise<{ deleted: number; deletedKeys: string[] }> {
	return requestJson<{ deleted: number; deletedKeys: string[] }>('/api/admin/media/cleanup', {
		method: 'POST',
		body: JSON.stringify({}),
	});
}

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

export type SpellcheckMatch = {
	offset: number;
	length: number;
	token: string;
	message: string;
	replacements: string[];
	ruleId: string;
	source: 'local' | 'upstream';
};

export type DictionaryTerm = {
	term: string;
	locale: 'all' | Locale;
	notes: string;
	createdBy: string;
	createdAt: string;
};

export async function checkSpelling(
	text: string,
	locale: Locale,
	signal?: AbortSignal,
): Promise<{ engine: string; matches: SpellcheckMatch[] }> {
	return requestJson<{ engine: string; matches: SpellcheckMatch[] }>('/api/admin/spellcheck', {
		method: 'POST',
		body: JSON.stringify({ text, locale }),
		signal,
	});
}

export async function listDictionary(): Promise<DictionaryTerm[]> {
	const data = await requestJson<{ terms: DictionaryTerm[] }>('/api/admin/dictionary');
	return data.terms;
}

export async function addDictionaryTermApi(
	term: string,
	locale: 'all' | Locale = 'all',
	notes = '',
): Promise<DictionaryTerm> {
	const data = await requestJson<{ entry: DictionaryTerm }>('/api/admin/dictionary', {
		method: 'POST',
		body: JSON.stringify({ term, locale, notes }),
	});
	return data.entry;
}

export async function deleteDictionaryTermApi(term: string): Promise<void> {
	await requestJson(`/api/admin/dictionary/${encodeURIComponent(term)}`, {
		method: 'DELETE',
	});
}
