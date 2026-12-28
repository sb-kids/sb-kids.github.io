# SB — نسخة أولى (v1)

منصة ترفيهية معرفية تفاعلية: كل حلقة فيلم قصير، وبعدها تجربة رقمية يدخلها الزائر ويستكشفها بنفسه.

## التشغيل

الموقع صفحات ثابتة (HTML + CSS + JS) بدون أي build step.

```bash
cd sb
python3 -m http.server 8000
# افتح http://localhost:8000
```

لازم يفتح من سيرفر (مش بالدبل كليك) عشان الفيديو والخطوط تتحمّل صح. أي سيرفر ملفات ثابتة بيعمل.

## الصفحات

| الملف | الوظيفة |
| --- | --- |
| `index.html` | الرئيسية: هوية SB، الحلقة المميزة، المحاور، دعوة للتجربة، أحدث الحلقات |
| `episodes.html` | مكتبة الحلقات: رقم الحلقة + الغلاف + العنوان + وصف قصير + فلترة بالمحور |
| `episode.html?ep=bennu` | صفحة الحلقة: الفيلم، محطات المهمة، الأرقام، المصادر، زر `Explore the Experience` |
| `experience.html?ep=bennu` | التجربة ثلاثية الأبعاد (6 مراحل) — تقبل `?stage=orbit|ship|arm|collect|capsule|sample` |
| `data/episodes.js` | ملف البيانات: كل الحلقات |
| `assets/css/sb.css` | التصميم كامل (Midnight Navy / Cosmic Black / Cyan / Gold) |
| `assets/js/sb-app.js` | الهيدر والفوتر وبناء البطاقات وصفحة الحلقة |
| `assets/js/sb-experience.js` | مشهد three.js والتجربة |
| `assets/vendor/` | three.js r134 + OrbitControls (محليين، مفيش CDN وقت التشغيل) |
| `assets/fonts/` | Cairo (عربي) + Space Grotesk (لاتيني) |
| `assets/covers/` | أغلفة وصور من NASA (محتوى عام) |
| `assets/videos/bennu.mp4` | فيلم الحلقة الأولى (4:07، عمودي 608×1080) |

## إضافة حلقة جديدة (بدون إعادة بناء)

1. افتح `data/episodes.js`.
2. انسخ كائن حلقة موجود والصقه في آخر القائمة.
3. غيّر: `id`، `number`، `title`، `short`، `categoryLabel`، `cover`، `video`، `poster`، `duration`، `facts`، `timeline`، `sources`، وحوّل `status` لـ `published`.
4. حط الغلاف في `assets/covers/` والفيديو في `assets/videos/`.
5. اعمل refresh. الحلقة تظهر في الرئيسية والمكتبة وصفحتها الخاصة تلقائيًا.

`status: "soon"` معناها بطاقة «قريبًا» في المكتبة بدون صفحة.

قواعد مهمة اتظبطت في v1.1:

- **أي موضوع** بيشتغل بنفس الشكل: مفيش أي حاجة في الصفحات مربوطة بالفضاء. الواجهة المشتركة (الرئيسية، المكتبة، الهيدر، الفوتر) محايدة وبتهتم بالحلقة نفسها بس.
- **المحور (category)** بييجي من `categoryLabel`، فأي محور جديد بيتضاف بمجرد كتابته، وبيظهر كفلتر في المكتبة.
- **من غير غلاف** = الموقع بيعمل غلاف تلقائي برقم الحلقة واسم المحور، مش كارت مكسور.
- **من غير فيديو** = صفحة الحلقة بتقول «الفيديو هيتضاف هنا» بدل ما تطلع زرار مش شغال.
- **التجربة التفاعلية** اختيارية لكل حلقة: لو الحلقة فيها `experience` بيظهر زرار «عِش التجربة»، ولو مفيش الزرار مش بيظهر خالص ومفيش صفحة فاضية.

## المحتوى العلمي

كل رقم ومعلومة في الحلقة والتجربة مبني على صفحات NASA الرسمية، ومصادر الحلقة ظاهرة أسفل صفحتها:

