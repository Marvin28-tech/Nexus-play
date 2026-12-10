package com.nexusplay.media;

import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class MediaStorageService {

    private static final long MAX_BYTES = 20L * 1024L * 1024L;

    private static final Map<String, String> ALLOWED_EXTENSIONS = Map.of(
            "jpg", "image/jpeg",
            "jpeg", "image/jpeg",
            "png", "image/png",
            "webp", "image/webp",
            "gif", "image/gif",
            "mp4", "video/mp4",
            "webm", "video/webm"
    );

    public record BuiltInMediaDto(
            String id,
            String title,
            MediaCategory category,
            MediaType mediaType,
            String url) {}

    private static final List<BuiltInMediaDto> BUILT_IN_MEDIA = List.of(
            new BuiltInMediaDto("bi-pc-01", "PC-01 Apex RTX 4080", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/pc-01.jpg"),
            new BuiltInMediaDto("bi-pc-02", "PC-02 Shadow Rig", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/pc-02.jpg"),
            new BuiltInMediaDto("bi-pc-03", "PC-03 Viper Arena", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/pc-03.jpg"),
            new BuiltInMediaDto("bi-pc-04", "PC-04 Phantom Stream", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/pc-04.jpg"),
            new BuiltInMediaDto("bi-ps5-01", "PS5 Pro Lounge Pod 1", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/ps5-01.jpg"),
            new BuiltInMediaDto("bi-ps5-02", "PS5 Pro Lounge Pod 2", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/ps5-02.jpg"),
            new BuiltInMediaDto("bi-vr-01", "VR Quest Arena 1", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/vr-01.jpg"),
            new BuiltInMediaDto("bi-vr-02", "VR Quest Arena 2", MediaCategory.STATION, MediaType.IMAGE, "/images/stations/vr-02.jpg"),

            new BuiltInMediaDto("bi-snk-burger", "Crispy Chicken Burger", MediaCategory.SNACK, MediaType.IMAGE, "/images/snacks/chicken-burger.jpg"),
            new BuiltInMediaDto("bi-snk-fries", "Golden French Fries", MediaCategory.SNACK, MediaType.IMAGE, "/images/snacks/french-fries.jpg"),
            new BuiltInMediaDto("bi-snk-momos", "Steamed & Seared Momos", MediaCategory.SNACK, MediaType.IMAGE, "/images/snacks/momos.jpg"),
            new BuiltInMediaDto("bi-snk-coke", "Chilled Coke", MediaCategory.SNACK, MediaType.IMAGE, "/images/snacks/coke.jpg"),

            new BuiltInMediaDto("bi-game-gta6", "Grand Theft Auto VI", MediaCategory.GAME, MediaType.IMAGE, "/images/games/gta-6.jpg"),
            new BuiltInMediaDto("bi-game-pbz", "Phantom Blade Zero", MediaCategory.GAME, MediaType.IMAGE, "/images/games/phantom-blade-zero.jpg"),
            new BuiltInMediaDto("bi-game-wolv", "Marvel's Wolverine", MediaCategory.GAME, MediaType.IMAGE, "/images/games/wolverine.jpg"),
            new BuiltInMediaDto("bi-game-ac", "Assassin's Creed Shadows", MediaCategory.GAME, MediaType.IMAGE, "/images/games/ac-shadows.jpg"),
            new BuiltInMediaDto("bi-game-val", "Valorant", MediaCategory.GAME, MediaType.IMAGE, "/images/games/valorant.jpg"),
            new BuiltInMediaDto("bi-game-cs2", "Counter-Strike 2", MediaCategory.GAME, MediaType.IMAGE, "/images/games/cs2.jpg"),
            new BuiltInMediaDto("bi-game-gow", "God of War Ragnarok", MediaCategory.GAME, MediaType.IMAGE, "/images/games/god-of-war.jpg"),
            new BuiltInMediaDto("bi-game-spidey", "Marvel's Spider-Man 2", MediaCategory.GAME, MediaType.IMAGE, "/images/games/spider-man.jpg"),
            new BuiltInMediaDto("bi-game-cod", "Call of Duty: MW III", MediaCategory.GAME, MediaType.IMAGE, "/images/games/cod-mw.jpg"),
            new BuiltInMediaDto("bi-game-pubg", "PUBG: Battlegrounds", MediaCategory.GAME, MediaType.IMAGE, "/images/games/pubg.jpg"),
            new BuiltInMediaDto("bi-game-dota", "Dota 2", MediaCategory.GAME, MediaType.IMAGE, "/images/games/dota-2.jpg"),

            new BuiltInMediaDto("bi-pass-silver", "NexusPass Silver Tier", MediaCategory.PASS, MediaType.IMAGE, "/images/passes/silver-char.jpg"),
            new BuiltInMediaDto("bi-pass-gold", "NexusPass Gold Tier", MediaCategory.PASS, MediaType.IMAGE, "/images/passes/gold-char.jpg"),
            new BuiltInMediaDto("bi-pass-diamond", "NexusPass Diamond Tier", MediaCategory.PASS, MediaType.IMAGE, "/images/passes/diamond-char.jpg"),

            new BuiltInMediaDto("bi-ban-hero", "Hero Cyber Arena", MediaCategory.BANNER, MediaType.IMAGE, "/images/hero-cyber-arena.jpg"),
            new BuiltInMediaDto("bi-ban-ext", "Extended Play Offer", MediaCategory.BANNER, MediaType.IMAGE, "/images/ads/extended-play-game.jpg"),
            new BuiltInMediaDto("bi-ban-come", "Come & Play Offer", MediaCategory.BANNER, MediaType.IMAGE, "/images/ads/come-and-play-game.jpg"),
            new BuiltInMediaDto("bi-ban-wallet", "NexusWallet 3D Banner", MediaCategory.BANNER, MediaType.IMAGE, "/images/wallet-3d.jpg"),

            new BuiltInMediaDto("bi-vid-place", "Placing Order Loop", MediaCategory.VIDEO, MediaType.VIDEO, "/videos/placing-order.mp4"),
            new BuiltInMediaDto("bi-vid-verify", "Verifying Payment Loop", MediaCategory.VIDEO, MediaType.VIDEO, "/videos/verifying-payment.mp4"),
            new BuiltInMediaDto("bi-vid-cook", "Cooking Food Loop", MediaCategory.VIDEO, MediaType.VIDEO, "/videos/cooking-food.mp4"),
            new BuiltInMediaDto("bi-vid-deliv", "Order Delivered Loop", MediaCategory.VIDEO, MediaType.VIDEO, "/videos/order-delivered.mp4"),
            new BuiltInMediaDto("bi-vid-intro", "Intro Arena Showcase", MediaCategory.VIDEO, MediaType.VIDEO, "/videos/intro-bg.mp4")
    );

    private final MediaAssetRepository mediaAssetRepository;
    private final SiteMediaSlotRepository siteMediaSlotRepository;
    private final ArenaClock arenaClock;
    private final ArenaEventService arenaEventService;
    private final Path uploadRoot;

    public MediaStorageService(
            MediaAssetRepository mediaAssetRepository,
            SiteMediaSlotRepository siteMediaSlotRepository,
            ArenaClock arenaClock,
            ArenaEventService arenaEventService,
            @Value("${app.media.upload-dir:./data/media}") String uploadDir) {
        this.mediaAssetRepository = mediaAssetRepository;
        this.siteMediaSlotRepository = siteMediaSlotRepository;
        this.arenaClock = arenaClock;
        this.arenaEventService = arenaEventService;
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.uploadRoot);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not initialize media upload directory: " + this.uploadRoot, ex);
        }
    }

    public List<MediaAsset> listUploaded() {
        return mediaAssetRepository.findAllByOrderByCreatedAtDesc();
    }

    public List<BuiltInMediaDto> listBuiltIn() {
        return BUILT_IN_MEDIA;
    }

    @Transactional
    public MediaAsset upload(
            MultipartFile file,
            String requestedTitle,
            MediaCategory category,
            String uploadedBy) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please choose an image or video file to upload.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Media file must be 20 MB or smaller.");
        }

        String rawName = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "upload");
        if (rawName.contains("..") || rawName.contains("/") || rawName.contains("\\")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid filename");
        }

        String ext = extractExtension(rawName);
        String canonicalMime = ALLOWED_EXTENSIONS.get(ext);
        if (canonicalMime == null) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM."
            );
        }

        MediaType mediaType = (ext.equals("mp4") || ext.equals("webm")) ? MediaType.VIDEO : MediaType.IMAGE;
        MediaCategory resolvedCategory = category != null
                ? category
                : (mediaType == MediaType.VIDEO ? MediaCategory.VIDEO : MediaCategory.OTHER);

        String storedFilename = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        Path target = uploadRoot.resolve(storedFilename).normalize();
        if (!target.startsWith(uploadRoot)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid upload destination");
        }

        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store media file");
        }

        String baseTitle = requestedTitle != null && !requestedTitle.isBlank()
                ? requestedTitle.trim()
                : stripExtension(rawName);
        if (baseTitle.length() > 120) {
            baseTitle = baseTitle.substring(0, 120);
        }

        MediaAsset asset = new MediaAsset();
        asset.setTitle(baseTitle.isBlank() ? storedFilename : baseTitle);
        asset.setCategory(resolvedCategory);
        asset.setMediaType(mediaType);
        asset.setOriginalFilename(rawName.length() > 180 ? rawName.substring(0, 180) : rawName);
        asset.setStoredFilename(storedFilename);
        asset.setContentType(canonicalMime);
        asset.setFileSize(file.getSize());
        asset.setUrl("/api/media/files/" + storedFilename);
        asset.setUploadedBy(uploadedBy != null && !uploadedBy.isBlank() ? uploadedBy : "admin");
        asset.setCreatedAt(arenaClock.now());

        MediaAsset saved = mediaAssetRepository.save(asset);
        arenaEventService.broadcastAfterCommit("MEDIA_LIBRARY_UPDATED");
        return saved;
    }

    @Transactional
    public MediaAsset updateMetadata(Long id, String title, MediaCategory category) {
        MediaAsset asset = mediaAssetRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Media asset not found"));
        if (title != null && !title.isBlank()) {
            String trimmed = title.trim();
            asset.setTitle(trimmed.length() > 120 ? trimmed.substring(0, 120) : trimmed);
        }
        if (category != null) {
            asset.setCategory(category);
        }
        MediaAsset saved = mediaAssetRepository.save(asset);
        arenaEventService.broadcastAfterCommit("MEDIA_LIBRARY_UPDATED");
        return saved;
    }

    @Transactional
    public void delete(Long id) {
        MediaAsset asset = mediaAssetRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Media asset not found"));
        Path file = uploadRoot.resolve(asset.getStoredFilename()).normalize();
        if (file.startsWith(uploadRoot)) {
            try {
                Files.deleteIfExists(file);
            } catch (IOException ignored) {
                // Proceed deleting metadata record even if file was already removed externally
            }
        }
        mediaAssetRepository.delete(asset);
        arenaEventService.broadcastAfterCommit("MEDIA_LIBRARY_UPDATED");
    }

    public LoadedFile loadAsResource(String storedFilename) {
        if (storedFilename == null || storedFilename.isBlank()
                || storedFilename.contains("..") || storedFilename.contains("/") || storedFilename.contains("\\")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid media filename");
        }
        Path file = uploadRoot.resolve(storedFilename).normalize();
        if (!file.startsWith(uploadRoot) || !Files.exists(file) || !Files.isRegularFile(file)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Media file not found");
        }
        try {
            Resource resource = new UrlResource(file.toUri());
            String contentType = mediaAssetRepository.findByStoredFilename(storedFilename)
                    .map(MediaAsset::getContentType)
                    .orElseGet(() -> ALLOWED_EXTENSIONS.getOrDefault(
                            extractExtension(storedFilename), "application/octet-stream"));
            return new LoadedFile(resource, contentType);
        } catch (MalformedURLException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Media file not found");
        }
    }

    public record LoadedFile(Resource resource, String contentType) {}

    public Map<String, String> getSiteSlots() {
        Map<String, String> map = new LinkedHashMap<>();
        for (SiteMediaSlot slot : siteMediaSlotRepository.findAll()) {
            map.put(slot.getSlotKey(), slot.getImageUrl());
        }
        return map;
    }

    @Transactional
    public Map<String, String> assignSiteSlot(String slotKey, String imageUrl) {
        String key = slotKey != null ? slotKey.trim() : "";
        if (key.isBlank() || key.length() > 80) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid site media slot key");
        }
        String trimmedUrl = imageUrl != null ? imageUrl.trim() : "";
        if (!isAllowedImageUrl(trimmedUrl)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Image URL must start with /images/, /api/media/files/, or http(s)://");
        }
        SiteMediaSlot slot = siteMediaSlotRepository.findById(key).orElseGet(SiteMediaSlot::new);
        slot.setSlotKey(key);
        slot.setImageUrl(trimmedUrl);
        slot.setUpdatedAt(arenaClock.now());
        siteMediaSlotRepository.save(slot);
        arenaEventService.broadcastAfterCommit("SITE_MEDIA_UPDATED");
        return getSiteSlots();
    }

    @Transactional
    public Map<String, String> resetSiteSlot(String slotKey) {
        if (slotKey != null && !slotKey.isBlank()) {
            siteMediaSlotRepository.deleteById(slotKey.trim());
            arenaEventService.broadcastAfterCommit("SITE_MEDIA_UPDATED");
        }
        return getSiteSlots();
    }

    public static boolean isAllowedImageUrl(String url) {
        if (url == null || url.isBlank()) return false;
        String trimmed = url.trim();
        return trimmed.startsWith("/images/")
                || trimmed.startsWith("/api/media/files/")
                || trimmed.startsWith("https://")
                || trimmed.startsWith("http://");
    }

    private String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return "";
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private String stripExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot > 0 ? filename.substring(0, dot) : filename;
    }
}
