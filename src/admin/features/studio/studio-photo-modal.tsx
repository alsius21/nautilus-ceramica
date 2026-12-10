import React from 'react';
import { ImageManager, type EditablePhoto } from '../../shared/media/image-manager';
import { AdminDialog } from '../../ui/admin-dialog';
import { Button } from '../../ui/button';

export function StudioPhotoModal({
	open,
	photos,
	onChangePhotos,
	onClose,
}: {
	open: boolean;
	photos: EditablePhoto[];
	onChangePhotos: React.Dispatch<React.SetStateAction<EditablePhoto[]>>;
	onClose: () => void;
}) {
	return (
		<AdminDialog
			open={open}
			onClose={onClose}
			ariaLabel="Gestió de fotografies"
			variant="modal"
		>
			<div className="w-full max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="font-display text-2xl font-normal m-0 text-foreground">
						Fotografies ({photos.length})
					</h2>
					<Button variant="default" onClick={onClose}>
						Fet
					</Button>
				</div>
				<ImageManager photos={photos} onChange={onChangePhotos} />
			</div>
		</AdminDialog>
	);
}
