package com.nexusplay.common;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class ArenaClock {

    private static final Logger log = LoggerFactory.getLogger(ArenaClock.class);
    private static final List<String> TIME_SOURCES = List.of(
            "https://www.google.com/generate_204",
            "https://1.1.1.1/cdn-cgi/trace"
    );

    private final ZoneId zoneId;
    private final boolean networkTimeSync;
    private final AtomicLong offsetMillis = new AtomicLong(0L);
    private final AtomicBoolean networkSynced = new AtomicBoolean(false);
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    public ArenaClock(
            @Value("${app.arena.timezone:Asia/Kolkata}") String zoneId,
            @Value("${app.arena.network-time-sync:true}") boolean networkTimeSync) {
        this.zoneId = ZoneId.of(zoneId != null && !zoneId.isBlank() ? zoneId.trim() : "Asia/Kolkata");
        this.networkTimeSync = networkTimeSync;
    }

    @PostConstruct
    public void init() {
        if (networkTimeSync) {
            syncNetworkTime();
        }
    }

    @Scheduled(fixedDelay = 900_000)
    public void scheduledSync() {
        if (networkTimeSync) {
            syncNetworkTime();
        }
    }

    public void syncNetworkTime() {
        for (String url : TIME_SOURCES) {
            try {
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .method("HEAD", HttpRequest.BodyPublishers.noBody())
                        .timeout(Duration.ofSeconds(3))
                        .build();
                HttpResponse<Void> resp = httpClient.send(req, HttpResponse.BodyHandlers.discarding());
                String dateHeader = resp.headers().firstValue("date").orElse(null);
                if (dateHeader != null && !dateHeader.isBlank()) {
                    Instant netNow = ZonedDateTime.parse(dateHeader, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
                    long diff = netNow.toEpochMilli() - System.currentTimeMillis();
                    // Ignore sub-3-second jitter; apply larger OS clock drift accurately
                    long effectiveOffset = Math.abs(diff) > 3_000L ? diff : 0L;
                    offsetMillis.set(effectiveOffset);
                    networkSynced.set(true);
                    if (effectiveOffset != 0L) {
                        log.info("ArenaClock synced to {} (applied {} ms drift offset -> real time {})",
                                zoneId.getId(), effectiveOffset, now());
                    }
                    return;
                }
            } catch (Exception ex) {
                log.debug("Network time probe failed for {}: {}", url, ex.getMessage());
            }
        }
    }

    public ZoneId zoneId() {
        return zoneId;
    }

    public String zoneName() {
        return zoneId.getId();
    }

    public Instant instant() {
        return Instant.ofEpochMilli(System.currentTimeMillis() + offsetMillis.get());
    }

    public long epochMillis() {
        return System.currentTimeMillis() + offsetMillis.get();
    }

    public long offsetMillis() {
        return offsetMillis.get();
    }

    public boolean isNetworkSynced() {
        return networkSynced.get();
    }

    public LocalDateTime now() {
        return LocalDateTime.ofInstant(instant(), zoneId);
    }

    public LocalDate today() {
        return LocalDate.ofInstant(instant(), zoneId);
    }

    public ZonedDateTime zonedNow() {
        return ZonedDateTime.ofInstant(instant(), zoneId);
    }
}
