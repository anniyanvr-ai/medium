# Spring Boot Boilerplate + htmx Bookmarks

A companion project for the article **“Spring Boot Boilerplate + htmx: CRUD Without a SPA”**.

It starts from [Genc/spring-boot-boilerplate](https://github.com/Genc/spring-boot-boilerplate) (Apache-2.0) and adds a per-user bookmark CRUD screen built with **Thymeleaf fragments + htmx 2**. The existing JWT auth, validation, Swagger, and PostgreSQL setup are reused unchanged.

## What was added

| Area | Files |
| --- | --- |
| Entity / repository | `model/Bookmark.java`, `repository/BookmarkRepository.java` |
| Business logic | `service/BookmarkService.java` |
| JSON API | `controller/BookmarkRestController.java` (`/api/bookmarks`) |
| HTML / htmx API | `controller/BookmarkUiController.java` (`/ui/bookmarks/**`) |
| DTOs | `dto/BookmarkRequest.java`, `dto/BookmarkResponse.java` |
| Templates | `templates/login.html`, `templates/bookmark/{page,panel,form,list}.html` |
| Assets | `static/js/{htmx.min.js,app.js}`, `static/css/app.css` |
| Security | `SecurityConfiguration.java` (public shell + fragments behind JWT) |
| Postman | `postman/*.postman_collection.json`, `postman/*.postman_environment.json` |
| E2E tests | `e2e/tests/bookmarks.spec.ts` (Playwright), `e2e/cypress/e2e/bookmarks.cy.ts` (Cypress) |

## Run it

Requirements: Java 25, Maven 3.9+, Docker, Node 22/24/26 for the E2E suites.

```bash
# 1. PostgreSQL only (the app runs from Maven)
docker compose up -d db

# 2. Build and run
mvn clean package
java -jar target/spring-boot-boilerplate.jar
```

Then open:

- UI: <http://localhost:8080/ui/login>
- Swagger UI: <http://localhost:8080/swagger-ui.html>
- Health: <http://localhost:8080/actuator/health>

Create a user first (the login page has no sign-up form):

```bash
curl -X POST http://localhost:8080/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Demo","email":"demo@example.com","username":"demo","password":"secret123"}'
```

The JWT expires after **10 minutes** (`jwt.expirationMinute` in `application.yml`). The UI redirects to `/ui/login` on `401`.

## How the htmx flow works

```
GET  /ui/login                 public shell
POST /login                    JSON -> JWT (existing endpoint)
GET  /ui/bookmarks             public HTML shell (no data)
GET  /ui/bookmarks/panel       panel fragment          [JWT]
GET  /ui/bookmarks/{id}/form   edit form fragment       [JWT]
POST /ui/bookmarks/save        create or update -> panel [JWT]
DELETE /ui/bookmarks/{id}      delete -> panel          [JWT]
```

`static/js/app.js` listens for `htmx:configRequest` and injects
`Authorization: Bearer <token>` into every htmx request. The page shell contains no private data, so it is safe to serve without a token; the fragments are still protected by Spring Security.

The same service powers the JSON API used by Postman:

```
GET    /api/bookmarks
GET    /api/bookmarks/{id}
POST   /api/bookmarks
PUT    /api/bookmarks/{id}
DELETE /api/bookmarks/{id}
```

Every query is scoped by the authenticated username (`findAllByOwnerUsername...`), so one user cannot read or mutate another user’s rows.

## Postman

Import both files:

- `postman/Spring-Boot-Boilerplate-htmx.postman_collection.json`
- `postman/local.postman_environment.json`

Run the collection top to bottom. **Register** generates a unique username, **Login** stores the JWT, and **Create bookmark** stores the id used by the update/delete requests.

Headless run (verified with Newman: 12 requests, 23 assertions):

```bash
npx newman run postman/Spring-Boot-Boilerplate-htmx.postman_collection.json \
  --env-var baseUrl=http://localhost:8080
```

## E2E tests

With the app running on port 8080:

```bash
cd e2e
npm install
npx playwright install chromium

BASE_URL=http://localhost:8080 npm run test:playwright
BASE_URL=http://localhost:8080 npm run test:cypress
```

Or both suites:

```bash
BASE_URL=http://localhost:8080 npm test
```

Each spec registers a fresh user through `/register`, logs in through the real login form, and covers create, list, edit, validation errors, and delete-with-confirmation.

Point `BASE_URL` at another port when needed, e.g. `BASE_URL=http://localhost:18080`.

## Screenshots

Both suites can capture the same six UI states (login, empty list, filled add form, populated list, edit form, validation errors):

```bash
cd e2e
BASE_URL=http://localhost:8080 npm run shots
```

Individual suites:

```bash
npm run shots:playwright   # -> e2e/screenshots/playwright/*.png
npm run shots:cypress      # -> e2e/screenshots/cypress/screenshots.cy.ts/*.png
```

**Playwright — populated list**

![Playwright bookmark list](e2e/screenshots/playwright/04-list.png)

**Cypress — populated list**

![Cypress bookmark list](e2e/screenshots/cypress/screenshots.cy.ts/04-list.png)

The committed screenshots are the Playwright `1280px` captures and the Cypress `2x` captures downscaled to `1400px` to keep the repository small.

## Notes / production hardening

- `ddl-auto: create` drops the schema on every restart (upstream default). Switch to `update` or Flyway for persistent local data.
- JWT in `localStorage` is simple but exposed to XSS. For production, prefer an HttpOnly cookie or a backend-for-frontend that keeps the token server-side.
- The htmx endpoints return `200` with a validation-error fragment instead of `422`, because htmx does not swap error responses by default. Returning `422` plus `htmx:beforeSwap` is a valid alternative.
- The bookmark list is not paginated. Add a `Pageable` parameter and an infinite-scroll trigger when the list grows.

## Attribution

Upstream project: <https://github.com/Genc/spring-boot-boilerplate> — Apache License 2.0. See `LICENSE`.
