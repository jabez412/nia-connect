(function () {
  const SUPABASE_URL = "https://mbvfbcqnrodxpgadirch.supabase.co";
  const SUPABASE_KEY = "sb_publishable_FDt4swskW9gi4WJkqHFaiw_C5LeXOwh";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const G = window.NiaGeo;
  const $ = id => document.getElementById(id);
  const escapeHtml = s => String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const localNowIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const buildThreadId = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join("__");

  let toastT = null;
  function showToast(m) { $("toast").textContent = m; $("toast").classList.add("is-visible"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("is-visible"), 3600); }
  function formatRelativeTime(ts) {
    if (!ts) return "Recently";
    const ms = typeof ts === "number" ? ts : new Date(ts).getTime(), m = Math.floor(Math.max(0, Date.now() - ms) / 6e4);
    if (m < 2) return "Just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h}h ago` : (Math.floor(h / 24) === 1 ? "Yesterday" : `${Math.floor(h / 24)}d ago`);
  }
  function shareSiteOrLink(title, text, url) { if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; } navigator.clipboard?.writeText(url).catch(() => {}); showToast("Copied — ready to share!"); }
  function playRingBeep() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ctx = new AC(), osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = "sine"; osc.frequency.setValueAtTime(520, ctx.currentTime); osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14); gain.gain.setValueAtTime(0.06, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.36); } catch {} }

  /* STORAGE & MEDIA HELPERS */
  const signedCache = new Map();
  function getPublicMediaUrl(path) { if (!path) return ""; if (path.startsWith("http") || path.startsWith("data:")) return path; const { data } = sb.storage.from("nia-public").getPublicUrl(path); return data ? data.publicUrl : ""; }
  async function getSignedPrivateUrl(path) {
    if (!path) return ""; if (path.startsWith("http") || path.startsWith("data:")) return path;
    const cached = signedCache.get(path); if (cached && cached.exp > Date.now()) return cached.url;
    const { data, error } = await sb.storage.from("nia-private").createSignedUrl(path, 3600);
    if (error || !data) return "";
    signedCache.set(path, { url: data.signedUrl, exp: Date.now() + 3000000 }); return data.signedUrl;
  }
  function compressImageBlob(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => { const max = 800; let { width:w, height:h } = img; if (w > max || h > max) { if (w > h) { h = Math.round((h*max)/w); w = max; } else { w = Math.round((w*max)/h); h = max; } } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); c.toBlob(b => res(b), "image/jpeg", 0.8); }; img.onerror = rej; img.src = r.result; };
      r.onerror = rej; r.readAsDataURL(file);
    });
  }
  async function uploadToBucket(bucket, path, blob, contentType = "image/jpeg") { const { error } = await sb.storage.from(bucket).upload(path, blob, { upsert:true, contentType }); if (error) throw error; return path; }

  /* PWA INSTALL */
  let deferredInstallPrompt = null;
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("./sw.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstallPrompt = e; });
  async function handleInstallAppClick() {
    closeAllMenus();
    if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); const res = await deferredInstallPrompt.userChoice.catch(() => ({ outcome:"dismissed" })); if (res.outcome === "accepted") showToast("Nia Connect installed!"); deferredInstallPrompt = null; return; }
    showToast(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "iPhone: Tap Share in Safari, then 'Add to Home Screen'." : "Android/Chrome: Tap menu ⋮ → 'Install app' or 'Add to Home screen'.");
  }
  $("installAppMenuBtn").addEventListener("click", handleInstallAppClick); $("dashInstallAppBtn").addEventListener("click", handleInstallAppClick);

  const OFFLINE_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6d1d4b"/><stop offset="100%" stop-color="#ff6b5e"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="400" y="285" font-family="Georgia,serif" font-size="44" fill="#fffdf9" text-anchor="middle">Nia Connect</text><text x="400" y="332" font-family="sans-serif" font-size="20" fill="#ffe8e3" text-anchor="middle">Today Could Be Anything.</text></svg>`);
  $("homeHeroImg").addEventListener("error", function () { this.src = OFFLINE_SVG; });

  const MOOD_TEMPLATES = [
    {id:"mood_1",tag:"Company",text:"I'm lonely, need company"},
    {id:"mood_2",tag:"Night Out",text:"Anyone for a night out"},
    {id:"mood_3",tag:"No Strings",text:"Looking for a hot night with no strings attached."},
    {id:"mood_4",tag:"Late Night",text:"Up late and looking for someone to come over."},
    {id:"mood_5",tag:"Fun Tonight",text:"In the mood for some fun tonight—who's free?"},
    {id:"mood_6",tag:"Good Vibes",text:"Snaps, video chats, and good vibes—let\u2019s connect."},
    {id:"custom",isCustom:true,tag:"Your Own",text:"Write your own message",subtext:"Prefer your own words? Write a personal introduction."}
  ];

  const PAGE_SIZE = 10, PHOTO_PAGE_SIZE = 8, WAVE_COOLDOWN_MS = 15 * 60 * 1000, ONLINE_TTL_MS = 180000;
  const reportedSession = new Set();
  const state = {
    currentPage:"home", lastPageBeforeInfo:"home", meetTab:"intros", guestGender:"all", nearGuestGender:"all", vibeChip:"all", introOnlineOnly:false,
    composerOpen:false, activeDashTab:"inbox", inboxFilter:"active", lfSubTab:"likes", adminTab:"verif",
    activeThreadId:null, mobileChatOpen:false, replyingToMessage:null, isSendingMessage:false, isEditingMyIntro:false,
    showDashPic:false, justMessagedTid:null, justMessagedCardId:null, user:null, subscription:{ tier:"free", status:"active" },
    profilesMap:new Map(), introductions:[], nearbyMembers:[], myLikesSent:[], likesReceived:[], myFavourites:new Set(), myBlocks:new Set(),
    photoRequests:[], verifRequests:[], conversations:[], messagesByThread:{}, signatures:{}, notifications:[], waves:[], mingleTopics:[], techIssues:[],
    mingleFilterMode:"all", mingleSearch:"", activeMingleId:null, waveHistoryTab:"received", expandedTextIds:new Set(), activeReplyId:null, highlightedId:null,
    limits:{male:PAGE_SIZE, female:PAGE_SIZE, nearby:PAGE_SIZE, nearPhotos:PHOTO_PAGE_SIZE}, introFilter:{kw:"", age:"any", county:"all", area:""},
    nearDiscovery:{mode:"none",coords:null,label:"",manualCounty:"",manualArea:""}, nearFilters:{dist:"25",age:"any",onlineOnly:false},
    pendingAction:null, pendingAdultAction:null, reportTarget:null, voiceRecorder:null, voiceChunks:[], pendingVoiceBlob:null, pendingVoiceUrl:null, voiceTimerInt:null, voiceSecs:0,
    activeCall:null, peerConn:null, callStream:null, callTimerInt:null, callSeconds:0, micMuted:false, camOff:false,
    selectedTemplateId:null, customMessage:"", meetingLocation:"", meetingDateTime:"", duration:"7d", isPublishing:false, rtChannel:null
  };

  const mapProfile = p => !p ? null : ({ ...p, verified: p.verification_status === "verified", isOnline: Boolean(p.is_online && (Date.now() - new Date(p.last_seen_at).getTime() <= ONLINE_TTL_MS)) });
  const getMember = id => state.profilesMap.get(id) || null;
  const isMemberVerified = id => { const m = getMember(id); return Boolean(m && m.verification_status === "verified"); };
  const getVerificationBadgeHtml = id => isMemberVerified(id) ? `<span class="verified-pill">&#10003; Verified</span>` : `<span class="unverified-pill">Unverified</span>`;
  const isUserGenuinelyOnline = rec => Boolean(rec && rec.is_online && (Date.now() - new Date(rec.last_seen_at || 0).getTime() <= ONLINE_TTL_MS));
  const getMyExistingIntro = () => state.user ? state.introductions.find(i => i.user_id === state.user.id) : null;

  /* SUPABASE DATA LOADERS & REALTIME */
  async function loadPublicData() {
    const { data: profs } = await sb.from("profiles").select("id,name,age,gender,county,area,verification_status,profile_photo_path,profile_pic_visibility,allow_waves,paused_all,hide_from_nearby,allow_nearby_discovery,show_online_status,show_last_seen,who_can_initiate,is_online,last_seen_at");
    state.profilesMap.clear(); (profs || []).forEach(p => state.profilesMap.set(p.id, mapProfile(p)));
    const { data: intros } = await sb.from("introductions").select("*").order("published_at", { ascending:false });
    state.introductions = (intros || []).map(i => { const p = state.profilesMap.get(i.user_id) || {}; return { ...i, name:p.name||"Member", age:p.age||18, gender:p.gender||"female", county:p.county||"Nairobi", area:p.area||"", verification_status:p.verification_status||"unverified", is_online:p.is_online, last_seen_at:p.last_seen_at, show_online_status:p.show_online_status, show_last_seen:p.show_last_seen, allow_waves:p.allow_waves, paused_all:p.paused_all }; });
    const { data: mTopics } = await sb.from("mingle_topics").select("*, mingle_comments(*)").order("created_at", { ascending:false });
    state.mingleTopics = (mTopics || []).map(t => ({ ...t, comments:(t.mingle_comments || []).sort((a,b) => new Date(a.created_at) - new Date(b.created_at)) }));
    await loadNearbyMembersRpc();
  }

  async function loadNearbyMembersRpc() {
    const coords = state.nearDiscovery.coords, maxKm = (!coords && !state.user) || state.nearFilters.dist === "any" ? null : Number(state.nearFilters.dist);
    const { data, error } = await sb.rpc("get_nearby_members", { p_lat:coords?coords.lat:null, p_lng:coords?coords.lng:null, p_max_km:maxKm });
    if (!error && data) state.nearbyMembers = data;
  }

  async function loadPrivateUserData() {
    if (!state.user) return; const uid = state.user.id;
    const [lkS, lkR, fv, bl, pr, vr, cv, ms, sg, nt, wv, ti, sub] = await Promise.all([
      sb.from("likes").select("liked_id").eq("liker_id", uid), sb.from("likes").select("*").eq("liked_id", uid).order("created_at", { ascending:false }),
      sb.from("favourites").select("target_id").eq("user_id", uid), sb.from("blocks").select("blocked_id").eq("blocker_id", uid),
      sb.from("photo_requests").select("*").or(`owner_id.eq.${uid},requester_id.eq.${uid}`).order("created_at", { ascending:false }),
      sb.from("verification_requests").select("*").eq("target_id", uid),
      sb.from("conversations").select("*").or(`user_a.eq.${uid},user_b.eq.${uid}`).order("last_message_at", { ascending:false }),
      sb.from("messages").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:true }),
      sb.from("nia_signatures").select("*"), sb.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending:false }),
      sb.from("waves").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:false }),
      sb.from("tech_issues").select("*").eq("reporter_id", uid).order("created_at", { ascending:false }),
      sb.from("subscriptions").select("*").eq("user_id", uid).eq("status", "active").maybeSingle()
    ]);
    state.myLikesSent = (lkS.data || []).map(x => x.liked_id); state.likesReceived = lkR.data || [];
    state.myFavourites = new Set((fv.data || []).map(x => x.target_id)); state.myBlocks = new Set((bl.data || []).map(x => x.blocked_id));
    state.photoRequests = pr.data || []; state.verifRequests = vr.data || []; state.conversations = cv.data || [];
    state.messagesByThread = {}; (ms.data || []).forEach(m => { (state.messagesByThread[m.conversation_id] = state.messagesByThread[m.conversation_id] || []).push(m); });
    state.signatures = {}; (sg.data || []).forEach(s => { state.signatures[s.conversation_id] = s; });
    state.notifications = nt.data || []; state.waves = wv.data || []; state.techIssues = ti.data || []; state.subscription = sub.data || { tier:"free", status:"active" };
  }

  function setupRealtime() {
    if (state.rtChannel) { sb.removeChannel(state.rtChannel); state.rtChannel = null; }
    if (!state.user) return; const uid = state.user.id;
    state.rtChannel = sb.channel("nia-live-" + uid)
      .on("postgres_changes", { event:"*", schema:"public", table:"messages" }, async p => { const m = p.new || p.old; if (!m || (m.sender_id !== uid && m.recipient_id !== uid)) return; await loadPrivateUserData(); renderHeaderAuth(); if (state.currentPage === "dashboard" && (!state.voiceRecorder || state.voiceRecorder.state !== "recording") && (!document.activeElement || document.activeElement.id !== "chatTextInput")) renderDashboard(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"notifications", filter:`user_id=eq.${uid}` }, async () => { await loadPrivateUserData(); renderHeaderAuth(); if (state.currentPage === "dashboard") renderDashboard(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"waves" }, async p => { const w = p.new; if (!w || (w.sender_id !== uid && w.recipient_id !== uid)) return; await loadPrivateUserData(); if (state.currentPage === "meet") renderWaveSection(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"nia_signatures" }, async () => { await loadPrivateUserData(); if (state.currentPage === "dashboard") renderDashboard(); if ($("niaSigModal").classList.contains("is-open") && state.activeThreadId) renderNiaSigModal(state.activeThreadId); })
      .on("postgres_changes", { event:"*", schema:"public", table:"call_signals" }, p => { if (p.new) handleIncomingCallSignal(p.new); })
      .on("postgres_changes", { event:"INSERT", schema:"public", table:"mingle_comments" }, async () => { await loadPublicData(); if (state.currentPage === "meet" && state.meetTab === "mingle") renderMingle(); })
      .subscribe();
  }

  /* MODALS & NAVIGATION */
  document.querySelectorAll("[data-pw-for]").forEach(b => b.addEventListener("click", () => { const inp = $(b.getAttribute("data-pw-for")); const isP = inp.type === "password"; inp.type = isP ? "text" : "password"; b.textContent = isP ? "Hide" : "Show"; }));
  let confirmCallback = null;
  function openConfirmModal(title, msg, onOk, okLabel = "Confirm") { $("confirmModalTitle").textContent = title; $("confirmModalMsg").textContent = msg; $("okConfirmBtn").textContent = okLabel; confirmCallback = onOk; $("confirmModal").classList.add("is-open"); }
  const closeConfirm = () => { $("confirmModal").classList.remove("is-open"); confirmCallback = null; };
  $("closeConfirmModal").addEventListener("click", closeConfirm); $("cancelConfirmBtn").addEventListener("click", closeConfirm); $("confirmModal").addEventListener("click", e => { if (e.target === $("confirmModal")) closeConfirm(); });
  $("okConfirmBtn").addEventListener("click", () => { const fn = confirmCallback; closeConfirm(); if (fn) fn(); });

  function openLightbox(src, caption = "") { $("lightboxImg").src = src; $("lightboxCaption").textContent = caption; $("photoLightboxModal").classList.add("is-open"); }
  const closeLightbox = () => { $("photoLightboxModal").classList.remove("is-open"); $("lightboxImg").src = ""; };
  $("closeLightboxModal").addEventListener("click", closeLightbox); $("photoLightboxModal").addEventListener("click", e => { if (e.target === $("photoLightboxModal")) closeLightbox(); });

  function requireAdultConsent(onAccepted) { if (state.user && state.user.adult_media_confirmed) { onAccepted(); return; } state.pendingAdultAction = onAccepted; $("adultConsentModal").classList.add("is-open"); }
  const closeAdultConsent = () => { $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; };
  $("closeAdultConsentModal").addEventListener("click", closeAdultConsent); $("declineAdultConsentBtn").addEventListener("click", closeAdultConsent); $("adultConsentModal").addEventListener("click", e => { if (e.target === $("adultConsentModal")) closeAdultConsent(); });
  $("acceptAdultConsentBtn").addEventListener("click", async () => { if (state.user) { state.user.adult_media_confirmed = true; await sb.from("profiles").update({ adult_media_confirmed:true }).eq("id", state.user.id); } const fn = state.pendingAdultAction; $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; if ($("toggleAdultMedia")) $("toggleAdultMedia").checked = true; showToast("18+ confirmation saved."); if (fn) fn(); });

  function renderInfoPage(slug) {
    const box = $("infoPageContent");
    if (slug === "about") box.innerHTML = `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across all 47 Kenyan counties hook up, hang out, or connect privately—with discreet text introductions and an opt-in People Near You photo grid.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "how") box.innerHTML = `<span class="section-tag">How It Works</span><h1>Fast, discreet, and clear</h1><p class="info-lead">1. Browse text vibes or People Near You. 2. Wave &#128075; or reply privately. 3. Approve 3-Photo Galleries only for people you trust.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "safety") box.innerHTML = `<span class="section-tag">Safety &amp; Privacy</span><h1>Your safety comes first</h1><p class="info-lead">Strictly 18+. Exact GPS coordinates never show publicly, phone numbers are blocked on public walls, and raw chat photos/videos stay on our phone app for screenshot protection.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`;
    else {
      box.innerHTML = `<span class="section-tag">Contact Us</span><h1>Reach the Nia Connect team</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`;
      $("contactUsForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("contact_messages").insert({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim() }); e.target.reset(); showToast("Message sent."); });
    }
    if ($("infoGoMeet")) $("infoGoMeet").addEventListener("click", () => navigateTo("meet"));
  }

  function syncDefaultCounties() {
    if (state.user && state.user.county) {
      const c = G.normalizeCountyName(state.user.county);
      if ($("mingleNewCounty")) $("mingleNewCounty").value = c;
      if ($("waveCountySelect") && !$("waveCountySelect").dataset.userPicked) { $("waveCountySelect").value = c; $("waveCountySelect").dispatchEvent(new Event("change")); }
    }
  }
  function pushAppHistory(replace = false) {
    let hash = `#${state.currentPage}`;
    if (state.currentPage === "meet") hash = state.meetTab === "mingle" && state.activeMingleId ? `#mingle=${state.activeMingleId}` : `#${state.meetTab}`;
    try { if (replace) history.replaceState({ page:state.currentPage }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage }, "", hash); } catch {}
  }
  window.addEventListener("popstate", () => {
    if (document.querySelector(".modal-backdrop.is-open")) { closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeNiaSigModal(); closeReport(); closeConfirm(); return; }
    const h = location.hash || "#home";
    if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); state.meetTab = "mingle"; navigateTo("meet", null, true); }
    else if (["#intros","#nearby","#mingle","#wave"].includes(h)) { state.activeMingleId = null; state.meetTab = h.slice(1); navigateTo("meet", null, true); }
    else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); }
    else if (h === "#admin" && state.user && state.user.is_admin) navigateTo("admin", null, true);
    else navigateTo("home", null, true);
  });

  function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to open your Member Dashboard."); return; }
    if (page === "admin" && (!state.user || !state.user.is_admin)) { showToast("Admin access only."); return; }
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page;
    $("viewHome").hidden = page !== "home"; $("viewInfo").hidden = page !== "info"; $("viewMeet").hidden = page !== "meet"; $("viewDashboard").hidden = page !== "dashboard"; $("viewAdmin").hidden = page !== "admin";
    closeAllMenus(); if (page === "info" && slug) renderInfoPage(slug);
    renderHeaderAuth();
    if (page === "meet") { syncDefaultCounties(); switchMeetTab(state.meetTab, true); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); }
    if (page === "dashboard") renderDashboard();
    if (page === "admin") loadAndRenderAdmin();
    if (!fromHistory) pushAppHistory();
    window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo(el.getAttribute("data-nav")); }));
  document.querySelectorAll("[data-info-page]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo("info", el.getAttribute("data-info-page")); }));
  $("infoBackBtn").addEventListener("click", () => navigateTo(state.lastPageBeforeInfo || "home"));

  function closeAllMenus() { $("primaryMenu").classList.remove("is-open"); $("menuToggle").setAttribute("aria-expanded","false"); document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); if ($("chatMoreMenu")) $("chatMoreMenu").hidden = true; }
  $("menuToggle").addEventListener("click", e => { e.stopPropagation(); const o = $("primaryMenu").classList.toggle("is-open"); $("menuToggle").setAttribute("aria-expanded", String(o)); });
  document.addEventListener("click", e => { if (!e.target.closest("#primaryMenu") && !e.target.closest("#menuToggle") && !e.target.closest(".app-menu-wrap") && !e.target.closest(".more-actions-wrap")) closeAllMenus(); });
  $("homeMenuSignIn").addEventListener("click", e => { e.preventDefault(); closeAllMenus(); state.pendingAction = null; openSignInModal("Sign in to open your Member Dashboard."); });
  $("homeMenuReg").addEventListener("click", e => { e.preventDefault(); closeAllMenus(); state.pendingAction = null; openRegisterModal("Join Nia Connect (18+ only)."); });
  $("homeMenuDash").addEventListener("click", e => { e.preventDefault(); closeAllMenus(); navigateTo("dashboard"); });
  $("homeMenuOut").addEventListener("click", e => { e.preventDefault(); closeAllMenus(); performSignOut(); });
  $("homeHeaderAuthBtn").addEventListener("click", () => { if (state.user) navigateTo("dashboard"); else { state.pendingAction = null; openSignInModal("Sign in to open your Member Dashboard."); } });
  $("heroVibeJumpBtn").addEventListener("click", () => navigateTo("meet"));
  $("homeShareBtn").addEventListener("click", () => shareSiteOrLink("Nia Connect", "Today Could Be Anything. Join Nia Connect (18+).", window.location.href.split("#")[0]));

  function bindCountyAreas(countySelectId, datalistId, areaInputId = null) {
    const sel = $(countySelectId), dl = $(datalistId); if (!sel || !dl) return;
    const sync = () => { const val = sel.value, areas = (!val || val === "all") ? [] : G.getAreasForCounty(val); dl.innerHTML = areas.map(a => `<option value="${escapeHtml(a)}"></option>`).join(""); if (areaInputId && $(areaInputId)) $(areaInputId).placeholder = areas.length ? `Pick ${val} area or write it down if not listed` : "Write your area/estate down"; };
    sel.addEventListener("change", sync); sync();
  }
  function populateLocationsUI() {
    [
      {el:$("introCountyFilter"),d:'<option value="all">All Counties</option>'},
      {el:$("mingleFilterCounty"),d:'<option value="all">All Kenya (47 Counties)</option>'},
      {el:$("mingleNewCounty"),d:''}, {el:$("waveCountySelect"),d:''},
      {el:$("nearManualCounty"),d:'<option value="" disabled selected>Select county</option>'},
      {el:$("regCounty"),d:'<option value="" disabled selected>Select county</option>'},
      {el:$("profCounty"),d:'<option value="" disabled selected>Select county</option>'}
    ].forEach(({el, d}) => { if (!el) return; el.innerHTML = d; G.COUNTIES.forEach(c => { const o = document.createElement("option"); o.value = c; o.textContent = G.formatCountyLabel(c); el.appendChild(o); }); });
    bindCountyAreas("introCountyFilter", "introAreaSuggestions", "introAreaFilter");
    bindCountyAreas("nearManualCounty", "nearManualAreaSuggestions", "nearManualArea");
    bindCountyAreas("waveCountySelect", "waveAreaSuggestions", "waveAreaInput");
    bindCountyAreas("regCounty", "regAreaSuggestions", "regArea");
    bindCountyAreas("profCounty", "profAreaSuggestions", "profArea");
    if ($("meetingDateTimeInput")) $("meetingDateTimeInput").min = localNowIso();
    syncDefaultCounties();
  }

  /* AUTH */
  const closeSignInModal = () => $("signInModal").classList.remove("is-open"), closeRegisterModal = () => $("registerModal").classList.remove("is-open"), closeResetPwModal = () => $("resetPwModal").classList.remove("is-open");
  function openSignInModal(ctx = "") { closeRegisterModal(); closeResetPwModal(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; $("signInHelpBox").hidden = true; $("signInContextNote").textContent = ctx || "Sign in with your existing account."; $("signInModal").classList.add("is-open"); }
  function openRegisterModal(ctx = "") { closeSignInModal(); closeResetPwModal(); $("regStep1").hidden = false; $("regStep2").hidden = true; $("regStep1Error").classList.remove("is-visible"); $("registerError").classList.remove("is-visible"); $("regHelpBox").hidden = true; $("registerContextNote").textContent = ctx || "No photo required · Email stays private · 18+ only."; $("registerModal").classList.add("is-open"); }
  function openResetPwModal() { closeSignInModal(); closeRegisterModal(); $("resetPwError").classList.remove("is-visible"); $("resetPwModal").classList.add("is-open"); }
  $("closeSignInModal").addEventListener("click", closeSignInModal); $("signInModal").addEventListener("click", e => { if (e.target === $("signInModal")) closeSignInModal(); });
  $("closeRegisterModal").addEventListener("click", closeRegisterModal); $("registerModal").addEventListener("click", e => { if (e.target === $("registerModal")) closeRegisterModal(); });
  $("closeResetPwModal").addEventListener("click", closeResetPwModal); $("resetPwModal").addEventListener("click", e => { if (e.target === $("resetPwModal")) closeResetPwModal(); });
  $("closeRecoveryModal").addEventListener("click", () => $("recoverySetPwModal").classList.remove("is-open"));
  $("openRegisterFromSignIn").addEventListener("click", () => openRegisterModal("Create a new Nia Connect account (18+ only)."));
  $("goToCreateFromNotFound").addEventListener("click", () => { const em = $("loginEmail").value.trim(); openRegisterModal("Create a new Nia Connect account."); if (em) $("regEmail").value = em; });
  $("openSignInFromRegister").addEventListener("click", () => openSignInModal("Sign in with your existing account."));
  $("forgotPwLink").addEventListener("click", openResetPwModal); $("backToSignInFromReset").addEventListener("click", () => openSignInModal("Sign in with your password."));
  $("signInNeedHelpBtn").addEventListener("click", () => { $("signInHelpBox").hidden = !$("signInHelpBox").hidden; });
  $("regNeedHelpBtn").addEventListener("click", () => { $("regHelpBox").hidden = !$("regHelpBox").hidden; });
  $("signInContactHelpBtn").addEventListener("click", () => { closeSignInModal(); navigateTo("info","contact"); });
  $("regContactHelpBtn").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","contact"); });
  $("regNextStepBtn").addEventListener("click", () => { const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value, c = G.normalizeCountyName($("regCounty").value); if (!n || isNaN(a) || a < 18 || !g || !c) { $("regStep1Error").textContent = "Enter nickname, age 18+, gender, and county."; $("regStep1Error").classList.add("is-visible"); return; } $("regStep1Error").classList.remove("is-visible"); $("regStep1").hidden = true; $("regStep2").hidden = false; $("regEmail").focus(); });
  $("regBackStepBtn").addEventListener("click", () => { $("regStep2").hidden = true; $("regStep1").hidden = false; });

  async function hydrateSignedInUser(authUser) {
    const { data: prof } = await sb.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
    if (!prof) return;
    if (prof.is_suspended) { await sb.auth.signOut(); state.user = null; showToast("Account suspended or deleted."); return; }
    state.user = prof;
    await sb.from("profiles").update({ is_online:true, last_seen_at:new Date().toISOString() }).eq("id", prof.id);
    await loadPublicData(); await loadPrivateUserData(); setupRealtime(); renderHeaderAuth(); renderMoodArea(); syncDefaultCounties();
  }
  async function runPendingActionAfterAuth() {
    const pending = state.pendingAction; state.pendingAction = null;
    if (!pending || pending.type === "open_dashboard") { state.activeDashTab = "inbox"; state.mobileChatOpen = false; navigateTo("dashboard"); showToast(`Welcome, ${state.user.name}!`); return; }
    if (state.currentPage !== "meet") navigateTo("meet");
    if (pending.type === "open_nearby_profile") { switchMeetTab("nearby"); const target = state.nearbyMembers.find(x => x.id === pending.memberId) || getMember(pending.memberId); if (target) setTimeout(() => openMemberProfileModal(target), 120); }
    else if (pending.type === "open_mingle") switchMeetTab("mingle");
    else if (pending.type === "open_wave") switchMeetTab("wave");
    else if (pending.type === "like") { await toggleMemberLike({ user_id:pending.targetId, name:pending.targetName, text:"" }); renderSections(); renderNearbyResults(); }
    else if (pending.type === "favourite") { await toggleFavourite({ user_id:pending.targetId, name:pending.targetName }); renderSections(); renderNearbyResults(); }
    else if (pending.type === "reply") { const el = state.introductions.find(x => x.user_id === pending.targetId); if (el) handleReplyClick(el); }
    else if (pending.type === "publish_template") await publishSelectedIntroduction(pending.payload);
  }

  $("signInForm").addEventListener("submit", async e => {
    e.preventDefault(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true;
    const btn = $("signInSubmitBtn"); btn.disabled = true; btn.textContent = "Signing in...";
    const { data, error } = await sb.auth.signInWithPassword({ email:$("loginEmail").value.trim().toLowerCase(), password:$("loginPassword").value });
    btn.disabled = false; btn.textContent = "Sign In";
    if (error) { $("loginError").textContent = error.message; $("loginError").classList.add("is-visible"); $("signInNotFoundBox").hidden = false; return; }
    closeSignInModal(); await hydrateSignedInUser(data.user); if (state.user) await runPendingActionAfterAuth();
  });

  $("registerForm").addEventListener("submit", async e => {
    e.preventDefault(); $("registerError").classList.remove("is-visible");
    const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = G.normalizeGender($("regGender").value), c = G.normalizeCountyName($("regCounty").value), ar = $("regArea").value.trim(), em = $("regEmail").value.trim().toLowerCase(), pw = $("regPassword").value;
    if (!em || pw.length < 6 || !$("regAgree18Check").checked) { $("registerError").textContent = "Enter valid email, password (6+ chars), and confirm 18+."; $("registerError").classList.add("is-visible"); return; }
    const btn = $("regSubmitBtn"); btn.disabled = true; btn.textContent = "Creating...";
    const { data, error } = await sb.auth.signUp({ email:em, password:pw });
    if (error) { btn.disabled = false; btn.textContent = "Create Account & Continue"; $("registerError").textContent = error.message; $("registerError").classList.add("is-visible"); return; }
    if (!data.session) { btn.disabled = false; btn.textContent = "Create Account & Continue"; closeRegisterModal(); showToast("Account created! Confirm your email before signing in."); return; }
    const { error: pErr } = await sb.from("profiles").insert({ id:data.user.id, email:em, name:n, age:a, gender:g, county:c, area:ar });
    btn.disabled = false; btn.textContent = "Create Account & Continue";
    if (pErr) { $("registerError").textContent = pErr.message; $("registerError").classList.add("is-visible"); return; }
    closeRegisterModal(); await hydrateSignedInUser(data.user); if (state.user) await runPendingActionAfterAuth();
  });

  $("resetPwForm").addEventListener("submit", async e => { e.preventDefault(); $("resetPwError").classList.remove("is-visible"); const { error } = await sb.auth.resetPasswordForEmail($("resetEmail").value.trim().toLowerCase(), { redirectTo: window.location.href.split("#")[0] }); if (error) { $("resetPwError").textContent = error.message; $("resetPwError").classList.add("is-visible"); return; } closeResetPwModal(); showToast("Password reset link sent to your email!"); });
  $("recoverySetPwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("recNewPwInput").value }); if (error) { showToast(error.message); return; } $("recoverySetPwModal").classList.remove("is-open"); showToast("Password updated!"); });

  async function performSignOut() {
    if (state.user) await sb.from("profiles").update({ is_online:false, last_seen_at:new Date().toISOString() }).eq("id", state.user.id);
    await sb.auth.signOut(); if (state.rtChannel) { sb.removeChannel(state.rtChannel); state.rtChannel = null; }
    state.user = null; state.activeReplyId = null; state.isEditingMyIntro = false; state.mobileChatOpen = false;
    if (state.currentPage === "dashboard" || state.currentPage === "admin") navigateTo("meet");
    renderHeaderAuth(); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); showToast("Signed out.");
  }

  let lastAct = Date.now();
  async function updatePresence(on) { if (state.user) await sb.from("profiles").update({ is_online:on, last_seen_at:new Date().toISOString() }).eq("id", state.user.id); }
  ["pointerdown","keydown","scroll"].forEach(ev => window.addEventListener(ev, () => { lastAct = Date.now(); }, { passive:true }));
  document.addEventListener("visibilitychange", () => { if (state.user) updatePresence(document.visibilityState === "visible"); });
  setInterval(() => { if (state.user && document.visibilityState === "visible" && Date.now() - lastAct < 12e4) updatePresence(true); }, 45000);
  function formatLastSeen(ts) { if (!ts) return "Offline"; const m = Math.floor(Math.max(0, Date.now() - new Date(ts).getTime()) / 6e4); if (m < 2) return "Last seen just now"; if (m < 60) return `Last seen ${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `Last seen ${h}h ago` : `${Math.floor(h / 24)}d ago`; }
  function getPresenceHtml(rec) { if (isUserGenuinelyOnline(rec)) return rec.show_online_status === false ? "" : `<span class="presence-pill is-online"><span class="presence-dot"></span>Online</span>`; return rec.show_last_seen === false ? "" : `<span class="presence-pill">${escapeHtml(formatLastSeen(rec.last_seen_at))}</span>`; }

  /* NOTIFICATIONS, BLOCKS, PHOTO REQUESTS, VERIFICATION & MESSAGING */
  async function addNotification(targetId, { type, category, text, targetTab = "inbox", refId = "" }) { if (!targetId) return; const rec = getMember(targetId), prefs = (rec && rec.notif_prefs) || { msg:true, likes:true, reqs:true, calls:true, waves:true }; if (category && prefs[category] === false) return; await sb.from("notifications").insert({ user_id:targetId, n_type:type, text, target_tab:targetTab, ref_id:String(refId || "") }); }
  const unreadNotifsCount = () => state.notifications.filter(n => n.unread).length;
  async function isBlockedBetween(otherId) { if (!state.user || !otherId) return false; if (state.myBlocks.has(otherId)) return true; const { data } = await sb.from("blocks").select("blocker_id").eq("blocker_id", otherId).eq("blocked_id", state.user.id).maybeSingle(); return Boolean(data); }
  async function blockMember(targetId, name) { if (!state.user) return; await sb.from("blocks").upsert({ blocker_id:state.user.id, blocked_id:targetId }); await sb.from("photo_requests").delete().or(`and(owner_id.eq.${state.user.id},requester_id.eq.${targetId}),and(owner_id.eq.${targetId},requester_id.eq.${state.user.id})`); state.activeThreadId = null; state.mobileChatOpen = false; await loadPrivateUserData(); await loadPublicData(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`${name} blocked.`); }
  async function unblockMember(targetId) { if (!state.user) return; await sb.from("blocks").delete().eq("blocker_id", state.user.id).eq("blocked_id", targetId); await loadPrivateUserData(); await loadPublicData(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); renderDashboard(); showToast("Unblocked."); }
  function getPhotoAccessStatus(ownerId, type) { if (!state.user) return "none"; if (ownerId === state.user.id) return "approved"; const req = state.photoRequests.find(r => r.owner_id === ownerId && r.requester_id === state.user.id && r.req_type === type); return req ? req.status : "none"; }
  async function requestPhotoAccess(ownerId, ownerName, type) {
    if (!state.user) { openSignInModal(`Sign in to request ${ownerName}'s photos.`); return; }
    if (await isBlockedBetween(ownerId)) { showToast("Blocked."); return; }
    requireAdultConsent(async () => {
      if (state.user.id === ownerId) return;
      if (state.photoRequests.some(r => r.owner_id === ownerId && r.requester_id === state.user.id && r.req_type === type && r.status !== "declined")) { showToast("Already requested or approved."); return; }
      const { data, error } = await sb.from("photo_requests").upsert({ owner_id:ownerId, requester_id:state.user.id, req_type:type, status:"pending" }, { onConflict:"owner_id,requester_id,req_type" }).select().single();
      if (error) { showToast(error.message); return; }
      await addNotification(ownerId, { type:"photo_req", category:"reqs", refId:data.id, text:`${state.user.name} requested access to view your ${type==="profile"?"Profile Picture":"3-Photo Gallery"}.`, targetTab:"notifications" });
      await loadPrivateUserData(); showToast(`Request sent to ${ownerName}.`);
      const m = getMember(ownerId); if (m && $("memberProfileModal").classList.contains("is-open")) openMemberProfileModal(m);
    });
  }
  async function requestUserVerification(targetId, targetName) { if (!state.user) { openSignInModal(`Sign in to request verification from ${targetName}.`); return; } const { error } = await sb.from("verification_requests").insert({ target_id:targetId, requester_id:state.user.id }); if (error) { showToast("Already requested."); return; } await addNotification(targetId, { type:"verif_req", category:"reqs", text:`${state.user.name} requested you to verify your account for security.`, targetTab:"settings" }); showToast(`Verification request sent to ${targetName}.`); }
  async function toggleMemberLike(member) { const tid = member.user_id || member.id; if (!state.user) { state.pendingAction = { type:"like", targetId:tid, targetName:member.name }; openSignInModal("Sign in to like this member."); return; } if (state.myLikesSent.includes(tid)) { await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", tid); state.myLikesSent = state.myLikesSent.filter(x => x !== tid); showToast("Like removed."); } else { await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:tid, intro_snippet:(member.text||member.intro_text||"").slice(0,120) }); state.myLikesSent.push(tid); if (tid !== state.user.id) await addNotification(tid, { type:"like", category:"likes", text:`${state.user.name}, ${state.user.age} liked your profile.`, targetTab:"likesfavs" }); showToast(`Liked ${member.name} (no automatic match).`); } }
  async function toggleFavourite(member) { const tid = member.user_id || member.id; if (!state.user) { state.pendingAction = { type:"favourite", targetId:tid, targetName:member.name }; openSignInModal(`Sign in to save ${member.name} privately.`); return; } if (state.myFavourites.has(tid)) { await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", tid); state.myFavourites.delete(tid); showToast("Removed from Favourites."); } else { await sb.from("favourites").upsert({ user_id:state.user.id, target_id:tid }); state.myFavourites.add(tid); showToast(`Added ${member.name} to Favourites (private).`); } renderSections(); renderNearbyResults(); if (state.currentPage === "dashboard") renderDashboard(); }
  async function canInitiateWith(recipientId) { if (!state.user) return { ok:false, reason:"Please sign in first." }; const { data, error } = await sb.rpc("can_start_conversation", { p_recipient_id: recipientId }); return (error || !data) ? { ok:false, reason:"Permission check failed." } : data; }
  async function sendPrivateMessage({ recipientId, text = "", voiceBlob = null, replyTo = "" }) {
    if (!state.user) return { ok:false, error:"Please sign in first." };
    const clean = String(text || "").trim(); if (!clean && !voiceBlob) return { ok:false, error:"Write a message or record a voice note." };
    const check = await canInitiateWith(recipientId); if (!check.ok) return { ok:false, error:check.reason };
    const tid = buildThreadId(state.user.id, recipientId), [ua, ub] = [state.user.id, recipientId].sort();
    let voicePath = ""; if (voiceBlob) { const ext = (voiceBlob.type || "").includes("mp4") ? "mp4" : "webm"; voicePath = await uploadToBucket("nia-private", `${state.user.id}/voice_${Date.now()}.${ext}`, voiceBlob, voiceBlob.type || "audio/webm"); }
    const ex = state.conversations.find(c => c.id === tid);
    if (!ex) await sb.from("conversations").insert({ id:tid, user_a:ua, user_b:ub, last_message_at:new Date().toISOString() });
    else await sb.from("conversations").update({ archived_by:(ex.archived_by||[]).filter(x=>x!==state.user.id&&x!==recipientId), last_message_at:new Date().toISOString() }).eq("id", tid);
    const { error } = await sb.from("messages").insert({ conversation_id:tid, sender_id:state.user.id, recipient_id:recipientId, text:clean, voice_path:voicePath, reply_to:replyTo||"" });
    if (error) return { ok:false, error:error.message };
    await addNotification(recipientId, { type:voicePath?"voice":"message", category:"msg", refId:tid, text:voicePath?`New voice note from ${state.user.name}.`:`New private message from ${state.user.name}.`, targetTab:"inbox" });
    await loadPrivateUserData(); state.activeThreadId = tid; return { ok:true, threadId:tid };
  }

  /* HEADER, WAVE, VOICE, CALLS, NIA SIGNATURE, INTRODUCTIONS, NEARBY, MINGLE, PROFILE, DASHBOARD */
  function renderAppHeaderNav(el, mode) {
    if (!el) return; const u = unreadNotifsCount(), loggedIn = Boolean(state.user);
    el.innerHTML = `${loggedIn ? `<button type="button" class="pill-action-btn" data-gn>&#128276; ${u>0?`<span class="notif-badge">${u}</span>`:""}</button>${mode==="meet"?`<button type="button" class="auth-join-btn" data-gd>Dashboard</button>`:`<button type="button" class="auth-join-btn" data-gm>Meet &amp; Date</button>`}` : `<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}
      <div class="app-menu-wrap" style="position:relative;"><button type="button" class="menu-toggle" data-mt style="width:40px;height:40px;font-size:1.15rem;">&#9776;</button>
        <nav class="nav-drawer app-drawer" data-dr><ul class="nav-list">
          <li><a href="#home" class="nav-link" data-gh>Homepage</a></li><li><a href="#about" class="nav-link" data-ip="about">About Us</a></li><li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li><li><a href="#safety" class="nav-link" data-ip="safety">Safety &amp; Privacy</a></li><li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li>
          <li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>
          ${loggedIn && state.user.is_admin ? `<li><button type="button" class="nav-link" data-adm style="color:#8c5a00;">&#128737; Admin Panel</button></li>` : ""}
          ${loggedIn?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}
        </ul></nav>
      </div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const was = dr.classList.contains("is-open"); closeAllMenus(); if (!was) dr.classList.add("is-open"); });
    el.querySelector("[data-gh]").addEventListener("click", e => { e.preventDefault(); navigateTo("home"); });
    el.querySelectorAll("[data-ip]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); navigateTo("info", a.getAttribute("data-ip")); }));
    el.querySelector("[data-inst]").addEventListener("click", handleInstallAppClick);
    if (el.querySelector("[data-adm]")) el.querySelector("[data-adm]").addEventListener("click", () => navigateTo("admin"));
    if (loggedIn) { el.querySelector("[data-gn]").addEventListener("click", () => { state.activeDashTab = "notifications"; navigateTo("dashboard"); }); if (el.querySelector("[data-gd]")) el.querySelector("[data-gd]").addEventListener("click", () => { state.mobileChatOpen = false; navigateTo("dashboard"); }); if (el.querySelector("[data-gm]")) el.querySelector("[data-gm]").addEventListener("click", () => navigateTo("meet")); el.querySelector("[data-so]").addEventListener("click", performSignOut); }
    else { el.querySelector("[data-si]").addEventListener("click", () => { state.pendingAction = null; openSignInModal("Sign in to open your Member Dashboard."); }); el.querySelector("[data-jn]").addEventListener("click", () => { state.pendingAction = null; openRegisterModal("Create an account (18+ only) to get started."); }); }
  }
  function renderHeaderAuth() { renderAppHeaderNav($("authNavMeet"), "meet"); renderAppHeaderNav($("authNavDash"), "dash"); const loggedIn = Boolean(state.user); $("homeHeaderAuthBtn").textContent = loggedIn ? `Hi, ${state.user.name} · Dashboard` : "Sign In"; $("homeMenuSignInItem").hidden = loggedIn; $("homeMenuRegItem").hidden = loggedIn; $("homeMenuDashItem").hidden = !loggedIn; $("homeMenuOutItem").hidden = !loggedIn; }
  function switchMeetTab(t, fromHistory = false) { state.meetTab = t; document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t)); $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabMingle").hidden = t !== "mingle"; $("meetTabWave").hidden = t !== "wave"; if (t === "nearby") renderNearbyResults(); if (t === "mingle") { syncDefaultCounties(); renderMingle(); } if (t === "wave") { syncDefaultCounties(); renderWaveSection(); } if (!fromHistory && state.currentPage === "meet") pushAppHistory(); }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));

  function getEligibleWaveRecipients(county, areaQuery) { if (!state.user) return []; const uid = state.user.id, tg = G.normalizeGender(state.user.gender) === "male" ? "female" : "male", nc = G.normalizeCountyName(county), aq = String(areaQuery || "").trim().toLowerCase(); return [...state.profilesMap.values()].filter(a => a.id !== uid && !a.paused_all && !state.myBlocks.has(a.id) && a.allow_waves !== false && isUserGenuinelyOnline(a) && G.normalizeGender(a.gender) === tg && (!nc || G.normalizeCountyName(a.county) === nc) && (!aq || String(a.area||"").toLowerCase().includes(aq))); }
  async function sendDirectWave(recAcc) { if (!state.user) { openSignInModal("Sign in to wave."); return; } const rid = recAcc.id || recAcc.user_id; if (!rid || rid === state.user.id) return; if (await isBlockedBetween(rid)) { showToast("Blocked."); return; } if (recAcc.allow_waves === false || !isUserGenuinelyOnline(recAcc)) { showToast("Member is offline or not accepting waves."); return; } if (state.waves.some(w => w.sender_id === state.user.id && w.recipient_id === rid && (Date.now() - new Date(w.created_at).getTime()) < WAVE_COOLDOWN_MS)) { showToast("Cooldown active."); return; } const { data, error } = await sb.from("waves").insert({ sender_id:state.user.id, recipient_id:rid, target_county:recAcc.county||"", target_area:recAcc.area||"" }).select().single(); if (error) { showToast(error.message); return; } await addNotification(rid, { type:"wave", category:"waves", refId:data.id, text:`👋 ${state.user.name}, ${state.user.age} (${G.formatAuthorLocation(state.user)}) waved at you!`, targetTab:"wave" }); await loadPrivateUserData(); renderWaveSection(); showToast(`👋 Waved at ${recAcc.name}!`); }
  async function broadcastWave() { if (!state.user) { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to wave."); return; } const county = $("waveCountySelect").value, area = $("waveAreaInput").value.trim(), eligible = getEligibleWaveRecipients(county, area), fb = $("waveFeedbackMsg"); if (!eligible.length) { fb.textContent = "No eligible online members here right now."; showToast("No eligible online members."); return; } const now = Date.now(); let sent = 0, skip = 0; for (const rec of eligible) { if (state.waves.some(w => w.sender_id === state.user.id && w.recipient_id === rec.id && (now - new Date(w.created_at).getTime()) < WAVE_COOLDOWN_MS)) { skip++; continue; } const { data } = await sb.from("waves").insert({ sender_id:state.user.id, recipient_id:rec.id, target_county:county, target_area:area }).select().single(); if (data) { await addNotification(rec.id, { type:"wave", category:"waves", refId:data.id, text:`👋 ${state.user.name}, ${state.user.age} (${G.formatAuthorLocation(state.user)}) waved at you!`, targetTab:"wave" }); sent++; } } await loadPrivateUserData(); fb.textContent = sent ? `👋 Waved at ${sent} online member(s)${skip?` (${skip} on cooldown)`:""}.` : "Cooldown active."; showToast(sent ? `Waved at ${sent} member(s)!` : "Cooldown active."); renderWaveSection(); }
  async function waveBackTo(wid) { if (!state.user) return; const w = state.waves.find(x => x.id === wid); if (!w || w.status !== "sent") return; await sb.from("waves").update({ status:"waved_back", waved_back_at:new Date().toISOString() }).eq("id", wid); await sb.from("notifications").delete().eq("user_id", state.user.id).eq("ref_id", wid); await addNotification(w.sender_id, { type:"wave_back", category:"waves", refId:wid, text:`👋 ${state.user.name} waved back at you!`, targetTab:"wave" }); await loadPrivateUserData(); renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast("Waved back!"); }
  async function ignoreWave(wid) { if (!state.user) return; await sb.from("waves").update({ status:"ignored" }).eq("id", wid); await sb.from("notifications").delete().eq("user_id", state.user.id).eq("ref_id", wid); await loadPrivateUserData(); renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast("Dismissed."); }
  function renderWaveSection() {
    if (!$("meetTabWave")) return; const loggedIn = Boolean(state.user); $("waveAllowWrap").hidden = !loggedIn; $("waveControlsWrap").hidden = !loggedIn; $("waveHistoryTabs").hidden = !loggedIn; const listEl = $("waveHistoryList");
    if (!loggedIn) { listEl.innerHTML = `<div class="section-empty-box"><p>Sign in to wave to opposite-gender members online right now.</p><button type="button" class="btn-primary" id="waveLoginPromptBtn">Sign In to Wave</button></div>`; $("waveLoginPromptBtn").addEventListener("click", () => { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to Wave."); }); return; }
    $("waveAllowSwitch").checked = state.user.allow_waves !== false; $("waveOnlineCountNote").textContent = `${getEligibleWaveRecipients($("waveCountySelect").value, $("waveAreaInput").value.trim()).length} eligible online here`;
    const uid = state.user.id, vis = state.waves.filter(w => !state.myBlocks.has(w.sender_id) && !state.myBlocks.has(w.recipient_id)), rec = vis.filter(w => w.recipient_id === uid && w.status !== "ignored"), sent = vis.filter(w => w.sender_id === uid), backs = vis.filter(w => w.status === "waved_back");
    $("waveRecCount").textContent = rec.length; $("waveSentCount").textContent = sent.length; $("waveBackCount").textContent = backs.length;
    $("waveTabReceived").classList.toggle("is-active", state.waveHistoryTab === "received"); $("waveTabSent").classList.toggle("is-active", state.waveHistoryTab === "sent"); $("waveTabBacks").classList.toggle("is-active", state.waveHistoryTab === "backs");
    listEl.innerHTML = ""; const items = state.waveHistoryTab === "received" ? rec : state.waveHistoryTab === "sent" ? sent : backs;
    if (!items.length) { listEl.innerHTML = `<div class="section-empty-box"><p>No waves yet.</p></div>`; return; }
    items.forEach(w => {
      const iSent = w.sender_id === uid, pid = iSent ? w.recipient_id : w.sender_id, peer = getMember(pid) || { id:pid, name:"Member", age:"", county:w.target_county }, pUrl = (peer.profile_pic_visibility === "nearby" && peer.profile_photo_path) ? getPublicMediaUrl(peer.profile_photo_path) : "";
      const card = document.createElement("div"); card.className = "wave-card";
      card.innerHTML = `<div class="wave-sender-left"><div class="wave-avatar-sm">${pUrl?`<img src="${pUrl}"/>`:escapeHtml(String(peer.name||"NC").slice(0,2).toUpperCase())}</div><div><strong style="font-family:Fraunces,serif;color:var(--plum-deep);">${escapeHtml(peer.name)}${peer.age?`, ${peer.age}`:""}</strong><div style="font-size:.78rem;color:var(--plum-main);font-weight:600;">${escapeHtml(G.formatAuthorLocation(peer))} · ${formatRelativeTime(w.waved_back_at || w.created_at)}</div><div style="font-size:.76rem;color:var(--text-muted);">${w.status==="waved_back"?"&#128075; Mutual Wave Back":(iSent?"Wave sent":"&#128075; Waved at you!")}</div></div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-wv-prof>Profile</button>${(!iSent&&w.status==="sent")?`<button type="button" class="btn-primary" data-wv-back>Wave Back &#128075;</button>`:""}<button type="button" class="action-btn action-btn--reply" data-wv-msg>Message</button>${(!iSent&&w.status==="sent")?`<button type="button" class="btn-ghost" data-wv-ign>Ignore</button>`:""}</div>`;
      card.querySelector("[data-wv-prof]").addEventListener("click", () => openMemberProfileModal(peer));
      if (card.querySelector("[data-wv-back]")) card.querySelector("[data-wv-back]").addEventListener("click", () => waveBackTo(w.id));
      if (card.querySelector("[data-wv-ign]")) card.querySelector("[data-wv-ign]").addEventListener("click", () => ignoreWave(w.id));
      card.querySelector("[data-wv-msg]").addEventListener("click", async () => { const res = await sendPrivateMessage({ recipientId:pid, text:`Hi ${peer.name} 👋!` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
      listEl.appendChild(card);
    });
  }
  $("waveBroadcastBtn").addEventListener("click", broadcastWave); $("waveCountySelect").addEventListener("change", () => { $("waveCountySelect").dataset.userPicked = "1"; renderWaveSection(); }); $("waveAreaInput").addEventListener("input", renderWaveSection);
  $("waveTabReceived").addEventListener("click", () => { state.waveHistoryTab = "received"; renderWaveSection(); }); $("waveTabSent").addEventListener("click", () => { state.waveHistoryTab = "sent"; renderWaveSection(); }); $("waveTabBacks").addEventListener("click", () => { state.waveHistoryTab = "backs"; renderWaveSection(); });
  $("waveAllowSwitch").addEventListener("change", async () => { if (!state.user) return; state.user.allow_waves = $("waveAllowSwitch").checked; if ($("toggleAllowWaves")) $("toggleAllowWaves").checked = state.user.allow_waves; await sb.from("profiles").update({ allow_waves:state.user.allow_waves }).eq("id", state.user.id); renderWaveSection(); });
  $("waveUseGpsBtn").addEventListener("click", () => { if (!navigator.geolocation) { showToast("Geolocation unavailable."); return; } navigator.geolocation.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("waveCountySelect").value = rev.county; $("waveCountySelect").dispatchEvent(new Event("change")); $("waveAreaInput").value = rev.area || ""; renderWaveSection(); }, () => showToast("GPS denied.")); });

  /* VOICE NOTES & LIVE WEBRTC CALLS */
  function stopVoiceTimer() { clearInterval(state.voiceTimerInt); state.voiceTimerInt = null; }
  async function toggleVoiceRecording() {
    if (state.voiceRecorder && state.voiceRecorder.state === "recording") { stopVoiceTimer(); state.voiceRecorder.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true }), mime = MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "audio/webm", rec = new MediaRecorder(stream, { mimeType:mime });
      state.voiceChunks = []; state.voiceSecs = 0;
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) state.voiceChunks.push(e.data); };
      rec.onstop = () => { stopVoiceTimer(); stream.getTracks().forEach(t => t.stop()); state.pendingVoiceBlob = new Blob(state.voiceChunks, { type:mime }); state.pendingVoiceUrl = URL.createObjectURL(state.pendingVoiceBlob); renderDashboard(); };
      state.voiceRecorder = rec; rec.start();
      if ($("recordVoiceBtn")) $("recordVoiceBtn").textContent = "⏹ Stop Recording"; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = "Recording 00:00 / 01:00";
      state.voiceTimerInt = setInterval(() => { state.voiceSecs += 1; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = `Recording ${String(Math.floor(state.voiceSecs/60)).padStart(2,"0")}:${String(state.voiceSecs%60).padStart(2,"0")} / 01:00`; if (state.voiceSecs >= 60 && rec.state === "recording") { rec.stop(); showToast("Max 60s reached."); } }, 1000);
    } catch { showToast("Microphone unavailable."); }
  }
  const RTC_CFG = { iceServers: [{ urls:"stun:stun.l.google.com:19302" }, { urls:"stun:stun1.l.google.com:19302" }] };
  async function initiatePrivateCall(conv, partner, callType) {
    if (!state.user || conv.ended_by || await isBlockedBetween(partner.id)) { showToast("Call unavailable."); return; }
    await attachLocalCallMedia(callType);
    const pc = new RTCPeerConnection(RTC_CFG); state.peerConn = pc;
    if (state.callStream) state.callStream.getTracks().forEach(t => pc.addTrack(t, state.callStream));
    pc.ontrack = e => { $("remoteVideoPreview").srcObject = e.streams[0]; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = true; };
    const localIce = []; pc.onicecandidate = e => { if (e.candidate) localIce.push(e.candidate.toJSON()); };
    await pc.setLocalDescription(await pc.createOffer());
    setTimeout(async () => { const { data, error } = await sb.from("call_signals").insert({ conversation_id:conv.id, caller_id:state.user.id, callee_id:partner.id, call_type:callType, status:"ringing", offer:pc.localDescription.toJSON(), ice_candidates:localIce }).select().single(); if (error) { cleanupCall(error.message); return; } state.activeCall = data; showCallModal("outgoing", data, partner.name); await addNotification(partner.id, { type:"call", category:"calls", refId:conv.id, text:`${state.user.name} is calling (${callType}).`, targetTab:"inbox" }); }, 600);
  }
  async function handleIncomingCallSignal(sig) {
    if (!state.user) return;
    if (sig.callee_id === state.user.id && sig.status === "ringing" && (!state.activeCall || state.activeCall.id !== sig.id)) { if (Date.now() - new Date(sig.created_at).getTime() > 45000) return; state.activeCall = sig; playRingBeep(); showCallModal("incoming", sig, (getMember(sig.caller_id)?.name) || "Member"); }
    else if (state.activeCall && sig.id === state.activeCall.id) {
      if (sig.status === "active" && sig.answer && state.peerConn && !state.peerConn.currentRemoteDescription) { await state.peerConn.setRemoteDescription(new RTCSessionDescription(sig.answer)); for (const cand of (sig.ice_candidates || [])) { try { await state.peerConn.addIceCandidate(new RTCIceCandidate(cand)); } catch {} } $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; startCallTimer(); }
      else if (sig.status === "declined" || sig.status === "ended") cleanupCall(sig.status === "declined" ? "Call declined." : "Call ended.");
    }
  }
  async function attachLocalCallMedia(callType) { try { state.callStream = await navigator.mediaDevices.getUserMedia({ audio:true, video:callType === "video" }); if (callType === "video") { $("localVideoPreview").srcObject = state.callStream; $("localVideoPreview").hidden = false; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = false; $("voiceCallAvatar").hidden = true; } else { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = false; } } catch { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = callType !== "video"; $("voiceCallAvatar").hidden = false; showToast("Mic/camera unavailable."); } }
  function showCallModal(dir, callObj, peerName) { $("callModalTitle").textContent = callObj.call_type === "video" ? "Private Video Call" : "Private Voice Call"; $("callStatusBadge").textContent = dir === "incoming" ? "Incoming Call..." : "Calling..."; $("callPeerName").textContent = dir === "incoming" ? `${peerName} is calling you` : `Ringing ${peerName}...`; $("voiceCallAvatar").textContent = String(peerName||"NC").slice(0,2).toUpperCase(); $("callTimerLabel").textContent = dir === "incoming" ? "Incoming..." : "Ringing..."; $("callRemoteHint").hidden = callObj.call_type !== "video"; $("incomingCallActions").hidden = dir !== "incoming"; $("activeCallControls").hidden = dir === "incoming"; $("toggleCamBtn").hidden = callObj.call_type !== "video"; state.micMuted = false; state.camOff = false; $("toggleMicBtn").textContent = "Mute Mic"; $("toggleCamBtn").textContent = "Camera Off"; $("callModal").classList.add("is-open"); }
  function startCallTimer() { clearInterval(state.callTimerInt); state.callSeconds = 0; state.callTimerInt = setInterval(() => { state.callSeconds += 1; $("callTimerLabel").textContent = `${String(Math.floor(state.callSeconds/60)).padStart(2,"0")}:${String(state.callSeconds%60).padStart(2,"0")}`; }, 1000); }
  function cleanupCall(msg = "") { clearInterval(state.callTimerInt); state.callTimerInt = null; if (state.peerConn) { state.peerConn.close(); state.peerConn = null; } if (state.callStream) { state.callStream.getTracks().forEach(t => t.stop()); state.callStream = null; } $("localVideoPreview").srcObject = null; $("remoteVideoPreview").srcObject = null; $("callModal").classList.remove("is-open"); state.activeCall = null; if (msg) showToast(msg); }
  $("acceptCallBtn").addEventListener("click", async () => { if (!state.activeCall) return; await attachLocalCallMedia(state.activeCall.call_type); const pc = new RTCPeerConnection(RTC_CFG); state.peerConn = pc; if (state.callStream) state.callStream.getTracks().forEach(t => pc.addTrack(t, state.callStream)); pc.ontrack = e => { $("remoteVideoPreview").srcObject = e.streams[0]; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = true; }; const ansIce = []; pc.onicecandidate = e => { if (e.candidate) ansIce.push(e.candidate.toJSON()); }; if (state.activeCall.offer) await pc.setRemoteDescription(new RTCSessionDescription(state.activeCall.offer)); for (const cand of (state.activeCall.ice_candidates || [])) { try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {} } await pc.setLocalDescription(await pc.createAnswer()); setTimeout(async () => { await sb.from("call_signals").update({ status:"active", answer:pc.localDescription.toJSON(), ice_candidates:ansIce }).eq("id", state.activeCall.id); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; startCallTimer(); }, 500); });
  $("declineCallBtn").addEventListener("click", async () => { if (state.activeCall) await sb.from("call_signals").update({ status:"declined" }).eq("id", state.activeCall.id); cleanupCall("Call declined."); });
  $("endCallBtn").addEventListener("click", async () => { if (state.activeCall) await sb.from("call_signals").update({ status:"ended" }).eq("id", state.activeCall.id); cleanupCall("Call ended."); });
  $("closeCallModal").addEventListener("click", () => $("endCallBtn").click());
  $("toggleMicBtn").addEventListener("click", () => { state.micMuted = !state.micMuted; if (state.callStream) state.callStream.getAudioTracks().forEach(t => t.enabled = !state.micMuted); $("toggleMicBtn").textContent = state.micMuted ? "Unmute Mic" : "Mute Mic"; });
  $("toggleCamBtn").addEventListener("click", () => { state.camOff = !state.camOff; if (state.callStream) state.callStream.getVideoTracks().forEach(t => t.enabled = !state.camOff); $("toggleCamBtn").textContent = state.camOff ? "Camera On" : "Camera Off"; });

  /* NIA SIGNATURE */
  function openNiaSigModal(tid) { state.activeThreadId = tid; renderNiaSigModal(tid); $("niaSigModal").classList.add("is-open"); }
  const closeNiaSigModal = () => $("niaSigModal").classList.remove("is-open");
  $("closeNiaSigModal").addEventListener("click", closeNiaSigModal); $("niaSigModal").addEventListener("click", e => { if (e.target === $("niaSigModal")) closeNiaSigModal(); });
  function renderNiaSigModal(tid, editingCounter = false) {
    if (!state.user) return; const uid = state.user.id, conv = state.conversations.find(c => c.id === tid); if (!conv) return;
    const partnerId = conv.user_a === uid ? conv.user_b : conv.user_a, partner = getMember(partnerId) || { id:partnerId, name:"Member" }, sig = state.signatures[tid], body = $("niaSigBody");
    if (!sig || editingCounter) {
      $("niaSigRefBadge").textContent = sig ? `Counter-Proposing ${sig.ref}` : "Reference: Pending (Free & Optional)";
      body.innerHTML = `<form class="modal-form" id="proposeSigForm"><div class="field-group"><label class="field-label" for="sigPlace">Agreed Public Meeting Place</label><input id="sigPlace" class="text-input" value="${sig?escapeHtml(sig.place):""}" required placeholder="e.g. Java House Westlands"/></div><div class="field-group"><label class="field-label" for="sigDt">Date &amp; Time (Future Only)</label><input id="sigDt" type="datetime-local" min="${localNowIso()}" value="${sig?escapeHtml(sig.meeting_dt):""}" class="text-input" required/></div><div class="field-group"><label class="field-label" for="sigNotes">Notes (optional)</label><textarea id="sigNotes" class="textarea-input" rows="2">${sig?escapeHtml(sig.notes||""):""}</textarea></div><div style="display:flex;gap:8px;"><button type="submit" class="btn-primary">${sig?"Send Counter-Proposal":"Propose Nia Signature"}</button>${sig?`<button type="button" class="btn-ghost" id="cancelCounterBtn">Back</button>`:""}</div></form>`;
      if ($("cancelCounterBtn")) $("cancelCounterBtn").addEventListener("click", () => renderNiaSigModal(tid, false));
      $("proposeSigForm").addEventListener("submit", async e => { e.preventDefault(); const ref = sig ? sig.ref : "NIA-SIG-" + Math.random().toString(36).slice(2,8).toUpperCase(); await sb.from("nia_signatures").upsert({ conversation_id:tid, ref, place:$("sigPlace").value.trim(), meeting_dt:$("sigDt").value, notes:$("sigNotes").value.trim(), proposed_by:uid, agreed_by:[uid], signatures:{}, status:"proposed" }); await addNotification(partnerId, { type:"sig", category:"calls", refId:tid, text:`${state.user.name} ${sig?"updated":"proposed"} Nia Signature (${ref}).`, targetTab:"inbox" }); await loadPrivateUserData(); renderNiaSigModal(tid); renderDashboard(); showToast("Sent."); });
      return;
    }
    $("niaSigRefBadge").textContent = `Reference: ${sig.ref} · Status: ${sig.status.toUpperCase()}`;
    const iAgreed = (sig.agreed_by || []).includes(uid), otherAgreed = (sig.agreed_by || []).includes(partnerId), iSigned = Boolean(sig.signatures && sig.signatures[uid]);
    if (sig.status === "completed") {
      const myCopy = `${sig.ref}\nParticipants: ${state.user.name} & ${partner.name}\nSpot: ${sig.place}\nWhen: ${sig.meeting_dt}\nNotes: ${sig.notes || "Standard public safety"}\nSignatures:\n- ${sig.signatures[uid]?.name}\n- ${sig.signatures[partnerId]?.name}`;
      const friendMsg = `Safety Check-In (${sig.ref}): Meeting someone in public at ${sig.place} on ${sig.meeting_dt}.`;
      body.innerHTML = `<div class="settings-card" style="background:#ebf9f0;border-color:#bfe7cf;"><h3 style="color:#166c3c;">&#10003; Agreement Completed</h3><p style="font-size:.84rem;white-space:pre-line;">${escapeHtml(myCopy)}</p></div><div style="display:flex;flex-direction:column;gap:8px;"><button type="button" class="btn-primary" id="shareFriendSafetyBtn">&#128242; Share Safe Meetup Spot with a Trusted Friend</button><div style="display:flex;gap:8px;"><button type="button" class="btn-secondary" id="copySigBtn" style="flex:1;">Copy Agreement</button><button type="button" class="report-btn" id="reportSigBtn">Report</button></div></div>`;
      $("shareFriendSafetyBtn").addEventListener("click", () => shareSiteOrLink("Meetup Safety Check-In", friendMsg, friendMsg));
      $("copySigBtn").addEventListener("click", () => { navigator.clipboard?.writeText(myCopy).catch(()=>{}); showToast(`Copied ${sig.ref}.`); });
      $("reportSigBtn").addEventListener("click", () => { closeNiaSigModal(); openReportModal("signature", sig.ref, `Nia Signature ${sig.ref}`); });
      return;
    }
    body.innerHTML = `<div class="settings-card" style="margin-bottom:12px;"><div><strong>Place:</strong> ${escapeHtml(sig.place)}</div><div><strong>When:</strong> ${escapeHtml(sig.meeting_dt)}</div>${sig.notes?`<div><strong>Notes:</strong> ${escapeHtml(sig.notes)}</div>`:""}<div class="field-hint" style="margin-top:6px;">Agreed: ${iAgreed?"You ✓":"Pending"} · ${otherAgreed?`${escapeHtml(partner.name)} ✓`:"Waiting"}</div></div>${!iAgreed ? `<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn-primary" id="agreeSigBtn">Agree &amp; Confirm</button><button type="button" class="btn-secondary" id="editSigBtn">Counter-Propose</button><button type="button" class="btn-danger-soft" id="cancelSigBtn">Decline</button></div>` : (!otherAgreed ? `<p class="field-hint">Waiting for ${escapeHtml(partner.name)} to confirm.</p><div style="display:flex;gap:8px;margin-top:8px;"><button type="button" class="btn-secondary" id="editSigBtn">Edit</button><button type="button" class="btn-ghost" id="cancelSigBtn">Withdraw</button></div>` : (!iSigned ? `<form class="modal-form" id="signSigForm"><div class="field-group"><label class="field-label" for="mySigInput">Type your signature (${escapeHtml(state.user.name)})</label><input id="mySigInput" class="text-input" required/></div><button type="submit" class="btn-primary">Sign Agreement</button></form>` : `<p class="field-hint">You signed! Waiting for ${escapeHtml(partner.name)}'s signature.</p>`))}`;
    if ($("editSigBtn")) $("editSigBtn").addEventListener("click", () => renderNiaSigModal(tid, true));
    if ($("agreeSigBtn")) $("agreeSigBtn").addEventListener("click", async () => { const nextAg = [...new Set([...(sig.agreed_by||[]), uid])]; await sb.from("nia_signatures").update({ agreed_by:nextAg, status:"ready_to_sign" }).eq("conversation_id", tid); await addNotification(partnerId, { type:"sig", category:"calls", refId:tid, text:`${state.user.name} agreed to Nia Signature (${sig.ref}).`, targetTab:"inbox" }); await loadPrivateUserData(); renderNiaSigModal(tid); renderDashboard(); });
    if ($("cancelSigBtn")) $("cancelSigBtn").addEventListener("click", async () => { await sb.from("nia_signatures").delete().eq("conversation_id", tid); await loadPrivateUserData(); closeNiaSigModal(); renderDashboard(); showToast("Cancelled."); });
    if ($("signSigForm")) $("signSigForm").addEventListener("submit", async e => { e.preventDefault(); const nextSigs = { ...(sig.signatures||{}), [uid]:{ name:$("mySigInput").value.trim(), signedAt:Date.now() } }, done = Boolean(nextSigs[partnerId]); await sb.from("nia_signatures").update({ signatures:nextSigs, status:done?"completed":sig.status }).eq("conversation_id", tid); await addNotification(partnerId, { type:"sig", category:"calls", refId:tid, text:done?`Nia Signature ${sig.ref} completed!`:`${state.user.name} signed ${sig.ref}.`, targetTab:"inbox" }); await loadPrivateUserData(); renderNiaSigModal(tid); renderDashboard(); showToast(done?`${sig.ref} completed!`:"Signed."); });
  }

  /* INTRODUCTIONS & MOOD COMPOSER */
  const matchesAge = (a, r) => r === "any" ? true : r === "18-24" ? (a >= 18 && a <= 24) : r === "25-29" ? (a >= 25 && a <= 29) : r === "30-35" ? (a >= 30 && a <= 35) : a >= 36;
  const matchesUnifiedFilter = i => {
    if (state.introOnlineOnly && !isUserGenuinelyOnline(i)) return false;
    const t = String(i.text || "").toLowerCase();
    if (state.vibeChip === "no strings" && !t.includes("no strings") && !t.includes("hot night")) return false;
    if (state.vibeChip === "tonight" && !t.includes("tonight") && !t.includes("late") && !t.includes("come over")) return false;
    const f = state.introFilter; if (!matchesAge(i.age, f.age)) return false;
    if (f.kw && ![i.text, i.name, i.meeting_location, i.area, i.county].join(" ").toLowerCase().includes(f.kw.toLowerCase())) return false;
    if (f.county !== "all" && G.normalizeCountyName(i.county) !== f.county) return false;
    const q = f.area.trim().toLowerCase(); return q ? String(i.area || "").toLowerCase().includes(q) : true;
  };
  const renderMeetingDetails = (loc, dt) => { const l = (loc||"").trim(), d = (dt||"").trim(); return (!l && !d) ? "" : `<div class="meeting-details-box">${l?`<span class="meeting-detail-item"><strong>Location:</strong> ${escapeHtml(l)}</span>`:""}${d?`<span class="meeting-detail-item"><strong>Proposed meeting time:</strong> ${escapeHtml(d)}</span>`:""}</div>`; };
  const hasMessagedMember = recId => { if (!state.user || !recId) return null; const tid = buildThreadId(state.user.id, recId); return (state.messagesByThread[tid] || []).some(m => m.sender_id === state.user.id) ? tid : null; };

  function renderIntroCard(item, distanceBadgeHtml = "") {
    const uid = item.user_id || item.id, acc = getMember(uid) || item, cardText = item.text || item.intro_text || "Available nearby · Photos upon request only.";
    const exp = state.expandedTextIds.has(uid), trunc = cardText.length > 215, disp = (exp || !trunc) ? cardText : cardText.slice(0,210) + "...";
    const liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), replyOpen = state.user && state.activeReplyId === uid, rep = reportedSession.has(uid), messagedTid = hasMessagedMember(uid);
    const isFresh = item.published_at && (Date.now() - new Date(item.published_at).getTime()) < 86400000, canWave = isUserGenuinelyOnline(acc) && acc.allow_waves !== false && (!state.user || state.user.id !== uid);
    const card = document.createElement("article"); card.className = `intro-card${state.highlightedId===uid?" is-highlighted":""}`; card.dataset.introId = uid;
    card.innerHTML = `<div class="intro-profile-zone" data-act="prof"><div class="intro-meta"><div><button type="button" class="intro-author-btn">${escapeHtml(item.name)}, ${item.age}</button><span class="hover-view-hint">View Profile &rarr;</span><div class="intro-sub-row"><span class="intro-location-line">${escapeHtml(G.formatAuthorLocation(item))}</span>${getVerificationBadgeHtml(uid)}${isFresh?`<span class="fresh-pill">Active Today</span>`:""}${distanceBadgeHtml}${getPresenceHtml(acc)}</div></div><div style="display:flex;align-items:center;gap:6px;">${messagedTid?`<button type="button" class="messaged-pill" data-act="go-msg">Messaged &#10003;</button>`:""}<span class="intro-published">${item.published_at?escapeHtml(formatRelativeTime(item.published_at)):"Member"}</span></div></div><p class="intro-text">${escapeHtml(disp)}</p></div>
      ${trunc?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less":"Read More"}</button>`:""}
      ${renderMeetingDetails(item.meeting_location,item.meeting_datetime)}
      ${state.justMessagedCardId === uid ? `<div style="margin:6px 0;"><button type="button" class="messaged-pill" data-act="go-msg">Message sent — Open in Inbox &rarr;</button></div>` : ""}
      <div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button>${canWave?`<button type="button" class="action-btn" data-act="wave">&#128075; Wave</button>`:""}<button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Favourited":"&#9734; Favourite"}</button></div><div class="actions-right"><button type="button" class="report-btn${rep?" is-reported":""}" data-act="rep" ${rep?"disabled":""}>${rep?"Reported &#10003;":"Report"}</button></div></div>
      ${replyOpen?`<form class="reply-box" data-act="srep"><span class="reply-box-title">Private reply to ${escapeHtml(item.name)}</span><textarea class="textarea-input" rows="2" placeholder="Write a warm, respectful message..." required style="margin-top:6px;"></textarea><p class="form-error" data-act="rerr"></p><div class="reply-box-actions"><button type="submit" class="btn-primary" data-act="rbtn">Send Private Message</button><button type="button" class="btn-ghost" data-act="crep">Cancel</button></div></form>`:""}`;
    card.querySelector('[data-act="prof"]').addEventListener("click", e => { if (!e.target.closest('[data-act="go-msg"]')) openMemberProfileModal(acc); });
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal(acc));
    if (card.querySelector('[data-act="rm"]')) card.querySelector('[data-act="rm"]').addEventListener("click", () => { exp ? state.expandedTextIds.delete(uid) : state.expandedTextIds.add(uid); renderSections(); renderNearbyResults(); });
    card.querySelectorAll('[data-act="go-msg"]').forEach(gm => gm.addEventListener("click", e => { e.stopPropagation(); state.activeThreadId = messagedTid || state.justMessagedTid; state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
    card.querySelector('[data-act="like"]').addEventListener("click", async () => { await toggleMemberLike(item); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="reply"]').addEventListener("click", () => handleReplyClick(item));
    if (card.querySelector('[data-act="wave"]')) card.querySelector('[data-act="wave"]').addEventListener("click", () => sendDirectWave(acc));
    card.querySelector('[data-act="fav"]').addEventListener("click", () => toggleFavourite(item));
    if (!rep) card.querySelector('[data-act="rep"]').addEventListener("click", () => openReportModal("introduction", uid, `${item.name}'s profile/intro`));
    const rf = card.querySelector('[data-act="srep"]');
    if (rf) {
      rf.querySelector('[data-act="crep"]').addEventListener("click", () => { state.activeReplyId = null; renderSections(); renderNearbyResults(); });
      rf.addEventListener("submit", async e => { e.preventDefault(); if (state.isSendingMessage) return; const ta = rf.querySelector("textarea"), err = rf.querySelector('[data-act="rerr"]'), btn = rf.querySelector('[data-act="rbtn"]'); state.isSendingMessage = true; btn.disabled = true; btn.textContent = "Sending..."; const res = await sendPrivateMessage({ recipientId:uid, text:ta.value.trim() }); state.isSendingMessage = false; btn.disabled = false; btn.textContent = "Send Private Message"; if (!res.ok) { err.textContent = res.error; err.classList.add("is-visible"); return; } state.activeReplyId = null; state.justMessagedCardId = uid; state.justMessagedTid = res.threadId; renderSections(); renderNearbyResults(); showToast(`Sent to ${item.name}!`); });
    }
    return card;
  }

  function renderSections() {
    const loggedIn = Boolean(state.user); $("guestGenderBar").hidden = loggedIn; $("introOnlineOnlyBtn").classList.toggle("is-active", state.introOnlineOnly);
    document.querySelectorAll("[data-vibe-chip]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-vibe-chip") === state.vibeChip));
    document.querySelectorAll("[data-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-guest-gender") === state.guestGender));
    if (loggedIn) { const ug = G.normalizeGender(state.user.gender); $("menSection").hidden = ug === "male"; $("womenSection").hidden = ug === "female"; }
    else if (state.guestGender !== "all") { $("menSection").hidden = state.guestGender !== "male"; $("womenSection").hidden = state.guestGender !== "female"; }
    else { $("menSection").hidden = false; $("womenSection").hidden = false; }
    const activeAll = state.introductions.filter(i => !i.paused && !i.paused_all && (!i.expires_at || new Date(i.expires_at).getTime() > Date.now()) && !state.myBlocks.has(i.user_id));
    [["male",$("menSection"),$("menList"),$("menCount"),$("menLoadMoreWrap"),$("menLoadMoreBtn")],["female",$("womenSection"),$("womenList"),$("womenCount"),$("womenLoadMoreWrap"),$("womenLoadMoreBtn")]].forEach(([g, sec, listEl, cntEl, lmWrap, lmBtn]) => {
      if (sec.hidden) return;
      const items = activeAll.filter(i => G.normalizeGender(i.gender) === g && matchesUnifiedFilter(i)), vis = items.slice(0, state.limits[g]);
      cntEl.textContent = items.length; listEl.innerHTML = "";
      if (!items.length) { listEl.innerHTML = `<div class="section-empty-box"><p>No ${g==="male"?"men's":"women's"} introductions yet — be the first to post your vibe!</p></div>`; lmWrap.hidden = true; return; }
      vis.forEach(i => listEl.appendChild(renderIntroCard(i)));
      const rem = items.length - vis.length; lmWrap.hidden = rem <= 0; if (rem > 0) lmBtn.textContent = `Show More (${rem} remaining)`;
    });
  }
  function clearIntroFilters() { state.limits.male = PAGE_SIZE; state.limits.female = PAGE_SIZE; state.introFilter = { kw:"", age:"any", county:"all", area:"" }; $("introKeywordFilter").value = ""; $("introAgeFilter").value = "any"; $("introCountyFilter").value = "all"; $("introAreaFilter").value = ""; $("introActiveFilterBar").hidden = true; renderSections(); }
  $("toggleIntroFiltersBtn").addEventListener("click", () => { $("introFilterPanel").hidden = !$("introFilterPanel").hidden; });
  $("introFilterForm").addEventListener("submit", e => { e.preventDefault(); state.introFilter = { kw:$("introKeywordFilter").value.trim(), age:$("introAgeFilter").value, county:$("introCountyFilter").value, area:$("introAreaFilter").value.trim() }; renderSections(); });
  $("introClearFiltersBtn").addEventListener("click", clearIntroFilters); $("introClearBarBtn").addEventListener("click", clearIntroFilters);
  document.querySelectorAll("[data-vibe-chip]").forEach(b => b.addEventListener("click", () => { state.vibeChip = b.getAttribute("data-vibe-chip"); renderSections(); }));
  $("introOnlineOnlyBtn").addEventListener("click", () => { state.introOnlineOnly = !state.introOnlineOnly; renderSections(); });
  document.querySelectorAll("[data-guest-gender]").forEach(b => b.addEventListener("click", () => { state.guestGender = b.getAttribute("data-guest-gender"); renderSections(); }));
  $("menLoadMoreBtn").addEventListener("click", () => { state.limits.male += PAGE_SIZE; renderSections(); }); $("womenLoadMoreBtn").addEventListener("click", () => { state.limits.female += PAGE_SIZE; renderSections(); });

  const formatMeetingDT = v => { if (!v) return ""; const d = new Date(v); return isNaN(d.getTime()) ? v : d.toLocaleString("en-KE", { weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", hour12:true }); };
  $("toggleMoodComposerBtn").addEventListener("click", () => { state.composerOpen = !state.composerOpen; renderMoodArea(); });
  function renderMoodArea() {
    const existing = getMyExistingIntro(); $("moodPrivacyBanner").hidden = !state.user;
    if (state.user && existing && !state.isEditingMyIntro) {
      $("moodSectionBadge").textContent = "Your Story"; $("moodSectionTitle").textContent = "You have shared your introduction";
      $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true;
      $("myStoryPreviewText").textContent = existing.text;
      const isExp = Boolean(existing.expires_at && Date.now() > new Date(existing.expires_at).getTime()), isPaused = existing.paused || state.user.paused_all;
      $("myStoryStatusPill").textContent = isExp ? "Expired (Tap Edit)" : (isPaused ? "Paused (Hidden)" : "Live");
      $("myStoryStatusPill").classList.toggle("is-paused", isExp || isPaused);
      $("myStoryMeetingDetails").innerHTML = renderMeetingDetails(existing.meeting_location, existing.meeting_datetime); return;
    }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro; $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Your Vibe";
    $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro; $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen); $("publishIntroBtn").textContent = state.isEditingMyIntro ? "Save Changes" : "Publish introduction";
    if (!$("moodComposerBody").hidden) { renderMoodGrid(); renderMoodPreview(); }
  }
  function renderMoodGrid() { $("moodGrid").innerHTML = ""; MOOD_TEMPLATES.forEach(tpl => { const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button"; b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`; b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":tpl.isCustom?"Write":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}${tpl.subtext?`<span class="mood-card-sub">${escapeHtml(tpl.subtext)}</span>`:""}</div>`; b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; $("customMessageError").classList.remove("is-visible"); renderMoodGrid(); renderMoodPreview(); if (tpl.isCustom) setTimeout(() => $("customMessageInput").focus(), 70); else $("previewPanel").scrollIntoView({ behavior:"smooth", block:"nearest" }); }); $("moodGrid").appendChild(b); }); }
  function renderMoodPreview() { const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) { $("moodFollowup").hidden = true; return; } $("moodFollowup").hidden = false; const isC = Boolean(sel.isCustom); $("customMessagePanel").hidden = !isC; $("customMessageInput").value = state.customMessage; $("customCharCount").textContent = `${state.customMessage.length} / 600`; $("meetingLocationInput").value = state.meetingLocation; $("meetingDateTimeInput").value = state.meetingDateTime; $("clearMeetingDateTimeBtn").hidden = !state.meetingDateTime; $("introDurationSelect").value = state.duration || "7d"; const t = state.user ? `${escapeHtml(state.user.name)}, ${state.user.age}` : "Your Nickname, Age", l = state.user ? escapeHtml(G.formatAuthorLocation(state.user)) : "Your County · Your Area", cTrim = state.customMessage.trim(), msg = isC ? (cTrim || "Your custom message...") : sel.text; $("previewPublicCard").innerHTML = `<div class="intro-meta"><div><div class="intro-author-btn" style="cursor:default;">${t}</div><div class="intro-sub-row"><span class="intro-location-line">${l}</span></div></div><span class="intro-published">Just now</span></div><p class="intro-text">${escapeHtml(msg)}</p>${renderMeetingDetails(state.meetingLocation,formatMeetingDT(state.meetingDateTime))}`; }
  function startEditingExistingStory() { const ex = getMyExistingIntro(); if (!ex) return; state.isEditingMyIntro = true; state.composerOpen = true; state.selectedTemplateId = ex.template_id || "custom"; if (state.selectedTemplateId === "custom") state.customMessage = ex.text; state.meetingLocation = ex.meeting_location || ""; state.meetingDateTime = ex.raw_meeting_datetime || ""; state.duration = ex.duration || "7d"; renderMoodArea(); $("moodSection").scrollIntoView({ behavior:"smooth" }); }
  $("editExistingStoryBtn").addEventListener("click", startEditingExistingStory); $("manageStoryInDashBtn").addEventListener("click", () => { state.activeDashTab = "myintros"; navigateTo("dashboard"); }); $("cancelEditIntroBtn").addEventListener("click", () => { state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; renderMoodArea(); });
  $("customMessageInput").addEventListener("input", () => { state.customMessage = $("customMessageInput").value; $("customMessageError").classList.remove("is-visible"); renderMoodPreview(); }); $("meetingLocationInput").addEventListener("input", () => { state.meetingLocation = $("meetingLocationInput").value; renderMoodPreview(); }); $("meetingDateTimeInput").addEventListener("input", () => { state.meetingDateTime = $("meetingDateTimeInput").value; renderMoodPreview(); }); $("introDurationSelect").addEventListener("change", () => { state.duration = $("introDurationSelect").value; }); $("clearMeetingDateTimeBtn").addEventListener("click", () => { state.meetingDateTime = ""; $("meetingDateTimeInput").value = ""; renderMoodPreview(); }); $("cancelMoodSelectionBtn").addEventListener("click", () => { state.selectedTemplateId = null; state.composerOpen = false; renderMoodArea(); }); $("editSelectionBtn").addEventListener("click", () => $("moodGrid").scrollIntoView({ behavior:"smooth", block:"center" })); $("changeDetailsBtn").addEventListener("click", () => { $("meetingDetailsPanel").scrollIntoView({ behavior:"smooth", block:"center" }); setTimeout(() => $("meetingLocationInput").focus(), 180); });
  async function publishSelectedIntroduction(payload) {
    if (state.isPublishing) return; const tpl = MOOD_TEMPLATES.find(t => t.id === payload.templateId); if (!tpl) return; const msg = tpl.isCustom ? payload.customMessage.trim() : tpl.text;
    state.isPublishing = true; $("publishIntroBtn").disabled = true; $("publishIntroBtn").textContent = "Publishing...";
    const now = Date.now(), dur = payload.duration || "7d", expiresAt = dur === "24h" ? new Date(now+864e5).toISOString() : dur === "3d" ? new Date(now+2592e5).toISOString() : dur === "7d" ? new Date(now+6048e5).toISOString() : null;
    const { error } = await sb.from("introductions").upsert({ user_id:state.user.id, text:msg, template_id:payload.templateId, meeting_location:(payload.meetingLocation||"").trim(), meeting_datetime:formatMeetingDT(payload.meetingDateTime), raw_meeting_datetime:payload.meetingDateTime||"", duration:dur, expires_at:expiresAt, paused:Boolean(state.user.paused_all), published_at:new Date().toISOString() }, { onConflict:"user_id" });
    state.isPublishing = false; $("publishIntroBtn").disabled = false; $("publishIntroBtn").textContent = "Publish introduction";
    if (error) { showToast(error.message); return; }
    state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; await loadPublicData(); renderMoodArea(); renderSections(); showToast("Introduction published!");
  }
  $("publishIntroBtn").addEventListener("click", () => { if (!state.selectedTemplateId) { showToast("Select an option first."); return; } if (state.selectedTemplateId === "custom") { const tr = state.customMessage.trim(); if (tr.length < 15 || G.containsBlockedContactInfo(tr)) { $("customMessageError").textContent = "Write 15+ characters with no phone numbers, emails, or links."; $("customMessageError").classList.add("is-visible"); return; } } const pl = { templateId:state.selectedTemplateId, customMessage:state.customMessage.trim(), meetingLocation:state.meetingLocation.trim(), meetingDateTime:state.meetingDateTime, duration:state.duration }; if (!state.user) { state.pendingAction = { type:"publish_template", payload:pl }; openSignInModal("Sign in or create an account to publish."); return; } publishSelectedIntroduction(pl); });

  /* PEOPLE NEAR YOU */
  $("toggleNearLocBtn").addEventListener("click", () => { $("nearManualForm").hidden = !$("nearManualForm").hidden; }); $("closeNearManualBtn").addEventListener("click", () => { $("nearManualForm").hidden = true; });
  $("requestGpsBtn").addEventListener("click", () => { const err = $("nearGpsError"); err.classList.remove("is-visible"); if (!navigator.geolocation) { err.textContent = "Geolocation not supported."; err.classList.add("is-visible"); return; } $("requestGpsBtn").disabled = true; $("requestGpsBtn").textContent = "Locating..."; navigator.geolocation.getCurrentPosition(async pos => { const lat = pos.coords.latitude, lng = pos.coords.longitude, rev = await G.reverseGeocode(lat, lng); state.nearDiscovery = { mode:"gps", coords:{ lat, lng }, label:[rev.area, G.formatCountyLabel(rev.county)].filter(Boolean).join(", "), manualCounty:"", manualArea:"" }; if (state.user && state.user.allow_nearby_discovery !== false) await sb.rpc("upsert_my_location", { p_lat:lat, p_lng:lng }); await loadNearbyMembersRpc(); $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Use GPS"; renderNearbyResults(); showToast("Updated nearby location."); }, () => { $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Use GPS"; err.textContent = "GPS denied — use Explore Location instead."; err.classList.add("is-visible"); }, { enableHighAccuracy:false, timeout:10000 }); });
  $("nearManualForm").addEventListener("submit", async e => { e.preventDefault(); const county = G.normalizeCountyName($("nearManualCounty").value), area = $("nearManualArea").value.trim(), geo = await G.geocodeDestination("Kenya", county, area); if (!geo) { showToast("Could not locate destination."); return; } state.nearDiscovery = { mode:"manual", coords:{ lat:geo.lat, lng:geo.lng }, label:[area, G.formatCountyLabel(county)].filter(Boolean).join(", "), manualCounty:county, manualArea:area }; $("nearManualForm").hidden = true; await loadNearbyMembersRpc(); renderNearbyResults(); });
  $("nearQuickClearBtn").addEventListener("click", async () => { state.nearDiscovery = { mode:"none", coords:null, label:"", manualCounty:"", manualArea:"" }; await loadNearbyMembersRpc(); renderNearbyResults(); });
  async function syncNearFilters() { state.nearFilters = { dist:$("nearDistFilter").value, age:$("nearAgeFilter").value, onlineOnly:$("nearOnlineOnlyCheck").checked }; await loadNearbyMembersRpc(); renderNearbyResults(); }
  ["nearDistFilter","nearAgeFilter","nearOnlineOnlyCheck"].forEach(id => $(id).addEventListener("change", syncNearFilters));
  document.querySelectorAll("[data-near-guest-gender]").forEach(b => b.addEventListener("click", () => { state.nearGuestGender = b.getAttribute("data-near-guest-gender"); renderNearbyResults(); }));
  $("nearResetFiltersBtn").addEventListener("click", async () => { $("nearDistFilter").value = "25"; $("nearAgeFilter").value = "any"; $("nearOnlineOnlyCheck").checked = false; await syncNearFilters(); });
  $("nearPhotoLoadMoreBtn").addEventListener("click", () => { state.limits.nearPhotos += PHOTO_PAGE_SIZE; renderNearbyResults(); }); $("nearLoadMoreBtn").addEventListener("click", () => { state.limits.nearby += PAGE_SIZE; renderNearbyResults(); });

  function renderNearbyResults() {
    const mode = state.nearDiscovery.mode, loggedIn = Boolean(state.user);
    $("nearGuestGenderBar").hidden = loggedIn; $("nearQuickClearBtn").hidden = mode === "none";
    $("nearActiveModeLabel").textContent = mode === "gps" ? `📍 GPS Active: ${state.nearDiscovery.label}` : mode === "manual" ? `✈️ Exploring: ${state.nearDiscovery.label} (profile unchanged)` : "Showing opposite-gender members — tap Use GPS or Explore Location.";
    const photoGrid = $("nearPhotoGrid"), listEl = $("nearResultsList"), targetGender = loggedIn ? (G.normalizeGender(state.user.gender)==="male"?"female":"male") : state.nearGuestGender;
    const filtered = state.nearbyMembers.filter(m => (targetGender === "all" || G.normalizeGender(m.gender) === targetGender) && matchesAge(m.age, state.nearFilters.age) && (!state.nearFilters.onlineOnly || isUserGenuinelyOnline(m)));
    const photoMembers = filtered.filter(m => Boolean(m.profile_photo_path) && m.profile_pic_visibility === "nearby"), visPhotos = photoMembers.slice(0, state.limits.nearPhotos), remPhotos = photoMembers.length - visPhotos.length;
    $("nearPhotoCount").textContent = photoMembers.length; photoGrid.innerHTML = "";
    if (!photoMembers.length) { $("nearPhotoLoadMoreWrap").hidden = true; photoGrid.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No nearby photo cards match right now.</p></div>`; }
    else {
      visPhotos.forEach(item => {
        const card = document.createElement("div"); card.className = "badoo-card"; const online = isUserGenuinelyOnline(item), showDot = online && item.show_online_status !== false, distTxt = item.distance_km !== null ? G.formatDistanceLabel(item.distance_km) : G.formatAuthorLocation(item), canWave = loggedIn && online && item.allow_waves !== false;
        card.innerHTML = `<img src="${getPublicMediaUrl(item.profile_photo_path)}" class="badoo-card-img${!loggedIn?" is-blurred":""}" alt="${escapeHtml(item.name)}" loading="lazy"/>${!loggedIn?`<span class="badoo-lock-pill">&#128274; Sign up free to view</span>`:""}<div class="badoo-overlay"><div class="badoo-top-badges">${showDot?`<span class="badoo-online-badge"><span class="presence-dot" style="background:#fff;"></span>Online</span>`:`<span></span>`}${item.verification_status==="verified"?`<span class="verified-pill">&#10003;</span>`:""}</div><div class="badoo-name">${loggedIn?`${escapeHtml(item.name)}, ${item.age}`:`Member, ${item.age}`}</div><div class="badoo-meta">${escapeHtml(distTxt)}</div>${(loggedIn&&item.intro_text)?`<div class="badoo-vibe-tag">${escapeHtml(item.intro_text)}</div>`:""}${loggedIn?`<div class="badoo-btn-row">${canWave?`<button type="button" class="badoo-mini-btn is-primary" data-bw>&#128075; Wave</button>`:""}<button type="button" class="badoo-mini-btn" data-bp>Profile</button></div>`:""}</div>`;
        card.addEventListener("click", e => { if (!loggedIn) { state.pendingAction = { type:"open_nearby_profile", memberId:item.id }; openRegisterModal("Create a free 18+ account to view this member's profile & photo."); return; } if (e.target.closest("[data-bw]")) { e.stopPropagation(); sendDirectWave(item); return; } openMemberProfileModal(item); });
        photoGrid.appendChild(card);
      });
      $("nearPhotoLoadMoreWrap").hidden = remPhotos <= 0; if (remPhotos > 0) $("nearPhotoLoadMoreBtn").textContent = `Show More Photos (${remPhotos} remaining)`;
    }
    const discreet = filtered.filter(m => !m.profile_photo_path || m.profile_pic_visibility !== "nearby"), vis = discreet.slice(0, state.limits.nearby), rem = discreet.length - vis.length;
    $("nearCount").textContent = discreet.length; listEl.innerHTML = "";
    if (!discreet.length) { $("nearLoadMoreWrap").hidden = true; listEl.innerHTML = `<div class="section-empty-box"><p>No discreet nearby members match these filters.</p></div>`; return; }
    vis.forEach(item => { const badge = item.distance_km !== null ? `<span class="dist-pill">${escapeHtml(G.formatDistanceLabel(item.distance_km))}</span>` : `<span class="dist-pill is-area">Area match (GPS off)</span>`; listEl.appendChild(renderIntroCard(item, badge)); });
    $("nearLoadMoreWrap").hidden = rem <= 0; if (rem > 0) $("nearLoadMoreBtn").textContent = `Show More (${rem} remaining)`;
  }

  /* MINGLE & DISCUSS */
  $("toggleMingleNewBtn").addEventListener("click", () => { if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to start a discussion."); return; } $("mingleNewForm").hidden = !$("mingleNewForm").hidden; });
  $("cancelMingleNewBtn").addEventListener("click", () => { $("mingleNewForm").hidden = true; });
  $("mingleNewPicInput").addEventListener("change", () => { $("mingleNewPicCheckWrap").hidden = !$("mingleNewPicInput").files[0]; });
  $("mingleGuestSignIn").addEventListener("click", () => openSignInModal("Sign in to message or attach pictures."));
  $("mingleShowAllBtn").addEventListener("click", () => { state.mingleFilterMode = "all"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowJoinedBtn").addEventListener("click", () => { state.mingleFilterMode = "joined"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowFavsBtn").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to view saved discussions."); return; } state.mingleFilterMode = "favs"; state.activeMingleId = null; renderMingle(); });
  $("mingleBackBtn").addEventListener("click", () => { state.activeMingleId = null; pushAppHistory(); renderMingle(); });
  $("mingleSearchInput").addEventListener("input", () => { state.mingleSearch = $("mingleSearchInput").value.trim().toLowerCase(); renderMingle(); });
  $("mingleFilterCounty").addEventListener("change", renderMingle); $("mingleFilterTopic").addEventListener("change", renderMingle);
  $("mingleNewForm").addEventListener("submit", async e => {
    e.preventDefault(); const err = $("mingleNewError"); err.classList.remove("is-visible"); if (!state.user) { openSignInModal("Sign in first."); return; }
    const title = $("mingleNewTitle").value.trim(), body = $("mingleNewBody").value.trim(), pic = $("mingleNewPicInput").files[0];
    if (G.containsBlockedContactInfo(title + " " + body)) { err.textContent = "Phone numbers, emails, and links are blocked publicly."; err.classList.add("is-visible"); return; }
    let photoPath = ""; if (pic) { if (!$("mingleNewPicCheck").checked) { err.textContent = "Tick safe picture check."; err.classList.add("is-visible"); return; } photoPath = await uploadToBucket("nia-public", `${state.user.id}/mingle_${Date.now()}.jpg`, await compressImageBlob(pic)); }
    const { data, error } = await sb.from("mingle_topics").insert({ author_id:state.user.id, author_name:state.user.name, county:G.normalizeCountyName($("mingleNewCounty").value), topic:$("mingleNewTopic").value, title, body, photo_path:photoPath, admins:[state.user.id], participants:[state.user.id] }).select().single();
    if (error) { err.textContent = error.message; err.classList.add("is-visible"); return; }
    e.target.reset(); $("mingleNewPicCheckWrap").hidden = true; $("mingleNewForm").hidden = true; await loadPublicData(); state.activeMingleId = data.id; pushAppHistory(); renderMingle(); showToast("Discussion started!");
  });

  function renderMingle() {
    const fc = $("mingleFilterCounty").value, ft = $("mingleFilterTopic").value, q = state.mingleSearch, uid = state.user?.id;
    const allTopics = state.mingleTopics.filter(t => !state.myBlocks.has(t.author_id));
    $("mingleJoinedCount").textContent = uid ? allTopics.filter(t => (t.participants || []).includes(uid)).length : 0; $("mingleFavCount").textContent = uid ? allTopics.filter(t => state.myFavourites.has(t.id)).length : 0;
    $("mingleShowAllBtn").classList.toggle("is-active", state.mingleFilterMode === "all"); $("mingleShowJoinedBtn").classList.toggle("is-active", state.mingleFilterMode === "joined"); $("mingleShowFavsBtn").classList.toggle("is-active", state.mingleFilterMode === "favs");
    if (state.activeMingleId) {
      const topic = allTopics.find(x => x.id === state.activeMingleId);
      if (!topic) { state.activeMingleId = null; }
      else {
        $("mingleListView").hidden = true; $("mingleDetailView").hidden = false; $("mingleGuestBar").hidden = Boolean(state.user);
        const iAmAuthor = Boolean(uid && uid === topic.author_id), iAmAdmin = Boolean(uid && (iAmAuthor || (topic.admins||[]).includes(uid) || state.user?.is_admin)), iJoined = Boolean(uid && (topic.participants||[]).includes(uid)), iKicked = Boolean(uid && (topic.kicked||[]).includes(uid)), likes = topic.likes || [], iLiked = Boolean(uid && likes.includes(uid)), comments = (topic.comments||[]).filter(c => !state.myBlocks.has(c.author_id)), det = $("mingleDetailContent");
        det.innerHTML = `<article class="mingle-detail-card"><div class="intro-meta"><div><h2 style="font-family:Fraunces,serif;font-size:1.35rem;color:var(--plum-deep);">${escapeHtml(topic.title)}</h2><div class="intro-sub-row"><span class="intro-location-line">By ${escapeHtml(topic.author_name)} · ${escapeHtml(G.formatCountyLabel(topic.county))}</span>${getVerificationBadgeHtml(topic.author_id)}<span class="cat-pill">${escapeHtml(topic.topic)}</span><span class="presence-pill">&#128101; ${(topic.participants||[]).length}</span><span class="intro-published">${formatRelativeTime(topic.created_at)}</span></div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-secondary" id="detShareTopicBtn" style="padding:5px 11px;font-size:.75rem;">&#128279; Share</button><button type="button" class="report-btn" id="detRepBtn">Report</button></div></div><p class="intro-text" style="font-size:.94rem;margin:10px 0;">${escapeHtml(topic.body)}</p>${topic.photo_path?`<img src="${getPublicMediaUrl(topic.photo_path)}" class="mingle-pic-preview" id="detTopicPhoto"/>`:""}<div class="actions-left" style="padding-bottom:12px;border-bottom:1px solid var(--border-warm);"><button type="button" class="btn-primary" id="detJoinBtn" style="padding:6px 14px;font-size:.78rem;">${iJoined?"Joined &#10003;":"Join Discussion"}</button><button type="button" class="action-btn${iLiked?" is-liked":""}" id="detLikeBtn">${iLiked?"&#9829; Liked":"&#9825; Like"} (${likes.length})</button>${(!uid||uid!==topic.author_id)?`<button type="button" class="action-btn action-btn--reply" id="detPmAuthor">Message ${escapeHtml(topic.author_name)}</button>`:""}</div>${iAmAdmin?`<div class="mingle-admin-bar"><strong style="font-size:.82rem;color:var(--plum-deep);">Admin Controls</strong><button type="button" class="btn-danger-soft" id="deleteTopicBtn">Remove Topic</button></div>`:""}<h3 style="font-family:Fraunces,serif;font-size:1.05rem;color:var(--plum-deep);margin-top:14px;">Replies (${comments.length})</h3><div class="mingle-comment-list">${!comments.length?`<p class="field-hint">No replies yet!</p>`:comments.map(c=>`<div class="mingle-comment"><div class="mingle-comment-top"><strong>${escapeHtml(c.author_name)} ${c.is_guest?`<span class="guest-pill">Guest</span>`:(isMemberVerified(c.author_id)?"✓":"")} · <span style="font-weight:400;font-size:.72rem;color:var(--text-muted);">${formatRelativeTime(c.created_at)}</span></strong><div style="display:flex;gap:8px;">${(!c.is_guest&&(!uid||uid!==c.author_id))?`<button type="button" class="text-link-btn" data-pm-mc="${c.author_id}" data-pm-nm="${escapeHtml(c.author_name)}">Message</button>`:""}${iAmAdmin?`<button type="button" class="btn-danger-soft" data-rm-mc="${c.id}" data-rm-auth="${c.author_id||""}" style="padding:2px 8px;font-size:.7rem;">Remove</button>`:""}<button type="button" class="report-btn" data-rep-mc="${c.id}">Report</button></div></div><div>${escapeHtml(c.text)}</div>${c.photo_path?`<img src="${getPublicMediaUrl(c.photo_path)}" class="mingle-pic-preview" data-zoom-pic="${getPublicMediaUrl(c.photo_path)}"/>`:""}</div>`).join("")}</div>${iKicked?`<div class="ended-banner">Removed from this discussion.</div>`:`<form class="reply-box" id="mingleDetailReplyForm" style="margin-top:14px;">${!state.user?`<div class="two-col" style="margin-bottom:8px;"><input id="guestReplyName" class="text-input" placeholder="Your Guest Nickname" required/><label style="display:flex;align-items:center;gap:6px;font-size:.78rem;font-weight:600;"><input type="checkbox" id="guestAge18Check" required/> I confirm I am 18+</label></div>`:""}<div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="mingleDetailInput" class="text-input" style="flex:1;min-width:190px;" placeholder="Write a reply (no phone numbers, links, or illegal content)..." required/><button type="submit" class="btn-primary">Post Reply</button></div>${state.user?`<div style="margin-top:8px;"><label class="pill-action-btn" style="cursor:pointer;">&#128247; Attach Picture (No Video)<input type="file" id="mingleReplyPicInput" accept="image/*" hidden/></label> <label id="mingleReplyPicCheckWrap" hidden style="font-size:.74rem;color:var(--plum-main);margin-left:6px;"><input type="checkbox" id="mingleReplyPicCheck"/> Safe image (18+, no nudity/numbers)</label></div>`:""}</form>`}</article>`;
        if ($("detTopicPhoto")) $("detTopicPhoto").addEventListener("click", () => openLightbox(getPublicMediaUrl(topic.photo_path), topic.title));
        det.querySelectorAll("[data-zoom-pic]").forEach(im => im.addEventListener("click", () => openLightbox(im.getAttribute("data-zoom-pic"), "Discussion picture")));
        if ($("mingleReplyPicInput")) $("mingleReplyPicInput").addEventListener("change", () => { $("mingleReplyPicCheckWrap").hidden = !$("mingleReplyPicInput").files[0]; });
        $("detShareTopicBtn").addEventListener("click", () => shareSiteOrLink(topic.title, `Join this Nia Connect discussion: ${topic.title}`, `${window.location.href.split("#")[0]}#mingle=${topic.id}`));
        $("detRepBtn").addEventListener("click", () => openReportModal("mingle", topic.id, `Discussion: ${topic.title}`));
        $("detJoinBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal("Sign in to join."); return; } const set = new Set(topic.participants||[]); (set.has(uid)&&uid!==topic.author_id) ? set.delete(uid) : set.add(uid); await sb.from("mingle_topics").update({ participants:[...set] }).eq("id", topic.id); await loadPublicData(); renderMingle(); });
        $("detLikeBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal("Sign in to like."); return; } const set = new Set(topic.likes||[]); set.has(uid) ? set.delete(uid) : set.add(uid); await sb.from("mingle_topics").update({ likes:[...set] }).eq("id", topic.id); await loadPublicData(); renderMingle(); });
        if ($("deleteTopicBtn")) $("deleteTopicBtn").addEventListener("click", () => openConfirmModal("Remove Topic?", "Delete this discussion?", async () => { await sb.from("mingle_topics").delete().eq("id", topic.id); state.activeMingleId = null; await loadPublicData(); renderMingle(); }, "Remove"));
        if ($("detPmAuthor")) $("detPmAuthor").addEventListener("click", async () => { if (!state.user) { openSignInModal("Sign in to message."); return; } const res = await sendPrivateMessage({ recipientId:topic.author_id, text:`Hi ${topic.author_name}, saw "${topic.title}".` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
        det.querySelectorAll("[data-pm-mc]").forEach(b => b.addEventListener("click", async () => { if (!state.user) { openSignInModal("Sign in to message."); return; } const res = await sendPrivateMessage({ recipientId:b.getAttribute("data-pm-mc"), text:`Hi ${b.getAttribute("data-pm-nm")}, saw your reply in "${topic.title}".` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
        det.querySelectorAll("[data-rm-mc]").forEach(b => b.addEventListener("click", async () => { const cid = b.getAttribute("data-rm-mc"), auth = b.getAttribute("data-rm-auth"); await sb.from("mingle_comments").delete().eq("id", cid); if (auth && auth !== topic.author_id) await sb.from("mingle_topics").update({ kicked:[...new Set([...(topic.kicked||[]), auth])], participants:(topic.participants||[]).filter(x => x !== auth) }).eq("id", topic.id); await loadPublicData(); renderMingle(); showToast("Removed."); }));
        det.querySelectorAll("[data-rep-mc]").forEach(b => b.addEventListener("click", () => openReportModal("mingle_comment", b.getAttribute("data-rep-mc"), "Discussion reply")));
        if ($("mingleDetailReplyForm")) $("mingleDetailReplyForm").addEventListener("submit", async e => { e.preventDefault(); const txt = $("mingleDetailInput").value.trim(); if (G.containsBlockedContactInfo(txt)) { showToast("Phone numbers, emails, and links are blocked."); return; } const isGuest = !state.user, aName = state.user ? state.user.name : ($("guestReplyName").value.trim() || "Guest"); let rPath = ""; if (state.user && $("mingleReplyPicInput") && $("mingleReplyPicInput").files[0]) { if (!$("mingleReplyPicCheck").checked) { showToast("Tick safe image confirmation."); return; } rPath = await uploadToBucket("nia-public", `${state.user.id}/reply_${Date.now()}.jpg`, await compressImageBlob($("mingleReplyPicInput").files[0])); } await sb.from("mingle_comments").insert({ topic_id:topic.id, author_id:state.user?state.user.id:null, author_name:aName, is_guest:isGuest, text:txt, photo_path:rPath }); if (state.user) await sb.from("mingle_topics").update({ participants:[...new Set([...(topic.participants||[]), state.user.id])] }).eq("id", topic.id); await loadPublicData(); renderMingle(); });
        return;
      }
    }
    $("mingleListView").hidden = false; $("mingleDetailView").hidden = true;
    const list = allTopics.filter(t => (state.mingleFilterMode!=="joined"||(t.participants||[]).includes(uid)) && (fc==="all"||G.normalizeCountyName(t.county)===fc) && (ft==="all"||t.topic===ft) && (!q||[t.title,t.body,t.author_name,t.county].join(" ").toLowerCase().includes(q)));
    const el = $("mingleThreadsList"); el.innerHTML = !list.length ? `<div class="section-empty-box"><p>No discussions match.</p></div>` : "";
    list.forEach(t => { const card = document.createElement("article"); card.className = "intro-card"; card.innerHTML = `<div class="intro-meta" style="margin-bottom:4px;"><div><button type="button" class="mingle-topic-btn" data-open-mg="${t.id}">${escapeHtml(t.title)}</button><div class="intro-sub-row"><span class="intro-location-line">By ${escapeHtml(t.author_name)} · ${escapeHtml(G.formatCountyLabel(t.county))} · ${escapeHtml(t.topic)} · ${(t.comments||[]).length} replies</span></div></div>${t.photo_path?`<span class="cat-pill">&#128247; Photo</span>`:""}</div><p class="intro-text">${escapeHtml(t.body.length>140?t.body.slice(0,140)+"...":t.body)}</p><div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn action-btn--reply" data-open-mg="${t.id}">Open Discussion &rarr;</button><span class="cat-pill">&#9829; ${(t.likes||[]).length}</span></div></div>`; card.querySelectorAll("[data-open-mg]").forEach(b => b.addEventListener("click", () => { state.activeMingleId = t.id; pushAppHistory(); renderMingle(); window.scrollTo({ top:0, behavior:"smooth" }); })); el.appendChild(card); });
  }

  /* PROFILE MODAL & DASHBOARD */
  async function handleReplyClick(item) { const uid = item.user_id || item.id; if (!state.user) { state.pendingAction = { type:"reply", targetId:uid }; openSignInModal("Sign in to reply privately."); return; } const check = await canInitiateWith(uid); if (!check.ok) { showToast(check.reason); return; } state.activeReplyId = state.activeReplyId === uid ? null : uid; state.highlightedId = uid; renderSections(); renderNearbyResults(); }
  async function openMemberProfileModal(member) {
    const uid = member.user_id || member.id, acc = getMember(uid) || member, liked = state.user && state.myLikesSent.includes(uid), fav = state.user && state.myFavourites.has(uid);
    const verified = acc.verification_status === "verified", isSelf = state.user && state.user.id === uid, messagedTid = hasMessagedMember(uid);
    const profVis = acc.profile_pic_visibility || "request", profStatus = state.user ? getPhotoAccessStatus(uid, "profile") : "none", canSeeProfPic = Boolean(acc.profile_photo_path) && (isSelf || (state.user && (profVis === "nearby" || profStatus === "approved")));
    const galStatus = state.user ? getPhotoAccessStatus(uid, "gallery") : "none", canWave = isUserGenuinelyOnline(acc) && acc.allow_waves !== false && !isSelf;
    let profSrc = ""; if (canSeeProfPic) profSrc = profVis === "nearby" ? getPublicMediaUrl(acc.profile_photo_path) : await getSignedPrivateUrl(acc.profile_photo_path);
    let galUrls = []; if (galStatus === "approved" && !isSelf) { const { data: fullAcc } = await sb.from("profiles").select("gallery_paths").eq("id", uid).maybeSingle(); for (const gp of ((fullAcc && fullAcc.gallery_paths) || []).filter(Boolean)) { const su = await getSignedPrivateUrl(gp); if (su) galUrls.push(su); } }
    let galleryHtml = "";
    if (!isSelf) galleryHtml = `<div class="settings-card" style="margin-top:12px;margin-bottom:10px;padding:13px;"><strong style="display:block;font-size:.86rem;color:var(--plum-deep);margin-bottom:6px;">Private Photos</strong>${!canSeeProfPic ? (profVis === "nearby" && state.user ? `<p class="field-hint" style="margin-bottom:6px;">No profile picture uploaded yet.</p>` : `<button type="button" class="btn-secondary" id="reqProfPicBtn" style="margin-right:6px;margin-bottom:6px;" ${profStatus==="pending"?"disabled":""}>${profStatus==="pending"?"Profile Pic Requested":"Request Profile Pic"}</button>`) : ""}${galStatus === "approved" ? (galUrls.length ? `<div><span class="field-hint">Approved 3-Photo Gallery (tap to enlarge):</span><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px;">${galUrls.map((src,idx)=>`<button type="button" data-lb-idx="${idx}" style="border:none;padding:0;background:none;cursor:pointer;"><img src="${src}" style="width:100%;height:84px;object-fit:cover;border-radius:10px;"/></button>`).join("")}</div></div>` : `<p class="field-hint">Approved — no gallery photos uploaded yet.</p>`) : `<button type="button" class="btn-secondary" id="reqGalBtn" ${galStatus==="pending"?"disabled":""}>${galStatus==="pending"?"Gallery Requested":"Request 3-Photo Gallery"}</button>`}</div>`;
    $("memberProfileBody").innerHTML = `<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">${profSrc?`<button type="button" id="topProfZoomBtn" style="border:none;background:none;padding:0;cursor:pointer;"><img src="${profSrc}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;border:2px solid var(--plum-main);"/></button>`:`<div class="wave-avatar-sm" style="width:58px;height:58px;font-size:1.2rem;">${escapeHtml(String(acc.name||"NC").slice(0,2).toUpperCase())}</div>`}<div><h2 class="modal-title" style="margin-bottom:2px;padding-right:0;">${escapeHtml(acc.name)}, ${acc.age}</h2><div class="intro-sub-row"><span class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} · ${acc.gender==="male"?"Male":"Female"}</span>${getVerificationBadgeHtml(uid)}${getPresenceHtml(acc)}</div></div></div>${(!verified&&!isSelf)?`<div style="margin-bottom:10px;background:#fff4df;border:1px solid #f0cb80;padding:8px 11px;border-radius:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;"><span style="font-size:.78rem;color:#8c5a00;">Not verified yet.</span><button type="button" class="btn-secondary" id="reqVerifBtn" style="padding:5px 11px;font-size:.75rem;">Request Verification</button></div>`:""}${(member.text||member.intro_text)?`<p class="intro-text" style="background:var(--bg-ivory);padding:12px;border-radius:12px;">${escapeHtml(member.text||member.intro_text)}</p>`:""}${galleryHtml}<div class="actions-left" style="margin-top:10px;">${!isSelf?`<button type="button" class="action-btn action-btn--reply" id="profToggleReplyBtn">Private Reply</button>${canWave?`<button type="button" class="action-btn" id="profWaveBtn">&#128075; Wave</button>`:""}${messagedTid?`<button type="button" class="messaged-pill" id="profOpenChatBtn">Open Chat &rarr;</button>`:""}<button type="button" class="action-btn${liked?" is-liked":""}" id="profLikeBtn">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn${fav?" is-faved":""}" id="profFavBtn">${fav?"&#9733; Favourited":"&#9734; Favourite"}</button>`:""}<button type="button" class="report-btn" id="profReportBtn">Report</button>${(state.user&&!isSelf)?`<button type="button" class="btn-danger-soft" id="profBlockBtn">Block</button>`:""}</div><form class="reply-box" id="profInlineReplyForm" hidden style="margin-top:10px;"><span class="reply-box-title">Private message to ${escapeHtml(acc.name)}</span><textarea class="textarea-input" rows="2" required style="margin-top:6px;"></textarea><div class="reply-box-actions"><button type="submit" class="btn-primary">Send Message</button><button type="button" class="btn-ghost" id="profCancelReplyBtn">Cancel</button></div></form>`;
    if ($("topProfZoomBtn")) $("topProfZoomBtn").addEventListener("click", () => openLightbox(profSrc, `${acc.name}'s Profile Picture`));
    $("memberProfileBody").querySelectorAll("[data-lb-idx]").forEach(b => b.addEventListener("click", () => { const s = galUrls[Number(b.getAttribute("data-lb-idx"))]; if (s) openLightbox(s, `${acc.name}'s Gallery Photo`); }));
    if ($("reqProfPicBtn")) $("reqProfPicBtn").addEventListener("click", () => requestPhotoAccess(uid, acc.name, "profile"));
    if ($("reqGalBtn")) $("reqGalBtn").addEventListener("click", () => requestPhotoAccess(uid, acc.name, "gallery"));
    if ($("reqVerifBtn")) $("reqVerifBtn").addEventListener("click", () => requestUserVerification(uid, acc.name));
    if ($("profWaveBtn")) $("profWaveBtn").addEventListener("click", () => sendDirectWave(acc));
    if ($("profOpenChatBtn")) $("profOpenChatBtn").addEventListener("click", () => { closeMemberProfile(); state.activeThreadId = messagedTid; state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
    if ($("profLikeBtn")) $("profLikeBtn").addEventListener("click", async () => { await toggleMemberLike(acc); openMemberProfileModal(acc); renderSections(); renderNearbyResults(); });
    if ($("profFavBtn")) $("profFavBtn").addEventListener("click", () => { toggleFavourite(acc); openMemberProfileModal(acc); });
    $("profReportBtn").addEventListener("click", () => { closeMemberProfile(); openReportModal("member", uid, `Member: ${acc.name}`); });
    if ($("profBlockBtn")) $("profBlockBtn").addEventListener("click", () => { closeMemberProfile(); blockMember(uid, acc.name); });
    if ($("profToggleReplyBtn")) { $("profToggleReplyBtn").addEventListener("click", async () => { if (!state.user) { closeMemberProfile(); openSignInModal(`Sign in to reply to ${acc.name}.`); return; } const check = await canInitiateWith(uid); if (!check.ok) { showToast(check.reason); return; } $("profInlineReplyForm").hidden = !$("profInlineReplyForm").hidden; }); $("profCancelReplyBtn").addEventListener("click", () => { $("profInlineReplyForm").hidden = true; }); $("profInlineReplyForm").addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:$("profInlineReplyForm").querySelector("textarea").value.trim() }); if (!res.ok) { showToast(res.error); return; } closeMemberProfile(); state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); showToast(`Message sent to ${acc.name}!`); }); }
    $("memberProfileModal").classList.add("is-open");
  }
  const closeMemberProfile = () => $("memberProfileModal").classList.remove("is-open");
  $("closeMemberProfileModal").addEventListener("click", closeMemberProfile); $("memberProfileModal").addEventListener("click", e => { if (e.target === $("memberProfileModal")) closeMemberProfile(); });

  function switchDashTab(tab) { state.activeDashTab = tab; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === tab)); const map = { inbox:"dashTabInbox", notifications:"dashTabNotifications", myintros:"dashTabMyIntros", likesfavs:"dashTabLikesFavs", media:"dashTabMedia", settings:"dashTabSettings" }; Object.entries(map).forEach(([k, id]) => $(id).hidden = k !== tab); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  $("dashAdminNavBtn").addEventListener("click", () => navigateTo("admin"));
  $("dashPostNewIntroBtn").addEventListener("click", () => { state.meetTab = "intros"; state.composerOpen = true; navigateTo("meet"); });
  $("goToMyPhotosBtn").addEventListener("click", () => { switchDashTab("media"); renderDashboard(); });
  $("inboxFilterActive").addEventListener("click", () => { state.inboxFilter = "active"; state.mobileChatOpen = false; renderDashboard(); }); $("inboxFilterArchived").addEventListener("click", () => { state.inboxFilter = "archived"; state.mobileChatOpen = false; renderDashboard(); }); $("inboxFilterSigs").addEventListener("click", () => { state.inboxFilter = "sigs"; state.mobileChatOpen = false; renderDashboard(); });
  $("lfSubTabLikes").addEventListener("click", () => { state.lfSubTab = "likes"; renderDashboard(); }); $("lfSubTabLikesSent").addEventListener("click", () => { state.lfSubTab = "sent"; renderDashboard(); }); $("lfSubTabFavs").addEventListener("click", () => { state.lfSubTab = "favs"; renderDashboard(); });
  $("dashSidebarPicToggleBtn").addEventListener("click", () => { state.showDashPic = !state.showDashPic; renderDashboard(); });
  async function toggleArchiveThread(tid) { const conv = state.conversations.find(c => c.id === tid); if (!conv || !state.user) return; const s = new Set(conv.archived_by || []), nowArch = !s.has(state.user.id); nowArch ? s.add(state.user.id) : s.delete(state.user.id); await sb.from("conversations").update({ archived_by:[...s] }).eq("id", tid); await loadPrivateUserData(); if (state.activeThreadId === tid) { state.activeThreadId = null; state.mobileChatOpen = false; } renderDashboard(); showToast(nowArch ? "Moved to Archived." : "Restored to Active."); }

  async function renderDashboard() {
    if (!state.user) return; const uid = state.user.id, initials = escapeHtml(state.user.name.slice(0,2).toUpperCase());
    $("dashAdminNavBtn").hidden = !state.user.is_admin;
    let ownAvatarUrl = ""; if (state.user.profile_photo_path) ownAvatarUrl = state.user.profile_pic_visibility === "nearby" ? getPublicMediaUrl(state.user.profile_photo_path) : await getSignedPrivateUrl(state.user.profile_photo_path);
    $("dashAvatar").innerHTML = (state.showDashPic && ownAvatarUrl) ? `<img src="${ownAvatarUrl}"/>` : initials;
    $("dashSidebarPicToggleBtn").innerHTML = state.showDashPic ? "&#128584; Hide My Pic" : "&#128065; Show My Pic";
    $("dashWelcomeTitle").textContent = state.user.name; $("dashVerifiedBadgeWrap").innerHTML = getVerificationBadgeHtml(uid); $("dashProfileMeta").textContent = `${state.user.age} · ${state.user.gender==="male"?"Male":"Female"} · ${G.formatAuthorLocation(state.user)}`;
    const allTh = state.conversations.filter(c => !state.myBlocks.has(c.user_a === uid ? c.user_b : c.user_a)), visTh = allTh.filter(t => state.inboxFilter === "archived" ? (t.archived_by||[]).includes(uid) : !(t.archived_by||[]).includes(uid)), pendingReqs = state.photoRequests.filter(r => r.owner_id === uid && r.status === "pending"), unreadN = state.notifications.filter(n => n.unread).length + pendingReqs.length, myI = state.introductions.filter(i => i.user_id === uid), galPaths = state.user.gallery_paths || ["","",""];
    $("inboxTabCount").textContent = allTh.filter(t => !(t.archived_by||[]).includes(uid)).length; $("notifTabCount").textContent = unreadN; $("myIntrosTabCount").textContent = myI.length; $("likesFavsTabCount").textContent = state.likesReceived.length + state.myFavourites.size; $("mediaTabCount").textContent = (state.user.profile_photo_path ? 1 : 0) + galPaths.filter(Boolean).length;
    $("likesCountInner").textContent = state.likesReceived.length; $("likesSentCountInner").textContent = state.myLikesSent.length; $("favsCountInner").textContent = state.myFavourites.size;
    $("inboxFilterActive").classList.toggle("is-active", state.inboxFilter === "active"); $("inboxFilterArchived").classList.toggle("is-active", state.inboxFilter === "archived"); $("inboxFilterSigs").classList.toggle("is-active", state.inboxFilter === "sigs");
    $("lfSubTabLikes").classList.toggle("is-active", state.lfSubTab === "likes"); $("lfSubTabLikesSent").classList.toggle("is-active", state.lfSubTab === "sent"); $("lfSubTabFavs").classList.toggle("is-active", state.lfSubTab === "favs");
    $("likesReceivedList").hidden = state.lfSubTab !== "likes"; $("likesSentList").hidden = state.lfSubTab !== "sent"; $("favouritesList").hidden = state.lfSubTab !== "favs"; switchDashTab(state.activeDashTab);

    const inboxBox = $("inboxContainer"), sigVault = $("signaturesVaultList");
    if (state.inboxFilter === "sigs") {
      inboxBox.hidden = true; sigVault.hidden = false; const mySigs = Object.values(state.signatures); sigVault.innerHTML = !mySigs.length ? `<div class="section-empty-box"><p>No Nia Signature agreements yet.</p></div>` : "";
      mySigs.forEach(sg => { const conv = state.conversations.find(c => c.id === sg.conversation_id), pid = conv ? (conv.user_a===uid?conv.user_b:conv.user_a) : "", partner = getMember(pid) || { name:"Member" }, r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(sg.ref)} · With ${escapeHtml(partner.name)}</div><div class="dash-item-meta">${escapeHtml(sg.place)} · ${escapeHtml(sg.meeting_dt)} · <strong>${escapeHtml(sg.status.toUpperCase())}</strong></div></div><button type="button" class="btn-secondary">Open</button>`; r.querySelector("button").addEventListener("click", () => openNiaSigModal(sg.conversation_id)); sigVault.appendChild(r); });
    } else {
      inboxBox.hidden = false; sigVault.hidden = true; inboxBox.classList.toggle("has-open-chat", Boolean(state.mobileChatOpen && visTh.length));
      if (!visTh.length) inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No ${state.inboxFilter} conversations yet.</p></div>`;
      else {
        if (!state.activeThreadId || !visTh.some(t => t.id === state.activeThreadId)) state.activeThreadId = visTh[0].id;
        const act = visTh.find(t => t.id === state.activeThreadId), msgs = state.messagesByThread[act.id] || [], partnerId = act.user_a === uid ? act.user_b : act.user_a, partner = getMember(partnerId) || { id:partnerId, name:"Member", county:"Kenya" };
        const isArch = (act.archived_by||[]).includes(uid), isMuted = (act.muted_by||[]).includes(uid), isEnded = Boolean(act.ended_by), pVer = isMemberVerified(partnerId), sig = state.signatures[act.id];
        if (state.activeDashTab === "inbox" && (window.innerWidth > 900 || state.mobileChatOpen)) await sb.from("messages").update({ read_at:new Date().toISOString() }).eq("conversation_id", act.id).eq("recipient_id", uid).is("read_at", null);
        const voiceUrls = {}; for (const m of msgs) { if (m.voice_path) voiceUrls[m.id] = await getSignedPrivateUrl(m.voice_path); }
        inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const pid=t.user_a===uid?t.user_b:t.user_a,p=getMember(pid)||{name:"Member",county:"Kenya"},tMsgs=state.messagesByThread[t.id]||[],l=tMsgs[tMsgs.length-1],unr=Boolean(l&&l.recipient_id===uid&&!l.read_at),mTag=(t.muted_by||[]).includes(uid)?"🔇 ":"",tArch=(t.archived_by||[]).includes(uid),who=l?(l.sender_id===uid?"You: ":`${p.name}: `):"",lbl=l?(l.voice_path?"🎤 Voice note":l.text):"No messages";return`<div class="thread-item-wrap${t.id===act.id?" is-active":""}"><button type="button" class="thread-select-btn" data-tid="${t.id}"><div class="thread-name"><span>${unr?`<span class="unread-dot"></span>`:""}${mTag}${escapeHtml(p.name)}${p.age?`, ${p.age}`:""}</span><span>${t.ended_by?"Ended":tMsgs.length}</span></div><div class="thread-meta-badges">${isMemberVerified(pid)?`<span style="color:#166c3c;font-weight:700;">&#10003; Verified</span>`:""}<span>${escapeHtml(G.formatCountyLabel(p.county)||"Kenya")}</span></div><div class="thread-preview">${escapeHtml(who+lbl)}</div></button><div style="display:flex;justify-content:flex-end;margin-top:2px;"><button type="button" class="thread-mini-btn" data-tarch="${t.id}">${tArch?"&#8617; Restore":"&#128230; Archive"}</button></div></div>`}).join("")}</div>
        <div class="inbox-chat-box"><div class="chat-header"><div style="display:flex;align-items:center;gap:6px;"><button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr; Chats</button><div><strong style="font-family:Fraunces,serif;font-size:1.06rem;color:var(--plum-deep);">${escapeHtml(partner.name)}${partner.age?`, ${partner.age}`:""}</strong> ${getVerificationBadgeHtml(partnerId)}<div style="font-size:.75rem;color:var(--text-muted);">${escapeHtml(G.formatAuthorLocation(partner))}</div></div></div><div class="more-actions-wrap">${isMuted?`<button type="button" class="muted-badge-pill" id="quickUnmutePill">&#128263; Muted</button>`:""}${!isEnded?`<button type="button" class="pill-action-btn" id="chatVoiceCallBtn">&#128222;</button><button type="button" class="pill-action-btn" id="chatVideoCallBtn">&#127909;</button>`:""}<button type="button" class="btn-secondary" id="chatMoreBtn">More &#9662;</button><div class="more-actions-menu" id="chatMoreMenu" hidden><button type="button" class="more-action-item" id="chatOpenProfBtn">&#128100; Profile &amp; Photos</button>${!isEnded?`<button type="button" class="more-action-item" id="chatNiaSigBtn">&#9997; Nia Signature</button>`:""}${!pVer?`<button type="button" class="more-action-item" id="chatReqVerifBtn">&#10003; Request Verification</button>`:""}<button type="button" class="more-action-item" id="chatMuteBtn">${isMuted?"&#128266; Unmute":"&#128263; Mute"}</button><button type="button" class="more-action-item" id="chatArchiveBtn">${isArch?"&#8617; Restore":"&#128230; Archive"}</button>${!isEnded?`<button type="button" class="more-action-item is-danger" id="chatEndBtn">&#128683; End Chat</button>`:""}<button type="button" class="more-action-item" id="chatReportBtn">&#128681; Report</button><button type="button" class="more-action-item is-danger" id="chatBlockBtn">&#9940; Block</button></div></div></div><div class="scam-safety-bar">&#128737; Safety tip: Never send fare or money to anyone before meeting in person.</div>${sig?`<div class="sig-card-inline"><span><strong>Nia Signature (${escapeHtml(sig.ref)}):</strong> ${escapeHtml(sig.place)} · <em>${escapeHtml(sig.status.toUpperCase())}</em></span><button type="button" class="btn-secondary" id="openSigInlineBtn" style="padding:4px 10px;font-size:.74rem;">Open</button></div>`:""}<div class="chat-messages">${msgs.map(m=>{const isMe=m.sender_id===uid;return`<div class="msg-bubble ${isMe?"is-me":"is-them"}"><span class="msg-dir-tag">${isMe?"You · Sent &#10003;&#10003;":`${escapeHtml(partner.name)} · Incoming`}</span>${m.reply_to?`<div class="msg-quote">Replying to: "${escapeHtml(m.reply_to.slice(0,55))}"</div>`:""}${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${m.voice_path&&voiceUrls[m.id]?`<audio class="voice-player" controls src="${voiceUrls[m.id]}"></audio>`:""}<div class="msg-meta"><span>${new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</span><span style="display:flex;gap:8px;">${(isMe&&!isEnded)?`<button type="button" class="msg-reply-link" data-unsend="${m.id}" style="color:#a93226;">Unsend</button>`:""}${!isEnded?`<button type="button" class="msg-reply-link" data-qm="${m.id}">&#8617; Reply</button>`:""}</span></div></div>`}).join("")}</div>${isEnded?`<div class="ended-banner"><span>Ended by ${escapeHtml(act.ended_by_name||"Member")}.</span>${!isArch?`<button type="button" class="btn-secondary" id="archiveEndedChatBtn" style="padding:4px 10px;font-size:.74rem;">Move to Archived</button>`:""}</div>`:`<form class="chat-composer" id="inboxChatForm">${msgs.length<2?`<div class="icebreaker-row"><button type="button" class="icebreaker-chip" data-ice="Hey ${escapeHtml(partner.name)}! Free tonight?">Hey! Free tonight?</button><button type="button" class="icebreaker-chip" data-ice="Saw you're nearby — how's your evening?">Nearby — how's your evening?</button></div>`:""}${state.replyingToMessage?`<div class="replying-banner"><span>Replying to: "${escapeHtml(state.replyingToMessage.slice(0,45))}"</span><button type="button" class="clear-filters-btn" id="cancelQBtn">&times;</button></div>`:""}<div class="voice-row"><button type="button" class="pill-action-btn" id="recordVoiceBtn">${state.voiceRecorder&&state.voiceRecorder.state==="recording"?"&#9209; Stop":"&#127908; Voice Note (60s)"}</button><span id="voiceRecStatus" style="font-size:.74rem;color:var(--text-muted);"></span><div id="voiceSendControls" ${state.pendingVoiceUrl?"":"hidden"} style="display:flex;align-items:center;gap:6px;">${state.pendingVoiceUrl?`<audio controls src="${state.pendingVoiceUrl}" style="height:30px;width:165px;"></audio>`:""}<button type="button" class="btn-primary" id="sendVoiceBtn" style="padding:5px 12px;font-size:.76rem;">Send Voice</button><button type="button" class="btn-ghost" id="cancelVoiceBtn" style="padding:4px 10px;font-size:.74rem;">Discard</button></div></div><p class="form-error" id="inboxChatError"></p><div style="display:flex;gap:8px;"><input id="chatTextInput" class="text-input" placeholder="Type a message to ${escapeHtml(partner.name)}..."/><button type="submit" class="btn-primary" id="inboxSendBtn">Send</button></div><div class="app-only-media-note">&#128241; Raw in-chat photos &amp; videos stay on the phone app (screenshot protection).</div></form>`}</div>`;
        const mb = inboxBox.querySelector(".chat-messages"); if (mb) mb.scrollTop = mb.scrollHeight;
        $("mobileChatBackBtn").addEventListener("click", () => { state.mobileChatOpen = false; renderDashboard(); });
        $("chatMoreBtn").addEventListener("click", e => { e.stopPropagation(); $("chatMoreMenu").hidden = !$("chatMoreMenu").hidden; });
        const toggleMuteFn = async () => { const s = new Set(act.muted_by||[]); s.has(uid)?s.delete(uid):s.add(uid); await sb.from("conversations").update({ muted_by:[...s] }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); showToast(s.has(uid)?"Muted.":"Unmuted."); };
        if ($("quickUnmutePill")) $("quickUnmutePill").addEventListener("click", toggleMuteFn);
        $("chatOpenProfBtn").addEventListener("click", () => openMemberProfileModal(partner));
        if ($("openSigInlineBtn")) $("openSigInlineBtn").addEventListener("click", () => openNiaSigModal(act.id));
        if ($("chatVoiceCallBtn")) $("chatVoiceCallBtn").addEventListener("click", () => initiatePrivateCall(act, partner, "voice"));
        if ($("chatVideoCallBtn")) $("chatVideoCallBtn").addEventListener("click", () => initiatePrivateCall(act, partner, "video"));
        if ($("chatNiaSigBtn")) $("chatNiaSigBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openNiaSigModal(act.id); });
        if ($("chatReqVerifBtn")) $("chatReqVerifBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; requestUserVerification(partnerId, partner.name); });
        inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; state.replyingToMessage = null; state.pendingVoiceBlob = null; state.pendingVoiceUrl = null; stopVoiceTimer(); renderDashboard(); }));
        inboxBox.querySelectorAll("[data-tarch]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); toggleArchiveThread(b.getAttribute("data-tarch")); }));
        inboxBox.querySelectorAll("[data-qm]").forEach(b => b.addEventListener("click", () => { const m = msgs.find(x => x.id === b.getAttribute("data-qm")); state.replyingToMessage = m ? (m.text || "[Voice note]") : null; renderDashboard(); }));
        inboxBox.querySelectorAll("[data-unsend]").forEach(b => b.addEventListener("click", () => openConfirmModal("Unsend Message?", "Remove this message?", async () => { await sb.from("messages").delete().eq("id", b.getAttribute("data-unsend")); await loadPrivateUserData(); renderDashboard(); showToast("Unsent."); }, "Unsend")));
        inboxBox.querySelectorAll("[data-ice]").forEach(b => b.addEventListener("click", () => { $("chatTextInput").value = b.getAttribute("data-ice"); $("chatTextInput").focus(); }));
        if ($("cancelQBtn")) $("cancelQBtn").addEventListener("click", () => { state.replyingToMessage = null; renderDashboard(); });
        $("chatMuteBtn").addEventListener("click", toggleMuteFn); $("chatArchiveBtn").addEventListener("click", () => toggleArchiveThread(act.id));
        if ($("archiveEndedChatBtn")) $("archiveEndedChatBtn").addEventListener("click", () => toggleArchiveThread(act.id));
        if ($("chatEndBtn")) $("chatEndBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openConfirmModal("End Conversation?", `Lock this chat with ${partner.name}?`, async () => { await sb.from("conversations").update({ ended_by:uid, ended_by_name:state.user.name }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); showToast("Ended."); }, "End Chat"); });
        $("chatReportBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openReportModal("conversation", act.id, `Chat with ${partner.name}`); });
        $("chatBlockBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openConfirmModal(`Block ${partner.name}?`, "Stops all contact.", () => blockMember(partnerId, partner.name), "Block"); });
        if (!isEnded) {
          $("recordVoiceBtn").addEventListener("click", toggleVoiceRecording);
          if ($("sendVoiceBtn")) $("sendVoiceBtn").addEventListener("click", async () => { const cap = $("chatTextInput") ? $("chatTextInput").value.trim() : ""; const res = await sendPrivateMessage({ recipientId:partnerId, text:cap, voiceBlob:state.pendingVoiceBlob, replyTo:state.replyingToMessage }); if (!res.ok) { showToast(res.error); return; } state.pendingVoiceBlob = null; state.pendingVoiceUrl = null; state.replyingToMessage = null; renderDashboard(); showToast("Voice note sent."); });
          if ($("cancelVoiceBtn")) $("cancelVoiceBtn").addEventListener("click", () => { state.pendingVoiceBlob = null; state.pendingVoiceUrl = null; renderDashboard(); });
          $("inboxChatForm").addEventListener("submit", async e => { e.preventDefault(); if (state.isSendingMessage) return; const t = $("chatTextInput").value.trim(), err = $("inboxChatError"), btn = $("inboxSendBtn"); state.isSendingMessage = true; btn.disabled = true; btn.textContent = "Sending..."; const res = await sendPrivateMessage({ recipientId:partnerId, text:t, replyTo:state.replyingToMessage }); state.isSendingMessage = false; btn.disabled = false; btn.textContent = "Send"; if (!res.ok) { err.textContent = res.error; err.classList.add("is-visible"); return; } state.replyingToMessage = null; renderDashboard(); });
        }
      }
    }

    const prBox = $("photoRequestsContainer");
    if (!pendingReqs.length) prBox.innerHTML = "";
    else {
      prBox.innerHTML = `<div class="settings-card"><h3>Pending Photo Requests (${pendingReqs.length})</h3>${pendingReqs.map(r => `<div class="dash-item" style="margin-bottom:8px;"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml((getMember(r.requester_id)?.name)||"Member")} wants to view your ${r.req_type==="profile"?"Profile Picture":"3-Photo Gallery"}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-pr-prof="${r.requester_id}">View Profile</button><button type="button" class="btn-primary" data-apr="${r.id}">Approve</button><button type="button" class="btn-ghost" data-dec="${r.id}">Decline</button></div></div>`).join("")}</div>`;
      prBox.querySelectorAll("[data-pr-prof]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-pr-prof")) || { id:b.getAttribute("data-pr-prof"), name:"Member" })));
      prBox.querySelectorAll("[data-apr]").forEach(b => b.addEventListener("click", async () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-apr")); if (!req) return; await sb.from("photo_requests").update({ status:"approved" }).eq("id", req.id); await sb.from("notifications").delete().eq("user_id", uid).eq("ref_id", req.id); await addNotification(req.requester_id, { type:"photo_ok", category:"reqs", text:`${state.user.name} approved your ${req.req_type==="profile"?"Profile Picture":"3-Photo Gallery"} request.`, targetTab:"inbox" }); await loadPrivateUserData(); renderDashboard(); showToast("Approved."); }));
      prBox.querySelectorAll("[data-dec]").forEach(b => b.addEventListener("click", async () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-dec")); if (!req) return; await sb.from("photo_requests").update({ status:"declined" }).eq("id", req.id); await sb.from("notifications").delete().eq("user_id", uid).eq("ref_id", req.id); await loadPrivateUserData(); renderDashboard(); showToast("Declined."); }));
    }

    $("notificationsList").innerHTML = !state.notifications.length ? `<div class="section-empty-box"><p>No notifications yet.</p></div>` : "";
    state.notifications.forEach(n => {
      const r = document.createElement("div"); r.className = `dash-item${n.unread?" is-unread":""}`; const isWave = n.n_type === "wave" && n.ref_id;
      r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(n.text)}</div><div class="dash-item-meta">${formatRelativeTime(n.created_at)}</div></div><div class="dash-item-actions">${isWave?`<button type="button" class="btn-primary" data-nwb>Wave Back &#128075;</button><button type="button" class="btn-ghost" data-nwi>Ignore</button>`:""}<button type="button" class="btn-secondary" data-op>Open</button><button type="button" class="btn-ghost" data-del>&times;</button></div>`;
      if (isWave) { r.querySelector("[data-nwb]").addEventListener("click", () => waveBackTo(n.ref_id)); r.querySelector("[data-nwi]").addEventListener("click", () => ignoreWave(n.ref_id)); }
      r.querySelector("[data-op]").addEventListener("click", async () => { await sb.from("notifications").update({ unread:false }).eq("id", n.id); await loadPrivateUserData(); renderHeaderAuth(); if (n.target_tab==="wave") { state.meetTab="wave"; navigateTo("meet"); return; } if (n.target_tab==="inbox" && n.ref_id) { state.activeThreadId = n.ref_id; state.mobileChatOpen = true; } switchDashTab(n.target_tab||"inbox"); renderDashboard(); });
      r.querySelector("[data-del]").addEventListener("click", async () => { await sb.from("notifications").delete().eq("id", n.id); await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); });
      $("notificationsList").appendChild(r);
    });

    $("myIntrosList").innerHTML = !myI.length ? `<div class="section-empty-box"><p>No introduction published yet.</p></div>` : "";
    myI.forEach(mi => { const isExp = Boolean(mi.expires_at && Date.now() > new Date(mi.expires_at).getTime()), isPaused = mi.paused || state.user.paused_all; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(mi.text)}</div><div class="dash-item-meta">${isExp?"Expired":(isPaused?"Paused":"Live")} · ${formatRelativeTime(mi.published_at)}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-ed>${isExp?"Refresh":"Edit"}</button><button type="button" class="btn-secondary" data-p>${isPaused?"Resume":"Pause"}</button><button type="button" class="btn-danger-soft" data-d>Delete</button></div>`; r.querySelector("[data-ed]").addEventListener("click", () => { state.meetTab="intros"; navigateTo("meet"); startEditingExistingStory(); }); r.querySelector("[data-p]").addEventListener("click", async () => { await sb.from("introductions").update({ paused:!isPaused }).eq("id", mi.id); await loadPublicData(); renderDashboard(); }); r.querySelector("[data-d]").addEventListener("click", async () => { await sb.from("introductions").delete().eq("id", mi.id); await loadPublicData(); renderDashboard(); showToast("Deleted."); }); $("myIntrosList").appendChild(r); });

    $("likesReceivedList").innerHTML = !state.likesReceived.length ? `<div class="section-empty-box"><p>No likes received yet.</p></div>` : "";
    state.likesReceived.forEach(l => { const acc = getMember(l.liker_id) || { id:l.liker_id, name:"Member", age:"" }, r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(acc.name)}${acc.age?`, ${acc.age}`:""}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(acc))} · Liked you</div></div><button type="button" class="btn-secondary">View Profile</button>`; r.querySelector("button").addEventListener("click", () => openMemberProfileModal(acc)); $("likesReceivedList").appendChild(r); });
    $("likesSentList").innerHTML = !state.myLikesSent.length ? `<div class="section-empty-box"><p>None yet.</p></div>` : "";
    state.myLikesSent.forEach(tid => { const acc = getMember(tid); if (!acc) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(acc.name)}, ${acc.age}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(acc))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-ul>Unlike</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(acc)); r.querySelector("[data-ul]").addEventListener("click", async () => { await toggleMemberLike(acc); renderDashboard(); }); $("likesSentList").appendChild(r); });
    $("favouritesList").innerHTML = !state.myFavourites.size ? `<div class="section-empty-box"><p>No favourites saved.</p></div>` : "";
    [...state.myFavourites].forEach(tid => { const acc = getMember(tid); if (!acc) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(acc.name)}, ${acc.age}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(acc))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-rm>Remove</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(acc)); r.querySelector("[data-rm]").addEventListener("click", () => toggleFavourite(acc)); $("favouritesList").appendChild(r); });

    $("galleryProfilePreview").innerHTML = ownAvatarUrl ? `<img src="${ownAvatarUrl}"/>` : initials;
    $("removeProfPicBtn").hidden = !state.user.profile_photo_path; $("profPicVisibilitySelect").value = state.user.profile_pic_visibility || "request";
    const gSlots = $("gallerySlotsContainer"); gSlots.innerHTML = ""; $("galleryCountLabel").textContent = `${galPaths.filter(Boolean).length} / 3 uploaded`;
    for (let idx = 0; idx < 3; idx++) {
      const gp = galPaths[idx] || "", src = gp ? await getSignedPrivateUrl(gp) : "", card = document.createElement("div"); card.className = "vault-card";
      card.innerHTML = `<strong>Gallery Photo ${idx + 1}</strong>${src?`<img src="${src}" class="vault-thumb"/>`:`<div class="vault-thumb" style="display:grid;place-items:center;color:var(--text-muted);font-size:.8rem;">Empty slot</div>`}<label class="btn-secondary" style="text-align:center;cursor:pointer;">${src?"Replace":"Upload Photo"}<input type="file" accept="image/*" data-gslot="${idx}" hidden/></label>${src?`<button type="button" class="btn-danger-soft" data-gdel="${idx}">Remove</button>`:""}`;
      card.querySelector(`[data-gslot="${idx}"]`).addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; requireAdultConsent(async () => { const blob = await compressImageBlob(f), path = await uploadToBucket("nia-private", `${uid}/gal_${idx}_${Date.now()}.jpg`, blob), next = [...(state.user.gallery_paths||["","",""])]; next[idx] = path; state.user.gallery_paths = next; await sb.from("profiles").update({ gallery_paths:next }).eq("id", uid); renderDashboard(); showToast(`Gallery Photo ${idx+1} saved.`); }); });
      if (card.querySelector(`[data-gdel="${idx}"]`)) card.querySelector(`[data-gdel="${idx}"]`).addEventListener("click", async () => { const next = [...(state.user.gallery_paths||["","",""])]; next[idx] = ""; state.user.gallery_paths = next; await sb.from("profiles").update({ gallery_paths:next }).eq("id", uid); renderDashboard(); showToast("Removed."); });
      gSlots.appendChild(card);
    }
    const approved = state.photoRequests.filter(r => r.owner_id === uid && r.status === "approved");
    $("revokeAllPhotosBtn").hidden = approved.length === 0;
    $("approvedViewersList").innerHTML = !approved.length ? `<p class="field-hint">No members approved.</p>` : approved.map(r => `<div class="dash-item" style="margin-bottom:8px;"><span><strong>${escapeHtml((getMember(r.requester_id)?.name)||"Member")}</strong> · ${r.req_type==="profile"?"Profile Picture":"3-Photo Gallery"}</span><button type="button" class="btn-danger-soft" data-rev="${r.id}">Revoke</button></div>`).join("");
    $("approvedViewersList").querySelectorAll("[data-rev]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").delete().eq("id", b.getAttribute("data-rev")); await loadPrivateUserData(); renderDashboard(); showToast("Revoked."); }));

    const np = state.user.notif_prefs || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    $("prefNotifMsg").checked = np.msg !== false; $("prefNotifLikes").checked = np.likes !== false; $("prefNotifReqs").checked = np.reqs !== false; $("prefNotifCalls").checked = np.calls !== false; $("prefNotifWaves").checked = np.waves !== false;
    $("verificationStatusBox").innerHTML = state.user.verification_status === "verified" ? `<span class="verified-pill">&#10003; Verified Member</span>` : state.user.verification_status === "pending" ? `<span class="unverified-pill">Pending Admin Review</span>` : `<span class="unverified-pill">${state.user.verification_status==="rejected"?"Rejected — Re-submit":"Unverified"}</span> ${state.verifRequests.length?`<div style="margin-top:6px;font-size:.82rem;color:#8c5a00;">${state.verifRequests.length} member(s) requested verification.</div>`:""}`;
    $("verificationForm").hidden = state.user.verification_status === "verified" || state.user.verification_status === "pending";
    $("profName").value = state.user.name; $("profAge").value = state.user.age; $("profGender").value = state.user.gender; $("profCounty").value = G.normalizeCountyName(state.user.county); $("profCounty").dispatchEvent(new Event("change")); $("profArea").value = state.user.area || "";
    $("toggleAllowWaves").checked = state.user.allow_waves !== false; $("togglePauseAllDiscovery").checked = Boolean(state.user.paused_all); $("toggleHideNearby").checked = Boolean(state.user.hide_from_nearby); $("toggleAllowNearby").checked = state.user.allow_nearby_discovery !== false;
    $("toggleShowOnline").checked = state.user.show_online_status !== false; $("toggleShowLastSeen").checked = state.user.show_last_seen !== false; $("toggleAdultMedia").checked = Boolean(state.user.adult_media_confirmed); $("whoCanInitiateSelect").value = state.user.who_can_initiate || "anyone";
    $("blockedMembersContainer").innerHTML = !state.myBlocks.size ? `<div class="field-hint">No blocked members.</div>` : [...state.myBlocks].map(bid => `<div class="dash-item"><span>Blocked: <strong>${escapeHtml((getMember(bid)?.name)||"Member")}</strong></span><button type="button" class="btn-secondary" data-unbl="${bid}">Unblock</button></div>`).join("");
    $("blockedMembersContainer").querySelectorAll("[data-unbl]").forEach(b => b.addEventListener("click", () => unblockMember(b.getAttribute("data-unbl"))));
    $("techIssuesHistory").innerHTML = state.techIssues.map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.issue_type)}</div><div class="dash-item-meta">${escapeHtml(t.description||"")} · ${escapeHtml(t.status)}</div></div></div>`).join("");
  }

  /* SETTINGS, DELETION, REPORTS & ADMIN MODERATION */
  $("revokeAllPhotosBtn").addEventListener("click", async () => { await sb.from("photo_requests").delete().eq("owner_id", state.user.id); await loadPrivateUserData(); renderDashboard(); showToast("All access revoked."); });
  $("profPicInput").addEventListener("change", e => { const f = e.target.files[0]; if (!f || !state.user) return; requireAdultConsent(async () => { const blob = await compressImageBlob(f), bucket = state.user.profile_pic_visibility === "nearby" ? "nia-public" : "nia-private", path = await uploadToBucket(bucket, `${state.user.id}/avatar_${Date.now()}.jpg`, blob); state.user.profile_photo_path = path; await sb.from("profiles").update({ profile_photo_path:path }).eq("id", state.user.id); await loadPublicData(); renderDashboard(); showToast("Profile photo updated."); }); });
  $("removeProfPicBtn").addEventListener("click", async () => { state.user.profile_photo_path = ""; await sb.from("profiles").update({ profile_photo_path:"" }).eq("id", state.user.id); await loadPublicData(); renderDashboard(); showToast("Removed."); });
  $("profPicVisibilitySelect").addEventListener("change", async () => { const vis = $("profPicVisibilitySelect").value; state.user.profile_pic_visibility = vis; await sb.from("profiles").update({ profile_pic_visibility:vis }).eq("id", state.user.id); await loadPublicData(); showToast(vis==="nearby"?"Visible on People Near You (re-upload photo to move to public bucket).":"Set to Upon Request Only."); });
  $("verificationForm").addEventListener("submit", async e => { e.preventDefault(); const phone = $("verifPhone").value.trim(), f = $("verifDoc").files[0]; if (!phone || !f) return; const path = await uploadToBucket("nia-private", `${state.user.id}/verif_${Date.now()}.jpg`, await compressImageBlob(f)); await sb.from("profiles").update({ verification_status:"pending", verif_phone:phone, verif_doc_path:path }).eq("id", state.user.id); state.user.verification_status = "pending"; e.target.reset(); renderDashboard(); showToast("Submitted for Admin review!"); });
  $("markAllNotifsReadBtn").addEventListener("click", async () => { await sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id); await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); });
  $("clearReadNotifsBtn").addEventListener("click", async () => { await sb.from("notifications").delete().eq("user_id", state.user.id).eq("unread", false); await loadPrivateUserData(); renderDashboard(); showToast("Cleared."); });
  ["prefNotifMsg","prefNotifLikes","prefNotifReqs","prefNotifCalls","prefNotifWaves"].forEach(id => $(id).addEventListener("change", async () => { state.user.notif_prefs = { msg:$("prefNotifMsg").checked, likes:$("prefNotifLikes").checked, reqs:$("prefNotifReqs").checked, calls:$("prefNotifCalls").checked, waves:$("prefNotifWaves").checked }; await sb.from("profiles").update({ notif_prefs:state.user.notif_prefs }).eq("id", state.user.id); showToast("Saved."); }));
  $("editProfileForm").addEventListener("submit", async e => { e.preventDefault(); const n = $("profName").value.trim(), a = parseInt($("profAge").value, 10), g = G.normalizeGender($("profGender").value), c = G.normalizeCountyName($("profCounty").value), ar = $("profArea").value.trim(); await sb.from("profiles").update({ name:n, age:a, gender:g, county:c, area:ar }).eq("id", state.user.id); Object.assign(state.user, { name:n, age:a, gender:g, county:c, area:ar }); await loadPublicData(); renderHeaderAuth(); renderDashboard(); showToast("Profile updated!"); });
  $("changePwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("newPwInput").value }); if (error) { $("changePwError").textContent = error.message; $("changePwError").classList.add("is-visible"); return; } e.target.reset(); showToast("Password updated!"); });
  async function savePrivacy() { const upd = { paused_all:$("togglePauseAllDiscovery").checked, allow_waves:$("toggleAllowWaves").checked, hide_from_nearby:$("toggleHideNearby").checked, allow_nearby_discovery:$("toggleAllowNearby").checked, show_online_status:$("toggleShowOnline").checked, show_last_seen:$("toggleShowLastSeen").checked, adult_media_confirmed:$("toggleAdultMedia").checked, who_can_initiate:$("whoCanInitiateSelect").value }; Object.assign(state.user, upd); await sb.from("profiles").update(upd).eq("id", state.user.id); await sb.from("introductions").update({ paused:upd.paused_all }).eq("user_id", state.user.id); await loadPublicData(); renderSections(); renderNearbyResults(); showToast("Privacy settings saved."); }
  ["togglePauseAllDiscovery","toggleShowOnline","toggleShowLastSeen","toggleAllowNearby","toggleHideNearby","toggleAdultMedia","toggleAllowWaves","whoCanInitiateSelect"].forEach(id => $(id).addEventListener("change", savePrivacy));
  $("techIssueForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("tech_issues").insert({ reporter_id:state.user.id, issue_type:$("techIssueType").value, description:$("techIssueDesc").value.trim() }); $("techIssueDesc").value = ""; await loadPrivateUserData(); renderDashboard(); showToast("Issue submitted."); });
  $("deleteAccountBtn").addEventListener("click", () => { if (!state.user) return; const reason = $("deleteReasonSelect").value; openConfirmModal("Request Account Deletion?", `Reason: "${reason}". Hides your profile, ends chats, and logs deletion for Admin.`, async () => { const uid = state.user.id; await sb.from("deletion_requests").insert({ user_id:uid, email:state.user.email, reason }); await sb.from("introductions").delete().eq("user_id", uid); await sb.from("conversations").update({ ended_by:uid, ended_by_name:"Deleted Account" }).or(`user_a.eq.${uid},user_b.eq.${uid}`); await sb.from("profiles").update({ paused_all:true, hide_from_nearby:true, is_online:false, name:"Deleted Account" }).eq("id", uid); await performSignOut(); showToast("Deletion request submitted."); }, "Delete Account"); });

  function openReportModal(targetType, targetId, lbl, def = "") { state.reportTarget = { targetType, targetId, displayLabel:lbl }; $("reportModalTitle").textContent = "Report"; $("reportTargetText").textContent = `Reporting ${lbl}. Confidential review by Nia Connect.`; if (def) $("reportReason").value = def; $("reportExplanation").value = ""; $("reportModal").classList.add("is-open"); }
  const closeReport = () => { $("reportModal").classList.remove("is-open"); state.reportTarget = null; };
  $("closeReportModal").addEventListener("click", closeReport); $("reportModal").addEventListener("click", e => { if (e.target === $("reportModal")) closeReport(); });
  $("reportForm").addEventListener("submit", async e => { e.preventDefault(); if (!state.reportTarget) return; const ref = "REP-" + Math.random().toString(36).slice(2,7).toUpperCase(); await sb.from("moderation_reports").insert({ ref, target_type:state.reportTarget.targetType, target_id:String(state.reportTarget.targetId), display_label:state.reportTarget.displayLabel, reason:$("reportReason").value, explanation:$("reportExplanation").value.trim(), reporter_id:state.user?state.user.id:null }); reportedSession.add(String(state.reportTarget.targetId)); closeReport(); renderSections(); renderNearbyResults(); renderMingle(); showToast(`Report submitted (${ref}).`); });

  $("adminBackDashBtn").addEventListener("click", () => navigateTo("dashboard")); $("adminSignOutBtn").addEventListener("click", performSignOut);
  document.querySelectorAll("[data-adm-tab]").forEach(b => b.addEventListener("click", () => { state.adminTab = b.getAttribute("data-adm-tab"); renderAdminTabs(); }));
  function renderAdminTabs() { document.querySelectorAll("[data-adm-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-adm-tab") === state.adminTab)); $("admVerifList").hidden = state.adminTab !== "verif"; $("admReportsList").hidden = state.adminTab !== "reports"; $("admTechList").hidden = state.adminTab !== "tech"; $("admContactList").hidden = state.adminTab !== "contact"; }
  async function loadAndRenderAdmin() {
    if (!state.user || !state.user.is_admin) return;
    const [vf, rp, tc, ct] = await Promise.all([sb.from("profiles").select("*").eq("verification_status","pending"), sb.from("moderation_reports").select("*").order("created_at", { ascending:false }), sb.from("tech_issues").select("*").order("created_at", { ascending:false }), sb.from("contact_messages").select("*").order("created_at", { ascending:false })]);
    const verifs = vf.data || [], reps = rp.data || [], techs = tc.data || [], contacts = ct.data || [];
    $("admVerifCnt").textContent = verifs.length; $("admRepCnt").textContent = reps.filter(r=>r.status==="open").length; $("admTechCnt").textContent = techs.filter(t=>t.status!=="resolved").length; $("admContactCnt").textContent = contacts.length; renderAdminTabs();
    $("admVerifList").innerHTML = !verifs.length ? `<div class="section-empty-box"><p>No pending verifications.</p></div>` : "";
    for (const v of verifs) {
      const docUrl = v.verif_doc_path ? await getSignedPrivateUrl(v.verif_doc_path) : "", card = document.createElement("div"); card.className = "dash-item";
      card.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(v.name)}, ${v.age} · ${escapeHtml(v.verif_phone)}</div><div class="dash-item-meta">${escapeHtml(v.email)} · ${escapeHtml(G.formatAuthorLocation(v))}</div>${docUrl?`<img src="${docUrl}" style="width:120px;height:120px;object-fit:cover;border-radius:10px;margin-top:8px;cursor:pointer;" data-z/>`:""}</div><div class="dash-item-actions"><button type="button" class="btn-primary" data-apv>Approve &#10003;</button><button type="button" class="btn-danger-soft" data-rej>Reject</button></div>`;
      if (card.querySelector("[data-z]")) card.querySelector("[data-z]").addEventListener("click", () => openLightbox(docUrl, `${v.name} Verification`));
      card.querySelector("[data-apv]").addEventListener("click", async () => { await sb.from("profiles").update({ verification_status:"verified" }).eq("id", v.id); await addNotification(v.id, { type:"verif_ok", category:"reqs", text:"Your account is now Verified ✓!", targetTab:"settings" }); loadAndRenderAdmin(); showToast("Approved."); });
      card.querySelector("[data-rej]").addEventListener("click", async () => { await sb.from("profiles").update({ verification_status:"rejected" }).eq("id", v.id); await addNotification(v.id, { type:"verif_no", category:"reqs", text:"Verification rejected — submit a clearer photo.", targetTab:"settings" }); loadAndRenderAdmin(); showToast("Rejected."); });
      $("admVerifList").appendChild(card);
    }
    $("admReportsList").innerHTML = !reps.length ? `<div class="section-empty-box"><p>No reports.</p></div>` : "";
    reps.forEach(r => { const card = document.createElement("div"); card.className = "dash-item"; card.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(r.ref)} · ${escapeHtml(r.reason)} (${escapeHtml(r.status)})</div><div class="dash-item-meta">${escapeHtml(r.display_label)} · ${escapeHtml(r.explanation||"")}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-dis>Dismiss</button>${(r.target_type==="member"||r.target_type==="introduction")?`<button type="button" class="btn-danger-soft" data-susp>Suspend User</button>`:""}</div>`; card.querySelector("[data-dis]").addEventListener("click", async () => { await sb.from("moderation_reports").update({ status:"dismissed" }).eq("id", r.id); loadAndRenderAdmin(); }); if (card.querySelector("[data-susp]")) card.querySelector("[data-susp]").addEventListener("click", async () => { await sb.from("profiles").update({ is_suspended:true, paused_all:true }).eq("id", r.target_id); await sb.from("moderation_reports").update({ status:"reviewed" }).eq("id", r.id); loadAndRenderAdmin(); showToast("Suspended."); }); $("admReportsList").appendChild(card); });
    $("admTechList").innerHTML = !techs.length ? `<div class="section-empty-box"><p>No tech issues.</p></div>` : "";
    techs.forEach(t => { const card = document.createElement("div"); card.className = "dash-item"; card.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.issue_type)} (${escapeHtml(t.status)})</div><div class="dash-item-meta">${escapeHtml(t.description||"")}</div></div><button type="button" class="btn-secondary">Mark Resolved</button>`; card.querySelector("button").addEventListener("click", async () => { await sb.from("tech_issues").update({ status:"resolved" }).eq("id", t.id); loadAndRenderAdmin(); }); $("admTechList").appendChild(card); });
    $("admContactList").innerHTML = !contacts.length ? `<div class="section-empty-box"><p>No contact messages.</p></div>` : "";
    contacts.forEach(c => { const card = document.createElement("div"); card.className = "dash-item"; card.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(c.name)} (${escapeHtml(c.email)})</div><div class="dash-item-meta">${escapeHtml(c.message)}</div></div>`; $("admContactList").appendChild(card); });
  }

  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeAllMenus(); closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeNiaSigModal(); closeReport(); closeConfirm(); } });

  async function initApp() {
    populateLocationsUI();
    sb.auth.onAuthStateChange(event => { if (event === "PASSWORD_RECOVERY") $("recoverySetPwModal").classList.add("is-open"); });
    const { data: { session } } = await sb.auth.getSession();
    if (session && session.user) await hydrateSignedInUser(session.user);
    else await loadPublicData();
    if (location.hash.startsWith("#mingle=")) { state.activeMingleId = location.hash.replace("#mingle=",""); state.currentPage = "meet"; state.meetTab = "mingle"; }
    else if (["#intros","#nearby","#mingle","#wave"].includes(location.hash)) { state.currentPage = "meet"; state.meetTab = location.hash.slice(1); }
    else if (location.hash === "#dashboard" && state.user) state.currentPage = "dashboard";
    else if (location.hash === "#admin" && state.user?.is_admin) state.currentPage = "admin";
    renderMoodArea(); navigateTo(state.currentPage, null, true); pushAppHistory(true);
  }
  initApp();
})();
