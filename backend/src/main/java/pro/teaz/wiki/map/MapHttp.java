package pro.teaz.wiki.map;

import java.net.ProxySelector;
import java.net.http.HttpClient;
import java.time.Duration;

import pro.teaz.wiki.WikiProperties;

/** The HTTP client for OpenStreetMap and short links: identifies the app, never follows redirects on its own. */
final class MapHttp {

	static final Duration TIMEOUT = Duration.ofSeconds(10);

	private MapHttp() {
	}

	static HttpClient client() {
		return HttpClient.newBuilder()
				.connectTimeout(Duration.ofSeconds(5))
				.followRedirects(HttpClient.Redirect.NEVER)
				// Only set where the JVM has a proxy configured (not in prod).
				.proxy(ProxySelector.getDefault())
				.build();
	}

	/** OSM's policies ask for a User-Agent that names the app and where to find it. */
	static String userAgent(WikiProperties properties) {
		return "TeazWiki/1.0 (+" + properties.publicUrl() + ")";
	}
}
