package com.b26.backend.auth.domain;

import java.time.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SigninAttemptGuardTest {
  static class MutableClock extends Clock {
    final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2026-01-01T00:00:00Z"));
    public ZoneId getZone() { return ZoneOffset.UTC; }
    public Clock withZone(ZoneId zone) { return this; }
    public Instant instant() { return now.get(); }
  }

  @Test
  void wrongGuessesFromOneAddressDoNotLockTheOwnerOutElsewhere() {
    var clock = new MutableClock();
    var guard = new SigninAttemptGuard(clock, 100);
    for (int i = 0; i < SigninAttemptGuard.MAX_PAIR_FAILURES; i++) {
      assertFalse(guard.isBlocked("a@example.com", "attacker"));
      guard.recordFailure("a@example.com", "attacker");
    }
    assertTrue(guard.isBlocked("a@example.com", "attacker"));
    assertFalse(guard.isBlocked("a@example.com", "owner"));
    assertFalse(guard.isBlocked("b@example.com", "attacker"));
    clock.now.updateAndGet(time -> time.plusSeconds(15 * 60));
    assertFalse(guard.isBlocked("a@example.com", "attacker"));
  }

  @Test
  void guessingSpreadOverManyAddressesStillHitsTheEmailLimit() {
    var guard = new SigninAttemptGuard(new MutableClock(), 1000);
    for (int i = 0; i < SigninAttemptGuard.MAX_EMAIL_FAILURES; i++) {
      assertFalse(guard.isBlocked("a@example.com", "ip-" + i));
      guard.recordFailure("a@example.com", "ip-" + i);
    }
    assertTrue(guard.isBlocked("a@example.com", "fresh-ip"));
    assertFalse(guard.isBlocked("b@example.com", "fresh-ip"));
  }

  @Test
  void blocksAnAddressAcrossEmailsAndSuccessOnlyResetsThatAddressAndEmail() {
    var guard = new SigninAttemptGuard(new MutableClock(), 1000);
    for (int i = 0; i < SigninAttemptGuard.MAX_IP_FAILURES; i++) guard.recordFailure("user" + i + "@example.com", "ip");
    assertTrue(guard.isBlocked("new@example.com", "ip"));
    guard.recordSuccess("new@example.com", "ip");
    assertTrue(guard.isBlocked("new@example.com", "ip"));

    for (int i = 0; i < SigninAttemptGuard.MAX_PAIR_FAILURES - 1; i++) guard.recordFailure("c@example.com", "other-ip");
    guard.recordSuccess("c@example.com", "other-ip");
    guard.recordFailure("c@example.com", "other-ip");
    assertFalse(guard.isBlocked("c@example.com", "other-ip"));
  }

  @Test
  void stopsTrackingNewKeysWhenFullWithoutForgettingThrottledOnes() {
    // One failure uses three keys: the pair, the address and the email.
    var guard = new SigninAttemptGuard(new MutableClock(), 3);
    for (int i = 0; i < SigninAttemptGuard.MAX_PAIR_FAILURES; i++) guard.recordFailure("a@example.com", "ip");
    for (int i = 0; i < SigninAttemptGuard.MAX_PAIR_FAILURES; i++) guard.recordFailure("b@example.com", "ip-2");
    assertTrue(guard.isBlocked("a@example.com", "ip"));
    assertFalse(guard.isBlocked("b@example.com", "ip-2"));
  }
}
