import {expect, test, type APIRequestContext} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const PASSWORD = 'secret123';
const OUTPUT_DIR = path.join(process.cwd(), 'screenshots', 'playwright');

function uniqueUsername(prefix: string): string {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function register(request: APIRequestContext, username: string): Promise<void> {
	const response = await request.post('/register', {
		data: {
			name: 'Playwright Screenshot User',
			email: `${username}@example.com`,
			username,
			password: PASSWORD
		}
	});
	expect(response.status(), await response.text()).toBe(201);
}

function shot(name: string): string {
	return path.join(OUTPUT_DIR, `${name}.png`);
}

test('captures the bookmark CRUD UI', async ({request, page}) => {
	test.setTimeout(60_000);
	fs.mkdirSync(OUTPUT_DIR, {recursive: true});

	const username = uniqueUsername('pwshot');
	await register(request, username);

	// 01 — login
	await page.goto('/ui/login');
	await page.screenshot({path: shot('01-login'), fullPage: true});

	await page.getByTestId('login-username').fill(username);
	await page.getByTestId('login-password').fill(PASSWORD);
	await Promise.all([
		page.waitForURL('**/ui/bookmarks'),
		page.getByTestId('login-submit').click()
	]);

	// 02 — empty state
	await expect(page.getByTestId('bookmark-panel')).toBeVisible();
	await expect(page.getByTestId('bookmark-list')).toContainText('No bookmarks yet');
	await page.screenshot({path: shot('02-empty-list'), fullPage: true});

	// 03 — filled add form
	await page.getByTestId('bookmark-title').fill('htmx docs');
	await page.getByTestId('bookmark-url').fill('https://htmx.org/docs/');
	await page.getByTestId('bookmark-notes').fill('Core concepts, hx-get, hx-post, hx-target');
	await page.screenshot({path: shot('03-add-form'), fullPage: true});

	await page.getByTestId('bookmark-submit').click();
	await expect(page.getByTestId('bookmark-item')).toHaveCount(1);

	// 04 — populated list
	await page.getByTestId('bookmark-title').fill('Spring Boot reference');
	await page.getByTestId('bookmark-url').fill('https://docs.spring.io/spring-boot/');
	await page.getByTestId('bookmark-notes').fill('Configuration and auto-configuration docs');
	await page.getByTestId('bookmark-submit').click();
	await expect(page.getByTestId('bookmark-item')).toHaveCount(2);
	await page.screenshot({path: shot('04-list'), fullPage: true});

	// 05 — edit form
	await page.getByTestId('bookmark-item').filter({hasText: 'htmx docs'})
		.getByTestId('bookmark-edit').click();
	await expect(page.getByTestId('bookmark-form')).toContainText('Edit bookmark');
	await expect(page.getByTestId('bookmark-title')).toHaveValue('htmx docs');
	await page.screenshot({path: shot('05-edit-form'), fullPage: true});

	// 06 — validation errors
	await page.getByTestId('bookmark-cancel').click();
	await expect(page.getByTestId('bookmark-form')).toContainText('Add a bookmark');
	await page.getByTestId('bookmark-url').fill('ftp://not-http');
	await page.getByTestId('bookmark-submit').click();
	await expect(page.getByTestId('bookmark-form')).toContainText('Title is required');
	await expect(page.getByTestId('bookmark-form')).toContainText('URL must start with http:// or https://');
	await page.screenshot({path: shot('06-validation-errors'), fullPage: true});
});
