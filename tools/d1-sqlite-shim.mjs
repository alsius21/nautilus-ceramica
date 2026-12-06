import { DatabaseSync } from 'node:sqlite';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Lightweight Cloudflare D1-compatible adapter over Node 24 `node:sqlite`
 * used by local integration tests and the local dev server.
 */
export function createSqliteD1(filePath = ':memory:') {
	const raw = new DatabaseSync(filePath);
	raw.exec('PRAGMA foreign_keys = ON;');
	if (filePath !== ':memory:') {
		raw.exec('PRAGMA journal_mode = WAL;');
	}

	function makeStatement(sql, params = []) {
		return {
			_sql: sql,
			_params: params,
			bind(...bound) {
				return makeStatement(sql, bound);
			},
			async first(column) {
				const row = raw.prepare(sql).get(...params);
				if (!row) return null;
				return column ? row[column] ?? null : row;
			},
			async all() {
				const results = raw.prepare(sql).all(...params);
				return { results, success: true };
			},
			async run() {
				const info = raw.prepare(sql).run(...params);
				return {
					success: true,
					meta: {
						changes: Number(info.changes ?? 0),
						last_row_id: Number(info.lastInsertRowid ?? 0),
					},
				};
			},
		};
	}

	return {
		raw,
		prepare(sql) {
			return makeStatement(sql);
		},
		async exec(sql) {
			raw.exec(sql);
			return { count: 1, duration: 0 };
		},
		async batch(statements) {
			const results = [];
			raw.exec('BEGIN;');
			try {
				for (const stmt of statements) {
					const trimmed = stmt._sql.trim().toUpperCase();
					if (trimmed.startsWith('SELECT')) {
						results.push(await stmt.all());
					} else {
						results.push(await stmt.run());
					}
				}
				raw.exec('COMMIT;');
			} catch (error) {
				raw.exec('ROLLBACK;');
				throw error;
			}
			return results;
		},
		close() {
			raw.close();
		},
	};
}

export async function createMigratedTestDb(rootDir = path.resolve(import.meta.dirname, '..')) {
	const db = createSqliteD1(':memory:');
	const migrationsDir = path.join(rootDir, 'migrations');
	const files = (await readdir(migrationsDir)).filter((name) => name.endsWith('.sql')).sort();
	for (const file of files) {
		const sql = await readFile(path.join(migrationsDir, file), 'utf8');
		await db.exec(sql);
	}
	return db;
}
