import React from 'react';
import { t, type Locale } from '@/i18n';
import { getAbout, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { useArchiveHeading } from '../../components/use-archive-heading';
import { localeUrl } from '../../routes';

export function About({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const about = getAbout(locale, snapshot);
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-editorial studio-about">
			<StudioHeader locale={locale} section="about" languageTarget={(code) => localeUrl(code, `/${t(code, 'about.path')}`)} />
			<article className="studio-editorial-content">
				<header className="studio-archive-intro studio-editorial-intro">
					{about.eyebrow && <p className="studio-kicker">{about.eyebrow}</p>}
					<h1 ref={heading} tabIndex={-1}>{about.title}</h1>
					<p>{about.lead}</p>
				</header>
				<div className="studio-clauses">
					<section className="studio-clause">
						<h2>{about.s1.title}</h2>
						<p>{about.s1.body}</p>
					</section>
					<section className="studio-clause">
						<h2>{about.s2.title}</h2>
						<p>
							<span>{about.s2.body}</span>{' '}
							<a href={about.s2.link.url} target="_blank" rel="noopener noreferrer" className="studio-inline-link">{about.s2.link.label}</a>
							<span>{about.s2.after}</span>
						</p>
					</section>
					<section className="studio-clause">
						<h2>{about.s3.title}</h2>
						<p>
							<span>{about.s3.body}</span>{' '}
							<a href={about.s3.link.url} target="_blank" rel="noopener noreferrer" className="studio-inline-link">{about.s3.link.label}</a>
							<span>{about.s3.after}</span>
						</p>
					</section>
					<section className="studio-clause">
						<h2>{about.s4.title}</h2>
						<p>{about.s4.body}</p>
					</section>
					<section className="studio-clause">
						<h2>{about.s5.title}</h2>
						<p>{about.s5.body}</p>
						<p>
							<a href={snapshot.studio.instagramUrl} target="_blank" rel="noopener noreferrer" className="studio-archive-link">Instagram <span aria-hidden="true">↗</span></a>
						</p>
					</section>
				</div>
			</article>
			<Footer locale={locale} studio />
		</main>
	);
}
