package com.nexusplay.membership;

import com.nexusplay.auth.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/memberships")
public class MembershipController {

    private final MembershipService membershipService;

    public MembershipController(MembershipService membershipService) {
        this.membershipService = membershipService;
    }

    public record UserMembershipDto(
            Long id,
            String planName,
            int discountPercent,
            int remainingMinutes,
            LocalDateTime startDate,
            LocalDateTime expiryDate,
            boolean active) {
        public static UserMembershipDto from(UserMembership um) {
            return new UserMembershipDto(
                    um.getId(),
                    um.getPlan().getName(),
                    um.getPlan().getDiscountPercent(),
                    um.getRemainingMinutes(),
                    um.getStartDate(),
                    um.getExpiryDate(),
                    um.isActive()
            );
        }
    }

    @GetMapping("/plans")
    public List<MembershipPlan> getPlans() {
        return membershipService.getAllPlans();
    }

    @GetMapping("/me")
    public ResponseEntity<UserMembershipDto> myMembership(@AuthenticationPrincipal UserPrincipal principal) {
        return membershipService.getActiveMembership(principal.getId())
                .map(um -> ResponseEntity.ok(UserMembershipDto.from(um)))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/buy/{planId}")
    public UserMembershipDto buyPlan(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long planId) {
        return UserMembershipDto.from(membershipService.buyPlan(principal.getId(), planId));
    }
}
