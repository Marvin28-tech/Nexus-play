package com.nexusplay.cms;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class CmsService {

    public record CmsBlockDto(
            String blockKey,
            String section,
            String title,
            JsonNode content,
            boolean published,
            String updatedBy,
            LocalDateTime updatedAt) {}

    private final CmsBlockRepository cmsBlockRepository;
    private final ObjectMapper objectMapper;
    private final ArenaClock arenaClock;
    private final ArenaEventService arenaEventService;

    public CmsService(
            CmsBlockRepository cmsBlockRepository,
            ObjectMapper objectMapper,
            ArenaClock arenaClock,
            ArenaEventService arenaEventService) {
        this.cmsBlockRepository = cmsBlockRepository;
        this.objectMapper = objectMapper;
        this.arenaClock = arenaClock;
        this.arenaEventService = arenaEventService;
    }

    public Map<String, JsonNode> getPublicContent() {
        Map<String, JsonNode> map = new LinkedHashMap<>();
        for (CmsBlock block : cmsBlockRepository.findByPublishedTrue()) {
            try {
                map.put(block.getBlockKey(), objectMapper.readTree(block.getContentJson()));
            } catch (JsonProcessingException ignored) {
                // Skip malformed legacy JSON gracefully
            }
        }
        return map;
    }

    public List<CmsBlockDto> listAdminBlocks() {
        return cmsBlockRepository.findAllByOrderBySectionAscBlockKeyAsc().stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public CmsBlockDto saveBlock(
            String rawKey,
            String section,
            String title,
            JsonNode content,
            Boolean published,
            String actor) {
        String key = normalizeKey(rawKey);
        if (content == null || content.isNull() || !content.isObject()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CMS content must be a valid JSON object");
        }

        String serialized;
        try {
            serialized = objectMapper.writeValueAsString(content);
        } catch (JsonProcessingException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Could not serialize CMS content");
        }

        CmsBlock block = cmsBlockRepository.findById(key).orElseGet(CmsBlock::new);
        block.setBlockKey(key);
        block.setSection(section != null && !section.isBlank() ? section.trim() : "GENERAL");
        block.setTitle(title != null && !title.isBlank() ? title.trim() : key);
        block.setContentJson(serialized);
        block.setPublished(published == null || published);
        block.setUpdatedBy(actor != null && !actor.isBlank() ? actor : "admin");
        block.setUpdatedAt(arenaClock.now());

        CmsBlock saved = cmsBlockRepository.save(block);
        arenaEventService.broadcastAfterCommit("CMS_UPDATED");
        return toDto(saved);
    }

    @Transactional
    public void resetBlock(String rawKey) {
        String key = normalizeKey(rawKey);
        cmsBlockRepository.deleteById(key);
        arenaEventService.broadcastAfterCommit("CMS_UPDATED");
    }

    private CmsBlockDto toDto(CmsBlock block) {
        JsonNode node;
        try {
            node = objectMapper.readTree(block.getContentJson());
        } catch (JsonProcessingException ex) {
            node = objectMapper.createObjectNode();
        }
        return new CmsBlockDto(
                block.getBlockKey(),
                block.getSection(),
                block.getTitle(),
                node,
                block.isPublished(),
                block.getUpdatedBy(),
                block.getUpdatedAt()
        );
    }

    private String normalizeKey(String rawKey) {
        String key = rawKey != null ? rawKey.trim() : "";
        if (!key.matches("[a-zA-Z0-9:_-]{2,80}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid CMS block key");
        }
        return key;
    }
}
