import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import { APP_VERSION, APP_VERSION_DETAIL, BRAND_NAME, INQUIRY_ENDPOINT, SHOP_ENABLED, TURNSTILE_SITE_KEY } from '@/consts';
import {
	exhibitions,
	getAbout,
	getCookies,
	getLegal,
	getSlug,
	works,
	type Exhibition,
	type ContentImage,
	type Work,
} from '@/lib/content';
import { categoryLabel, getRelatedWorks, normalizeSearch, PIECE_CATEGORIES, PIECE_SIZES, sizeLabel } from '@/lib/shop-discovery';
import { locales, t, type Locale } from '@/i18n';
import { BASE, localeUrl } from './routes';
import { ThemeControl } from './ThemeControl';

type TKey = Parameters<typeof t>[1];

const IMG = (file: string) => `${BASE}/images/${file}.webp`;
const INSTAGRAM = 'https://www.instagram.com/nautilceramica/';
const DEV_EDITOR = import.meta.env?.DEV === true;

function pieceEditorUrl(locale: Locale, mode: 'add' | 'edit', id?: string) {
	const segment = mode === 'add' ? 'editor.add.path' : 'editor.edit.path';
	const path = `/${t(locale, 'editor.path')}/${t(locale, 'editor.pieces.path')}/${t(locale, segment)}${id ? `/${id}` : ''}`;
	return localeUrl(locale, path);
}

function pageEditorUrl(locale: Locale, page: 'about' | 'legal' | 'cookies') {
	const key = page === 'about' ? 'editor.page.about.path' : page === 'legal' ? 'editor.page.legal.path' : 'editor.page.cookies.path';
	return localeUrl(locale, `/${t(locale, 'editor.path')}/${t(locale, 'editor.pages.path')}/${t(locale, key)}`);
}

export function Footer({ locale, studio = false, children }: { locale: Locale; studio?: boolean; children?: React.ReactNode }) {
	return (
		<footer className="site-footer">
			<span className="footer-version" data-studio={studio || undefined} title={APP_VERSION_DETAIL}>{APP_VERSION}</span>
			<div className="footer-links">
				{children}
				<Link className="footer-legal" to={localeUrl(locale, `/${t(locale, 'about.path')}`)}>{t(locale, 'about.footer')}</Link>
				<Link className="footer-legal" to={localeUrl(locale, `/${t(locale, 'legal.path')}`)}>{t(locale, 'legal.footer')}</Link>
				<Link className="footer-cookies" to={localeUrl(locale, `/${t(locale, 'cookie.path')}`)}>{t(locale, 'cookie.footer')}</Link>
				<a className="footer-instagram" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">Instagram</a>
			</div>
		</footer>
	);
}

function StudioHeader({ locale, languageTarget, selection, section, detail = false }: {
	locale: Locale;
	languageTarget: (code: Locale) => string;
	selection?: React.ReactNode;
	section?: 'gallery' | 'exhibitions' | 'shop' | 'about';
	detail?: boolean;
}) {
	const [menuOpen, setMenuOpen] = useState(false);
	const menuButton = useRef<HTMLButtonElement>(null);
	const languageMenu = useRef<HTMLDetailsElement>(null);
	const menuId = useId();
	const { pathname } = useLocation();
	const current = detail ? 'location' : 'page';

	useEffect(() => {
		setMenuOpen(false);
		languageMenu.current?.removeAttribute('open');
	}, [pathname]);

	return (
		<header className="studio-header" onKeyDown={(event) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return;
			if (languageMenu.current?.open) {
				languageMenu.current.open = false;
				languageMenu.current.querySelector('summary')?.focus();
			} else if (menuOpen) {
				setMenuOpen(false);
				menuButton.current?.focus();
			}
		}}>
			<Link className="studio-brand" to={localeUrl(locale, '/')}>
				<img src={`${BASE}/nautilus-horizontal.svg`} alt={BRAND_NAME} width="226" height="30" />
			</Link>
			<button className="studio-menu" type="button" ref={menuButton} aria-expanded={menuOpen} aria-controls={menuId} onClick={() => setMenuOpen(!menuOpen)}>
				{t(locale, 'studio.menu')}
			</button>
			<nav className="studio-nav" id={menuId} aria-label={t(locale, 'nav.label')}>
				<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}`)} aria-current={section === 'gallery' ? current : undefined}>{t(locale, 'studio.work')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'exhibitions.path')}`)} aria-current={section === 'exhibitions' ? current : undefined}>{t(locale, 'nav.exhibitions')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}`)} aria-current={section === 'shop' ? current : undefined}>{t(locale, 'nav.shop')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'about.path')}`)} aria-current={section === 'about' ? current : undefined}>{t(locale, 'studio.about')}</Link>
				{selection}
				<details className="studio-languages" ref={languageMenu}>
					<summary aria-label={`${t(locale, 'lang.selector')} · ${t(locale, 'lang.name')}`}>{locale.toUpperCase()}</summary>
					<div>
						{locales.map((code) => (
							<Link key={code} to={languageTarget(code)} lang={code} aria-current={code === locale ? 'page' : undefined} onClick={() => languageMenu.current?.removeAttribute('open')}>
								{t(code, 'lang.name')}
							</Link>
						))}
					</div>
				</details>
			</nav>
			<ThemeControl locale={locale} />
		</header>
	);
}

export function ShareButton({ title, text, locale }: { title: string; text: string; locale: Locale }) {
	const defaultLabel = t(locale, 'shop.share');
	const [label, setLabel] = useState(defaultLabel);
	const [busy, setBusy] = useState(false);
	const timer = useRef<number | undefined>(undefined);
	useEffect(() => () => window.clearTimeout(timer.current), []);
	const onClick = async () => {
		setBusy(true);
		try {
			if (typeof navigator.share === 'function') {
				await navigator.share({ title: `${title} · ${BRAND_NAME}`, url: window.location.href });
				setLabel(t(locale, 'shop.share.shared'));
			} else {
				await navigator.clipboard.writeText(window.location.href);
				setLabel(t(locale, 'shop.share.copied'));
			}
			timer.current = window.setTimeout(() => setLabel(defaultLabel), 2200);
		} catch (error) {
			if ((error as { name?: string })?.name !== 'AbortError') {
				setLabel(t(locale, 'shop.share.error'));
				timer.current = window.setTimeout(() => setLabel(defaultLabel), 3200);
			}
		} finally {
			setBusy(false);
		}
	};
	return (
		<button
			className="share-button"
			type="button"
			aria-label={label}
			title={label}
			disabled={busy}
			onClick={onClick}
			data-share-piece
			data-share-title={title}
			data-share-text={text}
			data-share-default={defaultLabel}
			data-share-copied={t(locale, 'shop.share.copied')}
			data-share-shared={t(locale, 'shop.share.shared')}
			data-share-error={t(locale, 'shop.share.error')}
		>
			<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="18" cy="5" r="2.5" />
				<circle cx="6" cy="12" r="2.5" />
				<circle cx="18" cy="19" r="2.5" />
				<path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5" />
			</svg>
			<span className="sr-only" data-share-label>{label}</span>
		</button>
	);
}

