import React from 'react';
import type { ExhibitionContent, FeaturedSlot, ShopStatus, WorkContent } from '@/lib/content';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import { AdminDialog } from '../../ui/AdminDialog';
import { SHOP_STATUS_LABELS } from './studio-helpers';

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
				<div className="studio-popover-card stack-md">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Origen i data</strong>
						<button type="button" className="btn btn-quiet" onClick={onClose}>×</button>
					</div>
					<label className="field">
						<span className="field-label">Taller / Eyebrow</span>
						<select
							value={activeWork.made}
							onChange={(e) => onPatchWork((w) => ({ ...w, made: e.target.value as 'hoji' | 'llotja' }))}
						>
							<option value="hoji">Taller de Hoji</option>
							<option value="llotja">La Llotja</option>
						</select>
					</label>
					<label className="field">
						<span className="field-label">Data de fabricació (opcional)</span>
						<input
							type="date"
							value={activeWork.madeAt ?? ''}
							onChange={(e) => onPatchWork((w) => ({ ...w, madeAt: e.target.value || undefined }))}
						/>
					</label>
					<label className="field">
						<span className="field-label">Portada</span>
						<select
							value={activeWork.featuredSlot ?? ''}
							onChange={(e) =>
								onPatchWork((w) => ({ ...w, featuredSlot: (e.target.value || undefined) as FeaturedSlot | undefined }))
							}
						>
							<option value="">Cap</option>
							<option value="primary">Imatge principal</option>
							<option value="secondary">Imatge secundària</option>
						</select>
					</label>
					<button type="button" className="btn btn-primary" onClick={onClose}>Fet</button>
				</div>
			)}

			{openShop && activeWork && (
				<div className="studio-popover-card stack-md">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Botiga i fitxa tècnica</strong>
						<button type="button" className="btn btn-quiet" onClick={onClose}>×</button>
					</div>
					<label className="check-row">
						<input
							type="checkbox"
							checked={activeWork.shop.available}
							onChange={(e) =>
								onPatchWork((w) => ({
									...w,
									shop: {
										...w.shop,
										available: e.target.checked,
										status: e.target.checked && w.shop.status === 'sold' ? 'available' : w.shop.status,
									},
								}))
							}
						/>
						<span>Visible a la botiga</span>
					</label>
					<div className="grid-2">
						<label className="field">
							<span className="field-label">Estat botiga</span>
							<select
								value={activeWork.shop.status}
								onChange={(e) =>
									onPatchWork((w) => ({ ...w, shop: { ...w.shop, status: e.target.value as ShopStatus } }))
								}
							>
								{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((k) => (
									<option key={k} value={k}>{SHOP_STATUS_LABELS[k]}</option>
								))}
							</select>
						</label>
						<label className="field">
							<span className="field-label">Preu (€)</span>
							<input
								type="number"
								min="0"
								step="1"
								value={activeWork.shop.price ?? ''}
								placeholder="A consultar"
								onChange={(e) => {
									const raw = e.target.value.trim();
									const n = raw === '' ? undefined : Number(raw);
									onPatchWork((w) => ({
										...w,
										shop: { ...w.shop, price: n !== undefined && Number.isFinite(n) ? Math.round(n) : undefined },
									}));
								}}
							/>
						</label>
					</div>
					<label className="field">
						<span className="field-label">Mides</span>
						<input
							value={activeWork.shop.dimensions ?? ''}
							placeholder="Ø 12 · 20 cm"
							onChange={(e) =>
								onPatchWork((w) => ({ ...w, shop: { ...w.shop, dimensions: e.target.value || undefined } }))
							}
						/>
					</label>
					<div className="grid-2">
						<label className="field">
							<span className="field-label">Categoria</span>
							<select
								value={activeWork.category ?? ''}
								onChange={(e) =>
									onPatchWork((w) => ({ ...w, category: (e.target.value || undefined) as WorkContent['category'] }))
								}
							>
								<option value="">Cap</option>
								{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
							</select>
						</label>
						<label className="field">
							<span className="field-label">Mida</span>
							<select
								value={activeWork.size ?? ''}
								onChange={(e) =>
									onPatchWork((w) => ({ ...w, size: (e.target.value || undefined) as WorkContent['size'] }))
								}
							>
								<option value="">Cap</option>
								{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
							</select>
						</label>
					</div>
					<button type="button" className="btn btn-primary" onClick={onClose}>Fet</button>
				</div>
			)}

			{openUrl && activeExhibition && (
				<div className="studio-popover-card stack-md">
					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<strong>Enllaç extern</strong>
						<button type="button" className="btn btn-quiet" onClick={onClose}>×</button>
					</div>
					<label className="field">
						<span className="field-label">URL de la mostra (opcional)</span>
						<input
							type="url"
							spellCheck={false}
							value={activeExhibition.url ?? ''}
							placeholder="https://…"
							onChange={(e) => onPatchExhibition((ex) => ({ ...ex, url: e.target.value || undefined }))}
						/>
					</label>
					<button type="button" className="btn btn-primary" onClick={onClose}>Fet</button>
				</div>
			)}
		</AdminDialog>
	);
}
