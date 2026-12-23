/* Which pages are finished and which are still being built.
   One entry per page. status: "live" or "wip".
   badge: "build" (تحت الإنشاء) or "maintenance" (تحت الصيانة).
   To graduate a page: change its status from "wip" to "live". Nothing else. */
window.SB_GATES = {
  badge: {
    build: { ar: "تحت الإنشاء", en: "Under construction" },
    maintenance: { ar: "تحت الصيانة", en: "Under maintenance" }
  },
  pages: {
    "pov.html": { status: "wip", badge: "build", ribbon: false },
    "game.html": { status: "wip", badge: "build" }
  }
};
