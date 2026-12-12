package com.b26.backend.insights.domain;

import com.b26.backend.common.limit.FixedWindowCounter;
import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Component;

/** Counts one visit per address and board per window, per instance. Addresses are held in memory only. */
@Component
public class ViewDedupeGuard {
  private final FixedWindowCounter seen;

  public ViewDedupeGuard() {
    this(Clock.systemUTC(), 50_000);
  }

  ViewDedupeGuard(Clock clock, int capacity) {
    this.seen = new FixedWindowCounter(clock, Duration.ofMinutes(30), capacity);
  }

  /** True for the first view in the window. Views that cannot be tracked while full are not counted. */
  public synchronized boolean shouldRecord(String ip, String boardId) {
    String key = ip + "|" + boardId;
    return seen.count(key) == 0 && seen.increment(key);
  }

  public synchronized void clear() {
    seen.clear();
  }
}
