package com.nexusplay.admin;

import com.nexusplay.auth.Role;
import jakarta.persistence.*;

import java.util.Arrays;
import java.util.List;

@Entity
@Table(name = "role_definitions")
public class RoleDefinition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String name;

    @Column(nullable = false, length = 80)
    private String label;

    @Column(length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role baseRole = Role.STAFF;

    @Column(nullable = false, length = 1000)
    private String permissionsCsv = "";

    @Column(nullable = false)
    private boolean systemRole = false;

    public Long getId() { return id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public Role getBaseRole() { return baseRole; }
    public void setBaseRole(Role baseRole) { this.baseRole = baseRole; }

    public String getPermissionsCsv() { return permissionsCsv; }
    public void setPermissionsCsv(String permissionsCsv) { this.permissionsCsv = permissionsCsv; }

    public boolean isSystemRole() { return systemRole; }
    public void setSystemRole(boolean systemRole) { this.systemRole = systemRole; }

    public List<String> getPermissionsList() {
        if (permissionsCsv == null || permissionsCsv.isBlank()) {
            return List.of();
        }
        if ("*".equals(permissionsCsv.trim())) {
            return Arrays.stream(AdminPermission.values()).map(Enum::name).toList();
        }
        return Arrays.stream(permissionsCsv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .toList();
    }
}
