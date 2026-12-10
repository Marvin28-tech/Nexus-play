package com.nexusplay.booking;

import com.nexusplay.auth.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/waitlist")
public class WaitlistController {

    private final WaitlistService waitlistService;

    public WaitlistController(WaitlistService waitlistService) {
        this.waitlistService = waitlistService;
    }

    public record JoinWaitlistRequest(
            @NotNull Long stationId,
            LocalDate preferredDate) {}

    public record WaitlistDto(
            Long id,
            Long stationId,
            String stationCode,
            String stationName,
            LocalDate preferredDate,
            boolean notified,
            LocalDateTime notifiedAt,
            LocalDateTime createdAt) {
        static WaitlistDto from(StationWaitlist w) {
            return new WaitlistDto(
                    w.getId(),
                    w.getStation().getId(),
                    w.getStation().getCode(),
                    w.getStation().getName(),
                    w.getPreferredDate(),
                    w.isNotified(),
                    w.getNotifiedAt(),
                    w.getCreatedAt()
            );
        }
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WaitlistDto join(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody JoinWaitlistRequest req) {
        return WaitlistDto.from(waitlistService.joinWaitlist(
                principal.getId(), req.stationId(), req.preferredDate()));
    }

    @GetMapping("/my")
    public List<WaitlistDto> myWaitlist(@AuthenticationPrincipal UserPrincipal principal) {
        return waitlistService.getUserWaitlist(principal.getId()).stream()
                .map(WaitlistDto::from)
                .toList();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        waitlistService.removeWaitlist(principal.getId(), id);
    }
}
