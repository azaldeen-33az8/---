-- Details each student fills in once, right after the first login (SPEC "Accounts").
ALTER TABLE users
  ADD COLUMN phone        text    NOT NULL DEFAULT '',
  ADD COLUMN study_group  text    NOT NULL DEFAULT '',
  ADD COLUMN profile_done boolean NOT NULL DEFAULT false;

-- The first class list was numbered by group: a01 is in group A. Kept here, because students can change their username.
UPDATE users SET study_group = upper(left(username, 1)) WHERE role = 'student' AND username ~ '^[a-i][0-9]{2}$';
