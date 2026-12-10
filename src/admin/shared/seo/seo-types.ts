export type AuditLocale = 'ca' | 'es' | 'en';
export type SeoSeverity = 'error' | 'warning' | 'hint';

export type SeoIssue = {
	id: string;
	severity: SeoSeverity;
	locale: AuditLocale | 'all';
	code: string;
	message: string;
	fieldKey?: string;
};

export type ParsedHeadSummary = {
	title: string;
	description: string;
	canonical: string;
	noindex: boolean;
	ogTitle: string;
	ogDescription: string;
	ogImage: string;
	alternates: Array<{ hreflang: string; href: string }>;
	structuredData: Record<string, unknown> | null;
	structuredDataValid: boolean;
};

export type SeoImageAuditInput = {
	width?: number;
	height?: number;
	alt: Record<AuditLocale, string>;
	previewUrl?: string;
};

export type SeoPeerEntry = {
	id: string;
	label: string;
	title: string;
	description: string;
};

export type SeoRedirectInput = {
	id?: number;
	entityType: 'work' | 'exhibition';
	entityId: string;
	locale: AuditLocale;
	oldSlug: string;
	newSlug: string;
};

export type SeoLocaleInput = {
	locale: AuditLocale;
	url: string;
	headHtml: string;
	expectedSchemaType: 'VisualArtwork' | 'Product' | 'ExhibitionEvent' | 'WebSite';
	activeSlug?: string;
	rawTitle: string;
	rawDescription: string;
	rawMeta: string;
	peers: SeoPeerEntry[];
};

export type SeoLocaleSummary = {
	locale: AuditLocale;
	url: string;
	fullTitle: string;
	titlePixels: number;
	description: string;
	descPixels: number;
	ogImage: string;
	canonical: string;
	alternates: Array<{ hreflang: string; href: string }>;
	noindex: boolean;
	structuredData: Record<string, unknown> | null;
	issues: SeoIssue[];
};

export type SeoAuditReport = {
	indexable: boolean;
	indexNote: string;
	byLocale: Record<AuditLocale, SeoLocaleSummary>;
	globalIssues: SeoIssue[];
	allIssues: SeoIssue[];
	counts: { error: number; warning: number; hint: number };
};

export const TITLE_WARN_PX = 580;
export const TITLE_ERROR_PX = 640;
export const DESC_MOBILE_HINT_PX = 680;
export const DESC_DESKTOP_WARN_PX = 920;
