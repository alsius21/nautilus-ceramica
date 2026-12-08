import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getHome, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { classifyImageAspect, StudioImage } from '../../components/studio-image';
import { useArchiveHeading } from '../../components/use-archive-heading';
import { localeUrl } from '../../routes';

export function Exhibitions({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const copy = getHome(locale, snapshot);
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-archive">
			<StudioHeader locale={locale} section="exhibitions" languageTarget={(code) => localeUrl(code, `/${t(code, 'exhibitions.path')}`)} />
			<section className="studio-archive-content studio-exhibitions" aria-labelledby="exhibitions-title">
				<header className="studio-archive-intro">
					<p className="studio-kicker">{copy.exhibitionsEyebrow}</p>
					<h1 id="exhibitions-title" ref={heading} tabIndex={-1}>{copy.exhibitionsTitle}</h1>
					<p>{copy.exhibitionsDescription}</p>
				</header>
				{snapshot.exhibitions.length === 0 ? (
					<p className="studio-empty">{t(locale, 'exhibitions.empty')}</p>
				) : (
					snapshot.exhibitions.map((exhibition, index) => {
						const detail = localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${exhibition.slug}`);
						const [cover, ...otherImages] = exhibition.images;
						const coverShape = cover ? classifyImageAspect(cover) : undefined;
						return (
							<article className="studio-exhibit" key={exhibition.slug}>
								<div className="studio-exhibit-copy">
									<p className="studio-kicker">
										{exhibition.url ? <a href={exhibition.url} target="_blank" rel="noopener noreferrer">{exhibition.venue[locale]}</a> : exhibition.venue[locale]}
									</p>
									<h2><Link to={detail}>{exhibition.title[locale]} <span aria-hidden="true">↗</span></Link></h2>
									<p>{exhibition.description[locale]}</p>
								</div>
								{(cover || otherImages.length > 0) && (
									<div className="studio-exhibit-photos">
										{cover && (
											<Link to={detail} className="studio-exhibit-cover">
												<StudioImage
													image={cover}
													locale={locale}
													priority={index === 0}
													dataAspect={coverShape?.aspect}
													dataExtreme={coverShape?.extreme}
													sizes="(max-width: 760px) 89vw, (max-width: 1600px) 54vw, 860px"
												/>
											</Link>
										)}
										{otherImages.length > 0 && (
											<div className="studio-exhibit-thumbs" data-count={otherImages.length === 1 ? '1' : undefined}>
												{otherImages.map((image) => (
													<Link to={detail} key={image.r2Key ?? image.file}>
														<StudioImage image={image} locale={locale} sizes="(max-width: 760px) 42vw, 240px" />
													</Link>
												))}
											</div>
										)}
									</div>
								)}
							</article>
						);
					})
				)}
			</section>
			<Footer locale={locale} studio />
		</main>
	);
}
