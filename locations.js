
window.NiaGeo = (function () {
  const COUNTIES = [
    "Baringo","Bomet","Bungoma","Busia","Elgeyo-Marakwet","Embu","Garissa","Homa Bay","Isiolo","Kajiado",
    "Kakamega","Kericho","Kiambu","Kilifi","Kirinyaga","Kisii","Kisumu","Kitui","Kwale","Laikipia","Lamu",
    "Machakos","Makueni","Mandera","Marsabit","Meru","Migori","Mombasa","Murang'a","Nairobi","Nakuru",
    "Nandi","Narok","Nyamira","Nyandarua","Nyeri","Samburu","Siaya","Taita-Taveta","Tana River",
    "Tharaka-Nithi","Trans Nzoia","Turkana","Uasin Gishu","Vihiga","Wajir","West Pokot"
  ];

  const COUNTY_AREAS = {
    "Nairobi":["Westlands","Kilimani","Karen","Kasarani","Lang'ata","South B","South C","Kileleshwa","Lavington","Roysambu","Embakasi","Donholm","Ngara","Parklands","Eastleigh","Umoja","Buruburu"],
    "Mombasa":["Nyali","Bamburi","Likoni","Kizingo","Tudor","Shanzu","Changamwe","Mikindani","Old Town","Mtwapa Bridge"],
    "Kisumu":["Milimani","Mamboleo","Kondele","Nyalenda","Lolwe","Maseno University","Kisumu Central","Tom Mboya","Polyview"],
    "Nakuru":["Milimani","Section 58","Shabab","Free Area","Lanet","London","Naivasha","Gilgil","Molo"],
    "Kiambu":["Juja","Ruiru","Thika Town","Kahawa Wendani","Kahawa Sukari","Kikuyu","Limuru","Kiambu Town","Githurai"],
    "Uasin Gishu":["Eldoret Town","Elgon View","Langas","Kapsoya","Annex","Huruma","Pioneer","Kimumu"],
    "Migori":["Migori Town","Rongo","Rongo University","Awendo","Uriri","Kehancha","Isebania"],
    "Kisii":["Kisii Town","Nyanchwa","Daraja Mbili","Suneka","Ogembo"],
    "Kakamega":["Kakamega Town","Lurambi","Milimani","Mumias","Shinyalu"],
    "Kilifi":["Kilifi Town","Malindi","Watamu","Mtwapa","Mariakani"],
    "Machakos":["Machakos Town","Athi River","Syokimau","Mlolongo","Kangundo"],
    "Kajiado":["Ngong","Ongata Rongai","Kitengela","Kiserian","Isinya"],
    "Nyeri":["Nyeri Town","King'ong'o","Karatina","Othaya"],
    "Meru":["Meru Town","Makutano","Nkubu","Maua"],
    "Bungoma":["Bungoma Town","Webuye","Kimilili"],
    "Homa Bay":["Homa Bay Town","Mbita","Kendu Bay","Oyugis"],
    "Siaya":["Siaya Town","Bondo","Ugunja"],
    "Kericho":["Kericho Town","Litein","Kapkatet"],
    "Embu":["Embu Town","Runyenjes","Siakago"],
    "Laikipia":["Nanyuki","Nyahururu","Rumuruti"],
    "Narok":["Narok Town","Kilgoris"],
    "Kwale":["Diani","Ukunda","Kwale Town","Msambweni"],
    "Trans Nzoia":["Kitale","Kiminini"],
    "Nandi":["Kapsabet","Nandi Hills"],
    "Murang'a":["Murang'a Town","Kenol","Kangari"],
    "Kirinyaga":["Kerugoya","Sagana","Kagio"]
  };

  const COUNTY_COORDS = {
    "Baringo":[0.4667,35.9667],"Bomet":[-0.7813,35.3416],"Bungoma":[0.5635,34.5606],"Busia":[0.4608,34.1115],
    "Elgeyo-Marakwet":[0.6703,35.5083],"Embu":[-0.5311,37.4506],"Garissa":[-0.4536,39.6401],"Homa Bay":[-0.5273,34.4571],
    "Isiolo":[0.3546,37.5822],"Kajiado":[-1.8524,36.7768],"Kakamega":[0.2827,34.7519],"Kericho":[-0.3677,35.2831],
    "Kiambu":[-1.1714,36.8356],"Kilifi":[-3.6305,39.8499],"Kirinyaga":[-0.4989,37.2803],"Kisii":[-0.6817,34.7667],
    "Kisumu":[-0.0917,34.768],"Kitui":[-1.367,38.0106],"Kwale":[-4.1737,39.4521],"Laikipia":[0.0167,37.0667],
    "Lamu":[-2.2717,40.902],"Machakos":[-1.5177,37.2634],"Makueni":[-1.8041,37.6203],"Mandera":[3.9366,41.867],
    "Marsabit":[2.3284,37.9899],"Meru":[0.0463,37.6559],"Migori":[-1.0634,34.4731],"Mombasa":[-4.0435,39.6682],
    "Murang'a":[-0.721,37.1526],"Nairobi":[-1.2921,36.8219],"Nakuru":[-0.3031,36.08],"Nandi":[0.2039,35.0987],
    "Narok":[-1.0833,35.8667],"Nyamira":[-0.5633,34.9358],"Nyandarua":[-0.2706,36.3792],"Nyeri":[-0.4167,36.95],
    "Samburu":[1.0969,36.698],"Siaya":[0.0612,34.2881],"Taita-Taveta":[-3.3961,38.5561],"Tana River":[-1.5,40.0333],
    "Tharaka-Nithi":[-0.3333,37.65],"Trans Nzoia":[1.0157,35.0062],"Turkana":[3.1167,35.6],"Uasin Gishu":[0.5143,35.2698],
    "Vihiga":[0.0768,34.7228],"Wajir":[1.7471,40.0573],"West Pokot":[1.2389,35.1119]
  };

  /* Expanded offline hub coordinates across all major Kenyan towns & estates */
  const PLACE_COORDS = {
    "rongo university":[-0.822,34.602],"rongo":[-0.758,34.599],"awendo":[-0.901,34.535],"migori town":[-1.063,34.473],"uriri":[-0.946,34.502],"kehancha":[-1.185,34.621],
    "maseno university":[-0.005,34.603],"kisumu central":[-0.0917,34.768],"milimani":[-0.103,34.756],"kondele":[-0.078,34.776],"mamboleo":[-0.048,34.788],
    "westlands":[-1.267,36.811],"kilimani":[-1.289,36.786],"kasarani":[-1.221,36.897],"lang'ata":[-1.366,36.743],"karen":[-1.321,36.709],"south b":[-1.311,36.835],"south c":[-1.318,36.826],"roysambu":[-1.218,36.885],"embakasi":[-1.317,36.912],
    "kahawa wendani":[-1.196,36.925],"juja":[-1.102,37.014],"thika town":[-1.033,37.069],"ruiru":[-1.148,36.961],"kikuyu":[-1.246,36.663],"limuru":[-1.107,36.643],
    "nyali":[-4.031,39.706],"bamburi":[-3.997,39.726],"likoni":[-4.084,39.662],"shanzu":[-3.959,39.754],"kizingo":[-4.066,39.673],
    "eldoret town":[0.514,35.27],"elgon view":[0.493,35.285],"langas":[0.483,35.249],"nakuru town":[-0.303,36.08],"section 58":[-0.296,36.091],"naivasha":[-0.717,36.431],
    "malindi":[-3.219,40.117],"kilifi town":[-3.63,39.85],"watamu":[-3.353,40.022],"mtwapa":[-3.949,39.744],
    "diani":[-4.28,39.59],"ukunda":[-4.287,39.566],"athi river":[-1.456,36.978],"syokimau":[-1.359,36.935],"machakos town":[-1.518,37.263],
    "ngong":[-1.362,36.656],"ongata rongai":[-1.394,36.744],"kitengela":[-1.475,36.959],"kiserian":[-1.434,36.687],
    "nyeri town":[-0.417,36.95],"karatina":[-0.483,37.127],"meru town":[0.046,37.656],"makutano":[0.056,37.648],
    "kisii town":[-0.682,34.767],"kakamega town":[0.283,34.752],"lurambi":[0.295,34.762],"bungoma town":[0.564,34.561],"webuye":[0.607,34.77],
    "homa bay town":[-0.527,34.457],"mbita":[-0.422,34.205],"siaya town":[0.061,34.288],"bondo":[0.098,34.273],
    "kericho town":[-0.368,35.283],"embu town":[-0.531,37.451],"nanyuki":[0.017,37.067],"nyahururu":[0.038,36.363],
    "narok town":[-1.083,35.867],"kitale":[1.016,35.006],"kapsabet":[0.204,35.099],"murang'a town":[-0.721,37.153],"kerugoya":[-0.499,37.28]
  };

  const SUBMAP = { rongo:"Migori", awendo:"Migori", "suna east":"Migori", westlands:"Nairobi", kilimani:"Nairobi", kasarani:"Nairobi", juja:"Kiambu", ruiru:"Kiambu", nyali:"Mombasa", "kisumu central":"Kisumu" };
  const normalizeGender = v => { const g = String(v||"").trim().toLowerCase(); return (g==="man"||g==="male") ? "male" : "female"; };
  const normalizeCountyName = r => { if(!r) return ""; const c = String(r).trim().replace(/\s+County$/i,""); return c.toLowerCase()==="nairobi city" ? "Nairobi" : (COUNTIES.find(x=>x.toLowerCase()===c.toLowerCase()) || c); };
  const formatCountyLabel = c => { const n = normalizeCountyName(c); return n ? `${n} County` : ""; };
  const formatAuthorLocation = r => { const c = formatCountyLabel(r.county), a = (r.area||"").trim(); return (c && a) ? `${c} · ${a}` : (c || a || r.legacySubcounty || r.subcounty || "Kenya"); };
  const getAreasForCounty = c => { const nc = normalizeCountyName(c); return (nc && COUNTY_AREAS[nc]) ? COUNTY_AREAS[nc] : []; };

  function migrateRecord(rec) {
    if (!rec || typeof rec !== "object") return { record: rec, changed: false };
    let ch = false, cp = { ...rec };
    if (cp.gender) { const ng = normalizeGender(cp.gender); if (ng !== cp.gender) { cp.gender = ng; ch = true; } }
    if (cp.subcounty && !cp.legacySubcounty) { cp.legacySubcounty = cp.subcounty; ch = true; }
    if (cp.county) { const n = normalizeCountyName(cp.county); if (n !== cp.county) { cp.county = n; ch = true; } }
    else if (cp.subcounty) { const m = SUBMAP[String(cp.subcounty).toLowerCase()]; if (m) { cp.county = m; if (!cp.area) cp.area = cp.subcounty; ch = true; } }
    if (typeof cp.area !== "string") cp.area = "";
    if (!cp.profilePicVisibility) { cp.profilePicVisibility = "request"; ch = true; }
    if (typeof cp.pausedAll !== "boolean") { cp.pausedAll = false; ch = true; }
    if (!cp.whoCanInitiate) { cp.whoCanInitiate = "anyone"; ch = true; }
    if (!cp.notifPrefs) { cp.notifPrefs = { msg:true, likes:true, reqs:true, calls:true }; ch = true; }
    if (!cp.privacy) { cp.privacy = { showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false }; ch = true; }
    if (typeof cp.privacy.allowNearbyDiscovery !== "boolean") { cp.privacy.allowNearbyDiscovery = true; ch = true; }
    if (typeof cp.privacy.hideFromNearby !== "boolean") { cp.privacy.hideFromNearby = false; ch = true; }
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
    const nc = normalizeCountyName(county);
    if (nc && COUNTY_COORDS[nc]) return { lat: COUNTY_COORDS[nc][0], lng: COUNTY_COORDS[nc][1], label: formatCountyLabel(nc) };
    return null;
  }

  async function geocodeDestination(country, county, area) {
    const q = [area, county, country || "Kenya"].filter(Boolean).join(", ");
    const cc = (!country || country === "Kenya") ? "&countrycodes=ke" : "";
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1${cc}&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) { const d = await res.json(); if (d && d[0]) return { lat: parseFloat(d[0].lat), lng: parseFloat(d[0].lon), source: "nominatim" }; }
    } catch {}
    const fb = lookupKnownCoords(county, area);
    return fb ? { lat: fb.lat, lng: fb.lng, source: "kenya_index" } : null;
  }

  async function reverseGeocode(lat, lng) {
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const d = await res.json(), addr = (d && d.address) || {}, rc = addr.county || addr.state || addr.region || "";
        const matched = COUNTIES.find(c => rc.toLowerCase().includes(c.toLowerCase())) || "";
        const area = addr.suburb || addr.neighbourhood || addr.town || addr.village || addr.city_district || addr.city || "";
        if (matched) return { country: addr.country || "Kenya", county: matched, area };
      }
    } catch {}
    let bestCounty = "Nairobi", bestDist = Infinity;
    for (const [c, [clat, clng]] of Object.entries(COUNTY_COORDS)) { const d = haversineKm(lat, lng, clat, clng); if (d < bestDist) { bestDist = d; bestCounty = c; } }
    return { country: "Kenya", county: bestCounty, area: "" };
  }

  function resolveMemberCoords(rec) {
    if (rec && rec.discoveryCoords && typeof rec.discoveryCoords.lat === "number") return { lat: rec.discoveryCoords.lat, lng: rec.discoveryCoords.lng, kind: "gps_saved" };
    const fb = lookupKnownCoords(rec && rec.county, rec && rec.area);
    return fb ? { lat: fb.lat, lng: fb.lng, kind: "area_index" } : null;
  }

  return { COUNTIES, getAreasForCounty, normalizeGender, normalizeCountyName, formatCountyLabel, formatAuthorLocation, migrateRecord, containsBlockedContactInfo, haversineKm, formatDistanceLabel, geocodeDestination, reverseGeocode, resolveMemberCoords };
})();
