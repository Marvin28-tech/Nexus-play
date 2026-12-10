package com.nexusplay.snack;

import com.nexusplay.auth.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
public class SnackController {

    private final SnackService snackService;

    public SnackController(SnackService snackService) {
        this.snackService = snackService;
    }

    public record PlaceOrderRequest(
            @NotEmpty List<SnackService.OrderLineRequest> items,
            String stationCode,
            String paymentMethod,
            String upiReference) {}

    public record UpdateOrderStatusRequest(@NotNull SnackOrderStatus status) {}

    public record ToggleAvailabilityRequest(@NotNull Boolean available) {}

    public record UpdateMediaRequest(@NotBlank String imageUrl) {}

    public record CreateSnackItemRequest(
            @NotBlank String name,
            @NotNull SnackCategory category,
            String description,
            @NotNull @DecimalMin("1.00") BigDecimal price,
            String imageUrl) {}

    public record OrderItemDto(
            Long id,
            Long snackItemId,
            String itemName,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal lineTotal) {
        static OrderItemDto from(SnackOrderItem i) {
            return new OrderItemDto(
                    i.getId(),
                    i.getSnackItem().getId(),
                    i.getItemName(),
                    i.getUnitPrice(),
                    i.getQuantity(),
                    i.getLineTotal()
            );
        }
    }

    public record SnackOrderDto(
            Long id,
            String orderCode,
            String username,
            String stationCode,
            String paymentMethod,
            String upiReference,
            BigDecimal totalAmount,
            SnackOrderStatus status,
            LocalDateTime createdAt,
            List<OrderItemDto> items) {
        static SnackOrderDto from(SnackOrder o) {
            return new SnackOrderDto(
                    o.getId(),
                    o.getOrderCode(),
                    o.getUser().getUsername(),
                    o.getStationCode(),
                    o.getPaymentMethod(),
                    o.getUpiReference(),
                    o.getTotalAmount(),
                    o.getStatus(),
                    o.getCreatedAt(),
                    o.getItems().stream().map(OrderItemDto::from).toList()
            );
        }
    }

    @GetMapping("/api/snacks")
    public SnackService.MenuResponse menu() {
        return snackService.getMenu();
    }

    @PostMapping("/api/snacks/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public SnackOrderDto placeOrder(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody PlaceOrderRequest req) {
        return SnackOrderDto.from(snackService.placeOrder(
                principal.getId(),
                req.items(),
                req.stationCode(),
                req.paymentMethod(),
                req.upiReference()
        ));
    }

    @GetMapping("/api/snacks/orders/my")
    public List<SnackOrderDto> myOrders(@AuthenticationPrincipal UserPrincipal principal) {
        return snackService.getUserOrders(principal.getId()).stream()
                .map(SnackOrderDto::from)
                .toList();
    }

    @GetMapping("/api/admin/snacks/orders")
    public List<SnackOrderDto> allOrders() {
        return snackService.getAllOrders().stream()
                .map(SnackOrderDto::from)
                .toList();
    }

    @PatchMapping("/api/admin/snacks/orders/{id}/status")
    public SnackOrderDto updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateOrderStatusRequest req) {
        return SnackOrderDto.from(snackService.updateOrderStatus(id, req.status()));
    }

    @PatchMapping("/api/admin/snacks/{id}/availability")
    public SnackItem toggleAvailability(
            @PathVariable Long id,
            @Valid @RequestBody ToggleAvailabilityRequest req) {
        return snackService.toggleAvailability(id, req.available());
    }

    @PatchMapping("/api/admin/snacks/{id}/media")
    public SnackItem updateMedia(
            @PathVariable Long id,
            @Valid @RequestBody UpdateMediaRequest req) {
        return snackService.updateMedia(id, req.imageUrl());
    }

    @PostMapping("/api/admin/snacks")
    @ResponseStatus(HttpStatus.CREATED)
    public SnackItem createSnackItem(@Valid @RequestBody CreateSnackItemRequest req) {
        return snackService.createSnackItem(
                req.name(),
                req.category(),
                req.description(),
                req.price(),
                req.imageUrl()
        );
    }

    @DeleteMapping("/api/admin/snacks/{id}")
    public Map<String, Object> deleteSnackItem(@PathVariable Long id) {
        snackService.deleteSnackItem(id);
        return Map.of("deleted", true, "id", id);
    }
}