const STUDIO_PHOTOS: Record<string, { width: number; height: number; small?: number }> = {
	'exhibitions/exposicion_calabaza_en_llotja': { width: 1440, height: 754, small: 760 },
	'works/aceitera/aceitera_taller-de-hoji': { width: 1440, height: 1919 },
	'works/aceitera/aceitera_taller-de-hoji-02': { width: 1440, height: 1919 },
	'works/bol-de-taller/bol_en_taller_de_hoji': { width: 1440, height: 1440, small: 680 },
	'works/jarron/jarron-08-26_01': { width: 1440, height: 1919, small: 680 },
	'works/jarron/jarron-08-26_02': { width: 1440, height: 1919 },
	'works/jarron/jarron-08-26_03': { width: 1440, height: 1919 },
	'works/jarron-alt/jarron-alto_taller-de-hoji': { width: 1440, height: 1919, small: 680 },
	'works/jarron-alt/jarron-alto_taller-de-hoji-02': { width: 1440, height: 1919 },
	'works/jarron-pf/jarron-pf': { width: 1440, height: 1920, small: 680 },
	'works/plat-de-taller/plato_en_taller_de_hoji': { width: 1440, height: 1440, small: 640 },
	'works/peces-descacs/proyecto-dama_en_taller-de-hoji': { width: 1440, height: 1440, small: 520 },
	'works/peces-descacs/proyecto-alfil-negro_en_taller-de-hoji': { width: 1440, height: 1440 },
	'works/setrillera-ergonomica-blava/setrillera-ergonomica-blava-01': { width: 923, height: 2048, small: 480 },
	'works/setrillera-ergonomica-blava/setrillera-ergonomica-blava-02': { width: 923, height: 2048 },
	'works/setrillera-ergonomica-blava/setrillera-ergonomica-blava-03': { width: 923, height: 2048 },
	'works/setrillera-ergonomica-blava/setrillera-ergonomica-blava-04': { width: 923, height: 2048, small: 480 },
	'works/setrillera-terrosa/setrillera-terrosa-01': { width: 923, height: 2048 },
	'works/setrillera-terrosa/setrillera-terrosa-02': { width: 923, height: 2048 },
	'works/exprimidor/exprimidor-01': { width: 849, height: 1130 },
};

function StudioImage({ file, alt, sizes, priority = false, locale }: {
	file: string;
	alt: string;
	sizes: string;
	priority?: boolean;
	locale: Locale;
}) {
	const [pending, setPending] = useState(false);
	const imageRef = useRef<HTMLImageElement>(null);
	const photo = STUDIO_PHOTOS[file];
	const src = IMG(file);
	const srcSet = photo?.small ? `${IMG(`${file}-${photo.small}`)} ${photo.small}w, ${src} ${photo.width}w` : undefined;

	useEffect(() => {
		if (!priority || imageRef.current?.complete) return;
		const timer = window.setTimeout(() => setPending(!imageRef.current?.complete), 400);
		return () => window.clearTimeout(timer);
	}, [file, priority]);

	return (
		<div className="studio-image">
			<img ref={imageRef} src={src} srcSet={srcSet} sizes={srcSet ? sizes : undefined}
				width={photo?.width} height={photo?.height} alt={alt}
				loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}
				onLoad={() => setPending(false)} onError={() => setPending(false)} />
			{pending && (
				<span className="studio-loader" role="status">
					<img src={`${BASE}/nautilus-loader.svg`} alt="" width="64" height="64" />
					{t(locale, 'studio.loading')}
				</span>
			)}
		</div>
	);
}

export function Welcome({ locale }: { locale: Locale }) {
	const plate = works.find((work) => work.id === 'plat-de-taller');
	const chess = works.find((work) => work.id === 'peces-descacs');
	const galleryHref = localeUrl(locale, `/${t(locale, 'gallery.path')}`);

	return (
		<main className="studio-page studio-home">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, '/')} />
			<section className="studio-hero" aria-labelledby="studio-title">
				<div className="studio-intro">
					<p className="studio-kicker">{t(locale, 'studio.eyebrow')}</p>
					<h1 id="studio-title">Zara Castillo<br />Martínez</h1>
					<p>{t(locale, 'studio.description')}</p>
					<Link className="studio-explore" to={galleryHref}>{t(locale, 'studio.explore')} <span aria-hidden="true">↗</span></Link>
				</div>
				<div className="studio-featured">
					{plate && (
						<Link className="studio-plate" to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(plate, locale)}`)}>
							<StudioImage file={plate.images[0].file} alt={t(locale, 'art.plate')} locale={locale} sizes="(max-width: 760px) 80vw, (max-width: 1600px) 43vw, 688px" priority />
						</Link>
					)}
					{chess && (
						<Link className="studio-chess" to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(chess, locale)}`)}>
							<StudioImage file={chess.images[0].file} alt={chess.images[0].alt[locale]} locale={locale} sizes="(max-width: 760px) 35vw, 280px" />
						</Link>
					)}
				</div>
			</section>
			<Footer locale={locale} studio>
				{DEV_EDITOR && <Link to={pieceEditorUrl(locale, 'add')}>{t(locale, 'editor.add')}</Link>}
			</Footer>
		</main>
	);
}

function useArchiveHeading() {
	const heading = useRef<HTMLHeadingElement>(null);
	const { pathname } = useLocation();
	const navigation = useNavigationType();

	useEffect(() => {
		if (navigation !== 'PUSH') return;
		heading.current?.focus({ preventScroll: true });
		window.scrollTo(0, 0);
	}, [navigation, pathname]);

	return heading;
}

