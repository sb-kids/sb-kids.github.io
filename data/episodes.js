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
      cover: "assets/covers/bennu-global.jpg",
      hero: "assets/covers/bennu-hero.jpg",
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
        { label: "NASA — OSIRIS-REx mission", url: "https://science.nasa.gov/mission/osiris-rex/" },
        { label: "NASA — Bennu facts", url: "https://science.nasa.gov/solar-system/asteroids/101955-bennu/facts/" },
        { label: "NASA — Surprising phosphate finding in the Bennu sample", url: "https://www.nasa.gov/missions/osiris-rex/surprising-phosphate-finding-in-nasas-osiris-rex-asteroid-sample/" }
      ],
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
          hello: "أنا زينو. أول حاجة عد تنازلي: دوس انطلاق في الوقت المناسب.",
          window: "دلوقتي! دوس انطلاق",
          launchPerfect: "إطلاق مثالي! كده معانا وقود كفاية للرحلة.",
          launchEarly: "بدري شوية… المحركات اتأخرت وخسرنا وقود.",
          launchLate: "فاتت النافذة، طلعنا بس بوقود أقل.",
          flight: "الطريق لبينو طويل. اضرب الحطام قبل ما يوصلك.",
          hitRock: "جسم صغير — بقايا من أول تكوّن المجموعة الشمسية.",
          hitSat: "قمر صناعي. الحطام المداري بيلف الأرض بسرعة ~7.8 كم/ث.",
          arrive: "وصلنا بينو. ظبّط المركبة على Nightingale ونزّل الذراع.",
          grab: "العينة في إيدك! ارفع الذراع عشان نخزّنها.",
          throwLine: "رميتها! المادة دي عمرها 4.5 مليار سنة.",
          stow: "اتخزنت! العينة فيها طين مائي وفوسفات وكربون."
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
      id: "next-medicine",
      number: 2,
      status: "soon",
      category: "medicine",
      categoryLabel: "الطب والأحياء",
      title: "الحلقة القادمة",
      short: "قيد الإنتاج. نفس الفكرة: فيلم قصير، وبعده تجربة تفاعلية تفتحها بنفسك.",
      cover: "assets/covers/soon-02.svg?v=97ca010d",
      duration: "—",
      published: "قريبًا"
    },
    {
      id: "next-tech",
      number: 3,
      status: "soon",
      category: "tech",
      categoryLabel: "التكنولوجيا والذكاء الاصطناعي",
      title: "الحلقة القادمة",
      short: "قيد الإنتاج. نفس الفكرة: فيلم قصير، وبعده تجربة تفاعلية تفتحها بنفسك.",
      cover: "assets/covers/soon-03.svg?v=97ca010d",
      duration: "—",
      published: "قريبًا"
    },
    {
      id: "next-history",
      number: 4,
      status: "soon",
      category: "history",
      categoryLabel: "التاريخ والحضارات",
      title: "الحلقة القادمة",
      short: "قيد الإنتاج. نفس الفكرة: فيلم قصير، وبعده تجربة تفاعلية تفتحها بنفسك.",
      cover: "assets/covers/soon-04.svg?v=97ca010d",
      duration: "—",
      published: "قريبًا"
    }
  ]
};
