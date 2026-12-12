package com.b26.backend.insights.persistence;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClickEventRepository extends JpaRepository<ClickEventEntity, Long> {
  long countByBoardId(String boardId);

  @Query(
      """
      select c.targetId as targetId, count(c) as clickCount
      from ClickEventEntity c
      where c.boardId = :boardId
      group by c.targetId
      order by count(c) desc, c.targetId asc
      """)
  List<TargetClickCountView> countByTargetForBoard(@Param("boardId") String boardId, Pageable page);

  @org.springframework.data.jpa.repository.Modifying
  @Query("delete from ClickEventEntity c where c.boardId in :boardIds")
  int deleteByBoardIdIn(@Param("boardIds") java.util.Collection<String> boardIds);

  interface TargetClickCountView {
    String getTargetId();

    long getClickCount();
  }
}
