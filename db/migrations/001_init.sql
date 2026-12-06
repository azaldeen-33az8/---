-- 001_init: core schema (see SPEC.md "Database")

CREATE TABLE classes (
  id          serial PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  name_en     text NOT NULL,
  name_ar     text NOT NULL,
  icon        text NOT NULL,
  sort_order  int  NOT NULL DEFAULT 0
);

CREATE TABLE chapters (
  id          serial PRIMARY KEY,
  class_id    int  NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  number      int  NOT NULL CHECK (number > 0),
  slug        text NOT NULL,
  title_en    text NOT NULL,
  title_ar    text NOT NULL,
  summary_en  text NOT NULL DEFAULT '',
  summary_ar  text NOT NULL DEFAULT '',
  blocks      jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, number)
);
CREATE INDEX chapters_class_id_idx ON chapters(class_id);

CREATE TABLE quiz_questions (
  id                  serial PRIMARY KEY,
  chapter_id          int  NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  position            int  NOT NULL,
  type                text NOT NULL CHECK (type IN ('mcq', 'truefalse')),
  prompt_en           text NOT NULL,
  prompt_ar           text NOT NULL,
  options             jsonb NOT NULL,
  correct_index       int  NOT NULL CHECK (correct_index >= 0),
  explanation_en      text NOT NULL DEFAULT '',
  explanation_ar      text NOT NULL DEFAULT '',
  option_explanations jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (chapter_id, position)
);
CREATE INDEX quiz_questions_chapter_id_idx ON quiz_questions(chapter_id);

CREATE TABLE chapter_files (
  id          serial PRIMARY KEY,
  chapter_id  int  NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('pptx', 'pdf_en', 'pdf_ar')),
  path        text NOT NULL,           -- relative to content/, e.g. computer-fundamentals/files/01-x.pptx
  bytes       int  NOT NULL CHECK (bytes >= 0),
  UNIQUE (chapter_id, kind)
);
CREATE INDEX chapter_files_chapter_id_idx ON chapter_files(chapter_id);
