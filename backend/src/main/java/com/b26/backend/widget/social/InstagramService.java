package com.b26.backend.widget.social;

import jakarta.annotation.PreDestroy;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** Coordinates bounded background refreshes; persistence and provider I/O live separately. */
@Service
public class InstagramService {
  private final InstagramCacheRepository cache;
  private final InstagramProvider provider;
  private final int dailyLimit;
  private final int ownerDailyLimit;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private final Semaphore slots = new Semaphore(8);

  public InstagramService(InstagramCacheRepository cache, InstagramProvider provider,
      @Value("${app.instagram.daily-fetch-limit:20}") int dailyLimit,
      @Value("${app.instagram.owner-daily-fetch-limit:8}") int ownerDailyLimit) {
    this.cache = cache;
    this.provider = provider;
    this.dailyLimit = Math.max(0, dailyLimit);
    this.ownerDailyLimit = Math.max(0, ownerDailyLimit);
  }

  /** @param ownerUserId owner of the board whose widget asked; provider fetches count against them */
  public InstagramProfile get(String username, String ownerUserId) {
    if (!provider.configured()) return InstagramProfile.state("not_configured");
    var cached = cache.find(username);
    if (cached.isPresent() && cached.get().fresh()) return cached.get().profile();
    // Serve the last usable payload while refreshing; only first loads report "loading".
    InstagramProfile stale = cached.map(InstagramCacheRepository.Cached::profile)
        .filter(InstagramCacheRepository::isUsable).orElse(null);
    // An owner past their share must not take the refresh lease, or their widgets could keep
    // postponing the refresh of a profile that other boards show too.
    if (!cache.ownerHasBudget(ownerUserId, ownerDailyLimit)) {
      return stale != null ? stale : InstagramProfile.state("unavailable");
    }
    if (!slots.tryAcquire()) return stale != null ? stale : InstagramProfile.state("unavailable");
    try {
      if (!cache.claimRefresh(username)) {
        slots.release();
        return stale != null ? stale : InstagramProfile.state("loading");
      }
      worker.submit(() -> refresh(username, ownerUserId));
    } catch (RuntimeException error) {
      slots.release();
      throw error;
    }
    return stale != null ? stale : InstagramProfile.state("loading");
  }

  private void refresh(String username, String ownerUserId) {
    InstagramProfile result = InstagramProfile.state("unavailable");
    try {
      // The shared daily budget is split: no single owner can spend all of it.
      if (cache.claimOwnerFetch(ownerUserId, ownerDailyLimit) && cache.claimDailyFetch(dailyLimit)) {
        result = provider.fetch(username);
      }
    } catch (Exception error) {
      if (error instanceof InterruptedException) Thread.currentThread().interrupt();
    } finally {
      try { cache.save(username, result); }
      catch (Exception ignored) { /* Lease expires if persistence fails. Never log credentials or provider bodies. */ }
      slots.release();
    }
  }

  @PreDestroy void close() { worker.shutdownNow(); }
}
