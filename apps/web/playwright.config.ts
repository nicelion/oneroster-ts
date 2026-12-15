import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const databaseDirectory = mkdtempSync(join(tmpdir(), 'oneroster-web-e2e-'));
process.on('exit', () => rmSync(databaseDirectory, { recursive: true, force: true }));

export default defineConfig({
	webServer: {
		command:
			'pnpm exec turbo run build --filter=@nicelion/oneroster-web --filter=@nicelion/oneroster-cli && pnpm preview --strictPort',
		url: 'http://127.0.0.1:4173',
		env: { ONEROSTER_WEB_DB: join(databaseDirectory, 'districts.sqlite') }
	},
	use: { baseURL: 'http://127.0.0.1:4173' },
	testMatch: '**/*.e2e.{ts,js}'
});
