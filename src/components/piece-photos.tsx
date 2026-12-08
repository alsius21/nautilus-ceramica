import React from 'react';
import type { Locale } from '@/i18n';
import type { ContentImage, Work } from '@/lib/content';
import { classifyImageAspect, StudioImage } from './studio-image';

export function PiecePhotos({ locale, front, secondary, caption, category }: {
	locale: Locale;
	front?: ContentImage;
	secondary?: ContentImage;
	caption?: string;
	category?: Work['category'];
}) {
	if (!front) return null;
	const { aspect, extreme } = classifyImageAspect(front, category);

	return (
		<div className="studio-piece-photos" data-aspect={aspect} data-extreme={extreme} data-layout={secondary ? 'pair' : 'single'}>
			<figure className="studio-front">
				<StudioImage
					image={front}
					locale={locale}
					sizes={secondary ? '(max-width: 760px) 68vw, (max-width: 1600px) 33vw, 525px' : '(max-width: 760px) 75vw, (max-width: 1600px) 43vw, 690px'}
					priority
				/>
			</figure>
			{secondary && (
				<figure className="studio-side">
					<StudioImage image={secondary} locale={locale} sizes="(max-width: 760px) 30vw, 270px" />
					{caption && <figcaption>{caption}</figcaption>}
				</figure>
			)}
		</div>
	);
}

export function MorePiecePhotos({ locale, images }: { locale: Locale; images: ContentImage[] }) {
	if (!images.length) return null;
	return (
		<div className="studio-more-photos" data-count={images.length === 1 ? '1' : undefined}>
			{images.map((image) => (
				<figure key={image.r2Key ?? image.file}>
					<StudioImage image={image} locale={locale} sizes="(max-width: 760px) 44vw, 256px" />
				</figure>
			))}
		</div>
	);
}
