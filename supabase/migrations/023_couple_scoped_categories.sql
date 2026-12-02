-- ============================================================
-- 023_couple_scoped_categories.sql
-- activity_categories / place_categories 를 전역 공유 → 커플 소유로 전환한다.
--
-- 012 주석의 "전역 기본(couple_id NULL) + 커플 커스텀" 구상 대신, 커플마다 기본 세트를
-- 복제해 각자 소유하는 방식으로 결정했다. 이 파일이 하는 일:
--   1. 컬럼 추가: couple_id(소유), system_key(시스템 식별자), icon_key(아이콘 키)
--   2. 기존 전역 행을 커플마다 복제하고 activities/places.category_id 를 재연결
--   3. 전역 행 삭제 + couple_id NOT NULL 승격 + 유니크/인덱스
--   4. 새 커플 생성 시 기본 세트 자동 생성(couples AFTER INSERT 트리거)
--   5. 다른 커플의 카테고리를 가리키는 category_id 를 DB 에서도 거부(트리거)
--   6. 검증 — 하나라도 어긋나면 전체 롤백
--
-- 멱등: 재실행 안전(컬럼/인덱스/함수/트리거는 if not exists·or replace·drop-create,
--       복제는 "카테고리가 아직 없는 커플"에게만, 전역 행이 없으면 건너뜀).
-- 012·014 를 먼저 실행해야 한다. Supabase SQL Editor 에서 전체를 실행하세요.
--
-- 실행 전 권장 점검(읽기 전용) — 아래 쿼리 결과를 기록해 두면 검증 블록의 기대값과 대조된다:
--   select count(*) as couples from couples;
--   select c.name, count(a.id) as used from activity_categories c
--     left join activities a on a.category_id = c.id group by c.name order by min(c.sort_order);
--   select c.name, count(p.id) as used from place_categories c
--     left join places p on p.category_id = c.id group by c.name order by min(c.sort_order);
--   select count(*) as act_no_cat from activities where category_id is null;
--   select count(*) as plc_no_cat from places where category_id is null;
-- ============================================================

-- ──────────────────────────────────────────────
-- 0. 선행 조건
-- ──────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.tables
                 where table_schema = 'public' and table_name = 'couples') then
    raise exception '012_couples_users_schema.sql 이 먼저 적용되어야 합니다.';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'activities'
               and column_name = 'couple_id' and is_nullable = 'YES') then
    raise exception '014_couple_id_not_null.sql 이 먼저 적용되어야 합니다.';
  end if;
end $$;

-- ──────────────────────────────────────────────
-- 1. 컬럼 추가 (nullable 로 시작 — 아래에서 백필 후 승격)
--    couple_id   : 소유 커플. 커플이 사라지면 카테고리도 의미가 없어 cascade.
--                  (activities/places 는 restrict 라 앱이 먼저 지운다 — accountDeletion.ts)
--    system_key  : 시스템 식별자. 현재 'uncategorized'(미분류) 하나뿐. 이름이 아니라
--                  이 값으로 찾으므로 이후 이름 변경·삭제를 막는 구조의 토대가 된다.
--    icon_key    : lucide 아이콘 키(예: 'Waves'). 화면은 이 값으로 아이콘을 고른다.
--                  기존 icon(이모지) 컬럼은 그대로 둔다.
-- ──────────────────────────────────────────────
alter table activity_categories
  add column if not exists couple_id  uuid references couples (id) on delete cascade,
  add column if not exists system_key text,
  add column if not exists icon_key   text;
alter table place_categories
  add column if not exists couple_id  uuid references couples (id) on delete cascade,
  add column if not exists system_key text,
  add column if not exists icon_key   text;

comment on column activity_categories.couple_id is
  '소유 커플. 023 부터 카테고리는 커플별로 기본 세트를 복제해 각자 소유한다(전역 공유 아님).';
