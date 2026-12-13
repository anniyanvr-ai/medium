package com.farukgenc.boilerplate.springboot.controller;

import com.farukgenc.boilerplate.springboot.dto.BookmarkRequest;
import com.farukgenc.boilerplate.springboot.model.Bookmark;
import com.farukgenc.boilerplate.springboot.service.BookmarkService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;

/**
 * Server-rendered htmx endpoints. Each mutation returns the whole panel HTML
 * fragment, so the browser never needs to know how to merge JSON into the DOM.
 */
@Controller
@RequiredArgsConstructor
@RequestMapping("/ui")
public class BookmarkUiController {

	private static final String PANEL = "bookmark/panel :: panel";

	private final BookmarkService bookmarkService;

	/**
	 * Public shell. Data is loaded by htmx with the Authorization header, which
	 * means the HTML page itself contains no private data and can be cached.
	 */
	@GetMapping("/bookmarks")
	public String page() {
		return "bookmark/page";
	}

	@GetMapping("/login")
	public String loginPage() {
		return "login";
	}

	@GetMapping("/bookmarks/panel")
	public String panel(Model model, Authentication authentication) {
		populate(model, authentication.getName());
		model.addAttribute("bookmarkForm", new BookmarkRequest());
		return PANEL;
	}

	@GetMapping("/bookmarks/form")
	public String emptyForm(Model model) {
		model.addAttribute("bookmarkForm", new BookmarkRequest());
		return "bookmark/form :: form";
	}

	@GetMapping("/bookmarks/{id}/form")
	public String editForm(@PathVariable Long id, Model model, Authentication authentication) {
		final Bookmark bookmark = bookmarkService.findOne(id, authentication.getName());
		model.addAttribute("bookmarkForm", toRequest(bookmark));
		return "bookmark/form :: form";
	}

	@PostMapping("/bookmarks/save")
	public String save(@Valid @ModelAttribute("bookmarkForm") BookmarkRequest form,
					   BindingResult bindingResult,
					   Model model,
					   Authentication authentication) {
		if (bindingResult.hasErrors()) {
			populate(model, authentication.getName());
			return PANEL;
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

	@DeleteMapping("/bookmarks/{id}")
	public String delete(@PathVariable Long id, Model model, Authentication authentication) {
		bookmarkService.delete(id, authentication.getName());
		model.addAttribute("bookmarkForm", new BookmarkRequest());
		populate(model, authentication.getName());
		return PANEL;
	}

	private void populate(Model model, String username) {
		model.addAttribute("bookmarks", bookmarkService.findAll(username));
		model.addAttribute("bookmarkCount", bookmarkService.count(username));
	}

	private BookmarkRequest toRequest(Bookmark bookmark) {
		return new BookmarkRequest(
				bookmark.getId(),
				bookmark.getTitle(),
				bookmark.getUrl(),
				bookmark.getNotes()
		);
	}
}