export function Gallery({ locale }: { locale: Locale }) {
	const pieces = works.filter((work) => work.id !== 'calabaza-a-la-llotja');
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-archive">
			<StudioHeader locale={locale} section="gallery" languageTarget={(code) => localeUrl(code, `/${t(code, 'gallery.path')}`)} />
			<section className="studio-archive-content" aria-labelledby="gallery-title">
				<header className="studio-archive-intro">
					<h1 id="gallery-title" ref={heading} tabIndex={-1}>{t(locale, 'gallery.page.title')}</h1>
					<p>{t(locale, 'gallery.page.description')}</p>
				</header>
				<ul className="studio-art-grid">
					{pieces.map((work, index) => {
						const image = work.images[0];
						const title = work.title[locale];
						const titleId = `gallery-piece-${work.id}`;
						return (
							<li className="studio-art-card" key={work.id} data-category={work.category}>
								<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`)} aria-labelledby={titleId}>
									<StudioImage file={image.file} alt={image.alt[locale]} locale={locale} priority={index === 0}
										sizes="(max-width: 700px) 78vw, (max-width: 1600px) 29vw, 460px" />
									<h2 id={titleId}>{title}</h2>
								</Link>
							</li>
						);
					})}
				</ul>
			</section>
			<Footer locale={locale} studio>
				{DEV_EDITOR && <Link to={pieceEditorUrl(locale, 'add')}>{t(locale, 'editor.add')}</Link>}
			</Footer>
		</main>
	);
}

function PiecePhotos({ locale, front, secondary, caption, category }: {
	locale: Locale;
	front: ContentImage;
	secondary?: ContentImage;
	caption?: string;
	category?: Work['category'];
}) {
	const photo = STUDIO_PHOTOS[front.file];
	const square = (photo && photo.width === photo.height) || ['bowl', 'cup', 'juicer', 'plate'].includes(category ?? '');
	const wide = photo && photo.width > photo.height;
	const aspect = wide ? 'wide' : square ? 'square' : 'portrait';

	return (
		<div className="studio-piece-photos" data-aspect={aspect} data-layout={secondary ? 'pair' : 'single'}>
			<figure className="studio-front">
				<StudioImage file={front.file} alt={front.alt[locale]} locale={locale}
					sizes={secondary ? '(max-width: 760px) 68vw, (max-width: 1600px) 33vw, 525px' : '(max-width: 760px) 75vw, (max-width: 1600px) 43vw, 690px'} priority />
			</figure>
			{secondary && (
				<figure className="studio-side">
					<StudioImage file={secondary.file} alt={secondary.alt[locale]} locale={locale} sizes="(max-width: 760px) 30vw, 270px" />
					{caption && <figcaption>{caption}</figcaption>}
				</figure>
			)}
		</div>
	);
}

function MorePiecePhotos({ locale, images }: { locale: Locale; images: ContentImage[] }) {
	if (!images.length) return null;
	return (
		<div className="studio-more-photos">
			{images.map((image) => <img key={image.file} src={IMG(image.file)} alt={image.alt[locale]} loading="lazy" decoding="async" />)}
		</div>
	);
}

function ArchiveJournal({ locale, section, languageTarget, title, description, context, images, category, children, backActions }: {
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
				) : (
					<div className="studio-archive-photos">
						{images.map((image, index) => {
							const photo = STUDIO_PHOTOS[image.file];
							const portraitWidth = photo && photo.height > photo.width
								? `${Math.round(92 * photo.width / photo.height)}svh`
								: undefined;
							return (
								<figure key={image.file} style={portraitWidth ? { maxWidth: portraitWidth } : undefined}>
									<StudioImage file={image.file} alt={image.alt[locale]} locale={locale} priority={index === 0}
										sizes="(max-width: 760px) 89vw, (max-width: 1600px) 53vw, 840px" />
								</figure>
							);
						})}
					</div>
				)}
			</article>
			{!isExhibition && <MorePiecePhotos locale={locale} images={remaining} />}
			<Footer locale={locale} studio />
		</main>
	);
}

export function WorkJournal({ locale, work }: { locale: Locale; work: Work }) {
	const title = work.title[locale];
	const description = work.description[locale];
	const madeAt = work.madeAt ? new Date(`${work.madeAt}T12:00:00`) : null;
	const madeAtLabel = madeAt && !Number.isNaN(madeAt.getTime())
		? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(madeAt)
		: null;
	return (
		<ArchiveJournal locale={locale} section="gallery" title={title} description={description} context={t(locale, `work.made.${work.made}`)} images={work.images} category={work.category}
			languageTarget={(code) => localeUrl(code, `/${t(code, 'gallery.path')}/${getSlug(work, code)}`)}
			backActions={DEV_EDITOR && <Link to={pieceEditorUrl(locale, 'edit', work.id)}>{t(locale, 'editor.edit')}</Link>}>
			{madeAtLabel && <p className="studio-archive-date">{t(locale, 'work.made_at')} <time dateTime={work.madeAt}>{madeAtLabel}</time></p>}
			<div className="studio-archive-actions">
				<ShareButton title={title} text={description} locale={locale} />
				{work.shop.available && (
					<Link className="studio-archive-link" to={localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(work, locale)}`)}>
						{t(locale, 'shop.view_in_shop')} <span aria-hidden="true">→</span>
					</Link>
				)}
			</div>
		</ArchiveJournal>
	);
}

