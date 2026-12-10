import React from 'react';
import { X } from 'lucide-react';
import type { FeaturedSlot, WorkContent } from '@/lib/content';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader } from '../../ui/card';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';

export function StudioKickerPopover({
	work,
	onPatchWork,
	onClose,
}: {
	work: WorkContent;
	onPatchWork: (updater: (curr: WorkContent) => WorkContent) => void;
	onClose: () => void;
}) {
	return (
		<Card className="max-h-[75dvh] overflow-y-auto border-accent/50 shadow-xl">
			<CardHeader className="items-center pb-3">
				<strong className="text-sm font-semibold text-foreground">Origen i data</strong>
				<Button variant="ghost" size="icon-sm" aria-label="Tancar" onClick={onClose}>
					<X className="size-4" aria-hidden="true" />
				</Button>
			</CardHeader>
			<CardContent className="space-y-3.5">
				<label className="block space-y-1.5">
					<Label>Taller / Eyebrow</Label>
					<NativeSelect
						value={work.made}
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
						value={work.madeAt ?? ''}
						onChange={(e) => onPatchWork((w) => ({ ...w, madeAt: e.target.value || undefined }))}
					/>
				</label>
				<label className="block space-y-1.5">
					<Label>Portada</Label>
					<NativeSelect
						value={work.featuredSlot ?? ''}
						onChange={(e) =>
							onPatchWork((w) => ({ ...w, featuredSlot: (e.target.value || undefined) as FeaturedSlot | undefined }))
						}
					>
						<option value="">Cap</option>
						<option value="primary">Imatge principal</option>
						<option value="secondary">Imatge secundària</option>
					</NativeSelect>
				</label>
				<Button variant="default" className="w-full" onClick={onClose}>Fet</Button>
			</CardContent>
		</Card>
	);
}
