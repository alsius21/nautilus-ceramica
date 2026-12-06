import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CartUI, Footer, InquiryForm, StudioHeader, StudioImage } from '../components';
import {
	IMG_NO_DIMS,
	IMG_SQUARE,
	IMG_TALL,
	IMG_WIDE,
	LONG_COPY,
	makeManyWorks,
	makeSnapshot,
	syntheticImageResolver,
} from './fixtures';

const meta = {
	title: '1. Components',
	parameters: {
		layout: 'fullscreen',
		resolveImageUrl: syntheticImageResolver,
	},
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const StudioImageTall9x20: Story = {
	render: () => (
		<main className="studio-page" style={{ padding: '1.5rem' }}>
			<div style={{ maxWidth: '18rem' }}>
				<StudioImage image={IMG_TALL('img-tall')} locale="ca" sizes="288px" priority />
			</div>
		</main>
	),
};

export const StudioImageSquare: Story = {
	render: () => (
		<main className="studio-page" style={{ padding: '1.5rem' }}>
			<div style={{ maxWidth: '18rem' }}>
				<StudioImage image={IMG_SQUARE('img-square')} locale="ca" sizes="288px" />
			</div>
		</main>
	),
};

export const StudioImageWide21x9: Story = {
	render: () => (
		<main className="studio-page" style={{ padding: '1.5rem' }}>
			<div style={{ maxWidth: '34rem' }}>
				<StudioImage image={IMG_WIDE('img-wide')} locale="ca" sizes="544px" />
			</div>
		</main>
	),
};

export const StudioImageMissingDimensions: Story = {
	render: () => (
		<main className="studio-page" style={{ padding: '1.5rem' }}>
			<div style={{ maxWidth: '24rem' }}>
				<StudioImage image={IMG_NO_DIMS('img-nodims')} locale="ca" sizes="384px" />
			</div>
		</main>
	),
};

export const HeaderDefault: Story = {
	render: () => (
		<main className="studio-page">
			<StudioHeader locale="ca" languageTarget={(code) => `/${code}/`} />
		</main>
	),
};

export const HeaderMobileMenuOpenWithCart: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(4) }),
	},
	render: () => (
		<main className="studio-page" style={{ minHeight: '28rem' }}>
			<StudioHeader
				locale="ca"
				section="shop"
				defaultOpen
				languageTarget={(code) => `/${code}/botiga/`}
				selection={<CartUI locale="ca" items={['peca-1', 'peca-2']} setItems={() => {}} />}
			/>
		</main>
	),
};

export const HeaderLongBrandDark: Story = {
	parameters: {
		theme: 'dark',
		locale: 'es',
		snapshot: makeSnapshot({
			works: makeManyWorks(3),
			studio: { ...makeSnapshot().studio, brandName: LONG_COPY.brand },
		}),
	},
	render: () => (
		<main className="studio-page">
			<StudioHeader
				locale="es"
				section="gallery"
				languageTarget={(code) => `/${code}/`}
				selection={<CartUI locale="es" items={['peca-1']} setItems={() => {}} />}
			/>
		</main>
	),
};

export const CartEmptyOpen: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(3) }),
	},
	render: () => (
		<main className="studio-page" style={{ padding: '2rem' }}>
			<CartUI locale="ca" items={[]} setItems={() => {}} defaultOpen />
		</main>
	),
};

export const CartOneItemOpen: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(3) }),
	},
	render: () => (
		<main className="studio-page" style={{ padding: '2rem' }}>
			<CartUI locale="ca" items={['peca-2']} setItems={() => {}} defaultOpen />
		</main>
	),
};

export const CartManyItemsLongTitlesOpen: Story = {
	parameters: {
		snapshot: makeSnapshot({ works: makeManyWorks(12, true) }),
	},
	render: () => (
		<main className="studio-page" style={{ padding: '2rem' }}>
			<CartUI
				locale="ca"
				items={Array.from({ length: 12 }, (_, idx) => `peca-${idx + 1}`)}
				setItems={() => {}}
				defaultOpen
			/>
		</main>
	),
};

export const InquiryFormEmptySelection: Story = {
	render: () => (
		<main className="studio-page" style={{ padding: 'var(--gutter)' }}>
			<InquiryForm locale="ca" selected={[]} onSuccess={() => {}} />
		</main>
	),
};

export const InquiryFormManySelectedDark: Story = {
	parameters: { theme: 'dark', locale: 'en' },
	render: () => (
		<main className="studio-page" style={{ padding: 'var(--gutter)' }}>
			<InquiryForm locale="en" selected={makeManyWorks(12, true)} onSuccess={() => {}} />
		</main>
	),
};

export const FooterDefault: Story = {
	render: () => (
		<main className="studio-page">
			<Footer locale="ca" studio />
		</main>
	),
};

export const FooterSpanishDark: Story = {
	parameters: { theme: 'dark', locale: 'es' },
	render: () => (
		<main className="studio-page">
			<Footer locale="es" studio />
		</main>
	),
};
