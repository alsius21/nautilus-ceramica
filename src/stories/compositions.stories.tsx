import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MorePiecePhotos, PiecePhotos, RelatedPieces } from '../components';
import {
	IMG_LANDSCAPE,
	IMG_NO_DIMS,
	IMG_PORTRAIT,
	IMG_SQUARE,
	IMG_TALL,
	IMG_WIDE,
	LONG_COPY,
	makeWork,
	syntheticImageResolver,
} from './fixtures';

const meta = {
	title: '2. Compositions',
	parameters: {
		layout: 'fullscreen',
		resolveImageUrl: syntheticImageResolver,
	},
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PiecePhotosSingleTall9x20: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece" data-category="bottle">
				<PiecePhotos locale="ca" front={IMG_TALL('single-tall')} category="bottle" />
			</article>
		</main>
	),
};

export const PiecePhotosSingleSquare: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece" data-category="bowl">
				<PiecePhotos locale="ca" front={IMG_SQUARE('single-square')} category="bowl" />
			</article>
		</main>
	),
};

export const PiecePhotosSingleWide21x9: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece" data-category="sculpture">
				<PiecePhotos locale="ca" front={IMG_WIDE('single-wide')} category="sculpture" />
			</article>
		</main>
	),
};

export const PiecePhotosPairTall9x20: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece" data-category="bottle">
				<PiecePhotos
					locale="ca"
					front={IMG_TALL('pair-front')}
					secondary={IMG_TALL('pair-side')}
					caption="Vista lateral de prova"
					category="bottle"
				/>
			</article>
		</main>
	),
};

export const PiecePhotosPairWide21x9: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece" data-category="sculpture">
				<PiecePhotos
					locale="ca"
					front={IMG_WIDE('pair-wide')}
					secondary={IMG_SQUARE('pair-wide-side')}
					caption="Detall lateral sense desbordar"
					category="sculpture"
				/>
			</article>
		</main>
	),
};

export const PiecePhotosEmptyGuard: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<article className="studio-piece">
				<PiecePhotos locale="ca" front={undefined} />
			</article>
		</main>
	),
};

export const MorePiecePhotosEmpty: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<MorePiecePhotos locale="ca" images={[]} />
		</main>
	),
};

export const MorePiecePhotosOneTall9x20: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<MorePiecePhotos locale="ca" images={[IMG_TALL('more-one')]} />
		</main>
	),
};

export const MorePiecePhotosTwoTall9x20BugCase: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<MorePiecePhotos locale="ca" images={[IMG_TALL('bug-case-02'), IMG_TALL('bug-case-03')]} />
		</main>
	),
};

export const MorePiecePhotosThreeOddMixed: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<MorePiecePhotos locale="ca" images={[IMG_TALL('odd-1'), IMG_WIDE('odd-2'), IMG_SQUARE('odd-3')]} />
		</main>
	),
};

export const MorePiecePhotosManyMixedAndNoDims: Story = {
	render: () => (
		<main className="studio-page" style={{ paddingBlock: '1.5rem' }}>
			<MorePiecePhotos
				locale="ca"
				images={[
					IMG_TALL('m1'),
					IMG_PORTRAIT('m2'),
					IMG_SQUARE('m3'),
					IMG_LANDSCAPE('m4'),
					IMG_WIDE('m5'),
					IMG_NO_DIMS('m6'),
				]}
			/>
		</main>
	),
};

export const RelatedPiecesEmpty: Story = {
	render: () => (
		<main className="studio-page">
			<RelatedPieces pieces={[]} locale="ca" />
		</main>
	),
};

export const RelatedPiecesOneTall: Story = {
	render: () => (
		<main className="studio-page">
			<RelatedPieces
				pieces={[makeWork('rel-1', { category: 'bottle', images: [IMG_TALL('rel-1')] })]}
				category="bottle"
				locale="ca"
			/>
		</main>
	),
};

export const RelatedPiecesTwo: Story = {
	render: () => (
		<main className="studio-page">
			<RelatedPieces
				pieces={[
					makeWork('rel-1', { category: 'vase', images: [IMG_TALL('rel-1')] }),
					makeWork('rel-2', { category: 'vase', images: [IMG_SQUARE('rel-2')] }),
				]}
				category="vase"
				locale="es"
			/>
		</main>
	),
};

export const RelatedPiecesThreeMixed: Story = {
	render: () => (
		<main className="studio-page">
			<RelatedPieces
				pieces={[
					makeWork('rel-1', { category: 'bottle', images: [IMG_TALL('rel-1')] }),
					makeWork('rel-2', { category: 'bottle', images: [IMG_WIDE('rel-2')] }),
					makeWork('rel-3', { category: 'bottle', images: [IMG_SQUARE('rel-3')] }),
				]}
				category="bottle"
				locale="ca"
			/>
		</main>
	),
};

export const RelatedPiecesManyLongCopy: Story = {
	render: () => (
		<main className="studio-page">
			<RelatedPieces
				pieces={[1, 2, 3, 4, 5, 6].map((n) =>
					makeWork(`rel-${n}`, {
						category: 'bowl',
						title: LONG_COPY.title,
						images: [n % 2 === 0 ? IMG_TALL(`rel-${n}`) : IMG_WIDE(`rel-${n}`)],
					}),
				)}
				category="bowl"
				locale="en"
			/>
		</main>
	),
};
