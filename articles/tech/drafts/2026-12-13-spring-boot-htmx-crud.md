# Spring Boot Boilerplate + htmx: CRUD Without a SPA

Subtitle: I added list, create, edit, and delete screens to a JWT-secured Spring Boot 4 API — no React, no JSON parsing, and 10 passing browser tests.

**Published:** 2026-12-13 | **Pillar:** Tech / Backend | **Status:** DRAFT → Medium ready

**Tags:** spring boot, htmx, java, thymeleaf, testing

---

## The Hook

The [Spring Boot Boilerplate](https://github.com/Genc/spring-boot-boilerplate) gives you a clean starting point: Spring Boot 4.2, JPA, validation, JWT auth, PostgreSQL, MapStruct, Lombok, and Swagger. You can register a user and get a token in about two minutes.

What it does not give you is a screen.

Every time I need one, the reflex is the same: scaffold React, add a router, add an API client, add a form library, add a test runner, and spend the afternoon wiring `isLoading` states. For a small internal CRUD tool, that is a lot of machinery to show a list of links.

So I tried the other direction. I kept the boilerplate’s JWT API and built the UI with **Thymeleaf fragments and htmx**. The browser asks the server for HTML; the server returns HTML; htmx swaps it into the page. No client-side state, no JSON serialization in the browser, no second build pipeline.

The result is a bookmark manager with list, add, edit, delete, validation, a Postman collection, and two browser test suites — Playwright and Cypress — all passing.

Here is what it took.

## Why htmx Fits a Boilerplate

The boilerplate already has the hard parts:

- Spring Security with a stateless JWT filter
- Bean validation
- JPA repositories
- A production-shaped package layout

What is missing is the view layer. htmx lets you add one without changing the architecture. The server remains the source of truth:

| Concern | SPA approach | htmx approach |
| --- | --- | --- |
| List data | Fetch JSON, map to components | Return a `<section>` fragment |
| Add / edit | POST JSON, update local state | POST form, return updated panel |
| Validation | Parse error JSON, map fields | Return the form with errors rendered |
| Routing | Client router | Spring MVC mappings |
| Auth header | API client interceptor | One `htmx:configRequest` listener |

The trade-off is real: htmx is not the right tool for offline-first apps, rich drag-and-drop editors, or clients with many independent widgets. For a CRUD screen on top of a REST API, it is often exactly enough.

## The Shape of the Feature

I added one entity and two controllers:

```
Bookmark
├── REST API      /api/bookmarks        JSON for Postman, mobile, future clients
└── htmx UI       /ui/bookmarks/**      HTML fragments for the browser
        └── shared BookmarkService      one implementation of the rules
```

Both controllers call the same service. That matters: the browser and the API cannot drift into two different definitions of “valid bookmark.”

### Step 1: The entity owns its user

A CRUD demo that returns every row to every user is a security bug with a nice stylesheet. The bookmark stores its owner, and every repository query is scoped by username:

```java
@Entity
@Table(name = "BOOKMARKS")
public class Bookmark {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 500)
    private String url;

    @Column(length = 1000)
    private String notes;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }
}
```

The repository deliberately does **not** expose a plain `findAll()`:

```java
public interface BookmarkRepository extends JpaRepository<Bookmark, Long> {

    List<Bookmark> findAllByOwnerUsernameOrderByCreatedAtDesc(String username);

    Optional<Bookmark> findByIdAndOwnerUsername(Long id, String username);

    long countByOwnerUsername(String username);
}
```

If a request asks for someone else’s id, `findByIdAndOwnerUsername` returns empty and the service throws a 404. No ownership check is bolted on after the fact.

### Step 2: One service, two controllers

The service is small on purpose. It resolves the authenticated user, applies the request, and saves:

```java
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BookmarkService {

    private final BookmarkRepository bookmarkRepository;
    private final UserRepository userRepository;

    public List<Bookmark> findAll(String username) {
        return bookmarkRepository.findAllByOwnerUsernameOrderByCreatedAtDesc(username);
    }

    @Transactional
    public Bookmark create(String username, BookmarkRequest request) {
        User owner = userRepository.findByUsername(username);
        Bookmark bookmark = new Bookmark();
        bookmark.setOwner(owner);
        apply(bookmark, request);
        return bookmarkRepository.save(bookmark);
    }

    @Transactional
    public Bookmark update(Long id, String username, BookmarkRequest request) {
        Bookmark bookmark = bookmarkRepository
                .findByIdAndOwnerUsername(id, username)
                .orElseThrow(() -> new BookmarkNotFoundException(id));
        apply(bookmark, request);
        return bookmarkRepository.save(bookmark);
    }

    private void apply(Bookmark bookmark, BookmarkRequest request) {
        bookmark.setTitle(request.getTitle().trim());
        bookmark.setUrl(trimToNull(request.getUrl()));
        bookmark.setNotes(trimToNull(request.getNotes()));
    }
}
```

The JSON controller is a thin adapter. `Authentication.getName()` gives the username that the JWT filter already verified:

```java
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/bookmarks")
public class BookmarkRestController {

    private final BookmarkService bookmarkService;

    @GetMapping
    public List<BookmarkResponse> findAll(Authentication authentication) {
        return bookmarkService.findAll(authentication.getName())
                .stream()
                .map(BookmarkResponse::from)
                .toList();
    }

    @PostMapping
    public ResponseEntity<BookmarkResponse> create(
            @Valid @RequestBody BookmarkRequest request,
            Authentication authentication) {

        var created = bookmarkService.create(authentication.getName(), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BookmarkResponse.from(created));
    }
}
```

The htmx controller returns template names instead of response bodies. Its save endpoint handles both create and update:

```java
@Controller
@RequiredArgsConstructor
@RequestMapping("/ui")
public class BookmarkUiController {

    private static final String PANEL = "bookmark/panel :: panel";

    private final BookmarkService bookmarkService;

    @PostMapping("/bookmarks/save")
    public String save(@Valid @ModelAttribute("bookmarkForm") BookmarkRequest form,
                       BindingResult bindingResult,
                       Model model,
                       Authentication authentication) {

        if (bindingResult.hasErrors()) {
            populate(model, authentication.getName());
            return PANEL;   // 200 + form with errors, so htmx swaps it
        }

        if (form.getId() == null) {
            bookmarkService.create(authentication.getName(), form);
        } else {
            bookmarkService.update(form.getId(), authentication.getName(), form);
        }

        model.addAttribute("bookmarkForm", new BookmarkRequest());
        populate(model, authentication.getName());
        return PANEL;
    }
}
```

Returning the **whole panel** after every mutation is the simplest way to keep the list, the form, and the counter consistent. The alternative — returning a row plus out-of-band swaps for the counter and form — is more surgical, but it spreads update logic across three fragments.

### Step 3: Templates that behave like components

The form is a fragment. It renders “Add” or “Edit” based on whether the id is present:

```html
<form id="bookmark-form"
      th:fragment="form"
      th:object="${bookmarkForm}"
      hx-post="/ui/bookmarks/save"
      hx-target="#bookmark-panel"
      hx-swap="outerHTML">

    <input type="hidden" th:field="*{id}">

    <h2 th:text="${bookmarkForm.id == null} ? 'Add a bookmark' : 'Edit bookmark'">
        Add a bookmark
    </h2>

    <input id="title" type="text" th:field="*{title}">
    <p class="error" th:if="${#fields.hasErrors('title')}" th:errors="*{title}"></p>

    <button type="submit"
            th:text="${bookmarkForm.id == null} ? 'Add bookmark' : 'Save changes'">
        Add bookmark
    </button>
</form>
```

Thymeleaf lets you use htmx attributes directly with `th:hx-get` and `th:hx-delete`. The list row wires edit and delete without a line of JavaScript:

```html
<article th:each="bookmark : ${bookmarks}" data-testid="bookmark-item">
    <h2 th:text="${bookmark.title}">Title</h2>

    <a th:if="${bookmark.url}"
       th:href="${bookmark.url}"
       th:text="${bookmark.url}"></a>

    <button th:hx-get="@{/ui/bookmarks/{id}/form(id=${bookmark.id})}"
            hx-target="#bookmark-form"
            hx-swap="outerHTML">Edit</button>

    <button th:hx-delete="@{/ui/bookmarks/{id}(id=${bookmark.id})}"
            hx-target="#bookmark-panel"
            hx-swap="outerHTML"
            th:hx-confirm="'Delete &quot;' + ${bookmark.title} + '&quot;?'">
        Delete
    </button>
</article>
```

Clicking **Edit** replaces only the form with a pre-filled form. Clicking **Delete** asks for confirmation, calls `DELETE`, and swaps the whole panel with the new list.

### Step 4: Getting the JWT onto every htmx request

The htmx page is a public shell. It contains no data, so Spring Security can serve it without a token. The fragments are still protected.

On login, a small vanilla-JS handler posts to the existing `/login` endpoint and stores the token:

```javascript
const response = await fetch('/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username, password})
});

const data = await response.json();
localStorage.setItem('jwt', data.token);
window.location.replace('/ui/bookmarks');
```

Then one listener adds the header to every htmx call:

```javascript
document.body.addEventListener('htmx:configRequest', function (event) {
    const jwt = localStorage.getItem('jwt');

    if (jwt) {
        event.detail.headers['Authorization'] = 'Bearer ' + jwt;
        return;
    }

    if (document.body.dataset.page === 'bookmarks') {
        event.preventDefault();
        window.location.replace('/ui/login');
    }
});

document.body.addEventListener('htmx:responseError', function (event) {
    if ([401, 403].includes(event.detail.xhr.status)) {
        localStorage.removeItem('jwt');
        window.location.replace('/ui/login');
    }
});
```

The security config change is two lines: permit the login page, the static assets, and the public bookmark shell. Everything under `/ui/bookmarks/**` still requires authentication.

```java
.requestMatchers(
    "/register", "/login", "/css/**", "/js/**",
    "/favicon.ico", "/error", "/ui/login")
.permitAll()
.requestMatchers(HttpMethod.GET, "/ui/bookmarks")
.permitAll()
.anyRequest()
.authenticated()
```

That last `permitAll` is only for the **exact** page. `/ui/bookmarks/panel` and `/ui/bookmarks/{id}/form` fall through to `authenticated()`, so an unauthenticated curl gets a 401 even though it can load the shell.

### Step 5: Validation without JSON gymnastics

The same `@Valid` annotations run for both the API and the form:

```java
public class BookmarkRequest {

    private Long id;

    @NotBlank(message = "Title is required")
    @Size(max = 120, message = "Title must be 120 characters or less")
    private String title;

    @Size(max = 500, message = "URL must be 500 characters or less")
    @Pattern(regexp = "^(https?://.*)?$",
             message = "URL must start with http:// or https://")
    private String url;
}
```

The only deliberate difference is the HTTP status. The JSON API returns `400` with field messages. The HTML endpoint returns `200` with the form fragment, because htmx does not swap 4xx responses by default. The user sees the error inline, and their input is preserved.

If you prefer `422`, keep it and add an `htmx:beforeSwap` handler that allows the swap. That is a valid design; the important part is to decide once and be consistent.

## The Postman Collection

The collection covers the stock endpoints and the new CRUD API. It is built as a chain:

1. **Register** generates a unique username in a pre-request script, so the collection can run repeatedly.
2. **Login** saves the JWT into the collection variable `token`.
3. **Create bookmark** saves the returned id into `bookmarkId`.
4. Get, update, and delete reuse those variables.

There are also negative tests: `GET /hello` without a token must return 401, and an invalid bookmark must return 400 with both validation messages.

Headless run:

```bash
npx newman run postman/Spring-Boot-Boilerplate-htmx.postman_collection.json \
  --env-var baseUrl=http://localhost:8080
```

Verified output:

```
requests:     12
assertions:   23
failed:        0
duration:    492ms
```

## The Browser Tests: Playwright and Cypress

I did not want “it works on my machine” as the closing argument, so the project includes both suites. Each test registers a fresh user through `/register`, logs in through the real form, and then drives the UI.

### Playwright

```typescript
test.beforeEach(async ({request, page}) => {
    username = uniqueUsername('pw');
    await register(request, username);

    await page.goto('/ui/login');
    await page.getByTestId('login-username').fill(username);
    await page.getByTestId('login-password').fill(PASSWORD);
    await page.getByTestId('login-submit').click();

    await expect(page.getByTestId('bookmark-panel')).toBeVisible();
});

test('edits a bookmark and keeps the list in sync', async ({page}) => {
    await page.getByTestId('bookmark-title').fill('Old title');
    await page.getByTestId('bookmark-submit').click();

    await page.getByTestId('bookmark-edit').click();
    await expect(page.getByTestId('bookmark-title')).toHaveValue('Old title');

    await page.getByTestId('bookmark-title').fill('New title');
    await page.getByTestId('bookmark-submit').click();

    await expect(page.getByTestId('bookmark-item-title')).toHaveText('New title');
    await expect(page.getByTestId('bookmark-form')).toContainText('Add a bookmark');
});
```

Run it against a server on port 18080:

```bash
cd e2e
npm install
npx playwright install chromium
BASE_URL=http://localhost:18080 npx playwright test
```

Result:

```
5 passed (3.9s)
```

### Cypress

The Cypress spec covers the same five scenarios with the same `data-testid` hooks:

```typescript
it('deletes a bookmark after confirmation', () => {
    cy.get('[data-testid="bookmark-title"]').type('Delete me');
    cy.get('[data-testid="bookmark-submit"]').click();
    cy.get('[data-testid="bookmark-item"]').should('have.length', 1);

    cy.on('window:confirm', () => true);
    cy.get('[data-testid="bookmark-delete"]').click();

    cy.get('[data-testid="bookmark-item"]').should('have.length', 0);
    cy.get('[data-testid="bookmark-list"]').should('contain.text', 'No bookmarks yet');
});
```

```bash
BASE_URL=http://localhost:18080 npx cypress run
```

Result:

```
5 passing (4s)
```

Both suites live in the `e2e/` folder. `npm test` runs Playwright first, then Cypress.

## What Broke

Three things cost more time than the Java code:

1. **The login page had no mapping.** I permitted `/ui/login` in Spring Security and forgot to add a `@GetMapping("/ui/login")` to the controller. The security filter let the request through, Spring MVC returned 404, and Playwright timed out waiting for a username field. The fix was one method.

2. **A missing `data-testid` on the list.** The panel rendered the empty state, but the test could not find `bookmark-list`. The section existed; the attribute did not. The browser snapshot in the Playwright failure report showed the content immediately.

3. **Cypress does not normalize whitespace in `contain.text`.** Asserting `1 saved link` failed because Thymeleaf rendered `1\n\t\t\t\tsaved link`. The fix was to assert on a dedicated count element rather than a sentence.

None of these are htmx problems. They are the normal friction of testing a rendered page — and exactly why the browser tests earned their keep.

## Production Notes

- The upstream `ddl-auto: create` drops the schema on restart. Use `update` or migrations for anything you care about.
- A JWT in `localStorage` is simple, but any XSS can read it. For production, prefer an HttpOnly cookie or a server-side session/BFF.
- The list is not paginated. Add `Pageable` and a “load more” button with `hx-trigger="revealed"` when it grows.
- The token expires after 10 minutes in the boilerplate config. The `htmx:responseError` listener handles that by redirecting to login.

## Run It

The full example is in the article repository at `tech/examples/spring-boot-boilerplate-htmx/`.

```bash
docker compose up -d db
mvn clean package
java -jar target/spring-boot-boilerplate.jar
```

Open <http://localhost:8080/ui/login>, register a user with the Postman collection or a single curl, and log in.

The point is not that every Spring Boot app should drop its SPA. It is that a JWT-secured API and a server-rendered CRUD screen can coexist with surprisingly little code — and that “no frontend build step” is still a legitimate architectural choice in 2026.

If you try it, the interesting question is where htmx stops being enough for you. For me, it stopped at drag-and-drop and offline mode. For a list of bookmarks, it never started.

---

**Repo:** `tech/examples/spring-boot-boilerplate-htmx/` · **Upstream:** [Genc/spring-boot-boilerplate](https://github.com/Genc/spring-boot-boilerplate) · **htmx:** [htmx.org](https://htmx.org/)

**SEO checklist:** 2 internal links (add Medium URLs after the first post is live), 1 architecture diagram (add before publishing), title 50 chars.
