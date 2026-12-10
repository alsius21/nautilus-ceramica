import React from 'react';
import type { ExhibitionContent, WorkContent } from '@/lib/content';
import { AdminDialog } from '../../ui/admin-dialog';
import { StudioKickerPopover } from './studio-kicker-popover';
import { StudioShopPopover } from './studio-shop-popover';
import { StudioUrlPopover } from './studio-url-popover';

export function StudioPopovers({
	panel,
	activeWork,
	activeExhibition,
	onPatchWork,
	onPatchExhibition,
	onClose,
}: {
	panel: 'kicker' | 'shop' | 'url' | null;
	activeWork: WorkContent | null;
	activeExhibition: ExhibitionContent | null;
	onPatchWork: (updater: (curr: WorkContent) => WorkContent) => void;
	onPatchExhibition: (updater: (curr: ExhibitionContent) => ExhibitionContent) => void;
	onClose: () => void;
}) {
	const openKicker = panel === 'kicker' && Boolean(activeWork);
	const openShop = panel === 'shop' && Boolean(activeWork);
	const openUrl = panel === 'url' && Boolean(activeExhibition);
	const isOpen = openKicker || openShop || openUrl;
	const ariaLabel = openKicker
		? 'Origen i data de la peça'
		: openShop
			? 'Botiga, categoria i mides'
			: 'Enllaç de l’exposició';

	return (
		<AdminDialog open={isOpen} onClose={onClose} ariaLabel={ariaLabel} variant="popover">
			{openKicker && activeWork && (
				<StudioKickerPopover work={activeWork} onPatchWork={onPatchWork} onClose={onClose} />
			)}
			{openShop && activeWork && (
				<StudioShopPopover work={activeWork} onPatchWork={onPatchWork} onClose={onClose} />
			)}
			{openUrl && activeExhibition && (
				<StudioUrlPopover exhibition={activeExhibition} onPatchExhibition={onPatchExhibition} onClose={onClose} />
			)}
		</AdminDialog>
	);
}
