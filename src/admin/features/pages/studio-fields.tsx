import React from 'react';
import type { StudioSettings } from '@/lib/content';
import { LOCALE_NAMES, LOCALES } from '../../lib/constants';
import { Checkbox, CheckboxRow } from '../../ui/checkbox';
import { PageTextField } from './page-text-field';

export function StudioFields({
	value,
	onChange,
}: {
	value: StudioSettings;
	onChange: (next: StudioSettings) => void;
}) {
	return (
		<div className="space-y-5">
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<PageTextField label="Nom de marca" value={value.brandName} onChange={(brandName) => onChange({ ...value, brandName })} />
				<PageTextField label="Correu de contacte" type="email" value={value.contactEmail} onChange={(contactEmail) => onChange({ ...value, contactEmail })} />
			</div>
			<PageTextField label="URL d’Instagram" type="url" value={value.instagramUrl} onChange={(instagramUrl) => onChange({ ...value, instagramUrl })} />
			<CheckboxRow>
				<Checkbox checked={value.shopEnabled} onChange={(e) => onChange({ ...value, shopEnabled: e.target.checked })} />
				<span>Botiga pública activa (mostra preus, selecció i formulari)</span>
			</CheckboxRow>
			<div className="space-y-3">
				{LOCALES.map((code) => (
					<div key={code} className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
						<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground m-0">
							Avís botiga tancada ({LOCALE_NAMES[code]})
						</p>
						<PageTextField
							locale={code}
							label="Títol"
							value={value.shopDisabledTitle[code]}
							onChange={(v) => onChange({ ...value, shopDisabledTitle: { ...value.shopDisabledTitle, [code]: v } })}
						/>
						<PageTextField
							locale={code}
							label="Descripció"
							multiline
							value={value.shopDisabledDescription[code]}
							onChange={(v) => onChange({ ...value, shopDisabledDescription: { ...value.shopDisabledDescription, [code]: v } })}
						/>
					</div>
				))}
			</div>
		</div>
	);
}
