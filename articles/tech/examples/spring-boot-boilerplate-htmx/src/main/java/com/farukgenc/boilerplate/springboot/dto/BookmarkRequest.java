package com.farukgenc.boilerplate.springboot.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Shared by the JSON API and the htmx form. The {@code id} is only used by the
 * form to decide between "create" and "update".
 */
@Getter
@Setter
@NoArgsConstructor
public class BookmarkRequest {

	private Long id;

	@NotBlank(message = "Title is required")
	@Size(max = 120, message = "Title must be 120 characters or less")
	private String title;

	@Size(max = 500, message = "URL must be 500 characters or less")
	@Pattern(regexp = "^(https?://.*)?$", message = "URL must start with http:// or https://")
	private String url;

	@Size(max = 1000, message = "Notes must be 1000 characters or less")
	private String notes;

	public BookmarkRequest(Long id, String title, String url, String notes) {
		this.id = id;
		this.title = title;
		this.url = url;
		this.notes = notes;
	}
}
