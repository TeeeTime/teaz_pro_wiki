package pro.teaz.wiki.node;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Checks page content (Tiptap JSON, see frontend/src/editor/) before it is
 * stored and extracts its text for search and link previews. The browser
 * only renders node types its editor knows, so this checks the shape, the
 * size and the one thing that could run code: link targets.
 */
@Component
public class ContentText {

	static final int MAX_LENGTH = 2_000_000;

	private static final Pattern SAFE_HREF = Pattern.compile("^(https?://|mailto:|/|#).*", Pattern.CASE_INSENSITIVE);

	/** Inline nodes: no line break after them. */
	private static final Set<String> INLINE = Set.of("text", "inlineMath", "hardBreak");

	/** A map's look (frontend maps.ts MAP_LOOKS); missing means stylized. */
	private static final Set<String> MAP_LOOKS = Set.of("stylized", "satellite");

	/** Hosts a map's source link may point to (frontend locations.ts linkProvider). */
	private static final Pattern MAP_LINK_HOST = Pattern.compile(
			"((www|maps)\\.)?google\\.[a-z]{2,3}(\\.[a-z]{2})?|maps\\.app\\.goo\\.gl|goo\\.gl|g\\.co"
					+ "|(beta\\.)?maps\\.apple\\.com|maps\\.apple|apple\\.co|(www\\.)?openstreetmap\\.org|osm\\.org");

	private final JsonMapper json;

	public ContentText(JsonMapper json) {
		this.json = json;
	}

	/** @return the plain text, blocks separated by line breaks */
	public String check(String content) {
		if (content.length() > MAX_LENGTH) throw badRequest("The page is too large.");
		JsonNode root;
		try {
			root = json.readTree(content);
		} catch (JacksonException e) {
			throw badRequest("The page content is not valid.");
		}
		if (!root.isObject() || !"doc".equals(root.path("type").asString(""))) {
			throw badRequest("The page content is not valid.");
		}
		StringBuilder text = new StringBuilder();
		walk(root, text);
		return text.toString().replaceAll("[ \\t]+", " ").replaceAll("\\n{2,}", "\n").strip();
	}

	private void walk(JsonNode node, StringBuilder text) {
		String type = node.path("type").asString("");
		for (JsonNode mark : node.path("marks")) {
			if ("link".equals(mark.path("type").asString(""))) {
				String href = mark.path("attrs").path("href").asString("");
				if (!SAFE_HREF.matcher(href).matches()) {
					throw badRequest("Links must start with http://, https://, mailto: or /.");
				}
			}
		}
		switch (type) {
			case "text" -> text.append(node.path("text").asString(""));
			case "hardBreak" -> text.append('\n');
			case "inlineMath", "blockMath" -> text.append(' ').append(node.path("attrs").path("latex").asString("")).append(' ');
			default -> {
			}
		}
		// Image captions are searchable too.
		for (JsonNode image : node.path("attrs").path("images")) {
			String caption = image.path("caption").asString("");
			if (!caption.isBlank()) text.append(caption).append('\n');
		}
		// So are a map's pin label and caption (mapBlock, mapText).
		JsonNode map = node.path("attrs").path("map");
		if (map.isObject()) {
			checkMap(map);
			for (String field : new String[] {"label", "caption"}) {
				String value = map.path(field).asString("");
				if (!value.isBlank()) text.append(value).append('\n');
			}
		}
		for (JsonNode child : node.path("content")) walk(child, text);
		if (!INLINE.contains(type)) text.append('\n');
	}

	/** The browser builds maps and map links from these: numbers in range, known looks, maps apps' links only. */
	private static void checkMap(JsonNode map) {
		JsonNode lat = map.path("lat");
		JsonNode lng = map.path("lng");
		JsonNode zoom = map.path("zoom");
		if (!lat.isNumber() || !lng.isNumber() || !zoom.isNumber() || Math.abs(lat.asDouble()) > 90
				|| Math.abs(lng.asDouble()) > 180 || zoom.asDouble() < 0 || zoom.asDouble() > 19) {
			throw badRequest("A map on the page has no valid location.");
		}
		JsonNode look = map.path("look");
		if (!look.isMissingNode() && !look.isNull() && !MAP_LOOKS.contains(look.asString(""))) {
			throw badRequest("A map on the page has an unknown look.");
		}
		JsonNode link = map.path("link");
		if (!link.isMissingNode() && !link.isNull() && !isMapLink(link)) {
			throw badRequest("A map on the page has a link that is not from a maps app.");
		}
	}

	/** Readers open it: https to a maps app's host only. */
	private static boolean isMapLink(JsonNode link) {
		if (!link.isString() || link.asString().length() > 2000) return false;
		try {
			URI uri = new URI(link.asString());
			return "https".equals(uri.getScheme()) && uri.getRawUserInfo() == null && uri.getPort() == -1
					&& uri.getHost() != null && MAP_LINK_HOST.matcher(uri.getHost().toLowerCase()).matches();
		} catch (URISyntaxException e) {
			return false;
		}
	}

	private static ResponseStatusException badRequest(String detail) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
	}
}
