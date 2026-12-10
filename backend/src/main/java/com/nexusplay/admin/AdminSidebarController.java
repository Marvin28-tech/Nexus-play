package com.nexusplay.admin;

import com.nexusplay.auth.UserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/sidebar")
public class AdminSidebarController {

    private final AdminSidebarService sidebarService;
    private final RolePermissionService rolePermissionService;

    public AdminSidebarController(
            AdminSidebarService sidebarService,
            RolePermissionService rolePermissionService) {
        this.sidebarService = sidebarService;
        this.rolePermissionService = rolePermissionService;
    }

    @GetMapping
    public List<AdminSidebarItem> list() {
        return sidebarService.listItems();
    }

    @PutMapping
    public List<AdminSidebarItem> save(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody List<AdminSidebarService.SidebarUpdateItem> items) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SIDEBAR);
        return sidebarService.saveLayout(items);
    }

    @PostMapping("/reset")
    public List<AdminSidebarItem> reset(@AuthenticationPrincipal UserPrincipal principal) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SIDEBAR);
        return sidebarService.resetDefaults();
    }
}
