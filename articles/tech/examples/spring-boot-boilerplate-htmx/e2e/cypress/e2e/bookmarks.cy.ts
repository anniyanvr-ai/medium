const PASSWORD = 'secret123';

function uniqueUsername(prefix: string): string {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

describe('Bookmarks UI', () => {
	let username: string;

	beforeEach(() => {
		username = uniqueUsername('cy');

		cy.request('POST', '/register', {
			name: 'Cypress User',
			email: `${username}@example.com`,
			username,
			password: PASSWORD
		}).its('status').should('eq', 201);

		cy.visit('/ui/login');
		cy.get('[data-testid="login-username"]').type(username);
		cy.get('[data-testid="login-password"]').type(PASSWORD);
		cy.get('[data-testid="login-submit"]').click();

		cy.url().should('include', '/ui/bookmarks');
		cy.get('[data-testid="bookmark-panel"]').should('be.visible');
		cy.get('[data-testid="bookmark-list"]').should('contain.text', 'No bookmarks yet');
	});

	it('rejects an invalid login', () => {
		cy.get('[data-testid="logout"]').click();
		cy.url().should('include', '/ui/login');

		cy.get('[data-testid="login-username"]').type(username);
		cy.get('[data-testid="login-password"]').type('wrong-password');
		cy.get('[data-testid="login-submit"]').click();

		cy.get('[data-testid="login-error"]')
			.should('be.visible')
			.and('have.text', 'Invalid username or password');
		cy.url().should('include', '/ui/login');
	});

	it('lists a created bookmark without a page reload', () => {
		cy.get('[data-testid="bookmark-title"]').type('htmx docs');
		cy.get('[data-testid="bookmark-url"]').type('https://htmx.org/docs/');
		cy.get('[data-testid="bookmark-notes"]').type('Core concepts and attributes');
		cy.get('[data-testid="bookmark-submit"]').click();

		cy.get('[data-testid="bookmark-item"]')
			.should('have.length', 1)
			.and('contain.text', 'htmx docs')
			.and('contain.text', 'Core concepts and attributes');

		cy.get('[data-testid="bookmark-count"]').should('have.text', '1');
	});

	it('edits a bookmark and keeps the list in sync', () => {
		cy.get('[data-testid="bookmark-title"]').type('Old title');
		cy.get('[data-testid="bookmark-url"]').type('https://example.com/old');
		cy.get('[data-testid="bookmark-submit"]').click();

		cy.get('[data-testid="bookmark-item"]').should('contain.text', 'Old title');
		cy.get('[data-testid="bookmark-edit"]').click();

		cy.get('[data-testid="bookmark-form"]').should('contain.text', 'Edit bookmark');
		cy.get('[data-testid="bookmark-title"]').should('have.value', 'Old title');

		cy.get('[data-testid="bookmark-title"]').clear().type('New title');
		cy.get('[data-testid="bookmark-notes"]').type('Edited in Cypress');
		cy.get('[data-testid="bookmark-submit"]').click();

		cy.get('[data-testid="bookmark-item-title"]').should('have.text', 'New title');
		cy.get('[data-testid="bookmark-form"]').should('contain.text', 'Add a bookmark');
		cy.get('[data-testid="bookmark-title"]').should('have.value', '');
	});

	it('shows bean validation errors and keeps the entered values', () => {
		cy.get('[data-testid="bookmark-url"]').type('ftp://not-http');
		cy.get('[data-testid="bookmark-submit"]').click();

		cy.get('[data-testid="bookmark-form"]')
			.should('contain.text', 'Title is required')
			.and('contain.text', 'URL must start with http:// or https://');
		cy.get('[data-testid="bookmark-url"]').should('have.value', 'ftp://not-http');
		cy.get('[data-testid="bookmark-list"]').should('contain.text', 'No bookmarks yet');
	});

	it('deletes a bookmark after confirmation', () => {
		cy.get('[data-testid="bookmark-title"]').type('Delete me');
		cy.get('[data-testid="bookmark-submit"]').click();
		cy.get('[data-testid="bookmark-item"]').should('have.length', 1);

		cy.on('window:confirm', () => true);
		cy.get('[data-testid="bookmark-delete"]').click();

		cy.get('[data-testid="bookmark-item"]').should('have.length', 0);
		cy.get('[data-testid="bookmark-list"]').should('contain.text', 'No bookmarks yet');
	});
});
