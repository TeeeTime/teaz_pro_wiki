package pro.teaz.wiki.map;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Locale;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.WikiProperties;

/**
 * Where a maps app's short link leads (maps.app.goo.gl/…, apple.co/…), so
 * the editor can read the place from the full link. Only these hosts are
 * ever requested: a redirect to anywhere else is returned, not followed,
 * so the backend can't be steered to other servers.
 */
@Component
public class ShortLinks {

	static final Set<String> HOSTS = Set.of("maps.app.goo.gl", "goo.gl", "g.co", "apple.co", "maps.apple");
	private static final int MAX_HOPS = 5;

	private final HttpClient http = MapHttp.client();
	private final String userAgent;

	public ShortLinks(WikiProperties properties) {
		this.userAgent = MapHttp.userAgent(properties);
	}

	static boolean isShortLink(URI uri) {
		return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
				&& HOSTS.contains(uri.getHost().toLowerCase(Locale.ROOT)) && uri.getPort() == -1
				&& uri.getUserInfo() == null;
	}

	public String resolve(String link) {
		URI uri = parse(link);
		if (uri == null || !isShortLink(uri)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Not a short link of a maps app.");
		}
		try {
			for (int hop = 0; hop < MAX_HOPS; hop++) {
				HttpRequest request = HttpRequest.newBuilder(uri)
						.timeout(MapHttp.TIMEOUT)
						.header("User-Agent", userAgent)
						.GET()
						.build();
				HttpResponse<Void> response = http.send(request, HttpResponse.BodyHandlers.discarding());
				String location = response.headers().firstValue("Location").orElse(null);
				if (response.statusCode() / 100 != 3 || location == null) break;
				URI next = parse(uri.resolve(location.strip().replace(" ", "%20")).toString());
				if (next == null) break;
				if (!isShortLink(next)) return next.toString();
				uri = next;
			}
		} catch (IOException | IllegalArgumentException e) {
			// Same answer as a link that doesn't redirect.
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
				"This link could not be followed. Open it and copy the full link from the address bar, or paste the address.");
	}

	private static URI parse(String link) {
		try {
			return new URI(link.strip());
		} catch (URISyntaxException e) {
			return null;
		}
	}
}
