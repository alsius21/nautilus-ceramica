import * as v from 'valibot';
import type { ContentLifecycleStatus, FeaturedSlot, ShopStatus, WorkContent } from '@/lib/content';
import { slugifyClient } from '../../lib/slug';
import { finalizePhotosForSave, type EditablePhoto } from '../../shared/media/image-manager';

export const WORK_DRAFT_PLACEHOLDER_SVG =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='1200'%3E%3Crect width='100%25' height='100%25' fill='%23d7d9ce'/%3E%3C/svg%3E";

export const workFormSchema = v.object({
	titleCa: v.pipe(v.string(), v.trim(), v.minLength(1, 'Cal indicar el títol en català.')),
	titleEs: v.string(),
	titleEn: v.string(),
	descCa: v.pipe(v.string(), v.trim(), v.minLength(1, 'Cal indicar la descripció en català.')),
	descEs: v.string(),
	descEn: v.string(),
	metaCa: v.string(),
	metaEs: v.string(),
	metaEn: v.string(),
	slugCa: v.string(),
	slugEs: v.string(),
	slugEn: v.string(),
	made: v.picklist(['hoji', 'llotja']),
	madeAt: v.string(),
	category: v.string(),
	size: v.string(),
	tagsCa: v.string(),
	tagsEs: v.string(),
	tagsEn: v.string(),
	showInGallery: v.boolean(),
	featuredSlot: v.picklist(['', 'primary', 'secondary']),
	shopAvailable: v.boolean(),
	shopStatus: v.picklist(['available', 'reserved', 'sold', 'made_to_order', 'inquiry']),
	price: v.pipe(
		v.string(),
		v.trim(),
		v.check(
			(s) => s === '' || (/^\d+$/.test(s) && Number(s) >= 0),
			'El preu ha de ser un enter positiu.',
		),
	),
	dimensions: v.string(),
});

export type WorkFormValues = v.InferOutput<typeof workFormSchema>;

export function workToFormValues(work?: WorkContent): WorkFormValues {
	return {
		titleCa: work?.title.ca ?? '',
		titleEs: work?.title.es ?? '',
		titleEn: work?.title.en ?? '',
		descCa: work?.description.ca ?? '',
		descEs: work?.description.es ?? '',
		descEn: work?.description.en ?? '',
		metaCa: work?.meta.ca ?? '',
		metaEs: work?.meta.es ?? '',
		metaEn: work?.meta.en ?? '',
		slugCa: work?.slugs.ca ?? '',
		slugEs: work?.slugs.es ?? '',
		slugEn: work?.slugs.en ?? '',
		made: work?.made ?? 'hoji',
		madeAt: work?.madeAt ?? '',
		category: work?.category ?? '',
		size: work?.size ?? '',
		tagsCa: work?.tags?.ca ?? '',
		tagsEs: work?.tags?.es ?? '',
		tagsEn: work?.tags?.en ?? '',
		showInGallery: work?.showInGallery ?? true,
		featuredSlot: work?.featuredSlot ?? '',
		shopAvailable: work?.shop.available ?? false,
		shopStatus: work?.shop.status ?? 'inquiry',
		price: work?.shop.price !== undefined ? String(work.shop.price) : '',
		dimensions: work?.shop.dimensions ?? '',
	};
}

