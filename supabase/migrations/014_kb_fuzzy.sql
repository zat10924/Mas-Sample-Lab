-- =====================================================================
-- 014 — تصحيح الأخطاء الإملائية في البحث (بحث تقريبي محلي)
-- إضافة فقط. لا تعدّل أي دالة أو جدول قديم. يعتمد على 009.
-- يُشغَّل بعد 009 (ويمكن بعد الاستيراد أيضًا).
-- =====================================================================
begin;

create extension if not exists pg_trgm with schema extensions;

-- يقترح تصحيحًا لسؤال المستخدم: يُرجع نفس النص إن لم يلزم تصحيح
create or replace function public.lab_kb_correct(p_query text)
returns text
language plpgsql stable security definer set search_path = public, extensions
as $$
declare
  qn text;
  vocab text[];
  tok text;
  best text;
  hits int;
  out_tokens text[] := '{}';
  changed boolean := false;
begin
  if not coalesce(public.lab_can_read(), false) then raise exception 'غير مسموح'; end if;
  qn := public.lab_kb_norm(p_query);
  if length(qn) < 2 then return p_query; end if;

  -- المفردات المعروفة: كلمات الموسوعة + المصطلحات + أسماء العيوب
  select array_agg(distinct w) into vocab from (
    select regexp_split_to_table(s.search_text, ' ') as w
      from public.lab_kb_chunks s where s.is_current
    union select public.lab_kb_norm(t.ar) from public.lab_kb_terms t where t.ar is not null
    union select public.lab_kb_norm(t.en) from public.lab_kb_terms t where t.en is not null
    union select public.lab_kb_norm(a.alias) from public.lab_kb_defect_aliases a
  ) v
  where length(w) >= 3;

  foreach tok in array string_to_array(qn, ' ') loop
    if tok = '' then continue; end if;
    -- الكلمة موجودة فعلًا؟ نتركها كما هي
    select count(*) into hits from public.lab_kb_chunks c
     where c.is_current and c.search_text like '%' || tok || '%';
    if hits > 0 or length(tok) < 3 or vocab is null then
      out_tokens := out_tokens || tok;
    else
      -- أقرب كلمة معروفة بالتشابه الحرفي (تحمّل الحروف الناقصة والزائدة والمبدّلة)
      select v.w into best
        from unnest(vocab) as v(w)
       where similarity(v.w, tok) >= 0.3
       order by similarity(v.w, tok) desc
       limit 1;
      if best is not null then
        out_tokens := out_tokens || best;
        changed := true;
      else
        out_tokens := out_tokens || tok;
      end if;
    end if;
  end loop;

  if not changed then return p_query; end if;
  return array_to_string(out_tokens, ' ');
end $$;

revoke all on function public.lab_kb_correct(text) from public, anon;
grant execute on function public.lab_kb_correct(text) to authenticated;

commit;
