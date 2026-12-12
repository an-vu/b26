-- Home, Insights, Settings and Sign In are app pages now; their seeded boards are leftovers.
-- Hide them from visitors and the public board list. Rows, widgets and events are kept.
UPDATE boards SET visibility = 'private'
WHERE id IN ('home', 'insights', 'settings', 'signin')
  AND visibility = 'public'
  -- A main board must stay public.
  AND id NOT IN (SELECT main_board_id FROM user_preferences WHERE main_board_id IS NOT NULL);
