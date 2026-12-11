-- TIME MACHINE — initial schema
-- Years are stored as ASTRONOMICAL integers (year 0 = 1 BCE, -43 = 44 BCE), the same representation
-- the app uses, so range arithmetic is plain integer arithmetic. Every dated column has a precision
-- and an "approximate" flag so uncertainty is never silently dropped.

create extension if not exists postgis;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------------------------
create type evidence_class as enum ('documented_fact', 'historical_interpretation', 'speculative_reconstruction');
create type confidence_level as enum ('high', 'medium', 'low');
create type date_precision as enum ('year', 'decade', 'century', 'millennium');
create type location_precision as enum ('verified', 'approximate', 'area', 'representative', 'uncertain');
create type data_provenance as enum ('curated_seed', 'live_external', 'backend', 'mock');
create type place_category as enum (
  'ancient_civilization', 'roman_empire', 'medieval_settlement', 'religious_monument', 'fortification',
  'archaeological_site', 'historical_building', 'battle_or_event', 'trade_route', 'lost_city', 'infrastructure');
create type event_category as enum (
  'political', 'military', 'religious', 'cultural', 'disaster', 'construction', 'founding', 'technological');
create type source_type as enum (
  'primary', 'academic', 'heritageRegister', 'archaeologicalReport', 'museumCollection', 'encyclopedia',
  'structuredData', 'aiGenerated', 'userContributed');
create type source_verification as enum ('unverified', 'verified', 'disputed');
create type image_type as enum (
  'historical_photograph', 'modern_photograph', 'painting', 'engraving', 'historical_map', 'plan', 'ai_reconstruction');
create type phase_kind as enum (
  'founding', 'construction', 'in_use', 'rebuilding', 'conversion', 'damage', 'ruin', 'restoration', 'demolition', 'excavation', 'museum');

-- Half-width of the uncertainty window, mirroring HistoricalDate.toleranceYears in the app.
create or replace function date_tolerance(p date_precision, approx boolean) returns integer
language sql immutable parallel safe as $$
  select greatest(
    case p when 'year' then 0 when 'decade' then 5 when 'century' then 50 when 'millennium' then 500 end,
    case when approx then 25 else 0 end)
$$;

-- array_to_string is only STABLE in general; for text[] the result does not depend on session
-- settings, so this wrapper may be IMMUTABLE and used in a generated column.
create or replace function text_array_join(arr text[]) returns text
language sql immutable parallel safe as $$ select array_to_string(arr, ' ') $$;

-- ---------------------------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------------------------
create table cities (
  id              text primary key,
  name            text not null,
  country         text not null,
  location        geography(point, 4326) not null,
  view_span_m     double precision not null default 3000,
  summary         text not null,
  historical_names jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);

create table historical_periods (
  id          text primary key,
  name        text not null,
  start_year  integer not null,
  start_precision date_precision not null default 'year',
  start_approx boolean not null default false,
  end_year    integer,
  end_precision date_precision,
  end_approx  boolean not null default false,
  region      text not null,
  description text not null,
  check (end_year is null or end_year >= start_year)
);

create table civilizations (
  id          text primary key,
  name        text not null,
  description text not null,
  start_year  integer not null,
  start_precision date_precision not null default 'year',
  start_approx boolean not null default false,
  end_year    integer,
  end_precision date_precision,
  end_approx  boolean not null default false,
  regions     text[] not null default '{}',
  -- Text only. Polygons are intentionally absent until a sourced GIS dataset is imported.
  geographical_extent text not null,
  capital_name text,
  capital     geography(point, 4326),
  evidence    evidence_class not null,
  check (end_year is null or end_year >= start_year)
);

create table political_control (
  id              bigint generated always as identity primary key,
  city_id         text not null references cities(id) on delete cascade,
  polity          text not null,
  civilization_id text references civilizations(id),
  start_year      integer not null,
  start_precision date_precision not null default 'year',
  start_approx    boolean not null default false,
  end_year        integer,
  end_precision   date_precision,
  end_approx      boolean not null default false,
  note            text,
  evidence        evidence_class not null,
  check (end_year is null or end_year >= start_year)
);

