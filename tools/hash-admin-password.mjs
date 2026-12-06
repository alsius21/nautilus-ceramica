import { webcrypto } from 'node:crypto';
import path from 'node:path';

const PBKDF2_ITERATIONS = 100_000;

export async function hashAdminPassword(password) {
	if (typeof password !== 'string' || password.length < 10) {
		throw new Error('Password must be at least 10 characters long.');
	}
	const salt = webcrypto.getRandomValues(new Uint8Array(16));
	const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
	const bits = await webcrypto.subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
		key,
		256,
	);
	const saltB64 = Buffer.from(salt).toString('base64');
	const hashB64 = Buffer.from(new Uint8Array(bits)).toString('base64');
	return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`;
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isEntrypoint) {
	let password = process.argv[2] ?? '';
	if (!password && !process.stdin.isTTY) {
		const chunks = [];
		for await (const chunk of process.stdin) chunks.push(chunk);
		password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
	}
	if (!password) {
		console.error('Usage: node tools/hash-admin-password.mjs "<password>"');
		process.exit(1);
	}
	const formatted = await hashAdminPassword(password);
	console.log(formatted);
}
