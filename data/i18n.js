/* SB — site strings in both languages.
   Add a key here once and both languages have it; a page reads it with
   data-i18n="key" or SB_LANG.t("key"). Episode content lives in episodes.js
   with its own `en` block, not here. */
window.SB_I18N = {
  ar: {
    dir: "rtl",
    nav: { home: "الرئيسية", episodes: "الحلقات", about: "عن SB", experiences: "التجارب" },
    cta: "عِش التجربة",
    menu: "القائمة",
    switch: "English",
    brand: "معرفة، تتلعب",
    footer: { title: "SB — منصة ترفيهية معرفية", rights: "كل الحقوق محفوظة" },
    game: {
      stage1: "الإطلاق", stage2: "الرحلة", stage3: "الاقتراب", stage4: "النتيجة",
      fuel: "وقود", hull: "هيكل", progress: "مسار", arm: "ذراع",
      launch: "انطلاق", laser: "ليزر", grab: "اسحب", release: "ارمي",
      up: "فوق", down: "تحت", left: "شمال", right: "يمين",
      armUp: "ذراع ↑", armDown: "ذراع ↓",
      score: "النقاط", retry: "جرّب تاني", back: "ارجع للحلقة",
      loading: "بنجهّز المركبة…", loadingNote: "موديلات NASA للكويكب والمركبة بتتحمّل",
      rotate: "لف الموبايل بالعرض", rotateNote: "اللعبة معمولة بالعرض عشان الزراير تبقى تحت إيديك",
      hint: "دوس «انطلاق» لما المؤشر يدخل المنطقة الخضرا"
    }
  },
  en: {
    dir: "ltr",
    nav: { home: "Home", episodes: "Episodes", about: "About SB", experiences: "Experiences" },
    cta: "Play it",
    menu: "Menu",
    switch: "العربية",
    brand: "Knowledge, played",
    footer: { title: "SB — a knowledge playground", rights: "All rights reserved" },
    game: {
      stage1: "Launch", stage2: "Flight", stage3: "Approach", stage4: "Result",
      fuel: "Fuel", hull: "Hull", progress: "Range", arm: "Arm",
      launch: "Launch", laser: "Laser", grab: "Grab", release: "Release",
      up: "Up", down: "Down", left: "Left", right: "Right",
      armUp: "Arm ↑", armDown: "Arm ↓",
      score: "Score", retry: "Try again", back: "Back to episode",
      loading: "Preparing the spacecraft…", loadingNote: "Loading NASA's asteroid and spacecraft models",
      rotate: "Turn the phone sideways", rotateNote: "The game is built in landscape so the controls sit under your thumbs",
      hint: "Tap Launch when the marker enters the green zone"
    }
  }
};
