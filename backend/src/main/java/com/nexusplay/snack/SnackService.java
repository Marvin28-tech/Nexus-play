package com.nexusplay.snack;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.events.ArenaEventService;
import com.nexusplay.wallet.TransactionType;
import com.nexusplay.wallet.WalletService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.List;
import java.util.Set;

@Service
public class SnackService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Set<String> ALLOWED_PAYMENT_METHODS = Set.of(
            "WALLET", "UPI_QR", "UPI_GPAY", "UPI_PHONEPE", "UPI_PAYTM", "CASH"
    );

    public record OrderLineRequest(Long snackItemId, int quantity) {}

    public record MenuResponse(
            String upiId,
            String payeeName,
            List<SnackItem> items) {}

    private final SnackItemRepository snackItemRepository;
    private final SnackOrderRepository snackOrderRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;
    private final ArenaClock arenaClock;
    private final ArenaEventService arenaEventService;
    private final String cafeUpiId;
    private final String cafeUpiName;

    public SnackService(
            SnackItemRepository snackItemRepository,
            SnackOrderRepository snackOrderRepository,
            UserRepository userRepository,
            WalletService walletService,
            ArenaClock arenaClock,
            ArenaEventService arenaEventService,
            @Value("${app.payments.upi-id:nexusplay.arena@okaxis}") String cafeUpiId,
            @Value("${app.payments.upi-name:NexusPlay Arena}") String cafeUpiName) {
        this.snackItemRepository = snackItemRepository;
        this.snackOrderRepository = snackOrderRepository;
        this.userRepository = userRepository;
        this.walletService = walletService;
        this.arenaClock = arenaClock;
        this.arenaEventService = arenaEventService;
        this.cafeUpiId = cafeUpiId != null && !cafeUpiId.isBlank() ? cafeUpiId.trim() : "nexusplay.arena@okaxis";
        this.cafeUpiName = cafeUpiName != null && !cafeUpiName.isBlank() ? cafeUpiName.trim() : "NexusPlay Arena";
    }

    public MenuResponse getMenu() {
        List<SnackItem> activeItems = snackItemRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .filter(item -> !item.isArchived())
                .toList();
        return new MenuResponse(
                cafeUpiId,
                cafeUpiName,
                activeItems
        );
    }

    @Transactional
    public SnackOrder placeOrder(
            Long userId,
            List<OrderLineRequest> requestedLines,
            String stationCode,
            String rawPaymentMethod,
            String upiReference) {

        if (requestedLines == null || requestedLines.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Add at least one snack or drink to place an order");
        }

        String method = rawPaymentMethod != null ? rawPaymentMethod.trim().toUpperCase() : "UPI_QR";
        if (!ALLOWED_PAYMENT_METHODS.contains(method)) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Unsupported payment method. Use WALLET, UPI_QR, UPI_GPAY, UPI_PHONEPE, UPI_PAYTM, or CASH.");
        }

        SnackOrder order = new SnackOrder();
        order.setOrderCode(generateOrderCode());
        order.setStationCode(stationCode != null && !stationCode.isBlank() ? stationCode.trim().toUpperCase() : "COUNTER PICKUP");
        order.setPaymentMethod(method);
        order.setUpiReference(upiReference != null && !upiReference.isBlank() ? upiReference.trim() : null);
        order.setCreatedAt(arenaClock.now());

        BigDecimal total = BigDecimal.ZERO;
        for (OrderLineRequest req : requestedLines) {
            if (req.snackItemId() == null || req.quantity() < 1 || req.quantity() > 20) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Item quantity must be between 1 and 20");
            }
            SnackItem item = snackItemRepository.findById(req.snackItemId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Menu item not found: " + req.snackItemId()));
            if (!item.isAvailable()) {
                throw new ApiException(HttpStatus.CONFLICT, item.getName() + " is currently out of stock");
            }

            BigDecimal lineTotal = item.getPrice().multiply(BigDecimal.valueOf(req.quantity()));
            total = total.add(lineTotal);

            SnackOrderItem orderItem = new SnackOrderItem();
            orderItem.setSnackItem(item);
            orderItem.setItemName(item.getName());
            orderItem.setUnitPrice(item.getPrice());
            orderItem.setQuantity(req.quantity());
            orderItem.setLineTotal(lineTotal);
            order.addItem(orderItem);
        }

        order.setTotalAmount(total);

        if ("WALLET".equals(method)) {
            User user = userRepository.findByIdForUpdate(userId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
            if (user.getWalletBalance().compareTo(total) < 0) {
                throw new ApiException(HttpStatus.PAYMENT_REQUIRED,
                        "Insufficient wallet balance. Need Rs." + total.toPlainString());
            }
            user.setWalletBalance(user.getWalletBalance().subtract(total));
            userRepository.save(user);
            walletService.recordTransaction(
                    user,
                    total.negate(),
                    TransactionType.SNACK_ORDER,
                    "Cafe order " + order.getOrderCode() + " (" + order.getStationCode() + ")"
            );
            order.setUser(user);
            order.setStatus(SnackOrderStatus.PAID);
        } else {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
            order.setUser(user);
            order.setStatus(SnackOrderStatus.PENDING_PAYMENT);
        }

        SnackOrder saved = snackOrderRepository.save(order);
        arenaEventService.broadcastAfterCommit("SNACK_ORDER_CREATED");
        return saved;
    }

    public List<SnackOrder> getUserOrders(Long userId) {
        return snackOrderRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    public List<SnackOrder> getAllOrders() {
        return snackOrderRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public SnackOrder updateOrderStatus(Long orderId, SnackOrderStatus nextStatus) {
        SnackOrder order = snackOrderRepository.findById(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Snack order not found"));

        if (order.getStatus() == SnackOrderStatus.CANCELLED && nextStatus != SnackOrderStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Cancelled orders cannot be reopened");
        }

        if (nextStatus == SnackOrderStatus.CANCELLED
                && order.getStatus() != SnackOrderStatus.CANCELLED
                && "WALLET".equals(order.getPaymentMethod())) {
            User user = userRepository.findByIdForUpdate(order.getUser().getId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
            user.setWalletBalance(user.getWalletBalance().add(order.getTotalAmount()));
            userRepository.save(user);
            walletService.recordTransaction(
                    user,
                    order.getTotalAmount(),
                    TransactionType.REFUND,
                    "Refund for cancelled cafe order " + order.getOrderCode()
            );
        }

        order.setStatus(nextStatus);
        SnackOrder saved = snackOrderRepository.save(order);
        arenaEventService.broadcastAfterCommit("SNACK_ORDER_UPDATED");
        return saved;
    }

    @Transactional
    public SnackItem toggleAvailability(Long itemId, boolean available) {
        SnackItem item = snackItemRepository.findById(itemId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Snack item not found"));
        item.setAvailable(available);
        SnackItem saved = snackItemRepository.save(item);
        arenaEventService.broadcastAfterCommit("SNACK_MENU_UPDATED");
        return saved;
    }

    @Transactional
    public SnackItem updateMedia(Long itemId, String imageUrl) {
        String trimmed = imageUrl != null ? imageUrl.trim() : "";
        if (!com.nexusplay.media.MediaStorageService.isAllowedImageUrl(trimmed)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Image URL must start with /images/, /api/media/files/, or http(s)://");
        }
        SnackItem item = snackItemRepository.findById(itemId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Snack item not found"));
        item.setImageUrl(trimmed);
        SnackItem saved = snackItemRepository.save(item);
        arenaEventService.broadcastAfterCommit("SNACK_MENU_UPDATED");
        return saved;
    }

    @Transactional
    public SnackItem createSnackItem(
            String rawName,
            SnackCategory category,
            String rawDescription,
            BigDecimal price,
            String rawImageUrl) {
        String name = rawName == null ? "" : rawName.trim();
        if (name.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Menu item name is required");
        }
        String description = rawDescription == null || rawDescription.isBlank()
                ? "Freshly prepared at NexusPlay Café"
                : rawDescription.trim();
        String imageUrl = rawImageUrl == null || rawImageUrl.isBlank()
                ? "/images/snacks/fries.jpg"
                : rawImageUrl.trim();
        if (!com.nexusplay.media.MediaStorageService.isAllowedImageUrl(imageUrl)) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Image URL must start with /images/, /api/media/files/, or http(s)://");
        }

        SnackItem existing = snackItemRepository.findByNameIgnoreCase(name).orElse(null);
        if (existing != null && !existing.isArchived()) {
            throw new ApiException(HttpStatus.CONFLICT, "Menu item already exists: " + name);
        }

        SnackItem item = existing != null ? existing : new SnackItem();
        item.setName(name);
        item.setCategory(category != null ? category : SnackCategory.SNACK);
        item.setDescription(description);
        item.setPrice(price);
        item.setImageUrl(imageUrl);
        item.setAvailable(true);
        item.setArchived(false);
        if (existing == null) {
            int maxSort = snackItemRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                    .mapToInt(SnackItem::getSortOrder)
                    .max()
                    .orElse(0);
            item.setSortOrder(maxSort + 1);
        }
        SnackItem saved = snackItemRepository.save(item);
        arenaEventService.broadcastAfterCommit("SNACK_MENU_UPDATED");
        return saved;
    }

    @Transactional
    public void deleteSnackItem(Long itemId) {
        SnackItem item = snackItemRepository.findById(itemId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Snack item not found"));
        if (snackOrderRepository.hasOrdersForSnackItem(itemId)) {
            item.setArchived(true);
            item.setAvailable(false);
            snackItemRepository.save(item);
        } else {
            snackItemRepository.delete(item);
        }
        arenaEventService.broadcastAfterCommit("SNACK_MENU_UPDATED");
    }

    private String generateOrderCode() {
        StringBuilder sb = new StringBuilder("SNK-");
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }
}
