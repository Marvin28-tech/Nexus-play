package com.nexusplay.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AdminSidebarItemRepository extends JpaRepository<AdminSidebarItem, Long> {
    List<AdminSidebarItem> findAllByOrderBySortOrderAsc();
    Optional<AdminSidebarItem> findByTabKey(String tabKey);
}
