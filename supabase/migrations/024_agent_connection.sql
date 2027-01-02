-- ============================================================
-- 024_agent_connection.sql
-- 외부 AI 에이전트 연결: 토큰 테이블 + activities/places 보강 정보 컬럼. 추가만 한다.
--
--   1. agent_tokens : 에이전트 API(/api/agent/*) 인증 토큰. 원문은 저장하지 않고 SHA-256 해시만 둔다.
--   2. activities/places 공통 컬럼 : 영업·예약·주차·가격 등 보강 정보, 정보 출처·확인 시각·상태,
--      넣은 사람(created_by), 등록에 쓴 토큰(created_via_token), 멱등 키(idempotency_key).
--   3. 에이전트 등록 가드 트리거 : 동시 요청에서도 멱등 키 중복과 하루 30건 초과를 막는다.
--   4. 검증 — 하나라도 어긋나면 전체 롤백.
--
-- 기존 행은 info_status='none', created_by=NULL 로 남는다(백필 없음).
-- ⚠️ 이 파일을 먼저 적용한 뒤에 앱 코드를 머지한다. 순서가 바뀌면 앱 등록이 실패한다.
-- 멱등: 재실행 안전. 023 을 먼저 실행해야 한다. Supabase SQL Editor 에서 전체를 실행하세요.
-- ============================================================

-- ──────────────────────────────────────────────
-- 0. 선행 조건
-- ──────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'activity_categories'
                   and column_name = 'couple_id') then
    raise exception '023_couple_scoped_categories.sql 이 먼저 적용되어야 합니다.';
  end if;
end $$;

-- ──────────────────────────────────────────────
-- 1. agent_tokens
--    커플·사용자가 사라지면 토큰도 의미가 없어 cascade(앱은 명시적으로 지운다 — accountDeletion.ts).
--    token_hash CHECK 는 실수로 원문이 저장되는 것을 DB 에서 막는다.
-- ──────────────────────────────────────────────
create table if not exists agent_tokens (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references couples (id) on delete cascade,
  user_id       uuid not null references users (id) on delete cascade,
  name          text not null,
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

create index if not exists agent_tokens_couple_idx on agent_tokens (couple_id);

comment on table agent_tokens is
  '외부 AI 에이전트용 API 토큰. 원문은 발급 직후 한 번만 보여 주고 SHA-256 해시만 저장한다(024).';

-- 007·012 와 같은 Service-Role-only 구조 — RLS 활성, 정책 없음.
alter table public.agent_tokens enable row level security;

-- ──────────────────────────────────────────────
-- 2. activities / places 공통 컬럼
-- ──────────────────────────────────────────────
alter table activities
  add column if not exists closed_weekdays        smallint[]
    check (closed_weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  add column if not exists hours_note             text,
  add column if not exists irregular_closure_note text,
  add column if not exists reservation_url        text check (reservation_url ~* '^https?://'),
  add column if not exists reservation_note       text,
  add column if not exists parking_note           text,
  add column if not exists price_note             text,
  add column if not exists ends_on                date,
  add column if not exists info_source_url        text check (info_source_url ~* '^https?://'),
  add column if not exists info_checked_at        timestamptz,
  add column if not exists info_status            text not null default 'none'
    check (info_status in ('none', 'pending', 'verified', 'not_applicable')),
  add column if not exists created_by             uuid references users (id) on delete set null,
  add column if not exists created_via_token      uuid references agent_tokens (id) on delete set null,
  add column if not exists idempotency_key        text;

alter table places
  add column if not exists closed_weekdays        smallint[]
    check (closed_weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  add column if not exists hours_note             text,
  add column if not exists irregular_closure_note text,
  add column if not exists reservation_url        text check (reservation_url ~* '^https?://'),
  add column if not exists reservation_note       text,
  add column if not exists parking_note           text,
  add column if not exists price_note             text,
  add column if not exists ends_on                date,
  add column if not exists info_source_url        text check (info_source_url ~* '^https?://'),
  add column if not exists info_checked_at        timestamptz,
  add column if not exists info_status            text not null default 'none'
    check (info_status in ('none', 'pending', 'verified', 'not_applicable')),
  add column if not exists created_by             uuid references users (id) on delete set null,
  add column if not exists created_via_token      uuid references agent_tokens (id) on delete set null,
  add column if not exists idempotency_key        text;

-- verified 는 출처와 확인 시각이 있어야 한다.
alter table activities drop constraint if exists activities_verified_needs_source;
alter table activities add constraint activities_verified_needs_source
  check (info_status <> 'verified' or (info_source_url is not null and info_checked_at is not null));
alter table places drop constraint if exists places_verified_needs_source;
alter table places add constraint places_verified_needs_source
  check (info_status <> 'verified' or (info_source_url is not null and info_checked_at is not null));

-- 멱등 키는 커플 범위에서 유니크(값이 있을 때만). 링크에는 유니크를 걸지 않는다("복사하기"가 링크도 복사한다).
create unique index if not exists activities_couple_idempotency_uq
  on activities (couple_id, idempotency_key) where idempotency_key is not null;
create unique index if not exists places_couple_idempotency_uq
  on places (couple_id, idempotency_key) where idempotency_key is not null;

-- 토큰별 하루 등록 건수 조회용.
create index if not exists activities_via_token_idx
  on activities (created_via_token, created_at) where created_via_token is not null;
create index if not exists places_via_token_idx
  on places (created_via_token, created_at) where created_via_token is not null;

comment on column activities.closed_weekdays is
  '정기 휴무 요일(0=일 … 6=토). NULL=모름, 빈 배열=정기 휴무 없음(024).';
comment on column places.closed_weekdays is
  '정기 휴무 요일(0=일 … 6=토). NULL=모름, 빈 배열=정기 휴무 없음(024).';
comment on column activities.ends_on is '전시·공연 등의 종료일. 없으면 NULL(024).';
comment on column places.ends_on is '팝업 등의 종료일. 없으면 NULL(024).';
comment on column activities.info_status is
  '보강 정보 상태. none=024 이전 항목, pending=확인 전, verified=출처·시각과 함께 확인됨, not_applicable=해당 없음.';
comment on column places.info_status is
  '보강 정보 상태. none=024 이전 항목, pending=확인 전, verified=출처·시각과 함께 확인됨, not_applicable=해당 없음.';
comment on column activities.created_by is '넣은 사람. 024 이전 항목은 NULL.';
comment on column places.created_by is '넣은 사람. 024 이전 항목은 NULL.';

-- ──────────────────────────────────────────────
-- 3. 에이전트 등록 가드
--    API 도 같은 검사를 먼저 하지만 "조회 후 저장"이라 동시 요청이 사이로 빠질 수 있다.
--    커플 단위 잠금으로 줄을 세운 뒤 두 테이블을 함께 본다(키는 두 테이블을 통틀어 하나).
--    앱 등록(토큰·키 없음)은 첫 줄에서 바로 통과한다.
--    하루 한도 30 은 src/lib/agent/items.ts 의 AGENT_DAILY_LIMIT 와 같은 값이다.
-- ──────────────────────────────────────────────
create or replace function public.agent_insert_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_day_start timestamptz;
  v_count     int;
begin
  if new.created_via_token is null and new.idempotency_key is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.couple_id::text, 24));

  if new.idempotency_key is not null and (
    exists (select 1 from activities
             where couple_id = new.couple_id and idempotency_key = new.idempotency_key)
    or exists (select 1 from places
             where couple_id = new.couple_id and idempotency_key = new.idempotency_key)
  ) then
    raise exception 'idempotency_key_exists' using errcode = '23505';
  end if;

  if new.created_via_token is not null then
    v_day_start := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
    select (select count(*) from activities
             where created_via_token = new.created_via_token and created_at >= v_day_start)
         + (select count(*) from places
             where created_via_token = new.created_via_token and created_at >= v_day_start)
      into v_count;
    if v_count >= 30 then
      raise exception 'agent_daily_limit' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists activities_agent_insert_guard on activities;
create trigger activities_agent_insert_guard
  before insert on activities
  for each row execute function public.agent_insert_guard();

drop trigger if exists places_agent_insert_guard on places;
create trigger places_agent_insert_guard
  before insert on places
  for each row execute function public.agent_insert_guard();

-- ──────────────────────────────────────────────
-- 4. 검증 — 하나라도 어긋나면 전체 롤백
-- ──────────────────────────────────────────────
do $$
declare
  v_count int;
begin
  select count(*) into v_count from information_schema.columns
   where table_schema = 'public' and table_name in ('activities', 'places')
     and column_name in ('closed_weekdays', 'hours_note', 'irregular_closure_note',
       'reservation_url', 'reservation_note', 'parking_note', 'price_note', 'ends_on',
       'info_source_url', 'info_checked_at', 'info_status', 'created_by',
       'created_via_token', 'idempotency_key');
  if v_count <> 28 then
    raise exception '검증 실패: 보강 컬럼이 28개(14 × 2)가 아니라 %개입니다.', v_count;
  end if;

  if not exists (select 1 from pg_class
                 where oid = 'public.agent_tokens'::regclass and relrowsecurity) then
    raise exception '검증 실패: agent_tokens 의 RLS 가 꺼져 있습니다.';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'agent_tokens') then
    raise exception '검증 실패: agent_tokens 에는 정책이 없어야 합니다.';
  end if;

  select count(*) into v_count from pg_constraint
   where conname in ('activities_verified_needs_source', 'places_verified_needs_source');
  if v_count <> 2 then
    raise exception '검증 실패: verified 제약이 없습니다.';
  end if;

  select count(*) into v_count from pg_indexes
   where schemaname = 'public'
     and indexname in ('activities_couple_idempotency_uq', 'places_couple_idempotency_uq');
  if v_count <> 2 then
    raise exception '검증 실패: 멱등 키 유니크 인덱스가 없습니다.';
  end if;

  select count(*) into v_count from pg_trigger
   where tgname in ('activities_agent_insert_guard', 'places_agent_insert_guard');
  if v_count <> 2 then
    raise exception '검증 실패: 에이전트 등록 가드 트리거가 없습니다.';
  end if;

  raise notice '024 검증 통과: agent_tokens(RLS) + 보강 컬럼 14종 × 2 + 등록 가드.';
end $$;

-- API(PostgREST)가 새 컬럼을 바로 알아보게 스키마 캐시를 갱신한다.
notify pgrst, 'reload schema';
