package pro.teaz.wiki.map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import pro.teaz.wiki.WikiProperties;
import pro.teaz.wiki.node.ContentText;
import tools.jackson.databind.json.JsonMapper;

class MapTests {

	private final JsonMapper json = JsonMapper.builder().build();

	@TempDir
	Path storage;

	private WikiProperties properties(String nominatimUrl) {
		return new WikiProperties(storage, "https://wiki.example", new WikiProperties.Keycloak("https://auth", "r", "c", null),
				new WikiProperties.Maps(nominatimUrl));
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
		ShortLinks links = new ShortLinks(properties("http://n"));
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
		String satellite = page.replace("\"aspect\":\"16:9\"", "\"aspect\":\"16:9\",\"look\":\"satellite\"");
		assertThat(content.check(satellite)).contains("Our office");
		String unknown = page.replace("\"aspect\":\"16:9\"", "\"aspect\":\"16:9\",\"look\":\"terrain\"");
		assertThatThrownBy(() -> content.check(unknown)).hasMessageContaining("unknown look");
		for (String link : new String[] {"https://maps.app.goo.gl/abc", "https://www.google.de/maps/place/X/@52.5,13.4,17z",
				"https://maps.apple.com/?ll=52.5,13.4", "https://www.google.com/maps/search/?api=1&query=Europa-Park%2C%20Rust"}) {
			String linked = page.replace("\"aspect\":\"16:9\"", "\"aspect\":\"16:9\",\"link\":\"" + link + "\"");
			assertThat(content.check(linked)).contains("Our office");
		}
		for (String link : new String[] {"javascript:alert(1)", "http://maps.app.goo.gl/abc", "https://evil.example/maps",
				"https://google.com.evil.example/maps", "https://user@maps.apple.com/", "https://goo.gl:8443/x",
				"https://www.openstreetmap.org/?mlat=52.5&mlon=13.4"}) {
			String linked = page.replace("\"aspect\":\"16:9\"", "\"aspect\":\"16:9\",\"link\":\"" + link + "\"");
			assertThatThrownBy(() -> content.check(linked)).as(link).hasMessageContaining("not from a maps app");
		}
	}
}
