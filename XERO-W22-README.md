# تجربة Xero لفحص الإخلاء في AmberFrame

فك محتويات التحديث في جذر نسخة المشروع المبنية من amberframe-episode-source.zip. الملفات التي تستبدل من تلك النسخة هي package.json وsrc/episode/wwiShotsPart2.tsx وsrc/episode/wwiCast.ts. بقية الملفات إضافات.

## تشغيل المعاينة على ويندوز

من PowerShell داخل مجلد المشروع، مع Node.js وPython:

```powershell
npm ci --legacy-peer-deps
npm run dev
```

افتح الرابط المحلي الذي يظهر، واختر «الحرب العالمية الأولى». تبدأ لقطة W22 عند 03:59.5. راجع بداية الإخلاء ورفع يوسف وحمل النقالة بعيدًا عن سالم. معاينة المشروع تكفي لهذه المراجعة.

## فحص الإطارات وإعادة التدريب محليًا

```powershell
node --import tsx scripts/capture-w22-contact.tsx
py scripts/xero-contact.py inspect scripts/xero-w22-weights.json out/xero-w22/test-contact-6
py scripts/xero-contact.py inspect scripts/xero-w22-weights.json out/xero-w22/test-floating-7
py scripts/xero-contact.py inspect scripts/xero-w22-weights.json out/xero-w22/test-intersecting-8
py scripts/xero-contact.py train out/xero-w22/dataset.json out/xero-w22/weights.json
```

سكربت الالتقاط يخرج 54 قناع PGM من الرسم المتجهي للمشهد في 9 مقاطع قصيرة. كل إطار يعزل جسم يوسف وسطح النقالة، وتحتفظ البكسلات المتداخلة بهوية الاثنين. الإزاحات العمودية في أمثلة الطفو والتداخل مصطنعة ومقصودة للتدريب. عينات الاختبار من توقيت مختلف وإزاحات مختلفة داخل W22، وبالتالي تقيس هالمشهد فقط. ملف الأوزان المرفق نتج من تدريب محلي بدأ بأوزان عشوائية.

النتيجة المتحققة في الاختبار هي تصنيف 3 من 3 عينات صحيحة. الإزاحة المقترحة في وضع الفحص مقاسة بالبكسل في لقطة التشخيص، ويطبقها المستخدم بعد مراجعة المشهد. مكتبتا SVG وXML تستخدمان لتحضير الإطارات. حساب الفجوة والتدريب والتصنيف تتم في Python محليًا دون نموذج جاهز أو خدمة ذكاء خارجية.
