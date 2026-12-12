-- Splits the shared daily Instagram budget so one board owner cannot spend all of it.
CREATE TABLE instagram_owner_fetch_budget (
  fetch_day DATE NOT NULL,
  owner_user_id VARCHAR(255) NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fetch_day, owner_user_id)
);
