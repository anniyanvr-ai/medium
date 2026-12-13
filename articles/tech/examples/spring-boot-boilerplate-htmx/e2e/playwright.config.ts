import {defineConfig, devices} from '@playwright/test';

/**
 * Start the application first, then run:
 *   BASE_URL=http://localhost:8080 npm run test:playwright
 */
export default defineConfig({
	testDir: './tests',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: 1,
	reporter: [['list'], ['html', {open: 'never'}]],
	use: {
		baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: {...devices['Desktop Chrome']}
		}
	]
});