comment on column place_categories.couple_id is
  '소유 커플. 023 부터 카테고리는 커플별로 기본 세트를 복제해 각자 소유한다(전역 공유 아님).';
comment on column activity_categories.system_key is
  '시스템 식별자(NULL=일반). ''uncategorized''=미분류 — 이름이 아닌 이 값으로 찾는다.';
comment on column place_categories.system_key is
  '시스템 식별자(NULL=일반). ''uncategorized''=미분류 — 이름이 아닌 이 값으로 찾는다.';
comment on column activity_categories.icon_key is
  'lucide 아이콘 키. NULL 이면 화면이 카테고리명 매핑 → 기본 Tag 아이콘으로 폴백한다.';
comment on column place_categories.icon_key is
  'lucide 아이콘 키. NULL 이면 화면이 카테고리명 매핑 → 기본 Tag 아이콘으로 폴백한다.';

-- ──────────────────────────────────────────────
-- 2. 기존 전역 행 → 커플별 복제 + category_id 재연결
--    전역 행 = couple_id IS NULL. 이미 전환된 DB(전역 행 0건)에서는 아무것도 하지 않는다.
--    커플이 여럿이든 하나든 같은 로직이다(커플 수만큼 복제).
-- ──────────────────────────────────────────────
do $$
declare
  v_couples        int;
  v_act_global     int;
  v_plc_global     int;
  v_act_cat_before int;
  v_plc_cat_before int;
  v_act_cat_after  int;
  v_plc_cat_after  int;
  v_left           int;
