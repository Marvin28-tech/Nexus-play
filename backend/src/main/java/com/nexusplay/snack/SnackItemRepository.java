package com.nexusplay.snack;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SnackItemRepository extends JpaRepository<SnackItem, Long> {
    List<SnackItem> findAllByOrderBySortOrderAscIdAsc();
    Optional<SnackItem> findByNameIgnoreCase(String name);
}
