/**
 * Zero-dependency structural parsers and static layout/media contract checkers
 * for CSS stylesheets and TSX components.
 */

function stripBalancedGroups(text) {
	let out = '';
	let paren = 0;
	let bracket = 0;
	let quote = '';
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		const prev = i > 0 ? text[i - 1] : '';
		if (quote) {
			if (ch === quote && prev !== '\\') quote = '';
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === '(') {
			paren += 1;
			continue;
		}
		if (ch === ')' && paren > 0) {
			paren -= 1;
			continue;
		}
		if (ch === '[') {
			bracket += 1;
			continue;
		}
		if (ch === ']' && bracket > 0) {
			bracket -= 1;
			continue;
		}
		if (paren === 0 && bracket === 0) out += ch;
	}
	return out;
}

function splitTopLevel(text, separator) {
	const parts = [];
	let current = '';
	let paren = 0;
	let bracket = 0;
	let quote = '';
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		const prev = i > 0 ? text[i - 1] : '';
		if (quote) {
			current += ch;
			if (ch === quote && prev !== '\\') quote = '';
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			current += ch;
			continue;
		}
		if (ch === '(') paren += 1;
		else if (ch === ')' && paren > 0) paren -= 1;
		else if (ch === '[') bracket += 1;
		else if (ch === ']' && bracket > 0) bracket -= 1;

		if (ch === separator && paren === 0 && bracket === 0) {
			if (current.trim()) parts.push(current.trim());
			current = '';
		} else {
			current += ch;
		}
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

function normalizeSelector(selector) {
	return selector.replace(/\s+/g, ' ').replace(/\s*([>+~])\s*/g, ' $1 ').trim();
}

function firstTopLevelColon(text) {
	let paren = 0;
	let bracket = 0;
	let quote = '';
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		const prev = i > 0 ? text[i - 1] : '';
		if (quote) {
			if (ch === quote && prev !== '\\') quote = '';
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === '(') paren += 1;
		else if (ch === ')' && paren > 0) paren -= 1;
		else if (ch === '[') bracket += 1;
		else if (ch === ']' && bracket > 0) bracket -= 1;
		else if (ch === ':' && paren === 0 && bracket === 0) return i;
	}
	return -1;
}

/**
 * Parse CSS text into flat rule records preserving enclosing @media/@supports/nesting context.
 */
export function parseCssRules(cssText, file = '') {
	const rules = [];
	const stack = [];
	let buffer = '';
	let bufferStartLine = 1;
	let line = 1;
	let paren = 0;
	let bracket = 0;
	let quote = '';
	let inComment = false;

	const currentAtRules = () => stack.filter((entry) => entry.kind === 'at').map((entry) => entry.header);
	const isSkipping = () => stack.some((entry) => entry.skip);

	const addDeclaration = (entry, rawDecl, declLine) => {
		if (!entry || entry.kind !== 'rule' || entry.skip) return;
		const colonIdx = firstTopLevelColon(rawDecl);
		if (colonIdx <= 0) return;
		const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
		const value = rawDecl.slice(colonIdx + 1).trim();
		if (!prop || prop.startsWith('--') || !value) return;
		entry.declarations.set(prop, { value, line: declLine });
	};

	for (let i = 0; i < cssText.length; i += 1) {
		const ch = cssText[i];
		const next = i + 1 < cssText.length ? cssText[i + 1] : '';
		const prev = i > 0 ? cssText[i - 1] : '';

		if (inComment) {
			if (ch === '*' && next === '/') {
				inComment = false;
				i += 1;
			}
			if (ch === '\n') line += 1;
			continue;
		}

		if (!quote && ch === '/' && next === '*') {
			inComment = true;
			i += 1;
			continue;
		}

		if (quote) {
			buffer += ch;
			if (ch === quote && prev !== '\\') quote = '';
			if (ch === '\n') line += 1;
			continue;
		}

		if (ch === '"' || ch === "'") {
			if (!buffer.trim()) bufferStartLine = line;
			quote = ch;
			buffer += ch;
			continue;
		}

		if (ch === '(') paren += 1;
		else if (ch === ')' && paren > 0) paren -= 1;
		else if (ch === '[') bracket += 1;
		else if (ch === ']' && bracket > 0) bracket -= 1;

		if (paren === 0 && bracket === 0 && ch === '{') {
			const header = buffer.trim();
			const startLine = bufferStartLine;
			buffer = '';
			if (header.startsWith('@')) {
				const lower = header.toLowerCase();
				const skip =
					lower.startsWith('@keyframes') ||
					lower.startsWith('@-webkit-keyframes') ||
					lower.startsWith('@font-face');
				stack.push({ kind: 'at', header, skip, startLine });
			} else {
				const parentRule = [...stack].reverse().find((entry) => entry.kind === 'rule');
				const rawSelectors = splitTopLevel(header, ',').map(normalizeSelector);
				const selectors =
					parentRule && parentRule.selectors.length > 0
						? parentRule.selectors.flatMap((parent) =>
								rawSelectors.map((child) =>
									child.includes('&') ? normalizeSelector(child.replace(/&/g, parent)) : normalizeSelector(`${parent} ${child}`),
								),
							)
						: rawSelectors;
				stack.push({
					kind: 'rule',
					selectors,
					rawSelectors,
					atRules: currentAtRules(),
					nestedInRule: Boolean(parentRule),
					skip: isSkipping(),
					startLine,
					declarations: new Map(),
				});
			}
			if (ch === '\n') line += 1;
			continue;
		}

		if (paren === 0 && bracket === 0 && ch === ';') {
			const top = stack[stack.length - 1];
			if (top?.kind === 'rule') {
				addDeclaration(top, buffer, bufferStartLine);
			}
			buffer = '';
			if (ch === '\n') line += 1;
			continue;
		}

		if (paren === 0 && bracket === 0 && ch === '}') {
			const top = stack[stack.length - 1];
			if (top?.kind === 'rule' && buffer.trim()) {
				addDeclaration(top, buffer, bufferStartLine);
			}
			buffer = '';
			const popped = stack.pop();
			if (popped?.kind === 'rule' && !popped.skip && popped.declarations.size > 0) {
				rules.push({
					file,
					line: popped.startLine,
					selectors: popped.selectors,
					rawSelectors: popped.rawSelectors,
					atRules: popped.atRules,
					nestedInRule: popped.nestedInRule,
					declarations: popped.declarations,
				});
			}
			if (ch === '\n') line += 1;
			continue;
		}

		if (!buffer.trim() && ch.trim()) {
			bufferStartLine = line;
		}
		buffer += ch;
		if (ch === '\n') line += 1;
	}

	return rules;
}