begin
  select count(*) into v_couples    from couples;
  select count(*) into v_act_global from activity_categories where couple_id is null;
  select count(*) into v_plc_global from place_categories    where couple_id is null;
  raise notice '전환 대상 — couples: %, 전역 activity_categories: %, 전역 place_categories: %',
    v_couples, v_act_global, v_plc_global;

  if v_act_global = 0 and v_plc_global = 0 then
    raise notice '전역 카테고리가 없어 복제를 건너뜁니다(이미 전환됨).';
    return;
  end if;

  -- 같은 이름이 전역에 둘 이상이면 이름 기반 재연결이 모호해진다 — 중단.
  if exists (select 1 from activity_categories where couple_id is null
             group by name having count(*) > 1) then
    raise exception '전역 activity_categories 에 이름이 중복된 행이 있습니다. 정리 후 다시 실행하세요.';
  end if;
  if exists (select 1 from place_categories where couple_id is null
             group by name having count(*) > 1) then
    raise exception '전역 place_categories 에 이름이 중복된 행이 있습니다. 정리 후 다시 실행하세요.';
  end if;

  -- 카테고리가 지정된 항목 수(전/후 비교용). 카테고리가 원래 없던 항목은 NULL 그대로 둔다.
  select count(*) into v_act_cat_before from activities where category_id is not null;
  select count(*) into v_plc_cat_before from places     where category_id is not null;

  -- 2-1. 복제: 카테고리가 아직 하나도 없는 커플에게만. icon_key 는 현재 화면 매핑 값으로 채운다.
  insert into activity_categories
    (couple_id, name, icon, color, sort_order, is_default, is_hidden, system_key, icon_key, created_at)
  select c.id, g.name, g.icon, g.color, g.sort_order, g.is_default, g.is_hidden,
         case when g.name = '미분류' then 'uncategorized' end,
         case g.name
           when '레저' then 'Waves'        when '운동' then 'Dumbbell'
           when '쇼핑' then 'ShoppingBag'  when '체험' then 'Puzzle'
           when '오락' then 'Gamepad2'     when '문화' then 'Drama'
           when '축제' then 'PartyPopper'  when '자연' then 'Leaf'
           when '여행' then 'Plane'        when '미분류' then 'Pin'
         end,
         g.created_at
  from couples c
  cross join activity_categories g
  where g.couple_id is null
    and not exists (select 1 from activity_categories x where x.couple_id = c.id);

  insert into place_categories
    (couple_id, name, icon, color, sort_order, is_default, is_hidden, system_key, icon_key, created_at)
  select c.id, g.name, g.icon, g.color, g.sort_order, g.is_default, g.is_hidden,
         case when g.name = '미분류' then 'uncategorized' end,
         case g.name
           when '양식' then 'Utensils'  when '일식' then 'Fish'
           when '한식' then 'Soup'      when '고기' then 'Beef'
           when '중식' then 'CookingPot' when '카페' then 'Coffee'
           when '바'   then 'Martini'   when '아시안' then 'Wheat'
           when '뷔페' then 'ChefHat'   when '브런치' then 'EggFried'
           when '미분류' then 'Pin'
         end,
         g.created_at
  from couples c
  cross join place_categories g
  where g.couple_id is null
    and not exists (select 1 from place_categories x where x.couple_id = c.id);

  -- 2-2. 재연결: 각 항목의 category_id 를 "같은 커플의 같은 이름 카테고리"로 옮긴다.
  update activities a
     set category_id = n.id
    from activity_categories o
    join activity_categories n on n.couple_id is not null and n.name = o.name
   where o.couple_id is null
     and a.category_id = o.id
     and n.couple_id = a.couple_id;

  update places p
     set category_id = n.id
    from place_categories o
    join place_categories n on n.couple_id is not null and n.name = o.name
   where o.couple_id is null
     and p.category_id = o.id
     and n.couple_id = p.couple_id;

  -- 2-3. 전역 행을 아직 가리키는 항목이 있으면 중단(데이터 유실 방지).
  select count(*) into v_left from activities a
   where exists (select 1 from activity_categories g where g.id = a.category_id and g.couple_id is null);
  if v_left > 0 then
    raise exception '재연결되지 않은 activities 가 %건 있습니다(커플이 없는 데이터?).', v_left;
  end if;
  select count(*) into v_left from places p
   where exists (select 1 from place_categories g where g.id = p.category_id and g.couple_id is null);
  if v_left > 0 then
    raise exception '재연결되지 않은 places 가 %건 있습니다(커플이 없는 데이터?).', v_left;
  end if;

  -- 2-4. 카테고리를 잃은 항목이 0건 — 지정된 항목 수가 전/후 같아야 한다.
  select count(*) into v_act_cat_after from activities where category_id is not null;
  select count(*) into v_plc_cat_after from places     where category_id is not null;
  if v_act_cat_after <> v_act_cat_before or v_plc_cat_after <> v_plc_cat_before then
    raise exception '카테고리를 잃은 항목이 있습니다 — activities % → %, places % → %.',
      v_act_cat_before, v_act_cat_after, v_plc_cat_before, v_plc_cat_after;
  end if;

  -- 2-5. 전역 행 삭제(위에서 참조 0건을 확인했다).
  delete from activity_categories where couple_id is null;
  delete from place_categories    where couple_id is null;

  raise notice '전환 완료 — activities 카테고리 지정 % 건, places % 건 유지.',
    v_act_cat_after, v_plc_cat_after;
end $$;

-- ──────────────────────────────────────────────
-- 3. 제약·인덱스
-- ──────────────────────────────────────────────
alter table activity_categories alter column couple_id set not null;
alter table place_categories    alter column couple_id set not null;

create index if not exists activity_categories_couple_idx
  on activity_categories (couple_id, sort_order);
create index if not exists place_categories_couple_idx
  on place_categories (couple_id, sort_order);

-- 같은 커플 안에서 이름 중복 금지, 시스템 식별자는 커플당 1개.
create unique index if not exists activity_categories_couple_name_uq
  on activity_categories (couple_id, name);
create unique index if not exists place_categories_couple_name_uq
  on place_categories (couple_id, name);
create unique index if not exists activity_categories_couple_system_key_uq
  on activity_categories (couple_id, system_key) where system_key is not null;
