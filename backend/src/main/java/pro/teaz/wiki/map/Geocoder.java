package pro.teaz.wiki.map;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.WikiProperties;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Addresses and place names to coordinates, via OpenStreetMap's Nominatim.
 * Its usage policy allows at most one request a second from the whole app,
 * so requests queue here, and recent answers are kept (people search the
 * same thing again after a typo elsewhere).
 */
@Component
public class Geocoder {

	public record PlaceResult(String name, String description, double lat, double lng, int zoom) {
	}

	private static final int LIMIT = 6;
	private static final long MIN_INTERVAL_MS = 1100;
	private static final int CACHE_SIZE = 200;

	private final String baseUrl;
	private final String userAgent;
	private final JsonMapper json;
	private final HttpClient http = MapHttp.client();
	private long lastRequest;

	private final Map<String, List<PlaceResult>> cache = new LinkedHashMap<>(16, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<String, List<PlaceResult>> eldest) {
			return size() > CACHE_SIZE;
		}
	};

	public Geocoder(WikiProperties properties, JsonMapper json) {
		this.baseUrl = properties.maps().nominatimUrl();
		this.userAgent = MapHttp.userAgent(properties);
		this.json = json;
	}

	/**
	 * @param language the browser's Accept-Language, so names come in the reader's language; may be null
	 */
	public synchronized List<PlaceResult> search(String query, String language) {
		String lang = language == null ? "" : language;
		String key = lang + "\n" + query.toLowerCase();
		List<PlaceResult> cached = cache.get(key);
		if (cached != null) return cached;
		try {
			long wait = lastRequest + MIN_INTERVAL_MS - System.currentTimeMillis();
			if (wait > 0) Thread.sleep(wait);
			lastRequest = System.currentTimeMillis();
			HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + "/search?format=jsonv2&limit=" + LIMIT
					+ "&q=" + URLEncoder.encode(query, StandardCharsets.UTF_8)))
					.timeout(MapHttp.TIMEOUT)
					.header("User-Agent", userAgent)
					.GET();
			if (!lang.isBlank()) request.header("Accept-Language", lang);
			HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() != 200) throw new IOException("HTTP " + response.statusCode());
			List<PlaceResult> results = parse(json.readTree(response.body()));
			cache.put(key, results);
			return results;
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw unavailable();
		} catch (IOException | JacksonException e) {
			throw unavailable();
		}
	}

	static List<PlaceResult> parse(JsonNode array) {
		List<PlaceResult> results = new ArrayList<>();
		for (JsonNode place : array) {
			double lat = place.path("lat").asDouble(Double.NaN);
			double lng = place.path("lon").asDouble(Double.NaN);
			if (Double.isNaN(lat) || Double.isNaN(lng)) continue;
			String description = place.path("display_name").asString("");
			String name = place.path("name").asString("");
			if (name.isBlank()) name = description.split(",", 2)[0].strip();
			results.add(new PlaceResult(name, description, lat, lng, zoomFor(place.path("boundingbox"), lat)));
		}
		return results;
	}

	/** A zoom level at which the place's bounding box (south, north, west, east) about fills a map. */
	static int zoomFor(JsonNode box, double lat) {
		if (box.size() != 4) return 16;
		double height = Math.abs(box.get(1).asDouble(0) - box.get(0).asDouble(0));
		double width = Math.abs(box.get(3).asDouble(0) - box.get(2).asDouble(0)) * Math.cos(Math.toRadians(lat));
		double span = Math.max(height, width);
		if (!(span > 0)) return 17;
		int zoom = (int) Math.floor(Math.log(360 / span) / Math.log(2)) + 1;
		return Math.max(2, Math.min(18, zoom));
	}

	private static ResponseStatusException unavailable() {
		return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The address search is not available right now.");
	}
}
