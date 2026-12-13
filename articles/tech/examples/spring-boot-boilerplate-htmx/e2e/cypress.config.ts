import {defineConfig} from 'cypress';

export default defineConfig({
	screenshotsFolder: 'screenshots/cypress',
	e2e: {
		baseUrl: process.env.BASE_URL ?? 'http://localhost:8080',
		supportFile: 'cypress/support/e2e.ts',
		specPattern: 'cypress/e2e/**/*.cy.ts',
		video: false,
		screenshotOnRunFailure: true,
		viewportWidth: 1280,
		viewportHeight: 800,
		trashAssetsBeforeRuns: true
	}
});
