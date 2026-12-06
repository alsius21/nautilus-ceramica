const EMAIL_PATTERN = /^[^\s@<>,"]+@[^\s@<>,"]+\.[^\s@<>,"]{2,}$/;

export function sanitizeHeaderValue(value) {
	return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

export function encodeMimeWord(value) {
	const clean = sanitizeHeaderValue(value);
	const bytes = new TextEncoder().encode(clean);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return `=?UTF-8?B?${btoa(binary)}?=`;
}

export function encodeBase64Body(text) {
	const normalized = String(text ?? '').replace(/\r?\n/g, '\r\n');
	const bytes = new TextEncoder().encode(normalized);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	const encoded = btoa(binary);
	return encoded.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

export function formatDisplayName(name) {
	const clean = sanitizeHeaderValue(name).replace(/["\\]/g, '');
	return clean ? `${encodeMimeWord(clean)} ` : '';
}

export function buildRawMimeEmail({
	fromEmail,
	fromName = 'Nautilus Ceramica',
	toEmail,
	replyToEmail,
	replyToName,
	subject,
	text,
	messageId,
}) {
	const safeFrom = sanitizeHeaderValue(fromEmail);
	const safeTo = sanitizeHeaderValue(toEmail);
	const safeReplyTo = sanitizeHeaderValue(replyToEmail);
	const domain = safeFrom.split('@')[1] || 'nautilusceramica.com';
	const resolvedMessageId = messageId || `<${crypto.randomUUID()}@${domain}>`;
	const date = new Date().toUTCString();

	const headers = [
		`From: ${formatDisplayName(fromName)}<${safeFrom}>`,
		`To: <${safeTo}>`,
		`Reply-To: ${formatDisplayName(replyToName)}<${safeReplyTo}>`,
		`Subject: ${encodeMimeWord(subject)}`,
		`Date: ${date}`,
		`Message-ID: ${resolvedMessageId}`,
		'MIME-Version: 1.0',
		'Content-Type: text/plain; charset=UTF-8',
		'Content-Transfer-Encoding: base64',
	];

	return `${headers.join('\r\n')}\r\n\r\n${encodeBase64Body(text)}\r\n`;
}

export async function sha256Hex(input) {
	const data = new TextEncoder().encode(String(input ?? ''));
	const digest = await crypto.subtle.digest('SHA-256', data);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashIp(ip, salt = '') {
	if (!ip) return '';
	return sha256Hex(`${salt}:${ip}`);
}

export async function checkDurableRateLimit(db, rateKey, maxRequests, windowMs, now = Date.now()) {
	if (!db || !rateKey) return { allowed: true };
	const row = await db
		.prepare('SELECT failures, window_started_at, locked_until FROM auth_rate_limits WHERE rate_key = ?')
		.bind(rateKey)
		.first();

	const windowExpired = !row || now - Number(row.window_started_at) >= windowMs;
	const currentFailures = windowExpired ? 0 : Number(row.failures ?? 0);
	const windowStart = windowExpired ? now : Number(row.window_started_at);

	if (!windowExpired && currentFailures >= maxRequests) {
		const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
		return { allowed: false, retryAfterSeconds };
	}

	const nextFailures = currentFailures + 1;
	await db
		.prepare(
			'INSERT INTO auth_rate_limits (rate_key, failures, window_started_at, locked_until, updated_at) VALUES (?, ?, ?, NULL, ?) ' +
				'ON CONFLICT(rate_key) DO UPDATE SET failures = excluded.failures, window_started_at = excluded.window_started_at, locked_until = NULL, updated_at = excluded.updated_at',
		)
		.bind(rateKey, nextFailures, windowStart, now)
		.run();

	return { allowed: true };
}

export function buildInquiryEmailContent({ name, email, locale, pieces, message, createdAt }) {
	const shortPieces = sanitizeHeaderValue(pieces).slice(0, 90);
	const subject = `[Nautilus] Sol·licitud — ${shortPieces}`;
	const text = [
		'Nova sol·licitud de peces a Nautilus Ceramica',
		'---------------------------------------------',
		`Nom: ${name}`,
		`Correu: ${email}`,
		`Idioma: ${String(locale || 'ca').toUpperCase()}`,
		`Peces seleccionades: ${pieces}`,
		'',
		'Missatge:',
		message || '(Sense missatge addicional)',
		'',
		'---',
		`Enviat el ${createdAt || new Date().toISOString()}`,
	].join('\n');
	return { subject, text };
}

async function resolveStudioRecipientEmail(db, env) {
	const envTo = sanitizeHeaderValue(env?.INQUIRY_TO_EMAIL);
	if (envTo && EMAIL_PATTERN.test(envTo)) return envTo;
	if (db) {
		try {
			const row = await db.prepare("SELECT content_json FROM editorial_pages WHERE page_key = 'studio'").first();
			if (row?.content_json) {
				const studio = JSON.parse(row.content_json);
				const clean = sanitizeHeaderValue(studio?.contactEmail);
				if (clean && EMAIL_PATTERN.test(clean)) return clean;
			}
		} catch { /* Fall back to default recipient */ }
	}
	return 'info@nautilusceramica.com';
}

export async function createInquiryRecord(db, data) {
	const id = crypto.randomUUID();
	const now = new Date();
	const createdAt = now.toISOString();
	const retentionDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();

	await db
		.prepare(
			'INSERT INTO inquiries (id, created_at, updated_at, locale, customer_name, customer_email, pieces_text, piece_ids_json, message, ip_hash, origin, turnstile_hostname, email_status, email_attempts, workflow_status, admin_notes, retention_until) ' +
				"VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 'new', '', ?)",
		)
		.bind(
			id,
			createdAt,
			createdAt,
			data.locale,
			data.name,
			data.email,
			data.pieces,
			data.pieceIds ? JSON.stringify(data.pieceIds) : null,
			data.message || '',
			data.ipHash || null,
			data.origin || null,
			data.turnstileHostname || null,
			retentionDate,
		)
		.run();

	return {
		id,
		created_at: createdAt,
		locale: data.locale,
		customer_name: data.name,
		customer_email: data.email,
		pieces_text: data.pieces,
		message: data.message || '',
		email_attempts: 0,
	};
}

export async function sendEmailDirect(env, deps, { name, email, locale, pieces, message, createdAt, db }) {
	const fromEmail = sanitizeHeaderValue(env?.INQUIRY_FROM_EMAIL || 'info@nautilusceramica.com');
	const toEmail = await resolveStudioRecipientEmail(db, env);
	if (!env?.EMAIL || typeof env.EMAIL.send !== 'function') {
		const err = new Error('email_binding_missing');
		err.code = 'EMAIL_BINDING_MISSING';
		throw err;
	}

	const domain = fromEmail.split('@')[1] || 'nautilusceramica.com';
	const messageId = `<${crypto.randomUUID()}@${domain}>`;
	const { subject, text } = buildInquiryEmailContent({ name, email, locale, pieces, message, createdAt });
	const createEmailMessage = deps?.createEmailMessage;

	try {
		await env.EMAIL.send({
			from: `Nautilus Ceramica <${fromEmail}>`,
			to: toEmail,
			replyTo: email,
			subject,
			text,
		});
	} catch (primaryErr) {
		if (typeof createEmailMessage !== 'function') throw primaryErr;
		const rawMime = buildRawMimeEmail({
			fromEmail,
			fromName: 'Nautilus Ceramica',
			toEmail,
			replyToEmail: email,
			replyToName: name,
			subject,
			text,
			messageId,
		});
		await env.EMAIL.send(createEmailMessage(fromEmail, toEmail, rawMime));
	}

	return { messageId };
}

export async function deliverInquiryEmail(db, env, deps, record, triggeredBy = 'public') {
	const now = new Date().toISOString();
	const nextAttempt = Number(record.email_attempts ?? 0) + 1;

	try {
		const { messageId } = await sendEmailDirect(env, deps, {
			name: record.customer_name,
			email: record.customer_email,
			locale: record.locale,
			pieces: record.pieces_text,
			message: record.message,
			createdAt: record.created_at,
			db,
		});

		await db.batch([
			db
				.prepare("UPDATE inquiries SET email_status = 'sent', email_attempts = ?, email_last_error = NULL, email_message_id = ?, email_sent_at = ?, updated_at = ? WHERE id = ?")
				.bind(nextAttempt, messageId, now, now, record.id),
			db
				.prepare("INSERT INTO inquiry_email_logs (inquiry_id, attempt_no, status, provider_message_id, error_message, triggered_by, created_at) VALUES (?, ?, 'sent', ?, NULL, ?, ?)")
				.bind(record.id, nextAttempt, messageId, triggeredBy, now),
		]);
		return { ok: true, messageId };
	} catch (error) {
		const errText = String(error?.message || error || 'email_send_failed').slice(0, 500);
		await db.batch([
			db
				.prepare("UPDATE inquiries SET email_status = 'failed', email_attempts = ?, email_last_error = ?, updated_at = ? WHERE id = ?")
				.bind(nextAttempt, errText, now, record.id),
			db
				.prepare("INSERT INTO inquiry_email_logs (inquiry_id, attempt_no, status, provider_message_id, error_message, triggered_by, created_at) VALUES (?, ?, 'failed', NULL, ?, ?, ?)")
				.bind(record.id, nextAttempt, errText, triggeredBy, now),
		]);
		return { ok: false, error: errText, code: error?.code };
	}
}

function rowToInquiry(row) {
	return {
		id: row.id,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		locale: row.locale,
		customerName: row.customer_name,
		customerEmail: row.customer_email,
		piecesText: row.pieces_text,
		pieceIds: row.piece_ids_json ? JSON.parse(row.piece_ids_json) : [],
		message: row.message,
		turnstileHostname: row.turnstile_hostname,
		emailStatus: row.email_status,
		emailAttempts: Number(row.email_attempts ?? 0),
		emailLastError: row.email_last_error,
		emailMessageId: row.email_message_id,
		emailSentAt: row.email_sent_at,
		workflowStatus: row.workflow_status,
		adminNotes: row.admin_notes ?? '',
		retentionUntil: row.retention_until,
		erasedAt: row.erased_at,
	};
}

export async function listInquiriesAdmin(db, { workflowStatus, emailStatus } = {}) {
	const conditions = [];
	const params = [];
	if (workflowStatus && ['new', 'replied', 'reserved', 'closed', 'spam'].includes(workflowStatus)) {
		conditions.push('workflow_status = ?');
		params.push(workflowStatus);
	}
	if (emailStatus && ['pending', 'sent', 'failed'].includes(emailStatus)) {
		conditions.push('email_status = ?');
		params.push(emailStatus);
	}
	const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
	const res = await db
		.prepare(`SELECT * FROM inquiries ${where} ORDER BY created_at DESC LIMIT 200`)
		.bind(...params)
		.all();
	return (res.results ?? []).map(rowToInquiry);
}

export async function getInquiryAdmin(db, id) {
	const row = await db.prepare('SELECT * FROM inquiries WHERE id = ?').bind(id).first();
	if (!row) return null;
	const logsRes = await db
		.prepare('SELECT id, attempt_no, status, provider_message_id, error_message, triggered_by, created_at FROM inquiry_email_logs WHERE inquiry_id = ? ORDER BY id DESC')
		.bind(id)
		.all();
	return {
		...rowToInquiry(row),
		emailLogs: (logsRes.results ?? []).map((log) => ({
			id: Number(log.id),
			attemptNo: Number(log.attempt_no),
			status: log.status,
			providerMessageId: log.provider_message_id,
			errorMessage: log.error_message,
			triggeredBy: log.triggered_by,
			createdAt: log.created_at,
		})),
	};
}

export async function updateInquiryAdmin(db, id, { workflowStatus, adminNotes }) {
	const existing = await db.prepare('SELECT id FROM inquiries WHERE id = ?').bind(id).first();
	if (!existing) return null;
	const fields = [];
	const params = [];
	if (workflowStatus !== undefined) {
		if (!['new', 'replied', 'reserved', 'closed', 'spam'].includes(workflowStatus)) {
			const err = new Error('Estat de gestió no vàlid.');
			err.status = 400;
			throw err;
		}
		fields.push('workflow_status = ?');
		params.push(workflowStatus);
	}
	if (adminNotes !== undefined) {
		fields.push('admin_notes = ?');
		params.push(String(adminNotes ?? '').slice(0, 4000));
	}
	if (fields.length === 0) return getInquiryAdmin(db, id);
	const now = new Date().toISOString();
	fields.push('updated_at = ?');
	params.push(now, id);
	await db.prepare(`UPDATE inquiries SET ${fields.join(', ')} WHERE id = ?`).bind(...params).run();
	return getInquiryAdmin(db, id);
}

export async function retryInquiryEmail(db, env, deps, id, actor = 'admin') {
	const row = await db.prepare('SELECT * FROM inquiries WHERE id = ?').bind(id).first();
	if (!row) {
		const err = new Error('Sol·licitud no trobada.');
		err.status = 404;
		throw err;
	}
	if (row.erased_at || !row.customer_email) {
		const err = new Error('No es pot reenviar el correu d’una sol·licitud anonimitzada.');
		err.status = 409;
		throw err;
	}
	if (row.email_status === 'sent') {
		const err = new Error('Aquesta sol·licitud ja consta com a enviada.');
		err.status = 409;
		throw err;
	}
	const result = await deliverInquiryEmail(db, env, deps, row, actor);
	const updated = await getInquiryAdmin(db, id);
	return { ...result, inquiry: updated };
}

export async function eraseInquiryPii(db, id) {
	const row = await db.prepare('SELECT id, erased_at FROM inquiries WHERE id = ?').bind(id).first();
	if (!row) {
		const err = new Error('Sol·licitud no trobada.');
		err.status = 404;
		throw err;
	}
	if (!row.erased_at) {
		const now = new Date().toISOString();
		await db
			.prepare('UPDATE inquiries SET customer_name = NULL, customer_email = NULL, message = NULL, ip_hash = NULL, erased_at = ?, updated_at = ? WHERE id = ?')
			.bind(now, now, id)
			.run();
	}
	return getInquiryAdmin(db, id);
}

export async function purgeExpiredInquiries(db) {
	const now = new Date().toISOString();
	const result = await db
		.prepare('UPDATE inquiries SET customer_name = NULL, customer_email = NULL, message = NULL, ip_hash = NULL, erased_at = ?, updated_at = ? WHERE retention_until < ? AND erased_at IS NULL')
		.bind(now, now, now)
		.run();
	return { purged: result.meta?.changes ?? 0 };
}
