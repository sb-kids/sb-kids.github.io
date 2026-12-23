/* SB — episode data.
   To add an episode: copy one object in the list below, change the values,
   drop a cover image into assets/covers/, and reload the site.
   No rebuild, no code changes. Order in the file = order in the library. */

/* ==========================================================================
   شخصية SB جوه كل حلقة (اختياري — character)
   ==========================================================================
   كل حلقة تقدر تلبّس شخصية SB بدلة وتديه حركات خاصة بيها:

     character: {
       outfit: "astronaut",                  // مفتاح البدلة
       moves: ["float", "rocket", "oxygen"], // الحركات اللي بتتكرر
       moveEvery: 9000                        // كل قد إيه يعمل حركة (ملي ثانية) — اختياري
     }

   - من غير character = الشخصية بشكلها العادي وحركاتها العامة. مفيش أي كسر.
   - الأزياء المتاحة دلوقتي: astronaut (بدلة فضاء كاملة + خوذة)، scientist (بالطو + نضارة)،
     doctor (بالطو + سماعة)، explorer (طاقية + شنطة)، engineer (خوذة صفرا + فيست).
   - الحركات المتاحة دلوقتي: float (طفو في الهوا)، rocket (يركب صاروخ ويطير)،
     oxygen (الأكسجين خلص — 2 ثانية كوميديا وبعدها يرجع تمام)، mix (يقلّب في فلاسك)،
     think (بيفكر)، scroll (بيفتح مخطوط).

   إزاي تضيف بدلة جديدة؟ في assets/js/sb-life.js في OUTFITS زوّد عنصر: خرائط «سلوت ← SVG»،
   زي:  scientist2: { torso: '<path d="..." fill="#fff"/>', head: '<circle .../>' }
   والسلوتات المتاحة: behind / torso / head / arm-l / arm-r / fore-l / fore-r /
   leg-l / leg-r / shin-l / shin-r — أي سلوت مش مكتوب بيفضل فاضي.
   وإزاي تضيف حركة؟ في MOVES زوّد عنصر فيه كلاس CSS ومدته، وبعدها اكتب نفس الكلاس في sb.css.

   أمثلة لحلقات مش فضاء (عشان النظام واضح إنه عام):
     حلقة طب وأحياء  →  character: { outfit: "doctor",    moves: ["mix", "think"] }
     حلقة تاريخ      →  character: { outfit: "explorer",  moves: ["scroll"] }
     حلقة هندسة      →  character: { outfit: "engineer",  moves: ["think"] }
   ========================================================================== */

