package pro.teaz.wiki.map;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.security.CurrentUser;

/**
 * Finding places for maps in pages (frontend/src/editor/maps.ts), for
 * signed-in users (the editor's dialog). Mapbox draws the maps in the browser.
 */
@RestController
@RequestMapping("/api/map")
public class MapController {

	private final Geocoder geocoder;
	private final ShortLinks shortLinks;
	private final CurrentUser user;

	public MapController(Geocoder geocoder, ShortLinks shortLinks, CurrentUser user) {
		this.geocoder = geocoder;
		this.shortLinks = shortLinks;
		this.user = user;
	}

	@GetMapping("/search")
	public List<Geocoder.PlaceResult> search(@RequestParam String q,
			@RequestHeader(name = "Accept-Language", required = false) String language) {
		user.requireId();
		String query = q.strip();
		if (query.length() < 2) return List.of();
		if (query.length() > 300) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The address is too long.");
		return geocoder.search(query, language);
	}

	@GetMapping("/resolve")
	public Map<String, String> resolve(@RequestParam String url) {
		user.requireId();
		return Map.of("url", shortLinks.resolve(url));
	}
}
