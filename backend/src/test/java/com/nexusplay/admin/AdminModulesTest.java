package com.nexusplay.admin;

import com.nexusplay.auth.*;
import com.nexusplay.common.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminModulesTest {

    @Mock
    private RoleDefinitionRepository roleRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AdminSidebarItemRepository sidebarRepository;

    @Mock
    private SmtpConfigRepository smtpRepository;

    @Test
    void rolePermissionService_resolvesAdminAndStaffPermissions() {
        RolePermissionService service = new RolePermissionService(roleRepository, userRepository);

        User admin = new User();
        admin.setRole(Role.ADMIN);
        List<String> adminPerms = service.resolvePermissions(admin);
        assertTrue(adminPerms.contains(AdminPermission.MANAGE_ROLES.name()));
        assertTrue(adminPerms.contains(AdminPermission.MANAGE_SMTP.name()));

        RoleDefinition deskDef = new RoleDefinition();
        deskDef.setName("DESK_STAFF");
        deskDef.setBaseRole(Role.STAFF);
        deskDef.setPermissionsCsv("MANAGE_BOOKINGS,MANAGE_DESK");
        when(roleRepository.findByNameIgnoreCase("DESK_STAFF")).thenReturn(Optional.of(deskDef));

        User desk = new User();
        desk.setRole(Role.STAFF);
        desk.setStaffRole("DESK_STAFF");

        assertTrue(service.hasPermission(desk, AdminPermission.MANAGE_BOOKINGS));
        assertTrue(service.hasPermission(desk, AdminPermission.MANAGE_DESK));
        assertFalse(service.hasPermission(desk, AdminPermission.MANAGE_SMTP));

        UserPrincipal deskPrincipal = new UserPrincipal(desk);
        assertThrows(ApiException.class,
                () -> service.requirePermission(deskPrincipal, AdminPermission.MANAGE_SMTP));
    }

    @Test
    void adminSidebarService_keepsSidebarManagerVisibleOnSave() {
        AdminSidebarItem sidebarItem = new AdminSidebarItem();
        sidebarItem.setTabKey("sidebar");
        sidebarItem.setLabel("Sidebar Manager");
        sidebarItem.setPermissionKey("MANAGE_SIDEBAR");
        sidebarItem.setVisible(true);
        sidebarItem.setSortOrder(1);

        AdminSidebarItem revenueItem = new AdminSidebarItem();
        revenueItem.setTabKey("revenue");
        revenueItem.setLabel("Revenue & Reports");
        revenueItem.setPermissionKey("VIEW_REVENUE");
        revenueItem.setVisible(true);
        revenueItem.setSortOrder(2);

        when(sidebarRepository.findByTabKey(any())).thenReturn(Optional.of(sidebarItem));
        when(sidebarRepository.findAllByOrderBySortOrderAsc()).thenReturn(List.of(sidebarItem, revenueItem));
        when(sidebarRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        AdminSidebarService service = new AdminSidebarService(sidebarRepository);
        service.saveLayout(List.of(
                new AdminSidebarService.SidebarUpdateItem("sidebar", "Sidebar Manager", false, 1),
                new AdminSidebarService.SidebarUpdateItem("revenue", "Revenue", false, 2)
        ));

        assertTrue(sidebarItem.isVisible(), "Sidebar Manager must remain visible to prevent lockout");
        assertFalse(revenueItem.isVisible());
        assertEquals("Revenue", revenueItem.getLabel());
    }

    @Test
    void emailService_devFallbackWhenSmtpDisabled() {
        SmtpConfig disabledCfg = new SmtpConfig();
        disabledCfg.setEnabled(false);
        when(smtpRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(disabledCfg));

        EmailService emailService = new EmailService(
                smtpRepository,
                true,
                false,
                "mail.smtp2go.com",
                2525,
                "",
                "",
                "",
                "NexusPlay Arena",
                true
        );

        String otp = emailService.sendOtpEmail("player@test.com", "Code", "Body", "123456");
        assertEquals("123456", otp);
    }
}
