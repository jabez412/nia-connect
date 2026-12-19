 window.NiaGeo = (function () {
  const COUNTIES = ["Nairobi"];

  const NAIROBI_AREAS = [
    "Adams Arcade","Baba Dogo","Buruburu","CBD / City Centre","Chokaa","Clay City","Dagoretti Corner",
    "Dandora","Donholm","Eastleigh","Embakasi","Fedha","Garden Estate","Gigiri","Githurai 44",
    "Highridge","Hurlingham","Huruma","Imara Daima","Industrial Area","Jamhuri","Jericho","JKIA",
    "Kabiria","Kahawa Sukari","Kahawa West","Kamulu","Kangemi","Karen","Kariobangi North",
    "Kariobangi South","Karura Forest","Kasarani","Kawangware","Kayole","KCA University",
    "Kenyatta / KNH","Kibera / Woodley","Kileleshwa","Kilimani","Kinoo","Kitisuru","Komarock",
    "Kyuna","Lang'ata","Lavington","Loresho","Lucky Summer","Madaraka","Makadara","Maringo",
    "Marurui","Mathare","Mihango","Mirema","Mountain View","Muthaiga","Mwiki","Nairobi West",
    "Ngara","Ngumo","Njiru","Nyari","Nyayo Estate","Pangani","Parklands","Pipeline",
    "Ridgeways","Riruta","Riverside","Rosslyn","Roysambu","Ruai","Ruaraka","Runda",
    "Saika","Satellite","South B","South C","Spring Valley","Strathmore University","Tassia",
    "Tena","Thome","Umoja 1","Umoja 2","University of Nairobi","Upper Hill","USIU-Africa",
    "Utawala","Uthiru","Waithaka","Westlands","Yaya / Argwings Kodhek","Zimmerman"
  ];

  const COUNTY_COORDS = { "Nairobi": [-1.2864, 36.8172] };

  const PLACE_COORDS = {
    "adams arcade":[-1.300,36.779],"baba dogo":[-1.241,36.887],"buruburu":[-1.283,36.878],"cbd":[-1.2864,36.8172],"city centre":[-1.2864,36.8172],
    "chokaa":[-1.263,36.952],"clay city":[-1.219,36.906],"dagoretti corner":[-1.300,36.760],"dandora":[-1.248,36.897],"donholm":[-1.296,36.885],
    "eastleigh":[-1.275,36.849],"embakasi":[-1.308,36.9126],"fedha":[-1.313,36.897],"garden estate":[-1.229,36.866],"gigiri":[-1.234,36.809],
    "githurai 44":[-1.201,36.905],"highridge":[-1.256,36.816],"hurlingham":[-1.294,36.796],"huruma":[-1.258,36.872],"imara daima":[-1.327,36.883],
    "industrial area":[-1.3066,36.8502],"jamhuri":[-1.304,36.768],"jericho":[-1.289,36.873],"jkia":[-1.319,36.927],"kabiria":[-1.291,36.727],
    "kahawa sukari":[-1.195,36.932],"kahawa west":[-1.186,36.901],"kamulu":[-1.286,37.065],"kangemi":[-1.266,36.747],"karen":[-1.321,36.709],
    "kariobangi north":[-1.252,36.880],"kariobangi south":[-1.264,36.883],"karura forest":[-1.242,36.827],"kasarani":[-1.221,36.897],
    "kawangware":[-1.285,36.745],"kayole":[-1.275,36.916],"kca university":[-1.253,36.864],"kenyatta":[-1.301,36.806],"knh":[-1.301,36.806],
    "kibera":[-1.311,36.788],"woodley":[-1.307,36.785],"kileleshwa":[-1.283,36.779],"kilimani":[-1.289,36.786],"kinoo":[-1.254,36.688],
    "kitisuru":[-1.231,36.783],"komarock":[-1.269,36.918],"kyuna":[-1.256,36.775],"lang'ata":[-1.351,36.743],"lavington":[-1.279,36.768],
    "loresho":[-1.249,36.759],"lucky summer":[-1.236,36.893],"madaraka":[-1.309,36.815],"makadara":[-1.296,36.857],"maringo":[-1.291,36.863],
    "marurui":[-1.217,36.869],"mathare":[-1.261,36.859],"mihango":[-1.286,36.968],"mirema":[-1.214,36.889],"mountain view":[-1.262,36.738],
    "muthaiga":[-1.251,36.836],"mwiki":[-1.231,36.915],"nairobi west":[-1.3101,36.8112],"ngara":[-1.273,36.826],"ngumo":[-1.304,36.799],
    "njiru":[-1.262,36.942],"nyari":[-1.228,36.794],"nyayo estate":[-1.320,36.901],"pangani":[-1.267,36.836],"parklands":[-1.262,36.819],
    "pipeline":[-1.322,36.892],"ridgeways":[-1.227,36.848],"riruta":[-1.289,36.734],"riverside":[-1.274,36.802],"rosslyn":[-1.222,36.789],
    "roysambu":[-1.218,36.885],"ruai":[-1.258,37.001],"ruaraka":[-1.245,36.879],"runda":[-1.217,36.816],"saika":[-1.267,36.931],
    "satellite":[-1.296,36.739],"south b":[-1.3095,36.8369],"south c":[-1.318,36.826],"spring valley":[-1.258,36.794],
    "strathmore university":[-1.309,36.812],"tassia":[-1.311,36.894],"tena":[-1.282,36.886],"thome":[-1.225,36.875],
    "umoja 1":[-1.283,36.891],"umoja 2":[-1.280,36.897],"umoja":[-1.282,36.893],"university of nairobi":[-1.280,36.816],
    "upper hill":[-1.297,36.817],"usiu-africa":[-1.218,36.879],"utawala":[-1.2681,36.9793],"uthiru":[-1.256,36.716],
    "waithaka":[-1.294,36.709],"westlands":[-1.267,36.811],"yaya":[-1.293,36.787],"zimmerman":[-1.209,36.891]
  };

  const normalizeGender = v => { const g = String(v||"").trim().toLowerCase(); return (g==="man"||g==="male") ? "male" : "female"; };
  const normalizeCountyName = r => r ? "Nairobi" : "";
  const formatCountyLabel = c => c ? "Nairobi County" : "";
  const formatAuthorLocation = r => { const a = (r.area || r.legacySubcounty || r.subcounty || "").trim(); return a ? `Nairobi County · ${a}` : "Nairobi County"; };
  const getAreasForCounty = () => NAIROBI_AREAS;

  function migrateRecord(rec) {
    if (!rec || typeof rec !== "object") return { record: rec, changed: false };
    let ch = false, cp = { ...rec };
    if (cp.gender) { const ng = normalizeGender(cp.gender); if (ng !== cp.gender) { cp.gender = ng; ch = true; } }
    if (cp.county !== "Nairobi") { cp.county = "Nairobi"; ch = true; }
    if (typeof cp.area !== "string") cp.area = cp.subcounty || "";
    if (!cp.profilePicVisibility) { cp.profilePicVisibility = "request"; ch = true; }
    if (typeof cp.pausedAll !== "boolean") { cp.pausedAll = false; ch = true; }
    if (!cp.whoCanInitiate) { cp.whoCanInitiate = "anyone"; ch = true; }
    if (!cp.notifPrefs) { cp.notifPrefs = { msg:true, likes:true, reqs:true, calls:true, waves:true }; ch = true; }
    if (!cp.privacy) { cp.privacy = { showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false }; ch = true; }
    return { record: cp, changed: ch };
  }

  const WORD_DIGITS = { zero:"0",oh:"0",sifuri:"0",nought:"0",one:"1",moja:"1",two:"2",mbili:"2",three:"3",tatu:"3",four:"4",nne:"4",five:"5",tano:"5",six:"6",sita:"6",seven:"7",saba:"7",eight:"8",nane:"8",nine:"9",tisa:"9" };
  function containsBlockedContactInfo(text) {
    const raw = String(text || "");
    if (/\S+@\S+\.\S+/.test(raw) || /(?:https?:\/\/|www\.|wa\.me|t\.me)/i.test(raw)) return true;
    if (/\b(whatsapp|whatsap|watsap|telegram|snapchat)\b/i.test(raw) && /\d|@/.test(raw)) return true;
    if (/@[a-z0-9_]{3,}/i.test(raw)) return true;
    let norm = raw.replace(/[0-9]\uFE0F?\u20E3/g, m => m[0]);
    norm = norm.replace(/\b(zero|oh|sifuri|nought|one|moja|two|mbili|three|tatu|four|nne|five|tano|six|sita|seven|saba|eight|nane|nine|tisa)\b/gi, w => WORD_DIGITS[w.toLowerCase()] || w);
    norm = norm.replace(/(?<=\d|:|\s)[oO](?=\d|\s|$)|(?<=^|\s|:)[oO](?=7|1|\s*\d)/g, "0").replace(/(?<=\d)[lI]/g, "1");
    const compact = norm.replace(/[\s.\-_,/()]+/g, "");
    return /(?:\+?254|0)[17]\d{6,8}/.test(compact) || /\d{7,13}/.test(compact);
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371, rad = d => d * Math.PI / 180, dLat = rad(lat2-lat1), dLon = rad(lon2-lon1);
    const a = Math.sin(dLat/2)**2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function formatDistanceLabel(km) { if (km === null || km === undefined || isNaN(km)) return ""; const r = Math.round(km); return r < 1 ? "Less than 1 km away" : `${r} km away`; }

  function lookupKnownCoords(county, area) {
    const a = String(area || "").trim().toLowerCase();
    if (a && PLACE_COORDS[a]) return { lat: PLACE_COORDS[a][0], lng: PLACE_COORDS[a][1], label: area };
    for (const k of Object.keys(PLACE_COORDS).sort((x, y) => y.length - x.length)) {
      if (a && a.includes(k)) return { lat: PLACE_COORDS[k][0], lng: PLACE_COORDS[k][1], label: area };
    }
    return { lat: COUNTY_COORDS.Nairobi[0], lng: COUNTY_COORDS.Nairobi[1], label: "Nairobi County" };
  }

  async function geocodeDestination(country, county, area) {
    const q = [area, "Nairobi, Kenya"].filter(Boolean).join(", ");
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ke&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) { const d = await res.json(); if (d && d[0]) return { lat: parseFloat(d[0].lat), lng: parseFloat(d[0].lon), source: "nominatim" }; }
    } catch {}
    const fb = lookupKnownCoords("Nairobi", area);
    return { lat: fb.lat, lng: fb.lng, source: "nairobi_index" };
  }

  async function reverseGeocode(lat, lng) {
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) { const d = await res.json(), addr = (d && d.address) || {}; return { country:"Kenya", county:"Nairobi", area: addr.suburb || addr.neighbourhood || addr.town || addr.city_district || "" }; }
    } catch {}
    let bestArea = "Westlands", bestDist = Infinity;
    for (const [name, [alat, alng]] of Object.entries(PLACE_COORDS)) { const d = haversineKm(lat, lng, alat, alng); if (d < bestDist) { bestDist = d; bestArea = name; } }
    return { country:"Kenya", county:"Nairobi", area: bestArea };
  }

  function resolveMemberCoords(rec) {
    if (rec && rec.discoveryCoords && typeof rec.discoveryCoords.lat === "number") return { lat: rec.discoveryCoords.lat, lng: rec.discoveryCoords.lng, kind: "gps_saved" };
    const fb = lookupKnownCoords("Nairobi", rec && rec.area);
    return { lat: fb.lat, lng: fb.lng, kind: "area_index" };
  }

  return { COUNTIES, getAreasForCounty, normalizeGender, normalizeCountyName, formatCountyLabel, formatAuthorLocation, migrateRecord, containsBlockedContactInfo, haversineKm, formatDistanceLabel, geocodeDestination, reverseGeocode, resolveMemberCoords };
})();
