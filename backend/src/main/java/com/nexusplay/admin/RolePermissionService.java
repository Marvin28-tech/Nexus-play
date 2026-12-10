package com.nexusplay.admin;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import jakarta.annotation.PostConstruct;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class RolePermissionService {

    private final RoleDefinitionRepository roleRepository;
    private final UserRepository userRepository;

    public RolePermissionService(RoleDefinitionRepository roleRepository, UserRepository userRepository) {
        this.roleRepository = roleRepository;
        this.userRepository = userRepository;
    }

    @PostConstruct
    @Transactional
    public void ensureDefaultRoles() {
        seedIfMissing("ADMIN", "Super Admin", "Full unrestricted access to all NexusPlay admin modules",
                Role.ADMIN, "*", true);
        seedIfMissing("MANAGER", "Arena Manager", "Operations, revenue reports, stations, café, CMS, media, and support",
                Role.STAFF,
                "VIEW_REVENUE,MANAGE_BOOKINGS,MANAGE_STATIONS,MANAGE_DESK,MANAGE_SNACKS,MANAGE_MEDIA,MANAGE_CMS,MANAGE_SUPPORT",
                false);
        seedIfMissing("DESK_STAFF", "Reception Desk", "Check-in bookings, walk-in bookings, wallet top-ups, and support tickets",
                Role.STAFF,
                "MANAGE_BOOKINGS,MANAGE_DESK,MANAGE_SUPPORT",
                false);
        seedIfMissing("KITCHEN_STAFF", "Café / KOT Staff", "Manage live café orders, kitchen tickets, and snack menu",
                Role.STAFF,
                "MANAGE_SNACKS",
                false);
        seedIfMissing("PLAYER", "Player", "Standard arena member with player access only",
                Role.PLAYER, "", true);
    }

    private void seedIfMissing(
            String name,
            String label,
            String description,
            Role baseRole,
            String permissionsCsv,
            boolean systemRole) {
        if (roleRepository.findByNameIgnoreCase(name).isPresent()) {
            return;
        }
        RoleDefinition def = new RoleDefinition();
        def.setName(name);
        def.setLabel(label);
        def.setDescription(description);
        def.setBaseRole(baseRole);
        def.setPermissionsCsv(permissionsCsv);
        def.setSystemRole(systemRole);
        roleRepository.save(def);
    }

    public List<String> resolvePermissions(User user) {
        if (user == null || user.getRole() == null) {
            return List.of();
        }
        if (user.getRole() == Role.ADMIN) {
            return Arrays.stream(AdminPermission.values()).map(Enum::name).toList();
        }
        if (user.getRole() == Role.PLAYER) {
            return List.of();
        }
        String roleName = user.getStaffRole();
        if (roleName == null || roleName.isBlank()) {
            return List.of();
        }
        return roleRepository.findByNameIgnoreCase(roleName.trim())
                .map(RoleDefinition::getPermissionsList)
                .orElse(List.of());
    }

    public boolean hasPermission(User user, AdminPermission permission) {
        if (user == null) {
            return false;
        }
        if (user.getRole() == Role.ADMIN) {
            return true;
        }
        return resolvePermissions(user).contains(permission.name());
    }

    public void requirePermission(UserPrincipal principal, AdminPermission permission) {
        if (principal == null || !hasPermission(principal.getUser(), permission)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Missing required permission: " + permission.name());
        }
    }

    public List<RoleDefinition> listRoles() {
        ensureDefaultRoles();
        return roleRepository.findAll();
    }

    @Transactional
    public RoleDefinition createRole(String rawName, String label, String description, List<String> permissions) {
        ensureDefaultRoles();
        String name = normalizeRoleSlug(rawName);
        if (roleRepository.findByNameIgnoreCase(name).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Role already exists: " + name);
        }
        RoleDefinition def = new RoleDefinition();
        def.setName(name);
        def.setLabel(label.trim());
        def.setDescription(description == null ? "" : description.trim());
        def.setBaseRole(Role.STAFF);
        def.setPermissionsCsv(sanitizePermissions(permissions));
        def.setSystemRole(false);
        return roleRepository.save(def);
    }

    @Transactional
    public RoleDefinition updateRole(Long id, String label, String description, List<String> permissions) {
        ensureDefaultRoles();
        RoleDefinition def = roleRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Role not found"));
        if ("ADMIN".equalsIgnoreCase(def.getName()) || "PLAYER".equalsIgnoreCase(def.getName())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "System role permissions cannot be modified");
        }
        if (label != null && !label.isBlank()) {
            def.setLabel(label.trim());
        }
        if (description != null) {
            def.setDescription(description.trim());
        }
        if (permissions != null) {
            def.setPermissionsCsv(sanitizePermissions(permissions));
        }
        return roleRepository.save(def);
    }

    @Transactional
    public void deleteRole(Long id) {
        ensureDefaultRoles();
        RoleDefinition def = roleRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Role not found"));
        if (def.isSystemRole()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Cannot delete system role: " + def.getName());
        }
        List<User> affected = userRepository.findAll().stream()
                .filter(u -> def.getName().equalsIgnoreCase(u.getStaffRole()))
                .toList();
        for (User u : affected) {
            u.setRole(Role.PLAYER);
            u.setStaffRole(null);
            userRepository.save(u);
        }
        roleRepository.delete(def);
    }

    @Transactional
    public User assignUserRole(Long userId, String roleName, Long actingUserId) {
        ensureDefaultRoles();
        RoleDefinition def = roleRepository.findByNameIgnoreCase(roleName == null ? "" : roleName.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Role not found: " + roleName));

        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        if (target.getId().equals(actingUserId) && def.getBaseRole() != Role.ADMIN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot remove your own ADMIN role");
        }

        target.setRole(def.getBaseRole());
        target.setStaffRole(def.getBaseRole() == Role.STAFF ? def.getName() : null);
        return userRepository.save(target);
    }

    private String normalizeRoleSlug(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Role name is required");
        }
        String slug = rawName.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
        if (slug.length() < 2 || slug.length() > 40) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Role name must be 2-40 characters");
        }
        return slug;
    }

    private String sanitizePermissions(List<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return "";
        }
        Set<String> valid = new LinkedHashSet<>();
        for (String p : permissions) {
            if (p == null || p.isBlank()) continue;
            try {
                valid.add(AdminPermission.valueOf(p.trim().toUpperCase(Locale.ROOT)).name());
            } catch (IllegalArgumentException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown permission: " + p);
            }
        }
        return String.join(",", valid);
    }
}