create table historical_places (
  id                  text primary key,
  name                text not null,
  alternate_names     text[] not null default '{}',
  description         text not null,           -- "summary" in the app model
  historical_significance text not null,
  architecture        text,
  city_id             text references cities(id) on delete set null,
  category            place_category not null,
  secondary_categories place_category[] not null default '{}',
  location            geography(point, 4326) not null,
  location_precision  location_precision not null,
  start_year          integer not null,
  start_precision     date_precision not null default 'year',
  start_approx        boolean not null default false,
  end_year            integer,
  end_precision       date_precision,
  end_approx          boolean not null default false,
  confidence_level    confidence_level not null,
  evidence            evidence_class not null,
  wikipedia_lang      text,
  wikipedia_title     text,
  wikidata_id         text check (wikidata_id is null or wikidata_id ~ '^Q[0-9]+$'),
  is_lost             boolean not null default false,
  provenance          data_provenance not null,
  tags                text[] not null default '{}',
  search              tsvector generated always as (
                        setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
                        setweight(to_tsvector('simple', text_array_join(alternate_names)), 'A') ||
                        setweight(to_tsvector('english', coalesce(description, '')), 'C')) stored,
  updated_at          timestamptz not null default now(),
  check (end_year is null or end_year >= start_year),
  -- Precise coordinates may only be claimed once verified.
  check (location_precision <> 'verified' or provenance <> 'mock')
);

create table place_phases (
  id          bigint generated always as identity primary key,
  place_id    text not null references historical_places(id) on delete cascade,
  position    integer not null,
  title       text not null,
  kind        phase_kind not null,
  start_year  integer not null,
  start_precision date_precision not null default 'year',
  start_approx boolean not null default false,
  end_year    integer,
  end_precision date_precision,
  end_approx  boolean not null default false,
  summary     text not null,
  evidence    evidence_class not null,
  unique (place_id, position)
);

create table associated_people (
  id        bigint generated always as identity primary key,
  place_id  text not null references historical_places(id) on delete cascade,
  name      text not null,
  role      text not null,
  evidence  evidence_class not null
);

create table historical_events (
  id              text primary key,
  title           text not null,
  description     text not null,
  start_year      integer not null,
  start_precision date_precision not null default 'year',
  start_approx    boolean not null default false,
  end_year        integer,
  end_precision   date_precision,
  end_approx      boolean not null default false,
  city_id         text references cities(id) on delete set null,
  location_id     text references historical_places(id) on delete set null,
  location        geography(point, 4326),
  location_precision location_precision not null default 'area',
  event_category  event_category not null,
  evidence        evidence_class not null,
  confidence_level confidence_level not null,
  provenance      data_provenance not null,
  check (location is not null or location_id is not null),
  check (end_year is null or end_year >= start_year)
);

-- One table for citations of any entity, so every record type cites sources the same way.
create table historical_sources (
  id            uuid primary key default gen_random_uuid(),
  entity_type   text not null check (entity_type in ('place', 'event', 'city', 'civilization', 'image')),
  entity_id     text not null,
  position      integer not null default 0,
  source_name   text not null,
  source_url    text check (source_url is null or source_url ~ '^https?://'),
  source_type   source_type not null,
  licence       text,
  attribution   text,
  published_on  text,
  accessed_on   date,
  verification  source_verification not null default 'unverified',
  confidence    confidence_level,
  -- A source cannot claim to be verified without having been accessed.
  check (verification = 'unverified' or accessed_on is not null)
);

create table historical_images (
  id              uuid primary key default gen_random_uuid(),
  place_id        text references historical_places(id) on delete cascade,
  image_url       text not null,
  thumbnail_url   text,
  image_type      image_type not null,
  historical_year integer,
  historical_year_precision date_precision,
  title           text,
  attribution     text not null,
  licence         text not null,
  licence_url     text,
  source_url      text,
  -- Derived, so an AI reconstruction can never be stored as authentic.
  is_ai_generated boolean generated always as (image_type = 'ai_reconstruction') stored,
  reconstruction_notes text,
  provenance      data_provenance not null,
  created_at      timestamptz not null default now(),
  check (image_type <> 'ai_reconstruction' or reconstruction_notes is not null)
);

create table editorial_collections (
  id        text primary key,
  title     text not null,
  subtitle  text not null,
  theme     text not null
);

create table editorial_collection_items (
  collection_id text not null references editorial_collections(id) on delete cascade,
  position      integer not null,
  item_kind     text not null check (item_kind in ('place', 'event')),
  item_id       text not null,
  note          text,
  primary key (collection_id, position)
);

-- Collections must only reference records that exist.
create or replace function check_collection_item() returns trigger language plpgsql as $$
begin
  if new.item_kind = 'place' and not exists (select 1 from historical_places where id = new.item_id) then
    raise exception 'collection % references missing place %', new.collection_id, new.item_id;
  elsif new.item_kind = 'event' and not exists (select 1 from historical_events where id = new.item_id) then
    raise exception 'collection % references missing event %', new.collection_id, new.item_id;
  end if;
  return new;
end $$;
create trigger editorial_collection_items_fk before insert or update on editorial_collection_items
  for each row execute function check_collection_item();

-- ---------------------------------------------------------------------------------------------
-- User data (owned by Supabase Auth users)
-- ---------------------------------------------------------------------------------------------
create table user_collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null,
  description text,
  created_at  timestamptz not null default now()
);

