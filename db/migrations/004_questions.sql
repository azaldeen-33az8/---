-- "Ask me": private conversations between one student and the admin (SPEC "Ask me").
CREATE TABLE questions (
  id           serial PRIMARY KEY,
  user_id      int  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_slug   text NOT NULL,               -- every question belongs to a lecture
  chapter      int  NOT NULL,
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'rejected')), -- rejected: not about the lectures
  reject_seen  boolean NOT NULL DEFAULT false, -- the student has opened the refusal
  student_seen int  NOT NULL DEFAULT 0,     -- id of the last message each side has opened
  admin_seen   int  NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_user_idx ON questions(user_id, created_at);

CREATE TABLE question_messages (
  id          serial PRIMARY KEY,
  question_id int  NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  from_admin  boolean NOT NULL,
  body        text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX question_messages_question_idx ON question_messages(question_id, id);