create unique index if not exists place_categories_couple_system_key_uq
  on place_categories (couple_id, system_key) where system_key is not null;

-- ──────────────────────────────────────────────
-- 4. 새 커플 기본 세트 자동 생성
--    기본 세트 = 023 시점의 전역 세트(이름·순서·이모지·색·아이콘 키 그대로).
--    activity 10종(미분류 포함), place 11종(미분류 포함).
--    가입 코드가 couples 에 INSERT 하기만 하면 트리거가 채운다.
--    on conflict do nothing — 재호출·재실행에 안전.
-- ──────────────────────────────────────────────
create or replace function public.seed_default_categories(p_couple_id uuid)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  insert into activity_categories
    (couple_id, name, icon, color, sort_order, is_default, system_key, icon_key)
  values
    (p_couple_id, '레저',   '🏄',  '#FF6B6B',  1, true, null,            'Waves'),
    (p_couple_id, '운동',   '🏋️', '#3F51B5',  2, true, null,            'Dumbbell'),
    (p_couple_id, '쇼핑',   '🛍️', '#E91E63',  3, true, null,            'ShoppingBag'),
    (p_couple_id, '체험',   '🧩',  '#009688',  4, true, null,            'Puzzle'),
    (p_couple_id, '오락',   '🎮',  '#795548',  5, true, null,            'Gamepad2'),
    (p_couple_id, '문화',   '🎭',  '#9C27B0',  6, true, null,            'Drama'),
    (p_couple_id, '축제',   '🎉',  '#FF9800',  7, true, null,            'PartyPopper'),
    (p_couple_id, '자연',   '🌿',  '#4CAF50',  8, true, null,            'Leaf'),
    (p_couple_id, '여행',   '✈️', '#00BCD4',  9, true, null,            'Plane'),
    (p_couple_id, '미분류', '📌',  '#9E9E9E', 10, true, 'uncategorized', 'Pin')
  on conflict do nothing;

  insert into place_categories
    (couple_id, name, icon, color, sort_order, is_default, system_key, icon_key)
  values
    (p_couple_id, '한식',   '🍲',   '#4CAF50',  1, true, null,            'Soup'),
    (p_couple_id, '고기',   '🥩',   '#BF360C',  2, true, null,            'Beef'),
    (p_couple_id, '일식',   '🍣',   '#E91E63',  3, true, null,            'Fish'),
    (p_couple_id, '중식',   '🥟',   '#FF9800',  4, true, null,            'CookingPot'),
    (p_couple_id, '양식',   '🍝',   '#FF6B6B',  5, true, null,            'Utensils'),
    (p_couple_id, '아시안', '🍜',   '#F9A825',  6, true, null,            'Wheat'),
    (p_couple_id, '뷔페',   '🍽️', '#009688',  7, true, null,            'ChefHat'),
    (p_couple_id, '브런치', '🍳',   '#FFB74D',  8, true, null,            'EggFried'),
    (p_couple_id, '카페',   '☕',   '#795548',  9, true, null,            'Coffee'),
    (p_couple_id, '바',     '🍸',   '#3F51B5', 10, true, null,            'Martini'),
    (p_couple_id, '미분류', '📌',   '#9E9E9E', 11, true, 'uncategorized', 'Pin')
  on conflict do nothing;
end;
$$;

create or replace function public.couples_seed_categories()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

drop trigger if exists couples_seed_categories on couples;
create trigger couples_seed_categories
  after insert on couples
  for each row execute function public.couples_seed_categories();

