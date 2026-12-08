
package com.example.Code.Architect.security;

import com.example.Code.Architect.entity.User;
import com.example.Code.Architect.repository.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

@Component("jwtCurrentUserProvider")
public class JwtCurrentUserProvider implements CurrentUserProvider {

    private final UserRepository userRepository;

    public JwtCurrentUserProvider(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public Long getCurrentUserId() {
        return findCurrentUser().getId();
    }

    @Override
    public String getCurrentUserEmail() {
        return findCurrentUser().getEmail();
    }

    private User findCurrentUser() {
        Authentication authentication =
                SecurityContextHolder.getContext().getAuthentication();

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new IllegalStateException(
                    "Authenticated user is not available");
        }

        Object principal = authentication.getPrincipal();
        String email;

        if (principal instanceof UserDetails userDetails) {
            email = userDetails.getUsername();
        } else if (principal instanceof String value) {
            email = value;
        } else {
            throw new IllegalStateException(
                    "Authenticated user email is not available");
        }

        return userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalStateException(
                        "Authenticated user was not found"));
    }
}
