package com.farukgenc.boilerplate.springboot.dto;

import com.farukgenc.boilerplate.springboot.model.Bookmark;

import java.time.Instant;

public record BookmarkResponse(
		Long id,
		String title,
		String url,
		String notes,
		Instant createdAt
) {

	public static BookmarkResponse from(Bookmark bookmark) {
		return new BookmarkResponse(
				bookmark.getId(),
				bookmark.getTitle(),
				bookmark.getUrl(),
				bookmark.getNotes(),
				bookmark.getCreatedAt()
		);
	}
}
