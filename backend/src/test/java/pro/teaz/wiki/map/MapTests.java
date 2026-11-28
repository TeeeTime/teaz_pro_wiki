package pro.teaz.wiki.map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.WikiProperties;
import pro.teaz.wiki.node.ContentText;
import tools.jackson.databind.json.JsonMapper;

class MapTests {

	private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 1, 2, 3};
	private final JsonMapper json = JsonMapper.builder().build();

	@TempDir
	Path storage;

	private WikiProperties properties(String tileUrl, String nominatimUrl) {
		return new WikiProperties(storage, "https://wiki.example", new WikiProperties.Keycloak("https://auth", "r", "c", null),
				new WikiProperties.Maps(tileUrl, nominatimUrl));
	}

	@Test
	void tileCoordinatesMustExistAtTheirZoom() {
		assertThat(MapTiles.valid(0, 0, 0)).isTrue();
		assertThat(MapTiles.valid(19, (1 << 19) - 1, 0)).isTrue();
		assertThat(MapTiles.valid(1, 2, 0)).isFalse();
		assertThat(MapTiles.valid(20, 0, 0)).isFalse();
		assertThat(MapTiles.valid(3, -1, 0)).isFalse();
	}

	@Test
	void tilesAreFetchedOnceThenServedFromDisk() throws Exception {
		AtomicInteger requests = new AtomicInteger();
		HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/", exchange -> {
			requests.incrementAndGet();
			boolean known = exchange.getRequestURI().getPath().equals("/2/1/3.png");
			assertThat(exchange.getRequestHeaders().getFirst("User-Agent")).startsWith("TeazWiki/");
			exchange.sendResponseHeaders(known ? 200 : 404, known ? PNG.length : -1);
			if (known) exchange.getResponseBody().write(PNG);
			exchange.close();
		});
		server.start();
		try {
			String base = "http://127.0.0.1:" + server.getAddress().getPort();
			MapTiles tiles = new MapTiles(properties(base + "/{z}/{x}/{y}.png", base));
			assertThat(tiles.get(2, 1, 3)).isEqualTo(PNG);
			assertThat(tiles.get(2, 1, 3)).isEqualTo(PNG);
			assertThat(requests).hasValue(1);
			assertThat(storage.resolve("map-tiles/2/1/3.png")).exists();
			// Upstream has none and there's nothing cached: 503, not a broken image.
			assertThatThrownBy(() -> tiles.get(2, 0, 0)).isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("503");
		} finally {
			server.stop(0);
		}
	}

	@Test
	void searchResultsGetANameAndAFittingZoom() {
		List<Geocoder.PlaceResult> results = Geocoder.parse(json.readTree("""
				[{"lat":"52.5162","lon":"13.3777","name":"Brandenburger Tor",
				  "display_name":"Brandenburger Tor, Pariser Platz, Berlin, Deutschland",
				  "boundingbox":["52.5161","52.5164","13.3774","13.3780"]},
				 {"lat":"52.52","lon":"13.40","name":"","display_name":"Berlin, Deutschland",
				  "boundingbox":["52.33","52.68","13.08","13.76"]},
				 {"lat":"x","lon":"13"}]
				"""));
		assertThat(results).hasSize(2);
		assertThat(results.get(0).name()).isEqualTo("Brandenburger Tor");
		assertThat(results.get(0).zoom()).isEqualTo(18);
		assertThat(results.get(1).name()).isEqualTo("Berlin");
		assertThat(results.get(1).zoom()).isBetween(9, 11);
	}

	@Test
	void onlyShortLinkHostsAreFollowed() {
		assertThat(ShortLinks.isShortLink(URI.create("https://maps.app.goo.gl/abc"))).isTrue();
		assertThat(ShortLinks.isShortLink(URI.create("https://apple.co/xyz"))).isTrue();
		assertThat(ShortLinks.isShortLink(URI.create("http://maps.app.goo.gl/abc"))).isFalse();
		assertThat(ShortLinks.isShortLink(URI.create("https://maps.app.goo.gl:8443/abc"))).isFalse();
		assertThat(ShortLinks.isShortLink(URI.create("https://user@maps.app.goo.gl/abc"))).isFalse();
		assertThat(ShortLinks.isShortLink(URI.create("https://localhost/abc"))).isFalse();
		ShortLinks links = new ShortLinks(properties("http://t", "http://n"));
		assertThatThrownBy(() -> links.resolve("https://internal.example/x")).hasMessageContaining("400");
	}

	@Test
	void mapLabelsAndCaptionsAreSearchableAndLocationsChecked() {
		ContentText content = new ContentText(json);
		String page = """
				{"type":"doc","content":[{"type":"mapBlock","attrs":{"width":100,"align":"center",
				 "map":{"lat":52.5,"lng":13.4,"zoom":16,"label":"Our office","caption":"Entrance at the back","aspect":"16:9"}}}]}
				""";
		assertThat(content.check(page)).contains("Our office").contains("Entrance at the back");
		String bad = page.replace("52.5", "\"52.5\"");
		assertThatThrownBy(() -> content.check(bad)).hasMessageContaining("valid location");
		String far = page.replace("52.5", "152.5");
		assertThatThrownBy(() -> content.check(far)).hasMessageContaining("valid location");
	}
}
