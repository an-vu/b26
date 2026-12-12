package com.b26.backend.common.limit;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Bounded, per-instance hit counter. Each key gets a fixed window starting at its first hit.
 * When full, new keys go untracked rather than evicting keys that are already being limited.
 */
public final class FixedWindowCounter {
  private record Hits(int count, Instant since) {}
  private final Map<String, Hits> hits = new LinkedHashMap<>();
  private final Clock clock;
  private final Duration window;
  private final int capacity;

  public FixedWindowCounter(Clock clock, Duration window, int capacity) {
    if (capacity < 1) throw new IllegalArgumentException("capacity must be positive");
    this.clock = clock;
    this.window = window;
    this.capacity = capacity;
  }

  public synchronized int count(String key) {
    purgeExpired();
    Hits entry = hits.get(key);
    return entry == null ? 0 : entry.count();
  }

  /** Adds one hit. Returns false when the key is new and there is no room left to track it. */
  public synchronized boolean increment(String key) {
    purgeExpired();
    Hits entry = hits.get(key);
    if (entry == null && hits.size() >= capacity) return false;
    // Re-putting an existing key keeps its insertion position, so the map stays ordered by window start.
    hits.put(key, entry == null ? new Hits(1, clock.instant()) : new Hits(entry.count() + 1, entry.since()));
    return true;
  }

  public synchronized void remove(String key) {
    hits.remove(key);
  }

  public synchronized void clear() {
    hits.clear();
  }

  private void purgeExpired() {
    Instant now = clock.instant();
    var iterator = hits.values().iterator();
    while (iterator.hasNext()) {
      if (iterator.next().since().plus(window).isAfter(now)) break;
      iterator.remove();
    }
  }
}
