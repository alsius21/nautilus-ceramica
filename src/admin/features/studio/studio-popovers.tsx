import React from 'react';
import { X } from 'lucide-react';
import type { ExhibitionContent, FeaturedSlot, ShopStatus, WorkContent } from '@/lib/content';
import { PIECE_CATEGORIES, PIECE_SIZES } from '@/lib/shop-discovery';
import { SHOP_STATUS_LABELS } from '../../lib/utils';
import { AdminDialog } from '../../ui/admin-dialog';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader } from '../../ui/card';
import { Checkbox, CheckboxRow } from '../../ui/checkbox';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';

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
	const mode =
		panel === 'kicker' && activeWork
			? 'kicker'
			: panel === 'shop' && activeWork
				? 'shop'
				: panel === 'url' && activeExhibition
					? 'url'
					: null;

	const meta = {
		kicker: { aria: 'Origen i data de la peça', title: 'Origen i data' },
		shop: { aria: 'Botiga, categoria i mides', title: 'Botiga i fitxa tècnica' },
		url: { aria: 'Enllaç de l’exposició', title: 'Enllaç extern' },
	};

	return (
		<AdminDialog open={Boolean(mode)} onClose={onClose} ariaLabel={mode ? meta[mode].aria : 'Opcions'} variant="popover">
			{mode && (
				<Card className="max-h-[75dvh] overflow-y-auto border-accent/50 shadow-xl">
					<CardHeader className="items-center pb-3">
						<strong className="text-sm font-semibold text-foreground">{meta[mode].title}</strong>
						<Button variant="ghost" size="icon-sm" aria-label="Tancar" onClick={onClose}>
							<X className="size-4" aria-hidden="true" />
						</Button>
					</CardHeader>
					<CardContent className="space-y-3.5">
						{mode === 'kicker' && activeWork && (
							<>
								<label className="block space-y-1.5">
									<Label>Taller / Eyebrow</Label>
									<NativeSelect
										value={activeWork.made}
										onChange={(e) => onPatchWork((w) => ({ ...w, made: e.target.value as 'hoji' | 'llotja' }))}
									>
										<option value="hoji">Taller de Hoji</option>
										<option value="llotja">La Llotja</option>
									</NativeSelect>
								</label>
								<label className="block space-y-1.5">
									<Label>Data de fabricació (opcional)</Label>
									<Input
										type="date"
										value={activeWork.madeAt ?? ''}
										onChange={(e) => onPatchWork((w) => ({ ...w, madeAt: e.target.value || undefined }))}
									/>
								</label>
								<label className="block space-y-1.5">
									<Label>Portada</Label>
									<NativeSelect
										value={activeWork.featuredSlot ?? ''}
										onChange={(e) =>
											onPatchWork((w) => ({ ...w, featuredSlot: (e.target.value || undefined) as FeaturedSlot | undefined }))
										}
									>
										<option value="">Cap</option>
										<option value="primary">Imatge principal</option>
										<option value="secondary">Imatge secundària</option>
									</NativeSelect>
								</label>
							</>
						)}

						{mode === 'shop' && activeWork && (
							<>
								<CheckboxRow>
									<Checkbox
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
								</CheckboxRow>
								<div className="grid grid-cols-2 gap-3">
									<label className="block space-y-1.5">
										<Label>Estat botiga</Label>
										<NativeSelect
											value={activeWork.shop.status}
											onChange={(e) =>
												onPatchWork((w) => ({ ...w, shop: { ...w.shop, status: e.target.value as ShopStatus } }))
											}
										>
											{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((k) => (
												<option key={k} value={k}>{SHOP_STATUS_LABELS[k]}</option>
											))}
										</NativeSelect>
									</label>
									<label className="block space-y-1.5">
										<Label>Preu (€)</Label>
										<Input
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
								<label className="block space-y-1.5">
									<Label>Mides</Label>
									<Input
										value={activeWork.shop.dimensions ?? ''}
										placeholder="Ø 12 · 20 cm"
										onChange={(e) =>
											onPatchWork((w) => ({ ...w, shop: { ...w.shop, dimensions: e.target.value || undefined } }))
										}
									/>
								</label>
								<div className="grid grid-cols-2 gap-3">
									<label className="block space-y-1.5">
										<Label>Categoria</Label>
										<NativeSelect
											value={activeWork.category ?? ''}
											onChange={(e) =>
												onPatchWork((w) => ({ ...w, category: (e.target.value || undefined) as WorkContent['category'] }))
											}
										>
											<option value="">Cap</option>
											{PIECE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
										</NativeSelect>
									</label>
									<label className="block space-y-1.5">
										<Label>Mida</Label>
										<NativeSelect
											value={activeWork.size ?? ''}
											onChange={(e) =>
												onPatchWork((w) => ({ ...w, size: (e.target.value || undefined) as WorkContent['size'] }))
											}
										>
											<option value="">Cap</option>
											{PIECE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
										</NativeSelect>
									</label>
								</div>
							</>
						)}

						{mode === 'url' && activeExhibition && (
							<label className="block space-y-1.5">
								<Label>URL de la mostra (opcional)</Label>
								<Input
									type="url"
									spellCheck={false}
									value={activeExhibition.url ?? ''}
									placeholder="https://…"
									onChange={(e) => onPatchExhibition((ex) => ({ ...ex, url: e.target.value || undefined }))}
								/>
							</label>
						)}

						<Button variant="default" className="w-full" onClick={onClose}>Fet</Button>
					</CardContent>
				</Card>
			)}
		</AdminDialog>
	);
}
