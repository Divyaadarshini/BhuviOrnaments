// A product has one main category (`cat`, shown on its card and used for its back link) and can also
// be listed in other categories (`also`, e.g. a bugadi under Bugadi that also shows under Earrings).
export const catsOf = (p) => [p.cat, ...(p.also || []).filter((c) => c && c !== p.cat)]
// Is product `p` listed in category `c`? (case-insensitive, so it also works with /shop/earrings)
export const inCat = (p, c) => catsOf(p).some((x) => x.toLowerCase() === String(c).toLowerCase())
