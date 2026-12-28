-- Accounts, devices, sessions and device requests (SPEC "Accounts").
CREATE TABLE users (
  id            serial PRIMARY KEY,
  username      text NOT NULL,
  display_name  text NOT NULL DEFAULT '',
  role          text NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  password_hash text NOT NULL,
  must_change   boolean NOT NULL DEFAULT true,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned')),
  ban_reason    text,
  device_limit  int  NOT NULL DEFAULT 2 CHECK (device_limit BETWEEN 0 AND 50), -- not applied to admins
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  CHECK (role <> 'admin' OR status = 'active')                                -- an admin can never be banned
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));

CREATE TABLE devices (
  id         serial PRIMARY KEY,
  user_id    int  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,             -- sha-256 of the browser's device cookie
  label      text NOT NULL DEFAULT '',
  status     text NOT NULL CHECK (status IN ('approved', 'blocked')),
  last_ip    text,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, token_hash)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id  int NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);

CREATE TABLE device_requests (
  id         serial PRIMARY KEY,
  user_id    int  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id  int  NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  reason     text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'refused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE UNIQUE INDEX device_requests_pending_key ON device_requests(device_id) WHERE status = 'pending';

CREATE TABLE auth_events (
  id       bigserial PRIMARY KEY,
  user_id  int REFERENCES users(id) ON DELETE CASCADE,
  username text NOT NULL DEFAULT '',
  kind     text NOT NULL,
  ip       text,
  device   text,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_events_at_idx ON auth_events(at DESC);
CREATE INDEX auth_events_login_idx ON auth_events(lower(username), at) WHERE kind = 'login_failed';
