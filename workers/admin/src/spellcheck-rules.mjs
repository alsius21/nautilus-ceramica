const WORD_CHAR_BEFORE = '(?<![\\p{L}\\p{N}·’\'])';
const WORD_CHAR_AFTER = '(?![\\p{L}\\p{N}·’\'])';

function preserveCase(matched, suggestion) {
	if (!matched || !suggestion) return suggestion;
	if (matched === matched.toLocaleUpperCase() && matched.length > 1) {
		return suggestion.toLocaleUpperCase();
	}
	const first = matched[0];
	if (first && first === first.toLocaleUpperCase() && first !== first.toLocaleLowerCase()) {
		return suggestion[0].toLocaleUpperCase() + suggestion.slice(1);
	}
	return suggestion;
}

const CA_LEXICON_RULES = [
	['tamany', ['mida', 'grandària'], 'Castellanisme: en català convé usar «mida» o «grandària».'],
	['tamanys', ['mides', 'grandàries'], 'Castellanisme: en català convé usar «mides» o «grandàries».'],
	['barro', ['fang'], 'Castellanisme: en català «fang» o «argila».'],
	['esmalte', ['esmalt'], 'Castellanisme: en català «esmalt».'],
	['esmaltes', ['esmalts'], 'Castellanisme: en català «esmalts».'],
	['horno', ['forn'], 'Castellanisme: en català «forn».'],
	['molde', ['motlle'], 'Castellanisme: en català «motlle».'],
	['brillo', ['lluentor', 'brillantor'], 'Castellanisme: en català «lluentor» o «brillantor».'],
	['despues', ['després'], 'Accentuació / castellanisme: en català «després».'],
	['ceramica', ['ceràmica'], 'Falta l’accent greu a «ceràmica».'],
	['ceramiques', ['ceràmiques'], 'Falta l’accent greu a «ceràmiques».'],
	['peca', ['peça'], 'Falta la ce trencada a «peça».'],
	['unic', ['únic'], 'Falta l’accent agut a «únic».'],
	['unica', ['única'], 'Falta l’accent agut a «única».'],
	['unics', ['únics'], 'Falta l’accent agut a «únics».'],
	['uniques', ['úniques'], 'Falta l’accent agut a «úniques».'],
	['exposicio', ['exposició'], 'Falta l’accent agut a «exposició».'],
	['descripcio', ['descripció'], 'Falta l’accent agut a «descripció».'],
	['informacio', ['informació'], 'Falta l’accent agut a «informació».'],
	['edicio', ['edició'], 'Falta l’accent agut a «edició».'],
	['coccio', ['cocció'], 'Falta l’accent agut a «cocció».'],
	['politica', ['política'], 'Falta l’accent agut a «política».'],
	['tecnica', ['tècnica'], 'Falta l’accent greu a «tècnica».'],
	['tecniques', ['tècniques'], 'Falta l’accent greu a «tècniques».'],
	['organic', ['orgànic'], 'Falta l’accent greu a «orgànic».'],
	['organica', ['orgànica'], 'Falta l’accent greu a «orgànica».'],
	['organics', ['orgànics'], 'Falta l’accent greu a «orgànics».'],
	['organiques', ['orgàniques'], 'Falta l’accent greu a «orgàniques».'],
	['pagina', ['pàgina'], 'Falta l’accent greu a «pàgina».'],
	['pagines', ['pàgines'], 'Falta l’accent greu a «pàgines».'],
	['col·leccio', ['col·lecció'], 'Falta l’accent agut a «col·lecció».'],
	['coleccio', ['col·lecció'], 'Falta la ela geminada i l’accent a «col·lecció».'],
	['colecció', ['col·lecció'], 'Falta la ela geminada a «col·lecció».'],
	['colleccio', ['col·lecció'], 'Falta la ela geminada i l’accent a «col·lecció».'],
	['collecció', ['col·lecció'], 'Falta la ela geminada a «col·lecció».'],
	['sol·licitut', ['sol·licitud'], 'Acaba en «-d» («sol·licitud»).'],
	['solicitud', ['sol·licitud'], 'En català s’escriu «sol·licitud» amb ela geminada.'],
	['solicitut', ['sol·licitud'], 'En català s’escriu «sol·licitud».'],
	['excelent', ['excel·lent'], 'Falta la ela geminada a «excel·lent».'],
	['instal·lacio', ['instal·lació'], 'Falta l’accent agut a «instal·lació».'],
	['instalacio', ['instal·lació'], 'Falta la ela geminada i l’accent a «instal·lació».'],
	['instalació', ['instal·lació'], 'Falta la ela geminada a «instal·lació».'],
	['il·lusio', ['il·lusió'], 'Falta l’accent agut a «il·lusió».'],
];

