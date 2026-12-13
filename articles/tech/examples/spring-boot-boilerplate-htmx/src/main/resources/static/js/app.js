(function () {
	'use strict';

	const TOKEN_KEY = 'jwt';

	function token() {
		return localStorage.getItem(TOKEN_KEY);
	}

	function goLogin() {
		localStorage.removeItem(TOKEN_KEY);
		window.location.replace('/ui/login');
	}

	// Every htmx request carries the JWT. The page itself is a public shell,
	// so no private data is ever rendered into a cacheable HTML response.
	document.body.addEventListener('htmx:configRequest', function (event) {
		const jwt = token();
		if (jwt) {
			event.detail.headers['Authorization'] = 'Bearer ' + jwt;
			return;
		}
		if (document.body.dataset.page === 'bookmarks') {
			event.preventDefault();
			goLogin();
		}
	});

	document.body.addEventListener('htmx:responseError', function (event) {
		const status = event.detail.xhr.status;
		if (status === 401 || status === 403) {
			goLogin();
		}
	});

	document.body.addEventListener('click', function (event) {
		if (event.target.closest('[data-action="logout"]')) {
			goLogin();
		}
	});

	document.addEventListener('DOMContentLoaded', function () {
		const page = document.body.dataset.page;

		if (page === 'bookmarks' && !token()) {
			goLogin();
			return;
		}

		if (page === 'login' && token()) {
			window.location.replace('/ui/bookmarks');
			return;
		}

		const form = document.getElementById('login-form');
		if (!form) {
			return;
		}

		form.addEventListener('submit', async function (event) {
			event.preventDefault();

			const error = document.getElementById('login-error');
			const button = form.querySelector('button[type="submit"]');
			error.hidden = true;
			button.disabled = true;

			try {
				const response = await fetch('/login', {
					method: 'POST',
					headers: {'Content-Type': 'application/json'},
					body: JSON.stringify({
						username: form.username.value.trim(),
						password: form.password.value
					})
				});

				if (!response.ok) {
					throw new Error('Invalid username or password');
				}

				const data = await response.json();
				localStorage.setItem(TOKEN_KEY, data.token);
				window.location.replace('/ui/bookmarks');
			} catch (err) {
				error.textContent = err.message;
				error.hidden = false;
				button.disabled = false;
			}
		});
	});
})();
