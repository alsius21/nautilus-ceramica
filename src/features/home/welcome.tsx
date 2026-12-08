import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getHome, getSlug, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { StudioImage } from '../../components/studio-image';
import { localeUrl } from '../../routes';

export function Welcome({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const copy = getHome(locale, snapshot);
	const primary = snapshot.works.find((work) => work.featuredSlot === 'primary') ?? snapshot.works[0];
	const secondary =
		snapshot.works.find((work) => work.featuredSlot === 'secondary' && work.id !== primary?.id) ??
		snapshot.works.find((work) => work.id !== primary?.id);
	const primaryImage = primary?.images[0];
	const secondaryImage = secondary?.images[0];
	const galleryHref = localeUrl(locale, `/${t(locale, 'gallery.path')}`);
	const titleLines = copy.title.split('\n');

	return (
		<main className="studio-page studio-home">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, '/')} />
			<section className="studio-hero" aria-labelledby="studio-title">
				<div className="studio-intro">
					<p className="studio-kicker">{copy.eyebrow}</p>
					<h1 id="studio-title">
						{titleLines.map((line, index) => (
							<React.Fragment key={index}>{index > 0 && <br />}{line}</React.Fragment>
						))}
					</h1>
					<p>{copy.description}</p>
					<Link className="studio-explore" to={galleryHref}>{copy.exploreCta} <span aria-hidden="true">↗</span></Link>
				</div>
				<div className="studio-featured">
					{primary && primaryImage && (
						<Link className="studio-plate" to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(primary, locale)}`)}>
							<StudioImage image={primaryImage} locale={locale} sizes="(max-width: 760px) 80vw, (max-width: 1600px) 43vw, 688px" priority />
						</Link>
					)}
					{secondary && secondaryImage && (
						<Link className="studio-chess" to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(secondary, locale)}`)}>
							<StudioImage image={secondaryImage} locale={locale} sizes="(max-width: 760px) 35vw, 280px" />
						</Link>
					)}
				</div>
			</section>
			<Footer locale={locale} studio />
		</main>
	);
}
