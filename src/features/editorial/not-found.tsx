import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { localeUrl } from '../../routes';

export function NotFound({ locale }: { locale: Locale }) {
	const title = t(locale, 'notfound.title');
	return (
		<main className="studio-page studio-not-found">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, '/')} />
			<section className="studio-not-found-content not-found" aria-labelledby="not-found-title">
				<p className="studio-kicker">{t(locale, 'notfound.eyebrow')}</p>
				<h1 id="not-found-title">{title}</h1>
				<p className="studio-not-found-body">{t(locale, 'notfound.body')}</p>
				<nav className="studio-not-found-links" aria-label={title}>
					<Link className="studio-not-found-home" to={localeUrl(locale, '/')}>{t(locale, 'notfound.home')}</Link>
					<Link className="studio-archive-link" to={localeUrl(locale, `/${t(locale, 'gallery.path')}`)}>{t(locale, 'studio.work')} <span aria-hidden="true">→</span></Link>
				</nav>
			</section>
			<Footer locale={locale} studio />
		</main>
	);
}