export function Exhibitions({ locale }: { locale: Locale }) {
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-archive">
			<StudioHeader locale={locale} section="exhibitions" languageTarget={(code) => localeUrl(code, `/${t(code, 'exhibitions.path')}`)} />
			<section className="studio-archive-content studio-exhibitions" aria-labelledby="exhibitions-title">
				<header className="studio-archive-intro">
					<p className="studio-kicker">{t(locale, 'exhibitions.page.eyebrow')}</p>
					<h1 id="exhibitions-title" ref={heading} tabIndex={-1}>{t(locale, 'exhibitions.page.title')}</h1>
					<p>{t(locale, 'exhibitions.page.description')}</p>
				</header>
				{exhibitions.map((exhibition, index) => {
					const detail = localeUrl(locale, `/${t(locale, 'exhibitions.path')}/${exhibition.slug}`);
					const [cover, ...otherImages] = exhibition.images;
					return (
						<article className="studio-exhibit" key={exhibition.slug}>
							<div className="studio-exhibit-copy">
								<p className="studio-kicker">
									{exhibition.url ? <a href={exhibition.url} target="_blank" rel="noopener noreferrer">{exhibition.venue[locale]}</a> : exhibition.venue[locale]}
								</p>
								<h2><Link to={detail}>{exhibition.title[locale]} <span aria-hidden="true">↗</span></Link></h2>
								<p>{exhibition.description[locale]}</p>
							</div>
							<div className="studio-exhibit-photos">
								<Link to={detail} className="studio-exhibit-cover">
									<StudioImage file={cover.file} alt={cover.alt[locale]} locale={locale} priority={index === 0}
										sizes="(max-width: 760px) 89vw, (max-width: 1600px) 54vw, 860px" />
								</Link>
								{otherImages.length > 0 && (
									<div className="studio-exhibit-thumbs">
										{otherImages.map((image) => (
											<Link to={detail} key={image.file}>
												<StudioImage file={image.file} alt={image.alt[locale]} locale={locale} sizes="(max-width: 760px) 42vw, 240px" />
											</Link>
										))}
									</div>
								)}
							</div>
						</article>
					);
				})}
			</section>
			<Footer locale={locale} studio />
		</main>
	);
}

export function ExhibitionJournal({ locale, exhibition }: { locale: Locale; exhibition: Exhibition }) {
	return (
		<ArchiveJournal locale={locale} section="exhibitions" title={exhibition.title[locale]} description={exhibition.description[locale]}
			context={exhibition.venue[locale]} images={exhibition.images}
			languageTarget={(code) => localeUrl(code, `/${t(code, 'exhibitions.path')}/${exhibition.slug}`)}>
			{exhibition.url && (
				<a className="studio-archive-link" href={exhibition.url} target="_blank" rel="noopener noreferrer">
					{t(locale, 'exhibit.visit')} <span aria-hidden="true">↗</span>
				</a>
			)}
		</ArchiveJournal>
	);
}

export function About({ locale }: { locale: Locale }) {
	const about = getAbout(locale);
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
							<a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="studio-archive-link">Instagram <span aria-hidden="true">↗</span></a>
						</p>
					</section>
				</div>
			</article>
			<Footer locale={locale} studio>
				{DEV_EDITOR && <Link to={pageEditorUrl(locale, 'about')}>{t(locale, 'editor.page')}</Link>}
			</Footer>
		</main>
	);
}

export function LegalNotice({ locale }: { locale: Locale }) {
	const legal = getLegal(locale);
	const heading = useArchiveHeading();
	const cookiesHref = localeUrl(locale, `/${t(locale, 'cookie.path')}`);
	return (
		<main className="studio-page studio-editorial studio-legal">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, `/${t(code, 'legal.path')}`)} />
			<div className="studio-back">
				<Link to={localeUrl(locale, '/')}><span aria-hidden="true">←</span> {t(locale, 'legal.back')}</Link>
				{DEV_EDITOR && <Link to={pageEditorUrl(locale, 'legal')}>{t(locale, 'editor.page')}</Link>}
			</div>
			<article className="studio-editorial-content">
				<header className="studio-archive-intro studio-editorial-intro">
					<p className="studio-kicker">{legal.eyebrow}</p>
					<h1 ref={heading} tabIndex={-1}>{legal.title}</h1>
					<p>{legal.lead}</p>
				</header>
				<div className="studio-clauses">
					{[legal.s2, legal.s3].map((section, index) => (
						<section className="studio-clause" key={index}>
							<h2>{section.title}</h2>
							<p>{section.body}</p>
						</section>
					))}
					<section className="studio-clause">
						<h2>{legal.s4.title}</h2>
						<p>
							<span>{legal.s4.body}</span>{' '}
							<Link className="studio-inline-link" to={cookiesHref}>{legal.s4.linkLabel}</Link>.
						</p>
					</section>
					{[legal.s5, legal.s6].map((section, index) => (
						<section className="studio-clause" key={index}>
							<h2>{section.title}</h2>
							<p>{section.body}</p>
						</section>
					))}
					<p className="studio-updated">{t(locale, 'legal.updated')} — <span>{legal.updated}</span></p>
				</div>
			</article>
			<Footer locale={locale} studio />
		</main>
	);
}

export function CookiePolicy({ locale }: { locale: Locale }) {
	const cookies = getCookies(locale);
	const heading = useArchiveHeading();
	return (
		<main className="studio-page studio-editorial studio-legal">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, `/${t(code, 'cookie.path')}`)} />
			<div className="studio-back">
				<Link to={localeUrl(locale, '/')}><span aria-hidden="true">←</span> {t(locale, 'cookie.back')}</Link>
				{DEV_EDITOR && <Link to={pageEditorUrl(locale, 'cookies')}>{t(locale, 'editor.page')}</Link>}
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

type ShopCard = {
	id: string;
	title: string;
	status: string;
	statusLabel: string;
	price?: number;
	category: string;
	size: string;
	search: string;
	href: string;
	src: string;
	alt: string;
};

