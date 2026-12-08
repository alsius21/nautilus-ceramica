import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getCookies, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { useArchiveHeading } from '../../components/use-archive-heading';
import { localeUrl } from '../../routes';

export function CookiePolicy({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const cookies = getCookies(locale, snapshot);
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-editorial studio-legal">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, `/${t(code, 'cookie.path')}`)} />
			<div className="studio-back">
				<Link to={localeUrl(locale, '/')}><span aria-hidden="true">←</span> {t(locale, 'cookie.back')}</Link>
			</div>
			<article className="studio-editorial-content">
				<header className="studio-archive-intro studio-editorial-intro">
					<p className="studio-kicker">{cookies.eyebrow}</p>
					<h1 ref={heading} tabIndex={-1}>{cookies.title}</h1>
					<p>{cookies.lead}</p>
				</header>
				<div className="studio-clauses">
					{[cookies.s1, cookies.s2, cookies.s3, cookies.s4, cookies.s5].map((section, index) => (
						<section className="studio-clause" key={index}>
							<h2>{section.title}</h2>
							<p>{section.body}</p>
						</section>
					))}
					<p className="studio-updated">{t(locale, 'cookie.updated')} — <span>{cookies.updated}</span></p>
				</div>
			</article>
			<Footer locale={locale} studio />
		</main>
	);
}
