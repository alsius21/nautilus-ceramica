import React from 'react';
import { X } from 'lucide-react';
import type { ExhibitionContent } from '@/lib/content';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader } from '../../ui/card';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';

export function StudioUrlPopover({
	exhibition,
	onPatchExhibition,
	onClose,
}: {
	exhibition: ExhibitionContent;
	onPatchExhibition: (updater: (curr: ExhibitionContent) => ExhibitionContent) => void;
	onClose: () => void;
}) {
	return (
		<Card className="max-h-[75dvh] overflow-y-auto border-accent/50 shadow-xl">
			<CardHeader className="items-center pb-3">
				<strong className="text-sm font-semibold text-foreground">Enllaç extern</strong>
				<Button variant="ghost" size="icon-sm" aria-label="Tancar" onClick={onClose}>
					<X className="size-4" aria-hidden="true" />
				</Button>
			</CardHeader>
			<CardContent className="space-y-3.5">
				<label className="block space-y-1.5">
					<Label>URL de la mostra (opcional)</Label>
					<Input
						type="url"
						spellCheck={false}
						value={exhibition.url ?? ''}
						placeholder="https://…"
						onChange={(e) => onPatchExhibition((ex) => ({ ...ex, url: e.target.value || undefined }))}
					/>
				</label>
				<Button variant="default" className="w-full" onClick={onClose}>Fet</Button>
			</CardContent>
		</Card>
	);
}
