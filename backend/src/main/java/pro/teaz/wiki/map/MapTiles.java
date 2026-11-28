package pro.teaz.wiki.map;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import pro.teaz.wiki.WikiProperties;

/**
 * Map tiles (256 px PNGs) from OpenStreetMap, cached on disk under
 * {@code <storageDir>/map-tiles/z/x/y.png} (no wiki id has a hyphen, so it
 * can't clash with a wiki's folder). Readers' browsers only ever ask us,
 * so OSM never sees who reads which page.
 *
 * Per OSM's tile usage policy: an identifying User-Agent, at most two
 * downloads at a time, and every tile kept for a month before it is
 * fetched again. When OSM can't be reached, a stale tile is better than none.
 */
@Component
public class MapTiles {

	static final int MAX_ZOOM = 19;
	private static final Duration FRESH = Duration.ofDays(30);
	/** Tiles nobody looked at in this long are deleted (a looked-at tile is at most FRESH + a bit old). */
	private static final Duration UNUSED = Duration.ofDays(90);
	private static final Logger log = LoggerFactory.getLogger(MapTiles.class);

	private final Path root;
	private final String tileUrl;
	private final String userAgent;
	private final HttpClient http = MapHttp.client();
	private final Semaphore downloads = new Semaphore(2);

	public MapTiles(WikiProperties properties) {
		this.root = properties.storageDir().toAbsolutePath().normalize().resolve("map-tiles");
		this.tileUrl = properties.maps().tileUrl();
		this.userAgent = MapHttp.userAgent(properties);
	}

	static boolean valid(int z, int x, int y) {
		return z >= 0 && z <= MAX_ZOOM && x >= 0 && y >= 0 && x < (1 << z) && y < (1 << z);
	}

	/** @return the PNG */
	public byte[] get(int z, int x, int y) {
		if (!valid(z, x, y)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No such tile.");
		Path file = root.resolve(Path.of(Integer.toString(z), Integer.toString(x), y + ".png"));
		if (fresh(file)) {
			byte[] cached = read(file);
			if (cached != null) return cached;
		}
		try {
			if (!downloads.tryAcquire(15, TimeUnit.SECONDS)) return staleOrUnavailable(file);
			try {
				// Another request may have fetched it while this one waited.
				if (fresh(file)) {
					byte[] cached = read(file);
					if (cached != null) return cached;
				}
				byte[] png = download(z, x, y);
				write(file, png);
				return png;
			} finally {
				downloads.release();
			}
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return staleOrUnavailable(file);
		} catch (IOException e) {
			log.warn("Map tile {}/{}/{} not available: {}", z, x, y, e.getMessage());
			return staleOrUnavailable(file);
		}
	}

	private byte[] download(int z, int x, int y) throws IOException, InterruptedException {
		String url = tileUrl.replace("{z}", Integer.toString(z)).replace("{x}", Integer.toString(x))
				.replace("{y}", Integer.toString(y));
		HttpRequest request = HttpRequest.newBuilder(URI.create(url))
				.timeout(MapHttp.TIMEOUT)
				.header("User-Agent", userAgent)
				.GET()
				.build();
		HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
		byte[] body = response.body();
		if (response.statusCode() != 200) throw new IOException("HTTP " + response.statusCode());
		if (body.length < 8 || (body[0] & 0xFF) != 0x89 || body[1] != 'P' || body[2] != 'N' || body[3] != 'G') {
			throw new IOException("not a PNG");
		}
		return body;
	}

	private boolean fresh(Path file) {
		try {
			return Files.getLastModifiedTime(file).toInstant().isAfter(Instant.now().minus(FRESH));
		} catch (IOException e) {
			return false;
		}
	}

	private static byte[] read(Path file) {
		try {
			return Files.readAllBytes(file);
		} catch (IOException e) {
			return null;
		}
	}

	private static void write(Path file, byte[] png) {
		try {
			Files.createDirectories(file.getParent());
			Path temp = Files.createTempFile(file.getParent(), "tile", ".tmp");
			Files.write(temp, png);
			Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		} catch (IOException e) {
			// Not cached this time; the tile is still served.
			log.warn("Could not cache map tile {}: {}", file, e.getMessage());
		}
	}

	private static byte[] staleOrUnavailable(Path file) {
		byte[] stale = read(file);
		if (stale != null) return stale;
		throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The map is not available right now.");
	}

	/** Nightly: drop tiles no one has looked at for a long time, so the cache doesn't only grow. */
	@Scheduled(cron = "0 45 3 * * *")
	void deleteUnused() {
		if (!Files.isDirectory(root)) return;
		Instant before = Instant.now().minus(UNUSED);
		try (Stream<Path> paths = Files.walk(root)) {
			paths.sorted(Comparator.reverseOrder()).forEach(path -> {
				try {
					if (Files.isDirectory(path)) {
						if (!path.equals(root)) {
							try (Stream<Path> entries = Files.list(path)) {
								if (entries.findAny().isEmpty()) Files.delete(path);
							}
						}
					} else if (Files.getLastModifiedTime(path).toInstant().isBefore(before)) {
						Files.delete(path);
					}
				} catch (IOException e) {
					// Next night.
				}
			});
		} catch (IOException e) {
			log.warn("Could not clean the map tile cache: {}", e.getMessage());
		}
	}
}
