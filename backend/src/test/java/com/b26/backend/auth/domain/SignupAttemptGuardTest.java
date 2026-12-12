package com.b26.backend.auth.domain;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SignupAttemptGuardTest {
  @Test
  void allowsTheLimitPerAddressPerHourAndRefusesUntrackedAddressesWhenFull() {
    var clock = new SigninAttemptGuardTest.MutableClock();
    var guard = new SignupAttemptGuard(clock, 2, 3);
    for (int i = 0; i < 3; i++) assertTrue(guard.tryAcquire("a"));
    assertFalse(guard.tryAcquire("a"));
    assertTrue(guard.tryAcquire("b"));
    assertFalse(guard.tryAcquire("c"));
    clock.now.updateAndGet(time -> time.plusSeconds(60 * 60));
    assertTrue(guard.tryAcquire("a"));
    assertTrue(guard.tryAcquire("c"));
  }
}
