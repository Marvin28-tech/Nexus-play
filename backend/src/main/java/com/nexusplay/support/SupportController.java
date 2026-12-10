package com.nexusplay.support;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserPrincipal;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
public class SupportController {

    private final SupportTicketRepository ticketRepository;
    private final UserRepository userRepository;

    public SupportController(SupportTicketRepository ticketRepository, UserRepository userRepository) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
    }

    public record CreateTicketRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Email @Size(max = 150) String email,
            @NotBlank @Size(max = 120) String topic,
            @NotBlank @Size(max = 2000) String message) {}

    public record UpdateTicketRequest(
            @NotNull TicketStatus status,
            @Size(max = 2000) String adminReply) {}

    public record TicketDto(
            Long id,
            String ticketCode,
            String name,
            String email,
            String topic,
            String message,
            TicketStatus status,
            String adminReply,
            LocalDateTime createdAt,
            LocalDateTime updatedAt) {
        static TicketDto from(SupportTicket t) {
            return new TicketDto(
                    t.getId(),
                    "TKT-" + String.format("%04d", t.getId()),
                    t.getName(),
                    t.getEmail(),
                    t.getTopic(),
                    t.getMessage(),
                    t.getStatus(),
                    t.getAdminReply(),
                    t.getCreatedAt(),
                    t.getUpdatedAt()
            );
        }
    }

    @PostMapping("/api/support/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TicketDto createTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateTicketRequest req) {
        SupportTicket ticket = new SupportTicket();
        if (principal != null) {
            User user = userRepository.findById(principal.getId()).orElse(null);
            ticket.setUser(user);
        }
        ticket.setName(req.name().trim());
        ticket.setEmail(req.email().trim().toLowerCase());
        ticket.setTopic(req.topic().trim());
        ticket.setMessage(req.message().trim());
        ticket.setStatus(TicketStatus.OPEN);
        return TicketDto.from(ticketRepository.save(ticket));
    }

    @GetMapping("/api/support/tickets/my")
    public List<TicketDto> myTickets(@AuthenticationPrincipal UserPrincipal principal) {
        return ticketRepository.findByUserIdOrderByCreatedAtDesc(principal.getId()).stream()
                .map(TicketDto::from)
                .toList();
    }

    @GetMapping("/api/admin/support/tickets")
    public List<TicketDto> allTickets() {
        return ticketRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(TicketDto::from)
                .toList();
    }

    @PatchMapping("/api/admin/support/tickets/{id}")
    @Transactional
    public TicketDto updateTicket(@PathVariable Long id, @Valid @RequestBody UpdateTicketRequest req) {
        SupportTicket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Support ticket not found"));
        ticket.setStatus(req.status());
        if (req.adminReply() != null) {
            ticket.setAdminReply(req.adminReply().trim());
        }
        ticket.setUpdatedAt(LocalDateTime.now());
        return TicketDto.from(ticketRepository.save(ticket));
    }
}
