
package com.example.Code.Architect.security;

public interface CurrentUserProvider {

    Long getCurrentUserId();

    String getCurrentUserEmail();
}
