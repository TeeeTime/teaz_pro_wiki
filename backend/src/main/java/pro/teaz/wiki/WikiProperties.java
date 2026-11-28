package pro.teaz.wiki;

import java.nio.file.Path;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Settings under {@code wiki.*}, see application.properties.
 *
 * @param storageDir where uploaded images are kept
 * @param publicUrl  the app's own URL, for links in link previews
 * @param keycloak   Admin API access for the user search
 * @param maps       where addresses are looked up (pro.teaz.wiki.map)
 */
@ConfigurationProperties("wiki")
public record WikiProperties(Path storageDir, @DefaultValue("http://localhost:5173") String publicUrl,
		@DefaultValue Keycloak keycloak, @DefaultValue Maps maps) {

	/**
	 * @param adminClientSecret unset or blank = MockUserDirectory
	 */
	public record Keycloak(
			@DefaultValue("https://auth.teaz.pro") String url,
			@DefaultValue("teazpro") String realm,
			@DefaultValue("wiki-admin") String adminClientId,
			String adminClientSecret) {

		public boolean enabled() {
			return adminClientSecret != null && !adminClientSecret.isBlank();
		}
	}

	/**
	 * Finding places for maps (the maps themselves are drawn by Mapbox in the browser).
	 *
	 * @param nominatimUrl OpenStreetMap's geocoder for addresses, used under its usage
	 *                     policy: identified by our User-Agent, at most one search a second
	 */
	public record Maps(@DefaultValue("https://nominatim.openstreetmap.org") String nominatimUrl) {
	}
}
