package com.nexusplay.cms;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexusplay.auth.UserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
public class CmsController {

    private final CmsService cmsService;

    public CmsController(CmsService cmsService) {
        this.cmsService = cmsService;
    }

    public record SaveCmsBlockRequest(
            String section,
            String title,
            JsonNode content,
            Boolean published) {}

    @GetMapping("/api/cms/content")
    public Map<String, JsonNode> getPublicContent() {
        return cmsService.getPublicContent();
    }

    @GetMapping("/api/admin/cms")
    public List<CmsService.CmsBlockDto> listAdminBlocks() {
        return cmsService.listAdminBlocks();
    }

    @PutMapping("/api/admin/cms/{key}")
    public CmsService.CmsBlockDto saveBlock(
            @PathVariable String key,
            @RequestBody SaveCmsBlockRequest req,
            @AuthenticationPrincipal UserPrincipal principal) {
        String actor = principal != null ? principal.getUsername() : "admin";
        return cmsService.saveBlock(key, req.section(), req.title(), req.content(), req.published(), actor);
    }

    @DeleteMapping("/api/admin/cms/{key}")
    public Map<String, Object> resetBlock(@PathVariable String key) {
        cmsService.resetBlock(key);
        return Map.of("reset", true, "blockKey", key);
    }
}
