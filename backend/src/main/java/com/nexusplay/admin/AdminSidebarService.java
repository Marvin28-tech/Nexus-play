package com.nexusplay.admin;

import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
public class AdminSidebarService {

    private record DefaultItem(String tabKey, String label, String permissionKey, int sortOrder) {}

    private static final List<DefaultItem> DEFAULTS = List.of(
            new DefaultItem("revenue", "Revenue & Reports", AdminPermission.VIEW_REVENUE.name(), 1),
            new DefaultItem("bookings", "Bookings & Check-In", AdminPermission.MANAGE_BOOKINGS.name(), 2),
            new DefaultItem("stations", "Manage Stations", AdminPermission.MANAGE_STATIONS.name(), 3),
            new DefaultItem("desk", "Counter Desk Top-Up", AdminPermission.MANAGE_DESK.name(), 4),
            new DefaultItem("snacks", "Café Orders & KOT", AdminPermission.MANAGE_SNACKS.name(), 5),
            new DefaultItem("media", "Media Library", AdminPermission.MANAGE_MEDIA.name(), 6),
            new DefaultItem("cms", "Frontend CMS", AdminPermission.MANAGE_CMS.name(), 7),
            new DefaultItem("support", "Support Tickets", AdminPermission.MANAGE_SUPPORT.name(), 8),
            new DefaultItem("sidebar", "Sidebar Manager", AdminPermission.MANAGE_SIDEBAR.name(), 9),
            new DefaultItem("roles", "Roles & Permissions", AdminPermission.MANAGE_ROLES.name(), 10),
            new DefaultItem("smtp", "SMTP Email (SMTP2GO)", AdminPermission.MANAGE_SMTP.name(), 11)
    );

    private final AdminSidebarItemRepository repository;

    public AdminSidebarService(AdminSidebarItemRepository repository) {
        this.repository = repository;
    }

    @PostConstruct
    @Transactional
    public void ensureDefaults() {
        for (DefaultItem d : DEFAULTS) {
            if (repository.findByTabKey(d.tabKey()).isEmpty()) {
                AdminSidebarItem item = new AdminSidebarItem();
                item.setTabKey(d.tabKey());
                item.setLabel(d.label());
                item.setPermissionKey(d.permissionKey());
                item.setVisible(true);
                item.setSortOrder(d.sortOrder());
                repository.save(item);
            }
        }
    }

    public List<AdminSidebarItem> listItems() {
        ensureDefaults();
        return repository.findAllByOrderBySortOrderAsc();
    }

    public record SidebarUpdateItem(String tabKey, String label, boolean visible, int sortOrder) {}

    @Transactional
    public List<AdminSidebarItem> saveLayout(List<SidebarUpdateItem> updates) {
        ensureDefaults();
        if (updates != null) {
            Map<String, AdminSidebarItem> byKey = repository.findAllByOrderBySortOrderAsc().stream()
                    .collect(java.util.stream.Collectors.toMap(AdminSidebarItem::getTabKey, i -> i));

            int idx = 1;
            for (SidebarUpdateItem upd : updates) {
                if (upd.tabKey() == null) continue;
                AdminSidebarItem item = byKey.get(upd.tabKey().trim());
                if (item == null) continue;
                if (upd.label() != null && !upd.label().isBlank()) {
                    item.setLabel(upd.label().trim());
                }
                // Keep Sidebar Manager visible so admins cannot lock themselves out
                boolean nextVisible = "sidebar".equals(item.getTabKey()) || upd.visible();
                item.setVisible(nextVisible);
                item.setSortOrder(upd.sortOrder() > 0 ? upd.sortOrder() : idx);
                repository.save(item);
                idx++;
            }
        }
        return repository.findAllByOrderBySortOrderAsc();
    }

    @Transactional
    public List<AdminSidebarItem> resetDefaults() {
        for (DefaultItem d : DEFAULTS) {
            AdminSidebarItem item = repository.findByTabKey(d.tabKey()).orElseGet(AdminSidebarItem::new);
            item.setTabKey(d.tabKey());
            item.setLabel(d.label());
            item.setPermissionKey(d.permissionKey());
            item.setVisible(true);
            item.setSortOrder(d.sortOrder());
            repository.save(item);
        }
        return repository.findAllByOrderBySortOrderAsc();
    }
}
