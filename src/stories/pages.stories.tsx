import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
	About,
	CookiePolicy,
	ExhibitionJournal,
	Exhibitions,
	Gallery,
	LegalNotice,
	NotFound,
	Shop,
	ShopContact,
	ShopJournal,
	Welcome,
	WorkJournal,
} from '../components';
import { defaultSnapshot } from '@/lib/content';
import {
	IMG_LANDSCAPE,
	IMG_NO_DIMS,
	IMG_PORTRAIT,
	IMG_SQUARE,
	IMG_TALL,
	IMG_WIDE,
	LONG_COPY,
	makeExhibition,
	makeManyWorks,
	makeSnapshot,
	makeWork,
	syntheticImageResolver,
	text,
} from './fixtures';

const meta = {
	title: '3. Pages',
	parameters: {
		layout: 'fullscreen',
		resolveImageUrl: syntheticImageResolver,
	},
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const tallFourWork = makeWork('setrillera-tall', {
	category: 'bottle',
	size: 'medium',
	price: 45,
	status: 'available',
	dimensions: 'Ø 9 · 22 cm',
	madeAt: '2026-09-19',
	images: [IMG_TALL('tall-01'), IMG_TALL('tall-02'), IMG_TALL('tall-03'), IMG_TALL('tall-04')],
});

const mixedSixWork = makeWork('obra-mixta', {
	title: LONG_COPY.title,
	description: LONG_COPY.description,
	category: 'vase',
	size: 'large',
	price: 120,
	status: 'made_to_order',
	madeAt: '2026-10-02',
	images: [
		IMG_WIDE('mix-01'),
		IMG_SQUARE('mix-02'),
		IMG_TALL('mix-03'),
		IMG_PORTRAIT('mix-04'),
		IMG_LANDSCAPE('mix-05'),
		IMG_NO_DIMS('mix-06'),
	],
});

const bottleSnapshot = makeSnapshot({
	works: [
		tallFourWork,
		makeWork('botella-2', { category: 'bottle', images: [IMG_TALL('b2')] }),
		makeWork('botella-3', { category: 'bottle', images: [IMG_PORTRAIT('b3')] }),
		makeWork('botella-4', { category: 'bottle', images: [IMG_SQUARE('b4')] }),
	],
});

const longHomeSnapshot = makeSnapshot({
	works: makeManyWorks(4, true),
	home: {
		ca: {
			...defaultSnapshot.home.ca,
			title: 'Ceràmica\nartesanal viva',
			description: LONG_COPY.description.ca,
		},
		es: {
			...defaultSnapshot.home.es,
			title: 'Cerámica\nartesanal viva',
			description: LONG_COPY.description.es,
		},
		en: {
			...defaultSnapshot.home.en,
			title: 'Handmade\nstoneware studio',
			description: LONG_COPY.description.en,
		},
	},
});

export const HomeDefault: Story = {
	render: () => <Welcome locale="ca" />,
};

export const HomeEmptyWorks: Story = {
	parameters: { snapshot: makeSnapshot({ works: [] }) },
	render: () => <Welcome locale="ca" />,
};

export const HomeSingleTallWork: Story = {
	parameters: { snapshot: makeSnapshot({ works: [tallFourWork] }) },
	render: () => <Welcome locale="ca" />,
};

export const HomeLongCopySpanishDark: Story = {
	parameters: { snapshot: longHomeSnapshot, locale: 'es', theme: 'dark' },
	render: () => <Welcome locale="es" />,
};

export const GalleryEmpty: Story = {
	parameters: { snapshot: makeSnapshot({ works: [] }) },
	render: () => <Gallery locale="ca" />,
};

export const GallerySingleWork: Story = {
	parameters: { snapshot: makeSnapshot({ works: [tallFourWork] }) },
	render: () => <Gallery locale="ca" />,
};

export const GalleryOddFiveMixedRatios: Story = {
	parameters: { snapshot: makeSnapshot({ works: makeManyWorks(5, false) }) },
	render: () => <Gallery locale="ca" />,
};

export const GalleryManyTwelveLongCopy: Story = {
	parameters: { snapshot: makeSnapshot({ works: makeManyWorks(12, true) }) },
	render: () => <Gallery locale="ca" />,
};

export const WorkJournalSingleSquare: Story = {
	render: () => <WorkJournal locale="ca" work={makeWork('one-sq', { category: 'plate', images: [IMG_SQUARE('one-sq')] })} />,
};

export const WorkJournalFourTall9x20: Story = {
	render: () => <WorkJournal locale="ca" work={tallFourWork} />,
};

export const WorkJournalManyMixedDark: Story = {
	parameters: { theme: 'dark' },
	render: () => <WorkJournal locale="ca" work={mixedSixWork} />,
};

export const ShopEmpty: Story = {
	parameters: { snapshot: makeSnapshot({ works: [] }), initialPath: '/botiga/' },
	render: () => <Shop locale="ca" />,
};

export const ShopSinglePiece: Story = {
	parameters: { snapshot: makeSnapshot({ works: [tallFourWork] }), initialPath: '/botiga/' },
	render: () => <Shop locale="ca" />,
};

export const ShopFilterZeroMatches: Story = {
	parameters: { snapshot: bottleSnapshot, initialPath: '/botiga/?q=inexistent' },
	render: () => <Shop locale="ca" />,
};

export const ShopDisabled: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(4), studio: { ...defaultSnapshot.studio, shopEnabled: false } }),
		initialPath: '/botiga/',
	},
	render: () => <Shop locale="ca" />,
};

export const ShopManyTwelveSpanish: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(12, true) }),
		locale: 'es',
		initialPath: '/es/tienda/',
	},
	render: () => <Shop locale="es" />,
};

