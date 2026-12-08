
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.UserCredentials;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserCredentialsRepository
        extends JpaRepository<UserCredentials, Long> {

    Optional<UserCredentials> findByUserId(Long userId);
}
