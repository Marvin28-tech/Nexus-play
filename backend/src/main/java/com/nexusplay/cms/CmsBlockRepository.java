package com.nexusplay.cms;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CmsBlockRepository extends JpaRepository<CmsBlock, String> {
    List<CmsBlock> findByPublishedTrue();
    List<CmsBlock> findAllByOrderBySectionAscBlockKeyAsc();
}