- https://science.nasa.gov/mission/osiris-rex/
- https://science.nasa.gov/solar-system/asteroids/101955-bennu/facts/
- https://www.nasa.gov/missions/osiris-rex/surprising-phosphate-finding-in-nasas-osiris-rex-asteroid-sample/
- صور: NASA Image and Video Library (محتوى عام) — https://images.nasa.gov/

## التجربة ثلاثية الأبعاد — المراحل

1. **استكشاف الكويكب**: شكل «البلبل» مع حافة الاستواء، دوران 4.3 ساعة، قطر ≈490 م.
2. **التحكم في المركبة**: مدار المركبة حوالين الكويكب (تاريخ الإطلاق/الوصول/الرحيل).
3. **ذراع TAGSAM**: فرد وتطبيق الذراع بثلاث مفاصل (سلايدر).
4. **جمع العينة**: محاكاة Touch-And-Go — نزول، لمسة، نفخة نيتروجين، صعود، والنتيجة 121.6 جرام.
5. **عودة الكبسولة**: دخول الغلاف الجوي، مظلة، هبوط في يوتا 24 سبتمبر 2023.
6. **مكونات العينة**: طين/سربنتين، فوسفات، كربون ونيتروجين، كبريتيدات، سكريات، حبيبات ما قبل الشمسية.

المحاكاة تبسيط بصري للهندسة الحقيقية، لكن الأرقام والتسلسل من مصادر NASA. مش لعبة خيال علمي.

## الأدوات المستخدمة

- HTML/CSS/JS يدوي (بدون framework) — أسرع تحميل وأسهل استضافة.
- three.js r134 (UMD) + OrbitControls للـ 3D.
- Python `http.server` للاختبار المحلي، وChrome headless (SwiftShader) لاختبار الصفحات على مقاس ديسكتوب وموبايل وأخذ الصور.
- NASA Science + NASA Image API للمعلومات والصور.

## تصميم صديق للأطفال (v1.1)

- حجم النص 18px على الديسكتوب و17px على الموبايل، وتباين عالي، وكل الأزرار والشرائح بارتفاع 48px على الأقل.
- الهيدر بيفضل ثابت، والتنقل بأسماء واضحة، وفي «رجوع» في صفحة الحلقة والتجربة.
- الشرح الطويل بيتقفل ورا زرار «اقرا أكتر».
- التجربة ثلاثية الأبعاد: أزرار وشرائح كبيرة، وتعليمات قصيرة («اسحب عشان تلف»)، ولوحة بتتقفل على الموبايل.

## سوبر باور الموقع: Zeno (v1.2)

- Zeno هو مساعد الموقع: ولد فضاء أزرق براس كبيرة وعينين واسعة وأذنين مدببة وهوائيين بينوّروا، لابس جاكيت أبيض عليه شعار Sb وبنطلون كحلي وجزمة بيضا. مرسوم vector كامل (مفيش صور خارجية) على ريج واحد بيتحرك كله.
- ثابت في ركن كل صفحة: بيتنفّس، يرمش، يتمايل، يهزّ رجله، ويتفاعل مع الوقوف على الأزرار والسكرول والضغط.
- الجسم كله بيتحرك: مشي، جري، نطة (بتقويس قبل وبعد)، تلويح، احتفال، إشارة، شرح، تفكير — كل واحدة بحركة وزنها.
- تعبيرات الوش بتتبدل: مبسوط، متحمس، مندهش، فضولي، بيفكر، نعسان، فخور.
- الضغط عليه بيفتح نصيحة قصيرة + 3 اختصارات (اقرا أكتر / عِش التجربة / رجعني فوق)، وفيه «اسكت النصايح» و«اقفل المساعد».
- طبقة جو خفيفة: هالات لون بتتحرك ببطء + ضوء بيتبع الماوس على الديسكتوب + رشة نجوم عند الضغط. كلها CSS، مفيش canvas.
- الحجم: 110px على الديسكتوب و80px على الموبايل، وقاعد في الركن بعيد عن أي زرار.
- أي حلقة تقدر تلبّسها لبس وحركات من `character` في `data/episodes.js`: رائد فضاء / عالم / دكتور / مستكشف / مهندس، وحركات: طفو، صاروخ، أكسجين خلص، تقليب فلاسك، تفكير، مخطوط.
- الحلقة اللي ملهاش `character` = Zeno بلبسه العادي. والمتصفح اللي فيه prefers-reduced-motion بيقفل الحركات كلها.
- صفحة `sheet.html` فيها ورقة الشخصية: المقاسات، الوضعيات، التعبيرات، وكل اللبس — للمراجعة بس، مش جزء من التنقل.

