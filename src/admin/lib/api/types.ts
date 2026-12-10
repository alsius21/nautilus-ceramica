import type {
	AboutContent,
	CookiesContent,
	ExhibitionContent,
	HomeContent,
	LegalContent,
	StudioSettings,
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

export type { ExhibitionContent };
