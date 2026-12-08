import { defineConfig } from '@playwright/test';

export default defineConfig({
	webServer: {
		command:
			'pnpm exec turbo run build --filter=@nicelion/oneroster-web && pnpm preview --strictPort',
		url: 'http://127.0.0.1:4173'
	},
	use: { baseURL: 'http://127.0.0.1:4173' },
	testMatch: '**/*.e2e.{ts,js}'
});