## تغيير رسم الشخصية (من غير لمس الحركة)

رسم الشخصية كله في مكان واحد: `RIG` في أول `assets/js/sb-life.js` (صندوق 100×100). الحركة كلها CSS وبتتحرك بمجموعات ثابتة بالكلاس، مش بإحداثيات، فتقدر تبدّل الرسم بنسب جديدة من غير ما تلمس أي keyframe، بشرط تحافظ على الهوكس دي:

| الكلاس | بيمثل |
| --- | --- |
| `.sb-body-g` | الجسم كله (الميل والتقويس) |
| `.sb-g-head` | الراس |
| `.sb-eyes` | العينين (الرمشة) |
| `.sb-spark` | النجمة الذهبية |
| `.sb-arm-l` / `.sb-arm-r` | الكتفين |
| `.sb-fore-l` / `.sb-fore-r` | الكوعين |
| `.sb-leg-l` / `.sb-leg-r` | الوسط |
| `.sb-shin-l` / `.sb-shin-r` | الركب |
| `.sb-wear-<slot>` | مكان فاضي الأوتفيت بيملاه |
| `.sb-shadow` | الظل تحت الشخصية |

والأوتفيت خريطة «اسم السلوت ← SVG»، وأي `.sb-wear-<slot>` في الريج بيتملى أوتوماتيك، فتقدر تزود سلوتات جديدة (كم، جوانتي، جزمة) من غير كود.

## المتبقي (v1.3)

- استضافة: يحتاج قرار بازل (التفاصيل في تقرير الفريق).
- ترجمة إنجليزية كاملة للواجهة (البنية جاهزة: النصوص في ملف البيانات).
- فيديو بجودة أعلى عند الاستضافة (النسخة الحالية مضغوطة عشان تتحمل في الشات).
- حلقات 2 و3 و4 (الطب، التكنولوجيا، التاريخ) + تجاربها.
- شاشة تحميل مخصصة للتجربة على الأجهزة الضعيفة (نسخة 2D بديلة لو WebGL مش متاح).

## Deploys and the browser cache

Run the stamper before every push:

```
python3 build/stamp.py
```

It writes a content-hash version (8 hex characters) into every local asset
reference (`assets/css/sb.css?v=...`, `assets/js/*.js?v=...`, `data/episodes.js?v=...`,
the vendor scripts and the favicon), so each deploy produces new URLs and no
phone can keep running yesterday's CSS. It also writes `build.json`
(`version`, `built`, `commit`) and puts a small checker in each page's `<head>`:

```html
<!-- sb-build:start -->
<meta name="sb-build" content="31474487">
<script>window.SB_BUILD="31474487"; ... fetch("build.json", {cache:"no-store"}) ... </script>
<!-- sb-build:end -->
```

If a visitor's copy of a page is older than `build.json`, that page reloads
itself once with `?v=<new version>` and picks up the new HTML. That is how a
cached phone catches up without being told to clear anything.

To see which build a device is running: view source and read
`<meta name="sb-build">`, or run `window.SB_BUILD` in the console. The live
answer is also at `https://sb-kids.github.io/build.json`.

Images, fonts and the video are deliberately not stamped: they are large, they
keep their filenames, and a query string on the 19 MB film would re-download it
on every deploy. Replace a cover by giving it a new filename.

Pass `--set <name>` to force a version string (a release name, say).

One rule matters more than the rest: **`build.json` and the per-page stamp are
written by the same step, always.** Run the stamper; never hand-edit one of the
two. The checker stores `build.json`'s version but compares it to the page's own
stamp, so once the two disagree they can never agree again and the page reloads
itself forever without ever finishing. That is what happened on 28 Dec 2026:
`build.json` said `20261224e` while seven of the eight pages said `b7e3f0a1`,
and every episode page came up blank or frozen on its placeholder. If the
stamper refuses to run (it stops when the i18n check finds missing keys), fix
the check — do not patch `build.json` by hand.
