-- Tell apart the packing of a project from the equipment sent to keep it
-- running.
--
-- The scenario, in the words of the meeting: "ese monitor no es que se va a
-- meter en el proyecto; el monitor va para que tú resuelvas un tema y sigas
-- rodando". Until now the system had no way to say that. Everything sent either
-- entered the project's packing — which then declares equipment the project is
-- not carrying, and which the client sees — or it was never recorded at all,
-- which is what actually happened and is how equipment goes missing.
--
-- A temporary support shipment is still a slip on the same project: it has a
-- number, a responsible, a return date and a trail. What it is not is part of
-- what the project declares it took. One column keeps those two apart.
--
-- Default 'project' because every existing slip is a project packing, and
-- because an unmarked slip must count as part of the project rather than
-- silently escape it.
ALTER TABLE packing_slips ADD COLUMN purpose TEXT NOT NULL DEFAULT 'project';

-- "What is out on temporary support right now, and is it back?" is the one
-- question this column exists to answer.
CREATE INDEX IF NOT EXISTS idx_packing_slips_project_purpose
  ON packing_slips(project_id, purpose, status);
