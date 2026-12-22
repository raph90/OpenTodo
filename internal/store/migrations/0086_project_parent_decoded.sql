-- Project dates (#159 review): a date edit looks up a project's sub-projects in
-- every scope by their decoded parent_id, so an escaped id still matches. The
-- index holds one entry per valid project parent_id, keyed by the decoded id,
-- so the lookup seeks instead of parsing every project's parent across the
-- instance. Idempotent, safe to re-run after renumbering.
CREATE INDEX IF NOT EXISTS scope_fields_project_parent_decoded ON scope_fields(json_extract(value, '$'), entity_id)
  WHERE entity = 'project' AND field = 'parent_id' AND json_valid(value);
