package com.farukgenc.boilerplate.springboot.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * A bookmark owned by a single user.
 *
 * <p>The owner is stored as a foreign key so one user can never read or mutate
 * another user's rows. Every query in {@link com.farukgenc.boilerplate.springboot.repository.BookmarkRepository}
 * is scoped by the owner's username.</p>
 */
@Getter
@Setter
@Entity
@NoArgsConstructor
@Table(name = "BOOKMARKS")
public class Bookmark {

	private static final DateTimeFormatter DISPLAY_FORMAT =
			DateTimeFormatter.ofPattern("dd MMM yyyy, HH:mm").withZone(ZoneOffset.UTC);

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

	public String getCreatedAtDisplay() {
		return createdAt == null ? "" : DISPLAY_FORMAT.format(createdAt);
	}
}
