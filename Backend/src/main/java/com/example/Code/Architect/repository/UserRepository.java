
package com.example.Code.Architect.repository;

import com.example.Code.Architect.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import com.example.Code.Architect.repository.UserRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    Optional<User> findByGithubOauthId(String githubOauthId);

    Optional<User> findByGoogleOauthId(String googleOauthId);
}
