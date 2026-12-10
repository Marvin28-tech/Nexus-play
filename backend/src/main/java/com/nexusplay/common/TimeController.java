package com.nexusplay.common;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;

@RestController
public class TimeController {

    private static final DateTimeFormatter LABEL_FMT = DateTimeFormatter.ofPattern("hh:mm a");

    private final ArenaClock arenaClock;

    public TimeController(ArenaClock arenaClock) {
        this.arenaClock = arenaClock;
    }

    @GetMapping("/api/time")
    public Map<String, Object> getArenaTime() {
        LocalDateTime now = arenaClock.now();
        return Map.of(
                "timezone", arenaClock.zoneName(),
                "zoneLabel", "Chennai, Tamil Nadu (IST)",
                "nowIso", now.withNano(0).toString(),
                "date", now.toLocalDate().toString(),
                "timeLabel", now.format(LABEL_FMT) + " IST",
                "epochMs", arenaClock.epochMillis(),
                "networkSynced", arenaClock.isNetworkSynced()
        );
    }
}
