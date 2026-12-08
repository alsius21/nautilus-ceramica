import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getHome, getSlug, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { StudioImage } from '../../components/studio-image';
import { useArchiveHeading } from '../../components/use-archive-heading';
import { localeUrl } from '../../routes';

export function Gallery({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const copy = getHome(locale, snapshot);
	const pieces = snapshot.works.filter((work) => work.showInGallery !== false && work.images.length > 0);
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-archive">
			<StudioHeader locale={locale} section="gallery" languageTarget={(code) => localeUrl(code, `/${t(code, 'gallery.path')}`)} />
			<section className="studio-archive-content" aria-labelledby="gallery-title">
				<header className="studio-archive-intro">
					<h1 id="gallery-title" ref={heading} tabIndex={-1}>{copy.galleryTitle}</h1>
					<p>{copy.galleryDescription}</p>
				</header>
				{pieces.length === 0 ? (
					<p className="studio-empty">{t(locale, 'gallery.empty')}</p>
				) : (
					<ul className="studio-art-grid">
						{pieces.map((work, index) => {
							const image = work.images[0];
							if (!image) return null;
							const title = work.title[locale];
							const titleId = `gallery-piece-${work.id}`;
							return (
								<li className="studio-art-card" key={work.id} data-category={work.category}>
									<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`)} aria-labelledby={titleId}>
										<StudioImage
											image={image}
											locale={locale}
											priority={index === 0}
											sizes="(max-width: 700px) 78vw, (max-width: 1600px) 29vw, 460px"
										/>
										<h2 id={titleId}>{title}</h2>
									</Link>
								</li>
							);
						})}
					</ul>
				)}
			</section>
			<Footer locale={locale} studio />
		</main>
	);
}
