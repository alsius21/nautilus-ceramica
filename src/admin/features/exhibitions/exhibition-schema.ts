import * as v from 'valibot';
import type { ContentLifecycleStatus, ExhibitionContent } from '@/lib/content';
import { slugifyClient } from '../../lib/slug';
import { finalizePhotosForSave, type EditablePhoto } from '../../shared/media/image-manager';

export const EXHIBITION_DRAFT_PLACEHOLDER_SVG =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'%3E%3Crect width='100%25' height='100%25' fill='%23d7d9ce'/%3E%3C/svg%3E";

function isValidOptionalHttpUrl(raw: string): boolean {
	const trimmed = raw.trim();
	if (!trimmed) return true;
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

export const exhibitionFormSchema = v.object({
	slug: v.string(),
	url: v.pipe(
		v.string(),
		v.check(isValidOptionalHttpUrl, 'L’enllaç extern ha de ser una URL http:// o https:// vàlida.'),
	),
	venueCa: v.pipe(v.string(), v.trim(), v.minLength(1, 'Cal indicar el lloc en català.')),
	venueEs: v.string(),
	venueEn: v.string(),
	titleCa: v.pipe(v.string(), v.trim(), v.minLength(1, 'Cal indicar el títol en català.')),
	titleEs: v.string(),
	titleEn: v.string(),
	descCa: v.pipe(v.string(), v.trim(), v.minLength(1, 'Cal indicar la descripció en català.')),
	descEs: v.string(),
	descEn: v.string(),
	metaCa: v.string(),
	metaEs: v.string(),
	metaEn: v.string(),
});

export type ExhibitionFormValues = v.InferOutput<typeof exhibitionFormSchema>;

export function exhibitionToFormValues(exhibition?: ExhibitionContent): ExhibitionFormValues {
	return {
		slug: exhibition?.slug ?? '',
		url: exhibition?.url ?? '',
		venueCa: exhibition?.venue.ca ?? '',
		venueEs: exhibition?.venue.es ?? '',
		venueEn: exhibition?.venue.en ?? '',
		titleCa: exhibition?.title.ca ?? '',
		titleEs: exhibition?.title.es ?? '',
		titleEn: exhibition?.title.en ?? '',
		descCa: exhibition?.description.ca ?? '',
		descEs: exhibition?.description.es ?? '',
		descEn: exhibition?.description.en ?? '',
		metaCa: exhibition?.meta.ca ?? '',
		metaEs: exhibition?.meta.es ?? '',
		metaEn: exhibition?.meta.en ?? '',
	};
}

export function buildExhibitionDraftPreview({
	values,
	photos,
	exhibition,
}: {
	values: ExhibitionFormValues;
	photos: EditablePhoto[];
	exhibition?: ExhibitionContent;
}): { draftEx: ExhibitionContent; blobUrlMap: Record<string, string> } {
	const slug = values.slug ?? '';
	const url = values.url ?? '';
	const venueCa = values.venueCa ?? '';
	const venueEs = values.venueEs ?? '';
	const venueEn = values.venueEn ?? '';
	const titleCa = values.titleCa ?? '';
	const titleEs = values.titleEs ?? '';
	const titleEn = values.titleEn ?? '';
	const descCa = values.descCa ?? '';
	const descEs = values.descEs ?? '';
	const descEn = values.descEn ?? '';
	const metaCa = values.metaCa ?? '';
	const metaEs = values.metaEs ?? '';
	const metaEn = values.metaEn ?? '';

	const fallbackTitle = titleCa.trim() || 'Nova exposició';
	const resolvedSlug = exhibition?.slug ?? (slugifyClient(slug || fallbackTitle) || 'nova-exposicio');
	const blobs: Record<string, string> = {};
	const draftImages =
		photos.length > 0
			? photos.map((p, idx) => {
					const file = p.existing?.file ?? `exhibitions/${resolvedSlug}-${idx}`;
					if (!p.existing || p.variants) {
						blobs[file] = p.previewUrl;
					}
					return {
						file,
						width: p.variants?.width ?? p.existing?.width ?? 1200,
						height: p.variants?.height ?? p.existing?.height ?? 800,
						smallWidth: p.variants?.smallWidth ?? p.existing?.smallWidth,
						source: p.variants ? undefined : p.existing?.source,
						r2Key: p.variants ? undefined : p.existing?.r2Key,
						smallR2Key: p.variants ? undefined : p.existing?.smallR2Key,
						ogR2Key: p.variants ? undefined : p.existing?.ogR2Key,
						variants: p.variants ? undefined : p.existing?.variants,
						alt: {
							ca: p.alt.ca.trim() || fallbackTitle,
							es: p.alt.es.trim() || titleEs.trim() || fallbackTitle,
							en: p.alt.en.trim() || titleEn.trim() || fallbackTitle,
						},
					};
				})
			: [
					(() => {
						const file = `exhibitions/${resolvedSlug}-0`;
						blobs[file] = EXHIBITION_DRAFT_PLACEHOLDER_SVG;
						return { file, width: 1200, height: 800, alt: { ca: fallbackTitle, es: fallbackTitle, en: fallbackTitle } };
					})(),
				];

	const draftEx: ExhibitionContent = {
		slug: resolvedSlug,
		status: exhibition?.status ?? 'published',
		url: url.trim() || undefined,
		venue: {
			ca: venueCa.trim() || 'Barcelona',
			es: venueEs.trim() || venueCa.trim() || 'Barcelona',
			en: venueEn.trim() || venueCa.trim() || 'Barcelona',
		},
		title: {
			ca: fallbackTitle,
			es: titleEs.trim() || fallbackTitle,
			en: titleEn.trim() || fallbackTitle,
		},
		description: {
			ca: descCa.trim() || fallbackTitle,
			es: descEs.trim() || descCa.trim() || fallbackTitle,
			en: descEn.trim() || descCa.trim() || fallbackTitle,
		},
		meta: {
			ca: metaCa.trim() || descCa.trim().slice(0, 158),
			es: metaEs.trim() || (descEs.trim() || descCa.trim()).slice(0, 158),
			en: metaEn.trim() || (descEn.trim() || descCa.trim()).slice(0, 158),
		},
		images: draftImages,
	};

	return { draftEx, blobUrlMap: blobs };
}

export async function buildExhibitionPayload({
	values,
	photos,
	exhibition,
	status,
}: {
	values: ExhibitionFormValues;
	photos: EditablePhoto[];
	exhibition?: ExhibitionContent;
	status: ContentLifecycleStatus;
}): Promise<Partial<ExhibitionContent>> {
	const resolvedSlug = exhibition?.slug ?? (slugifyClient(values.slug || values.titleCa) || 'exposicio');
	const fallbackTitle = {
		ca: values.titleCa.trim(),
		es: values.titleEs.trim() || values.titleCa.trim(),
		en: values.titleEn.trim() || values.titleCa.trim(),
	};
	const images = await finalizePhotosForSave({
		photos,
		entityType: 'exhibitions',
		entityId: resolvedSlug,
		fallbackTitle,
	});

	return {
		slug: resolvedSlug,
		status,
		url: values.url.trim() || undefined,
		venue: {
			ca: values.venueCa.trim(),
			es: values.venueEs.trim() || values.venueCa.trim(),
			en: values.venueEn.trim() || values.venueCa.trim(),
		},
		title: fallbackTitle,
		description: {
			ca: values.descCa.trim(),
			es: values.descEs.trim() || values.descCa.trim(),
			en: values.descEn.trim() || values.descCa.trim(),
		},
		meta:
			values.metaCa.trim() || values.metaEs.trim() || values.metaEn.trim()
				? {
						ca: values.metaCa.trim(),
						es: values.metaEs.trim(),
						en: values.metaEn.trim(),
					}
				: undefined,
		images,
	};
}
