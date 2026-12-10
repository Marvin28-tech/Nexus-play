package com.nexusplay.booking;

import com.nexusplay.common.ArenaClock;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Locale;

@RestController
public class AdminReportController {

    private static final MediaType XLSX_MEDIA_TYPE = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final AdminReportService reportService;
    private final ArenaClock arenaClock;

    public AdminReportController(AdminReportService reportService, ArenaClock arenaClock) {
        this.reportService = reportService;
        this.arenaClock = arenaClock;
    }

    private String buildReportFilename(
            String prefix,
            String period,
            LocalDate from,
            LocalDate to,
            Integer durationMinutes,
            String ext) {
        String p = period != null && !period.isBlank() ? period.trim().toLowerCase(Locale.ROOT) : "all";
        String rangePart = "custom".equals(p) && from != null && to != null
                ? from + "-to-" + to
                : p + "-" + arenaClock.today();
        String durPart = durationMinutes != null && durationMinutes > 0 ? "-" + durationMinutes + "m" : "";
        return prefix + "-" + rangePart + durPart + "." + ext;
    }

    @GetMapping("/api/admin/reports/excel")
    public ResponseEntity<byte[]> downloadExcelReport(
            @RequestParam(required = false) String period,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer durationMinutes) {
        byte[] bytes = reportService.generateExcelWorkbook(period, from, to, durationMinutes);
        String filename = buildReportFilename("nexusplay-revenue", period, from, to, durationMinutes, "xlsx");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(XLSX_MEDIA_TYPE);
        headers.setContentDisposition(
                ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build());
        headers.setContentLength(bytes.length);

        return ResponseEntity.ok()
                .headers(headers)
                .body(bytes);
    }

    @GetMapping("/api/admin/reports/pdf")
    public ResponseEntity<byte[]> downloadMostPlayedPdf(
            @RequestParam(required = false) String period,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer durationMinutes) {
        byte[] bytes = reportService.generateMostPlayedPdf(period, from, to, durationMinutes);
        String filename = buildReportFilename("nexusplay-most-played", period, from, to, durationMinutes, "pdf");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(
                ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build());
        headers.setContentLength(bytes.length);

        return ResponseEntity.ok()
                .headers(headers)
                .body(bytes);
    }
}
