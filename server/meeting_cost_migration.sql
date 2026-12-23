-- Real meeting cost: projects, team members, and cost and calendar columns.
-- Run once in Supabase Dashboard -> SQL Editor, BEFORE deploying the server
-- version that uses it. Safe to re-run.

CREATE TABLE IF NOT EXISTS projects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  code TEXT,
  lead TEXT,
  description TEXT,
  keywords JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_user_name ON projects(user_id, lower(name));

CREATE TABLE IF NOT EXISTS team_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  email TEXT CHECK (email = lower(email)),
  role TEXT,
  dept TEXT,
  hourly_rate NUMERIC(10,2) CHECK (hourly_rate >= 0),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- A meeting guest is matched to a team member by email, so it must be unique.
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_user_email ON team_members(user_id, email);

-- cost: calculated by the server. rate_details: the rates it used, kept so a
-- later rate change does not rewrite past costs.
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS cost NUMERIC(12,2);
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS rate_details JSONB;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS calendar_event_id TEXT;
-- Who chose the project: 'user', 'keyword', 'history', 'ai', or null.
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS tagged_by TEXT;
-- A calendar event the user removed here: kept, emptied, so sync skips it.
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS excluded BOOLEAN NOT NULL DEFAULT FALSE;
-- One row per calendar event. Meetings without one are not affected.
CREATE UNIQUE INDEX IF NOT EXISTS idx_meetings_user_event ON meetings(user_id, calendar_event_id);
CREATE INDEX IF NOT EXISTS idx_meetings_user_start ON meetings(user_id, start_time);

-- Stops an automatic alert from being created twice.
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS dedupe_key TEXT;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_user_dedupe ON alerts(user_id, dedupe_key);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own projects" ON projects;
CREATE POLICY "Users manage own projects" ON projects
  FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own team members" ON team_members;
CREATE POLICY "Users manage own team members" ON team_members
  FOR ALL USING (auth.uid() = user_id);

-- Project names already used on meetings become projects, so none are lost.
INSERT INTO projects (user_id, name)
SELECT DISTINCT ON (user_id, lower(trim(ai_project))) user_id, trim(ai_project)
FROM meetings WHERE trim(ai_project) <> ''
ON CONFLICT DO NOTHING;
UPDATE meetings SET ai_project = projects.name
FROM projects
WHERE projects.user_id = meetings.user_id
  AND lower(projects.name) = lower(trim(meetings.ai_project))
  AND projects.name <> meetings.ai_project;
