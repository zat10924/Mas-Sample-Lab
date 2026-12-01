# ملفات الرفع إلى GitHub (21 ملفًا) — ارفعها بنفس المسارات

## جديدة (13)
- src/features/knowledge/: api.ts, ResultCard.tsx, KnowledgeSearch.tsx, KnowledgePage.tsx, ChapterPage.tsx, ExperiencesPage.tsx, ExperienceDetailPage.tsx
- supabase/migrations/: 009_kb_schema.sql, 010_kb_set_approver.sql, 011_kb_import_vol1.sql, 012_kb_import_vol2.sql, 013_kb_import_vol3.sql
- tools/kb_import/: build_kb.py, import_report.md

## معدّلة (8) — تستبدل الموجودة
- src/App.tsx
- src/components/nav.ts
- src/components/AssistantPanel.tsx
- src/components/PhotoCaptureSheet.tsx
- src/features/assistant/AssistantPage.tsx
- src/features/samples/ResultCard.tsx
- supabase/functions/lab-ai/index.ts   (يُنشر أيضًا يدويًا في Supabase Edge Functions)

لا تحتاج تعديل: package.json ولا أي ملف آخر.
ملفات supabase/migrations هنا للتوثيق فقط؛ تشغيلها يتم من SQL Editor (لا يعمل نشر GitHub على قاعدة البيانات).

## تحديث البحث الذكي (تصحيح الأخطاء الإملائية)
- جديد: supabase/migrations/014_kb_fuzzy.sql (شغّله في SQL Editor بعد 009)
- معدّل: src/features/knowledge/api.ts
- معدّل: src/features/knowledge/KnowledgeSearch.tsx

## تحسين الشكل (صفحة المعرفة)
- معدّل: src/features/knowledge/KnowledgePage.tsx

## المظهر الداكن الفاخر (صفحات المعرفة والمساعد فقط)
- معدّل: src/index.css (إضافة في آخر الملف فقط: قسم kb-lux، لا يغيّر أي قاعدة قديمة)
- معدّل: src/features/knowledge/KnowledgePage.tsx, ChapterPage.tsx, ExperiencesPage.tsx
- معدّل: src/features/assistant/AssistantPage.tsx

## بحث التركيبات الذكي والمرتب
- جديد: src/features/recipes/recipeSearch.tsx (تطبيع عربي، تصحيح أخطاء الكتابة، ترتيب حسب الملاءمة، إبراز الكلمات)
- معدّل: src/features/recipes/RecipesPage.tsx (عدّاد النتائج، حالة فارغة تقترح البحث في المعرفة)
لا تغيير في قاعدة البيانات لهذا التحديث.

## المظهر المستقبلي (تحديث كامل للبرنامج)
- معدّل: src/index.css (إضافة في آخر الملف فقط، قسم "طبقة المظهر المستقبلي"). للتراجع: احذف هذا القسم.
