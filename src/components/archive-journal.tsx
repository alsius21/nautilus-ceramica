import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import type { ContentImage, Work } from '@/lib/content';
import { localeUrl } from '../routes';
import { Footer } from './footer';
import { MorePiecePhotos, PiecePhotos } from './piece-photos';
import { StudioHeader } from './studio-header';
import { classifyImageAspect, StudioImage } from './studio-image';
import { useArchiveHeading } from './use-archive-heading';

export function ArchiveJournal({ locale, section, languageTarget, title, description, context, images, category, children, backActions }: {
	locale: Locale;
	section: 'gallery' | 'exhibitions';
	languageTarget: (code: Locale) => string;
	title: string;
	description: string;
	context: string;
	images: ContentImage[];
	category?: Work['category'];
	children?: React.ReactNode;
	backActions?: React.ReactNode;
}) {
	const isExhibition = section === 'exhibitions';
	const heading = useArchiveHeading();
	const [front, secondary, ...remaining] = images;
	return (
		<main className="studio-page studio-archive">
			<StudioHeader locale={locale} section={section} detail languageTarget={languageTarget} />
			<div className="studio-back">
				<Link to={localeUrl(locale, `/${t(locale, isExhibition ? 'exhibitions.path' : 'gallery.path')}`)}>
					<span aria-hidden="true">←</span> {t(locale, isExhibition ? 'nav.exhibitions' : 'studio.work')}
				</Link>
				{backActions}
			</div>
			<article className={isExhibition ? 'studio-archive-content studio-archive-journal studio-archive-event' : 'studio-piece'} data-category={category}>
				<header className={isExhibition ? 'studio-archive-intro' : 'studio-archive-intro studio-piece-intro'}>
					<p className="studio-kicker">{context}</p>
					<h1 ref={heading} tabIndex={-1}>{title}</h1>
					<p>{description}</p>
					{children}
				</header>
				{!isExhibition ? (
					<PiecePhotos locale={locale} front={front} secondary={secondary} category={category} />
				) : images.length > 0 ? (
					<div className="studio-archive-photos">
						{images.map((image, index) => {
							const { aspect, extreme, ratio } = classifyImageAspect(image);
							const portraitWidth = ratio !== undefined && ratio >= 0.6 && ratio < 1
								? `${Math.round(92 * ratio)}svh`
								: extreme === 'tall'
									? '54svh'
									: undefined;
							return (
								<figure key={image.r2Key ?? image.file} style={portraitWidth ? { maxWidth: portraitWidth } : undefined}>
									<StudioImage
										image={image}
										locale={locale}
										priority={index === 0}
										dataAspect={aspect}
										dataExtreme={extreme}
										sizes="(max-width: 760px) 89vw, (max-width: 1600px) 53vw, 840px"
									/>
								</figure>
							);
						})}
					</div>
				) : null}
			</article>
			{!isExhibition && <MorePiecePhotos locale={locale} images={remaining} />}
			<Footer locale={locale} studio />
		</main>
	);
}