function shopCards(locale: Locale): ShopCard[] {
	return [...AVAILABLE_WORKS]
		.reverse()
		.map((work) => {
			const title = work.title[locale];
			const description = work.description[locale];
			const tags = work.tags?.[locale] ?? '';
			const category = work.category ?? '';
			const size = work.size ?? '';
			const search = normalizeSearch(
				`${title} ${description} ${tags} ${category ? categoryLabel(category, locale) : ''} ${size ? sizeLabel(size, locale) : ''}`,
			);
			return {
				id: work.id,
				title,
				status: work.shop.status,
				statusLabel: t(locale, `shop.status.${work.shop.status}` as TKey),
				price: work.shop.price,
				category,
				size,
				search,
				href: localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(work, locale)}`),
				src: work.images[0].file,
				alt: work.images[0].alt[locale],
			};
		});
}

const COUNT_LABELS: Record<Locale, (count: number) => string> = {
	ca: (count) => `${count} ${count === 1 ? 'peça' : 'peces'}`,
	es: (count) => `${count} ${count === 1 ? 'pieza' : 'piezas'}`,
	en: (count) => `${count} ${count === 1 ? 'piece' : 'pieces'}`,
};

const FILTER_COPY = {
	ca: { search: 'Cerca una peça', all: 'Totes', category: 'Categoria', size: 'Mida', empty: 'No hem trobat cap peça amb aquests criteris.' },
	es: { search: 'Busca una pieza', all: 'Todas', category: 'Categoría', size: 'Tamaño', empty: 'No hemos encontrado ninguna pieza con estos criterios.' },
	en: { search: 'Find a piece', all: 'All', category: 'Category', size: 'Size', empty: 'No pieces match these criteria.' },
};

const AVAILABLE_WORKS = works.filter((work) => work.shop.available);
const PRESENT_CATEGORIES = PIECE_CATEGORIES.filter((category) => AVAILABLE_WORKS.some((work) => work.category === category));
const PRESENT_SIZES = PIECE_SIZES.filter((size) => AVAILABLE_WORKS.some((work) => work.size === size));

function useCart() {
	const [storedItems, setStoredItems] = useState<string[] | null>(null);
	useEffect(() => {
		function readCart() {
			try {
				const stored: unknown = JSON.parse(window.localStorage.getItem('nautilus-cart') ?? '[]');
				setStoredItems(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []);
			} catch {
				setStoredItems([]);
			}
		}
		function syncCart(event: StorageEvent) {
			if (event.key === 'nautilus-cart' || event.key === null) readCart();
		}
		readCart();
		window.addEventListener('storage', syncCart);
		return () => window.removeEventListener('storage', syncCart);
	}, []);
	useEffect(() => {
		if (!storedItems) return;
		try {
			const serialized = JSON.stringify(storedItems);
			if (window.localStorage.getItem('nautilus-cart') !== serialized) window.localStorage.setItem('nautilus-cart', serialized);
		} catch { /* The current selection still works in memory. */ }
	}, [storedItems]);
	const setItems: React.Dispatch<React.SetStateAction<string[]>> = (update) => {
		setStoredItems((current) => typeof update === 'function' ? update(current ?? []) : update);
	};
	return {
		items: storedItems ?? [],
		setItems,
		toggle: (id: string) => setItems((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]),
	};
}

type TurnstileRenderOptions = {
	sitekey: string;
	theme?: 'light' | 'dark' | 'auto';
	size?: 'normal' | 'flexible' | 'compact';
	appearance?: 'always' | 'execute' | 'interaction-only';
	language?: string;
	callback?: (token: string) => void;
	'expired-callback'?: () => void;
	'error-callback'?: () => void;
	'before-interactive-callback'?: () => void;
	'after-interactive-callback'?: () => void;
};

type TurnstileApi = {
	render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
	reset: (widgetId?: string) => void;
	remove: (widgetId?: string) => void;
};

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
	if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
	if (window.turnstile) return Promise.resolve(window.turnstile);
	if (turnstileScriptPromise) return turnstileScriptPromise;
	turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
		const script = existing ?? document.createElement('script');
		const cleanup = () => {
			script.removeEventListener('load', onLoad);
			script.removeEventListener('error', onError);
		};
		const onLoad = () => {
			cleanup();
			if (window.turnstile) resolve(window.turnstile);
			else {
				turnstileScriptPromise = null;
				reject(new Error('turnstile_missing'));
			}
		};
		const onError = () => {
			cleanup();
			turnstileScriptPromise = null;
			reject(new Error('turnstile_load_failed'));
		};
		script.addEventListener('load', onLoad);
		script.addEventListener('error', onError);
		if (!existing) {
			script.src = TURNSTILE_SCRIPT_SRC;
			script.async = true;
			script.defer = true;
			document.head.appendChild(script);
		}
	});
	return turnstileScriptPromise;
}

function InquiryForm({ locale, selected, onSuccess }: { locale: Locale; selected: Work[]; onSuccess: () => void }) {
	const [feedback, setFeedback] = useState('');
	const [feedbackTone, setFeedbackTone] = useState<'error' | 'success'>('error');
	const [busy, setBusy] = useState(false);
	const [interacted, setInteracted] = useState(false);
	const [turnstileToken, setTurnstileToken] = useState('');
	const [theme, setTheme] = useState<'light' | 'dark'>(() =>
		typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
	);
	const turnstileContainer = useRef<HTMLDivElement>(null);
	const turnstileWidgetId = useRef<string | null>(null);
	const tokenWaiters = useRef<Array<(token: string) => void>>([]);
	const endpoint = INQUIRY_ENDPOINT;
	const siteKey = TURNSTILE_SITE_KEY;
	const shouldLoadTurnstile = Boolean(siteKey) && (selected.length > 0 || interacted);
	const selectedLabels = selected.map((work) => `${work.title[locale]} — ${getSlug(work, locale)}`);

	useEffect(() => {
		if (window.location.hostname !== '127.0.0.1') {
			setInteracted(true);
		}
		const readTheme = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
		readTheme();
		const observer = new MutationObserver(readTheme);
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
		return () => observer.disconnect();
	}, []);

	const resolveWaiters = (token: string) => {
		const pending = tokenWaiters.current.splice(0);
		for (const waiter of pending) waiter(token);
	};

	useEffect(() => {
		if (!shouldLoadTurnstile || !turnstileContainer.current) return;
		let cancelled = false;
		const container = turnstileContainer.current;

		loadTurnstile()
			.then((api) => {
				if (cancelled || !container.isConnected) return;
				if (turnstileWidgetId.current) {
					api.remove(turnstileWidgetId.current);
					turnstileWidgetId.current = null;
				}
				setTurnstileToken('');
				turnstileWidgetId.current = api.render(container, {
					sitekey: siteKey,
					theme,
					size: 'flexible',
					appearance: 'always',
					language: locale === 'en' ? 'en' : 'es',
					callback: (token) => {
						if (cancelled) return;
						setTurnstileToken(token);
						resolveWaiters(token);
						setFeedback((current) => (current === t(locale, 'shop.form.validation_turnstile') ? '' : current));
					},
					'expired-callback': () => {
						if (!cancelled) setTurnstileToken('');
					},
					'error-callback': () => {
						if (!cancelled) {
							setTurnstileToken('');
							resolveWaiters('');
						}
					},
				});
			})
			.catch(() => {
				if (!cancelled) {
					setTurnstileToken('');
					resolveWaiters('');
				}
			});

		return () => {
			cancelled = true;
			resolveWaiters('');
			if (turnstileWidgetId.current && window.turnstile) {
				window.turnstile.remove(turnstileWidgetId.current);
				turnstileWidgetId.current = null;
			}
		};
	}, [shouldLoadTurnstile, siteKey, theme, locale]);

	const resetTurnstile = () => {
		setTurnstileToken('');
		if (turnstileWidgetId.current && window.turnstile) {
			window.turnstile.reset(turnstileWidgetId.current);
		}
	};

	const waitForTurnstileToken = () =>
		new Promise<string>((resolve) => {
			const timer = window.setTimeout(() => {
				tokenWaiters.current = tokenWaiters.current.filter((fn) => fn !== done);
				resolve('');
			}, 3500);
			const done = (token: string) => {
				window.clearTimeout(timer);
				resolve(token);
			};
			tokenWaiters.current.push(done);
		});

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = event.currentTarget;
		if (!selected.length) {
			setFeedbackTone('error');
			setFeedback(t(locale, 'shop.form.validation_pieces'));
			return;
		}
		if (!endpoint || endpoint.includes('xplaceholder')) {
			setFeedbackTone('error');
			setFeedback(t(locale, 'shop.form.error'));
			return;
		}
		setBusy(true);
		setFeedback('');
		try {
			let activeToken = turnstileToken;
			if (siteKey && !activeToken) {
				setInteracted(true);
				activeToken = await waitForTurnstileToken();
			}
			if (siteKey && !activeToken) {
				setFeedbackTone('error');
				setFeedback(t(locale, 'shop.form.validation_turnstile'));
				return;
			}
			const body = new FormData(form);
			if (activeToken) body.set('cf-turnstile-response', activeToken);
			const response = await fetch(endpoint, { method: 'POST', body, headers: { Accept: 'application/json' } });
			if (!response.ok) throw new Error('form');
			form.reset();
			resetTurnstile();
			onSuccess();
			setFeedbackTone('success');
			setFeedback(t(locale, 'shop.form.success'));
		} catch {
			resetTurnstile();
			setFeedbackTone('error');
			setFeedback(t(locale, 'shop.form.error'));
		} finally {
			setBusy(false);
		}
	};

	return (
		<form
			className="studio-inquiry"
			id="inquiry"
			onSubmit={submit}
			onFocus={() => setInteracted(true)}
			onPointerEnter={() => setInteracted(true)}
			aria-busy={busy}
		>
			<input type="text" name="_gotcha" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
			<input type="hidden" name="_subject" value={`[Nautilus] Interès — ${selectedLabels.join(', ')}`} />
			<input type="hidden" name="_language" value={locale} />
			<input type="hidden" name="pieces" value={selectedLabels.join(', ')} />
			<div className="studio-inquiry-pair">
				<div className="studio-inquiry-field">
					<label htmlFor="inquiry-name">{t(locale, 'shop.form.name_label')}</label>
					<input id="inquiry-name" name="name" type="text" autoComplete="name" required />
				</div>
				<div className="studio-inquiry-field">
					<label htmlFor="inquiry-email">{t(locale, 'shop.form.email_label')}</label>
					<input id="inquiry-email" name="email" type="email" autoComplete="email" required />
				</div>
			</div>
			<div className="studio-inquiry-field">
				<label htmlFor="inquiry-message">{t(locale, 'shop.form.message_label')}</label>
				<textarea id="inquiry-message" name="message" rows={5} placeholder={t(locale, 'shop.form.message_placeholder')} />
			</div>
			<div className="studio-inquiry-actions">
				{siteKey && <div ref={turnstileContainer} className="studio-turnstile" />}
				<button className="studio-add" type="submit" disabled={busy}>{busy ? '…' : t(locale, 'shop.form.submit')}</button>
			</div>
			<p className="studio-inquiry-note">{t(locale, 'shop.form.privacy')}</p>
			<p className="studio-inquiry-feedback" data-tone={feedback ? feedbackTone : undefined} role="status" aria-live="polite">{feedback}</p>
		</form>
	);
}

function CartUI({ locale, items, setItems }: { locale: Locale; items: string[]; setItems: React.Dispatch<React.SetStateAction<string[]>> }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const id = useId();
	const titleId = useId();
	const entries = items.map((id) => works.find((work) => work.id === id)).filter((work): work is Work => Boolean(work));
	const total = entries.reduce((sum, work) => sum + (work.shop.price ?? 0), 0);
	const hasInquiry = entries.some((work) => work.shop.price === undefined);
	const contactHref = localeUrl(locale, `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`);
	return (
		<>
			<button className="studio-selection" type="button" aria-haspopup="dialog" aria-controls={id} onClick={() => dialog.current?.showModal()}>
				{t(locale, 'shop.cart.fab_label')} ({entries.length})
			</button>
			<dialog ref={dialog} id={id} className="studio-cart" aria-labelledby={titleId}
				onKeyDown={(event) => {
					if (event.key === 'Escape') event.stopPropagation();
				}}
				onClick={(event) => {
					if (event.target === event.currentTarget) dialog.current?.close();
				}}>
				<div className="studio-cart-content">
					<div className="cart-head">
						<h2 className="cart-title" id={titleId}>{t(locale, 'shop.cart.title')}</h2>
						<button className="studio-cart-close" type="button" onClick={() => dialog.current?.close()} aria-label={t(locale, 'shop.cart.close')}>×</button>
					</div>
					{entries.length === 0 ? <p className="cart-empty">{t(locale, 'shop.cart.empty')}</p> : (
						<>
							<ul className="cart-list">
								{entries.map((work) => (
									<li className="cart-item" key={work.id}>
										<span className="cart-item-title">{work.title[locale]}</span>
										<span className="cart-item-right">
											<span className="cart-item-price">{shopPrice(work.shop.price, locale)}</span>
											<button type="button" className="cart-item-remove" onClick={() => setItems((current) => current.filter((id) => id !== work.id))}
												aria-label={`${t(locale, 'shop.cart.remove_label')} ${work.title[locale]}`}>×</button>
										</span>
									</li>
								))}
							</ul>
							<p className="cart-total">
								{total ? `${t(locale, 'shop.cart.total')} · ${shopPrice(total, locale)}${hasInquiry ? ` + ${t(locale, 'shop.price.inquiry').toLocaleLowerCase(locale)}` : ''}` : t(locale, 'shop.price.inquiry')}
							</p>
							<div className="studio-cart-actions">
								<button type="button" className="cart-clear" onClick={() => setItems([])}>{t(locale, 'shop.cart.clear')}</button>
								<Link className="cart-cta" to={contactHref} onClick={() => dialog.current?.close()}>{t(locale, 'shop.cart.go_to_form')} →</Link>
							</div>
						</>
					)}
				</div>
			</dialog>
		</>
	);
}

function shopPrice(price: number | undefined, locale: Locale) {
	return price === undefined ? t(locale, 'shop.price.inquiry') : `${new Intl.NumberFormat(locale).format(price)} €`;
}

export function Shop({ locale }: { locale: Locale }) {
	const cards = shopCards(locale);
	const cart = useCart();
	const copy = FILTER_COPY[locale];
	const { search } = useLocation();
	const [query, setQuery] = useState('');
	const [category, setCategory] = useState('');
	const [size, setSize] = useState('');

	useEffect(() => {
		const params = new URLSearchParams(search);
		const readFilter = (key: string, options: readonly string[]) => {
			const value = params.get(key) ?? '';
			return options.includes(value) ? value : '';
		};
		setQuery(params.get('q') ?? '');
		setCategory(readFilter('category', PRESENT_CATEGORIES));
		setSize(readFilter('size', PRESENT_SIZES));
	}, [search]);

	const apply = (next: { q: string; category: string; size: string }) => {
		setQuery(next.q);
		setCategory(next.category);
		setSize(next.size);
		const url = new URL(window.location.href);
		for (const [key, value] of Object.entries(next)) {
			if (value) url.searchParams.set(key, value);
			else url.searchParams.delete(key);
		}
		window.history.replaceState(window.history.state, '', url);
	};

	const normalized = normalizeSearch(query);
	const visible = cards.filter((card) =>
		(!normalized || card.search.includes(normalized)) &&
		(!category || card.category === category) &&
		(!size || card.size === size),
	);
	const hasFilters = Boolean(query || category || size);

	return (
		<main className="studio-page studio-shop">
			<StudioHeader locale={locale} section="shop" languageTarget={(code) => localeUrl(code, `/${t(code, 'shop.path')}`)}
				selection={SHOP_ENABLED && <CartUI locale={locale} items={cart.items} setItems={cart.setItems} />} />
			<div className="studio-catalog">
				<div className="studio-shop-head">
					<div>
						<h1>{t(locale, 'shop.page.title')}</h1>
						<p>{t(locale, 'shop.page.description')}</p>
					</div>
					{cards.length > 0 && (
						<form className="studio-filters" role="search" onSubmit={(event) => event.preventDefault()}>
							<label className="studio-search">
								<span className="sr-only">{copy.search}</span>
								<input type="search" name="q" value={query} placeholder={copy.search} autoComplete="off"
									onChange={(event) => apply({ q: event.target.value, category, size })} />
							</label>
							<div className="studio-filter-options">
								<button type="button" className="studio-filter-all" data-active={!hasFilters}
									onClick={() => apply({ q: '', category: '', size: '' })}>{copy.all}</button>
								<label className="studio-filter-select" data-active={Boolean(category)}>
									<span className="sr-only">{copy.category}</span>
									<select name="category" value={category} onChange={(event) => apply({ q: query, category: event.target.value, size })}>
										<option value="">{copy.category}</option>
										{PRESENT_CATEGORIES.map((option) => <option value={option} key={option}>{categoryLabel(option, locale)}</option>)}
									</select>
								</label>
								<label className="studio-filter-select" data-active={Boolean(size)}>
									<span className="sr-only">{copy.size}</span>
									<select name="size" value={size} disabled={PRESENT_SIZES.length === 0} onChange={(event) => apply({ q: query, category, size: event.target.value })}>
										<option value="">{copy.size}</option>
										{PRESENT_SIZES.map((option) => <option value={option} key={option}>{sizeLabel(option, locale)}</option>)}
									</select>
								</label>
							</div>
						</form>
					)}
				</div>
				{cards.length === 0 ? <p className="studio-count">{t(locale, 'shop.empty')}</p> : (
					<>
						<p className="studio-count" role="status">{COUNT_LABELS[locale](visible.length)}</p>
						{visible.length === 0 && <p className="studio-filter-empty">{copy.empty}</p>}
						<section className="studio-grid" aria-label={t(locale, 'shop.page.title')}>
							{visible.map((card, index) => (
								<article key={card.id} className="studio-card" data-piece={card.id} data-category={card.category}>
									<Link to={card.href}>
										<StudioImage file={card.src} alt={card.alt} locale={locale} priority={index === 0}
											sizes="(max-width: 760px) 65vw, (max-width: 1600px) 24vw, 380px" />
										<h2>{card.title}</h2>
										<div className="studio-card-meta">
											<span>{SHOP_ENABLED && card.status === 'inquiry' ? t(locale, 'studio.price_inquiry') : card.statusLabel}</span>
											{SHOP_ENABLED && card.price !== undefined && <span className="studio-card-price">{shopPrice(card.price, locale)}</span>}
										</div>
									</Link>
								</article>
							))}
						</section>
					</>
				)}
			</div>
			<Footer locale={locale} studio>
				{DEV_EDITOR && <Link to={pieceEditorUrl(locale, 'add')}>{t(locale, 'editor.add')}</Link>}
			</Footer>
		</main>
	);
}

export function ShopJournal({ locale, work }: { locale: Locale; work: Work }) {
	const title = work.title[locale];
	const description = work.description[locale];
	const shop = work.shop;
	const related = getRelatedWorks(work, works);
	const cart = useCart();
	const added = cart.items.includes(work.id);
	const [front, ...otherImages] = work.images;
	const lateral = otherImages.find((image) => image.file.endsWith('/setrillera-ergonomica-blava-04'));
	const secondary = lateral ?? otherImages[0];
	const remaining = otherImages.filter((image) => image !== secondary);
	const canSelect = SHOP_ENABLED && shop.status !== 'sold' && shop.status !== 'reserved';

	return (
		<main className="studio-page studio-detail">
			<StudioHeader locale={locale} section="shop" detail
				languageTarget={(code) => localeUrl(code, `/${t(code, 'shop.path')}/${t(code, 'shop.article.path')}/${getSlug(work, code)}`)}
				selection={SHOP_ENABLED && <CartUI locale={locale} items={cart.items} setItems={cart.setItems} />} />
			<div className="studio-back">
				<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}`)}><span aria-hidden="true">←</span> {t(locale, 'nav.shop')}</Link>
				{DEV_EDITOR && <Link to={pieceEditorUrl(locale, 'edit', work.id)}>{t(locale, 'editor.edit')}</Link>}
			</div>
			<article className="studio-piece" data-piece={work.id} data-category={work.category}>
				<header className="studio-piece-intro">
					<p className="studio-kicker">{work.made === 'hoji' ? t(locale, 'studio.hoji') : t(locale, 'work.made.llotja')}</p>
					<h1>{title}</h1>
					<div className="studio-piece-meta">
						{SHOP_ENABLED && shop.price !== undefined && <span className="studio-piece-price">{shopPrice(shop.price, locale)}</span>}
						<span className="studio-piece-status" data-status={shop.status}>{t(locale, `shop.status.${shop.status}` as TKey)}</span>
					</div>
				</header>
				<PiecePhotos locale={locale} front={front} secondary={secondary} category={work.category}
					caption={lateral ? t(locale, 'studio.side_view') : undefined} />
				<div className="studio-piece-details">
					<p className="studio-piece-description">{description}</p>
					{canSelect && (
						<>
							<div className="studio-piece-cta">
								<button type="button" className="studio-add" onClick={() => cart.toggle(work.id)} aria-pressed={added}>
									{t(locale, added ? 'studio.remove' : 'studio.add')}
								</button>
								{added && (
									<Link className="studio-go-to-form" to={localeUrl(locale, `/${t(locale, 'order.path')}/${t(locale, 'shop.contact.path')}`)}>
										{t(locale, 'shop.cart.go_to_form')} <span aria-hidden="true">→</span>
									</Link>
								)}
							</div>
							<p className="studio-piece-note">{t(locale, 'studio.selection_note')}</p>
						</>
					)}
					{shop.dimensions && (
						<dl className="studio-dimensions">
							<dt>{t(locale, 'shop.detail.dimensions')}</dt>
							<dd>{shop.dimensions}</dd>
						</dl>
					)}
					<div className="studio-piece-actions">
						<ShareButton title={title} text={description} locale={locale} />
						<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(work, locale)}`)}>{t(locale, 'gallery.view_in_gallery')} →</Link>
					</div>
				</div>
			</article>
			<MorePiecePhotos locale={locale} images={remaining} />
			{related.length > 0 && <RelatedPieces pieces={related} category={work.category} locale={locale} />}
			<Footer locale={locale} studio />
		</main>
	);
}

export function RelatedPieces({ pieces, category, locale }: { pieces: readonly Work[]; category?: Work['category']; locale: Locale }) {
	const copy = {
		ca: { eyebrow: 'També et pot interessar', title: 'Peces que dialoguen amb aquesta', view: 'Veure la peça' },
		es: { eyebrow: 'También te puede interesar', title: 'Piezas que dialogan con esta', view: 'Ver la pieza' },
		en: { eyebrow: 'You may also like', title: 'Pieces that speak to this one', view: 'View piece' },
	} as const;
	const labels = copy[locale];
	const heading = category
		? `${locale === 'ca' ? 'Més' : locale === 'es' ? 'Más' : 'More'} ${categoryLabel(category, locale).toLocaleLowerCase(locale)}`
		: labels.title;
	return (
		<section className="studio-related" aria-labelledby="related-title">
			<div className="studio-related-head">
				<p className="studio-kicker">{labels.eyebrow}</p>
				<h2 id="related-title">{heading}</h2>
			</div>
			<ul className="studio-related-grid">
				{pieces.map((piece) => (
					<li className="studio-related-card" key={piece.id} data-category={piece.category}>
						<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(piece, locale)}`)} aria-label={`${piece.title[locale]} — ${labels.view}`}>
							<StudioImage file={piece.images[0].file} alt={piece.images[0].alt[locale]} locale={locale}
								sizes="(max-width: 760px) 78vw, (max-width: 1600px) 28vw, 420px" />
							<div className="studio-related-meta">
								<h3>{piece.title[locale]}</h3>
								<span className="studio-related-action">{labels.view} <span aria-hidden="true">→</span></span>
							</div>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

