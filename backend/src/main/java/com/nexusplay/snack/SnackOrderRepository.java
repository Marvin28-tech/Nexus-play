package com.nexusplay.snack;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface SnackOrderRepository extends JpaRepository<SnackOrder, Long> {
    List<SnackOrder> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<SnackOrder> findAllByOrderByCreatedAtDesc();

    @Query("SELECT COUNT(i) > 0 FROM SnackOrderItem i WHERE i.snackItem.id = :itemId")
    boolean hasOrdersForSnackItem(@Param("itemId") Long itemId);
}
