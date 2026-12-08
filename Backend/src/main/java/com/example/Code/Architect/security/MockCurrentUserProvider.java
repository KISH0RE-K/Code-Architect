
package com.example.Code.Architect.security;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("mock-user")
public class MockCurrentUserProvider implements CurrentUserProvider {

    private static final Long TEST_USER_ID = 1L;
    private static final String TEST_USER_EMAIL =
            "developer@codearchitect.local";

    @Override
    public Long getCurrentUserId() {
        return TEST_USER_ID;
    }

    @Override
    public String getCurrentUserEmail() {
        return TEST_USER_EMAIL;
    }
}
