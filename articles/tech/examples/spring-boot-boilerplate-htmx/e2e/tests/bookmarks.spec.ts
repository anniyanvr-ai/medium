import {expect, test, type APIRequestContext} from '@playwright/test';

const PASSWORD = 'secret123';

function uniqueUsername(prefix: string): string {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function register(request: APIRequestContext, username: string): Promise<void> {
	const response = await request.post('/register', {
		data: {
			name: 'Playwright User',
			email: `${username}@example.com`,
			username,
			password: PASSWORD
		}
	});
	expect(response.status(), await response.text()).toBe(201);
}

test.describe('Bookmarks UI', () => {
	let username: string;

	test.beforeEach(async ({request, page}) => {
		username = uniqueUsername('pw');
		await register(request, username);

		await page.goto('/ui/login');
		await page.getByTestId('login-username').fill(username);
		await page.getByTestId('login-password').fill(PASSWORD);

		await Promise.all([
			page.waitForURL('**/ui/bookmarks'),
			page.getByTestId('login-submit').click()
		]);

		await expect(page.getByTestId('bookmark-panel')).toBeVisible();
		await expect(page.getByTestId('bookmark-list')).toContainText('No bookmarks yet');
	});

	test('rejects an invalid login', async ({page}) => {
		await page.getByTestId('logout').click();
		await page.waitForURL('**/ui/login');

		await page.getByTestId('login-username').fill(username);
		await page.getByTestId('login-password').fill('wrong-password');
		await page.getByTestId('login-submit').click();

		await expect(page.getByTestId('login-error')).toHaveText('Invalid username or password');
		await expect(page).toHaveURL(/\/ui\/login/);
	});

	test('lists a created bookmark without a page reload', async ({page}) => {
		await page.getByTestId('bookmark-title').fill('htmx docs');
		await page.getByTestId('bookmark-url').fill('https://htmx.org/docs/');
		await page.getByTestId('bookmark-notes').fill('Core concepts and attributes');
		await page.getByTestId('bookmark-submit').click();

		const item = page.getByTestId('bookmark-item').filter({hasText: 'htmx docs'});
		await expect(item).toHaveCount(1);
		await expect(item.getByTestId('bookmark-item-title')).toHaveText('htmx docs');
		await expect(item).toContainText('Core concepts and attributes');
		await expect(page.getByTestId('bookmark-count')).toHaveText('1');
		await expect(page.getByTestId('bookmark-panel')).toContainText('saved link');
	});

	test('edits a bookmark and keeps the list in sync', async ({page}) => {
		await page.getByTestId('bookmark-title').fill('Old title');
		await page.getByTestId('bookmark-url').fill('https://example.com/old');
		await page.getByTestId('bookmark-submit').click();

		const item = page.getByTestId('bookmark-item').filter({hasText: 'Old title'});
		await expect(item).toHaveCount(1);

		await item.getByTestId('bookmark-edit').click();
		await expect(page.getByTestId('bookmark-form')).toContainText('Edit bookmark');
		await expect(page.getByTestId('bookmark-title')).toHaveValue('Old title');

		await page.getByTestId('bookmark-title').fill('New title');
		await page.getByTestId('bookmark-notes').fill('Edited in Playwright');
		await page.getByTestId('bookmark-submit').click();

		await expect(page.getByTestId('bookmark-item-title')).toHaveText('New title');
		await expect(page.getByTestId('bookmark-form')).toContainText('Add a bookmark');
		await expect(page.getByTestId('bookmark-title')).toHaveValue('');
	});

	test('shows bean validation errors and keeps the entered values', async ({page}) => {
		await page.getByTestId('bookmark-url').fill('ftp://not-http');
		await page.getByTestId('bookmark-submit').click();

		await expect(page.getByTestId('bookmark-form')).toContainText('Title is required');
		await expect(page.getByTestId('bookmark-form')).toContainText('URL must start with http:// or https://');
		await expect(page.getByTestId('bookmark-url')).toHaveValue('ftp://not-http');
		await expect(page.getByTestId('bookmark-list')).toContainText('No bookmarks yet');
	});

	test('deletes a bookmark after confirmation', async ({page}) => {
		await page.getByTestId('bookmark-title').fill('Delete me');
		await page.getByTestId('bookmark-submit').click();
		await expect(page.getByTestId('bookmark-item')).toHaveCount(1);

		page.once('dialog', dialog => dialog.accept());
		await page.getByTestId('bookmark-delete').click();

		await expect(page.getByTestId('bookmark-item')).toHaveCount(0);
		await expect(page.getByTestId('bookmark-list')).toContainText('No bookmarks yet');
	});
});
