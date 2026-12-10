package com.nexusplay.media;

import com.nexusplay.auth.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RestController
public class MediaController {

    private final MediaStorageService mediaStorageService;

    public MediaController(MediaStorageService mediaStorageService) {
        this.mediaStorageService = mediaStorageService;
    }

    public record MediaLibraryResponse(
            List<MediaAsset> uploaded,
            List<MediaStorageService.BuiltInMediaDto> builtIn,
            Map<String, String> slots) {}

    public record UpdateMediaRequest(String title, MediaCategory category) {}

    public record AssignSiteSlotRequest(@NotBlank String slotKey, @NotBlank String imageUrl) {}

    @GetMapping("/api/admin/media")
    public MediaLibraryResponse listLibrary() {
        return new MediaLibraryResponse(
                mediaStorageService.listUploaded(),
                mediaStorageService.listBuiltIn(),
                mediaStorageService.getSiteSlots()
        );
    }

    @GetMapping("/api/media/slots")
    public Map<String, String> publicSiteSlots() {
        return mediaStorageService.getSiteSlots();
    }

    @PatchMapping("/api/admin/media/slots")
    public Map<String, String> assignSiteSlot(@Valid @RequestBody AssignSiteSlotRequest req) {
        return mediaStorageService.assignSiteSlot(req.slotKey(), req.imageUrl());
    }

    @DeleteMapping("/api/admin/media/slots")
    public Map<String, String> resetSiteSlot(@RequestParam String slotKey) {
        return mediaStorageService.resetSiteSlot(slotKey);
    }

    @PostMapping(value = "/api/admin/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public MediaAsset uploadMedia(
            @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) MediaCategory category,
            @AuthenticationPrincipal UserPrincipal principal) {
        String actor = principal != null ? principal.getUsername() : "admin";
        return mediaStorageService.upload(file, title, category, actor);
    }

    @PatchMapping("/api/admin/media/{id}")
    public MediaAsset updateMedia(
            @PathVariable Long id,
            @RequestBody UpdateMediaRequest req) {
        return mediaStorageService.updateMetadata(id, req.title(), req.category());
    }

    @DeleteMapping("/api/admin/media/{id}")
    public Map<String, Object> deleteMedia(@PathVariable Long id) {
        mediaStorageService.delete(id);
        return Map.of("deleted", true, "id", id);
    }

    @GetMapping("/api/media/files/{filename:.+}")
    public ResponseEntity<Resource> serveFile(@PathVariable String filename) {
        MediaStorageService.LoadedFile loaded = mediaStorageService.loadAsResource(filename);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(loaded.contentType()))
                .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                .body(loaded.resource());
    }
}