/**
 * Return true when the subject (right-most compound) of a CSS selector targets an <img> element.
 */
export function selectorTargetsImg(selector) {
	const stripped = stripBalancedGroups(selector);
	const compounds = stripped.split(/[\s>+~]+/).filter(Boolean);
	const subject = compounds[compounds.length - 1] ?? '';
	return /^img(?=$|[.#:])/i.test(subject.trim());
}

/**
 * Audit CSS rules for replaced-element sizing hazards, hardcoded [data-piece] selectors,
 * and unbounded width: max-content declarations.
 */
export function auditCssContracts(cssFiles) {
	const violations = [];
	const parsed = cssFiles.flatMap(({ path, content }) => parseCssRules(content, path));

	// Index unconditional base rules by normalized selector so @media overrides can safely rely on them.
	const baseHeightsBySelector = new Set();
	for (const rule of parsed) {
		if (rule.atRules.length > 0 || rule.nestedInRule) continue;
		const heightDecl = rule.declarations.get('height')?.value.toLowerCase();
		if (heightDecl === 'auto' || heightDecl === '100%') {
			for (const selector of rule.selectors) {
				baseHeightsBySelector.add(normalizeSelector(selector));
			}
		}
	}

	for (const rule of parsed) {
		for (const selector of rule.selectors) {
			if (/\[data-piece(?:\s*=|\])/i.test(selector)) {
				violations.push({
					kind: 'data-piece-selector',
					file: rule.file,
					line: rule.line,
					message: `Disallowed piece-specific CSS selector "${selector}"`,
				});
			}
		}

		for (const prop of ['width', 'min-width']) {
			const decl = rule.declarations.get(prop);
			if (decl && /\bmax-content\b/i.test(decl.value)) {
				violations.push({
					kind: 'unbounded-max-content',
					file: rule.file,
					line: decl.line,
					message: `Disallowed "${prop}: ${decl.value}" in "${rule.selectors.join(', ')}"`,
				});
			}
		}

		const targetsImg = rule.selectors.some(selectorTargetsImg);
		if (!targetsImg) continue;

		const setsWidthOrAspect = rule.declarations.has('width') || rule.declarations.has('aspect-ratio');
		if (!setsWidthOrAspect) continue;

		const localHeight = rule.declarations.get('height')?.value.toLowerCase();
		const hasExplicitHeightHere = localHeight === 'auto' || localHeight === '100%';
		const hasBaseHeight =
			rule.atRules.length > 0 &&
			rule.rawSelectors.every((sel) => baseHeightsBySelector.has(normalizeSelector(sel)));

		if (!hasExplicitHeightHere && !hasBaseHeight) {
			violations.push({
				kind: 'img-missing-height',
				file: rule.file,
				line: rule.line,
				message: `CSS rule targeting img ("${rule.selectors.join(', ')}") sets width or aspect-ratio without explicit height: auto or height: 100%`,
			});
		}
	}

	return violations;
}

/**
 * Parse JSX opening tags and static string literals from TSX source code,
 * tracking each tag's enclosing top-level component name.
 */
export function parseJsxElements(tsxText) {
	const elements = [];
	const strings = [];
	let line = 1;
	let braceDepth = 0;
	let parenDepth = 0;
	let activeComponent = '<module>';
	let componentBodyDepth = -1;
	let pendingComponentName = '';
	let prevWord = '';
	let prevNonWsChar = '';

	const isIdentStart = (ch) => /[A-Za-z_$]/.test(ch);
	const isIdentChar = (ch) => /[A-Za-z0-9_$]/.test(ch);

	const readStringLiteral = (startIdx, quoteChar) => {
		const startLine = line;
		let value = '';
		let i = startIdx + 1;
		while (i < tsxText.length) {
			const ch = tsxText[i];
			if (ch === '\\') {
				value += tsxText.slice(i, i + 2);
				if (tsxText[i + 1] === '\n') line += 1;
				i += 2;
				continue;
			}
			if (ch === '\n') line += 1;
			if (ch === quoteChar) {
				strings.push({ value, line: startLine });
				return i;
			}
			value += ch;
			i += 1;
		}
		strings.push({ value, line: startLine });
		return i;
	};

	const canStartJsx = () => {
		if (prevWord === 'return' || prevWord === 'yield' || prevWord === 'await' || prevWord === 'typeof') return true;
		if (prevNonWsChar === '') return true;
		return '(=?:,[{!;&|>'.includes(prevNonWsChar);
	};

	for (let i = 0; i < tsxText.length; i += 1) {
		const ch = tsxText[i];
		const next = i + 1 < tsxText.length ? tsxText[i + 1] : '';

		if (ch === '/' && next === '/') {
			while (i < tsxText.length && tsxText[i] !== '\n') i += 1;
			if (tsxText[i] === '\n') line += 1;
			continue;
		}

		if (ch === '/' && next === '*') {
			i += 2;
			while (i < tsxText.length && !(tsxText[i] === '*' && tsxText[i + 1] === '/')) {
				if (tsxText[i] === '\n') line += 1;
				i += 1;
			}
			i += 1;
			continue;
		}

		if (ch === "'" || ch === '"') {
			i = readStringLiteral(i, ch);
			prevWord = '';
			prevNonWsChar = ch;
			continue;
		}

		if (ch === '`') {
			const startLine = line;
			let seg = '';
			i += 1;
			while (i < tsxText.length) {
				const tc = tsxText[i];
				if (tc === '\\') {
					seg += tsxText.slice(i, i + 2);
					if (tsxText[i + 1] === '\n') line += 1;
					i += 2;
					continue;
				}
				if (tc === '$' && tsxText[i + 1] === '{') {
					if (seg) strings.push({ value: seg, line: startLine });
					seg = '';
					i += 2;
					let exprDepth = 1;
					while (i < tsxText.length && exprDepth > 0) {
						const ec = tsxText[i];
						if (ec === '\n') line += 1;
						else if (ec === '{') exprDepth += 1;
						else if (ec === '}') exprDepth -= 1;
						else if (ec === "'" || ec === '"') i = readStringLiteral(i, ec);
						i += 1;
					}
					i -= 1;
					continue;
				}
				if (tc === '\n') line += 1;
				if (tc === '`') {
					if (seg) strings.push({ value: seg, line: startLine });
					break;
				}
				seg += tc;
				i += 1;
			}
			prevWord = '';
			prevNonWsChar = '`';
			continue;
		}

		if (ch === '<' && /[A-Za-z]/.test(next) && canStartJsx()) {
			const tagLine = line;
			let j = i + 1;
			while (j < tsxText.length && /[A-Za-z0-9_.]/.test(tsxText[j])) j += 1;
			const tagName = tsxText.slice(i + 1, j);
			const nextAfterName = tsxText[j] ?? '';
			if (/\s|>|\//.test(nextAfterName)) {
				let attrDepth = 0;
				let attrQuote = '';
				let k = j;
				while (k < tsxText.length) {
					const ac = tsxText[k];
					if (attrQuote) {
						if (ac === '\\') {
							if (tsxText[k + 1] === '\n') line += 1;
							k += 2;
							continue;
						}
						if (ac === '\n') line += 1;
						if (ac === attrQuote) attrQuote = '';
						k += 1;
						continue;
					}
					if (ac === "'" || ac === '"') {
						attrQuote = ac;
						if (ac === "'") {
							k = readStringLiteral(k, "'");
							attrQuote = '';
							k += 1;
							continue;
						}
						k = readStringLiteral(k, '"');
						attrQuote = '';
						k += 1;
						continue;
					}
					if (ac === '{') attrDepth += 1;
					else if (ac === '}' && attrDepth > 0) attrDepth -= 1;
					else if (ac === '>' && attrDepth === 0) break;
					if (ac === '\n') line += 1;
					k += 1;
				}
				const attrsText = tsxText.slice(j, k);
				elements.push({
					tagName,
					componentName: activeComponent,
					line: tagLine,
					attrsText,
				});
				i = k;
				prevWord = '';
				prevNonWsChar = '>';
				continue;
			}
		}

		if (isIdentStart(ch)) {
			let j = i + 1;
			while (j < tsxText.length && isIdentChar(tsxText[j])) j += 1;
			const word = tsxText.slice(i, j);
			if (braceDepth === 0 && parenDepth === 0 && (prevWord === 'function' || prevWord === 'const')) {
				pendingComponentName = word;
			}
			prevWord = word;
			prevNonWsChar = word[word.length - 1];
			i = j - 1;
			continue;
		}

		if (ch === '(') {
			parenDepth += 1;
			prevWord = '';
			prevNonWsChar = '(';
			continue;
		}

		if (ch === ')') {
			if (parenDepth > 0) parenDepth -= 1;
			prevWord = '';
			prevNonWsChar = ')';
			continue;
		}

		if (ch === '{') {
			braceDepth += 1;
			if (componentBodyDepth === -1 && pendingComponentName && braceDepth === 1 && parenDepth === 0) {
				activeComponent = pendingComponentName;
				componentBodyDepth = braceDepth;
				pendingComponentName = '';
			}
			prevWord = '';
			prevNonWsChar = '{';
			continue;
		}

		if (ch === '}') {
			if (componentBodyDepth !== -1 && braceDepth === componentBodyDepth && parenDepth === 0) {
				activeComponent = '<module>';
				componentBodyDepth = -1;
			}
			if (braceDepth > 0) braceDepth -= 1;
			prevWord = '';
			prevNonWsChar = '}';
			continue;
		}

		if (ch === ';' && braceDepth === 0 && parenDepth === 0) {
			pendingComponentName = '';
		}

		if (ch === '\n') {
			line += 1;
		} else if (!/\s/.test(ch)) {
			prevWord = ch === '>' && prevNonWsChar === '=' ? '=>' : '';
			prevNonWsChar = ch;
		}
	}

	return { elements, strings };
}

/**
 * Audit TSX source code to guarantee:
 * 1. Raw <img> elements only exist inside StudioImage (CMS media + loader) or StudioHeader (brand SVG).
 * 2. No hardcoded piece IDs, work/exhibition slugs, or media filenames appear in UI components.
 */
export function auditTsxMediaContracts(tsxText, forbiddenIdentifiers = []) {
	const violations = [];
	const { elements, strings } = parseJsxElements(tsxText);

	for (const el of elements) {
		if (el.tagName !== 'img') continue;
		if (el.componentName === 'StudioImage') continue;
		if (el.componentName === 'StudioHeader' && el.attrsText.includes('.svg')) continue;
		violations.push({
			kind: 'raw-img-outside-primitive',
			component: el.componentName,
			line: el.line,
			message: `Raw <img> element in "${el.componentName}" at line ${el.line}; all ContentImage media must render via <StudioImage />`,
		});
	}

	const meaningfulNeedles = forbiddenIdentifiers.filter(
		(id) => typeof id === 'string' && (id.includes('-') || id.includes('/') || id.includes('_') || id.length >= 8),
	);
	for (const str of strings) {
		for (const needle of meaningfulNeedles) {
			if (str.value === needle || str.value.includes(needle)) {
				violations.push({
					kind: 'hardcoded-content-identifier',
					line: str.line,
					message: `Hardcoded content identifier "${needle}" found in string literal "${str.value}" at line ${str.line}`,
				});
			}
		}
	}

	return violations;
}

/**
 * Audit entrypoints for legacy styles.css imports.
 */
export function auditLegacyStylesheetImports(entryFiles) {
	const violations = [];
	for (const { path, content } of entryFiles) {
		const lines = content.split(/\r?\n/);
		lines.forEach((lineText, idx) => {
			if (/^\s*import\s+[^;]*styles\.css['"]/.test(lineText)) {
				violations.push({
					kind: 'legacy-stylesheet-import',
					file: path,
					line: idx + 1,
					message: `Legacy stylesheet styles.css is still imported in ${path}:${idx + 1}`,
				});
			}
		});
	}
	return violations;
}
