package com.farukgenc.boilerplate.springboot.service;

import com.farukgenc.boilerplate.springboot.dto.BookmarkRequest;
import com.farukgenc.boilerplate.springboot.exceptions.BookmarkNotFoundException;
import com.farukgenc.boilerplate.springboot.model.Bookmark;
import com.farukgenc.boilerplate.springboot.model.User;
import com.farukgenc.boilerplate.springboot.repository.BookmarkRepository;
import com.farukgenc.boilerplate.springboot.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BookmarkService {

	private final BookmarkRepository bookmarkRepository;

	private final UserRepository userRepository;

	public List<Bookmark> findAll(String username) {
		return bookmarkRepository.findAllByOwnerUsernameOrderByCreatedAtDesc(username);
	}

	public long count(String username) {
		return bookmarkRepository.countByOwnerUsername(username);
	}

	public Bookmark findOne(Long id, String username) {
		return bookmarkRepository.findByIdAndOwnerUsername(id, username)
				.orElseThrow(() -> new BookmarkNotFoundException(id));
	}

	@Transactional
	public Bookmark create(String username, BookmarkRequest request) {
		final User owner = userRepository.findByUsername(username);
		if (owner == null) {
			throw new IllegalStateException("Authenticated user no longer exists: " + username);
		}

		final Bookmark bookmark = new Bookmark();
		bookmark.setOwner(owner);
		apply(bookmark, request);
		return bookmarkRepository.save(bookmark);
	}

	@Transactional
	public Bookmark update(Long id, String username, BookmarkRequest request) {
		final Bookmark bookmark = findOne(id, username);
		apply(bookmark, request);
		return bookmarkRepository.save(bookmark);
	}

	@Transactional
	public void delete(Long id, String username) {
		bookmarkRepository.delete(findOne(id, username));
	}

	private void apply(Bookmark bookmark, BookmarkRequest request) {
		bookmark.setTitle(request.getTitle().trim());
		bookmark.setUrl(trimToNull(request.getUrl()));
		bookmark.setNotes(trimToNull(request.getNotes()));
	}

	private String trimToNull(String value) {
		return StringUtils.hasText(value) ? value.trim() : null;
	}
}