export function ShopContact({ locale }: { locale: Locale }) {
	const shopHref = localeUrl(locale, `/${t(locale, 'shop.path')}`);
	const cart = useCart();
	const selected = cart.items.map((id) => works.find((work) => work.id === id)).filter((work): work is Work => Boolean(work));

	return (
		<main className="studio-page studio-request">
			<StudioHeader locale={locale} section="shop" detail
				languageTarget={(code) => localeUrl(code, `/${t(code, 'order.path')}/${t(code, 'shop.contact.path')}`)} />
			<div className="studio-back">
				<Link to={shopHref}><span aria-hidden="true">←</span> {t(locale, 'shop.contact.back')}</Link>
			</div>
			{SHOP_ENABLED ? (
				<article className="studio-request-layout">
					<div className="studio-request-intro">
						<header className="studio-archive-intro">
							<h1>{t(locale, 'shop.form.title')}</h1>
							{selected.length > 0 && <p>{t(locale, 'shop.form.lead')}</p>}
						</header>
						<section className="studio-request-selection" aria-labelledby="request-selection">
							<div className="studio-request-selection-head">
								<h2 id="request-selection">{t(locale, 'shop.cart.title')}</h2>
								{selected.length > 0 && <button className="cart-clear" type="button" onClick={() => cart.setItems([])}>{t(locale, 'shop.cart.clear')}</button>}
							</div>
							{selected.length > 0 ? (
								<ul className="studio-request-items">
									{selected.map((work) => <li key={work.id}>{work.title[locale]}</li>)}
								</ul>
							) : <p>{t(locale, 'shop.cart.empty')}</p>}
						</section>
					</div>
					<InquiryForm locale={locale} selected={selected} onSuccess={() => cart.setItems([])} />
				</article>
			) : (
				<article className="studio-request-layout">
					<header className="studio-archive-intro">
						<h1>{t(locale, 'shop.contact.title')}</h1>
						<p>{t(locale, 'shop.contact.fallback')}</p>
						<a className="studio-archive-link" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">Instagram <span aria-hidden="true">↗</span></a>
					</header>
					<meta httpEquiv="refresh" content={`0;url=${shopHref}`} />
					<script dangerouslySetInnerHTML={{ __html: `window.location.replace(${JSON.stringify(shopHref)});` }} />
				</article>
			)}
			<Footer locale={locale} studio />
		</main>
	);
}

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
