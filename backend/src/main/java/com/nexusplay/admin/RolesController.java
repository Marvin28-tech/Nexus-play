package com.nexusplay.admin;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.auth.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/roles")
public class RolesController {

    private final RolePermissionService rolePermissionService;
    private final UserRepository userRepository;

    public RolesController(RolePermissionService rolePermissionService, UserRepository userRepository) {
        this.rolePermissionService = rolePermissionService;
        this.userRepository = userRepository;
    }

    public record PermissionMetaDto(String key, String label, String description) {}

    public record RoleDto(
            Long id,
            String name,
            String label,
            String description,
            String baseRole,
            List<String> permissions,
            boolean systemRole) {
        public static RoleDto from(RoleDefinition def) {
            return new RoleDto(
                    def.getId(),
                    def.getName(),
                    def.getLabel(),
                    def.getDescription(),
                    def.getBaseRole().name(),
                    def.getPermissionsList(),
                    def.isSystemRole()
            );
        }
    }

    public record UserRoleDto(
            Long id,
            String username,
            String email,
            String role,
            String staffRole,
            List<String> permissions) {}

    public record CreateRoleRequest(
            @NotBlank String name,
            @NotBlank String label,
            String description,
            List<String> permissions) {}

    public record UpdateRoleRequest(
            String label,
            String description,
            List<String> permissions) {}

    public record AssignUserRoleRequest(@NotNull Long userId, @NotBlank String roleName) {}

    @GetMapping
    public Map<String, Object> overview(@AuthenticationPrincipal UserPrincipal principal) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        List<PermissionMetaDto> catalog = Arrays.stream(AdminPermission.values())
                .map(p -> new PermissionMetaDto(p.name(), p.getLabel(), p.getDescription()))
                .toList();
        List<RoleDto> roles = rolePermissionService.listRoles().stream()
                .map(RoleDto::from)
                .toList();
        List<UserRoleDto> users = userRepository.findAll().stream()
                .map(u -> new UserRoleDto(
                        u.getId(),
                        u.getUsername(),
                        u.getEmail(),
                        u.getRole().name(),
                        u.getStaffRole() != null ? u.getStaffRole() : u.getRole().name(),
                        rolePermissionService.resolvePermissions(u)
                ))
                .toList();
        return Map.of(
                "permissions", catalog,
                "roles", roles,
                "users", users
        );
    }

    @PostMapping
    public RoleDto createRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateRoleRequest req) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        return RoleDto.from(rolePermissionService.createRole(
                req.name(), req.label(), req.description(), req.permissions()));
    }

    @PutMapping("/{id}")
    public RoleDto updateRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody UpdateRoleRequest req) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        return RoleDto.from(rolePermissionService.updateRole(
                id, req.label(), req.description(), req.permissions()));
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> deleteRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        rolePermissionService.deleteRole(id);
        return Map.of("deleted", true);
    }

    @PostMapping("/assign")
    public UserRoleDto assignRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AssignUserRoleRequest req) {
        rolePermissionService.requirePermission(principal, AdminPermission.MANAGE_ROLES);
        User updated = rolePermissionService.assignUserRole(req.userId(), req.roleName(), principal.getId());
        return new UserRoleDto(
                updated.getId(),
                updated.getUsername(),
                updated.getEmail(),
                updated.getRole().name(),
                updated.getStaffRole() != null ? updated.getStaffRole() : updated.getRole().name(),
                rolePermissionService.resolvePermissions(updated)
        );
    }
}
