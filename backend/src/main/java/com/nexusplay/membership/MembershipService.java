package com.nexusplay.membership;

import com.nexusplay.auth.User;
import com.nexusplay.auth.UserRepository;
import com.nexusplay.common.ApiException;
import com.nexusplay.common.ArenaClock;
import com.nexusplay.wallet.TransactionType;
import com.nexusplay.wallet.WalletService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
public class MembershipService {

    private final MembershipPlanRepository planRepository;
    private final UserMembershipRepository userMembershipRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;
    private final ArenaClock arenaClock;

    public MembershipService(
            MembershipPlanRepository planRepository,
            UserMembershipRepository userMembershipRepository,
            UserRepository userRepository,
            WalletService walletService,
            ArenaClock arenaClock) {
        this.planRepository = planRepository;
        this.userMembershipRepository = userMembershipRepository;
        this.userRepository = userRepository;
        this.walletService = walletService;
        this.arenaClock = arenaClock;
    }

    public List<MembershipPlan> getAllPlans() {
        return planRepository.findAllByOrderByPriceAsc();
    }

    public Optional<UserMembership> getActiveMembership(Long userId) {
        return userMembershipRepository.findFirstByUserIdAndActiveTrueAndExpiryDateAfter(userId, arenaClock.now());
    }

    @Transactional
    public UserMembership buyPlan(Long userId, Long planId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        MembershipPlan plan = planRepository.findById(planId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Membership plan not found"));

        if (user.getWalletBalance().compareTo(plan.getPrice()) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Insufficient wallet balance. Please top up ₹" + plan.getPrice());
        }

        // Deactivate any previous active pass
        List<UserMembership> activeList = userMembershipRepository.findByUserIdAndActiveTrue(userId);
        for (UserMembership old : activeList) {
            old.setActive(false);
            userMembershipRepository.save(old);
        }

        user.setWalletBalance(user.getWalletBalance().subtract(plan.getPrice()));
        userRepository.save(user);
        walletService.recordTransaction(
                user,
                plan.getPrice().negate(),
                TransactionType.MEMBERSHIP_PURCHASE,
                "Activated " + plan.getName()
        );

        LocalDateTime now = arenaClock.now();
        UserMembership membership = new UserMembership();
        membership.setUser(user);
        membership.setPlan(plan);
        membership.setRemainingMinutes(plan.getFreeHours() * 60);
        membership.setStartDate(now);
        membership.setExpiryDate(now.plusDays(plan.getDurationDays()));
        membership.setActive(true);

        return userMembershipRepository.save(membership);
    }
}
