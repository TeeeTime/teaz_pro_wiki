package pro.teaz.wiki.map;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.security.CurrentUser;

/**
 * Maps in pages (frontend/src/editor/maps.ts): tiles for everyone who reads
 * a page, finding places only for signed-in users (the editor's dialog).
 */
@RestController
@RequestMapping("/api/map")
public class MapController {

	private final MapTiles tiles;
	private final Geocoder geocoder;
	private final ShortLinks shortLinks;
	private final CurrentUser user;

	public MapController(MapTiles tiles, Geocoder geocoder, ShortLinks shortLinks, CurrentUser user) {
		this.tiles = tiles;
		this.geocoder = geocoder;
		this.shortLinks = shortLinks;
		this.user = user;
	}

	/** Public, like the pages of public wikis: the same tiles for everyone, cached by browsers for a week. */
	@GetMapping("/tiles/{z}/{x}/{y}.png")
	public ResponseEntity<byte[]> tile(@PathVariable int z, @PathVariable int x, @PathVariable int y) {
		return ResponseEntity.ok()
				.contentType(MediaType.IMAGE_PNG)
				.cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
				.header("X-Content-Type-Options", "nosniff")
				.body(tiles.get(z, x, y));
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
