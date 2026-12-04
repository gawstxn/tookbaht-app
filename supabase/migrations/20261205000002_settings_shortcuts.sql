-- Home shortcuts (2.0.0): the features a user pinned to Home, as a list of ids
-- in profiles.settings.shortcuts. Home shows two rows of four, so the list is
-- capped at 8 here as well as in the app (lib/features.ts MAX_SHORTCUTS); a
-- missing key means "the defaults" and an empty list means "none".
alter table public.profiles add constraint profiles_settings_shortcuts check (
  not settings ? 'shortcuts'
  or (jsonb_typeof(settings->'shortcuts') = 'array' and jsonb_array_length(settings->'shortcuts') <= 8)
);