window.SB_DATA = {
  site: {
    name: "SB",
    tagline: "منصة ترفيهية معرفية تفاعلية",
    heroImage: "assets/covers/bennu-global.jpg",
    heroLine: "كل حلقة… عالم تقدر تدخله",
    heroLead:
      "علوم وفضاء، طب وأحياء، تكنولوجيا وهندسة، تاريخ وحضارات. كل فيلم بننشره بيتحوّل لتجربة رقمية تفتحها وتلعبها وتستكشفها بنفسك — مش فيديو بتتفرج عليه وخلاص.",
    pillars: [
      { icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="5.2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-22 12 12)"/></svg>', title: "الفضاء والعلوم", text: "الكواكب والكويكبات وأصل المادة." },
      { icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M7 3c3.5 3 3.5 15 0 18"/><path d="M17 3c-3.5 3-3.5 15 0 18"/><path d="M8.4 8h7.2M8.4 12h7.2M8.4 16h7.2"/></svg>', title: "الطب والأحياء", text: "الجسم البشري والخلايا والحياة." },
      { icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/></svg>', title: "التكنولوجيا والذكاء الاصطناعي", text: "إزاي الآلات بتفكر وتتعلم." },
      { icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="3"/><path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></svg>', title: "الهندسة والاختراعات", text: "من الفكرة للجهاز اللي شغال." },
      { icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 9l9-6 9 6"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/></svg>', title: "التاريخ والحضارات", text: "حكايات منسية وحضارات عظيمة." }
    ],
    credits: [
      { what: "شكل كويكب بينو (موديل 3D)", whatEn: "Bennu asteroid shape (3D model)", who: "NASA 3D Resources", url: "https://github.com/nasa/NASA-3D-Resources", license: "استخدام تعليمي/غير تجاري مع ذكر المصدر", licenseEn: "Educational / non-commercial with credit" },
      { what: "خريطة سطح بينو", whatEn: "Bennu surface mosaic", who: "NASA / USGS Astrogeology / University of Arizona", url: "https://astrogeology.usgs.gov/search/map/bennu_osiris_rex_ocams_global_albedo_mosaic_6_25cm", license: "ملكية عامة (NASA)", licenseEn: "Public domain (NASA)" },
      { what: "صورة الأرض (Blue Marble)", whatEn: "Earth imagery (Blue Marble)", who: "NASA", url: "https://visibleearth.nasa.gov/collection/1484/blue-marble", license: "ملكية عامة (NASA)", licenseEn: "Public domain (NASA)" },
      { what: "موديل مركبة OSIRIS-REx", whatEn: "OSIRIS-REx spacecraft model", who: "ملف من إعداد بازل علي", whoEn: "Model prepared by Basel Ali", url: "https://science.nasa.gov/mission/osiris-rex/", license: "استخدام تعليمي", licenseEn: "Educational use" },
      { what: "محرك الرسم", whatEn: "Rendering engine", who: "three.js", url: "https://threejs.org/", license: "MIT", licenseEn: "MIT" }
    ],
    en: {
      tagline: "Interactive knowledge, played",
      heroLine: "Every episode… a world you can walk into",
      heroLead:
        "Space and science, medicine and biology, technology and engineering, history and civilisations. Every film we publish turns into a digital experience you open, play and explore yourself — not a video you watch and forget.",
      pillars: [
        { title: "Space and science", text: "Planets, asteroids and where matter comes from." },
        { title: "Medicine and biology", text: "The human body, cells and life." },
        { title: "Technology and AI", text: "How machines think and learn." },
        { title: "Engineering and invention", text: "From an idea to a device that works." },
        { title: "History and civilisations", text: "Forgotten stories and great civilisations." }
      ]
    },
    /* the end-of-mission subscribe step. Drop the channel link in `url` and the
       button in the game's last card becomes the subscribe button; while it is
       empty the card offers the episode library instead of a dead link. */
    subscribe: {
      url: "https://www.tiktok.com/@sb23132",
      label: "اشترك في SB على تيك توك",
      labelEn: "Subscribe to SB on TikTok"
    },
    stats: [
      { value: "6", label: "محاور معرفية" },
      { value: "3D", label: "تجارب تفاعلية" },
      { value: "1", label: "حلقة متاحة الآن" }
    ]
  },

  episodes: [
    {
      id: "bennu",
      number: 1,
      status: "published",
      category: "space",
      categoryLabel: "الفضاء",
      title: "بينو — رسالة من فجر النظام الشمسي",
      titleEn: "BENNU",
      short:
        "كويكب بعرض نص كيلومتر، مكوناته أقدم من الأرض نفسها، ورجعت منه ناسا 121.6 جرام من الغبار والحجارة. الحلقة بتحكي الرحلة من أول صورة لحد الكبسولة وهي نازلة في صحراء يوتا.",
      cover: "assets/covers/bennu-game-card.png",
      hero: "assets/covers/bennu-hero.jpg",
      youtube: "https://youtu.be/ADSVoPLCRAY",
      video: "assets/videos/bennu.mp4",
      poster: "assets/covers/bennu-poster.jpg",
      duration: "4:07",
      published: "ديسمبر 2026",
      vertical: true,
      experience: "experience.html?ep=bennu",
      summary:
        "OSIRIS-REx مش مجرد مهمة جمع عينات. دي أول مرة ناسا تلمس كويكب وترجع منه مادة، والنتيجة غيّرت فهمنا لأصل الماء والكربون في مجموعتنا الشمسية.",
      facts: [
        { value: "121.6 جرام", label: "وزن العينة الراجعة (أكبر من المطلوب بالضعف)" },
        { value: "4.5 مليار سنة", label: "عمر مكونات بينو" },
        { value: "نص كيلومتر", label: "عرض بينو عند خط الاستواء" },
        { value: "4.3 ساعة", label: "الدورة الكاملة حول نفسه" }
      ],
      timeline: [
        { date: "8 سبتمبر 2016", title: "الإطلاق", text: "المركبة انطلقت من كيب كانافيرال في رحلة 7 سنوات رايحة وجاية." },
        { date: "3 ديسمبر 2018", title: "الوصول لبينو", text: "أول مدار حول جسم صغير بالحجم ده في تاريخ المهمات." },
        { date: "12 ديسمبر 2019", title: "اختيار موقع العينة", text: "الفريق اختار موقع «Nightingale» في فوهة بعرض 140 متر — والاختيار كان صعب بسبب الصخور الخطرة." },
        { date: "20 أكتوبر 2020", title: "لمسة واحدة (TAG)", text: "المركبة لمست السطح لثواني، وذراع TAGSAM نفخت غاز نيتروجين ورفعت الغبار والحجارة." },
        { date: "10 مايو 2021", title: "الرحيل", text: "المركبة شغّلت محركاتها 7 دقايق كاملة واتجهت للأرض في رحلة سنتين ونص." },
        { date: "24 سبتمبر 2023", title: "الكبسولة تصل", text: "الكبسولة نزلت بمظلة في نطاق يوتا للاختبارات، واستقبلها الفريق بعد ساعات." },
        { date: "فبراير 2024", title: "الوزن النهائي", text: "121.6 جرام — أكبر عينة كويكب ترجع للأرض، وأكتر من ضعف المطلوب." },
        { date: "2024 – 2026", title: "التحاليل", text: "طين مائي، فوسفات، كربون ونيتروجين، سكريات وجزيئات عضوية — كل ده في نفس العينة." }
      ],
      chaptersTitle: "ماذا تشاهد في الحلقة",
      watchFor: [
        "إزاي الكويكب نفسه اتكوّن من بقايا كوكب قديم اتكسر.",
        "ليه الصخور اللي رجعت فيها ماء متحجّر وطين.",
        "إيه اللي الفوسفات قالته عن «عالم محيطي» قديم.",
        "إزاي العينة دي بتوصّلنا لأصل الحياة على الأرض."
      ],
      sources: [
        {
          label: "NASA — OSIRIS-REx mission",
          url: "https://science.nasa.gov/mission/osiris-rex/",
          credit: "NASA",
          note: "الجدول الزمني للمهمة: الإطلاق، الوصول، لمسة TAG، والرجوع.",
          noteEn: "The mission timeline: launch, arrival, the TAG touch, and the return."
        },
        {
          label: "NASA — Bennu facts",
          url: "https://science.nasa.gov/solar-system/asteroids/101955-bennu/facts/",
          credit: "NASA",
          note: "أرقام الكويكب: العرض عند خط الاستواء، الدورة حول نفسه، والعمر.",
          noteEn: "The asteroid's numbers: equatorial width, rotation period and age."
        },
        {
          label: "NASA — Surprising phosphate finding in the Bennu sample",
          url: "https://www.nasa.gov/missions/osiris-rex/surprising-phosphate-finding-in-nasas-osiris-rex-asteroid-sample/",
          credit: "NASA",
          note: "نتيجة الفوسفات وطين الماء والكربون في العينة.",
          noteEn: "The phosphate result and the water-bearing clay and carbon in the sample."
        },
        {
          label: "NASA 3D Resources — Asteroid 101955 Bennu",
          url: "https://github.com/nasa/NASA-3D-Resources",
          credit: "NASA",
          note: "الشكل الحقيقي للكويكب المستخدم في اللعبة.",
          noteEn: "The real asteroid shape used in the game."
        },
        {
          label: "USGS Astrogeology — Bennu global albedo mosaic",
          url: "https://astrogeology.usgs.gov/search/map/bennu_osiris_rex_ocams_global_albedo_mosaic_6_25cm",
          credit: "NASA / USGS / UArizona",
          note: "خريطة السطح الحقيقية اللي بتلبس الشكل في اللعبة.",
          noteEn: "The real surface mosaic mapped onto the shape in the game."
        },
        {
          label: "Nature Astronomy — Abundant ammonia and nitrogen-rich soluble organic matter in samples from asteroid (101955) Bennu",
          url: "https://www.nature.com/articles/s41550-024-02472-9",
          credit: "Nature Astronomy — 29 يناير 2025",
          note: "الورقة الأساسية للمركبات: 33 حمض أميني منهم 14 من الـ20 اللي بتكوّن البروتين والجليسين أكترهم (44 نانومول/جرام)، أمينات، فورمالدهيد، أحماض كربوكسيلية، هيدروكربونات عطرية متعددة الحلقات، حلقات نيتروجينية فيها الخمس قواعد، وأمونيا أعلى من أي نيزك تاني.",
          noteEn: "The main organics paper: 33 amino acids including 14 of the 20 protein ones with glycine most abundant (44 nmol/g), amines, formaldehyde, carboxylic acids, PAHs, N-heterocycles carrying all five nucleobases, and more ammonia than any other meteorite."
        },
        {
          label: "PNAS — Prebiotic organic compounds in samples of asteroid Bennu indicate heterogeneous aqueous alteration",
          url: "https://www.pnas.org/doi/10.1073/pnas.2512461122",
          credit: "PNAS 122 (49) — 24 نوفمبر 2025",
          note: "قارنت أنواع الحصى المختلفة في العينة، ولقت إن توزيع المركبات العضوية مختلف بينهم — يعني التغيير المائي حصل على أكتر من مرحلة.",
          noteEn: "Compared the different particle types in the sample and found the organic distributions differ between them, meaning aqueous alteration happened in more than one stage."
        },
        {
          label: "Nature Geoscience — Bio-essential sugars in samples from asteroid Bennu",
          url: "https://www.nature.com/articles/s41561-025-01838-6",
          credit: "Nature Geoscience — 2 ديسمبر 2025",
          note: "السكريات: ريبوز وجلوكوز وليكسوز وزايلوز وأرابينوز وجالاكتوز. والديوكسي ريبوز (سكر الـDNA) مش موجود — وده اللي بيخلي «RNA الأول» نقطة العينة بتقولها بنفسها.",
          noteEn: "The sugars: ribose, glucose, lyxose, xylose, arabinose and galactose. Deoxyribose, the DNA sugar, is not there, which is what makes the RNA-first point something the sample says on its own."
        },
        {
          label: "Wikimedia Commons — NWA 5930 barred-olivine chondrule (Solar Anamnesis, CC0)",
          url: "https://commons.wikimedia.org/wiki/File:NWA_5930_Meteorite_Thin_Section_Chondrule_-_Image_7.jpg",
          credit: "Solar Anamnesis — CC0",
          note: "شريحة رقيقة حقيقية: كوندرول أوليفين مشبّك، معروضة زي ما هي بدون تعديل.",
          noteEn: "A real thin section: a barred-olivine chondrule, shown unmodified."
        },
        {
          label: "Wikimedia Commons — NWA 2224 whole thin section (Solaranamnesis, CC0)",
          url: "https://commons.wikimedia.org/wiki/File:Northwest_Africa_(NWA)_2224_Meteorite_Thin_Section.jpg",
          credit: "Solaranamnesis — CC0",
          note: "مقطع كامل لكوندرايت كربوني CV3، معروض زي ما هو بدون تعديل.",
          noteEn: "A whole CV3 carbonaceous chondrite section, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Hart CK3 chondrule (North Creaton, CC BY-SA 4.0)",
          url: "https://commons.wikimedia.org/wiki/File:Hart_CK3_Chondrule-5mmFOV-01.jpg",
          credit: "North Creaton، تصوير Keith D. Lemons — CC BY-SA 4.0",
          note: "كوندرول واحد في مجال 5 مم، معروض زي ما هو بدون تعديل.",
          noteEn: "One chondrule in a 5 mm field, shown unmodified."
        },
        {
          label: "Wikimedia Commons — JaH 026 L3.1 in cross-polarised light (Jeff Barton, CC BY 2.0)",
          url: "https://commons.wikimedia.org/wiki/File:JaH_026_type_L3.1_xpolar.jpg",
          credit: "Jeff Barton — CC BY 2.0",
          note: "كوندرايت عادي تحت ضوء مستقطب متقاطع، معروض زي ما هو بدون تعديل.",
          noteEn: "An ordinary chondrite under crossed polarisers, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Glassy chondrule (Bérczi Szaniszló, CC BY-SA 3.0)",
          url: "https://commons.wikimedia.org/wiki/File:Glassy_chondrule.jpg",
          credit: "Bérczi Szaniszló — CC BY-SA 3.0",
          note: "كوندرول زجاجي، معروض زي ما هو بدون تعديل.",
          noteEn: "A glassy chondrule, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Chilean ordinary chondrite L6 under the microscope (Camilacaviedescameron, CC BY-SA 4.0)",
          url: "https://commons.wikimedia.org/wiki/File:Condrito_Ordinario_chileno_bajo_el_microscopio_con_luz_transmitida,_nicoles_cruzados.jpg",
          credit: "Camilacaviedescameron — CC BY-SA 4.0",
          note: "كوندرايت عادي L6 بضوء نافذ ونيكول متقاطع، معروض زي ما هو بدون تعديل.",
          noteEn: "An L6 ordinary chondrite in transmitted light with crossed nicols, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Shock vein with ringwoodite (Ringwoodit, CC BY-SA 4.0)",
          url: "https://commons.wikimedia.org/wiki/File:Schockader_mit_Ringwoodit.jpg",
          credit: "Ringwoodit — CC BY-SA 4.0",
          note: "عرق صدمة فيه رينجوودايت، معروض زي ما هو بدون تعديل.",
          noteEn: "A shock vein carrying ringwoodite, shown unmodified."
        },
        {
          label: "Wikimedia Commons — CV3 carbonaceous chondrule at 5x (Steve Jurvetson, CC BY 2.0)",
          url: "https://commons.wikimedia.org/wiki/File:CV3_Carbonaceous_Chondrule_%E2%80%94_5x_Zoom_(50868372247).jpg",
          credit: "Steve Jurvetson — CC BY 2.0",
          note: "كوندرول كربوني بتكبير 5×، معروض زي ما هو بدون تعديل.",
          noteEn: "A carbonaceous chondrule at 5x zoom, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Chondrules in a meteorite slice under the microscope (Estephend, CC BY 4.0)",
          url: "https://commons.wikimedia.org/wiki/File:Microscopic_photo_of_a_meteorite_slice.jpg",
          credit: "Estephend — CC BY 4.0",
          note: "كوندرولات متزاحمة تحت الميكروسكوب، معروضة زي ما هي بدون تعديل.",
          noteEn: "Packed chondrules under the microscope, shown unmodified."
        },
        {
          label: "Wikimedia Commons — CV3 carbonaceous chondrules (Steve Jurvetson, CC BY 2.0)",
          url: "https://commons.wikimedia.org/wiki/File:CV3_Carbonaceous_Chondrules_(50867554858).jpg",
          credit: "Steve Jurvetson — CC BY 2.0",
          note: "سطح مقطوع فيه كوندرولات، معروض زي ما هو بدون تعديل.",
          noteEn: "A cut surface with chondrules, shown unmodified."
        },
        {
          label: "Wikimedia Commons — Detailed meteorite slice (Ahmad Fairuz, CC BY 4.0)",
          url: "https://commons.wikimedia.org/wiki/File:10499_-_Detailed_Slice.png",
          credit: "Ahmad Fairuz — CC BY 4.0",
          note: "شريحة نيزك كاملة مصوّرة بالعين مش من خلال الميكروسكوب، معروضة زي ما هي بدون تعديل.",
          noteEn: "A whole meteorite slice photographed by eye rather than through a microscope, shown unmodified."
        }
      ],
      en: {
        title: "Bennu — a message from the dawn of the solar system",
        categoryLabel: "Space",
        short:
          "A half-kilometre asteroid whose ingredients are older than Earth itself, and NASA brought back 121.6 grams of its dust and rock. The episode follows the trip from the first image to the capsule landing in the Utah desert.",
        summary:
          "OSIRIS-REx is not just a sample-return mission. It is the first time NASA touched an asteroid and brought material home, and the result changed how we understand the origin of water and carbon in our solar system.",
        duration: "4:07",
        published: "December 2026",
        timelineTitle: "Key moments",
        facts: [
          { value: "121.6 g", label: "mass of the returned sample (more than double the target)" },
          { value: "4.5 billion years", label: "age of Bennu's ingredients" },
          { value: "Half a kilometre", label: "Bennu's width at the equator" },
          { value: "4.3 hours", label: "one full rotation" }
        ],
        timeline: [
          { date: "8 September 2016", title: "Launch", text: "The spacecraft lifted off from Cape Canaveral on a seven-year round trip." },
          { date: "3 December 2018", title: "Arrival at Bennu", text: "The first orbit around a body this small in the history of spaceflight." },
          { date: "12 December 2019", title: "Choosing the sample site", text: "The team picked Nightingale, inside a 140-metre crater, and the choice was hard because of the dangerous boulders." },
          { date: "20 October 2020", title: "One touch (TAG)", text: "The spacecraft touched the surface for seconds while the TAGSAM arm blew nitrogen gas and lifted dust and rock." },
          { date: "10 May 2021", title: "Departure", text: "The engines burned for a full seven minutes and the spacecraft headed home on a two-and-a-half-year trip." },
          { date: "24 September 2023", title: "The capsule lands", text: "The capsule came down by parachute in the Utah Test and Training Range and the team recovered it hours later." },
          { date: "February 2024", title: "The final mass", text: "121.6 grams — the largest asteroid sample ever returned, more than twice the requirement." },
          { date: "2024 – 2026", title: "Analysis", text: "Water-bearing clay, phosphate, carbon and nitrogen, sugars and organic molecules — all in the same sample." }
        ],
        watchFor: [
          "How the asteroid itself formed from the remains of a broken older world.",
          "Why the returned rocks carry fossil water and clay.",
          "What the phosphate said about an ancient watery world.",
          "How this sample connects to the origin of life on Earth."
        ],
        game: {
          title: "Mission Bennu",
          target: "Bennu",
          objective: "Launch on time, clear your path through space, and come back with a sample from Bennu",
          zeno: {
            hello: "I'm Zeno. First, the countdown: tap Launch at the right moment.",
            window: "Now! Tap Launch",
            launchPerfect: "Perfect launch! That gives us enough fuel for the trip.",
            launchEarly: "A bit early… the engines lagged and we lost fuel.",
            launchLate: "Late! The window closed and we burned fuel.",
            flight: "Now it is a long way to Bennu. Watch the debris and use the laser.",
            arrive: "We're at Bennu. Line the ship up on Nightingale and lower the arm.",
            grab: "You have the sample! Raise the arm to stow it.",
            stow: "Stowed! This sample holds water-bearing clay, phosphate and carbon.",
            enemy: "An alien ship is coming at you! Hit it before it hits you.",
            enemyHit: "You hit it, but it is still flying.",
            kill: "You took it down. That one was coming for us.",
            falseStart: "Too early! The lights were still on. That attempt is gone.",
            launchMiss: "No reaction. Watch the lights and try again."
          }
        }
      },
      character: {
        outfit: "astronaut",
        moves: ["float", "rocket", "oxygen"],
        moveEvery: 9000
      },
      game: {
        target: "بينو",
        site: "Nightingale",
        objective: "انطلق في الوقت المناسب، افتح طريقك في الفضا، وارجع بعينة من بينو",
        zeno: {
          hello: "أنا زينو. أول حاجة: تلات أنوار واحدة ورا التانية — دوس أول ما النور يطفي.",
          window: "دلوقتي! دوس انطلاق",
          launchPerfect: "إطلاق مثالي! كده معانا وقود كفاية للرحلة.",
          launchEarly: "إطلاق كويس. الوقود كفاية، وتقدر تبقى أسرع من كده.",
          launchLate: "اتأخرت شوية… المحركات حرقت وقود زيادة.",
          flight: "الطريق لبينو طويل. اضرب الحطام قبل ما يوصلك.",
          hitRock: "جسم صغير — بقايا من أول تكوّن المجموعة الشمسية.",
          hitSat: "قمر صناعي. الحطام المداري بيلف الأرض بسرعة ~7.8 كم/ث.",
          arrive: "وصلنا بينو. ظبّط المركبة على Nightingale ونزّل الذراع.",
          grab: "العينة في إيدك! ارفع الذراع عشان نخزّنها.",
          throwLine: "رميتها! المادة دي عمرها 4.5 مليار سنة.",
          stow: "اتخزنت! العينة فيها طين مائي وفوسفات وكربون.",
          enemy: "مركبة غريبة جاية عليك! اضربها قبل ما تضربك.",
          enemyHit: "ضربتها! بس لسه فيها.",
          kill: "أسقطتها! المركبة دي كانت جاية تضربنا.",
          falseStart: "بدري! لسه النور ما طفاش. المحاولة دي راحت.",
          launchMiss: "مفيش رد. ركّز على النور وجرّب تاني."
        },
        facts: [
          "بينو كويكب عرضه نص كيلومتر، ودورته حول نفسه 4.3 ساعة.",
          "العينة اللي رجعت من بينو وزنها 121.6 جرام.",
          "موقع Nightingale فوهة بعرض 140 متر على سطح بينو.",
          "ذراع TAGSAM نفخت نيتروجين عشان ترفع الغبار والحصى.",
          "بينو جسم rubble-pile: صخور متجمعة بجاذبية ضعيفة جدًا."
        ]
      }
    },
    {
      id: "free-choice",
      number: 2,
      status: "published",
      category: "mind",
      categoryLabel: "العقل والقرار",
      overline: "SB ORIGINALS",
      title: "هل أنت حر فعلاً؟",
      titleEn: "THE ILLUSION OF FREE CHOICE",
      short:
        "حلقة عن الحرية: هل القرار اللي بتاخده كل يوم هو قرارك فعلاً، ولا حاجة تانية بتختاره بدالك؟",
      cover: "assets/covers/ep02-poster-v9.png",
      hero: "assets/covers/ep02-wide.png",
      video: "assets/video/sb-originals-ep02.mp4",
      poster: "assets/covers/ep02-poster-v9.png",
      duration: "2:17",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/hw54v_kDnSI",
      tiktok: "",
      experience: "pov.html",
      experienceNote: ""
    },
    {
      id: "antikythera",
      number: 3,
      status: "published",
      category: "history",
      categoryLabel: "التاريخ والحضارات",
      title: "جهاز أنتيثيرا — أقدم حاسوب في التاريخ!",
      short: "",
      cover: "assets/covers/ep03.jpg",
      duration: "",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/5x-xM1G3URg",
      tiktok: "https://www.tiktok.com/@sb23132/video/7722205969115008308",
      experience: "",
      experienceNote: "لعبة أنتيثيرا لسه بتتبني."
    },
    {
      id: "ep04",
      number: 4,
      status: "published",
      category: "space",
      categoryLabel: "الفضاء",
      title: "٤ رواد هيختفوا ٤٠ دقيقة ورا القمر.. ومحدش عرف حصل فيهم إيه",
      titleEn: "ARTEMIS II — 40 MINUTES BEHIND THE MOON",
      short: "",
      cover: "assets/covers/ep04.png",
      duration: "",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/Osxc_8CVeOQ",
      tiktok: "https://www.tiktok.com/@sb23132/video/7722407939809578260",
      experience: "",
      experienceNote: "التجربة التفاعلية لسه بتتبني."
    },
    {
      id: "ep05",
      number: 5,
      status: "published",
      category: "science",
      categoryLabel: "العلوم",
      title: "خندق ماريانا.. ١١ كيلومتر تحت وفيه حاجات عايشة مستحيل تصدقها",
      short: "",
      cover: "assets/covers/ep05.png",
      duration: "",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/TMJmbqbaF5Y",
      tiktok: "https://www.tiktok.com/@sb23132/video/7722408257280642325",
      experience: "",
      experienceNote: "التجربة التفاعلية لسه بتتبني."
    },
    {
      id: "ep06",
      number: 6,
      status: "published",
      category: "science",
      categoryLabel: "العلوم",
      title: "برق بيطلع من جوّه البركان.. ومفيش عاصفة خالص",
      short: "",
      cover: "assets/covers/ep06.png",
      duration: "",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/K8DQFDDzUqg",
      tiktok: "https://www.tiktok.com/@sb23132/video/7722408651750690100",
      experience: "",
      experienceNote: "التجربة التفاعلية لسه بتتبني."
    },
    {
      id: "ep07",
      number: 7,
      status: "published",
      category: "science",
      categoryLabel: "العلوم",
      title: "٣ كيلومتر تحت رجليك.. نار بتشغّل الكهربا",
      short: "",
      cover: "assets/covers/ep07.png",
      duration: "",
      published: "ديسمبر 2026",
      vertical: true,
      youtube: "https://youtu.be/5tInUMcUW_A",
      tiktok: "https://www.tiktok.com/@sb23132/video/7722404901992631558",
      experience: "",
      experienceNote: "التجربة التفاعلية لسه بتتبني."
    }
  ]
};
