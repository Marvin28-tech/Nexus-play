package com.nexusplay.admin;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.List;

@Component
public class AdminPermissionInterceptor implements HandlerInterceptor {

    private final RolePermissionService rolePermissionService;

    public AdminPermissionInterceptor(RolePermissionService rolePermissionService) {
        this.rolePermissionService = rolePermissionService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String path = request.getRequestURI();
        if (path == null || !path.startsWith("/api/admin/")) {
            return true;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal principal)) {
            return true; // SecurityConfig handles unauthenticated requests
        }

        if (principal.getUser().getRole() == Role.ADMIN) {
            return true;
        }

        String method = request.getMethod();

        if (path.startsWith("/api/admin/reports")) {
            rolePermissionService.requirePermission(principal, AdminPermission.VIEW_REVENUE);
        } else if (path.startsWith("/api/admin/bookings")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_BOOKINGS);
        } else if (path.startsWith("/api/admin/stations")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_STATIONS);
        } else if (path.startsWith("/api/admin/wallet")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_DESK);
        } else if (path.startsWith("/api/admin/snacks")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SNACKS);
        } else if (path.startsWith("/api/admin/media")) {
            if ("GET".equalsIgnoreCase(method)) {
                List<String> perms = rolePermissionService.resolvePermissions(principal.getUser());
                boolean allowed = perms.contains(AdminPermission.MANAGE_MEDIA.name())
                        || perms.contains(AdminPermission.MANAGE_STATIONS.name())
                        || perms.contains(AdminPermission.MANAGE_SNACKS.name())
                        || perms.contains(AdminPermission.MANAGE_CMS.name());
                if (!allowed) {
                    throw new ApiException(HttpStatus.FORBIDDEN, "Missing required media permission");
                }
            } else {
                rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_MEDIA);
            }
        } else if (path.startsWith("/api/admin/cms")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_CMS);
        } else if (path.startsWith("/api/admin/support")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SUPPORT);
        } else if (path.startsWith("/api/admin/sidebar") && !"GET".equalsIgnoreCase(method)) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SIDEBAR);
        } else if (path.startsWith("/api/admin/roles")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        } else if (path.startsWith("/api/admin/smtp")) {
            rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_SMTP);
        }

        return true;
    }
}