-- ──────────────────────────────────────────────
-- 5. 항목은 같은 커플의 카테고리만 가리킬 수 있다(API 검증의 DB 쪽 안전망).
--    category_id 가 NULL 이면 통과(카테고리 없음은 허용 — 기존 동작).
-- ──────────────────────────────────────────────
create or replace function public.activities_check_category_couple()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from activity_categories
    where id = new.category_id and couple_id = new.couple_id
  ) then
    raise exception 'activities.category_id 가 다른 커플의 카테고리를 가리킵니다.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.places_check_category_couple()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from place_categories
    where id = new.category_id and couple_id = new.couple_id
  ) then
    raise exception 'places.category_id 가 다른 커플의 카테고리를 가리킵니다.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists activities_check_category_couple on activities;
create trigger activities_check_category_couple
  before insert or update of category_id, couple_id on activities
  for each row execute function public.activities_check_category_couple();

drop trigger if exists places_check_category_couple on places;
create trigger places_check_category_couple
  before insert or update of category_id, couple_id on places
  for each row execute function public.places_check_category_couple();

-- ──────────────────────────────────────────────
-- 6. 검증 — 하나라도 어긋나면 전체 롤백
-- ──────────────────────────────────────────────
do $$
declare
  v_bad int;
begin
  -- 전역(couple_id NULL) 행이 남아 있지 않다(NOT NULL 승격으로도 보장되지만 메시지를 위해).
  select count(*) into v_bad from activity_categories where couple_id is null;
  if v_bad <> 0 then raise exception '검증 실패: couple_id 없는 activity_categories %건.', v_bad; end if;
  select count(*) into v_bad from place_categories where couple_id is null;
  if v_bad <> 0 then raise exception '검증 실패: couple_id 없는 place_categories %건.', v_bad; end if;

  -- 모든 커플이 기본 세트를 가진다: activity 10종·place 11종, 미분류 시스템 식별자 정확히 1개.
  select count(*) into v_bad from couples c
   where (select count(*) from activity_categories x where x.couple_id = c.id) <> 10
      or (select count(*) from place_categories    x where x.couple_id = c.id) <> 11;
  if v_bad <> 0 then
    raise exception '검증 실패: 기본 세트 개수(액티비티 10·다이닝 11)가 맞지 않는 커플 %곳.', v_bad;
  end if;
  select count(*) into v_bad from couples c
   where (select count(*) from activity_categories x
           where x.couple_id = c.id and x.system_key = 'uncategorized' and x.name = '미분류') <> 1
      or (select count(*) from place_categories x
           where x.couple_id = c.id and x.system_key = 'uncategorized' and x.name = '미분류') <> 1;
  if v_bad <> 0 then
    raise exception '검증 실패: 미분류(system_key) 가 정확히 1개가 아닌 커플 %곳.', v_bad;
  end if;

  -- 아이콘 키가 모든 기본 행에 채워졌다.
  select count(*) into v_bad from activity_categories where icon_key is null and is_default;
  if v_bad <> 0 then raise exception '검증 실패: icon_key 없는 기본 activity_categories %건.', v_bad; end if;
  select count(*) into v_bad from place_categories where icon_key is null and is_default;
  if v_bad <> 0 then raise exception '검증 실패: icon_key 없는 기본 place_categories %건.', v_bad; end if;

  -- 어떤 항목도 다른 커플의 카테고리를 가리키지 않는다.
  select count(*) into v_bad from activities a
    join activity_categories c on c.id = a.category_id
   where c.couple_id <> a.couple_id;
  if v_bad <> 0 then raise exception '검증 실패: 타 커플 카테고리를 가리키는 activities %건.', v_bad; end if;
  select count(*) into v_bad from places p
    join place_categories c on c.id = p.category_id
   where c.couple_id <> p.couple_id;
  if v_bad <> 0 then raise exception '검증 실패: 타 커플 카테고리를 가리키는 places %건.', v_bad; end if;

  -- 트리거 존재
  if not exists (select 1 from pg_trigger where tgname = 'couples_seed_categories'
                 and tgrelid = 'public.couples'::regclass) then
    raise exception '검증 실패: couples_seed_categories 트리거가 없습니다.';
  end if;
end $$;
