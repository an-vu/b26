package com.b26.backend;

import java.sql.DriverManager;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Uses a disposable schema only; never cleans or migrates the connection's default schema. */
class PostgresMigrationIntegrationTest {
  @Test
  void freshInstallAndUpgradePreserveUserData() throws Exception {
    verifyMigrations(false);
  }

  @Test
  void existingVersionedHistoryUpgradesWithoutChecksumChanges() throws Exception {
    verifyMigrations(true);
  }

  @Test
  void retiredSystemBoardStaysPublicWhileItIsAMainBoard() throws Exception {
    String url = System.getenv("POSTGRES_TEST_URL");
    String user = System.getenv().getOrDefault("POSTGRES_TEST_USER", "postgres");
    String password = System.getenv().getOrDefault("POSTGRES_TEST_PASSWORD", "postgres");
    String schema = "b26_test_" + UUID.randomUUID().toString().replace("-", "");
    try (var connection = DriverManager.getConnection(url, user, password);
         var statement = connection.createStatement()) {
      try {
        Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
            .target("42").load().migrate();
        statement.execute("set search_path to " + schema);
        statement.executeUpdate("update user_preferences set main_board_id = 'settings' where user_id = 'anvu'");
        Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema).load().migrate();
        try (var rows = statement.executeQuery("select id, visibility from boards "
            + "where id in ('home', 'insights', 'settings', 'signin') order by id")) {
          var expected = java.util.Map.of("home", "private", "insights", "private", "settings", "public", "signin", "private");
          int count = 0;
          while (rows.next()) { assertEquals(expected.get(rows.getString(1)), rows.getString(2), rows.getString(1)); count++; }
          assertEquals(expected.size(), count);
        }
      } finally {
        statement.execute("drop schema if exists " + schema + " cascade");
      }
    }
  }

  private void verifyMigrations(boolean historical) throws Exception {
    String url = System.getenv("POSTGRES_TEST_URL");
    String user = System.getenv().getOrDefault("POSTGRES_TEST_USER", "postgres");
    String password = System.getenv().getOrDefault("POSTGRES_TEST_PASSWORD", "postgres");
    String schema = "b26_test_" + UUID.randomUUID().toString().replace("-", "");
    try (var connection = DriverManager.getConnection(url, user, password);
         var statement = connection.createStatement()) {
      try {
        if (historical) {
          // Model a deployed database: historical V migrations and pre-existing demo boards.
          var directory = java.nio.file.Files.createTempDirectory("b26-versioned-migrations-");
          try {
            var resources = new org.springframework.core.io.support.PathMatchingResourcePatternResolver()
                .getResources("classpath:db/migration/V*.sql");
            for (var resource : resources) {
              try (var input = resource.getInputStream()) {
                java.nio.file.Files.copy(input, directory.resolve(resource.getFilename()));
              }
            }
            Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
                .locations("filesystem:" + directory).target("5").load().migrate();
            statement.execute("set search_path to " + schema);
            statement.executeUpdate("insert into boards (id, board_name, board_url, name, headline) "
                + "values ('default', 'Default', 'default', 'Original', 'Hello'), "
                + "('home', 'Home', 'home', 'Home', 'Welcome')");
            Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
                .locations("filesystem:" + directory).target("21").load().migrate();
          } finally {
            try (var files = java.nio.file.Files.list(directory)) {
              for (var file : files.toList()) java.nio.file.Files.delete(file);
            }
            java.nio.file.Files.delete(directory);
          }
        } else {
          Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
              .target("21").load().migrate();
        }
        statement.execute("set search_path to " + schema);
        statement.executeUpdate("update boards set name = 'Preserved title' where id = 'default'");
        statement.executeUpdate("insert into cards (id, label, href, board_id, position) values ('archive-test', 'Saved link', 'https://example.com', 'default', 99)");
        statement.executeUpdate("insert into click_events (board_id, card_id, occurred_at, source_ip) values ('default', 'archive-test', now(), '127.0.0.1')");
        Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
            .target("36").load().migrate();
        statement.executeUpdate("insert into system_settings "
            + "(id, global_homepage_board_id, global_insights_board_id, global_settings_board_id, global_signin_board_id) "
            + "values (1, 'home', 'insights', 'settings', 'signin')");
        // V42 renames theme family ids; seed every legacy id before it runs.
        Flyway.configure().dataSource(url, user, password).schemas(schema).defaultSchema(schema)
            .target("41").load().migrate();
        statement.executeUpdate("insert into boards (id, board_name, board_url, name, headline, owner_user_id, appearance_theme_family) values "
            + "('theme-aero', 'Aero', 'theme-aero', 'Aero', 'A', 'anvu', 'frutiger-aero'), "
            + "('theme-omakase', 'Omakase', 'theme-omakase', 'Omakase', 'O', 'anvu', 'omahakase'), "
            + "('theme-valencia', 'Valencia', 'theme-valencia', 'Valencia', 'V', 'anvu', 'lofi'), "
            + "('theme-aqua', 'Aqua', 'theme-aqua', 'Aqua', 'Q', 'anvu', 'aqua'), "
            + "('theme-kiwi', 'Kiwi', 'theme-kiwi', 'Kiwi', 'K', 'anvu', 'kiwi')");
        statement.executeUpdate("update user_preferences set home_theme_family = 'lofi' where user_id = 'anvu'");
        Flyway flyway = Flyway.configure().dataSource(url, user, password)
            .schemas(schema).defaultSchema(schema).load();
        flyway.migrate();
        flyway.validate();
        assertEquals(0, flyway.migrate().migrationsExecuted);
        try (var rows = statement.executeQuery("select id, appearance_theme_family from boards where id like 'theme-%' order by id")) {
          var expected = java.util.Map.of("theme-aero", "aero", "theme-omakase", "omakase",
              "theme-valencia", "valencia", "theme-aqua", "aqua", "theme-kiwi", "kiwi");
          int count = 0;
          while (rows.next()) { assertEquals(expected.get(rows.getString(1)), rows.getString(2), rows.getString(1)); count++; }
          assertEquals(expected.size(), count);
        }
        try (var rows = statement.executeQuery("select home_theme_family from user_preferences where user_id = 'anvu'")) {
          rows.next(); assertEquals("valencia", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select count(*) from boards where appearance_theme_family in ('default', 'frutiger-aero', 'omahakase', 'lofi')")) {
          rows.next(); assertEquals(0, rows.getInt(1));
        }
        statement.executeUpdate("insert into boards (id, board_name, board_url, name, headline, owner_user_id) "
            + "values ('theme-new', 'New', 'theme-new', 'New', 'N', 'anvu')");
        try (var rows = statement.executeQuery("select appearance_theme_family from boards where id = 'theme-new'")) {
          rows.next(); assertEquals("berry", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select column_default from information_schema.columns "
            + "where table_schema = current_schema() and table_name = 'user_preferences' and column_name = 'home_theme_family'")) {
          rows.next(); org.junit.jupiter.api.Assertions.assertTrue(rows.getString(1).startsWith("'berry'"), rows.getString(1));
        }
        try (var rows = statement.executeQuery("select label from legacy_cards where id = 'archive-test'")) {
          rows.next(); assertEquals("Saved link", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select target_id from click_events where target_id = 'card:archive-test'")) {
          rows.next(); assertEquals("card:archive-test", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select count(*) from pg_constraint where contype = 'f' and conrelid in ('legacy_cards'::regclass, 'legacy_system_settings'::regclass)")) {
          rows.next(); assertEquals(0, rows.getInt(1));
        }
        try (var rows = statement.executeQuery("select home_radius_step, home_spacing_step from user_preferences where user_id = 'anvu'")) {
          rows.next();
          assertEquals(2, rows.getInt(1));
          assertEquals(2, rows.getInt(2));
        }
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("update user_preferences set home_spacing_step = 0 where user_id = 'anvu'"));
        try (var rows = statement.executeQuery("select name from boards where id = 'default'")) {
          rows.next();
          assertEquals("Preserved title", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select appearance_theme, appearance_radius_step, appearance_background_color, appearance_pattern, appearance_theme_family, appearance_pattern_intensity from boards where id = 'default'")) {
          rows.next();
          assertEquals("light", rows.getString(1));
          assertEquals(2, rows.getInt(2));
          assertEquals("#ffffff", rows.getString(3));
          assertEquals("none", rows.getString(4));
          assertEquals("berry", rows.getString(5));
          assertEquals("light", rows.getString(6));
        }
        statement.executeUpdate("update boards set appearance_theme = 'dark', appearance_radius_step = 3, appearance_background_color = '#e6f0ff', appearance_pattern = 'grid' where id = 'default'");
        try (var rows = statement.executeQuery("select appearance_theme, appearance_pattern from boards where id = 'default'")) {
          rows.next();
          assertEquals("dark", rows.getString(1));
          assertEquals("grid", rows.getString(2));
        }
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("update boards set appearance_radius_step = 6 where id = 'default'"));
        statement.executeUpdate("update boards set appearance_radius_step = 5 where id = 'default'");
        statement.executeUpdate("update user_preferences set home_radius_step = 5 where user_id = 'anvu'");
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("update user_preferences set home_radius_step = 6 where user_id = 'anvu'"));
        statement.executeUpdate("update boards set appearance_theme_family = 'aero' where id = 'default'");
        // V40: appearance vocabularies are validated by the API, so new values need no migration.
        statement.executeUpdate("update boards set appearance_theme_family = 'future-theme' where id = 'default'");
        statement.executeUpdate("update user_preferences set home_pattern = 'future-pattern' where user_id = 'anvu'");
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("update boards set appearance_background_color = 'url(x)' where id = 'default'"));
        statement.executeUpdate("update boards set appearance_theme_family = 'aqua' where id = 'default'");
        try (var rows = statement.executeQuery("select appearance_theme_family from boards where id = 'default'")) {
          rows.next();
          assertEquals("aqua", rows.getString(1));
        }
        statement.executeUpdate("update boards set appearance_pattern = 'rainfall' where id = 'default'");
        try (var rows = statement.executeQuery("select appearance_pattern from boards where id = 'default'")) {
          rows.next();
          assertEquals("rainfall", rows.getString(1));
        }
        for (String pattern : new String[]{"stars", "snow", "sakura", "wave", "lava", "bokeh"}) {
          statement.executeUpdate("update user_preferences set home_pattern = '" + pattern + "' where user_id = 'anvu'");
          statement.executeUpdate("update boards set appearance_pattern = '" + pattern + "', appearance_pattern_intensity = 'heavy' where id = 'default'");
        }
        statement.executeUpdate("update boards set appearance_theme_family = 'kiwi' where id = 'default'");
        try (var rows = statement.executeQuery("select appearance_theme_family from boards where id = 'default'")) {
          rows.next();
          assertEquals("kiwi", rows.getString(1));
        }
        statement.executeUpdate("update boards set appearance_theme_family = 'valencia' where id = 'default'");
        statement.executeUpdate("update user_preferences set home_theme_family = 'valencia'");
        try (var rows = statement.executeQuery("select appearance_theme_family from boards where id = 'default'")) {
          rows.next(); assertEquals("valencia", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select home_theme_family from user_preferences")) {
          rows.next(); assertEquals("valencia", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select visibility from boards where id = 'default'")) {
          rows.next(); assertEquals("public", rows.getString(1));
        }
        // V44: stored visitor addresses are erased and no longer required.
        try (var rows = statement.executeQuery("select count(*), count(source_ip) from click_events")) {
          rows.next(); assertEquals(1, rows.getInt(1)); assertEquals(0, rows.getInt(2));
        }
        statement.executeUpdate("insert into view_events (board_id, occurred_at, source, device_type) values ('default', now(), 'direct', 'desktop')");
        // V45: per-owner Instagram budget.
        statement.executeUpdate("insert into instagram_owner_fetch_budget (fetch_day, owner_user_id, requests) values (current_date, 'anvu', 1)");
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("insert into instagram_owner_fetch_budget (fetch_day, owner_user_id, requests) values (current_date, 'anvu', 1)"));
        // V43: the retired system boards leave the public list; ordinary boards keep their visibility.
        try (var rows = statement.executeQuery("select count(*) from boards "
            + "where id in ('home', 'insights', 'settings', 'signin') and visibility = 'private'")) {
          rows.next(); assertEquals(4, rows.getInt(1));
        }
        try (var rows = statement.executeQuery("select count(*) from boards where id like 'theme-%' and visibility = 'public'")) {
          rows.next(); assertEquals(6, rows.getInt(1));
        }
        statement.executeUpdate("update boards set visibility = 'private' where id = 'default'");
        org.junit.jupiter.api.Assertions.assertThrows(java.sql.SQLException.class,
            () -> statement.executeUpdate("update boards set visibility = 'unknown' where id = 'default'"));
        try (var rows = statement.executeQuery("select global_homepage_board_id from legacy_system_settings where id = 1")) {
          rows.next(); assertEquals("home", rows.getString(1));
        }
        statement.executeUpdate("insert into widgets (board_id, type, title, layout, config_json, enabled, sort_order) "
            + "values ('default', 'link', 'Json', 'span-1', '{\"url\":\"https://example.com\"}', true, 0)");
        try (var rows = statement.executeQuery("select config_json ->> 'url' from widgets where title = 'Json'")) {
          rows.next(); assertEquals("https://example.com", rows.getString(1));
        }
        try (var rows = statement.executeQuery("select count(*) from user_preferences p join boards b on b.id = p.main_board_id")) {
          rows.next();
          assertEquals(1, rows.getInt(1));
        }
      } finally {
        statement.execute("drop schema if exists " + schema + " cascade");
      }
    }
  }
}
