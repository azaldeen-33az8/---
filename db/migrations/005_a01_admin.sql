-- Once, at the owner's request: a01 is the owner's account, so it becomes an admin (it answers the "Ask me" chats).
-- Admins have no device limit and cannot be banned. Does nothing in a database without that account.
WITH u AS (
  UPDATE users SET role = 'admin', status = 'active', ban_reason = NULL
   WHERE lower(username) = 'a01' AND role = 'student' RETURNING id, username
), d AS (
  DELETE FROM devices WHERE status = 'blocked' AND user_id IN (SELECT id FROM u)
)
INSERT INTO auth_events (user_id, username, kind) SELECT id, username, 'unbanned' FROM u;
