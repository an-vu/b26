package com.b26.backend.auth.domain;

import com.b26.backend.common.limit.FixedWindowCounter;
import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * Throttle for failed password checks, per instance. The tight limit is per email and address
 * together, so wrong guesses from one place cannot lock the real owner out from another. A higher
 * limit per email across all addresses still slows guessing spread over many addresses.
 */
@Component
public class SigninAttemptGuard {
  static final int MAX_PAIR_FAILURES = 5;
  static final int MAX_IP_FAILURES = 20;
  static final int MAX_EMAIL_FAILURES = 50;
  private final FixedWindowCounter failures;

  public SigninAttemptGuard() {
    this(Clock.systemUTC(), 30_000);
  }

  SigninAttemptGuard(Clock clock, int capacity) {
    this.failures = new FixedWindowCounter(clock, Duration.ofMinutes(15), capacity);
  }

  public synchronized boolean isBlocked(String email, String ip) {
    return failures.count(pair(email, ip)) >= MAX_PAIR_FAILURES
        || failures.count("ip:" + ip) >= MAX_IP_FAILURES
        || failures.count("email:" + email) >= MAX_EMAIL_FAILURES;
  }

  public synchronized void recordFailure(String email, String ip) {
    failures.increment(pair(email, ip));
    failures.increment("ip:" + ip);
    failures.increment("email:" + email);
  }

  /** A correct password clears only this address's count for the email, never the wider limits. */
  public synchronized void recordSuccess(String email, String ip) {
    failures.remove(pair(email, ip));
  }

  public synchronized void clear() {
    failures.clear();
  }

  private static String pair(String email, String ip) {
    return "pair:" + ip + "|" + email;
  }
}
