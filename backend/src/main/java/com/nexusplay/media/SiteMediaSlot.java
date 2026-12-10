package com.nexusplay.media;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "site_media_slots")
public class SiteMediaSlot {

    @Id
    @Column(name = "slot_key", nullable = false, length = 80)
    private String slotKey;

    @Column(name = "image_url", nullable = false, length = 255)
    private String imageUrl;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public String getSlotKey() { return slotKey; }
    public void setSlotKey(String slotKey) { this.slotKey = slotKey; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
