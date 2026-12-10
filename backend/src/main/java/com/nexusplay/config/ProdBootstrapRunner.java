package com.nexusplay.config;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.membership.MembershipPlan;
import com.nexusplay.membership.MembershipPlanRepository;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import com.nexusplay.station.StationStatus;
import com.nexusplay.station.StationType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Component
@Profile("prod")
public class ProdBootstrapRunner implements CommandLineRunner {

    private final UserRepository userRepository;
    private final StationRepository stationRepository;
    private final MembershipPlanRepository planRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminUsername;
    private final String adminEmail;
    private final String adminPassword;

    public ProdBootstrapRunner(
            UserRepository userRepository,
            StationRepository stationRepository,
            MembershipPlanRepository planRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.bootstrap.admin-username:nexus_admin}") String adminUsername,
            @Value("${app.bootstrap.admin-email:}") String adminEmail,
            @Value("${app.bootstrap.admin-password:}") String adminPassword) {
        this.userRepository = userRepository;
        this.stationRepository = stationRepository;
        this.planRepository = planRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminUsername = adminUsername != null ? adminUsername.trim() : "nexus_admin";
        this.adminEmail = adminEmail != null ? adminEmail.trim().toLowerCase() : "";
        this.adminPassword = adminPassword != null ? adminPassword : "";
    }

    @Override
    public void run(String... args) {
        seedInitialAdminIfConfigured();
        if (stationRepository.count() == 0) {
            seedDefaultStations();
        }
        if (planRepository.count() == 0) {
            seedDefaultPlans();
        }
    }

    private void seedInitialAdminIfConfigured() {
        if (adminEmail.isEmpty() || adminPassword.isBlank()) {
            return;
        }
        if (!userRepository.existsByEmail(adminEmail)) {
            User admin = new User();
            admin.setUsername(adminUsername);
            admin.setEmail(adminEmail);
            admin.setPasswordHash(passwordEncoder.encode(adminPassword));
            admin.setRole(Role.ADMIN);
            admin.setWalletBalance(BigDecimal.ZERO);
            userRepository.save(admin);
        }
    }

    private void seedDefaultStations() {
        stationRepository.saveAll(List.of(
                createStation("PC-01", "Esports Rig Alpha", StationType.PC, "RTX 4080 • i9-14900K • 240Hz OLED", "100.00", "/images/stations/pc-01.jpg", 1),
                createStation("PC-02", "Esports Rig Beta", StationType.PC, "RTX 4080 • i9-14900K • 240Hz OLED", "100.00", "/images/stations/pc-02.jpg", 1),
                createStation("PC-03", "Pro Stream Rig", StationType.PC, "RTX 4070 Ti • Ryzen 7 7800X3D • 180Hz", "100.00", "/images/stations/pc-03.jpg", 1),
                createStation("PC-04", "Arena Rig 04", StationType.PC, "RTX 4070 Ti • Ryzen 7 7800X3D • 180Hz", "100.00", "/images/stations/pc-04.jpg", 1),
                createStation("PS5-01", "PS5 Lounge Booth 1", StationType.PS5, "PS5 Pro • 65\" 4K 120Hz OLED • 4 DualSense", "100.00", "/images/stations/ps5-01.jpg", 4),
                createStation("PS5-02", "PS5 Lounge Booth 2", StationType.PS5, "PS5 Pro • 65\" 4K 120Hz OLED • 4 DualSense", "100.00", "/images/stations/ps5-02.jpg", 4),
                createStation("VR-01", "VR Pod Nova", StationType.VR, "Valve Index • Full Body Tracking • Room-Scale", "150.00", "/images/stations/vr-01.jpg", 2),
                createStation("VR-02", "VR Pod Horizon", StationType.VR, "Meta Quest 3 PCVR • RTX 4090 Link", "150.00", "/images/stations/vr-02.jpg", 2)
        ));
    }

    private Station createStation(String code, String name, StationType type, String specs, String rate, String imageUrl, int maxCapacity) {
        Station s = new Station();
        s.setCode(code);
        s.setName(name);
        s.setType(type);
        s.setSpecs(specs);
        s.setHourlyRate(new BigDecimal(rate));
        s.setStatus(StationStatus.AVAILABLE);
        s.setImageUrl(imageUrl);
        s.setMaxCapacity(maxCapacity);
        return s;
    }

    private void seedDefaultPlans() {
        planRepository.saveAll(List.of(
                createPlan("Silver Pass", "499.00", 3, 10, 30, "3 free hours + 10% off all extra bookings for 30 days"),
                createPlan("Gold Pass", "999.00", 8, 20, 30, "8 free hours + 20% off all extra bookings for 30 days"),
                createPlan("Diamond Pass", "1999.00", 18, 30, 30, "18 free hours + 30% off all extra bookings for 30 days")
        ));
    }

    private MembershipPlan createPlan(String name, String price, int freeHours, int discount, int days, String desc) {
        MembershipPlan p = new MembershipPlan();
        p.setName(name);
        p.setPrice(new BigDecimal(price));
        p.setFreeHours(freeHours);
        p.setDiscountPercent(discount);
        p.setDurationDays(days);
        p.setDescription(desc);
        return p;
    }
}
