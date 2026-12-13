package com.farukgenc.boilerplate.springboot.controller;

import com.farukgenc.boilerplate.springboot.dto.BookmarkRequest;
import com.farukgenc.boilerplate.springboot.dto.BookmarkResponse;
import com.farukgenc.boilerplate.springboot.service.BookmarkService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * JSON CRUD API used by mobile apps, Postman, and any future SPA.
 * The htmx pages in {@link BookmarkUiController} reuse the same service.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/bookmarks")
@Tag(name = "Bookmark Service", description = "Per-user bookmark CRUD. Every operation is scoped to the JWT owner.")
public class BookmarkRestController {

	private final BookmarkService bookmarkService;

	@GetMapping
	@Operation(summary = "List the authenticated user's bookmarks")
	public List<BookmarkResponse> findAll(Authentication authentication) {
		return bookmarkService.findAll(authentication.getName())
				.stream()
				.map(BookmarkResponse::from)
				.toList();
	}

	@GetMapping("/{id}")
	@Operation(summary = "Get one bookmark")
	public BookmarkResponse findOne(@PathVariable Long id, Authentication authentication) {
		return BookmarkResponse.from(bookmarkService.findOne(id, authentication.getName()));
	}

	@PostMapping
	@Operation(summary = "Create a bookmark")
	public ResponseEntity<BookmarkResponse> create(@Valid @RequestBody BookmarkRequest request,
												   Authentication authentication) {
		final var created = bookmarkService.create(authentication.getName(), request);
		return ResponseEntity.status(HttpStatus.CREATED).body(BookmarkResponse.from(created));
	}

	@PutMapping("/{id}")
	@Operation(summary = "Update a bookmark")
	public BookmarkResponse update(@PathVariable Long id,
								   @Valid @RequestBody BookmarkRequest request,
								   Authentication authentication) {
		return BookmarkResponse.from(bookmarkService.update(id, authentication.getName(), request));
	}

	@DeleteMapping("/{id}")
	@Operation(summary = "Delete a bookmark")
	public ResponseEntity<Void> delete(@PathVariable Long id, Authentication authentication) {
		bookmarkService.delete(id, authentication.getName());
		return ResponseEntity.noContent().build();
	}
}
