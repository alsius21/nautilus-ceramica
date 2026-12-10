import React, { useState } from 'react';
import { BookOpen, Plus, X } from 'lucide-react';
import type { Locale } from '@/i18n';
import { useDictionary } from '../../queries/spellcheck';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card';
import { Input } from '../../ui/input';
import { NativeSelect } from '../../ui/native-select';

export function DictionaryManager() {
	const { terms, addTerm, removeTerm } = useDictionary();
	const [newTerm, setNewTerm] = useState('');
	const [newLocale, setNewLocale] = useState<'all' | Locale>('all');
	const [busy, setBusy] = useState(false);

	const submit = async () => {
		const clean = newTerm.trim();
		if (!clean || busy) return;
		setBusy(true);
		try {
			await addTerm(clean, newLocale);
			setNewTerm('');
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card role="region" aria-label="Diccionari del taller">
			<CardHeader className="block space-y-1 pb-3">
				<CardTitle className="flex items-center gap-2 text-base font-sans font-semibold">
					<BookOpen className="size-4 text-muted-foreground" aria-hidden="true" />
					Diccionari del taller ({terms.length})
				</CardTitle>
				<CardDescription className="text-xs">
					Termes propis de ceràmica i noms que el corrector no marcarà mai com a error.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-2">
					<Input
						type="text"
						spellCheck={false}
						placeholder="Nou terme (p. ex. RakuNou)"
						value={newTerm}
						onChange={(e) => setNewTerm(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								void submit();
							}
						}}
					/>
					<div className="flex items-center gap-2">
						<NativeSelect
							containerClassName="w-24 shrink-0"
							aria-label="Idioma del terme"
							value={newLocale}
							onChange={(e) => setNewLocale(e.target.value as 'all' | Locale)}
						>
							<option value="all">Tots</option>
							<option value="ca">CA</option>
							<option value="es">ES</option>
							<option value="en">EN</option>
						</NativeSelect>
						<Button variant="outline" className="flex-1" disabled={busy || !newTerm.trim()} onClick={() => void submit()}>
							<Plus className="size-3.5" aria-hidden="true" />
							Afegir terme
						</Button>
					</div>
				</div>

				<ul className="flex flex-wrap gap-1.5 m-0 p-0 list-none">
					{terms.map((entry) => (
						<li key={entry.term}>
							<Badge variant="outline" className="gap-1.5 py-1 pr-1.5 pl-2.5 text-foreground font-normal">
								<span>{entry.term}</span>
								<span className="text-[10px] font-semibold uppercase text-muted-foreground">{entry.locale}</span>
								{entry.createdBy !== 'seed' && (
									<button
										type="button"
										aria-label={`Eliminar terme ${entry.term}`}
										onClick={() => void removeTerm(entry.term)}
										className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
									>
										<X className="size-3" aria-hidden="true" />
									</button>
								)}
							</Badge>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}
