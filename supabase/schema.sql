-- ZanGrade PostgreSQL / Supabase Production Schema
-- Matches PRD §33 (Student Answer Database) & §49 (Privacy / Row-Level Security)

create extension if not exists "pgcrypto";

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_name text not null,
  exam_name text not null,
  semester text not null,
  class text not null,
  lecturer text not null,
  min_score numeric not null default 50,
  max_score numeric not null default 100,
  scoring_mode text not null default 'rubric_conversion',
  strictness text not null default 'balanced',
  scope_instruction text default '',
  grading_policy_version text not null,
  standard_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_number text not null,
  topic text not null,
  question_text text not null,
  answer_key text not null,
  active_for_grading boolean not null default true
);

create table if not exists public.rubrics (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid references public.questions(id) on delete set null,
  criterion text not null,
  weight numeric not null,
  expected_answer text not null
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  student_id text,
  class text not null
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  image_url text not null,
  original_image_url text not null,
  transcription text default '',
  status text not null default 'waiting',
  ai_confidence numeric default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.grading_results (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  raw_score numeric not null,
  ai_score numeric not null,
  final_score numeric not null,
  reason text not null,
  model_name text not null,
  grading_policy_version text not null,
  audit_log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.rubric_scores (
  id uuid primary key default gen_random_uuid(),
  grading_result_id uuid not null references public.grading_results(id) on delete cascade,
  rubric_id uuid references public.rubrics(id) on delete set null,
  score numeric not null,
  evidence_text text not null,
  confidence numeric not null default 0.9
);

-- Row Level Security (PRD §49)
alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.rubrics enable row level security;
alter table public.students enable row level security;
alter table public.submissions enable row level security;
alter table public.grading_results enable row level security;
alter table public.rubric_scores enable row level security;

create policy "Lecturers manage own exams"
  on public.exams for all
  using (auth.uid() = user_id);

create policy "Lecturers manage own questions"
  on public.questions for all
  using (exam_id in (select id from public.exams where user_id = auth.uid()));

create policy "Lecturers manage own rubrics"
  on public.rubrics for all
  using (exam_id in (select id from public.exams where user_id = auth.uid()));

create policy "Lecturers manage own students"
  on public.students for all
  using (auth.uid() = user_id);

create policy "Lecturers manage own submissions"
  on public.submissions for all
  using (exam_id in (select id from public.exams where user_id = auth.uid()));

create policy "Lecturers manage own grading_results"
  on public.grading_results for all
  using (
    submission_id in (
      select s.id from public.submissions s
      join public.exams e on e.id = s.exam_id
      where e.user_id = auth.uid()
    )
  );

create policy "Lecturers manage own rubric_scores"
  on public.rubric_scores for all
  using (
    grading_result_id in (
      select gr.id from public.grading_results gr
      join public.submissions s on s.id = gr.submission_id
      join public.exams e on e.id = s.exam_id
      where e.user_id = auth.uid()
    )
  );