create table user_collection_items (
  collection_id uuid not null references user_collections(id) on delete cascade,
  place_id      text not null references historical_places(id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (collection_id, place_id)
);

create table user_saved_places (
  user_id   uuid not null references auth.users(id) on delete cascade,
  place_id  text not null references historical_places(id) on delete cascade,
  saved_at  timestamptz not null default now(),
  primary key (user_id, place_id)
);

-- ---------------------------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------------------------
create index historical_places_location_gix on historical_places using gist (location);
create index historical_places_years_idx on historical_places (start_year, end_year);
create index historical_places_city_idx on historical_places (city_id);
create index historical_places_category_idx on historical_places (category);
create index historical_places_search_gin on historical_places using gin (search);
create index historical_places_name_trgm on historical_places using gin (name gin_trgm_ops);
create index historical_events_location_gix on historical_events using gist (location);
create index historical_events_years_idx on historical_events (start_year, end_year);
create index historical_events_city_idx on historical_events (city_id);
create index historical_sources_entity_idx on historical_sources (entity_type, entity_id);
create index place_phases_place_idx on place_phases (place_id);
create index political_control_city_idx on political_control (city_id, start_year);
create index civilizations_years_idx on civilizations (start_year, end_year);
create index historical_images_place_idx on historical_images (place_id);
create index user_collections_user_idx on user_collections (user_id);

-- ---------------------------------------------------------------------------------------------
-- Query functions (called from the app through PostgREST RPC)
-- ---------------------------------------------------------------------------------------------

-- Places within radius_m of a point, optionally restricted to those that may have existed in at_year.
-- "status" is 'present' when existence is certain in that year and 'uncertain' near fuzzy endpoints.
create or replace function places_near(lat double precision, lon double precision, radius_m double precision,
                                       at_year integer default null)
returns table (id text, name text, category place_category, distance_m double precision, status text,
               location_precision location_precision, evidence evidence_class)
language sql stable as $$
  with p as (
    select hp.*, st_distance(hp.location, st_makepoint(lon, lat)::geography) as d
    from historical_places hp
    where st_dwithin(hp.location, st_makepoint(lon, lat)::geography, radius_m)
  )
  select p.id, p.name, p.category, p.d,
         case
           when at_year is null then 'present'
           when at_year >= p.start_year + date_tolerance(p.start_precision, p.start_approx)
            and (p.end_year is null or at_year <= p.end_year - date_tolerance(p.end_precision, p.end_approx)) then 'present'
           else 'uncertain'
         end,
         p.location_precision, p.evidence
  from p
  where at_year is null
     or (at_year >= p.start_year - date_tolerance(p.start_precision, p.start_approx)
         and (p.end_year is null or at_year <= p.end_year + date_tolerance(p.end_precision, p.end_approx)))
  order by p.d
$$;

-- Events within radius_m (own location, or their place's location).
create or replace function events_near(lat double precision, lon double precision, radius_m double precision)
returns table (id text, title text, start_year integer, distance_m double precision, evidence evidence_class)
language sql stable as $$
  select e.id, e.title, e.start_year,
         st_distance(coalesce(e.location, hp.location), st_makepoint(lon, lat)::geography) as d, e.evidence
  from historical_events e
  left join historical_places hp on hp.id = e.location_id
  where st_dwithin(coalesce(e.location, hp.location), st_makepoint(lon, lat)::geography, radius_m)
  order by d
$$;

-- Polities governing a city in a given year.
create or replace function city_control(p_city_id text, at_year integer)
returns setof political_control language sql stable as $$
  select * from political_control
  where city_id = p_city_id and start_year <= at_year and (end_year is null or end_year >= at_year)
  order by start_year
$$;

-- ---------------------------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['cities', 'historical_periods', 'civilizations', 'political_control', 'historical_places',
                           'place_phases', 'associated_people', 'historical_events', 'historical_sources',
                           'historical_images', 'editorial_collections', 'editorial_collection_items']
  loop
    execute format('alter table %I enable row level security', t);
    -- Historical reference data is public to read; writes go through the service role only.
    execute format('create policy %I on %I for select to anon, authenticated using (true)', t || '_public_read', t);
  end loop;
end $$;

alter table user_collections enable row level security;
alter table user_collection_items enable row level security;
alter table user_saved_places enable row level security;

create policy user_collections_owner on user_collections for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_saved_places_owner on user_saved_places for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_collection_items_owner on user_collection_items for all to authenticated
  using (exists (select 1 from user_collections c where c.id = collection_id and c.user_id = auth.uid()))
  with check (exists (select 1 from user_collections c where c.id = collection_id and c.user_id = auth.uid()));
