package com.farukgenc.boilerplate.springboot.repository;

import com.farukgenc.boilerplate.springboot.model.Bookmark;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BookmarkRepository extends JpaRepository<Bookmark, Long> {

	/**
	 * Never expose findAll(): every read must be scoped to the authenticated user.
	 */
	List<Bookmark> findAllByOwnerUsernameOrderByCreatedAtDesc(String username);

	Optional<Bookmark> findByIdAndOwnerUsername(Long id, String username);

	long countByOwnerUsername(String username);
}
