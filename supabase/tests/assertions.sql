-- Assertions run after migration + seed. Any failure raises and stops psql (ON_ERROR_STOP).
\set ON_ERROR_STOP on
grant select on all tables in schema public to anon, authenticated;
grant select, insert, update, delete on user_saved_places, user_collections, user_collection_items to authenticated;

do $$
declare n int; s text; d double precision;
begin
  -- Counts match the bundled dataset.
  select count(*) into n from historical_places; assert n = 56, format('places: %s', n);
  select count(*) into n from historical_events; assert n = 32, format('events: %s', n);
  select count(*) into n from cities; assert n = 4, format('cities: %s', n);
  select count(*) into n from historical_places hp
    where not exists (select 1 from historical_sources s where s.entity_type = 'place' and s.entity_id = hp.id);
  assert n = 0, 'every place has a source';

  -- BCE years are astronomical: 44 BCE = -43.
  select start_year into n from historical_events where id = 'ev-rome-44bce';
  assert n = -43, format('44 BCE stored as %s', n);

  -- Spatial: Grossmünster lies within 500 m of the Zurich 1519 event; Rome's events do not.
  select count(*) into n from events_near(47.3700, 8.5440, 500) where id = 'ev-zurich-1519';
  assert n = 1, 'events_near finds the Zwingli event';
  select count(*) into n from events_near(47.3700, 8.5440, 500) where id like 'ev-rome-%';
  assert n = 0, 'events_near excludes Rome';

  -- Temporal: Bahnhofstrasse (1864) absent in 1500, present in 1900; Grossmünster (c. 1100) uncertain in 1090.
  select count(*) into n from places_near(47.3707, 8.5394, 800, 1500) where id = 'zurich-bahnhofstrasse';
  assert n = 0, 'Bahnhofstrasse not in 1500';
  select count(*) into n from places_near(47.3707, 8.5394, 800, 1900) where id = 'zurich-bahnhofstrasse';
  assert n = 1, 'Bahnhofstrasse in 1900';
  select status into s from places_near(47.3700, 8.5440, 100, 1090) where id = 'zurich-grossmuenster';
  assert s = 'uncertain', format('Grossmünster 1090 status %s', s);
  select status into s from places_near(47.3700, 8.5440, 100, 1300) where id = 'zurich-grossmuenster';
  assert s = 'present', format('Grossmünster 1300 status %s', s);

  -- Distance sanity: Colosseum to Roman Forum is roughly 600–700 m.
  select st_distance(a.location, b.location) into d from historical_places a, historical_places b
    where a.id = 'rome-colosseum' and b.id = 'rome-forum';
  assert d between 550 and 750, format('Colosseum–Forum %s m', d);

  -- Political control.
  select polity into s from city_control('istanbul', 1230);
  assert s = 'Latin Empire', format('Istanbul 1230: %s', s);

  -- Integrity guards.
  begin
    insert into historical_images (image_url, image_type, attribution, licence, provenance)
      values ('https://example.org/x.png', 'ai_reconstruction', 'gen', 'n/a', 'mock');
    raise exception 'AI image without reconstruction notes was accepted';
  exception when check_violation then null; end;
  insert into historical_images (image_url, image_type, attribution, licence, provenance, reconstruction_notes)
    values ('https://example.org/y.png', 'ai_reconstruction', 'gen', 'n/a', 'mock', 'evidence: ...');
  select count(*) into n from historical_images where is_ai_generated; assert n = 1, 'AI flag derived';
  delete from historical_images;
  begin
    insert into historical_sources (entity_type, entity_id, source_name, source_type, verification)
      values ('place', 'rome-colosseum', 'x', 'academic', 'verified');
    raise exception 'verified source without access date was accepted';
  exception when check_violation then null; end;
  begin
    insert into editorial_collection_items values ('col-lost', 999, 'place', 'no-such-place', null);
    raise exception 'dangling collection item was accepted';
  exception when raise_exception then
    if sqlerrm not like '%references missing place%' then raise; end if;
  end;

  -- Full-text search.
  select count(*) into n from historical_places where search @@ plainto_tsquery('simple', 'hagia');
  assert n >= 2, 'search finds Hagia Sophia and Hagia Irene';
end $$;

-- RLS: users only see their own saved places.
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into user_saved_places (user_id, place_id) values
  ('00000000-0000-0000-0000-00000000000a', 'rome-pantheon'), ('00000000-0000-0000-0000-00000000000b', 'sofia-boyana');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ declare n int; begin
  select count(*) into n from user_saved_places; assert n = 1, format('RLS leak: user A sees %s rows', n);
  begin
    insert into user_saved_places values ('00000000-0000-0000-0000-00000000000b', 'rome-colosseum', now());
    raise exception 'RLS allowed writing another user''s row';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$ declare n int; begin
  select count(*) into n from historical_places; assert n = 56, 'anon can read reference data';
  select count(*) into n from user_saved_places; assert n = 0, 'anon cannot read user data';
end $$;
reset role;
select 'ALL POSTGIS ASSERTIONS PASSED' as result;
