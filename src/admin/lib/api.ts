import type {
	ContentImage,
	ContentLifecycleStatus,
	ExhibitionContent,
	WorkContent,
} from '@/lib/content';
import type { Locale } from '@/i18n';
import type {
	AdminPageKey,
	AdminSessionState,
	DictionaryTerm,
	EditorialPagesMap,
	InquiryRecord,
	RevisionEntry,
	SlugRedirectEntry,
	SpellcheckMatch,
} from './api-types';

export type * from './api-types';

let currentCsrfToken: string | null = null;
let currentPublicSiteOrigin = 'https://nautilusceramica.com';

export function getPublicSiteOrigin(): string {
	return currentPublicSiteOrigin;
}

export function previewImageSrc(image: ContentImage): string {
	return image.source === 'r2' && image.r2Key
		? `/api/admin/media/${image.r2Key}`
		: `${currentPublicSiteOrigin}/images/${image.file}.webp`;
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
	const res = await fetch(url, { ...init, headers, credentials: 'same-origin' });
	const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
	if (!res.ok) {
		const err = new Error(typeof data?.error === 'string' && data.error ? data.error : `Error HTTP ${res.status}`) as Error & { status?: number };
		err.status = res.status;
		throw err;
	}
	return data as T;
}

const jsonReq = <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown, signal?: AbortSignal) =>
	requestJson<T>(url, {
		method,
		signal,
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});

const post = <T>(url: string, body: unknown = {}, signal?: AbortSignal) => jsonReq<T>('POST', url, body, signal);
const put = <T>(url: string, body: unknown) => jsonReq<T>('PUT', url, body);
const patch = <T>(url: string, body: unknown) => jsonReq<T>('PATCH', url, body);
const del = <T = void>(url: string) => jsonReq<T>('DELETE', url);
const enc = encodeURIComponent;

export async function getSession(): Promise<AdminSessionState> {
	const res = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
	const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
	if (res.status === 503) {
		currentCsrfToken = null;
		return { configured: false, error: String(data.error ?? 'admin_auth_not_configured') };
	}
	if (!res.ok) throw new Error(String(data.error ?? `Error HTTP ${res.status}`));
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
		methods: (data.methods as { cfAccess: boolean; passwordAuth: boolean }) ?? { cfAccess: false, passwordAuth: true },
		turnstileSiteKey: typeof data.turnstileSiteKey === 'string' ? data.turnstileSiteKey : '',
	};
}

export async function login(email: string, password: string, turnstileToken?: string): Promise<void> {
	const data = await post<{ ok: boolean; csrfToken?: string }>('/api/admin/auth/login', {
		email,
		password,
		turnstileToken: turnstileToken || undefined,
	});
	currentCsrfToken = data.csrfToken ?? null;
}

export async function logout(): Promise<void> {
	await post('/api/admin/auth/logout');
	currentCsrfToken = null;
}

export const listWorks = async (status?: ContentLifecycleStatus) =>
	(await requestJson<{ works: WorkContent[] }>(`/api/admin/works${status ? `?status=${enc(status)}` : ''}`)).works;

export const createWork = async (payload: Partial<WorkContent>) =>
	(await post<{ work: WorkContent }>('/api/admin/works', payload)).work;

export const updateWork = async (id: string, payload: Partial<WorkContent>) =>
	(await put<{ work: WorkContent }>(`/api/admin/works/${enc(id)}`, payload)).work;

export const setWorkStatus = async (id: string, status: ContentLifecycleStatus) =>
	(await patch<{ work: WorkContent }>(`/api/admin/works/${enc(id)}/status`, { status })).work;

export const patchWorkShop = async (id: string, body: Partial<WorkContent['shop']>) =>
	(await patch<{ work: WorkContent }>(`/api/admin/works/${enc(id)}/shop`, body)).work;

export const reorderWorks = async (orderedIds: string[]) =>
	(await post<{ works: WorkContent[] }>('/api/admin/works/reorder', { orderedIds })).works;

export const listRedirects = async () =>
	(await requestJson<{ redirects: SlugRedirectEntry[] }>('/api/admin/redirects')).redirects;

export const deleteRedirect = (id: number) => del(`/api/admin/redirects/${id}`);

export const listExhibitions = async (status?: ContentLifecycleStatus) =>
	(await requestJson<{ exhibitions: ExhibitionContent[] }>(`/api/admin/exhibitions${status ? `?status=${enc(status)}` : ''}`)).exhibitions;

export const createExhibition = async (payload: Partial<ExhibitionContent>) =>
	(await post<{ exhibition: ExhibitionContent }>('/api/admin/exhibitions', payload)).exhibition;

