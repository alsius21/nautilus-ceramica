import React from 'react';
import { ImageManager, type EditablePhoto } from '../../ImageManager';
import { AdminDialog } from '../../ui/AdminDialog';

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
			<div className="studio-modal-dialog">
				<div className="admin-toolbar" style={{ marginBottom: 0 }}>
					<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>
						Fotografies ({photos.length})
					</h2>
					<button type="button" className="btn btn-primary" onClick={onClose}>
						Fet
					</button>
				</div>
				<ImageManager photos={photos} onChange={onChangePhotos} />
			</div>
		</AdminDialog>
	);
}
