package com.nexusplay.config;

import com.nexusplay.auth.Role;
import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.membership.MembershipPlan;
import com.nexusplay.membership.MembershipPlanRepository;
import com.nexusplay.snack.SnackCategory;
import com.nexusplay.snack.SnackItem;
import com.nexusplay.snack.SnackItemRepository;
import com.nexusplay.station.Station;
import com.nexusplay.station.StationRepository;
import com.nexusplay.station.StationStatus;
import com.nexusplay.station.StationType;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.util.List;

@Component
@Profile("!prod")
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final StationRepository stationRepository;
    private final MembershipPlanRepository planRepository;
    private final SnackItemRepository snackItemRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;
    private final DataSource dataSource;

    public DataSeeder(
            UserRepository userRepository,
            StationRepository stationRepository,
            MembershipPlanRepository planRepository,
            SnackItemRepository snackItemRepository,
            PasswordEncoder passwordEncoder,
            JdbcTemplate jdbcTemplate,
            DataSource dataSource) {
        this.userRepository = userRepository;
        this.stationRepository = stationRepository;
        this.planRepository = planRepository;
        this.snackItemRepository = snackItemRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
        this.dataSource = dataSource;
    }

    @Override
    public void run(String... args) {
        widenLegacyH2EnumColumns();
        seedUsers();
        seedStations();
        seedPlans();
        seedSnacks();
    }

    /**
     * Existing H2 databases created before new enum constants (e.g. SNACK_ORDER)
     * may retain stale ENUM/CHECK constraints because ddl-auto=update does not alter them.
     */
    private void widenLegacyH2EnumColumns() {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("h2")) {
                return;
            }
        } catch (Exception ignored) {
            return;
        }

        try {
            jdbcTemplate.execute("ALTER TABLE wallet_transactions ALTER COLUMN type VARCHAR(30) NOT NULL");
        } catch (Exception ignored) {
        }
        try {
            jdbcTemplate.execute("ALTER TABLE bookings ALTER COLUMN status VARCHAR(30) NOT NULL");
        } catch (Exception ignored) {
        }
        try {
            jdbcTemplate.execute("ALTER TABLE users ALTER COLUMN role VARCHAR(20) NOT NULL");
        } catch (Exception ignored) {
        }
        try {
            jdbcTemplate.execute("ALTER TABLE snack_items ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT FALSE");
        } catch (Exception ignored) {
        }

        for (String tableName : List.of("WALLET_TRANSACTIONS", "BOOKINGS", "USERS")) {
            try {
                List<String> staleChecks = jdbcTemplate.queryForList(
                        "SELECT tc.CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc "
                                + "WHERE UPPER(tc.TABLE_NAME) = '" + tableName + "' "
                                + "AND UPPER(tc.CONSTRAINT_TYPE) = 'CHECK'",
                        String.class
                );
                for (String constraintName : staleChecks) {
                    if (constraintName != null && !constraintName.isBlank()) {
                        try {
                            jdbcTemplate.execute("ALTER TABLE " + tableName.toLowerCase() + " DROP CONSTRAINT IF EXISTS \"" + constraintName + "\"");
                        } catch (Exception ignored) {
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void seedUsers() {
        if (!userRepository.existsByEmail("admin@nexusplay.gg")) {
            User admin = new User();
            admin.setUsername("nexus_admin");
            admin.setEmail("admin@nexusplay.gg");
            admin.setPasswordHash(passwordEncoder.encode("admin123"));
            admin.setRole(Role.ADMIN);
            admin.setWalletBalance(new BigDecimal("10000.00"));
            userRepository.save(admin);
        }
        if (!userRepository.existsByEmail("player@nexusplay.gg")) {
            User player = new User();
            player.setUsername("pro_player");
            player.setEmail("player@nexusplay.gg");
            player.setPasswordHash(passwordEncoder.encode("player123"));
            player.setRole(Role.PLAYER);
            player.setWalletBalance(new BigDecimal("5000.00"));
            userRepository.save(player);
        } else {
            userRepository.findByEmail("player@nexusplay.gg").ifPresent(u -> {
                if (u.getWalletBalance().compareTo(new BigDecimal("100.00")) < 0) {
                    u.setWalletBalance(new BigDecimal("5000.00"));
                    userRepository.save(u);
                }
            });
        }
    }

    private void seedStations() {
        List<Station> desired = List.of(
                createStation("PC-01", "Esports Rig Alpha", StationType.PC, "RTX 4080 • i9-14900K • 240Hz OLED", "100.00", "/images/stations/pc-01.jpg", 1),
                createStation("PC-02", "Esports Rig Beta", StationType.PC, "RTX 4080 • i9-14900K • 240Hz OLED", "100.00", "/images/stations/pc-02.jpg", 1),
                createStation("PC-03", "Pro Stream Rig", StationType.PC, "RTX 4070 Ti • Ryzen 7 7800X3D • 180Hz", "100.00", "/images/stations/pc-03.jpg", 1),
                createStation("PC-04", "Arena Rig 04", StationType.PC, "RTX 4070 Ti • Ryzen 7 7800X3D • 180Hz", "100.00", "/images/stations/pc-04.jpg", 1),
                createStation("PS5-01", "PS5 Lounge Booth 1", StationType.PS5, "PS5 Pro • 65\" 4K 120Hz OLED • 4 DualSense", "100.00", "/images/stations/ps5-01.jpg", 4),
                createStation("PS5-02", "PS5 Lounge Booth 2", StationType.PS5, "PS5 Pro • 65\" 4K 120Hz OLED • 4 DualSense", "100.00", "/images/stations/ps5-02.jpg", 4),
                createStation("VR-01", "VR Pod Nova", StationType.VR, "Valve Index • Full Body Tracking • Room-Scale", "150.00", "/images/stations/vr-01.jpg", 2),
                createStation("VR-02", "VR Pod Horizon", StationType.VR, "Meta Quest 3 PCVR • RTX 4090 Link", "150.00", "/images/stations/vr-02.jpg", 2)
        );
        if (stationRepository.count() == 0) {
            stationRepository.saveAll(desired);
            return;
        }
        // Sync seeded rates, booth images, and capacity cleanly
        for (Station s : stationRepository.findAll()) {
            boolean changed = false;
            Station match = desired.stream()
                    .filter(d -> d.getCode().equals(s.getCode()))
                    .findFirst()
                    .orElse(null);
            if (match != null && s.getHourlyRate().compareTo(match.getHourlyRate()) != 0) {
                s.setHourlyRate(match.getHourlyRate());
                changed = true;
            }
            if (s.getImageUrl() == null || s.getImageUrl().isBlank()) {
                s.setImageUrl(match != null ? match.getImageUrl() : defaultImageFor(s.getType()));
                changed = true;
            }
            if (match != null && s.getMaxCapacity() != match.getMaxCapacity()) {
                s.setMaxCapacity(match.getMaxCapacity());
                changed = true;
            }
            if (changed) {
                stationRepository.save(s);
            }
        }
    }

    private String defaultImageFor(StationType type) {
        return switch (type) {
            case PC -> "/images/stations/pc-01.jpg";
            case PS5 -> "/images/stations/ps5-01.jpg";
            case VR -> "/images/stations/vr-01.jpg";
        };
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

    private void seedPlans() {
        List<MembershipPlan> desired = List.of(
                createPlan("Silver Pass", "499.00", 3, 10, 30, "3 free hours + 10% off all extra bookings for 30 days"),
                createPlan("Gold Pass", "999.00", 8, 20, 30, "8 free hours + 20% off all extra bookings for 30 days"),
                createPlan("Diamond Pass", "1999.00", 18, 30, 30, "18 free hours + 30% off all extra bookings for 30 days")
        );
        if (planRepository.count() == 0) {
            planRepository.saveAll(desired);
            return;
        }
        // Upgrade existing seeded USD plan prices to INR and rename VIP Pro -> Diamond Pass
        for (MembershipPlan p : planRepository.findAll()) {
            boolean changed = false;
            if ("VIP Pro".equals(p.getName())) {
                p.setName("Diamond Pass");
                changed = true;
            }
            if (p.getPrice().compareTo(new BigDecimal("100.00")) < 0) {
                desired.stream()
                        .filter(d -> d.getName().equals(p.getName()))
                        .findFirst()
                        .ifPresent(d -> p.setPrice(d.getPrice()));
                changed = true;
            }
            if (changed) {
                planRepository.save(p);
            }
        }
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

    private void seedSnacks() {
        List<SnackItem> desired = List.of(
                createSnack("French Fries", SnackCategory.SNACK,
                        "Crispy golden salted fries served hot in a gamer basket.",
                        "60.00", "/images/snacks/french-fries.jpg", 1),
                createSnack("Momos", SnackCategory.SNACK,
                        "Freshly steamed and pan-seared dumplings served with spicy red chutney.",
                        "80.00", "/images/snacks/momos.jpg", 2),
                createSnack("Chicken Burger", SnackCategory.SNACK,
                        "Crispy fried chicken fillet, melted cheddar, fresh lettuce & house sauce in a toasted brioche bun.",
                        "100.00", "/images/snacks/chicken-burger.jpg", 3),
                createSnack("Coke", SnackCategory.DRINK,
                        "Ice-cold chilled fizzy cola served over ice with fresh lime.",
                        "60.00", "/images/snacks/coke.jpg", 4)
        );
        if (snackItemRepository.count() == 0) {
            snackItemRepository.saveAll(desired);
            return;
        }
        for (SnackItem d : desired) {
            if (snackItemRepository.findByNameIgnoreCase(d.getName()).isEmpty()) {
                snackItemRepository.save(d);
            }
        }
    }

    private SnackItem createSnack(
            String name,
            SnackCategory category,
            String desc,
            String price,
            String imageUrl,
            int sortOrder) {
        SnackItem s = new SnackItem();
        s.setName(name);
        s.setCategory(category);
        s.setDescription(desc);
        s.setPrice(new BigDecimal(price));
        s.setImageUrl(imageUrl);
        s.setAvailable(true);
        s.setSortOrder(sortOrder);
        return s;
    }
}