export const ShopManyTwelveEnglishDark: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(12, true) }),
		locale: 'en',
		theme: 'dark',
		initialPath: '/en/shop/',
	},
	render: () => <Shop locale="en" />,
};

export const ShopJournalSingleInquiry: Story = {
	parameters: { snapshot: makeSnapshot({ works: [tallFourWork] }) },
	render: () => (
		<ShopJournal
			locale="ca"
			work={makeWork('juicer-1', { category: 'juicer', status: 'inquiry', images: [IMG_SQUARE('juicer-1')] })}
		/>
	),
};

export const ShopJournalFourTall9x20: Story = {
	parameters: { snapshot: bottleSnapshot },
	render: () => <ShopJournal locale="ca" work={tallFourWork} />,
};

export const ShopJournalSoldNoDimensions: Story = {
	parameters: { snapshot: bottleSnapshot },
	render: () => (
		<ShopJournal
			locale="ca"
			work={makeWork('sold-work', {
				category: 'bottle',
				status: 'sold',
				price: undefined,
				dimensions: undefined,
				images: [IMG_TALL('sold-1'), IMG_TALL('sold-2'), IMG_TALL('sold-3')],
			})}
		/>
	),
};

export const ShopJournalManyMixedCartDark: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: [mixedSixWork, ...makeManyWorks(4)] }),
		theme: 'dark',
		cartIds: [mixedSixWork.id],
	},
	render: () => <ShopJournal locale="ca" work={mixedSixWork} />,
};

export const ExhibitionsEmpty: Story = {
	parameters: { snapshot: makeSnapshot({ exhibitions: [] }) },
	render: () => <Exhibitions locale="ca" />,
};

export const ExhibitionsSingleWide: Story = {
	parameters: {
		snapshot: makeSnapshot({
			exhibitions: [makeExhibition('expo-wide', { images: [IMG_WIDE('expo-wide-cover')] })],
		}),
	},
	render: () => <Exhibitions locale="ca" />,
};

export const ExhibitionsTallCoverOddThumbs: Story = {
	parameters: {
		snapshot: makeSnapshot({
			exhibitions: [
				makeExhibition('expo-tall', {
					venue: LONG_COPY.venue,
					title: LONG_COPY.title,
					url: 'https://argilla.cat/',
					images: [IMG_TALL('expo-tall-cover'), IMG_SQUARE('t1'), IMG_TALL('t2'), IMG_WIDE('t3')],
				}),
			],
		}),
	},
	render: () => <Exhibitions locale="ca" />,
};

export const ExhibitionsManyMixed: Story = {
	parameters: {
		snapshot: makeSnapshot({
			exhibitions: [
				makeExhibition('expo-1', {
					images: [IMG_LANDSCAPE('e1-0'), IMG_SQUARE('e1-1'), IMG_TALL('e1-2'), IMG_WIDE('e1-3'), IMG_PORTRAIT('e1-4'), IMG_NO_DIMS('e1-5')],
				}),
				makeExhibition('expo-2', {
					images: [IMG_TALL('e2-0'), IMG_SQUARE('e2-1')],
				}),
				makeExhibition('expo-3', {
					images: [IMG_WIDE('e3-0')],
				}),
			],
		}),
	},
	render: () => <Exhibitions locale="ca" />,
};

export const ExhibitionJournalSingleWide: Story = {
	render: () => (
		<ExhibitionJournal
			locale="ca"
			exhibition={makeExhibition('single-wide', { url: 'https://argilla.cat/', images: [IMG_WIDE('ex-w')] })}
		/>
	),
};

export const ExhibitionJournalManyTallAndWide: Story = {
	render: () => (
		<ExhibitionJournal
			locale="ca"
			exhibition={makeExhibition('many-ex', {
				venue: LONG_COPY.venue,
				title: LONG_COPY.title,
				description: LONG_COPY.description,
				images: [IMG_TALL('ex-1'), IMG_PORTRAIT('ex-2'), IMG_WIDE('ex-3'), IMG_SQUARE('ex-4')],
			})}
		/>
	),
};

export const ShopContactEmptyCart: Story = {
	parameters: { snapshot: makeSnapshot({ works: makeManyWorks(3) }), cartIds: [] },
	render: () => <ShopContact locale="ca" />,
};

export const ShopContactManyCart: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(12, true) }),
		cartIds: Array.from({ length: 12 }, (_, idx) => `peca-${idx + 1}`),
	},
	render: () => <ShopContact locale="ca" />,
};

export const ShopContactDisabled: Story = {
	parameters: {
		snapshot: makeSnapshot({ studio: { ...defaultSnapshot.studio, shopEnabled: false } }),
	},
	render: () => <ShopContact locale="ca" />,
};

export const AboutLongCopy: Story = {
	parameters: {
		snapshot: makeSnapshot({
			about: {
				...defaultSnapshot.about,
				ca: {
					...defaultSnapshot.about.ca,
					title: 'Sobre Zara Castillo Martínez',
					lead: LONG_COPY.description.ca,
					s1: { title: text('El procés').ca, body: `${LONG_COPY.description.ca} ${LONG_COPY.description.ca}` },
				},
			},
		}),
	},
	render: () => <About locale="ca" />,
};

export const LegalNoticeDark: Story = {
	parameters: { theme: 'dark' },
	render: () => <LegalNotice locale="ca" />,
};

export const CookiePolicyEnglish: Story = {
	parameters: { locale: 'en' },
	render: () => <CookiePolicy locale="en" />,
};

export const NotFoundPage: Story = {
	render: () => <NotFound locale="ca" />,
};
