/* The calendar. Seasonal content is ordinary data tagged `season: "halloween"`
   and filtered through `inSeason`, so no other module ever asks what month it
   is. October is Halloween; the 31st is the eve, when everything runs at full
   strength. `?season=halloween` and `?season=eve` force it on in any month
   for screenshots, `?season=none` forces it off. */

export const HALLOWEEN = "halloween";

export const seasonForDate = d => (d.getMonth() === 9 ? HALLOWEEN : null);
export const isEveDate = d => d.getMonth() === 9 && d.getDate() === 31;

/* -> { season, eve } for a query string and a moment; the query wins */
export function resolveSeason(search, d = new Date()) {
  const forced = new URLSearchParams(search || "").get("season");
  if (forced === "eve") return { season: HALLOWEEN, eve: true };
  if (forced === HALLOWEEN) return { season: HALLOWEEN, eve: isEveDate(d) };
  if (forced !== null) return { season: null, eve: false };
  const season = seasonForDate(d);
  return { season, eve: !!season && isEveDate(d) };
}

/* Read once at load: a tab left open across midnight on Nov 1 keeps its
   pumpkins until the next reload, which is the kinder failure. */
const now = resolveSeason(typeof location === "undefined" ? "" : location.search);
export const season = now.season;
export const halloween = season === HALLOWEEN;
export const eve = now.eve;

/* untagged items are year-round; tagged ones only show in their season */
export const inSeason = (item, s = season) => !item.season || item.season === s;

/* CSS hangs seasonal styling off [data-season] / [data-eve] on whatever root
   it is given, so stylesheets never need their own copy of the rule above */
export function markSeason(el) {
  if (season) el.dataset.season = season;
  if (eve) el.dataset.eve = "";
}
