package com.b26.backend.insights.persistence;

import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ViewEventRepository extends JpaRepository<ViewEventEntity, Long> {
  long countByBoardId(String boardId);

  long countByBoardIdAndOccurredAtGreaterThanEqual(String boardId, Instant occurredAt);

  @org.springframework.data.jpa.repository.Modifying
  @org.springframework.data.jpa.repository.Query("delete from ViewEventEntity v where v.boardId in :boardIds")
  int deleteByBoardIdIn(@org.springframework.data.repository.query.Param("boardIds") java.util.Collection<String> boardIds);
}