export const updateExhibition = async (slug: string, payload: Partial<ExhibitionContent>) =>
	(await put<{ exhibition: ExhibitionContent }>(`/api/admin/exhibitions/${enc(slug)}`, payload)).exhibition;

export const setExhibitionStatus = async (slug: string, status: ContentLifecycleStatus) =>
	(await patch<{ exhibition: ExhibitionContent }>(`/api/admin/exhibitions/${enc(slug)}/status`, { status })).exhibition;

export const reorderExhibitions = async (orderedSlugs: string[]) =>
	(await post<{ exhibitions: ExhibitionContent[] }>('/api/admin/exhibitions/reorder', { orderedSlugs })).exhibitions;

export const listPages = async () => (await requestJson<{ pages: EditorialPagesMap }>('/api/admin/pages')).pages;
export const savePage = (pageKey: AdminPageKey, content: unknown) => put<void>(`/api/admin/pages/${enc(pageKey)}`, { content });
export const savePageDraft = async (pageKey: AdminPageKey, content: unknown) =>
	(await put<{ page: { pageKey: AdminPageKey; draft: unknown; draftUpdatedAt: string } }>(`/api/admin/pages/${enc(pageKey)}/draft`, { content })).page;
export const discardPageDraft = (pageKey: AdminPageKey) => del(`/api/admin/pages/${enc(pageKey)}/draft`);

export const listRevisions = async (entityType: 'work' | 'exhibition' | 'page', entityId: string) =>
	(await requestJson<{ revisions: RevisionEntry[] }>(`/api/admin/${entityType === 'page' ? 'pages' : `${entityType}s`}/${enc(entityId)}/revisions`)).revisions;

export const revertRevision = (revisionId: number) => post<void>(`/api/admin/revisions/${revisionId}/revert`);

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
		form.set('variantMeta', JSON.stringify(variants.map((v) => ({ width: v.width, height: v.height }))));
		for (const variant of variants) form.set(`variant_${variant.width}`, variant.blob, `w${variant.width}.webp`);
	} else {
		if (smallWidth) form.set('smallWidth', String(smallWidth));
		if (smallBlob) form.set('small', smallBlob, 'small.webp');
	}
	if (ogBlob) form.set('og', ogBlob, 'og.jpg');
	return (await requestJson<{ image: ContentImage }>('/api/admin/media/upload', { method: 'POST', body: form })).image;
}

export async function listInquiries(filters: { workflowStatus?: string; emailStatus?: string } = {}) {
	const params = new URLSearchParams();
	if (filters.workflowStatus) params.set('workflowStatus', filters.workflowStatus);
	if (filters.emailStatus) params.set('emailStatus', filters.emailStatus);
	const qs = params.toString() ? `?${params.toString()}` : '';
	return (await requestJson<{ inquiries: InquiryRecord[] }>(`/api/admin/inquiries${qs}`)).inquiries;
}

export const getInquiry = async (id: string) =>
	(await requestJson<{ inquiry: InquiryRecord }>(`/api/admin/inquiries/${enc(id)}`)).inquiry;

export const updateInquiry = async (id: string, body: { workflowStatus?: InquiryRecord['workflowStatus']; adminNotes?: string }) =>
	(await patch<{ inquiry: InquiryRecord }>(`/api/admin/inquiries/${enc(id)}`, body)).inquiry;

export const retryInquiryEmail = (id: string) =>
	post<{ ok: boolean; inquiry: InquiryRecord; error?: string }>(`/api/admin/inquiries/${enc(id)}/retry-email`);

export const eraseInquiryPii = async (id: string) =>
	(await post<{ inquiry: InquiryRecord }>(`/api/admin/inquiries/${enc(id)}/erase`)).inquiry;

export const purgeExpiredInquiries = () => post<{ purged: number }>('/api/admin/inquiries/purge-expired');

export const checkSpelling = (text: string, locale: Locale, signal?: AbortSignal) =>
	post<{ engine: string; matches: SpellcheckMatch[] }>('/api/admin/spellcheck', { text, locale }, signal);

export const listDictionary = async () =>
	(await requestJson<{ terms: DictionaryTerm[] }>('/api/admin/dictionary')).terms;

export const addDictionaryTermApi = async (term: string, locale: 'all' | Locale = 'all', notes = '') =>
	(await post<{ entry: DictionaryTerm }>('/api/admin/dictionary', { term, locale, notes })).entry;

export const deleteDictionaryTermApi = (term: string) => del(`/api/admin/dictionary/${enc(term)}`);