const ES_LEXICON_RULES = [
	['ceramica', ['cerámica'], 'Falta la tilde en «cerámica».'],
	['ceramicas', ['cerámicas'], 'Falta la tilde en «cerámicas».'],
	['unico', ['único'], 'Falta la tilde en «único».'],
	['unica', ['única'], 'Falta la tilde en «única».'],
	['unicos', ['únicos'], 'Falta la tilde en «únicos».'],
	['unicas', ['únicas'], 'Falta la tilde en «únicas».'],
	['jarron', ['jarrón'], 'Falta la tilde en «jarrón».'],
	['exposicion', ['exposición'], 'Falta la tilde en «exposición».'],
	['artesania', ['artesanía'], 'Falta la tilde en «artesanía».'],
	['tecnica', ['técnica'], 'Falta la tilde en «técnica».'],
	['tecnicas', ['técnicas'], 'Falta la tilde en «técnicas».'],
	['organico', ['orgánico'], 'Falta la tilde en «orgánico».'],
	['organica', ['orgánica'], 'Falta la tilde en «orgánica».'],
	['politica', ['política'], 'Falta la tilde en «política».'],
	['pagina', ['página'], 'Falta la tilde en «página».'],
	['paginas', ['páginas'], 'Falta la tilde en «páginas».'],
	['informacion', ['información'], 'Falta la tilde en «información».'],
	['descripcion', ['descripción'], 'Falta la tilde en «descripción».'],
	['coccion', ['cocción'], 'Falta la tilde en «cocción».'],
	['coleccion', ['colección'], 'Falta la tilde en «colección».'],
	['tamano', ['tamaño'], 'Falta la «ñ» en «tamaño».'],
];

const EN_LEXICON_RULES = [
	['cermaic', ['ceramic'], 'Possible typo for «ceramic».'],
	['cermaics', ['ceramics'], 'Possible typo for «ceramics».'],
	['handamde', ['handmade'], 'Possible typo for «handmade».'],
	['exibition', ['exhibition'], 'Missing «h» in «exhibition».'],
	['exibitions', ['exhibitions'], 'Missing «h» in «exhibitions».'],
	['teh', ['the'], 'Possible typo for «the».'],
	['recieve', ['receive'], 'Spelling: «receive».'],
	['sculpure', ['sculpture'], 'Missing «t» in «sculpture».'],
	['galze', ['glaze'], 'Possible typo for «glaze».'],
	['galzed', ['glazed'], 'Possible typo for «glazed».'],
	['stonewrae', ['stoneware'], 'Possible typo for «stoneware».'],
	['potery', ['pottery'], 'Double «t» in «pottery».'],
	['avaliable', ['available'], 'Spelling: «available».'],
	['dimensons', ['dimensions'], 'Missing «i» in «dimensions».'],
	['seperate', ['separate'], 'Spelling: «separate».'],
];

function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCompiledRules(list) {
	return list.map(([wrong, replacements, message]) => ({
		wrong,
		replacements,
		message,
		regex: new RegExp(`${WORD_CHAR_BEFORE}${escapeRegex(wrong)}${WORD_CHAR_AFTER}`, 'giu'),
	}));
}

