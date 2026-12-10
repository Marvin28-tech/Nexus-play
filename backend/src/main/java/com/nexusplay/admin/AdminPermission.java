package com.nexusplay.admin;

/**
 * Granular permissions controlling access to Admin Console sections and actions.
 */
public enum AdminPermission {
    VIEW_REVENUE("Revenue & Reports", "View revenue analytics and export Excel/PDF reports"),
    MANAGE_BOOKINGS("Bookings & Check-In", "Verify QR passes, create walk-ins, update booking status, and process refunds"),
    MANAGE_STATIONS("Manage Stations", "Add, edit, or toggle maintenance on gaming stations"),
    MANAGE_DESK("Counter Desk Top-Up", "Credit player wallets at reception"),
    MANAGE_SNACKS("Café Orders & KOT", "Manage kitchen tickets, snack orders, and snack menu items"),
    MANAGE_MEDIA("Media Library", "Upload, organize, and assign media assets and site slots"),
    MANAGE_CMS("Frontend CMS", "Edit landing page sections, branding, and announcements"),
    MANAGE_SUPPORT("Support Tickets", "Reply to and resolve player support tickets"),
    MANAGE_SIDEBAR("Admin Sidebar Manager", "Show/hide, rename, and reorder Admin Console sidebar items"),
    MANAGE_ROLES("Roles & Permissions", "Create/edit staff roles and assign user roles"),
    MANAGE_SMTP("SMTP Email Settings", "Configure SMTP / SMTP2GO settings and send test emails");

    private final String label;
    private final String description;

    AdminPermission(String label, String description) {
        this.label = label;
        this.description = description;
    }

    public String getLabel() {
        return label;
    }

    public String getDescription() {
        return description;
    }
}
