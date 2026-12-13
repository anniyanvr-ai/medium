const PASSWORD = 'secret123';

function uniqueUsername(prefix: string): string {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

describe('Bookmark UI screenshots', () => {
	it('captures the CRUD states', () => {
		const username = uniqueUsername('cyshot');

		cy.request('POST', '/register', {
			name: 'Cypress Screenshot User',
			email: `${username}@example.com`,
			username,
			password: PASSWORD
		}).its('status').should('eq', 201);

		// 01 — login
		cy.visit('/ui/login');
		cy.screenshot('01-login', {capture: 'fullPage'});

		cy.get('[data-testid="login-username"]').type(username);
		cy.get('[data-testid="login-password"]').type(PASSWORD);
		cy.get('[data-testid="login-submit"]').click();

		// 02 — empty state
		cy.url().should('include', '/ui/bookmarks');
		cy.get('[data-testid="bookmark-list"]').should('contain.text', 'No bookmarks yet');
		cy.screenshot('02-empty-list', {capture: 'fullPage'});

		// 03 — filled add form
		cy.get('[data-testid="bookmark-title"]').type('htmx docs');
		cy.get('[data-testid="bookmark-url"]').type('https://htmx.org/docs/');
		cy.get('[data-testid="bookmark-notes"]').type('Core concepts, hx-get, hx-post, hx-target');
		cy.screenshot('03-add-form', {capture: 'fullPage'});

		cy.get('[data-testid="bookmark-submit"]').click();
		cy.get('[data-testid="bookmark-item"]').should('have.length', 1);

		// 04 — populated list
		cy.get('[data-testid="bookmark-title"]').type('Spring Boot reference');
		cy.get('[data-testid="bookmark-url"]').type('https://docs.spring.io/spring-boot/');
		cy.get('[data-testid="bookmark-notes"]').type('Configuration and auto-configuration docs');
		cy.get('[data-testid="bookmark-submit"]').click();
		cy.get('[data-testid="bookmark-item"]').should('have.length', 2);
		cy.screenshot('04-list', {capture: 'fullPage'});

		// 05 — edit form
		cy.contains('[data-testid="bookmark-item"]', 'htmx docs')
			.find('[data-testid="bookmark-edit"]')
			.click();
		cy.get('[data-testid="bookmark-form"]').should('contain.text', 'Edit bookmark');
		cy.get('[data-testid="bookmark-title"]').should('have.value', 'htmx docs');
		cy.screenshot('05-edit-form', {capture: 'fullPage'});

		// 06 — validation errors
		cy.get('[data-testid="bookmark-cancel"]').click();
		cy.get('[data-testid="bookmark-form"]').should('contain.text', 'Add a bookmark');
		cy.get('[data-testid="bookmark-url"]').type('ftp://not-http');
		cy.get('[data-testid="bookmark-submit"]').click();
		cy.get('[data-testid="bookmark-form"]')
			.should('contain.text', 'Title is required')
			.and('contain.text', 'URL must start with http:// or https://');
		cy.screenshot('06-validation-errors', {capture: 'fullPage'});
	});
});
