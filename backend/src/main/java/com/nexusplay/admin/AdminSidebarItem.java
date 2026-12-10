package com.nexusplay.admin;

import jakarta.persistence.*;

@Entity
@Table(name = "admin_sidebar_items")
public class AdminSidebarItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String tabKey;

    @Column(nullable = false, length = 80)
    private String label;

    @Column(nullable = false, length = 40)
    private String permissionKey;

    @Column(nullable = false)
    private boolean visible = true;

    @Column(nullable = false)
    private int sortOrder = 0;

    public Long getId() { return id; }

    public String getTabKey() { return tabKey; }
    public void setTabKey(String tabKey) { this.tabKey = tabKey; }

    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }

    public String getPermissionKey() { return permissionKey; }
    public void setPermissionKey(String permissionKey) { this.permissionKey = permissionKey; }

    public boolean isVisible() { return visible; }
    public void setVisible(boolean visible) { this.visible = visible; }

    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
}
