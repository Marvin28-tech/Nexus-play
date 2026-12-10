package com.nexusplay.station;

import com.nexusplay.booking.Booking;
import com.nexusplay.booking.BookingRepository;
import com.nexusplay.booking.BookingService;
import com.nexusplay.booking.BookingStatus;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import com.nexusplay.media.MediaStorageService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
public class StationController {

    private final StationRepository stationRepository;
    private final BookingRepository bookingRepository;
    private final BookingService bookingService;
    private final ArenaEventService arenaEventService;
    private final ArenaClock arenaClock;

    public StationController(
            StationRepository stationRepository,
            BookingRepository bookingRepository,
            BookingService bookingService,
            ArenaEventService arenaEventService,
            ArenaClock arenaClock) {
        this.stationRepository = stationRepository;
        this.bookingRepository = bookingRepository;
        this.bookingService = bookingService;
        this.arenaEventService = arenaEventService;
        this.arenaClock = arenaClock;
    }

    public record CreateStationRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotNull StationType type,
            @NotBlank String specs,
            @NotNull @DecimalMin("1.00") BigDecimal hourlyRate,
            @Min(1) @Max(6) Integer maxCapacity,
            String imageUrl) {}

    public record UpdateStatusRequest(@NotNull StationStatus status) {}

    public record UpdateMediaRequest(@NotBlank String imageUrl) {}

    public record BookedSlotDto(LocalDateTime startTime, LocalDateTime endTime, BookingStatus status, int playerCount) {}

    public record StationViewDto(
            Long id,
            String code,
            String name,
            StationType type,
            String specs,
            BigDecimal hourlyRate,
            StationStatus status,
            String imageUrl,
            int maxCapacity,
            int currentPlayers,
            boolean occupiedNow,
            LocalDateTime occupiedUntil,
            List<BookedSlotDto> bookedSlots) {}

    @GetMapping("/api/stations")
    public List<StationViewDto> listStations(@RequestParam(required = false) StationType type) {
        List<Station> stations = type != null
                ? stationRepository.findByTypeOrderByCodeAsc(type)
                : stationRepository.findAllByOrderByCodeAsc();

        LocalDateTime now = arenaClock.now();
        Map<Long, List<Booking>> byStation = bookingRepository.findUpcomingAndActiveBookings(now)
                .stream()
                .collect(Collectors.groupingBy(b -> b.getStation().getId()));

        return stations.stream().map(s -> {
            List<Booking> activeOrUpcoming = byStation.getOrDefault(s.getId(), List.of());
            Booking current = activeOrUpcoming.stream()
                    .filter(b -> !b.getStartTime().isAfter(now.plusMinutes(2)) && b.getEndTime().isAfter(now))
                    .findFirst()
                    .orElse(null);

            List<BookedSlotDto> slots = activeOrUpcoming.stream()
                    .map(b -> new BookedSlotDto(b.getStartTime(), b.getEndTime(), b.getStatus(), b.getPlayerCount()))
                    .toList();

            return new StationViewDto(
                    s.getId(),
                    s.getCode(),
                    s.getName(),
                    s.getType(),
                    s.getSpecs(),
                    s.getHourlyRate(),
                    s.getStatus(),
                    s.getImageUrl(),
                    s.getMaxCapacity(),
                    current != null ? current.getPlayerCount() : 0,
                    current != null,
                    current != null ? current.getEndTime() : null,
                    slots
            );
        }).toList();
    }

    @GetMapping("/api/stations/{id}/availability")
    public BookingService.AvailabilityResult availability(
            @PathVariable Long id,
            @RequestParam(required = false) LocalDate date,
            @RequestParam(defaultValue = "60") int durationMinutes) {
        return bookingService.getStationDayAvailability(id, date, durationMinutes);
    }

    @PostMapping("/api/admin/stations")
    @ResponseStatus(HttpStatus.CREATED)
    public Station createStation(@Valid @RequestBody CreateStationRequest req) {
        String code = req.code().trim().toUpperCase();
        if (stationRepository.existsByCode(code)) {
            throw new ApiException(HttpStatus.CONFLICT, "Station code already exists: " + code);
        }
        Station station = new Station();
        station.setCode(code);
        station.setName(req.name().trim());
        station.setType(req.type());
        station.setSpecs(req.specs().trim());
        station.setHourlyRate(req.hourlyRate());
        int defaultCap = switch (req.type()) {
            case PS5 -> 4;
            case VR -> 2;
            case PC -> 1;
        };
        station.setMaxCapacity(req.maxCapacity() != null ? req.maxCapacity() : defaultCap);
        station.setStatus(StationStatus.AVAILABLE);
        String img = req.imageUrl() != null && !req.imageUrl().isBlank()
                ? req.imageUrl().trim()
                : defaultImageFor(req.type());
        station.setImageUrl(img);
        Station saved = stationRepository.save(station);
        arenaEventService.broadcast("STATION_CREATED");
        return saved;
    }

    private String defaultImageFor(StationType type) {
        return switch (type) {
            case PC -> "/images/stations/pc-01.jpg";
            case PS5 -> "/images/stations/ps5-01.jpg";
            case VR -> "/images/stations/vr-01.jpg";
        };
    }

    @PatchMapping("/api/admin/stations/{id}/status")
    public Map<String, Object> updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest req) {
        Station station = stationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));
        station.setStatus(req.status());
        Station saved = stationRepository.save(station);

        BookingService.MaintenanceResult maintenanceResult = req.status() == StationStatus.MAINTENANCE
                ? bookingService.handleStationMaintenance(id)
                : new BookingService.MaintenanceResult(0, 0, List.of());

        arenaEventService.broadcast("STATION_STATUS_CHANGED");
        return Map.of(
                "station", saved,
                "movedCount", maintenanceResult.movedCount(),
                "refundedCount", maintenanceResult.refundedCount(),
                "details", maintenanceResult.details()
        );
    }

    @PatchMapping("/api/admin/stations/{id}/media")
    public Station updateMedia(@PathVariable Long id, @Valid @RequestBody UpdateMediaRequest req) {
        String trimmed = req.imageUrl().trim();
        if (!MediaStorageService.isAllowedImageUrl(trimmed)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Image URL must start with /images/, /api/media/files/, or http(s)://");
        }
        Station station = stationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Station not found"));
        station.setImageUrl(trimmed);
        Station saved = stationRepository.save(station);
        arenaEventService.broadcast("STATION_MEDIA_UPDATED");
        return saved;
    }
}
