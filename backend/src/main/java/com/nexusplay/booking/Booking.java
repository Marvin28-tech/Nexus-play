package com.nexusplay.booking;

import com.nexusplay.auth.User;
import com.nexusplay.station.Station;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "bookings", indexes = {
        @Index(name = "idx_station_time_status", columnList = "station_id,start_time,end_time,status")
})
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "station_id")
    private Station station;

    @Column(name = "start_time", nullable = false)
    private LocalDateTime startTime;

    @Column(name = "end_time", nullable = false)
    private LocalDateTime endTime;

    @Column(nullable = false)
    private int durationMinutes;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal basePrice;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal discountApplied = BigDecimal.ZERO;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal finalPrice;

    @Column(name = "refunded_amount", precision = 8, scale = 2)
    private BigDecimal refundedAmount;

    @Column(nullable = false)
    private int usedFreeMinutes = 0;

    @Column(name = "player_count")
    private Integer playerCount = 1;

    @Column(name = "check_in_code", length = 20)
    private String checkInCode;

    @Column(name = "guest_name", length = 80)
    private String guestName;

    @Column(name = "guest_phone", length = 20)
    private String guestPhone;

    @Column(name = "payment_source", length = 20)
    private String paymentSource = "WALLET";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BookingStatus status = BookingStatus.CONFIRMED;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "reminder_sent")
    private Boolean reminderSent = false;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Station getStation() { return station; }
    public void setStation(Station station) { this.station = station; }
    public LocalDateTime getStartTime() { return startTime; }
    public void setStartTime(LocalDateTime startTime) { this.startTime = startTime; }
    public LocalDateTime getEndTime() { return endTime; }
    public void setEndTime(LocalDateTime endTime) { this.endTime = endTime; }
    public int getDurationMinutes() { return durationMinutes; }
    public void setDurationMinutes(int durationMinutes) { this.durationMinutes = durationMinutes; }
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal basePrice) { this.basePrice = basePrice; }
    public BigDecimal getDiscountApplied() { return discountApplied; }
    public void setDiscountApplied(BigDecimal discountApplied) { this.discountApplied = discountApplied; }
    public BigDecimal getFinalPrice() { return finalPrice; }
    public void setFinalPrice(BigDecimal finalPrice) { this.finalPrice = finalPrice; }
    public BigDecimal getRefundedAmount() { return refundedAmount != null ? refundedAmount : BigDecimal.ZERO; }
    public void setRefundedAmount(BigDecimal refundedAmount) { this.refundedAmount = refundedAmount; }
    public int getUsedFreeMinutes() { return usedFreeMinutes; }
    public void setUsedFreeMinutes(int usedFreeMinutes) { this.usedFreeMinutes = usedFreeMinutes; }
    public int getPlayerCount() { return playerCount != null && playerCount > 0 ? playerCount : 1; }
    public void setPlayerCount(Integer playerCount) { this.playerCount = playerCount; }
    public String getCheckInCode() {
        if (checkInCode != null && !checkInCode.isBlank()) return checkInCode;
        return id != null ? "NX-" + String.format("%04d", id) : "";
    }
    public void setCheckInCode(String checkInCode) { this.checkInCode = checkInCode; }
    public String getGuestName() { return guestName; }
    public void setGuestName(String guestName) { this.guestName = guestName; }
    public String getGuestPhone() { return guestPhone; }
    public void setGuestPhone(String guestPhone) { this.guestPhone = guestPhone; }
    public String getPaymentSource() { return paymentSource != null ? paymentSource : "WALLET"; }
    public void setPaymentSource(String paymentSource) { this.paymentSource = paymentSource; }
    public BookingStatus getStatus() { return status; }
    public void setStatus(BookingStatus status) { this.status = status; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public boolean isReminderSent() { return Boolean.TRUE.equals(reminderSent); }
    public void setReminderSent(boolean reminderSent) { this.reminderSent = reminderSent; }
}