const COMPILED_BY_LOCALE = {
	ca: buildCompiledRules(CA_LEXICON_RULES),
	es: buildCompiledRules(ES_LEXICON_RULES),
	en: buildCompiledRules(EN_LEXICON_RULES),
};

export function normalizeDictionaryToken(rawToken) {
	if (typeof rawToken !== 'string') return '';
	let token = rawToken.trim().replace(/’/g, "'");
	token = token.replace(/^[.,;:!?«»"()[\]]+|[.,;:!?«»"()[\]]+$/g, '');
	token = token.replace(/^(?:d|l|s|n|m|t)'/i, '');
	token = token.replace(/'s$/i, '');
	return token.toLocaleLowerCase();
}

export function matchesDictionaryTerm(token, dictionaryTerms, locale) {
	const normToken = normalizeDictionaryToken(token);
	if (!normToken) return false;
	for (const entry of dictionaryTerms) {
		if (!entry?.term) continue;
		if (entry.locale && entry.locale !== 'all' && entry.locale !== locale) continue;
		const normTerm = normalizeDictionaryToken(entry.term);
		if (normTerm && normTerm === normToken) return true;
	}
	return false;
}

export function runLocalSpellcheck(text, locale = 'ca') {
	if (typeof text !== 'string' || !text.trim()) return [];
	const matches = [];
	const rules = COMPILED_BY_LOCALE[locale] ?? [];

	for (const rule of rules) {
		rule.regex.lastIndex = 0;
		let m;
		while ((m = rule.regex.exec(text)) !== null) {
			const matched = m[0];
			matches.push({
				offset: m.index,
				length: matched.length,
				token: matched,
				message: rule.message,
				replacements: rule.replacements.map((rep) => preserveCase(matched, rep)),
				ruleId: `LOCAL_${locale.toUpperCase()}_${rule.wrong.toUpperCase()}`,
				source: 'local',
			});
		}
	}

	// Catalan geminated L typed with a dot (`l.l` -> `l·l`)
	if (locale === 'ca') {
		const dotGeminada = /\b(\p{L}+)\.(l\p{L}*)\b/giu;
		let m;
		while ((m = dotGeminada.exec(text)) !== null) {
			if (m[0].toLowerCase().startsWith('www.')) continue;
			const full = m[0];
			matches.push({
				offset: m.index,
				length: full.length,
				token: full,
				message: 'La ela geminada usa el punt volat «·», no pas un punt baix.',
				replacements: [`${m[1]}·${m[2]}`],
				ruleId: 'LOCAL_CA_GEMINADA_DOT',
				source: 'local',
			});
		}
	}

	// Repeated consecutive words (e.g. "de de", "la la")
	const repeatedRegex = new RegExp(`${WORD_CHAR_BEFORE}([\\p{L}]{2,})\\s+\\1${WORD_CHAR_AFTER}`, 'giu');
	let repMatch;
	while ((repMatch = repeatedRegex.exec(text)) !== null) {
		matches.push({
			offset: repMatch.index,
			length: repMatch[0].length,
			token: repMatch[0],
			message: `Paraula repetida («${repMatch[1]}»).`,
			replacements: [repMatch[1]],
			ruleId: 'LOCAL_REPEATED_WORD',
			source: 'local',
		});
	}

	// Double ASCII spaces inside a line
	const doubleSpace = / {2,}/g;
	let spMatch;
	while ((spMatch = doubleSpace.exec(text)) !== null) {
		matches.push({
			offset: spMatch.index,
			length: spMatch[0].length,
			token: spMatch[0],
			message: 'Espai doble innecessari.',
			replacements: [' '],
			ruleId: 'LOCAL_DOUBLE_SPACE',
			source: 'local',
		});
	}

	matches.sort((a, b) => a.offset - b.offset);
	return matches;
}
