import React, { useEffect, useRef, useState } from 'react';
import { t, type Locale } from '@/i18n';
import { imageSrcSet, imageUrl, useImageUrlResolver, type ContentImage, type Work } from '@/lib/content';
import { BASE } from '../routes';

export type ImageAspect = 'wide' | 'square' | 'portrait';
export type ImageExtreme = 'tall' | 'wide';

export function classifyImageAspect(image: ContentImage, category?: Work['category']): {
	aspect: ImageAspect;
	extreme?: ImageExtreme;
	ratio?: number;
} {
	const ratio = image.width && image.height ? image.width / image.height : undefined;
	const wide = Boolean(ratio !== undefined && ratio > 1);
	const square = ratio === 1 || ['bowl', 'cup', 'juicer', 'plate'].includes(category ?? '');
	const aspect: ImageAspect = wide ? 'wide' : square ? 'square' : 'portrait';
	const extreme: ImageExtreme | undefined =
		ratio !== undefined && ratio < 0.6 ? 'tall' : ratio !== undefined && ratio > 2.2 ? 'wide' : undefined;
	return { aspect, extreme, ratio };
}

export function StudioImage({ image, alt, sizes, priority = false, locale, className, dataAspect, dataExtreme }: {
	image: ContentImage;
	alt?: string;
	sizes: string;
	priority?: boolean;
	locale: Locale;
	className?: string;
	dataAspect?: ImageAspect;
	dataExtreme?: ImageExtreme;
}) {
	const [pending, setPending] = useState(false);
	const imageRef = useRef<HTMLImageElement>(null);
	const resolver = useImageUrlResolver();
	const src = imageUrl(image, BASE, resolver);
	const srcSet = imageSrcSet(image, BASE, resolver);
	const resolvedAlt = alt ?? image.alt?.[locale] ?? '';

	useEffect(() => {
		if (!priority || imageRef.current?.complete) return;
		const timer = window.setTimeout(() => setPending(!imageRef.current?.complete), 400);
		return () => window.clearTimeout(timer);
	}, [src, priority]);

	return (
		<div className={className ? `studio-image ${className}` : 'studio-image'} data-aspect={dataAspect} data-extreme={dataExtreme}>
			<img
				ref={imageRef}
				src={src}
				srcSet={srcSet}
				sizes={srcSet ? sizes : undefined}
				width={image.width}
				height={image.height}
				alt={resolvedAlt}
				loading={priority ? 'eager' : 'lazy'}
				fetchPriority={priority ? 'high' : undefined}
				onLoad={() => setPending(false)}
				onError={() => setPending(false)}
			/>
			{pending && (
				<span className="studio-loader" role="status">
					<img src={`${BASE}/nautilus-loader.svg`} alt="" width="64" height="64" />
					{t(locale, 'studio.loading')}
				</span>
			)}
		</div>
	);
}
