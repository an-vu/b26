package com.b26.backend.insights.domain;

import java.time.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ViewDedupeGuardTest {
  @Test
  void countsOneViewPerAddressAndBoardPerHalfHour() {
    var now = new AtomicReference<>(Instant.parse("2026-01-01T00:00:00Z"));
    Clock clock = new Clock() {
      public ZoneId getZone() { return ZoneOffset.UTC; }
      public Clock withZone(ZoneId zone) { return this; }
      public Instant instant() { return now.get(); }
    };
    var guard = new ViewDedupeGuard(clock, 3);
    assertTrue(guard.shouldRecord("ip", "board"));
    assertFalse(guard.shouldRecord("ip", "board"));
    assertTrue(guard.shouldRecord("ip", "other-board"));
    assertTrue(guard.shouldRecord("other-ip", "board"));
    // Full: a view that cannot be tracked is not counted.
    assertFalse(guard.shouldRecord("third-ip", "board"));
    now.updateAndGet(time -> time.plusSeconds(30 * 60));
    assertTrue(guard.shouldRecord("ip", "board"));
  }
}
