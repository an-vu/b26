package com.b26.backend.auth.domain;

import com.b26.backend.common.limit.FixedWindowCounter;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Caps sign-up attempts per address, per instance. Failed attempts count, so probing for taken emails is limited too. */
@Component
public class SignupAttemptGuard {
  private final FixedWindowCounter attempts;
  private final int limit;

  @Autowired
  public SignupAttemptGuard(@Value("${app.auth.signup-attempts-per-hour:10}") int limit) {
    this(Clock.systemUTC(), 10_000, limit);
  }

  SignupAttemptGuard(Clock clock, int capacity, int limit) {
    this.attempts = new FixedWindowCounter(clock, Duration.ofHours(1), capacity);
    this.limit = Math.max(1, limit);
  }

  /** Counts this attempt and reports whether it may proceed. Untracked addresses are refused while full. */
  public synchronized boolean tryAcquire(String ip) {
    String key = "ip:" + ip;
    return attempts.count(key) < limit && attempts.increment(key);
  }

  public synchronized void clear() {
    attempts.clear();
  }
}