export function buildWorkDraftPreview({
	values,
	photos,
	work,
}: {
	values: WorkFormValues;
	photos: EditablePhoto[];
	work?: WorkContent;
}): { draftWork: WorkContent; blobUrlMap: Record<string, string> } {
	const titleCa = values.titleCa ?? '';
	const titleEs = values.titleEs ?? '';
	const titleEn = values.titleEn ?? '';
	const descCa = values.descCa ?? '';
	const descEs = values.descEs ?? '';
	const descEn = values.descEn ?? '';
	const metaCa = values.metaCa ?? '';
	const metaEs = values.metaEs ?? '';
	const metaEn = values.metaEn ?? '';
	const slugCa = values.slugCa ?? '';
	const slugEs = values.slugEs ?? '';
	const slugEn = values.slugEn ?? '';
	const price = values.price ?? '';

	const fallbackCa = titleCa.trim() || 'Nova peça';
	const resolvedId = work?.id ?? (slugifyClient(slugCa || fallbackCa) || 'nova-peca');
	const resolvedSlugCa = slugifyClient(slugCa || fallbackCa) || resolvedId;
	const blobs: Record<string, string> = {};

	const draftImages =
		photos.length > 0
			? photos.map((p, idx) => {
					const file = p.existing?.file ?? `works/${resolvedId}/draft-${idx}`;
					if (!p.existing || p.variants) {
						blobs[file] = p.previewUrl;
					}
					return {
						file,
						width: p.variants?.width ?? p.existing?.width ?? 1200,
						height: p.variants?.height ?? p.existing?.height ?? 1200,
						smallWidth: p.variants?.smallWidth ?? p.existing?.smallWidth,
						source: p.variants ? undefined : p.existing?.source,
						r2Key: p.variants ? undefined : p.existing?.r2Key,
						smallR2Key: p.variants ? undefined : p.existing?.smallR2Key,
						ogR2Key: p.variants ? undefined : p.existing?.ogR2Key,
						variants: p.variants ? undefined : p.existing?.variants,
						alt: {
							ca: p.alt.ca.trim() || fallbackCa,
							es: p.alt.es.trim() || titleEs.trim() || fallbackCa,
							en: p.alt.en.trim() || titleEn.trim() || fallbackCa,
						},
					};
				})
			: [
					(() => {
						const file = `works/${resolvedId}/draft-0`;
						blobs[file] = WORK_DRAFT_PLACEHOLDER_SVG;
						return { file, width: 1200, height: 1200, alt: { ca: fallbackCa, es: fallbackCa, en: fallbackCa } };
					})(),
				];

	const parsedPrice = price.trim() !== '' ? Number(price.trim()) : undefined;

	const draftWork: WorkContent = {
		id: resolvedId,
		status: work?.status ?? 'published',
		showInGallery: values.showInGallery,
		featuredSlot: (values.featuredSlot || undefined) as FeaturedSlot | undefined,
		slugs: {
			ca: resolvedSlugCa,
			es: slugifyClient(slugEs) || resolvedSlugCa,
			en: slugifyClient(slugEn) || resolvedSlugCa,
		},
		title: {
			ca: titleCa.trim() || fallbackCa,
			es: titleEs.trim() || titleCa.trim() || fallbackCa,
			en: titleEn.trim() || titleCa.trim() || fallbackCa,
		},
		description: {
			ca: descCa.trim() || fallbackCa,
			es: descEs.trim() || descCa.trim() || fallbackCa,
			en: descEn.trim() || descCa.trim() || fallbackCa,
		},
		meta: {
			ca: metaCa.trim() || descCa.trim().slice(0, 158),
			es: metaEs.trim() || (descEs.trim() || descCa.trim()).slice(0, 158),
			en: metaEn.trim() || (descEn.trim() || descCa.trim()).slice(0, 158),
		},
		made: values.made,
		madeAt: values.madeAt.trim() || undefined,
		category: (values.category || undefined) as WorkContent['category'],
		size: (values.size || undefined) as WorkContent['size'],
		images: draftImages,
		shop: {
			available: values.shopAvailable,
			status: values.shopStatus as ShopStatus,
			price: parsedPrice !== undefined && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
			dimensions: values.dimensions.trim() || undefined,
		},
	};

	return { draftWork, blobUrlMap: blobs };
}

export async function buildWorkPayload({
	values,
	photos,
	work,
	targetStatus,
}: {
	values: WorkFormValues;
	photos: EditablePhoto[];
	work?: WorkContent;
	targetStatus: ContentLifecycleStatus;
}): Promise<Partial<WorkContent>> {
	const resolvedId = work?.id ?? (slugifyClient(values.slugCa || values.titleCa) || 'peca');
	const fallbackTitle = {
		ca: values.titleCa.trim(),
		es: values.titleEs.trim() || values.titleCa.trim(),
		en: values.titleEn.trim() || values.titleCa.trim(),
	};
	const images = await finalizePhotosForSave({
		photos,
		entityType: 'works',
		entityId: resolvedId,
		fallbackTitle,
	});

	return {
		...(work ? { id: work.id } : { id: resolvedId }),
		status: targetStatus,
		showInGallery: values.showInGallery,
		featuredSlot: (values.featuredSlot || undefined) as FeaturedSlot | undefined,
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
		slugs: {
			ca: slugifyClient(values.slugCa || values.titleCa),
			es: slugifyClient(values.slugEs || values.slugCa || values.titleCa),
			en: slugifyClient(values.slugEn || values.slugCa || values.titleCa),
		},
		made: values.made,
		madeAt: values.madeAt.trim() || undefined,
		category: (values.category || undefined) as WorkContent['category'],
		size: (values.size || undefined) as WorkContent['size'],
		tags: values.tagsCa.trim()
			? {
					ca: values.tagsCa.trim(),
					es: values.tagsEs.trim() || values.tagsCa.trim(),
					en: values.tagsEn.trim() || values.tagsCa.trim(),
				}
			: undefined,
		images,
		shop: {
			available: values.shopAvailable,
			status: values.shopStatus as ShopStatus,
			price: values.price.trim() !== '' ? Number(values.price.trim()) : undefined,
			dimensions: values.dimensions.trim() || undefined,
		},
	};
}
