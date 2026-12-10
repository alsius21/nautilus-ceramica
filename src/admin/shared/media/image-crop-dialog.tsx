import React, { useRef } from 'react';
import { AdminDialog } from '../../ui/admin-dialog';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { resetCrop, resizedCrop, type CropDrag, type CropState } from './photo-helpers';

export function ImageCropDialog({
	crop,
	setCrop,
	cropBusy,
	cropError,
	onApply,
	onClose,
}: {
	crop: CropState | null;
	setCrop: React.Dispatch<React.SetStateAction<CropState | null>>;
	cropBusy: boolean;
	cropError: string;
	onApply: () => void;
	onClose: () => void;
}) {
	const dragRef = useRef<CropDrag | null>(null);

	return (
		<AdminDialog open={Boolean(crop)} onClose={onClose} ariaLabel="Retallar imatge" variant="modal">
			{crop && (
				<div className="w-full max-h-[90dvh] overflow-auto rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h3 className="font-display text-2xl font-normal m-0">Retallar imatge</h3>
						<SegmentedControl aria-label="Relació d'aspecte">
							{[
								[0, 'Lliure'],
								[1, '1:1'],
								[0.8, '4:5'],
								[0.75, '3:4'],
								[1.7778, '16:9'],
							].map(([aspect, label]) => (
								<SegmentedOption
									key={String(aspect)}
									active={crop.aspect === Number(aspect)}
									onClick={() => setCrop((curr) => (curr ? resetCrop({ ...curr, aspect: Number(aspect) }) : curr))}
								>
									{label}
								</SegmentedOption>
							))}
						</SegmentedControl>
					</div>
					<div className="crop-stage">
						<div className="crop-frame">
							<img
								src={crop.sourceUrl}
								alt=""
								crossOrigin="anonymous"
								draggable={false}
								onLoad={(e) => {
									const { clientWidth, clientHeight } = e.currentTarget;
									setCrop((curr) => (curr ? resetCrop(curr, clientWidth, clientHeight) : curr));
								}}
							/>
							<div
								className="crop-box"
								style={{ left: crop.box.x, top: crop.box.y, width: crop.box.w, height: crop.box.h }}
								onPointerDown={(e) => {
									const handle = (e.target as HTMLElement).dataset.handle ?? '';
									dragRef.current = {
										mode: handle ? 'resize' : 'move',
										corner: handle,
										startX: e.clientX,
										startY: e.clientY,
										box: { ...crop.box },
									};
									e.currentTarget.setPointerCapture(e.pointerId);
									e.preventDefault();
								}}
								onPointerMove={(e) => {
									const drag = dragRef.current;
									if (!drag) return;
									setCrop((curr) => {
										if (!curr) return curr;
										const dx = e.clientX - drag.startX;
										const dy = e.clientY - drag.startY;
										const box =
											drag.mode === 'move'
												? {
														...drag.box,
														x: Math.max(0, Math.min(curr.imgW - drag.box.w, drag.box.x + dx)),
														y: Math.max(0, Math.min(curr.imgH - drag.box.h, drag.box.y + dy)),
													}
												: resizedCrop(drag.corner, drag.box, dx, dy, curr.aspect, curr.imgW, curr.imgH);
										return { ...curr, box };
									});
								}}
								onPointerUp={(e) => {
									dragRef.current = null;
									if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
								}}
							>
								{['nw', 'ne', 'sw', 'se'].map((handle) => (
									<span className="crop-h" data-handle={handle} key={handle} />
								))}
							</div>
						</div>
					</div>
					{cropError && <Alert tone="error">{cropError}</Alert>}
					<div className="flex items-center justify-end gap-2">
						<Button variant="outline" onClick={onClose}>Cancel·lar</Button>
						<Button variant="default" disabled={cropBusy} onClick={onApply}>
							{cropBusy ? 'Processant…' : 'Aplicar retall'}
						</Button>
					</div>
				</div>
			)}
		</AdminDialog>
	);
}
