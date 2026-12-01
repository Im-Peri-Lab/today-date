-- ============================================================
-- 022_activity_category_entertainment.sql
-- 활동 카테고리 '오락' 신규 추가(체험 바로 뒤) + 전체 순서 재배치.
-- 오락 = 가볍게 노는 실내 놀거리(방탈출·보드게임·인생네컷·노래방·오락실).
-- 최종 순서: 레저 → 운동 → 쇼핑 → 체험 → 오락 → 문화 → 축제 → 자연 → 여행 → 미분류
-- 기존 activities.category_id 는 건드리지 않는다(재분류는 사용자가 앱에서 직접).
-- name 에 unique 제약이 없어 where not exists 로 멱등 보장. 재실행 안전.
-- Supabase SQL Editor에서 전체를 실행하세요.
-- ============================================================

insert into activity_categories (name, icon, color, sort_order, is_default)
select '오락', '🎮', '#795548', 5, true
where not exists (select 1 from activity_categories where name = '오락');

update activity_categories set sort_order = 1  where name = '레저';
update activity_categories set sort_order = 2  where name = '운동';
update activity_categories set sort_order = 3  where name = '쇼핑';
update activity_categories set sort_order = 4  where name = '체험';
update activity_categories set sort_order = 5  where name = '오락';
update activity_categories set sort_order = 6  where name = '문화';
update activity_categories set sort_order = 7  where name = '축제';
update activity_categories set sort_order = 8  where name = '자연';
update activity_categories set sort_order = 9  where name = '여행';
update activity_categories set sort_order = 10 where name = '미분류';

do $$
declare cnt int;
begin
  select count(*) into cnt from activity_categories where name = '오락';
  if cnt <> 1 then
    raise exception '오락 카테고리가 1건이어야 합니다 (현재 %건).', cnt;
  end if;
  select count(*) into cnt from activity_categories;
  if cnt <> 10 then
    raise exception '최종 activity_categories 개수가 10이 아닙니다 (현재 %건). 상태를 확인하세요.', cnt;
  end if;
end $$;
