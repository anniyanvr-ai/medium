package com.farukgenc.boilerplate.springboot.exceptions;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.NOT_FOUND)
public class BookmarkNotFoundException extends RuntimeException {

	public BookmarkNotFoundException(Long id) {
		super("Bookmark not found: " + id);
	}
}
