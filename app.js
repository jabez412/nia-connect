
(function () {
  const G = window.NiaGeo;
  const $ = id => document.getElementById(id);
  const mem = {};
  const safeStorage = {
    get(k, fb) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return k in mem ? mem[k] : fb; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    remove(k) { delete mem[k]; try { localStorage.removeItem(k); } catch {} },
    getSession(k, fb) { try { const r = sessionStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return fb; } },
    setSession(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
    removeSession(k) { try { sessionStorage.removeItem(k); } catch {} }
  };

  const migrateArr = (k, a) => { let c = false; const o = (a || []).map(i => { const r = G.migrateRecord(i); if (r.changed) c = true; return r.record; }); if (c) safeStorage.set(k, o); return o; };
  const escapeHtml = s => String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const localNowIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const buildThreadId = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join("__");
  const COLORS = ["#d83b72","#8e24aa","#ef6c00","#6d1d4b","#00897b","#3949ab"];
  const avatarBg = n => { let h = 0; for (let i = 0; i < (n||"N").length; i++) h = (h * 31 + n.charCodeAt(i)) % COLORS.length; return COLORS[Math.abs(h)]; };

  let toastT = null;
  function showToast(m) { $("toast").textContent = m; $("toast").classList.add("is-visible"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("is-visible"), 3400); }
  function formatRelativeTime(ts) { if (!ts) return "Recently"; const m = Math.floor(Math.max(0, Date.now() - ts) / 6e4); if (m < 2) return "Just now"; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : (Math.floor(h / 24) === 1 ? "Yesterday" : `${Math.floor(h / 24)}d ago`); }
  function shareSiteOrLink(title, text, url) { if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; } navigator.clipboard?.writeText(url).catch(() => {}); showToast("Copied — ready to share!"); }
  function playRingBeep() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ctx = new AC(), osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.setValueAtTime(520, ctx.currentTime); osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14); g.gain.setValueAtTime(0.06, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); osc.connect(g); g.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.36); } catch {} }

  const DRAFT_KEY = "nia_msg_drafts_v1";
  const getDraft = k => (safeStorage.get(DRAFT_KEY, {}))[k] || "";
  const setDraft = (k, val) => { const d = safeStorage.get(DRAFT_KEY, {}); if (val && val.trim()) d[k] = val; else delete d[k]; safeStorage.set(DRAFT_KEY, d); };

  let deferredInstallPrompt = null, lastScrollY = window.scrollY;
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("./sw.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstallPrompt = e; });
  async function handleInstallAppClick() {
    closeAllMenus();
    if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); const r = await deferredInstallPrompt.userChoice.catch(() => ({ outcome:"dismissed" })); if (r.outcome === "accepted") showToast("Nia Connect installed!"); deferredInstallPrompt = null; return; }
    showToast(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "iPhone: Tap Share in Safari → 'Add to Home Screen'." : "Android Chrome: Tap ⋮ → 'Install app' or 'Add to Home screen'.");
  }
  $("dashInstallAppBtn").addEventListener("click", handleInstallAppClick);
  $("closeInstallBannerBtn").addEventListener("click", () => { $("dashInstallBanner").hidden = true; });
  window.addEventListener("scroll", () => { const y = window.scrollY, nav = $("mobileBottomNav"); if (!nav || nav.hidden) return; if (y > lastScrollY + 18 && y > 80) nav.classList.add("is-hidden-scroll"); else if (y < lastScrollY - 12 || y < 50) nav.classList.remove("is-hidden-scroll"); lastScrollY = y; }, { passive:true });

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

  const NOW = Date.now(), PAGE_SIZE = 10, PHOTO_PAGE_SIZE = 8, WAVE_COOLDOWN_MS = 15 * 60 * 1000, ONLINE_TTL_MS = 150000;
  const INITIAL_INTROS = [
    {id:"w1",authorEmail:"lydia@demo.nia",gender:"female",name:"Lydia",age:26,county:"Nairobi",area:"Kilimani",verified:false,allowWaves:true,publishedAt:NOW-144e5,isOnline:false,lastSeenAt:NOW-144e5,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Kilimani",meetingDateTime:"",text:"In the mood for some fun tonight—who's free?"},
    {id:"w2",authorEmail:"mercy@demo.nia",gender:"female",name:"Mercy",age:25,county:"Nairobi",area:"Westlands",verified:true,allowWaves:true,publishedAt:NOW-30e5,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Westlands",meetingDateTime:"",text:"Anyone for a night out"},
    {id:"w3",authorEmail:"lucy@demo.nia",gender:"female",name:"Lucy",age:27,county:"Nairobi",area:"South B",verified:false,allowWaves:true,publishedAt:NOW-144e5,isOnline:false,lastSeenAt:NOW-144e5,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"South B",meetingDateTime:"",text:"I'm lonely, need company"},
    {id:"w4",authorEmail:"faith@demo.nia",gender:"female",name:"Faith",age:28,county:"Nairobi",area:"Kasarani",verified:true,allowWaves:true,publishedAt:NOW-18e5,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"TRM / Roysambu",meetingDateTime:"Tonight 8:00 PM",text:"Snaps, video chats, and good vibes—let\u2019s connect."},
    {id:"m1",authorEmail:"brian@demo.nia",gender:"male",name:"Brian",age:28,county:"Nairobi",area:"Donholm",verified:true,allowWaves:true,publishedAt:NOW-72e5,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Donholm",meetingDateTime:"Tonight 7:30 PM",text:"Anyone for a night out"},
    {id:"m2",authorEmail:"kevin@demo.nia",gender:"male",name:"Kevin",age:30,county:"Nairobi",area:"Westlands",verified:false,allowWaves:true,publishedAt:NOW-18e6,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Westlands",meetingDateTime:"",text:"Up late and looking for someone to come over."}
  ];

  const INITIAL_NEARBY = [
    {email:"zuri@demo.nia",name:"Zuri",age:23,gender:"female",county:"Nairobi",area:"Kilimani",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},text:"Around Kilimani tonight — anyone up for good vibes and a chill drink?"},
    {email:"asha@demo.nia",name:"Asha",age:26,gender:"female",county:"Nairobi",area:"Karen",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},text:"Looking for genuine company around Karen / Lang'ata."},
    {email:"malik@demo.nia",name:"Malik",age:29,gender:"male",county:"Nairobi",area:"Westlands",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},text:"Westlands tonight — let's link up and see where the vibe goes."}
  ];

  const INITIAL_MINGLE = [
    {id:"mg_1",county:"Nairobi",topic:"Know My Neighbours",authorEmail:"kevin@demo.nia",authorName:"Kevin",admins:["kevin@demo.nia"],participants:["kevin@demo.nia","mercy@demo.nia"],kicked:[],title:"Anyone around Kilimani & Westlands for a chilled coffee meetup?",body:"Looking to connect with friendly neighbours nearby for honest conversation and weekend hangout plans.",photo:"",createdAt:NOW-72e5,comments:[{id:"mc_1",authorEmail:"mercy@demo.nia",authorName:"Mercy",isGuest:false,text:"Hey Kevin! Around Westlands here.",photo:"",createdAt:NOW-32e5}]},
    {id:"mg_2",county:"Nairobi",topic:"Nightlife & Outings",authorEmail:"faith@demo.nia",authorName:"Faith",admins:["faith@demo.nia"],participants:["faith@demo.nia"],kicked:[],title:"Saturday?",body:"Planning a relaxed small-group evening out in Kilimani / Kileleshwa. Share your favorite spot and vibe.",photo:"",createdAt:NOW-14e6,comments:[]},
    {id:"mg_3",county:"Nairobi",topic:"Relationships",authorEmail:"brian@demo.nia",authorName:"Brian",admins:["brian@demo.nia"],participants:["brian@demo.nia"],kicked:[],title:"What makes a first message stand out when meeting someone new?",body:"Short hellos rarely get replies. Drop the openers that actually sparked a real conversation for you.",photo:"",createdAt:NOW-18e6,comments:[]},
    {id:"mg_4",county:"Nairobi",topic:"Road Trips",authorEmail:"grace@demo.nia",authorName:"Grace",admins:["grace@demo.nia"],participants:["grace@demo.nia"],kicked:[],title:"Sunday morning walk at Karura Forest",body:"Meeting at Limuru Road gate around 8:30am for fresh air and coffee after. Anyone keen to join?",photo:"",createdAt:NOW-864e5,comments:[]}
  ];

  const KEYS = {user:"nia_meet_user_v1",remember:"nia_remember_me",accounts:"nia_meet_accounts_v1",customIntros:"nia_meet_custom_intros_v1",likesByUser:"nia_meet_likes_by_user_v2",likesReceived:"nia_meet_likes_received_v1",sharedConversations:"nia_shared_conversations_v3",notifications:"nia_meet_notifications_v2",favourites:"nia_meet_favourites_v1",blocked:"nia_meet_blocked_v1",reports:"nia_moderation_reports_v1",techIssues:"nia_tech_issues_v1",contactMsgs:"nia_contact_messages_v1",moodDraft:"nia_meet_mood_draft_v5",mingle:"nia_mingle_threads_v1",mingleLikes:"nia_mingle_likes_v1",mingleFavs:"nia_mingle_favs_v1",photoRequests:"nia_photo_requests_v1",verifRequests:"nia_verif_requests_v1",calls:"nia_calls_v1",waves:"nia_waves_v1"};
  if (localStorage.getItem(KEYS.remember) === "0" && !sessionStorage.getItem("nia_tab_active")) safeStorage.remove(KEYS.user);
  const rawTabUser = safeStorage.getSession(KEYS.user, null) || safeStorage.get(KEYS.user, null);
  let initU = null;
  if (rawTabUser) { const m = G.migrateRecord(rawTabUser); initU = m.record; if (!initU.onBreak) { initU.isOnline = true; initU.lastSeenAt = Date.now(); } safeStorage.setSession(KEYS.user, initU); }
  const svD = safeStorage.get(KEYS.moodDraft, {templateId:null,customMessage:"",meetingLocation:"",meetingDateTime:"",duration:"7d"});

  const state = {
    currentPage:"home", lastPageBeforeInfo:"home", meetTab:"intros", guestGender:"all", nearGuestGender:"all", vibeChip:"all", introOnlineOnly:false,
    composerOpen:Boolean(svD.templateId), activeDashTab:"inbox", dashMobileMenu:true, inboxFilter:"active", lfSubTab:"likes",
    activeThreadId:null, mobileChatOpen:false, replyingToMessage:null, isSendingMessage:false, isEditingMyIntro:false,
    showDashPic:false, justMessagedTid:null, justMessagedCardId:null, user:initU,
    accounts:migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])), customIntros:migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, [])),
    likesByUser:safeStorage.get(KEYS.likesByUser, {}), likesReceivedByUser:safeStorage.get(KEYS.likesReceived, {}),
    sharedConversations:safeStorage.get(KEYS.sharedConversations, {}), notificationsByUser:safeStorage.get(KEYS.notifications, {}),
    favouritesByUser:safeStorage.get(KEYS.favourites, {}), blockedByUser:safeStorage.get(KEYS.blocked, {}),
    moderationReports:safeStorage.get(KEYS.reports, []), techIssues:safeStorage.get(KEYS.techIssues, []), contactMessages:safeStorage.get(KEYS.contactMsgs, []),
    mingleThreads:safeStorage.get(KEYS.mingle, INITIAL_MINGLE), mingleLikes:safeStorage.get(KEYS.mingleLikes, { mg_2:Array(7).fill("x"), mg_3:Array(14).fill("x"), mg_4:Array(5).fill("x") }), mingleFavs:safeStorage.get(KEYS.mingleFavs, {}),
    photoRequests:safeStorage.get(KEYS.photoRequests, []), verifRequests:safeStorage.get(KEYS.verifRequests, []), waves:safeStorage.get(KEYS.waves, []),
    mingleFilterMode:"all", mingleSearch:"", activeMingleId:null, editingMingleCommentId:null, waveHistoryTab:"received", expandedTextIds:new Set(), activeReplyId:null, highlightedId:null,
    limits:{male:PAGE_SIZE, female:PAGE_SIZE, nearby:PAGE_SIZE, nearPhotos:PHOTO_PAGE_SIZE}, introFilter:{kw:"", age:"any", county:"all", area:""},
    nearDiscovery:{mode:"none",coords:null,label:"",manualCounty:"Nairobi",manualArea:""}, nearFilters:{dist:"25",age:"any",onlineOnly:false},
    pendingAction:null, pendingAdultAction:null, reportTarget:null, voiceRecorder:null, voiceChunks:[], pendingVoiceDataUrl:null, voiceTimerInt:null, voiceSecs:0,
    verifSelfieData:"", verifDocData:"", mingleNewPicData:"", mingleReplyPicData:"",
    activeCall:null, callStream:null, callTimerInt:null, callSeconds:0, micMuted:false, camOff:false,
    selectedTemplateId:svD.templateId || null, customMessage:svD.customMessage || "", meetingLocation:svD.meetingLocation || "", meetingDateTime:svD.meetingDateTime || "", duration:svD.duration || "7d", isPublishing:false
  };

  window.addEventListener("storage", e => {
    if (e.key === KEYS.calls) checkIncomingCalls();
    if (Object.values(KEYS).includes(e.key)) {
      state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); state.notificationsByUser = safeStorage.get(KEYS.notifications, {});
      state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, [])); state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, []));
      state.likesReceivedByUser = safeStorage.get(KEYS.likesReceived, {}); state.mingleThreads = safeStorage.get(KEYS.mingle, INITIAL_MINGLE);
      state.mingleLikes = safeStorage.get(KEYS.mingleLikes, {}); state.mingleFavs = safeStorage.get(KEYS.mingleFavs, {}); state.waves = safeStorage.get(KEYS.waves, []);
      state.photoRequests = safeStorage.get(KEYS.photoRequests, []); state.verifRequests = safeStorage.get(KEYS.verifRequests, []); state.blockedByUser = safeStorage.get(KEYS.blocked, {});
      renderHeaderAuth(); updateBottomNavBadges();
      if (state.currentPage === "meet") { renderMoodArea(); renderSections(); renderNearbyResults(); renderWaveSection(); }
      if (state.currentPage === "mingle") renderMingle();
      const rec = state.voiceRecorder && state.voiceRecorder.state === "recording";
      if (state.currentPage === "dashboard" && !rec && (!document.activeElement || document.activeElement.id !== "chatTextInput")) renderDashboard();
    }
  });

  /* MODALS & INFO */
  document.querySelectorAll("[data-pw-for]").forEach(b => b.addEventListener("click", () => { const inp = $(b.getAttribute("data-pw-for")), isP = inp.type === "password"; inp.type = isP ? "text" : "password"; b.textContent = isP ? "Hide" : "Show"; }));
  let confirmCallback = null;
  function openConfirmModal(title, msg, onOk, okLabel = "Confirm") { $("confirmModalTitle").textContent = title; $("confirmModalMsg").textContent = msg; $("okConfirmBtn").textContent = okLabel; confirmCallback = onOk; $("confirmModal").classList.add("is-open"); }
  const closeConfirm = () => { $("confirmModal").classList.remove("is-open"); confirmCallback = null; };
  $("closeConfirmModal").addEventListener("click", closeConfirm); $("cancelConfirmBtn").addEventListener("click", closeConfirm); $("confirmModal").addEventListener("click", e => { if (e.target === $("confirmModal")) closeConfirm(); });
  $("okConfirmBtn").addEventListener("click", () => { const fn = confirmCallback; closeConfirm(); if (fn) fn(); });

  function openLightbox(src, caption = "", isVideo = false) { $("lightboxMediaBox").innerHTML = isVideo ? `<video src="${src}" controls autoplay style="width:100%;max-height:70vh;border-radius:14px;background:#000;"></video>` : `<img src="${src}" alt="Media" style="width:100%;max-height:70vh;object-fit:contain;border-radius:14px;background:#1c0e16;"/>`; $("lightboxCaption").textContent = caption; $("photoLightboxModal").classList.add("is-open"); }
  const closeLightbox = () => { $("photoLightboxModal").classList.remove("is-open"); $("lightboxMediaBox").innerHTML = ""; };
  $("closeLightboxModal").addEventListener("click", closeLightbox); $("photoLightboxModal").addEventListener("click", e => { if (e.target === $("photoLightboxModal")) closeLightbox(); });

  function requireAdultConsent(onAccepted) { if (state.user && state.user.adultMediaConfirmed) { onAccepted(); return; } state.pendingAdultAction = onAccepted; $("adultConsentModal").classList.add("is-open"); }
  const closeAdultConsent = () => { $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; };
  $("closeAdultConsentModal").addEventListener("click", closeAdultConsent); $("declineAdultConsentBtn").addEventListener("click", closeAdultConsent); $("adultConsentModal").addEventListener("click", e => { if (e.target === $("adultConsentModal")) closeAdultConsent(); });
  $("acceptAdultConsentBtn").addEventListener("click", () => { if (state.user) { state.user.adultMediaConfirmed = true; saveUserUpdate(); } const fn = state.pendingAdultAction; $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; if ($("toggleAdultMedia")) $("toggleAdultMedia").checked = true; showToast("18+ confirmation saved."); if (fn) fn(); });

  function renderInfoPage(slug) {
    const box = $("infoPageContent");
    if (slug === "about") box.innerHTML = `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across Nairobi hook up, hang out, or connect privately—with discreet text introductions and an opt-in People Near You photo grid.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "how") box.innerHTML = `<span class="section-tag">How It Works</span><h1>Fast, discreet, and clear</h1><p class="info-lead">1. Turn on your location to see people closest to you or browse text vibes. 2. Wave &#128075; or reply privately. 3. Request Profile Pics, Photos, or Videos privately.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "terms") box.innerHTML = `<span class="section-tag">Terms &amp; Conditions</span><h1>Nia Connect Terms of Use</h1><p class="info-lead">1. Strictly 18 years or older.<br><br>2. Harassment, scams, impersonation, and illegal activity are strictly prohibited.<br><br>3. Never send money before meeting safely in a public place.</p><button type="button" class="btn-primary" id="infoGoMeet">Agree &amp; Continue</button>`;
    else if (slug === "safety") box.innerHTML = `<span class="section-tag">Privacy Policy</span><h1>Your safety &amp; privacy come first</h1><p class="info-lead">Strictly 18+. Exact coordinates never show publicly, email stays private, public walls block phone numbers &amp; links, and raw chat photos/videos stay on our phone app.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`;
    else {
      box.innerHTML = `<span class="section-tag">Contact Us</span><h1>Reach the Nia Connect team</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`;
      $("contactUsForm").addEventListener("submit", e => { e.preventDefault(); state.contactMessages.unshift({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim(), createdAt:new Date().toISOString() }); safeStorage.set(KEYS.contactMsgs, state.contactMessages); e.target.reset(); showToast("Message sent."); });
    }
    if ($("infoGoMeet")) $("infoGoMeet").addEventListener("click", () => navigateTo("meet"));
  }

  /* NAVIGATION */
  function syncDefaultCounties() { ["mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty","introCountyFilter","mingleFilterCounty"].forEach(id => { if ($(id)) $(id).value = "Nairobi"; }); }
  function pushAppHistory(replace = false) {
    let hash = `#${state.currentPage}`;
    if (state.currentPage === "meet") hash = `#${state.meetTab}`; else if (state.currentPage === "mingle") hash = state.activeMingleId ? `#mingle=${state.activeMingleId}` : "#mingle";
    try { if (replace) history.replaceState({ page:state.currentPage }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage }, "", hash); } catch {}
  }
  window.addEventListener("popstate", () => {
    if (document.querySelector(".modal-backdrop.is-open")) { closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeReport(); closeConfirm(); return; }
    const h = location.hash || "#home";
    if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); navigateTo("mingle", null, true); }
    else if (h === "#mingle") { state.activeMingleId = null; navigateTo("mingle", null, true); }
    else if (["#intros","#nearby","#wave"].includes(h)) { state.meetTab = h.slice(1); navigateTo("meet", null, true); }
    else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); }
    else navigateTo("home", null, true);
  });

  function updateBottomNavBadges() {
    const showNav = ["meet","mingle","dashboard"].includes(state.currentPage);
    $("mobileBottomNav").hidden = !showNav; $("mobileBottomNav").classList.remove("is-hidden-scroll");
    const em = state.user ? state.user.email.toLowerCase() : "", unreadMsgs = em ? getAuthorizedThreads(em).filter(t => isThreadUnread(t, em)).length : 0, likesUnseen = em ? (state.notificationsByUser[em] || []).filter(n => n.unread && n.type === "like").length : 0;
    const ib = $("bottomInboxBadge"), lb = $("bottomLikesBadge"); ib.hidden = unreadMsgs === 0; ib.textContent = unreadMsgs; lb.hidden = likesUnseen === 0; lb.textContent = likesUnseen;
    document.querySelectorAll("[data-bottom-nav]").forEach(b => { const k = b.getAttribute("data-bottom-nav"); b.classList.toggle("is-active", (k==="discover"&&state.currentPage==="meet")||(k==="inbox"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="inbox")||(k==="likes"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="likesfavs")||(k==="profile"&&state.currentPage==="dashboard"&&state.dashMobileMenu)); });
  }
  document.querySelectorAll("[data-bottom-nav]").forEach(b => b.addEventListener("click", () => {
    const k = b.getAttribute("data-bottom-nav"); if (k === "discover") { navigateTo("meet"); return; }
    if (!state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to continue."); return; }
    if (k === "inbox") { state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = false; navigateTo("dashboard"); }
    else if (k === "likes") { state.activeDashTab = "likesfavs"; state.dashMobileMenu = false; clearNotificationType("like"); navigateTo("dashboard"); }
    else if (k === "profile") { state.dashMobileMenu = true; navigateTo("dashboard"); }
  }));

  function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to open your Profile & Inbox."); return; }
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page;
    $("viewHome").hidden = page !== "home"; $("viewInfo").hidden = page !== "info"; $("viewMeet").hidden = page !== "meet"; $("viewMingle").hidden = page !== "mingle"; $("viewDashboard").hidden = page !== "dashboard"; $("viewAdmin").hidden = true;
    closeAllMenus(); if (page === "info" && slug) renderInfoPage(slug);
    renderHeaderAuth(); updateBottomNavBadges();
    if (page === "meet") { syncDefaultCounties(); switchMeetTab(state.meetTab, true); renderMoodArea(); renderSections(); renderNearbyResults(); renderWaveSection(); }
    if (page === "mingle") { syncDefaultCounties(); renderMingle(); }
    if (page === "dashboard") renderDashboard();
    if (!fromHistory) pushAppHistory(); window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo(el.getAttribute("data-nav")); }));
  document.querySelectorAll("[data-info-page]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo("info", el.getAttribute("data-info-page")); }));
  $("infoBackBtn").addEventListener("click", () => navigateTo(state.lastPageBeforeInfo || "home"));
  function closeAllMenus() { document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); }
  document.addEventListener("click", e => { if (!e.target.closest(".app-menu-wrap")) closeAllMenus(); });
  $("heroVibeJumpBtn").addEventListener("click", () => navigateTo("meet"));
  $("homeShareBtn").addEventListener("click", () => shareSiteOrLink("Nia Connect", "Today Could Be Anything. Join Nia Connect (18+).", window.location.href.split("#")[0]));

  function renderAppHeaderNav(el, mode) {
    if (!el) return; const u = unreadNotifsCount(), loggedIn = Boolean(state.user);
    el.innerHTML = `${mode!=="home"?`<button type="button" class="nav-chip-btn" data-gh>Home</button>`:""}<button type="button" class="header-mingle-pill${mode==="mingle"?" is-active":""}" data-gmg>Mingle &amp; Discuss</button>${loggedIn?`<button type="button" class="header-bell-btn" data-gn title="Notifications">&#128276;${u>0?`<span class="header-bell-badge">${u}</span>`:""}</button><button type="button" class="header-user-chip" data-gd>${escapeHtml(state.user.name)}</button>`:`<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}<div class="app-menu-wrap" style="position:relative;"><button type="button" class="menu-toggle" data-mt>&#9776;</button><nav class="nav-drawer app-drawer" data-dr><ul class="nav-list"><li><a href="#home" class="nav-link" data-gh2>Home</a></li><li><a href="#meet" class="nav-link" data-gmeet>Meet &amp; Date</a></li><li><a href="#mingle" class="nav-link" data-gmg2>Mingle &amp; Discuss</a></li><li class="nav-divider"></li><li><a href="#about" class="nav-link" data-ip="about">About Us</a></li><li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li><li><a href="#terms" class="nav-link" data-ip="terms">Terms &amp; Conditions</a></li><li><a href="#safety" class="nav-link" data-ip="safety">Privacy Policy</a></li><li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li><li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>${loggedIn?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}</ul></nav></div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const was = dr.classList.contains("is-open"); closeAllMenus(); if (!was) dr.classList.add("is-open"); });
    el.querySelectorAll("[data-gh],[data-gh2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); navigateTo("home"); }));
    el.querySelectorAll("[data-gmg],[data-gmg2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); state.activeMingleId = null; navigateTo("mingle"); }));
    if (el.querySelector("[data-gmeet]")) el.querySelector("[data-gmeet]").addEventListener("click", e => { e.preventDefault(); navigateTo("meet"); });
    el.querySelectorAll("[data-ip]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); navigateTo("info", a.getAttribute("data-ip")); }));
    el.querySelector("[data-inst]").addEventListener("click", handleInstallAppClick);
    if (loggedIn) { el.querySelector("[data-gn]").addEventListener("click", () => { state.activeDashTab = "notifications"; state.dashMobileMenu = false; navigateTo("dashboard"); }); el.querySelector("[data-gd]").addEventListener("click", () => { state.dashMobileMenu = true; state.mobileChatOpen = false; navigateTo("dashboard"); }); el.querySelector("[data-so]").addEventListener("click", performSignOut); }
    else { el.querySelector("[data-si]").addEventListener("click", () => { state.pendingAction = null; openSignInModal("Sign in to Nia Connect."); }); el.querySelector("[data-jn]").addEventListener("click", () => { state.pendingAction = null; openRegisterModal("Create an account (18+ only)."); }); }
  }
  function renderHeaderAuth() { renderAppHeaderNav($("authNavHome"), "home"); renderAppHeaderNav($("authNavMeet"), "meet"); renderAppHeaderNav($("authNavMingle"), "mingle"); renderAppHeaderNav($("authNavDash"), "dash"); }

  function populateLocationsUI() {
    ["introCountyFilter","mingleFilterCounty","mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty"].forEach(id => { if ($(id)) $(id).innerHTML = `<option value="Nairobi" selected>Nairobi County</option>`; });
    const areasHtml = G.getAreasForCounty("Nairobi").map(a => `<option value="${escapeHtml(a)}"></option>`).join("");
    ["introAreaSuggestions","nearManualAreaSuggestions","waveAreaSuggestions","regAreaSuggestions","profAreaSuggestions"].forEach(id => { if ($(id)) $(id).innerHTML = areasHtml; });
    if ($("meetingDateTimeInput")) $("meetingDateTimeInput").min = localNowIso();
    syncDefaultCounties();
  }

  /* HELPERS & NOTIFICATIONS (10 -> 9 -> 0) */
  const resolveIntroEmail = i => (i.email || i.authorEmail || i.memberId || `${String(i.name||"member").toLowerCase().replace(/\s+/g,"")}@demo.nia`).toLowerCase();
  const getMemberAccount = em => { if (!em) return null; const e = em.toLowerCase(); return state.accounts.find(a => a.email === e) || INITIAL_NEARBY.find(m => m.email === e) || INITIAL_INTROS.find(i => i.authorEmail === e) || null; };
  const isMemberVerified = em => { const m = getMemberAccount(em); return Boolean(m && m.verified); };
  const getVerificationBadgeHtml = em => isMemberVerified(em) ? `<span class="verified-pill">Verified</span>` : `<span class="unverified-pill">Unverified</span>`;
  const isUserGenuinelyOnline = rec => { if (!rec) return false; const em = rec.email || rec.authorEmail, live = (em && state.accounts.find(a => a.email === em.toLowerCase())) || rec; return Boolean(!live.onBreak && live.isOnline && (Date.now() - (live.lastSeenAt || 0) <= ONLINE_TTL_MS)); };
  const getBlockedSet = () => state.user ? new Set(state.blockedByUser[state.user.email] || []) : new Set();
  const isBlockedBetween = (a, b) => { const x = String(a||"").toLowerCase(), y = String(b||"").toLowerCase(), bl = safeStorage.get(KEYS.blocked, {}); return (bl[x]||[]).includes(y) || (bl[y]||[]).includes(x); };

  function blockMember(email, name) { if (!state.user) return; const em = state.user.email.toLowerCase(), target = String(email).toLowerCase(), s = getBlockedSet(); s.add(target); state.blockedByUser[em] = [...s]; safeStorage.set(KEYS.blocked, state.blockedByUser); state.photoRequests = state.photoRequests.filter(r => !((r.ownerEmail===em&&r.requesterEmail===target)||(r.ownerEmail===target&&r.requesterEmail===em))); safeStorage.set(KEYS.photoRequests, state.photoRequests); state.activeThreadId = null; state.mobileChatOpen = false; renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`${name} blocked.`); }
  function unblockMember(email) { if (!state.user) return; const s = getBlockedSet(); s.delete(email); state.blockedByUser[state.user.email] = [...s]; safeStorage.set(KEYS.blocked, state.blockedByUser); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); renderDashboard(); showToast("Unblocked."); }

  function addNotification(em, p) {
    if (!em) return; const t = em.toLowerCase(), rec = getMemberAccount(t), prefs = (rec && rec.notifPrefs) || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    if (rec && rec.onBreak) return; if (p.category && prefs[p.category] === false) return;
    if (p.threadId) { const th = (safeStorage.get(KEYS.sharedConversations, {}))[p.threadId]; if (th && (th.mutedBy || []).includes(t)) return; }
    state.notificationsByUser = safeStorage.get(KEYS.notifications, {}); const l = state.notificationsByUser[t] || [];
    l.unshift({ id:"nt_"+Date.now()+"_"+Math.floor(Math.random()*999), unread:true, createdAt:Date.now(), ...p });
    state.notificationsByUser[t] = l; safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); updateBottomNavBadges();
  }
  function clearNotificationType(type) { if (!state.user) return; const em = state.user.email.toLowerCase(); state.notificationsByUser = safeStorage.get(KEYS.notifications, {}); if (!state.notificationsByUser[em]) return; state.notificationsByUser[em].forEach(n => { if (n.type === type) n.unread = false; }); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); updateBottomNavBadges(); }
  const unreadNotifsCount = () => state.user ? (state.notificationsByUser[state.user.email] || []).filter(n => n.unread).length : 0;

  function getAuthorizedThreads(em) { if (!em) return []; const e = em.toLowerCase(), bl = getBlockedSet(); state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); return Object.values(state.sharedConversations).filter(th => Array.isArray(th.participants) && th.participants.includes(e) && !(th.ignoredBy||[]).includes(e) && !bl.has(th.participants.find(p => p !== e) || e)).sort((a,b) => (b.messages[b.messages.length-1]?.createdAt||0)-(a.messages[a.messages.length-1]?.createdAt||0)); }
  const hasMessagedMember = rec => { if (!state.user || !rec) return null; const tid = buildThreadId(state.user.email, rec), th = (safeStorage.get(KEYS.sharedConversations, {}))[tid]; return (th && th.messages && th.messages.some(m => m.senderEmail === state.user.email.toLowerCase())) ? tid : null; };
  const isThreadUnread = (th, em) => { const last = th.messages[th.messages.length - 1]; return Boolean(last && last.senderEmail !== em && last.createdAt > ((th.readBy && th.readBy[em]) || 0)); };
  function markThreadRead(tid, em) {
    state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); const th = state.sharedConversations[tid]; if (!th || !th.participants.includes(em)) return;
    th.readBy = th.readBy || {}; th.readBy[em] = Date.now(); safeStorage.set(KEYS.sharedConversations, state.sharedConversations);
    state.notificationsByUser = safeStorage.get(KEYS.notifications, {});
    if (state.notificationsByUser[em]) { state.notificationsByUser[em].forEach(n => { if (n.threadId === tid && (n.type==="message"||n.type==="voice")) n.unread = false; }); safeStorage.set(KEYS.notifications, state.notificationsByUser); }
    renderHeaderAuth(); updateBottomNavBadges();
  }

  function canInitiateWith(recEmail) {
    const rec = String(recEmail || "").toLowerCase(); if (!state.user) return { ok:false, reason:"Please sign in first." }; if (state.user.onBreak) return { ok:false, reason:"You are currently on a break." };
    const recAcc = getMemberAccount(rec); if (recAcc && recAcc.onBreak) return { ok:false, reason:"This member is currently taking a break." };
    const sender = state.user.email.toLowerCase(), tid = buildThreadId(sender, rec), ex = (safeStorage.get(KEYS.sharedConversations, {}))[tid];
    if (ex && ex.endedBy) return { ok:false, reason:`This conversation was ended by ${ex.endedBy.name}.` }; if (ex && ex.messages && ex.messages.length) return { ok:true };
    const rule = (recAcc && recAcc.whoCanInitiate) || "anyone";
    if (rule === "paused") return { ok:false, reason:"Not accepting new conversations." }; if (rule === "verified" && !state.user.verified) return { ok:false, reason:"Verified members only." };
    if (rule === "liked" && !((safeStorage.get(KEYS.likesByUser, {}))[rec] || []).includes(sender)) return { ok:false, reason:"Only members they liked." };
    return { ok:true };
  }

  function sendPrivateMessage({ recipientEmail, recipientProfile, text = "", voiceDataUrl = null, replyTo = null, bypassCheck = false }) {
    if (!state.user) return { ok:false, error:"Sign in first." };
    const sender = state.user.email.toLowerCase(), rec = String(recipientEmail||"").trim().toLowerCase();
    if (!rec || rec === sender) return { ok:false, error:"Invalid recipient." };
    if (isBlockedBetween(sender, rec)) return { ok:false, error:"Messaging unavailable (blocked)." };
    const clean = String(text || "").trim(); if (!clean && !voiceDataUrl) return { ok:false, error:"Write a message or record a voice note." };
    if (!bypassCheck) { const ck = canInitiateWith(rec); if (!ck.ok) return { ok:false, error:ck.reason }; }
    state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); const tid = buildThreadId(sender, rec); let th = state.sharedConversations[tid];
    if (!th) th = { threadId:tid, participants:[sender, rec].sort(), participantProfiles:{}, archivedBy:[], ignoredBy:[], mutedBy:[], readBy:{}, messages:[] };
    th.participantProfiles[sender] = { name:state.user.name, age:state.user.age, gender:G.normalizeGender(state.user.gender), county:"Nairobi", area:state.user.area||"" };
    if (recipientProfile) th.participantProfiles[rec] = { name:recipientProfile.name, age:recipientProfile.age||"", gender:G.normalizeGender(recipientProfile.gender), county:"Nairobi", area:recipientProfile.area||"" };
    th.archivedBy = (th.archivedBy||[]).filter(x => x !== sender && x !== rec); th.ignoredBy = (th.ignoredBy||[]).filter(x => x !== sender); th.readBy = th.readBy || {}; th.readBy[sender] = Date.now();
    th.messages.push({ id:"msg_"+Date.now()+"_"+Math.floor(Math.random()*999), senderEmail:sender, recipientEmail:rec, text:clean, voiceDataUrl:voiceDataUrl||null, replyTo:replyTo||null, createdAt:Date.now() });
    state.sharedConversations[tid] = th;
    if (!safeStorage.set(KEYS.sharedConversations, state.sharedConversations)) return { ok:false, error:"Storage full — clear old voice notes." };
    setDraft("inbox:" + tid, ""); setDraft("reply:" + rec, ""); state.activeThreadId = tid;
    addNotification(rec, { type:voiceDataUrl?"voice":"message", category:"msg", text:voiceDataUrl?`New voice note from ${state.user.name}.`:`New private message from ${state.user.name}.`, targetTab:"inbox", threadId:tid });
    updateBottomNavBadges(); return { ok:true, threadId:tid };
  }

  /* PHOTO & VIDEO REQUESTS -> DIRECT TO INBOX */
  function getPhotoAccessStatus(ownerEmail, viewerEmail, type) { if (!ownerEmail || !viewerEmail) return "none"; if (ownerEmail.toLowerCase() === viewerEmail.toLowerCase()) return "approved"; const req = (safeStorage.get(KEYS.photoRequests, [])).find(r => r.ownerEmail === ownerEmail.toLowerCase() && r.requesterEmail === viewerEmail.toLowerCase() && r.type === type); return req ? req.status : "none"; }
  function requestPhotoAccess(ownerEmail, ownerName, type) {
    if (!state.user) { openSignInModal(`Sign in to request ${ownerName}'s media.`); return; }
    if (isBlockedBetween(state.user.email, ownerEmail)) { showToast("Blocked."); return; }
    requireAdultConsent(() => {
      const viewer = state.user.email.toLowerCase(), owner = ownerEmail.toLowerCase(); if (viewer === owner) return;
      state.photoRequests = safeStorage.get(KEYS.photoRequests, []);
      if (state.photoRequests.some(r => r.ownerEmail === owner && r.requesterEmail === viewer && r.type === type && r.status !== "declined")) { showToast("Already requested or approved."); return; }
      const reqId = "pr_" + Date.now(), label = type === "profile" ? "Profile Pic" : type === "video" ? "Video" : "Photos";
      state.photoRequests = state.photoRequests.filter(r => !(r.ownerEmail === owner && r.requesterEmail === viewer && r.type === type));
      state.photoRequests.unshift({ id:reqId, ownerEmail:owner, ownerName, requesterEmail:viewer, requesterName:state.user.name, type, status:"pending", createdAt:Date.now() });
      safeStorage.set(KEYS.photoRequests, state.photoRequests);
      sendPrivateMessage({ recipientEmail:owner, recipientProfile:getMemberAccount(owner) || { name:ownerName }, text:`${type==="video"?"🎥":"📸"} ${label} requested.`, bypassCheck:true });
      addNotification(owner, { type:"photo_req", category:"reqs", reqId, text:`${state.user.name} requested your ${label}.`, targetTab:"notifications" });
      showToast(`${label} requested — sent to ${ownerName}'s Inbox.`);
      if ($("memberProfileModal").classList.contains("is-open")) openMemberProfileModal(getMemberAccount(owner) || { authorEmail:owner, name:ownerName, age:"", county:"Nairobi" });
    });
  }
  function requestUserVerification(targetEmail, targetName) { if (!state.user) { openSignInModal("Sign in first."); return; } const from = state.user.email.toLowerCase(), to = targetEmail.toLowerCase(); if (from === to) return; state.verifRequests = safeStorage.get(KEYS.verifRequests, []); if (state.verifRequests.some(v => v.targetEmail === to && v.requesterEmail === from)) { showToast("Already requested."); return; } state.verifRequests.unshift({ id:"vr_"+Date.now(), targetEmail:to, requesterEmail:from, requesterName:state.user.name, createdAt:Date.now() }); safeStorage.set(KEYS.verifRequests, state.verifRequests); addNotification(to, { type:"verif_req", category:"reqs", text:`${state.user.name} requested you to verify your account.`, targetTab:"settings" }); showToast(`Verification request sent to ${targetName}.`); }

  const getUserLikedIds = () => state.user ? new Set(state.likesByUser[state.user.email] || []) : new Set();
  const getUserFavIds = () => state.user ? (state.favouritesByUser[state.user.email] || []) : [];
  const isFavourited = k => getUserFavIds().includes(String(k).toLowerCase());
  function toggleMemberLike(member) {
    const recEmail = resolveIntroEmail(member);
    if (!state.user) { state.pendingAction = { type:"like", introId:member.id || recEmail, targetEmail:recEmail, targetName:member.name }; openSignInModal("Sign in to like this member."); return; }
    const em = state.user.email, myLikes = getUserLikedIds(), has = myLikes.has(recEmail) || (member.id && myLikes.has(member.id));
    state.likesReceivedByUser = safeStorage.get(KEYS.likesReceived, {});
    if (has) { myLikes.delete(recEmail); if (member.id) myLikes.delete(member.id); if (state.likesReceivedByUser[recEmail]) { state.likesReceivedByUser[recEmail] = state.likesReceivedByUser[recEmail].filter(x => x.memberKey !== em); safeStorage.set(KEYS.likesReceived, state.likesReceivedByUser); } showToast("Like removed."); }
    else { myLikes.add(recEmail); if (recEmail !== em) { const lr = state.likesReceivedByUser[recEmail] || []; if (!lr.some(x => x.memberKey === em)) { lr.unshift({ id:"lr_"+Date.now(), introId:member.id||recEmail, memberKey:em, name:state.user.name, age:state.user.age, gender:G.normalizeGender(state.user.gender), county:"Nairobi", area:state.user.area||"", introSnippet:(member.text||"").slice(0,120), likedAt:Date.now() }); state.likesReceivedByUser[recEmail] = lr; safeStorage.set(KEYS.likesReceived, state.likesReceivedByUser); addNotification(recEmail, { type:"like", category:"likes", text:`${state.user.name}, ${state.user.age} liked you.`, targetTab:"likesfavs" }); } } showToast(`Liked ${member.name} (no automatic match).`); }
    state.likesByUser[em] = [...myLikes]; safeStorage.set(KEYS.likesByUser, state.likesByUser); updateBottomNavBadges();
  }
  function toggleFavourite(intro) {
    const k = resolveIntroEmail(intro);
    if (!state.user) { state.pendingAction = { type:"favourite", introId:intro.id||k, memberKey:k, targetName:intro.name }; openSignInModal(`Sign in to save ${intro.name}.`); return; }
    const em = state.user.email, set = new Set(state.favouritesByUser[em] || []);
    if (set.has(k)) { set.delete(k); showToast("Removed from Favourites."); } else { set.add(k); showToast(`Saved ${intro.name} privately.`); }
    state.favouritesByUser[em] = [...set]; safeStorage.set(KEYS.favourites, state.favouritesByUser); renderSections(); renderNearbyResults(); if (state.currentPage === "dashboard") renderDashboard();
  }

  let lastAct = Date.now();
  function updatePresence(on) { if (!state.user || state.user.onBreak) return; const now = Date.now(); state.user.isOnline = on; state.user.lastSeenAt = now; safeStorage.setSession(KEYS.user, state.user); state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])).map(a => a.email === state.user.email ? { ...a, isOnline:on, lastSeenAt:now } : a); safeStorage.set(KEYS.accounts, state.accounts); state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, [])).map(i => i.authorEmail === state.user.email ? { ...i, isOnline:on, lastSeenAt:now, privacy:state.user.privacy } : i); safeStorage.set(KEYS.customIntros, state.customIntros); }
  ["pointerdown","keydown","scroll"].forEach(ev => window.addEventListener(ev, () => { lastAct = Date.now(); if (state.user && !state.user.onBreak && !state.user.isOnline && document.visibilityState === "visible") updatePresence(true); }, { passive:true }));
  document.addEventListener("visibilitychange", () => { if (state.user && !state.user.onBreak) updatePresence(document.visibilityState === "visible"); });
  setInterval(() => { if (state.user && !state.user.onBreak && document.visibilityState === "visible" && Date.now() - lastAct < 12e4) updatePresence(true); }, 30000);
  function formatLastSeen(ts) { if (!ts) return "Offline"; const m = Math.floor(Math.max(0, Date.now() - ts) / 6e4); if (m < 2) return "Last seen just now"; if (m < 60) return `Last seen ${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `Last seen ${h}h ago` : `${Math.floor(h / 24)}d ago`; }

  /* WAVE */
  function switchMeetTab(t, fromHistory = false) { state.meetTab = t; document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t)); $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabWave").hidden = t !== "wave"; if (t === "nearby") renderNearbyResults(); if (t === "wave") { syncDefaultCounties(); renderWaveSection(); } if (!fromHistory && state.currentPage === "meet") pushAppHistory(); }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));

  function getEligibleWaveRecipients(areaQuery) {
    if (!state.user) return []; const sender = state.user.email.toLowerCase(), tg = G.normalizeGender(state.user.gender) === "male" ? "female" : "male", aq = String(areaQuery || "").trim().toLowerCase(), origin = state.nearDiscovery.coords, pool = new Map();
    [...state.accounts, ...INITIAL_NEARBY, ...INITIAL_INTROS].forEach(r => { const em = (r.email || r.authorEmail || "").toLowerCase(); if (em && em !== sender && !pool.has(em)) pool.set(em, { ...r, email:em }); });
    return [...pool.values()].filter(a => {
      if (Number(a.age) < 18 || a.pausedAll || a.onBreak || isBlockedBetween(sender, a.email) || a.allowWaves === false || !isUserGenuinelyOnline(a) || G.normalizeGender(a.gender) !== tg) return false;
      if (aq && String(a.area || "").toLowerCase().includes(aq)) return true;
      if (origin) { const mc = G.resolveMemberCoords(a); return mc && G.haversineKm(origin.lat, origin.lng, mc.lat, mc.lng) <= 15; }
      return !aq;
    });
  }
  function sendDirectWave(recAcc) {
    if (!state.user) { openSignInModal("Sign in to wave."); return; }
    const sender = state.user.email.toLowerCase(), recEmail = (recAcc.email || recAcc.authorEmail || "").toLowerCase();
    if (!recEmail || recEmail === sender || isBlockedBetween(sender, recEmail)) return;
    if (recAcc.allowWaves === false || !isUserGenuinelyOnline(recAcc)) { showToast("Member offline or not accepting waves."); return; }
    state.waves = safeStorage.get(KEYS.waves, []); const now = Date.now();
    if (state.waves.some(w => w.senderEmail === sender && w.recipientEmail === recEmail && (now - w.createdAt) < WAVE_COOLDOWN_MS)) { showToast("Cooldown active."); return; }
    const wObj = { id:"wv_"+now+"_"+Math.floor(Math.random()*9999), senderEmail:sender, senderName:state.user.name, senderAge:state.user.age, senderLocation:G.formatAuthorLocation(state.user), recipientEmail:recEmail, recipientName:recAcc.name, recipientAge:recAcc.age, recipientLocation:G.formatAuthorLocation(recAcc), targetCounty:"Nairobi", status:"sent", createdAt:now, wavedBackAt:null };
    state.waves.unshift(wObj); safeStorage.set(KEYS.waves, state.waves);
    addNotification(recEmail, { type:"wave", category:"waves", waveId:wObj.id, text:`👋 ${state.user.name}, ${state.user.age} waved at you!`, targetTab:"wave" });
    renderWaveSection(); showToast(`👋 Waved at ${recAcc.name}!`);
  }
  function broadcastWave() {
    if (!state.user) { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to wave."); return; }
    const area = $("waveAreaInput").value.trim(), eligible = getEligibleWaveRecipients(area), fb = $("waveFeedbackMsg");
    if (!eligible.length) { fb.textContent = "No eligible opposite-gender online members in this area right now."; showToast("No eligible online members."); return; }
    state.waves = safeStorage.get(KEYS.waves, []); const sender = state.user.email.toLowerCase(), now = Date.now(); let sent = 0;
    eligible.forEach(rec => { if (state.waves.some(w => w.senderEmail === sender && w.recipientEmail === rec.email && (now - w.createdAt) < WAVE_COOLDOWN_MS)) return; const wObj = { id:"wv_"+now+"_"+Math.floor(Math.random()*9999), senderEmail:sender, senderName:state.user.name, senderAge:state.user.age, senderLocation:G.formatAuthorLocation(state.user), recipientEmail:rec.email, recipientName:rec.name, recipientAge:rec.age, recipientLocation:G.formatAuthorLocation(rec), targetCounty:"Nairobi", status:"sent", createdAt:now, wavedBackAt:null }; state.waves.unshift(wObj); addNotification(rec.email, { type:"wave", category:"waves", waveId:wObj.id, text:`👋 ${state.user.name}, ${state.user.age} waved at you!`, targetTab:"wave" }); sent++; });
    safeStorage.set(KEYS.waves, state.waves); fb.textContent = sent ? `👋 Waved at ${sent} online member(s) around you!` : "Cooldown active."; showToast(sent ? `Waved at ${sent} member(s)!` : "Cooldown active."); renderWaveSection();
  }
  function waveBackTo(wid) { if (!state.user) return; state.waves = safeStorage.get(KEYS.waves, []); const w = state.waves.find(x => x.id === wid); if (!w || w.status !== "sent") return; w.status = "waved_back"; w.wavedBackAt = Date.now(); safeStorage.set(KEYS.waves, state.waves); const em = state.user.email.toLowerCase(); state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.waveId !== wid); safeStorage.set(KEYS.notifications, state.notificationsByUser); addNotification(w.senderEmail, { type:"wave_back", category:"waves", waveId:w.id, text:`👋 ${state.user.name} waved back at you!`, targetTab:"wave" }); renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`Waved back at ${w.senderName}!`); }
  function ignoreWave(wid) { if (!state.user) return; state.waves = safeStorage.get(KEYS.waves, []); const w = state.waves.find(x => x.id === wid); if (!w) return; w.status = "ignored"; safeStorage.set(KEYS.waves, state.waves); const em = state.user.email.toLowerCase(); state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.waveId !== wid); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); }

  function renderWaveSection() {
    if (!$("meetTabWave")) return; const loggedIn = Boolean(state.user); $("waveAllowWrap").hidden = !loggedIn; $("waveControlsWrap").hidden = !loggedIn; $("waveHistoryTabs").hidden = !loggedIn; const listEl = $("waveHistoryList");
    if (!loggedIn) { listEl.innerHTML = `<div class="section-empty-box"><p>Sign in to wave to members online around you.</p><button type="button" class="btn-primary" id="waveLoginPromptBtn">Sign In to Wave</button></div>`; $("waveLoginPromptBtn").addEventListener("click", () => { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to Wave."); }); return; }
    $("waveAllowSwitch").checked = state.user.allowWaves !== false; $("waveOnlineCountNote").textContent = `${getEligibleWaveRecipients($("waveAreaInput").value.trim()).length} eligible online around here`;
    const em = state.user.email.toLowerCase(), all = safeStorage.get(KEYS.waves, []).filter(w => !isBlockedBetween(em, w.senderEmail) && !isBlockedBetween(em, w.recipientEmail)), rec = all.filter(w => w.recipientEmail === em && w.status !== "ignored"), sent = all.filter(w => w.senderEmail === em), backs = all.filter(w => w.status === "waved_back" && (w.senderEmail === em || w.recipientEmail === em));
    $("waveRecCount").textContent = rec.length; $("waveSentCount").textContent = sent.length; $("waveBackCount").textContent = backs.length;
    $("waveTabReceived").classList.toggle("is-active", state.waveHistoryTab === "received"); $("waveTabSent").classList.toggle("is-active", state.waveHistoryTab === "sent"); $("waveTabBacks").classList.toggle("is-active", state.waveHistoryTab === "backs");
    listEl.innerHTML = ""; const items = state.waveHistoryTab === "received" ? rec : state.waveHistoryTab === "sent" ? sent : backs;
    if (!items.length) { listEl.innerHTML = `<div class="section-empty-box"><p>No waves yet.</p></div>`; return; }
    items.forEach(w => {
      const iSent = w.senderEmail === em, pEmail = iSent ? w.recipientEmail : w.senderEmail, pName = iSent ? w.recipientName : w.senderName, pAge = iSent ? w.recipientAge : w.senderAge, pLoc = iSent ? w.recipientLocation : w.senderLocation;
      const card = document.createElement("div"); card.className = "wave-card";
      card.innerHTML = `<div class="wave-sender-left"><div class="wave-avatar-sm" style="background:${avatarBg(pName)};">${escapeHtml(String(pName||"NC").slice(0,2).toUpperCase())}</div><div><strong style="font-family:Fraunces,serif;color:var(--plum-deep);">${escapeHtml(pName)}${pAge?`, ${pAge}`:""}</strong><div style="font-size:.76rem;color:var(--plum-main);font-weight:600;">${escapeHtml(pLoc)} · ${formatRelativeTime(w.wavedBackAt || w.createdAt)}</div><div style="font-size:.75rem;color:var(--text-muted);">${w.status==="waved_back"?"&#128075; Mutual Wave Back":(iSent?"Wave sent":"&#128075; Waved at you!")}</div></div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-wv-prof>Profile</button>${(!iSent&&w.status==="sent")?`<button type="button" class="btn-primary" data-wv-back>Wave Back &#128075;</button>`:""}<button type="button" class="action-btn action-btn--reply" data-wv-msg>Text</button>${(!iSent&&w.status==="sent")?`<button type="button" class="btn-ghost" data-wv-ign>Ignore</button>`:""}</div>`;
      card.querySelector("[data-wv-prof]").addEventListener("click", () => openMemberProfileModal(getMemberAccount(pEmail) || { authorEmail:pEmail, name:pName, age:pAge, county:"Nairobi" }));
      if (card.querySelector("[data-wv-back]")) card.querySelector("[data-wv-back]").addEventListener("click", () => waveBackTo(w.id));
      if (card.querySelector("[data-wv-ign]")) card.querySelector("[data-wv-ign]").addEventListener("click", () => ignoreWave(w.id));
      card.querySelector("[data-wv-msg]").addEventListener("click", () => { const res = sendPrivateMessage({ recipientEmail:pEmail, recipientProfile:getMemberAccount(pEmail), text:`Hi ${pName} 👋!` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
      listEl.appendChild(card);
    });
  }
  $("waveBroadcastBtn").addEventListener("click", broadcastWave); $("waveAreaInput").addEventListener("input", renderWaveSection);
  $("waveTabReceived").addEventListener("click", () => { state.waveHistoryTab = "received"; renderWaveSection(); }); $("waveTabSent").addEventListener("click", () => { state.waveHistoryTab = "sent"; renderWaveSection(); }); $("waveTabBacks").addEventListener("click", () => { state.waveHistoryTab = "backs"; renderWaveSection(); });
  $("waveAllowSwitch").addEventListener("change", () => { if (!state.user) return; state.user.allowWaves = $("waveAllowSwitch").checked; if ($("toggleAllowWaves")) $("toggleAllowWaves").checked = state.user.allowWaves; saveUserUpdate(); renderWaveSection(); });
  $("waveUseGpsBtn").addEventListener("click", () => { if (!navigator.geolocation) { showToast("Location unavailable."); return; } navigator.geolocation.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); state.nearDiscovery.coords = { lat:pos.coords.latitude, lng:pos.coords.longitude }; $("waveAreaInput").value = rev.area || ""; renderWaveSection(); showToast(`Location detected: ${rev.area || "Nairobi"}.`); }, () => showToast("Turn on location in browser settings or type an area.")); });

  /* VOICE NOTES & CALLS */
  function stopVoiceTimer() { clearInterval(state.voiceTimerInt); state.voiceTimerInt = null; }
  async function toggleVoiceRecording() {
    if (state.voiceRecorder && state.voiceRecorder.state === "recording") { stopVoiceTimer(); state.voiceRecorder.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true }), rec = new MediaRecorder(stream);
      state.voiceChunks = []; state.voiceSecs = 0;
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) state.voiceChunks.push(e.data); };
      rec.onstop = () => { stopVoiceTimer(); stream.getTracks().forEach(t => t.stop()); const blob = new Blob(state.voiceChunks, { type:rec.mimeType||"audio/webm" }), r = new FileReader(); r.onloadend = () => { state.pendingVoiceDataUrl = r.result; renderDashboard(); }; r.readAsDataURL(blob); };
      state.voiceRecorder = rec; rec.start();
      if ($("recordVoiceBtn")) $("recordVoiceBtn").textContent = "⏹ Stop Recording"; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = "Recording 00:00 / 01:00";
      state.voiceTimerInt = setInterval(() => { state.voiceSecs += 1; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = `Recording ${String(Math.floor(state.voiceSecs/60)).padStart(2,"0")}:${String(state.voiceSecs%60).padStart(2,"0")} / 01:00`; if (state.voiceSecs >= 60 && rec.state === "recording") { rec.stop(); showToast("Max 60s reached."); } }, 1000);
    } catch { showToast("Microphone unavailable."); }
  }
  function checkIncomingCalls() {
    if (!state.user || state.user.onBreak) return; const calls = safeStorage.get(KEYS.calls, {}), em = state.user.email.toLowerCase();
    const inc = Object.values(calls).find(c => c.calleeEmail === em && c.status === "ringing" && Date.now() - c.createdAt < 45000);
    if (inc && (!state.activeCall || state.activeCall.callId !== inc.callId)) { state.activeCall = inc; playRingBeep(); showCallModal("incoming", inc); }
    else if (state.activeCall && calls[state.activeCall.callId]) { const u = calls[state.activeCall.callId]; if (u.status === "active" && state.activeCall.status === "ringing") { state.activeCall = u; startCallTimer(); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; } else if (u.status === "declined" || u.status === "ended") cleanupCall(u.status === "declined" ? "Call declined." : "Call ended."); }
  }
  async function initiatePrivateCall(thread, partner, callType) {
    if (!state.user || thread.endedBy || isBlockedBetween(state.user.email, partner.email)) { showToast("Call unavailable."); return; }
    const callId = "call_" + Date.now(), callObj = { callId, threadId:thread.threadId, type:callType, callerEmail:state.user.email.toLowerCase(), callerName:state.user.name, calleeEmail:partner.email.toLowerCase(), calleeName:partner.name, status:"ringing", createdAt:Date.now() };
    const calls = safeStorage.get(KEYS.calls, {}); calls[callId] = callObj; safeStorage.set(KEYS.calls, calls); state.activeCall = callObj;
    addNotification(partner.email, { type:"call", category:"calls", text:`${state.user.name} started a ${callType} call.`, targetTab:"inbox", threadId:thread.threadId });
    await attachLocalCallMedia(callType); showCallModal("outgoing", callObj);
  }
  async function attachLocalCallMedia(callType) { try { state.callStream = await navigator.mediaDevices.getUserMedia({ audio:true, video:callType==="video" }); if (callType==="video") { $("localVideoPreview").srcObject = state.callStream; $("localVideoPreview").hidden = false; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = false; $("voiceCallAvatar").hidden = true; } else { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = false; } } catch { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = callType!=="video"; $("voiceCallAvatar").hidden = false; } }
  function showCallModal(dir, callObj) { const peer = dir === "incoming" ? callObj.callerName : callObj.calleeName; $("callModalTitle").textContent = callObj.type === "video" ? "Private Video Call" : "Private Voice Call"; $("callStatusBadge").textContent = dir === "incoming" ? "Incoming Call..." : "Calling..."; $("callPeerName").textContent = dir === "incoming" ? `${peer} is calling you` : `Ringing ${peer}...`; $("voiceCallAvatar").textContent = peer.slice(0,2).toUpperCase(); $("callTimerLabel").textContent = dir === "incoming" ? "Incoming..." : "Ringing..."; $("callRemoteHint").hidden = callObj.type !== "video"; $("incomingCallActions").hidden = dir !== "incoming"; $("activeCallControls").hidden = dir === "incoming"; $("toggleCamBtn").hidden = callObj.type !== "video"; state.micMuted = false; state.camOff = false; $("toggleMicBtn").textContent = "Mute Mic"; $("toggleCamBtn").textContent = "Camera Off"; $("callModal").classList.add("is-open"); }
  function startCallTimer() { clearInterval(state.callTimerInt); state.callSeconds = 0; state.callTimerInt = setInterval(() => { state.callSeconds += 1; $("callTimerLabel").textContent = `${String(Math.floor(state.callSeconds/60)).padStart(2,"0")}:${String(state.callSeconds%60).padStart(2,"0")}`; }, 1000); }
  function cleanupCall(msg = "") { clearInterval(state.callTimerInt); state.callTimerInt = null; if (state.callStream) { state.callStream.getTracks().forEach(t => t.stop()); state.callStream = null; } $("localVideoPreview").srcObject = null; $("remoteVideoPreview").srcObject = null; $("callModal").classList.remove("is-open"); state.activeCall = null; if (msg) showToast(msg); }
  $("acceptCallBtn").addEventListener("click", async () => { if (!state.activeCall) return; const calls = safeStorage.get(KEYS.calls, {}); if (calls[state.activeCall.callId]) { calls[state.activeCall.callId].status = "active"; safeStorage.set(KEYS.calls, calls); state.activeCall = calls[state.activeCall.callId]; } await attachLocalCallMedia(state.activeCall.type); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; startCallTimer(); });
  $("declineCallBtn").addEventListener("click", () => { if (state.activeCall) { const c = safeStorage.get(KEYS.calls, {}); if (c[state.activeCall.callId]) { c[state.activeCall.callId].status = "declined"; safeStorage.set(KEYS.calls, c); } } cleanupCall("Call declined."); });
  $("endCallBtn").addEventListener("click", () => { if (state.activeCall) { const c = safeStorage.get(KEYS.calls, {}); if (c[state.activeCall.callId]) { c[state.activeCall.callId].status = "ended"; safeStorage.set(KEYS.calls, c); } } cleanupCall("Call ended."); });
  $("closeCallModal").addEventListener("click", () => $("endCallBtn").click());
  $("toggleMicBtn").addEventListener("click", () => { state.micMuted = !state.micMuted; if (state.callStream) state.callStream.getAudioTracks().forEach(t => t.enabled = !state.micMuted); $("toggleMicBtn").textContent = state.micMuted ? "Unmute Mic" : "Mute Mic"; });
  $("toggleCamBtn").addEventListener("click", () => { state.camOff = !state.camOff; if (state.callStream) state.callStream.getVideoTracks().forEach(t => t.enabled = !state.camOff); $("toggleCamBtn").textContent = state.camOff ? "Camera On" : "Camera Off"; });

  /* INTRODUCTIONS & MOOD COMPOSER */
  const getMyExistingIntro = () => state.user ? state.customIntros.find(i => i.authorEmail && i.authorEmail.toLowerCase() === state.user.email.toLowerCase()) : null;
  const getAllIntros = (incPaused = false) => { const bl = getBlockedSet(), now = Date.now(); return [...state.customIntros, ...INITIAL_INTROS].filter(i => { if (!incPaused && i.expiresAt && now > i.expiresAt) return false; const em = resolveIntroEmail(i), acc = getMemberAccount(em), pAll = Boolean(acc && (acc.pausedAll || acc.onBreak)); return (incPaused || (!i.paused && !pAll)) && !bl.has(em) && (!state.user || !isBlockedBetween(state.user.email, em)); }).sort((a,b) => b.publishedAt - a.publishedAt); };
  const matchesAge = (a, r) => r === "any" ? true : r === "18-24" ? (a>=18&&a<=24) : r === "25-29" ? (a>=25&&a<=29) : r === "30-35" ? (a>=30&&a<=35) : a>=36;
  const matchesUnifiedFilter = i => { if (state.introOnlineOnly && !isUserGenuinelyOnline(i)) return false; const t = String(i.text || "").toLowerCase(); if (state.vibeChip === "no strings" && !t.includes("no strings") && !t.includes("hot night")) return false; if (state.vibeChip === "tonight" && !t.includes("tonight") && !t.includes("late") && !t.includes("come over")) return false; const f = state.introFilter; if (!matchesAge(i.age, f.age)) return false; if (f.kw && ![i.text, i.name, i.meetingLocation, i.area].join(" ").toLowerCase().includes(f.kw.toLowerCase())) return false; const q = f.area.trim().toLowerCase(); return q ? String(i.area||"").toLowerCase().includes(q) : true; };
  const renderMeetingDetails = (loc, dt) => { const l = (loc||"").trim(), d = (dt||"").trim(); return (!l && !d) ? "" : `<div class="meeting-details-box">${l?`<span><strong>Location:</strong> ${escapeHtml(l)}</span>`:""}${d?`<span><strong>When:</strong> ${escapeHtml(d)}</span>`:""}</div>`; };
  const isItemReported = (t, id) => state.moderationReports.some(r => r.targetType === t && r.targetId === id);

  function renderIntroCard(item, distanceBadgeHtml = "") {
    const recEmail = resolveIntroEmail(item), acc = getMemberAccount(recEmail) || item, cid = item.id || recEmail, cardText = item.text || "Available nearby · Photos upon request only.";
    const exp = state.expandedTextIds.has(cid), trunc = cardText.length > 140, disp = (exp || !trunc) ? cardText : cardText.slice(0,136) + "...";
    const myLikes = state.user ? getUserLikedIds() : null, liked = Boolean(myLikes && (myLikes.has(recEmail) || (item.id && myLikes.has(item.id))));
    const faved = state.user && isFavourited(recEmail), replyOpen = state.user && state.activeReplyId === cid, rep = isItemReported("introduction", cid), messagedTid = hasMessagedMember(recEmail);
    const online = isUserGenuinelyOnline(acc), showDot = online && (!acc.privacy || acc.privacy.showOnlineStatus !== false), initials = escapeHtml(String(item.name||"NC").slice(0,2).toUpperCase());
    const availLine = online ? "🟢 Online now" : escapeHtml(formatLastSeen(acc.lastSeenAt));
    const canWave = online && acc.allowWaves !== false && (!state.user || state.user.email.toLowerCase() !== recEmail);

    const card = document.createElement("article"); card.className = `intro-card${state.highlightedId===cid?" is-highlighted":""}`; card.dataset.introId = cid;
    card.innerHTML = `<div class="intro-row-top">
        <div class="intro-profile-zone" data-act="prof">
          <div class="intro-avatar-circle" style="background:${avatarBg(item.name)};">${initials}${showDot?`<span class="avatar-online-dot"></span>`:""}</div>
          <div style="min-width:0;flex:1;">
            <div class="intro-title-line"><button type="button" class="intro-author-btn">${escapeHtml(item.name)}, ${item.age}</button>${getVerificationBadgeHtml(recEmail)}</div>
            <div class="intro-time-line${online?"":" is-offline"}">${availLine}</div>
            <div class="intro-location-line">${escapeHtml(G.formatAuthorLocation(item))} ${distanceBadgeHtml}</div>
            ${messagedTid?`<div><button type="button" class="messaged-pill" data-act="go-msg">Messaged &#10003;</button></div>`:""}
          </div>
        </div>
        <button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button>
      </div>
      <p class="intro-text">${escapeHtml(disp)}</p>
      ${trunc?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less &#9652;":"View More &#9662;"}</button>`:""}
      ${renderMeetingDetails(item.meetingLocation, item.meetingDateTime)}
      ${item.publishedAt ? `<div class="intro-posted-foot">Posted ${escapeHtml(formatRelativeTime(item.publishedAt))}</div>` : ""}
      ${state.justMessagedCardId === cid ? `<div style="margin:6px 0;"><button type="button" class="messaged-pill" data-act="go-msg">Message sent — Open in Inbox &rarr;</button></div>` : ""}
      <div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Saved":"&#9734; Save"}</button>${canWave?`<button type="button" class="action-btn" data-act="wave">&#128075; Wave</button>`:""}</div><div class="actions-right"><button type="button" class="report-btn${rep?" is-reported":""}" data-act="rep" ${rep?"disabled":""}>${rep?"Reported &#10003;":"Report"}</button></div></div>
      ${replyOpen?`<form class="reply-box" data-act="srep"><span class="reply-box-title">Private reply to ${escapeHtml(item.name)}</span><textarea class="textarea-input" rows="2" placeholder="Write a warm, respectful message..." required style="margin-top:6px;">${escapeHtml(getDraft("reply:"+recEmail))}</textarea><p class="form-error" data-act="rerr"></p><div class="reply-box-actions"><button type="submit" class="btn-primary" data-act="rbtn">Send Private Message</button><button type="button" class="btn-ghost" data-act="crep">Cancel</button></div></form>`:""}`;
    card.querySelector('[data-act="prof"]').addEventListener("click", e => { if (!e.target.closest('[data-act="go-msg"]')) openMemberProfileModal({ ...acc, ...item, id:cid }); });
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal({ ...acc, ...item, id:cid }));
    if (card.querySelector('[data-act="rm"]')) card.querySelector('[data-act="rm"]').addEventListener("click", () => { exp ? state.expandedTextIds.delete(cid) : state.expandedTextIds.add(cid); renderSections(); renderNearbyResults(); });
    card.querySelectorAll('[data-act="go-msg"]').forEach(gm => gm.addEventListener("click", e => { e.stopPropagation(); state.activeThreadId = messagedTid || state.justMessagedTid; state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
    card.querySelector('[data-act="like"]').addEventListener("click", () => { toggleMemberLike({ ...item, id:cid, authorEmail:recEmail }); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="reply"]').addEventListener("click", () => handleReplyClick({ ...item, id:cid, authorEmail:recEmail }));
    if (card.querySelector('[data-act="wave"]')) card.querySelector('[data-act="wave"]').addEventListener("click", () => sendDirectWave(acc));
    card.querySelector('[data-act="fav"]').addEventListener("click", () => toggleFavourite({ ...item, id:cid, authorEmail:recEmail }));
    if (!rep) card.querySelector('[data-act="rep"]').addEventListener("click", () => openReportModal("introduction", cid, `${item.name}'s profile/intro`));
    const rf = card.querySelector('[data-act="srep"]');
    if (rf) {
      const ta = rf.querySelector("textarea"); ta.addEventListener("input", () => setDraft("reply:" + recEmail, ta.value));
      rf.querySelector('[data-act="crep"]').addEventListener("click", () => { state.activeReplyId = null; renderSections(); renderNearbyResults(); });
      rf.addEventListener("submit", e => { e.preventDefault(); if (state.isSendingMessage) return; const err = rf.querySelector('[data-act="rerr"]'), btn = rf.querySelector('[data-act="rbtn"]'); state.isSendingMessage = true; btn.disabled = true; btn.textContent = "Sending..."; const res = sendPrivateMessage({ recipientEmail:recEmail, recipientProfile:acc, text:ta.value.trim() }); state.isSendingMessage = false; btn.disabled = false; btn.textContent = "Send Private Message"; if (!res.ok) { err.textContent = res.error; err.classList.add("is-visible"); return; } state.activeReplyId = null; state.justMessagedCardId = cid; state.justMessagedTid = res.threadId; renderSections(); renderNearbyResults(); showToast(`Sent to ${item.name}!`); });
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
    const activeAll = getAllIntros();
    [["male",$("menSection"),$("menList"),$("menCount"),$("menLoadMoreWrap"),$("menLoadMoreBtn")],["female",$("womenSection"),$("womenList"),$("womenCount"),$("womenLoadMoreWrap"),$("womenLoadMoreBtn")]].forEach(([g, sec, listEl, cntEl, lmWrap, lmBtn]) => {
      if (sec.hidden) return; const items = activeAll.filter(i => G.normalizeGender(i.gender) === g && matchesUnifiedFilter(i)), vis = items.slice(0, state.limits[g]);
      cntEl.textContent = items.length; listEl.innerHTML = "";
      if (!items.length) { listEl.innerHTML = `<div class="section-empty-box"><p>No ${g==="male"?"men's":"women's"} introductions yet.</p></div>`; lmWrap.hidden = true; return; }
      vis.forEach(i => listEl.appendChild(renderIntroCard(i))); const rem = items.length - vis.length; lmWrap.hidden = rem <= 0; if (rem > 0) lmBtn.textContent = `Show More (${rem} remaining)`;
    });
  }
  function clearIntroFilters() { state.limits.male = PAGE_SIZE; state.limits.female = PAGE_SIZE; state.introFilter = { kw:"", age:"any", county:"all", area:"" }; $("introKeywordFilter").value = ""; $("introAgeFilter").value = "any"; $("introAreaFilter").value = ""; $("introActiveFilterBar").hidden = true; renderSections(); }
  $("toggleIntroFiltersBtn").addEventListener("click", () => { $("introFilterPanel").hidden = !$("introFilterPanel").hidden; });
  $("introFilterForm").addEventListener("submit", e => { e.preventDefault(); state.introFilter = { kw:$("introKeywordFilter").value.trim(), age:$("introAgeFilter").value, county:"Nairobi", area:$("introAreaFilter").value.trim() }; renderSections(); });
  $("introClearFiltersBtn").addEventListener("click", clearIntroFilters); $("introClearBarBtn").addEventListener("click", clearIntroFilters);
  document.querySelectorAll("[data-vibe-chip]").forEach(b => b.addEventListener("click", () => { state.vibeChip = b.getAttribute("data-vibe-chip"); renderSections(); }));
  $("introOnlineOnlyBtn").addEventListener("click", () => { state.introOnlineOnly = !state.introOnlineOnly; renderSections(); });
  document.querySelectorAll("[data-guest-gender]").forEach(b => b.addEventListener("click", () => { state.guestGender = b.getAttribute("data-guest-gender"); renderSections(); }));
  $("menLoadMoreBtn").addEventListener("click", () => { state.limits.male += PAGE_SIZE; renderSections(); }); $("womenLoadMoreBtn").addEventListener("click", () => { state.limits.female += PAGE_SIZE; renderSections(); });

  const formatMeetingDT = v => { if (!v) return ""; const d = new Date(v); return isNaN(d.getTime()) ? v : d.toLocaleString("en-KE", { weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", hour12:true }); };
  const saveDraft = () => safeStorage.set(KEYS.moodDraft, { templateId:state.selectedTemplateId, customMessage:state.customMessage, meetingLocation:state.meetingLocation, meetingDateTime:state.meetingDateTime, duration:state.duration });
  $("toggleMoodComposerBtn").addEventListener("click", () => { state.composerOpen = !state.composerOpen; renderMoodArea(); });
  function renderMoodArea() {
    const existing = getMyExistingIntro();
    if (state.user && existing && !state.isEditingMyIntro) {
      $("moodSectionBadge").textContent = "Your Story"; $("moodSectionTitle").textContent = "You have shared your introduction";
      $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true;
      $("myStoryPreviewText").textContent = existing.text;
      const isExp = Boolean(existing.expiresAt && Date.now() > existing.expiresAt), isPaused = existing.paused || state.user.pausedAll;
      $("myStoryStatusPill").textContent = isExp ? "Expired (Tap Edit)" : (isPaused ? "Paused (Hidden)" : "Live");
      $("myStoryStatusPill").classList.toggle("is-paused", isExp || isPaused);
      $("myStoryMeetingDetails").innerHTML = renderMeetingDetails(existing.meetingLocation, existing.meetingDateTime); return;
    }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro; $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Vibe";
    $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro; $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen); $("publishIntroBtn").textContent = state.isEditingMyIntro ? "Save Changes" : "Publish";
    if (!$("moodComposerBody").hidden) { renderMoodGrid(); renderMoodPreview(); }
  }
  function renderMoodGrid() { $("moodGrid").innerHTML = ""; MOOD_TEMPLATES.forEach(tpl => { const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button"; b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`; b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":tpl.isCustom?"Write":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}${tpl.subtext?`<span class="mood-card-sub">${escapeHtml(tpl.subtext)}</span>`:""}</div>`; b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; $("customMessageError").classList.remove("is-visible"); saveDraft(); renderMoodGrid(); renderMoodPreview(); if (tpl.isCustom) setTimeout(() => $("customMessageInput").focus(), 70); else $("previewPanel").scrollIntoView({ behavior:"smooth", block:"nearest" }); }); $("moodGrid").appendChild(b); }); }
  function renderMoodPreview() { const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) { $("moodFollowup").hidden = true; return; } $("moodFollowup").hidden = false; const isC = Boolean(sel.isCustom); $("customMessagePanel").hidden = !isC; $("customMessageInput").value = state.customMessage; $("customCharCount").textContent = `${state.customMessage.length} / 600`; $("meetingLocationInput").value = state.meetingLocation; $("meetingDateTimeInput").value = state.meetingDateTime; $("clearMeetingDateTimeBtn").hidden = !state.meetingDateTime; $("introDurationSelect").value = state.duration || "7d"; const t = state.user ? `${escapeHtml(state.user.name)}, ${state.user.age}` : "Your Nickname, Age", l = state.user ? escapeHtml(G.formatAuthorLocation(state.user)) : "Nairobi County", msg = isC ? (state.customMessage.trim() || "Your custom message...") : sel.text; $("previewPublicCard").innerHTML = `<div class="intro-title-line"><strong class="intro-author-btn">${t}</strong></div><div class="intro-location-line">${l}</div><p class="intro-text">${escapeHtml(msg)}</p>${renderMeetingDetails(state.meetingLocation,formatMeetingDT(state.meetingDateTime))}`; }
  function startEditingExistingStory() { const ex = getMyExistingIntro(); if (!ex) return; state.isEditingMyIntro = true; state.composerOpen = true; state.selectedTemplateId = ex.templateId || "custom"; if (state.selectedTemplateId === "custom") state.customMessage = ex.text; state.meetingLocation = ex.meetingLocation || ""; state.meetingDateTime = ex.rawMeetingDateTime || ""; state.duration = ex.duration || "7d"; renderMoodArea(); $("moodSection").scrollIntoView({ behavior:"smooth" }); }
  $("editExistingStoryBtn").addEventListener("click", startEditingExistingStory); $("manageStoryInDashBtn").addEventListener("click", () => { state.activeDashTab = "myintros"; state.dashMobileMenu = false; navigateTo("dashboard"); }); $("cancelEditIntroBtn").addEventListener("click", () => { state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; renderMoodArea(); });
  $("customMessageInput").addEventListener("input", () => { state.customMessage = $("customMessageInput").value; $("customMessageError").classList.remove("is-visible"); saveDraft(); renderMoodPreview(); }); $("meetingLocationInput").addEventListener("input", () => { state.meetingLocation = $("meetingLocationInput").value; saveDraft(); renderMoodPreview(); }); $("meetingDateTimeInput").addEventListener("input", () => { state.meetingDateTime = $("meetingDateTimeInput").value; saveDraft(); renderMoodPreview(); }); $("introDurationSelect").addEventListener("change", () => { state.duration = $("introDurationSelect").value; saveDraft(); }); $("clearMeetingDateTimeBtn").addEventListener("click", () => { state.meetingDateTime = ""; $("meetingDateTimeInput").value = ""; saveDraft(); renderMoodPreview(); }); $("cancelMoodSelectionBtn").addEventListener("click", () => { state.selectedTemplateId = null; state.composerOpen = false; saveDraft(); renderMoodArea(); }); $("editSelectionBtn").addEventListener("click", () => $("moodGrid").scrollIntoView({ behavior:"smooth", block:"center" }));
  function publishSelectedIntroduction(payload) {
    if (state.isPublishing) return; const tpl = MOOD_TEMPLATES.find(t => t.id === payload.templateId); if (!tpl) return; const msg = tpl.isCustom ? payload.customMessage.trim() : tpl.text;
    const g = G.normalizeGender(state.user.gender), now = Date.now(), dur = payload.duration || "7d", expiresAt = dur==="24h"?now+864e5:dur==="3d"?now+2592e5:dur==="7d"?now+6048e5:null;
    state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, []));
    const exIdx = state.customIntros.findIndex(i => i.authorEmail && i.authorEmail.toLowerCase() === state.user.email.toLowerCase());
    const entry = { id:exIdx>=0?state.customIntros[exIdx].id:"custom_"+now, gender:g, name:state.user.name, age:Number(state.user.age), county:"Nairobi", area:(state.user.area||"").trim(), authorEmail:state.user.email, discoveryCoords:state.user.discoveryCoords||null, verified:Boolean(state.user.verified), allowWaves:state.user.allowWaves!==false, isOnline:true, lastSeenAt:now, privacy:state.user.privacy||{}, paused:Boolean(state.user.pausedAll), publishedAt:now, duration:dur, expiresAt, templateId:payload.templateId, rawMeetingDateTime:payload.meetingDateTime||"", meetingLocation:(payload.meetingLocation||"").trim(), meetingDateTime:formatMeetingDT(payload.meetingDateTime), text:msg };
    if (exIdx >= 0) state.customIntros[exIdx] = entry; else state.customIntros.unshift(entry);
    safeStorage.set(KEYS.customIntros, state.customIntros); safeStorage.remove(KEYS.moodDraft); state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; renderMoodArea(); renderSections(); showToast("Introduction published!");
  }
  $("publishIntroBtn").addEventListener("click", () => { if (!state.selectedTemplateId) { showToast("Select an option first."); return; } if (state.selectedTemplateId === "custom") { const tr = state.customMessage.trim(); if (tr.length < 15 || G.containsBlockedContactInfo(tr)) { $("customMessageError").textContent = "Write 15+ chars with no phone numbers, emails, or links."; $("customMessageError").classList.add("is-visible"); return; } } const pl = { templateId:state.selectedTemplateId, customMessage:state.customMessage.trim(), meetingLocation:state.meetingLocation.trim(), meetingDateTime:state.meetingDateTime, duration:state.duration }; if (!state.user) { state.pendingAction = { type:"publish_template", payload:pl }; openSignInModal("Sign in or create an account to publish."); return; } publishSelectedIntroduction(pl); });

  /* PEOPLE NEAR YOU (PHOTO CARDS INCLUDE INTRODUCTIONS!) */
  function getAllNearbyMembers() {
    const bl = getBlockedSet(), map = new Map();
    [...state.accounts, ...INITIAL_NEARBY, ...INITIAL_INTROS].forEach(r => { const em = (r.email || r.authorEmail || "").toLowerCase(); if (em) map.set(em, { ...(map.get(em)||{}), ...r, email:em }); });
    const activeIntros = getAllIntros();
    return [...map.values()].map(m => { const intro = activeIntros.find(i => resolveIntroEmail(i) === m.email); return intro ? { ...m, id:intro.id, text:intro.text, meetingLocation:intro.meetingLocation, meetingDateTime:intro.meetingDateTime, publishedAt:intro.publishedAt } : m; })
      .filter(m => !m.pausedAll && !m.onBreak && !bl.has(m.email) && (!state.user || (!isBlockedBetween(state.user.email, m.email) && m.email !== state.user.email.toLowerCase())));
  }
  $("toggleNearLocBtn").addEventListener("click", () => { $("nearManualForm").hidden = !$("nearManualForm").hidden; }); $("closeNearManualBtn").addEventListener("click", () => { $("nearManualForm").hidden = true; });
  $("requestGpsBtn").addEventListener("click", () => {
    const err = $("nearGpsError"); err.classList.remove("is-visible");
    if (!navigator.geolocation) { err.textContent = "Location unavailable in this browser. Choose a Nairobi area instead."; err.classList.add("is-visible"); return; }
    $("requestGpsBtn").disabled = true; $("requestGpsBtn").textContent = "Turning on...";
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude, rev = await G.reverseGeocode(lat, lng);
      state.nearDiscovery = { mode:"gps", coords:{ lat, lng }, label:[rev.area, "Nairobi County"].filter(Boolean).join(", "), manualCounty:"Nairobi", manualArea:"" };
      if (state.user) { state.user.discoveryCoords = { lat, lng }; if (!state.user.area && rev.area) state.user.area = rev.area; saveUserUpdate(); }
      $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Turn On My Location";
      renderNearbyResults(); showToast(`Location active: ${state.nearDiscovery.label}`);
    }, () => { $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Turn On My Location"; err.textContent = "Please allow location access in your phone/browser settings, or choose a Nairobi area below."; err.classList.add("is-visible"); }, { enableHighAccuracy:false, timeout:10000 });
  });
  $("nearManualForm").addEventListener("submit", async e => { e.preventDefault(); const area = $("nearManualArea").value.trim(), geo = await G.geocodeDestination("Kenya", "Nairobi", area); state.nearDiscovery = { mode:"manual", coords:{ lat:geo.lat, lng:geo.lng }, label:[area, "Nairobi County"].filter(Boolean).join(", "), manualCounty:"Nairobi", manualArea:area }; $("nearManualForm").hidden = true; renderNearbyResults(); });
  $("nearQuickClearBtn").addEventListener("click", () => { state.nearDiscovery = { mode:"none", coords:null, label:"", manualCounty:"Nairobi", manualArea:"" }; renderNearbyResults(); });
  function syncNearFilters() { state.nearFilters = { dist:$("nearDistFilter").value, age:$("nearAgeFilter").value, onlineOnly:$("nearOnlineOnlyCheck").checked }; renderNearbyResults(); }
  ["nearDistFilter","nearAgeFilter","nearOnlineOnlyCheck"].forEach(id => $(id).addEventListener("change", syncNearFilters));
  document.querySelectorAll("[data-near-guest-gender]").forEach(b => b.addEventListener("click", () => { state.nearGuestGender = b.getAttribute("data-near-guest-gender"); renderNearbyResults(); }));
  $("nearResetFiltersBtn").addEventListener("click", () => { $("nearDistFilter").value = "25"; $("nearAgeFilter").value = "any"; $("nearOnlineOnlyCheck").checked = false; state.nearGuestGender = "all"; syncNearFilters(); });
  $("nearPhotoLoadMoreBtn").addEventListener("click", () => { state.limits.nearPhotos += PHOTO_PAGE_SIZE; renderNearbyResults(); }); $("nearLoadMoreBtn").addEventListener("click", () => { state.limits.nearby += PAGE_SIZE; renderNearbyResults(); });

  function renderNearbyResults() {
    const mode = state.nearDiscovery.mode, origin = state.nearDiscovery.coords || (state.user ? G.resolveMemberCoords(state.user) : null), loggedIn = Boolean(state.user);
    $("nearGuestGenderBar").hidden = loggedIn; $("nearQuickClearBtn").hidden = mode === "none";
    document.querySelectorAll("[data-near-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-near-guest-gender") === state.nearGuestGender));
    $("nearActiveModeLabel").textContent = mode === "gps" ? `📍 Location On: ${state.nearDiscovery.label}` : mode === "manual" ? `✈️ Area: ${state.nearDiscovery.label}` : "Turn on your location to see people closest to you.";
    const photoGrid = $("nearPhotoGrid"), listEl = $("nearResultsList"), targetGender = loggedIn ? (G.normalizeGender(state.user.gender)==="male"?"female":"male") : state.nearGuestGender;
    const maxKm = (!origin || state.nearFilters.dist === "any") ? Infinity : Number(state.nearFilters.dist);
    const allFiltered = getAllNearbyMembers().filter(item => { const p = item.privacy || {}; return !p.hideFromNearby && p.allowNearbyDiscovery !== false && (!state.nearFilters.onlineOnly || isUserGenuinelyOnline(item)) && (targetGender==="all" || G.normalizeGender(item.gender)===targetGender) && matchesAge(item.age, state.nearFilters.age); })
      .map(item => { const mc = G.resolveMemberCoords(item), km = (origin && mc) ? G.haversineKm(origin.lat, origin.lng, mc.lat, mc.lng) : null; return { item, km, online:isUserGenuinelyOnline(item) }; })
      .filter(r => maxKm === Infinity ? true : (r.km !== null ? r.km <= maxKm : true))
      .sort((a,b) => (a.online!==b.online)?(a.online?-1:1):(a.km!==null&&b.km!==null?a.km-b.km:(a.km!==null?-1:1)));
    const photoMembers = allFiltered.filter(r => Boolean(r.item.profilePhoto) && (r.item.profilePicVisibility==="nearby" || r.item.profilePicVisibility==="members")), visPhotos = photoMembers.slice(0, state.limits.nearPhotos), remPhotos = photoMembers.length - visPhotos.length;
    $("nearPhotoCount").textContent = photoMembers.length; photoGrid.innerHTML = "";
    if (!photoMembers.length) { $("nearPhotoLoadMoreWrap").hidden = true; photoGrid.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No nearby photo cards match right now.</p></div>`; }
    else {
      visPhotos.forEach(({ item, km, online }) => {
        const card = document.createElement("div"); card.className = "badoo-card"; const showDot = online && (!item.privacy || item.privacy.showOnlineStatus !== false), distTxt = km !== null ? G.formatDistanceLabel(km) : G.formatAuthorLocation(item), canWave = loggedIn && online && item.allowWaves !== false;
        card.innerHTML = `<img src="${item.profilePhoto}" class="badoo-card-img${!loggedIn?" is-blurred":""}" alt="${escapeHtml(item.name)}" loading="lazy"/>${!loggedIn?`<span class="badoo-lock-pill">&#128274; Sign up free to view</span>`:""}<div class="badoo-overlay"><div class="badoo-top-badges">${showDot?`<span class="badoo-online-badge"><span class="presence-dot" style="background:#fff;"></span>Online</span>`:`<span></span>`}${item.verified?`<span class="verified-pill">&#10003;</span>`:""}</div><div class="badoo-name">${loggedIn?`${escapeHtml(item.name)}, ${item.age}`:`Member, ${item.age}`}</div><div class="badoo-meta">${escapeHtml(distTxt)}</div>${(loggedIn&&item.text)?`<div class="badoo-vibe-tag">${escapeHtml(item.text)}</div>`:""}${loggedIn?`<div class="badoo-btn-row">${canWave?`<button type="button" class="badoo-mini-btn is-primary" data-bw>&#128075; Wave</button>`:""}<button type="button" class="badoo-mini-btn" data-bp>Profile</button></div>`:""}</div>`;
        card.addEventListener("click", e => { if (!loggedIn) { state.pendingAction = { type:"open_nearby_profile", memberEmail:item.email }; openRegisterModal("Create a free 18+ account to view this member's profile & photo."); return; } if (e.target.closest("[data-bw]")) { e.stopPropagation(); sendDirectWave(item); return; } openMemberProfileModal(item); });
        photoGrid.appendChild(card);
      });
      $("nearPhotoLoadMoreWrap").hidden = remPhotos <= 0; if (remPhotos > 0) $("nearPhotoLoadMoreBtn").textContent = `Show More Photos (${remPhotos} remaining)`;
    }
    const discreet = allFiltered.filter(r => !r.item.profilePhoto || (r.item.profilePicVisibility!=="nearby" && r.item.profilePicVisibility!=="members")), vis = discreet.slice(0, state.limits.nearby), rem = discreet.length - vis.length;
    $("nearCount").textContent = discreet.length; listEl.innerHTML = "";
    if (!discreet.length) { $("nearLoadMoreWrap").hidden = true; listEl.innerHTML = `<div class="section-empty-box"><p>No discreet nearby members match these filters.</p></div>`; return; }
    vis.forEach(({ item, km }) => { const badge = km !== null ? `<span class="dist-pill">${escapeHtml(G.formatDistanceLabel(km))}</span>` : `<span class="dist-pill is-area">Nairobi</span>`; listEl.appendChild(renderIntroCard(item, badge)); });
    $("nearLoadMoreWrap").hidden = rem <= 0; if (rem > 0) $("nearLoadMoreBtn").textContent = `Show More (${rem} remaining)`;
  }

  /* MINGLE & DISCUSS (RELIABLE POSTING + AUTHOR & TOPIC CREATOR EDIT/DELETE/BLOCK/KICK) */
  const getMingleFavIds = () => state.user ? (state.mingleFavs[state.user.email] || []) : [];
  const isMingleFav = tid => getMingleFavIds().includes(tid);
  const getMingleLikes = tid => state.mingleLikes[tid] || [];
  const getGuestSessionId = () => { let id = safeStorage.getSession("nia_guest_id", null); if (!id) { id = "guest_" + Math.random().toString(36).slice(2,8); safeStorage.setSession("nia_guest_id", id); } return id; };
  const myActorKey = () => state.user ? state.user.email.toLowerCase() : getGuestSessionId();

  $("toggleMingleNewBtn").addEventListener("click", () => { if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to start a discussion."); return; } $("mingleNewForm").hidden = !$("mingleNewForm").hidden; });
  $("cancelMingleNewBtn").addEventListener("click", () => { $("mingleNewForm").hidden = true; });
  $("mingleNewPicInput").addEventListener("change", async () => { const f = $("mingleNewPicInput").files[0]; if (!f) return; state.mingleNewPicData = await compressImageDataUrl(f); $("mingleNewPicPreview").src = state.mingleNewPicData; $("mingleNewPicPreview").hidden = false; $("mingleNewPicRemoveBtn").hidden = false; $("mingleNewPicCheckWrap").hidden = false; });
  $("mingleNewPicRemoveBtn").addEventListener("click", () => { state.mingleNewPicData = ""; $("mingleNewPicInput").value = ""; $("mingleNewPicPreview").hidden = true; $("mingleNewPicRemoveBtn").hidden = true; $("mingleNewPicCheckWrap").hidden = true; });
  $("mingleGuestSignIn").addEventListener("click", () => openSignInModal("Sign in to message or attach pictures."));
  $("mingleShowAllBtn").addEventListener("click", () => { state.mingleFilterMode = "all"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowJoinedBtn").addEventListener("click", () => { state.mingleFilterMode = "joined"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowFavsBtn").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to view saved discussions."); return; } state.mingleFilterMode = "favs"; state.activeMingleId = null; renderMingle(); });
  $("mingleBackBtn").addEventListener("click", () => { state.activeMingleId = null; pushAppHistory(); renderMingle(); });
  $("mingleSearchInput").addEventListener("input", () => { state.mingleSearch = $("mingleSearchInput").value.trim().toLowerCase(); renderMingle(); });
  $("mingleFilterCounty").addEventListener("change", renderMingle); $("mingleFilterTopic").addEventListener("change", renderMingle);

  $("mingleNewForm").addEventListener("submit", e => {
    e.preventDefault(); const err = $("mingleNewError"); err.classList.remove("is-visible");
    if (!state.user) { openSignInModal("Sign in first."); return; }
    const title = $("mingleNewTitle").value.trim(), body = $("mingleNewBody").value.trim();
    if (!title || !body) { err.textContent = "Enter both a title and message."; err.classList.add("is-visible"); return; }
    if (G.containsBlockedContactInfo(title + " " + body)) { err.textContent = "Phone numbers, emails, and links are blocked publicly."; err.classList.add("is-visible"); return; }
    if (state.mingleNewPicData && !$("mingleNewPicCheck").checked) { err.textContent = "Tick the safe picture box."; err.classList.add("is-visible"); return; }
    const newId = "mg_" + Date.now();
    state.mingleThreads = safeStorage.get(KEYS.mingle, INITIAL_MINGLE);
    state.mingleThreads.unshift({ id:newId, county:"Nairobi", topic:$("mingleNewTopic").value, authorEmail:state.user.email.toLowerCase(), authorName:state.user.name, admins:[state.user.email.toLowerCase()], participants:[state.user.email.toLowerCase()], kicked:[], title, body, photo:state.mingleNewPicData||"", createdAt:Date.now(), comments:[] });
    safeStorage.set(KEYS.mingle, state.mingleThreads); e.target.reset(); state.mingleNewPicData = ""; $("mingleNewPicPreview").hidden = true; $("mingleNewPicRemoveBtn").hidden = true; $("mingleNewPicCheckWrap").hidden = true; $("mingleNewForm").hidden = true; state.activeMingleId = newId; pushAppHistory(); renderMingle(); showToast("Discussion posted!");
  });

  function renderMingle() {
    const ft = $("mingleFilterTopic").value, q = state.mingleSearch, bl = getBlockedSet(), myKey = myActorKey();
    state.mingleThreads = safeStorage.get(KEYS.mingle, INITIAL_MINGLE);
    const allTopics = state.mingleThreads.filter(t => !bl.has(String(t.authorEmail).toLowerCase()) && (!state.user || !isBlockedBetween(state.user.email, t.authorEmail)));
    $("mingleJoinedCount").textContent = allTopics.filter(t => (t.participants || [t.authorEmail]).includes(myKey) && !(t.kicked||[]).includes(myKey)).length; $("mingleFavCount").textContent = getMingleFavIds().length;
    $("mingleShowAllBtn").classList.toggle("is-active", state.mingleFilterMode === "all"); $("mingleShowJoinedBtn").classList.toggle("is-active", state.mingleFilterMode === "joined"); $("mingleShowFavsBtn").classList.toggle("is-active", state.mingleFilterMode === "favs");

    if (state.activeMingleId) {
      const topic = state.mingleThreads.find(x => x.id === state.activeMingleId);
      if (!topic || bl.has(String(topic.authorEmail).toLowerCase())) { state.activeMingleId = null; }
      else {
        $("mingleListView").hidden = true; $("mingleDetailView").hidden = false; $("mingleGuestBar").hidden = Boolean(state.user);
        topic.participants = topic.participants || [topic.authorEmail]; topic.kicked = topic.kicked || []; topic.comments = topic.comments || [];
        const iAmCreator = Boolean(state.user && state.user.email.toLowerCase() === topic.authorEmail.toLowerCase());
        const iJoined = topic.participants.includes(myKey), iKicked = topic.kicked.includes(myKey);
        const comments = topic.comments.filter(c => !bl.has(String(c.authorEmail).toLowerCase())), likes = getMingleLikes(topic.id), iLiked = likes.includes(myKey), iSaved = Boolean(state.user && isMingleFav(topic.id)), tRep = isItemReported("mingle", topic.id), det = $("mingleDetailContent");

        det.innerHTML = `<article class="mingle-detail-card"><div class="intro-meta"><div><h2 style="font-family:Fraunces,serif;font-size:1.28rem;color:var(--plum-deep);">${escapeHtml(topic.title)}</h2><div class="intro-sub-row"><span class="intro-location-line">By ${escapeHtml(topic.authorName)} · Nairobi County</span>${getVerificationBadgeHtml(topic.authorEmail)}<span class="cat-pill">${escapeHtml(topic.topic)}</span><span class="presence-pill">&#128101; ${topic.participants.length}</span><span style="font-size:.72rem;color:var(--text-muted);">${formatRelativeTime(topic.createdAt)}</span></div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-secondary" id="detShareTopicBtn" style="padding:5px 11px;font-size:.75rem;">&#128279; Share</button><button type="button" class="report-btn${tRep?" is-reported":""}" id="detRepBtn" ${tRep?"disabled":""}>${tRep?"Reported &#10003;":"Report"}</button></div></div><p class="intro-text" style="font-size:.94rem;margin:10px 0;">${escapeHtml(topic.body)}</p>${topic.photo?`<img src="${topic.photo}" class="mingle-pic-preview" id="detTopicPhoto"/>`:""}<div class="actions-left" style="padding-bottom:12px;border-bottom:1px solid var(--border-warm);"><button type="button" class="btn-primary" id="detJoinBtn" style="padding:6px 14px;font-size:.78rem;">${iJoined?"Joined &#10003;":"Join Discussion"}</button><button type="button" class="action-btn${iLiked?" is-liked":""}" id="detLikeBtn">${iLiked?"&#9829; Liked":"&#9825; Like"} (${likes.length})</button><button type="button" class="action-btn${iSaved?" is-faved":""}" id="detFavBtn">${iSaved?"&#9733; Saved":"&#9734; Save"}</button>${(!state.user||state.user.email.toLowerCase()!==topic.authorEmail.toLowerCase())?`<button type="button" class="action-btn action-btn--reply" id="detPmAuthor">Message ${escapeHtml(topic.authorName)}</button>`:""}</div>${iAmCreator?`<div class="mingle-admin-bar"><strong style="font-size:.82rem;color:var(--plum-deep);">Group Creator Controls</strong><button type="button" class="btn-danger-soft" id="deleteTopicBtn">Delete Group</button></div>`:""}<h3 style="font-family:Fraunces,serif;font-size:1.05rem;color:var(--plum-deep);margin-top:14px;">Replies (${comments.length})</h3>
          <div class="mingle-comment-list">${!comments.length?`<p class="field-hint">No replies yet — post a reply below!</p>`:comments.map(c=>{
            const isAuthor = String(c.authorEmail).toLowerCase() === myKey, canDelete = isAuthor || iAmCreator, canEdit = isAuthor || iAmCreator;
            const editNote = c.editedByCreator ? `<span class="edited-tag">(Edited by ${escapeHtml(c.editedByCreator)})</span>` : (c.edited ? `<span class="edited-tag">(Edited)</span>` : "");
            return `<div class="mingle-comment"><div class="mingle-comment-top"><strong>${escapeHtml(c.authorName)} ${c.isGuest?`<span class="guest-pill">Guest</span>`:(isMemberVerified(c.authorEmail)?"✓":"")} · <span style="font-weight:400;font-size:.72rem;color:var(--text-muted);">${formatRelativeTime(c.createdAt)}</span>${editNote}</strong><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${(!c.isGuest&&(!state.user||state.user.email.toLowerCase()!==String(c.authorEmail).toLowerCase()))?`<button type="button" class="text-link-btn" data-pm-mc="${c.authorEmail}" data-pm-nm="${escapeHtml(c.authorName)}">Message</button>`:""}${canEdit?`<button type="button" class="btn-ghost" data-ed-mc="${c.id}" style="padding:2px 8px;font-size:.7rem;">Edit</button>`:""}${canDelete?`<button type="button" class="btn-danger-soft" data-rm-mc="${c.id}" style="padding:2px 8px;font-size:.7rem;">Delete</button>`:""}${(iAmCreator&&!isAuthor)?`<button type="button" class="btn-danger-soft" data-kick-mc="${escapeHtml(c.authorEmail)}" style="padding:2px 8px;font-size:.7rem;">Remove &amp; Block</button>`:""}<button type="button" class="report-btn" data-rep-mc="${c.id}">Report</button></div></div>${state.editingMingleCommentId===c.id?`<form data-save-edit="${c.id}" style="display:flex;gap:6px;margin-top:6px;"><input class="text-input" value="${escapeHtml(c.text)}" required/><button type="submit" class="btn-primary" style="padding:6px 12px;">Save</button><button type="button" class="btn-ghost" data-cancel-ed>Cancel</button></form>`:`<div>${escapeHtml(c.text)}</div>`}${c.photo?`<img src="${c.photo}" class="mingle-pic-preview" data-zoom-pic="${c.photo}"/>`:""}</div>`;
          }).join("")}</div>
          ${iKicked?`<div class="ended-banner">You were removed from this group by the creator and cannot join or comment.</div>`:`<form class="reply-box" id="mingleDetailReplyForm" style="margin-top:14px;">${!state.user?`<div class="two-col" style="margin-bottom:8px;"><input id="guestReplyName" class="text-input" value="${escapeHtml(safeStorage.getSession("nia_guest_nick",""))}" placeholder="Your Guest Nickname" required/><label style="display:flex;align-items:center;gap:6px;font-size:.78rem;font-weight:600;"><input type="checkbox" id="guestAge18Check" ${safeStorage.getSession("nia_guest_18",false)?"checked":""} required/> I confirm I am 18+</label></div>`:""}<div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="mingleDetailInput" class="text-input" style="flex:1;min-width:190px;" placeholder="Write a message in this discussion..." required/><button type="submit" class="btn-primary">Post Message</button></div>${state.user?`<div style="margin-top:8px;"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><label class="pill-action-btn" style="cursor:pointer;">&#128247; ${state.mingleReplyPicData?"Replace Picture":"Attach Picture"}<input type="file" id="mingleReplyPicInput" accept="image/*" hidden/></label><button type="button" class="btn-danger-soft" id="mingleReplyPicRemove" ${state.mingleReplyPicData?"":"hidden"}>Remove Picture</button></div>${state.mingleReplyPicData?`<img src="${state.mingleReplyPicData}" style="max-height:110px;border-radius:10px;margin-top:6px;display:block;"/>`:""}<label id="mingleReplyPicCheckWrap" ${state.mingleReplyPicData?"":"hidden"} style="font-size:.74rem;color:var(--plum-main);margin-top:6px;display:block;"><input type="checkbox" id="mingleReplyPicCheck"/> Safe image (18+, no nudity/numbers)</label></div>`:""}</form>`}</article>`;

        if ($("detTopicPhoto")) $("detTopicPhoto").addEventListener("click", () => openLightbox(topic.photo, topic.title));
        det.querySelectorAll("[data-zoom-pic]").forEach(im => im.addEventListener("click", () => openLightbox(im.getAttribute("data-zoom-pic"), "Discussion picture")));
        if ($("mingleReplyPicInput")) $("mingleReplyPicInput").addEventListener("change", async () => { const f = $("mingleReplyPicInput").files[0]; if (!f) return; state.mingleReplyPicData = await compressImageDataUrl(f); renderMingle(); });
        if ($("mingleReplyPicRemove")) $("mingleReplyPicRemove").addEventListener("click", () => { state.mingleReplyPicData = ""; renderMingle(); });
        $("detShareTopicBtn").addEventListener("click", () => shareSiteOrLink(topic.title, `Join this Nia Connect discussion: ${topic.title}`, `${window.location.href.split("#")[0]}#mingle=${topic.id}`));
        $("detJoinBtn").addEventListener("click", () => { if (iKicked) { showToast("You were removed by the group creator."); return; } if (!topic.participants.includes(myKey)) topic.participants.push(myKey); else if (myKey !== topic.authorEmail) topic.participants = topic.participants.filter(x => x !== myKey); safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); });
        $("detLikeBtn").addEventListener("click", () => { state.mingleLikes = safeStorage.get(KEYS.mingleLikes, {}); const s = new Set(state.mingleLikes[topic.id] || []); s.has(myKey)?s.delete(myKey):s.add(myKey); state.mingleLikes[topic.id] = [...s]; safeStorage.set(KEYS.mingleLikes, state.mingleLikes); renderMingle(); });
        $("detFavBtn").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to save."); return; } state.mingleFavs = safeStorage.get(KEYS.mingleFavs, {}); const em = state.user.email.toLowerCase(), s = new Set(state.mingleFavs[em]||[]); s.has(topic.id)?s.delete(topic.id):s.add(topic.id); state.mingleFavs[em] = [...s]; safeStorage.set(KEYS.mingleFavs, state.mingleFavs); renderMingle(); });
        if (!tRep) $("detRepBtn").addEventListener("click", () => openReportModal("mingle", topic.id, `Discussion: ${topic.title}`));
        if ($("deleteTopicBtn")) $("deleteTopicBtn").addEventListener("click", () => openConfirmModal("Delete Group?", "Permanently delete this discussion?", () => { state.mingleThreads = state.mingleThreads.filter(x => x.id !== topic.id); safeStorage.set(KEYS.mingle, state.mingleThreads); state.activeMingleId = null; pushAppHistory(); renderMingle(); }, "Delete Group"));
        if ($("detPmAuthor")) $("detPmAuthor").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to message."); return; } const res = sendPrivateMessage({ recipientEmail:topic.authorEmail, recipientProfile:{ name:topic.authorName, county:"Nairobi" }, text:`Hi ${topic.authorName}, saw "${topic.title}".` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
        det.querySelectorAll("[data-pm-mc]").forEach(b => b.addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to message."); return; } const res = sendPrivateMessage({ recipientEmail:b.getAttribute("data-pm-mc"), recipientProfile:{ name:b.getAttribute("data-pm-nm"), county:"Nairobi" }, text:`Hi ${b.getAttribute("data-pm-nm")}, saw your reply in "${topic.title}".` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
        det.querySelectorAll("[data-ed-mc]").forEach(b => b.addEventListener("click", () => { state.editingMingleCommentId = b.getAttribute("data-ed-mc"); renderMingle(); }));
        det.querySelectorAll("[data-cancel-ed]").forEach(b => b.addEventListener("click", () => { state.editingMingleCommentId = null; renderMingle(); }));
        det.querySelectorAll("[data-save-edit]").forEach(f => f.addEventListener("submit", e => { e.preventDefault(); const cid = f.getAttribute("data-save-edit"), nt = f.querySelector("input").value.trim(); if (G.containsBlockedContactInfo(nt)) { showToast("No phone numbers or links allowed."); return; } const cm = topic.comments.find(x => x.id === cid); if (cm) { cm.text = nt; cm.edited = true; if (iAmCreator && String(cm.authorEmail).toLowerCase() !== topic.authorEmail.toLowerCase()) cm.editedByCreator = topic.authorName; safeStorage.set(KEYS.mingle, state.mingleThreads); } state.editingMingleCommentId = null; renderMingle(); showToast("Message edited."); }));
        det.querySelectorAll("[data-rm-mc]").forEach(b => b.addEventListener("click", () => { const cid = b.getAttribute("data-rm-mc"); topic.comments = topic.comments.filter(x => x.id !== cid); safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); showToast("Message deleted."); }));
        det.querySelectorAll("[data-kick-mc]").forEach(b => b.addEventListener("click", () => { const auth = b.getAttribute("data-kick-mc"); topic.participants = topic.participants.filter(p => p !== auth); if (!topic.kicked.includes(auth)) topic.kicked.push(auth); if (state.user && auth.includes("@")) { const s = getBlockedSet(); s.add(auth); state.blockedByUser[state.user.email] = [...s]; safeStorage.set(KEYS.blocked, state.blockedByUser); } safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); showToast("User removed & blocked."); }));
        det.querySelectorAll("[data-rep-mc]").forEach(b => b.addEventListener("click", () => openReportModal("mingle_comment", b.getAttribute("data-rep-mc"), "Discussion reply")));

        if ($("mingleDetailReplyForm")) $("mingleDetailReplyForm").addEventListener("submit", e => {
          e.preventDefault(); if (iKicked) return;
          const txt = $("mingleDetailInput").value.trim(); if (!txt) return;
          if (G.containsBlockedContactInfo(txt)) { showToast("Phone numbers, emails, and links are blocked."); return; }
          const isGuest = !state.user, aName = state.user ? state.user.name : ($("guestReplyName").value.trim() || "Guest");
          if (isGuest) { const lp = safeStorage.getSession("nia_guest_last_post", 0); if (Date.now() - lp < 12000) { showToast("Wait a few seconds before posting again."); return; } safeStorage.setSession("nia_guest_nick", aName); safeStorage.setSession("nia_guest_18", true); safeStorage.setSession("nia_guest_last_post", Date.now()); }
          if (state.mingleReplyPicData && !$("mingleReplyPicCheck").checked) { showToast("Tick safe image confirmation."); return; }
          topic.comments.push({ id:"mc_"+Date.now(), authorEmail:myKey, authorName:aName, isGuest, text:txt, photo:state.mingleReplyPicData||"", createdAt:Date.now() });
          if (!topic.participants.includes(myKey)) topic.participants.push(myKey);
          state.mingleReplyPicData = ""; safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); showToast("Reply posted!");
        });
        return;
      }
    }
    $("mingleListView").hidden = false; $("mingleDetailView").hidden = true;
    const list = allTopics.filter(t => (state.mingleFilterMode!=="favs"||isMingleFav(t.id)) && (state.mingleFilterMode!=="joined"||((t.participants||[t.authorEmail]).includes(myKey)&&!(t.kicked||[]).includes(myKey))) && (ft==="all"||t.topic===ft) && (!q||[t.title,t.body,t.authorName].join(" ").toLowerCase().includes(q)));
    const el = $("mingleThreadsList"); el.innerHTML = !list.length ? `<div class="section-empty-box"><p>No discussions match.</p></div>` : "";
    list.forEach(t => {
      const iSaved = Boolean(state.user && isMingleFav(t.id)), card = document.createElement("article"); card.className = "mingle-card-clean";
      card.innerHTML = `<div class="mingle-card-top-row"><div style="display:flex;align-items:center;gap:8px;"><span class="cat-pill">${escapeHtml(t.topic)}</span><span style="font-size:.76rem;color:var(--text-muted);">Nairobi County</span></div><button type="button" class="mingle-bookmark-btn${iSaved?" is-faved":""}" data-fav-mg="${t.id}" title="Save discussion">${iSaved?"&#128278;":"&#9734;"}</button></div><div style="font-size:.76rem;color:var(--text-muted);margin-bottom:4px;">By ${escapeHtml(t.authorName)} · ${formatRelativeTime(t.createdAt)}</div><button type="button" class="mingle-topic-btn" data-open-mg="${t.id}">${escapeHtml(t.title)}</button><p class="intro-text" style="font-size:.88rem;font-weight:500;background:transparent;border:none;padding:0;margin:4px 0;color:var(--text-muted);">${escapeHtml(t.body.length>150?t.body.slice(0,150)+"...":t.body)}</p><div class="mingle-card-bottom"><div style="display:flex;align-items:center;gap:10px;"><span style="font-size:.78rem;color:var(--text-muted);">${(t.comments||[]).length} replies</span><button type="button" class="action-btn" data-lk-mg="${t.id}">&#9825; ${getMingleLikes(t.id).length}</button></div><button type="button" class="btn-primary" data-open-mg="${t.id}">Open Discussion &rarr;</button></div>`;
      card.querySelectorAll("[data-open-mg]").forEach(b => b.addEventListener("click", () => { state.activeMingleId = t.id; pushAppHistory(); renderMingle(); window.scrollTo({ top:0, behavior:"smooth" }); }));
      card.querySelector("[data-fav-mg]").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to save."); return; } state.mingleFavs = safeStorage.get(KEYS.mingleFavs, {}); const em = state.user.email.toLowerCase(), s = new Set(state.mingleFavs[em]||[]); s.has(t.id)?s.delete(t.id):s.add(t.id); state.mingleFavs[em] = [...s]; safeStorage.set(KEYS.mingleFavs, state.mingleFavs); renderMingle(); });
      card.querySelector("[data-lk-mg]").addEventListener("click", () => { state.mingleLikes = safeStorage.get(KEYS.mingleLikes, {}); const s = new Set(state.mingleLikes[t.id]||[]); s.has(myKey)?s.delete(myKey):s.add(myKey); state.mingleLikes[t.id] = [...s]; safeStorage.set(KEYS.mingleLikes, state.mingleLikes); renderMingle(); });
      el.appendChild(card);
    });
  }

  /* PROFILE MODAL (REQUEST PROFILE PIC / REQUEST PHOTOS / REQUEST VIDEO + VIEW APPROVED + INTRODUCTION!) */
  function handleReplyClick(item) { if (!state.user) { state.pendingAction = { type:"reply", introId:item.id }; openSignInModal("Sign in to reply privately."); return; } const recEmail = resolveIntroEmail(item), check = canInitiateWith(recEmail); if (!check.ok) { showToast(check.reason); return; } const cid = item.id || recEmail; state.activeReplyId = state.activeReplyId === cid ? null : cid; state.highlightedId = cid; renderSections(); renderNearbyResults(); }
  function openMemberProfileModal(member) {
    const recEmail = resolveIntroEmail(member), acc = getMemberAccount(recEmail) || member, myLikes = state.user ? getUserLikedIds() : null, liked = Boolean(myLikes && (myLikes.has(recEmail) || (member.id && myLikes.has(member.id)))), fav = state.user && isFavourited(recEmail), verified = isMemberVerified(recEmail), mg = G.normalizeGender(acc.gender || member.gender), isSelf = state.user && state.user.email.toLowerCase() === recEmail, messagedTid = hasMessagedMember(recEmail);
    const introText = member.text || acc.text || "", profVis = acc.profilePicVisibility || "request", profStatus = state.user ? getPhotoAccessStatus(recEmail, state.user.email, "profile") : "none", canSeeProfPic = Boolean(acc.profilePhoto) && (isSelf || (state.user && (profVis === "nearby" || profVis === "members" || profStatus === "approved")));
    const galStatus = state.user ? getPhotoAccessStatus(recEmail, state.user.email, "gallery") : "none", galList = (acc.galleryPhotos || []).filter(Boolean), vidStatus = state.user ? getPhotoAccessStatus(recEmail, state.user.email, "video") : "none", canWave = isUserGenuinelyOnline(acc) && acc.allowWaves !== false && !isSelf;

    let mediaHtml = !isSelf ? `<div class="settings-card" style="margin-top:10px;margin-bottom:10px;padding:12px;"><strong style="display:block;font-size:.84rem;color:var(--plum-deep);margin-bottom:6px;">Private Photos &amp; Video</strong>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
        ${!canSeeProfPic ? `<button type="button" class="btn-secondary" id="reqProfPicBtn" ${profStatus==="pending"?"disabled":""}>${profStatus==="pending"?"Profile Pic Requested":"Request Profile Pic"}</button>` : ""}
        ${galStatus!=="approved" ? `<button type="button" class="btn-secondary" id="reqGalBtn" ${galStatus==="pending"?"disabled":""}>${galStatus==="pending"?"Photos Requested":"Request Photos"}</button>` : ""}
        ${vidStatus!=="approved" ? `<button type="button" class="btn-secondary" id="reqVidBtn" ${vidStatus==="pending"?"disabled":""}>${vidStatus==="pending"?"Video Requested":"Request Video"}</button>` : ""}
      </div>
      ${galStatus==="approved" ? (galList.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px;">${galList.map((src,idx)=>`<button type="button" data-lb-idx="${idx}" style="border:none;padding:0;background:none;cursor:pointer;"><img src="${src}" style="width:100%;aspect-ratio:1/1;object-fit:cover;object-position:center 22%;border-radius:10px;"/></button>`).join("")}</div>` : `<p class="field-hint">Photos approved (member hasn't uploaded yet).</p>`) : ""}
      ${vidStatus==="approved" ? (acc.privateVideo ? `<button type="button" class="btn-primary" id="playApprovedVidBtn" style="margin-top:8px;">&#9654; Watch Approved Video</button>` : `<p class="field-hint" style="margin-top:6px;">Video approved (member hasn't uploaded yet).</p>`) : ""}
    </div>` : "";

    $("memberProfileBody").innerHTML = `<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">${canSeeProfPic?`<button type="button" id="topProfZoomBtn" style="border:none;background:none;padding:0;cursor:pointer;"><img src="${acc.profilePhoto}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;object-position:center 22%;border:2px solid var(--plum-main);"/></button>`:`<div class="intro-avatar-circle" style="background:${avatarBg(acc.name||member.name)};width:58px;height:58px;font-size:1.2rem;">${escapeHtml(String(acc.name||member.name||"NC").slice(0,2).toUpperCase())}</div>`}<div><h2 class="modal-title" style="margin-bottom:2px;padding-right:0;">${escapeHtml(acc.name||member.name)}, ${acc.age||member.age}</h2><div class="intro-sub-row"><span class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} · ${mg==="male"?"Male":"Female"}</span>${getVerificationBadgeHtml(recEmail)}</div></div></div>${(!verified&&!isSelf)?`<div style="margin-bottom:10px;background:#fff4df;border:1px solid #f0cb80;padding:8px 11px;border-radius:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;"><span style="font-size:.78rem;color:#8c5a00;">Not verified yet.</span><button type="button" class="btn-secondary" id="reqVerifBtn" style="padding:5px 11px;font-size:.75rem;">Request Verification</button></div>`:""}${introText?`<p class="intro-text">${escapeHtml(introText)}</p>`:""}${renderMeetingDetails(member.meetingLocation||acc.meetingLocation,member.meetingDateTime||acc.meetingDateTime)}${mediaHtml}<div class="actions-left" style="margin-top:10px;">${!isSelf?`<button type="button" class="action-btn action-btn--reply" id="profToggleReplyBtn">Private Reply</button>${canWave?`<button type="button" class="action-btn" id="profWaveBtn">&#128075; Wave</button>`:""}${messagedTid?`<button type="button" class="messaged-pill" id="profOpenChatBtn">Open Chat &rarr;</button>`:""}<button type="button" class="action-btn${liked?" is-liked":""}" id="profLikeBtn">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn${fav?" is-faved":""}" id="profFavBtn">${fav?"&#9733; Saved":"&#9734; Save"}</button>`:""}<button type="button" class="report-btn" id="profReportBtn">Report</button>${(state.user&&!isSelf)?`<button type="button" class="btn-danger-soft" id="profBlockBtn">Block</button>`:""}</div><form class="reply-box" id="profInlineReplyForm" hidden style="margin-top:10px;"><span class="reply-box-title">Private message to ${escapeHtml(acc.name||member.name)}</span><textarea class="textarea-input" rows="2" required style="margin-top:6px;">${escapeHtml(getDraft("reply:"+recEmail))}</textarea><div class="reply-box-actions"><button type="submit" class="btn-primary">Send Message</button><button type="button" class="btn-ghost" id="profCancelReplyBtn">Cancel</button></div></form>`;
    if ($("topProfZoomBtn")) $("topProfZoomBtn").addEventListener("click", () => openLightbox(acc.profilePhoto, `${acc.name||member.name}'s Profile Picture`));
    if ($("playApprovedVidBtn")) $("playApprovedVidBtn").addEventListener("click", () => openLightbox(acc.privateVideo, `${acc.name||member.name}'s Private Video`, true));
    $("memberProfileBody").querySelectorAll("[data-lb-idx]").forEach(b => b.addEventListener("click", () => { const s = galList[Number(b.getAttribute("data-lb-idx"))]; if (s) openLightbox(s, `${acc.name||member.name}'s Photo`); }));
    if ($("reqProfPicBtn")) $("reqProfPicBtn").addEventListener("click", () => requestPhotoAccess(recEmail, acc.name||member.name, "profile"));
    if ($("reqGalBtn")) $("reqGalBtn").addEventListener("click", () => requestPhotoAccess(recEmail, acc.name||member.name, "gallery"));
    if ($("reqVidBtn")) $("reqVidBtn").addEventListener("click", () => requestPhotoAccess(recEmail, acc.name||member.name, "video"));
    if ($("reqVerifBtn")) $("reqVerifBtn").addEventListener("click", () => requestUserVerification(recEmail, acc.name||member.name));
    if ($("profWaveBtn")) $("profWaveBtn").addEventListener("click", () => sendDirectWave(acc));
    if ($("profOpenChatBtn")) $("profOpenChatBtn").addEventListener("click", () => { closeMemberProfile(); state.activeThreadId = messagedTid; state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
    if ($("profLikeBtn")) $("profLikeBtn").addEventListener("click", () => { toggleMemberLike(member); openMemberProfileModal(member); renderSections(); renderNearbyResults(); });
    if ($("profFavBtn")) $("profFavBtn").addEventListener("click", () => { toggleFavourite(member); openMemberProfileModal(member); });
    $("profReportBtn").addEventListener("click", () => { closeMemberProfile(); openReportModal("member", recEmail, `Member: ${acc.name||member.name}`); });
    if ($("profBlockBtn")) $("profBlockBtn").addEventListener("click", () => { closeMemberProfile(); blockMember(recEmail, acc.name||member.name); });
    if ($("profToggleReplyBtn")) {
      const irf = $("profInlineReplyForm"), ta = irf.querySelector("textarea"); ta.addEventListener("input", () => setDraft("reply:" + recEmail, ta.value));
      $("profToggleReplyBtn").addEventListener("click", () => { if (!state.user) { closeMemberProfile(); openSignInModal(`Sign in to reply.`); return; } const ck = canInitiateWith(recEmail); if (!ck.ok) { showToast(ck.reason); return; } irf.hidden = !irf.hidden; });
      $("profCancelReplyBtn").addEventListener("click", () => { irf.hidden = true; });
      irf.addEventListener("submit", e => { e.preventDefault(); const res = sendPrivateMessage({ recipientEmail:recEmail, recipientProfile:acc, text:ta.value.trim() }); if (!res.ok) { showToast(res.error); return; } closeMemberProfile(); state.mobileChatOpen = true; state.dashMobileMenu = false; state.activeDashTab = "inbox"; navigateTo("dashboard"); showToast("Message sent!"); });
    }
    $("memberProfileModal").classList.add("is-open");
  }
  const closeMemberProfile = () => $("memberProfileModal").classList.remove("is-open");
  $("closeMemberProfileModal").addEventListener("click", closeMemberProfile); $("memberProfileModal").addEventListener("click", e => { if (e.target === $("memberProfileModal")) closeMemberProfile(); });

  function compressImageDataUrl(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const max = 720; let { width:w, height:h } = img; if (w>max||h>max) { if (w>h) { h=Math.round((h*max)/w); w=max; } else { w=Math.round((w*max)/h); h=max; } } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); res(c.toDataURL("image/jpeg",0.78)); }; img.onerror = rej; img.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); }); }

  /* DASHBOARD */
  function switchDashTab(tab) { state.activeDashTab = tab; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === tab)); const map = { inbox:"dashTabInbox", notifications:"dashTabNotifications", myintros:"dashTabMyIntros", likesfavs:"dashTabLikesFavs", media:"dashTabMedia", settings:"dashTabSettings" }; Object.entries(map).forEach(([k, id]) => $(id).hidden = k !== tab); updateBottomNavBadges(); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { state.dashMobileMenu = false; switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  $("dashBackToMenuBtn").addEventListener("click", () => { state.dashMobileMenu = true; renderDashboard(); });
  $("dashVerifySelfieBtn").addEventListener("click", () => { state.dashMobileMenu = false; switchDashTab("settings"); renderDashboard(); });
  $("dashPostNewIntroBtn").addEventListener("click", () => { state.meetTab = "intros"; state.composerOpen = true; navigateTo("meet"); });
  $("goToMyPhotosBtn").addEventListener("click", () => { switchDashTab("media"); renderDashboard(); });
  $("inboxFilterActive").addEventListener("click", () => { state.inboxFilter = "active"; state.mobileChatOpen = false; renderDashboard(); }); $("inboxFilterArchived").addEventListener("click", () => { state.inboxFilter = "archived"; state.mobileChatOpen = false; renderDashboard(); });
  $("lfSubTabLikes").addEventListener("click", () => { state.lfSubTab = "likes"; renderDashboard(); }); $("lfSubTabLikesSent").addEventListener("click", () => { state.lfSubTab = "sent"; renderDashboard(); }); $("lfSubTabFavs").addEventListener("click", () => { state.lfSubTab = "favs"; renderDashboard(); });
  $("dashSidebarPicToggleSwitch").addEventListener("change", () => { state.showDashPic = $("dashSidebarPicToggleSwitch").checked; renderDashboard(); });

  function resolvePartnerInfo(th, myEmail) { const other = th.participants.find(p => p !== myEmail) || myEmail, acc = getMemberAccount(other), prof = (th.participantProfiles && th.participantProfiles[other]) || {}, m = acc || prof; return { email:other, name:m.name || other.split("@")[0], age:m.age || "", county:"Nairobi", area:m.area || "" }; }
  function toggleArchiveThread(tid) { if (!state.user) return; const em = state.user.email.toLowerCase(); state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); const th = state.sharedConversations[tid]; if (!th) return; const s = new Set(th.archivedBy||[]), nowArch = !s.has(em); nowArch ? s.add(em) : s.delete(em); th.archivedBy = [...s]; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); if (state.activeThreadId === tid) { state.activeThreadId = null; state.mobileChatOpen = false; } renderDashboard(); showToast(nowArch?"Moved to Archived.":"Restored to Active."); }

  function renderDashboard() {
    if (!state.user) return; const em = state.user.email.toLowerCase(), bl = getBlockedSet();
    $("dashShell").classList.toggle("is-menu-mode", state.dashMobileMenu); $("dashShell").classList.toggle("is-panel-mode", !state.dashMobileMenu);
    $("dashMobileBackRow").hidden = state.dashMobileMenu;
    const initials = escapeHtml(state.user.name.slice(0,2).toUpperCase());
    $("dashAvatar").innerHTML = (state.showDashPic && state.user.profilePhoto) ? `<img src="${state.user.profilePhoto}"/>` : initials;
    $("dashSidebarPicToggleSwitch").checked = state.showDashPic; $("dashWelcomeTitle").textContent = state.user.name; $("dashVerifySelfieBtn").hidden = Boolean(state.user.verified); $("dashVerifiedBadgeWrap").innerHTML = state.user.verified ? `<span class="verified-pill">Verified</span>` : "";
    $("dashProfileMeta").textContent = `${state.user.age} · ${G.normalizeGender(state.user.gender)==="male"?"Male":"Female"} · ${G.formatAuthorLocation(state.user)}`;

    const allTh = getAuthorizedThreads(em), activeTh = allTh.filter(t => !(t.archivedBy||[]).includes(em)), archTh = allTh.filter(t => (t.archivedBy||[]).includes(em)), visTh = state.inboxFilter === "archived" ? archTh : activeTh;
    const notifs = state.notificationsByUser[em] || [], pendingReqs = state.photoRequests.filter(r => r.ownerEmail === em && r.status === "pending");
    const myI = state.customIntros.filter(i => i.authorEmail === em), likesRec = (state.likesReceivedByUser[em]||[]).filter(l => !bl.has(l.memberKey)), myLikesSent = [...getUserLikedIds()].filter(id => !bl.has(id)), favs = getUserFavIds().filter(id => !bl.has(id)), galPhotos = (state.user.galleryPhotos||[]).filter(Boolean);
    $("inboxTabCount").textContent = activeTh.length; $("myIntrosTabCount").textContent = myI.length; $("likesFavsTabCount").textContent = likesRec.length + favs.length; $("mediaTabCount").textContent = (state.user.profilePhoto?1:0) + galPhotos.length + (state.user.privateVideo?1:0);
    $("inboxActiveCntInner").textContent = activeTh.length; $("inboxArchCntInner").textContent = archTh.length; $("likesCountInner").textContent = likesRec.length; $("likesSentCountInner").textContent = myLikesSent.length; $("favsCountInner").textContent = favs.length;
    $("inboxFilterActive").classList.toggle("is-active", state.inboxFilter === "active"); $("inboxFilterArchived").classList.toggle("is-active", state.inboxFilter === "archived");
    $("lfSubTabLikes").classList.toggle("is-active", state.lfSubTab === "likes"); $("lfSubTabLikesSent").classList.toggle("is-active", state.lfSubTab === "sent"); $("lfSubTabFavs").classList.toggle("is-active", state.lfSubTab === "favs");
    $("likesReceivedList").hidden = state.lfSubTab !== "likes"; $("likesSentList").hidden = state.lfSubTab !== "sent"; $("favouritesList").hidden = state.lfSubTab !== "favs";
    switchDashTab(state.activeDashTab);

    /* INBOX (NO SAFETY BANNER, ALL ACTION BUTTONS VISIBLE, LARGE BOLD TEXT, VOICE BELOW TEXT) */
    const inboxBox = $("inboxContainer"); inboxBox.classList.toggle("has-open-chat", Boolean(state.mobileChatOpen && visTh.length));
    if (!visTh.length) inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No ${state.inboxFilter} conversations yet.</p></div>`;
    else {
      if (!state.activeThreadId || !visTh.some(t => t.threadId === state.activeThreadId)) state.activeThreadId = visTh[0].threadId;
      const act = visTh.find(t => t.threadId === state.activeThreadId); if (state.activeDashTab === "inbox" && !state.dashMobileMenu && (window.innerWidth > 900 || state.mobileChatOpen)) markThreadRead(act.threadId, em);
      const partner = resolvePartnerInfo(act, em), pAcc = getMemberAccount(partner.email) || partner, isArch = (act.archivedBy||[]).includes(em), isMuted = (act.mutedBy||[]).includes(em), isEnded = Boolean(act.endedBy), pVer = isMemberVerified(partner.email), convRep = isItemReported("conversation", act.threadId), curDraft = getDraft("inbox:" + act.threadId);

      inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const p=resolvePartnerInfo(t,em),pa=getMemberAccount(p.email)||p,l=t.messages[t.messages.length-1],unr=isThreadUnread(t,em),dr=getDraft("inbox:"+t.threadId),on=isUserGenuinelyOnline(pa),who=l?(l.senderEmail===em?"You: ":""):"",lbl=dr?`<span class="thread-draft-tag">Draft:</span> ${escapeHtml(dr)}`:escapeHtml(who+(l?(l.voiceDataUrl?"🎤 Voice note":l.text):"No messages"));return`<button type="button" class="thread-card-clean${t.threadId===act.threadId?" is-active":""}" data-tid="${t.threadId}"><div class="intro-avatar-circle" style="background:${avatarBg(p.name)};">${escapeHtml(String(p.name).slice(0,2).toUpperCase())}${on?`<span class="avatar-online-dot"></span>`:""}</div><div style="flex:1;min-width:0;"><div style="font-weight:700;color:var(--text-dark);font-size:.95rem;">${escapeHtml(p.name)}${p.age?`, ${p.age}`:""}</div><div style="font-size:.74rem;color:var(--text-muted);">${escapeHtml(G.formatAuthorLocation(p))}</div><div class="thread-preview">${lbl}</div></div><span class="thread-unread-pill">${unr?"New":t.messages.length}</span></button>`}).join("")}</div>
      <div class="inbox-chat-box"><div class="chat-header"><div style="display:flex;align-items:center;gap:6px;"><button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr; Chats</button><div><strong style="font-family:Fraunces,serif;font-size:1.05rem;color:var(--plum-deep);">${escapeHtml(partner.name)}${partner.age?`, ${partner.age}`:""}</strong> ${getVerificationBadgeHtml(partner.email)}<div style="font-size:.74rem;color:var(--text-muted);">${escapeHtml(G.formatAuthorLocation(partner))}</div></div></div>
      <div class="chat-visible-actions">
        <button type="button" class="chat-act-pill" id="chatOpenProfBtn">Profile</button>
        ${!isEnded?`<button type="button" class="chat-act-pill" id="chatVoiceCallBtn">&#128222;</button><button type="button" class="chat-act-pill" id="chatVideoCallBtn">&#127909;</button>`:""}
        ${!pVer?`<button type="button" class="chat-act-pill" id="chatReqVerifBtn">Verify?</button>`:""}
        <button type="button" class="chat-act-pill" id="chatMuteBtn">${isMuted?"Unmute":"Mute"}</button>
        <button type="button" class="chat-act-pill" id="chatArchiveBtn">${isArch?"Restore":"Archive"}</button>
        ${!isEnded?`<button type="button" class="chat-act-pill is-danger" id="chatEndBtn">End</button>`:""}
        <button type="button" class="chat-act-pill" id="chatReportBtn" ${convRep?"disabled":""}>${convRep?"Reported":"Report"}</button>
        <button type="button" class="chat-act-pill is-danger" id="chatBlockBtn">Block</button>
      </div></div>
      <div class="chat-messages">${act.messages.map(m=>{const isMe=m.senderEmail===em;return`<div class="msg-bubble ${isMe?"is-me":"is-them"}"><span class="msg-dir-tag">${isMe?"You · Sent &#10003;&#10003;":`${escapeHtml(partner.name)} · Incoming`}</span>${m.replyTo?`<div class="msg-quote">Replying to: "${escapeHtml(m.replyTo.slice(0,55))}"</div>`:""}${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${m.voiceDataUrl?`<audio class="voice-player" controls src="${m.voiceDataUrl}"></audio>`:""}<div class="msg-meta"><span>${new Date(m.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</span><span style="display:flex;gap:8px;">${(isMe&&!isEnded)?`<button type="button" class="msg-reply-link" data-unsend="${m.id}" style="color:#a93226;">Unsend</button>`:""}${!isEnded?`<button type="button" class="msg-reply-link" data-qm="${m.id}">&#8617; Reply</button>`:""}</span></div></div>`}).join("")}</div>
      ${isEnded?`<div class="ended-banner"><span>Ended by ${escapeHtml(act.endedBy.name)}.</span>${!isArch?`<button type="button" class="btn-secondary" id="archiveEndedChatBtn" style="padding:4px 10px;font-size:.74rem;">Move to Archived</button>`:""}</div>`:`<form class="chat-composer" id="inboxChatForm">${act.messages.length<2?`<div class="icebreaker-row"><button type="button" class="icebreaker-chip" data-ice="Hey ${escapeHtml(partner.name)}! Free tonight?">Hey! Free tonight?</button><button type="button" class="icebreaker-chip" data-ice="Saw you're nearby — how's your evening?">Nearby — how's your evening?</button></div>`:""}${state.replyingToMessage?`<div class="replying-banner"><span>Replying to: "${escapeHtml(state.replyingToMessage.slice(0,45))}"</span><button type="button" class="clear-filters-btn" id="cancelQBtn">&times;</button></div>`:""}<p class="form-error" id="inboxChatError"></p><div style="display:flex;gap:8px;"><input id="chatTextInput" class="text-input" value="${escapeHtml(curDraft)}" placeholder="Type a message to ${escapeHtml(partner.name)}..."/><button type="submit" class="btn-primary" id="inboxSendBtn">Send</button></div><div class="voice-row"><button type="button" class="btn-secondary" id="recordVoiceBtn">${state.voiceRecorder&&state.voiceRecorder.state==="recording"?"&#9209; Stop":"&#127908; Voice Note (60s)"}</button><span id="voiceRecStatus" style="font-size:.74rem;color:var(--text-muted);"></span><div id="voiceSendControls" ${state.pendingVoiceDataUrl?"":"hidden"} style="display:flex;align-items:center;gap:6px;">${state.pendingVoiceDataUrl?`<audio controls src="${state.pendingVoiceDataUrl}" style="height:30px;width:165px;"></audio>`:""}<button type="button" class="btn-primary" id="sendVoiceBtn" style="padding:5px 12px;font-size:.76rem;">Send Voice</button><button type="button" class="btn-ghost" id="cancelVoiceBtn" style="padding:4px 10px;font-size:.74rem;">Discard</button></div></div></form>`}</div>`;
      const mb = inboxBox.querySelector(".chat-messages"); if (mb) mb.scrollTop = mb.scrollHeight;
      $("mobileChatBackBtn").addEventListener("click", () => { state.mobileChatOpen = false; renderDashboard(); });
      $("chatOpenProfBtn").addEventListener("click", () => openMemberProfileModal(pAcc));
      if ($("chatVoiceCallBtn")) $("chatVoiceCallBtn").addEventListener("click", () => initiatePrivateCall(act, partner, "voice"));
      if ($("chatVideoCallBtn")) $("chatVideoCallBtn").addEventListener("click", () => initiatePrivateCall(act, partner, "video"));
      if ($("chatReqVerifBtn")) $("chatReqVerifBtn").addEventListener("click", () => requestUserVerification(partner.email, partner.name));
      inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; markThreadRead(state.activeThreadId, em); state.replyingToMessage = null; state.pendingVoiceDataUrl = null; stopVoiceTimer(); renderDashboard(); }));
      inboxBox.querySelectorAll("[data-qm]").forEach(b => b.addEventListener("click", () => { const m = act.messages.find(x => x.id === b.getAttribute("data-qm")); state.replyingToMessage = m ? (m.text || "[Voice note]") : null; renderDashboard(); }));
      inboxBox.querySelectorAll("[data-unsend]").forEach(b => b.addEventListener("click", () => openConfirmModal("Unsend Message?", "Remove this message?", () => { act.messages = act.messages.filter(x => x.id !== b.getAttribute("data-unsend")); safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast("Unsent."); }, "Unsend")));
      inboxBox.querySelectorAll("[data-ice]").forEach(b => b.addEventListener("click", () => { $("chatTextInput").value = b.getAttribute("data-ice"); setDraft("inbox:" + act.threadId, $("chatTextInput").value); $("chatTextInput").focus(); }));
      if ($("cancelQBtn")) $("cancelQBtn").addEventListener("click", () => { state.replyingToMessage = null; renderDashboard(); });
      $("chatMuteBtn").addEventListener("click", () => { const s = new Set(act.mutedBy||[]); s.has(em)?s.delete(em):s.add(em); act.mutedBy = [...s]; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast(s.has(em)?"Muted.":"Unmuted."); });
      $("chatArchiveBtn").addEventListener("click", () => toggleArchiveThread(act.threadId));
      if ($("archiveEndedChatBtn")) $("archiveEndedChatBtn").addEventListener("click", () => toggleArchiveThread(act.threadId));
      if ($("chatEndBtn")) $("chatEndBtn").addEventListener("click", () => openConfirmModal("End Conversation?", `Lock this chat with ${partner.name}?`, () => { act.endedBy = { email:em, name:state.user.name, at:Date.now() }; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast("Ended."); }, "End Chat"));
      if (!convRep) $("chatReportBtn").addEventListener("click", () => openReportModal("conversation", act.threadId, `Chat with ${partner.name}`));
      $("chatBlockBtn").addEventListener("click", () => openConfirmModal(`Block ${partner.name}?`, "Stops all contact.", () => blockMember(partner.email, partner.name), "Block"));
      if (!isEnded) {
        $("chatTextInput").addEventListener("input", () => setDraft("inbox:" + act.threadId, $("chatTextInput").value));
        $("recordVoiceBtn").addEventListener("click", toggleVoiceRecording);
        if ($("sendVoiceBtn")) $("sendVoiceBtn").addEventListener("click", () => { const res = sendPrivateMessage({ recipientEmail:partner.email, recipientProfile:partner, text:$("chatTextInput").value.trim(), voiceDataUrl:state.pendingVoiceDataUrl, replyTo:state.replyingToMessage }); if (!res.ok) { showToast(res.error); return; } state.pendingVoiceDataUrl = null; state.replyingToMessage = null; renderDashboard(); showToast("Voice note sent."); });
        if ($("cancelVoiceBtn")) $("cancelVoiceBtn").addEventListener("click", () => { state.pendingVoiceDataUrl = null; renderDashboard(); });
        $("inboxChatForm").addEventListener("submit", e => { e.preventDefault(); if (state.isSendingMessage) return; const res = sendPrivateMessage({ recipientEmail:partner.email, recipientProfile:partner, text:$("chatTextInput").value.trim(), replyTo:state.replyingToMessage }); if (!res.ok) { $("inboxChatError").textContent = res.error; $("inboxChatError").classList.add("is-visible"); return; } state.replyingToMessage = null; renderDashboard(); });
      }
    }

    const prBox = $("photoRequestsContainer");
    if (!pendingReqs.length) prBox.innerHTML = "";
    else {
      prBox.innerHTML = `<div class="settings-card"><h3>Pending Media Requests (${pendingReqs.length})</h3>${pendingReqs.map(r => `<div class="dash-item" style="margin-bottom:8px;"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(r.requesterName)} wants to view your ${r.type==="profile"?"Profile Pic":r.type==="video"?"Video":"Photos"}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-pr-prof="${escapeHtml(r.requesterEmail)}">View Profile</button><button type="button" class="btn-primary" data-apr="${r.id}">Approve</button><button type="button" class="btn-ghost" data-dec="${r.id}">Decline</button></div></div>`).join("")}</div>`;
      prBox.querySelectorAll("[data-pr-prof]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMemberAccount(b.getAttribute("data-pr-prof")) || { authorEmail:b.getAttribute("data-pr-prof"), name:b.getAttribute("data-pr-prof").split("@")[0] })));
      prBox.querySelectorAll("[data-apr]").forEach(b => b.addEventListener("click", () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-apr")); if (!req) return; req.status = "approved"; safeStorage.set(KEYS.photoRequests, state.photoRequests); state.notificationsByUser[em] = (state.notificationsByUser[em]||[]).filter(n => n.reqId !== req.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); addNotification(req.requesterEmail, { type:"photo_ok", category:"reqs", text:`${state.user.name} approved your ${req.type==="profile"?"Profile Pic":req.type==="video"?"Video":"Photos"} request!`, targetTab:"media" }); renderDashboard(); showToast("Approved."); }));
      prBox.querySelectorAll("[data-dec]").forEach(b => b.addEventListener("click", () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-dec")); if (!req) return; req.status = "declined"; safeStorage.set(KEYS.photoRequests, state.photoRequests); state.notificationsByUser[em] = (state.notificationsByUser[em]||[]).filter(n => n.reqId !== req.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderDashboard(); showToast("Declined."); }));
    }

    $("notificationsList").innerHTML = !notifs.length ? `<div class="section-empty-box"><p>No notifications yet.</p></div>` : "";
    notifs.forEach(n => { const r = document.createElement("div"); r.className = `dash-item${n.unread?" is-unread":""}`; const isW = n.type==="wave"&&n.waveId; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(n.text)}</div><div class="dash-item-meta">${formatRelativeTime(n.createdAt)}</div></div><div class="dash-item-actions">${isW?`<button type="button" class="btn-primary" data-nwb>Wave Back &#128075;</button><button type="button" class="btn-ghost" data-nwi>Ignore</button>`:""}<button type="button" class="btn-secondary" data-op>Open</button><button type="button" class="btn-ghost" data-del>&times;</button></div>`; if (isW) { r.querySelector("[data-nwb]").addEventListener("click", () => waveBackTo(n.waveId)); r.querySelector("[data-nwi]").addEventListener("click", () => ignoreWave(n.waveId)); } r.querySelector("[data-op]").addEventListener("click", () => { n.unread = false; safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); updateBottomNavBadges(); if (n.targetTab==="wave") { state.meetTab="wave"; navigateTo("meet"); return; } if (n.threadId) { state.activeThreadId = n.threadId; state.mobileChatOpen = true; } state.dashMobileMenu = false; switchDashTab(n.targetTab==="likes"?"likesfavs":(n.targetTab||"inbox")); renderDashboard(); }); r.querySelector("[data-del]").addEventListener("click", () => { state.notificationsByUser[em] = (state.notificationsByUser[em]||[]).filter(x => x.id !== n.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); }); $("notificationsList").appendChild(r); });

    $("myIntrosList").innerHTML = !myI.length ? `<div class="section-empty-box"><p>No introduction published yet.</p></div>` : "";
    myI.forEach(mi => { const isExp = Boolean(mi.expiresAt&&Date.now()>mi.expiresAt), isPaused = mi.paused||state.user.pausedAll, r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(mi.text)}</div><div class="dash-item-meta">${isExp?"Expired":(isPaused?"Paused":"Live")} · ${formatRelativeTime(mi.publishedAt)}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-ed>${isExp?"Refresh":"Edit"}</button><button type="button" class="btn-secondary" data-p>${isPaused?"Resume":"Pause"}</button><button type="button" class="btn-danger-soft" data-d>Delete</button></div>`; r.querySelector("[data-ed]").addEventListener("click", () => { state.meetTab="intros"; navigateTo("meet"); startEditingExistingStory(); }); r.querySelector("[data-p]").addEventListener("click", () => { mi.paused=!isPaused; state.user.pausedAll=mi.paused; saveUserUpdate(); safeStorage.set(KEYS.customIntros, state.customIntros); renderDashboard(); }); r.querySelector("[data-d]").addEventListener("click", () => { state.customIntros = state.customIntros.filter(x => x.id !== mi.id); safeStorage.set(KEYS.customIntros, state.customIntros); renderDashboard(); showToast("Deleted."); }); $("myIntrosList").appendChild(r); });

    $("likesReceivedList").innerHTML = !likesRec.length ? `<div class="section-empty-box"><p>No likes received yet.</p></div>` : "";
    likesRec.forEach(l => { const acc = getMemberAccount(l.memberKey) || l, r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(acc.name)}, ${acc.age}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(acc))} · Liked you</div></div><button type="button" class="btn-secondary">View Profile</button>`; r.querySelector("button").addEventListener("click", () => openMemberProfileModal(acc)); $("likesReceivedList").appendChild(r); });
    const allI = getAllIntros(true);
    $("likesSentList").innerHTML = !myLikesSent.length ? `<div class="section-empty-box"><p>None yet.</p></div>` : "";
    myLikesSent.forEach(k => { const m = allI.find(x => resolveIntroEmail(x)===k||x.id===k) || getMemberAccount(k); if (!m) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.name)}, ${m.age||""}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(m))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-ul>Unlike</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(m)); r.querySelector("[data-ul]").addEventListener("click", () => { toggleMemberLike(m); renderDashboard(); }); $("likesSentList").appendChild(r); });
    $("favouritesList").innerHTML = !favs.length ? `<div class="section-empty-box"><p>No favourites saved.</p></div>` : "";
    favs.forEach(k => { const m = allI.find(x => resolveIntroEmail(x)===k) || getMemberAccount(k); if (!m) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.name)}, ${m.age||""}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(m))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-rm>Remove</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(m)); r.querySelector("[data-rm]").addEventListener("click", () => toggleFavourite(m)); $("favouritesList").appendChild(r); });

    $("galleryProfilePreview").innerHTML = state.user.profilePhoto ? `<img src="${state.user.profilePhoto}"/>` : initials;
    $("removeProfPicBtn").hidden = !state.user.profilePhoto; $("profPicVisibilitySelect").value = (state.user.profilePicVisibility==="nearby"||state.user.profilePicVisibility==="members") ? "nearby" : "request";
    const gSlots = $("gallerySlotsContainer"); gSlots.innerHTML = ""; $("galleryCountLabel").textContent = `${galPhotos.length} / 3 uploaded`;
    [0,1,2].forEach(idx => {
      const src = (state.user.galleryPhotos||["","",""])[idx] || "", card = document.createElement("div"); card.className = "vault-card";
      card.innerHTML = `<strong>Photo ${idx+1}</strong>${src?`<img src="${src}" class="vault-thumb"/>`:`<div class="vault-thumb" style="display:grid;place-items:center;color:var(--text-muted);font-size:.8rem;">Empty slot</div>`}<label class="btn-secondary" style="text-align:center;cursor:pointer;">${src?"Replace":"Upload Photo"}<input type="file" accept="image/*" data-gslot="${idx}" hidden/></label>${src?`<button type="button" class="btn-danger-soft" data-gdel="${idx}">Delete</button>`:""}`;
      card.querySelector(`[data-gslot="${idx}"]`).addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; requireAdultConsent(async () => { const data = await compressImageDataUrl(f), next = [...(state.user.galleryPhotos||["","",""])]; next[idx] = data; state.user.galleryPhotos = next; saveUserUpdate(); renderDashboard(); showToast(`Photo ${idx+1} saved.`); }); });
      if (card.querySelector(`[data-gdel="${idx}"]`)) card.querySelector(`[data-gdel="${idx}"]`).addEventListener("click", () => { const next = [...(state.user.galleryPhotos||["","",""])]; next[idx] = ""; state.user.galleryPhotos = next; saveUserUpdate(); renderDashboard(); showToast("Deleted."); });
      gSlots.appendChild(card);
    });

    const pvb = $("myPrivateVideoBox");
    pvb.innerHTML = `${state.user.privateVideo ? `<video src="${state.user.privateVideo}" controls style="width:100%;max-height:180px;border-radius:10px;background:#000;margin-bottom:8px;"></video>` : `<p class="field-hint" style="margin-bottom:8px;">No private video uploaded yet (max 3 MB).</p>`}<div style="display:flex;gap:8px;flex-wrap:wrap;"><label class="btn-secondary" style="cursor:pointer;">${state.user.privateVideo?"Replace Video":"Upload Video"}<input type="file" accept="video/*" id="privVidInput" hidden/></label>${state.user.privateVideo?`<button type="button" class="btn-danger-soft" id="privVidRemoveBtn">Delete Video</button>`:""}</div>`;
    $("privVidInput").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; if (f.size > 3.2 * 1024 * 1024) { showToast("Please pick a short video under 3 MB."); return; } requireAdultConsent(() => { const r = new FileReader(); r.onload = () => { state.user.privateVideo = r.result; if (!saveUserUpdate()) { state.user.privateVideo = ""; showToast("Storage full — try a shorter video."); return; } renderDashboard(); showToast("Private video saved."); }; r.readAsDataURL(f); }); });
    if ($("privVidRemoveBtn")) $("privVidRemoveBtn").addEventListener("click", () => { state.user.privateVideo = ""; saveUserUpdate(); renderDashboard(); showToast("Video deleted."); });

    const approved = state.photoRequests.filter(r => r.ownerEmail === em && r.status === "approved");
    $("revokeAllPhotosBtn").hidden = approved.length === 0;
    $("approvedViewersList").innerHTML = !approved.length ? `<p class="field-hint">No members approved.</p>` : approved.map(r => `<div class="dash-item" style="margin-bottom:8px;"><span><strong>${escapeHtml(r.requesterName)}</strong> · ${r.type==="profile"?"Profile Pic":r.type==="video"?"Video":"Photos"}</span><button type="button" class="btn-danger-soft" data-rev="${r.id}">Revoke</button></div>`).join("");
    $("approvedViewersList").querySelectorAll("[data-rev]").forEach(b => b.addEventListener("click", () => { state.photoRequests = state.photoRequests.filter(x => x.id !== b.getAttribute("data-rev")); safeStorage.set(KEYS.photoRequests, state.photoRequests); renderDashboard(); showToast("Revoked."); }));

    const sharedWithMe = state.photoRequests.filter(r => r.requesterEmail === em && r.status === "approved");
    $("sharedWithMeList").innerHTML = !sharedWithMe.length ? `<p class="field-hint">No approved media shared with you yet.</p>` : "";
    sharedWithMe.forEach(r => {
      const owner = getMemberAccount(r.ownerEmail) || { name:r.ownerName || r.ownerEmail.split("@")[0] }, item = document.createElement("div"); item.className = "dash-item"; item.style.marginBottom = "8px";
      item.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(owner.name)}</strong> · ${r.type==="profile"?"Profile Pic":r.type==="video"?"Video":"Photos"}</div><button type="button" class="btn-primary" style="padding:6px 12px;">View</button>`;
      item.querySelector("button").addEventListener("click", () => openMemberProfileModal({ ...owner, authorEmail:r.ownerEmail }));
      $("sharedWithMeList").appendChild(item);
    });

    const np = state.user.notifPrefs || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    $("prefNotifMsg").checked = np.msg!==false; $("prefNotifLikes").checked = np.likes!==false; $("prefNotifReqs").checked = np.reqs!==false; $("prefNotifCalls").checked = np.calls!==false; if ($("prefNotifWaves")) $("prefNotifWaves").checked = np.waves!==false;
    $("verificationStatusBox").innerHTML = state.user.verified ? `<span class="verified-pill">Verified Member</span>` : `<span class="unverified-pill">Unverified</span>`;
    $("verificationForm").hidden = Boolean(state.user.verified);
    $("profName").value = state.user.name || ""; $("profAge").value = state.user.age || 25; $("profGender").value = G.normalizeGender(state.user.gender); $("profCounty").value = "Nairobi"; $("profArea").value = state.user.area || "";
    const priv = state.user.privacy || { showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false };
    $("togglePauseAllDiscovery").checked = Boolean(state.user.pausedAll); $("toggleShowOnline").checked = priv.showOnlineStatus!==false; $("toggleShowLastSeen").checked = priv.showLastSeen!==false; $("toggleAllowNearby").checked = priv.allowNearbyDiscovery!==false; $("toggleHideNearby").checked = Boolean(priv.hideFromNearby); $("toggleAdultMedia").checked = Boolean(state.user.adultMediaConfirmed); if ($("toggleAllowWaves")) $("toggleAllowWaves").checked = state.user.allowWaves!==false; $("whoCanInitiateSelect").value = state.user.whoCanInitiate || "anyone";
    const bArr = [...bl]; $("blockedMembersContainer").innerHTML = !bArr.length ? `<div class="field-hint">No blocked members.</div>` : bArr.map(k => `<div class="dash-item"><span>Blocked: <strong>${escapeHtml((getMemberAccount(k)?.name)||"Member")}</strong></span><button type="button" class="btn-secondary" data-unbl="${escapeHtml(k)}">Unblock</button></div>`).join("");
    $("blockedMembersContainer").querySelectorAll("[data-unbl]").forEach(b => b.addEventListener("click", () => unblockMember(b.getAttribute("data-unbl"))));
    $("techIssuesHistory").innerHTML = state.techIssues.filter(t => t.reporterEmail === em).map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.issueType)}</div><div class="dash-item-meta">${escapeHtml(t.description||"")}</div></div><span class="presence-pill">Submitted</span></div>`).join("");
  }

  function saveUserUpdate() { safeStorage.setSession(KEYS.user, state.user); if (localStorage.getItem(KEYS.remember) !== "0") safeStorage.set(KEYS.user, state.user); state.accounts = state.accounts.map(x => x.email === state.user.email ? { ...x, ...state.user, password:x.password } : x); return safeStorage.set(KEYS.accounts, state.accounts); }
  $("revokeAllPhotosBtn").addEventListener("click", () => { if (!state.user) return; state.photoRequests = state.photoRequests.filter(r => r.ownerEmail !== state.user.email.toLowerCase()); safeStorage.set(KEYS.photoRequests, state.photoRequests); renderDashboard(); showToast("Revoked all."); });
  $("profPicInput").addEventListener("change", e => { const f = e.target.files[0]; if (!f || !state.user) return; requireAdultConsent(async () => { state.user.profilePhoto = await compressImageDataUrl(f); saveUserUpdate(); renderDashboard(); renderNearbyResults(); showToast("Profile photo updated."); }); });
  $("removeProfPicBtn").addEventListener("click", () => { if (!state.user) return; state.user.profilePhoto = ""; $("profPicInput").value = ""; saveUserUpdate(); renderDashboard(); renderNearbyResults(); showToast("Removed."); });
  $("profPicVisibilitySelect").addEventListener("change", () => { if (!state.user) return; state.user.profilePicVisibility = $("profPicVisibilitySelect").value; saveUserUpdate(); renderNearbyResults(); showToast("Visibility updated."); });

  $("verifSelfie").addEventListener("change", async () => { const f = $("verifSelfie").files[0]; if (!f) return; state.verifSelfieData = await compressImageDataUrl(f); $("verifSelfiePreview").src = state.verifSelfieData; $("verifSelfiePreview").hidden = false; $("verifSelfieRemove").hidden = false; });
  $("verifSelfieRemove").addEventListener("click", () => { state.verifSelfieData = ""; $("verifSelfie").value = ""; $("verifSelfiePreview").hidden = true; $("verifSelfieRemove").hidden = true; });
  $("verifDoc").addEventListener("change", async () => { const f = $("verifDoc").files[0]; if (!f) return; state.verifDocData = await compressImageDataUrl(f); $("verifDocPreview").src = state.verifDocData; $("verifDocPreview").hidden = false; $("verifDocRemove").hidden = false; });
  $("verifDocRemove").addEventListener("click", () => { state.verifDocData = ""; $("verifDoc").value = ""; $("verifDocPreview").hidden = true; $("verifDocRemove").hidden = true; });
  $("verificationForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; const phone = $("verifPhone").value.trim(); if (!phone || (!state.verifSelfieData && !state.verifDocData)) { showToast("Enter phone number and take a live selfie or upload a photo."); return; } state.user.verified = true; state.user.verifPhone = phone; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail===state.user.email?{...x,verified:true}:x); safeStorage.set(KEYS.customIntros, state.customIntros); e.target.reset(); state.verifSelfieData = ""; state.verifDocData = ""; $("verifSelfiePreview").hidden = true; $("verifSelfieRemove").hidden = true; $("verifDocPreview").hidden = true; $("verifDocRemove").hidden = true; renderSections(); renderNearbyResults(); renderMingle(); renderDashboard(); showToast("Selfie Verification complete!"); });

  $("detectProfileAreaBtn").addEventListener("click", () => { if (!navigator.geolocation) { showToast("Location unavailable."); return; } navigator.geolocation.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); state.user.discoveryCoords = { lat:pos.coords.latitude, lng:pos.coords.longitude }; if (rev.area) { $("profArea").value = rev.area; state.user.area = rev.area; } saveUserUpdate(); showToast(`Detected area: ${rev.area || "Nairobi"}`); }, () => showToast("Allow location access in browser settings.")); });
  $("markAllNotifsReadBtn").addEventListener("click", () => { if (!state.user) return; state.notificationsByUser[state.user.email] = (state.notificationsByUser[state.user.email]||[]).map(n => ({ ...n, unread:false })); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); });
  $("clearReadNotifsBtn").addEventListener("click", () => { if (!state.user) return; state.notificationsByUser[state.user.email] = (state.notificationsByUser[state.user.email]||[]).filter(n => n.unread); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderDashboard(); });
  ["prefNotifMsg","prefNotifLikes","prefNotifReqs","prefNotifCalls","prefNotifWaves"].forEach(id => { if ($(id)) $(id).addEventListener("change", () => { if (!state.user) return; state.user.notifPrefs = { msg:$("prefNotifMsg").checked, likes:$("prefNotifLikes").checked, reqs:$("prefNotifReqs").checked, calls:$("prefNotifCalls").checked, waves:$("prefNotifWaves").checked }; saveUserUpdate(); showToast("Saved."); }); });
  $("editProfileForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; const n = $("profName").value.trim(), a = parseInt($("profAge").value, 10), g = G.normalizeGender($("profGender").value), ar = $("profArea").value.trim(); if (!n || isNaN(a) || a < 18) return; state.user = { ...state.user, name:n, age:a, gender:g, county:"Nairobi", area:ar }; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail===state.user.email?{...x,name:n,age:a,gender:g,county:"Nairobi",area:ar}:x); safeStorage.set(KEYS.customIntros, state.customIntros); syncDefaultCounties(); renderHeaderAuth(); renderDashboard(); showToast("Profile updated!"); });
  $("changePwForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; const nw = $("newPwInput").value; state.accounts = state.accounts.map(a => a.email===state.user.email?{...a,password:nw}:a); safeStorage.set(KEYS.accounts, state.accounts); e.target.reset(); showToast("Password updated."); });
  function savePrivacy() { if (!state.user) return; const pausedAll = $("togglePauseAllDiscovery").checked, p = { showOnlineStatus:$("toggleShowOnline").checked, showLastSeen:$("toggleShowLastSeen").checked, allowNearbyDiscovery:$("toggleAllowNearby").checked, hideFromNearby:$("toggleHideNearby").checked }, am = $("toggleAdultMedia").checked, wci = $("whoCanInitiateSelect").value, aw = $("toggleAllowWaves")?$("toggleAllowWaves").checked:true; state.user = { ...state.user, pausedAll, allowWaves:aw, whoCanInitiate:wci, privacy:p, adultMediaConfirmed:am }; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail===state.user.email?{...x,paused:pausedAll,allowWaves:aw,privacy:p}:x); safeStorage.set(KEYS.customIntros, state.customIntros); renderSections(); renderNearbyResults(); showToast("Privacy saved."); }
  ["togglePauseAllDiscovery","toggleShowOnline","toggleShowLastSeen","toggleAllowNearby","toggleHideNearby","toggleAdultMedia","toggleAllowWaves","whoCanInitiateSelect"].forEach(id => { if ($(id)) $(id).addEventListener("change", savePrivacy); });
  $("techIssueForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; state.techIssues.unshift({ id:"tech_"+Date.now(), reporterEmail:state.user.email, issueType:$("techIssueType").value, description:$("techIssueDesc").value.trim() }); safeStorage.set(KEYS.techIssues, state.techIssues); $("techIssueDesc").value = ""; renderDashboard(); showToast("Submitted."); });

  $("takeBreakBtn").addEventListener("click", () => { if (!state.user) return; openConfirmModal("Take a Break?", "Everything about you will be hidden and communication paused until you resume.", () => { state.user.onBreak = true; state.user.pausedAll = true; state.user.isOnline = false; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail===state.user.email?{...x,paused:true,isOnline:false}:x); safeStorage.set(KEYS.customIntros, state.customIntros); performSignOut(); showToast("You are now taking a break."); }, "Take a Break"); });
  $("resumeFromBreakBtn").addEventListener("click", () => { if (!state.user) return; state.user.onBreak = false; state.user.pausedAll = false; state.user.isOnline = true; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail===state.user.email?{...x,paused:false,isOnline:true}:x); safeStorage.set(KEYS.customIntros, state.customIntros); $("breakResumeModal").classList.remove("is-open"); navigateTo("dashboard"); showToast("Welcome back! Profile resumed."); });
  $("stayOnBreakBtn").addEventListener("click", () => { $("breakResumeModal").classList.remove("is-open"); performSignOut(); });
  $("deleteAccountBtn").addEventListener("click", () => { if (!state.user) return; openConfirmModal("Delete Your Account?", "Removes your local profile and anonymizes your chats.", () => { const em = state.user.email.toLowerCase(); state.accounts = state.accounts.filter(a => a.email !== em); safeStorage.set(KEYS.accounts, state.accounts); state.customIntros = state.customIntros.filter(i => i.authorEmail !== em); safeStorage.set(KEYS.customIntros, state.customIntros); performSignOut(); showToast("Account deleted."); }, "Delete Account"); });

  /* AUTH MODALS */
  const closeSignInModal = () => $("signInModal").classList.remove("is-open"), closeRegisterModal = () => $("registerModal").classList.remove("is-open"), closeResetPwModal = () => $("resetPwModal").classList.remove("is-open");
  function openSignInModal(ctx = "") { closeRegisterModal(); closeResetPwModal(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; $("signInHelpBox").hidden = true; $("signInContextNote").textContent = ctx || "Sign in with your existing account."; $("signInModal").classList.add("is-open"); }
  function openRegisterModal(ctx = "") { closeSignInModal(); closeResetPwModal(); $("regStep1").hidden = false; $("regStep2").hidden = true; $("regStep1Error").classList.remove("is-visible"); $("registerError").classList.remove("is-visible"); $("regHelpBox").hidden = true; $("registerContextNote").textContent = ctx || "Nairobi · No photo required · 18+ only."; $("registerModal").classList.add("is-open"); }
  function openResetPwModal() { closeSignInModal(); closeRegisterModal(); $("resetPwError").classList.remove("is-visible"); $("resetPwModal").classList.add("is-open"); }
  $("closeSignInModal").addEventListener("click", closeSignInModal); $("signInModal").addEventListener("click", e => { if (e.target === $("signInModal")) closeSignInModal(); });
  $("closeRegisterModal").addEventListener("click", closeRegisterModal); $("registerModal").addEventListener("click", e => { if (e.target === $("registerModal")) closeRegisterModal(); });
  $("closeResetPwModal").addEventListener("click", closeResetPwModal); $("resetPwModal").addEventListener("click", e => { if (e.target === $("resetPwModal")) closeResetPwModal(); });
  $("closeRecoveryModal").addEventListener("click", () => $("recoverySetPwModal").classList.remove("is-open"));
  $("openRegisterFromSignIn").addEventListener("click", () => openRegisterModal("Create a new Nia Connect account (18+ only)."));
  $("goToCreateFromNotFound").addEventListener("click", () => { const em = $("loginEmail").value.trim(); openRegisterModal("Create a new Nia Connect account."); if (em) $("regEmail").value = em; });
  $("openSignInFromRegister").addEventListener("click", () => openSignInModal("Sign in with your existing account."));
  $("forgotPwLink").addEventListener("click", openResetPwModal); $("backToSignInFromReset").addEventListener("click", () => openSignInModal("Sign in with your password."));
  $("signInNeedHelpBtn").addEventListener("click", () => { $("signInHelpBox").hidden = !$("signInHelpBox").hidden; }); $("regNeedHelpBtn").addEventListener("click", () => { $("regHelpBox").hidden = !$("regHelpBox").hidden; });
  $("signInContactHelpBtn").addEventListener("click", () => { closeSignInModal(); navigateTo("info","contact"); }); $("regContactHelpBtn").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","contact"); });
  $("loginTermsLink").addEventListener("click", () => { closeSignInModal(); navigateTo("info","terms"); }); $("loginPrivacyLink").addEventListener("click", () => { closeSignInModal(); navigateTo("info","safety"); });
  $("regTermsLink").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","terms"); }); $("regPrivacyLink").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","safety"); });
  $("regNextStepBtn").addEventListener("click", () => { const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value; if (!n || isNaN(a) || a < 18 || !g) { $("regStep1Error").textContent = "Enter nickname, age 18+, and gender."; $("regStep1Error").classList.add("is-visible"); return; } $("regStep1Error").classList.remove("is-visible"); $("regStep1").hidden = true; $("regStep2").hidden = false; $("regEmail").focus(); });
  $("regBackStepBtn").addEventListener("click", () => { $("regStep2").hidden = true; $("regStep1").hidden = false; });

  function performSignOut() { if (state.user && !state.user.onBreak) updatePresence(false); state.user = null; state.activeReplyId = null; state.isEditingMyIntro = false; state.mobileChatOpen = false; safeStorage.removeSession(KEYS.user); safeStorage.remove(KEYS.user); if (state.currentPage === "dashboard") navigateTo("meet"); renderHeaderAuth(); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); updateBottomNavBadges(); showToast("Signed out."); }
  function completeAuth(u, remember = true) {
    const m = G.migrateRecord(u).record; if (typeof m.allowWaves !== "boolean") m.allowWaves = true;
    state.user = m; localStorage.setItem(KEYS.remember, remember ? "1" : "0"); sessionStorage.setItem("nia_tab_active", "1"); safeStorage.setSession(KEYS.user, m); if (remember) safeStorage.set(KEYS.user, m); else safeStorage.remove(KEYS.user);
    closeSignInModal(); closeRegisterModal(); closeResetPwModal();
    if (m.onBreak) { $("breakResumeModal").classList.add("is-open"); return; }
    m.isOnline = true; m.lastSeenAt = Date.now(); updatePresence(true); renderHeaderAuth(); renderMoodArea(); syncDefaultCounties();
    const pending = state.pendingAction; state.pendingAction = null;
    if (!pending || pending.type === "open_dashboard") { state.activeDashTab = "inbox"; state.dashMobileMenu = true; state.mobileChatOpen = false; navigateTo("dashboard"); showToast(`Welcome, ${m.name}!`); return; }
    if (pending.type === "open_mingle") { navigateTo("mingle"); showToast(`Welcome, ${m.name}!`); return; }
    if (state.currentPage !== "meet") navigateTo("meet");
    if (pending.type === "open_nearby_profile") { switchMeetTab("nearby"); const t = getAllNearbyMembers().find(x => x.email === pending.memberEmail); if (t) setTimeout(() => openMemberProfileModal(t), 120); }
    else if (pending.type === "open_wave") switchMeetTab("wave");
    else if (pending.type === "like") { toggleMemberLike({ id:pending.introId, authorEmail:pending.targetEmail, name:pending.targetName }); renderSections(); renderNearbyResults(); }
    else if (pending.type === "favourite") { toggleFavourite({ id:pending.introId, authorEmail:pending.memberKey, name:pending.targetName }); }
    else if (pending.type === "reply") { const el = getAllIntros().find(x => x.id === pending.introId); if (el) handleReplyClick(el); }
    else if (pending.type === "publish_template") publishSelectedIntroduction(pending.payload);
  }
  $("signInForm").addEventListener("submit", e => { e.preventDefault(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; if (!$("loginTermsCheck").checked) { $("loginError").textContent = "Agree to Terms & Privacy Policy."; $("loginError").classList.add("is-visible"); return; } state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); const em = $("loginEmail").value.trim().toLowerCase(), pw = $("loginPassword").value, acc = state.accounts.find(a => a.email === em); if (!acc) { $("signInNotFoundBox").hidden = false; return; } if (acc.password !== pw) { $("loginError").textContent = "Incorrect password."; $("loginError").classList.add("is-visible"); return; } const { password:_, ...safe } = acc; completeAuth(safe, $("loginRememberCheck").checked); });
  $("registerForm").addEventListener("submit", e => { e.preventDefault(); const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value, ar = $("regArea").value.trim(), em = $("regEmail").value.trim().toLowerCase(), pw = $("regPassword").value; if (!em || pw.length < 6 || !$("regAgree18Check").checked) { $("registerError").textContent = "Enter email, password (6+ chars), and agree to Terms & Privacy."; $("registerError").classList.add("is-visible"); return; } state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); if (state.accounts.some(x => x.email === em)) { $("registerError").textContent = "Email already exists. Sign In instead."; $("registerError").classList.add("is-visible"); return; } const u = { name:n, age:a, gender:G.normalizeGender(g), county:"Nairobi", area:ar, email:em, password:pw, verified:false, onBreak:false, allowWaves:true, pausedAll:false, whoCanInitiate:"anyone", notifPrefs:{ msg:true, likes:true, reqs:true, calls:true, waves:true }, profilePhoto:"", profilePicVisibility:"request", galleryPhotos:["","",""], privateVideo:"", isOnline:true, lastSeenAt:Date.now(), adultMediaConfirmed:false, privacy:{ showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false } }; state.accounts.push(u); safeStorage.set(KEYS.accounts, state.accounts); const { password:_, ...safe } = u; completeAuth(safe, $("regRememberCheck").checked); });
  $("resetPwForm").addEventListener("submit", e => { e.preventDefault(); const em = $("resetEmail").value.trim().toLowerCase(); state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); const acc = state.accounts.find(a => a.email === em); if (!acc) { $("resetPwError").textContent = "No account found with that email."; $("resetPwError").classList.add("is-visible"); return; } closeResetPwModal(); openSignInModal("Demo password reset: update your password in Settings after signing in."); });

  function openReportModal(targetType, targetId, lbl, def = "") { state.reportTarget = { targetType, targetId, displayLabel:lbl }; $("reportModalTitle").textContent = "Report"; $("reportTargetText").textContent = `Reporting ${lbl}. Confidential review by Nia Connect.`; if (def) $("reportReason").value = def; $("reportExplanation").value = ""; $("reportModal").classList.add("is-open"); }
  const closeReport = () => { $("reportModal").classList.remove("is-open"); state.reportTarget = null; };
  $("closeReportModal").addEventListener("click", closeReport); $("reportModal").addEventListener("click", e => { if (e.target === $("reportModal")) closeReport(); });
  $("reportForm").addEventListener("submit", e => { e.preventDefault(); if (!state.reportTarget) return; const ref = "REP-" + Math.random().toString(36).slice(2,7).toUpperCase(); state.moderationReports.unshift({ id:ref, ...state.reportTarget, reason:$("reportReason").value, explanation:$("reportExplanation").value.trim(), reporterEmail:state.user?state.user.email:"visitor", createdAt:new Date().toISOString() }); safeStorage.set(KEYS.reports, state.moderationReports); closeReport(); renderSections(); renderNearbyResults(); renderMingle(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`Report submitted (${ref}).`); });

  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeAllMenus(); closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeReport(); closeConfirm(); } });

  populateLocationsUI(); renderMoodArea();
  if (state.user && state.user.onBreak) $("breakResumeModal").classList.add("is-open");
  if (location.hash.startsWith("#mingle=")) { state.activeMingleId = location.hash.replace("#mingle=",""); state.currentPage = "mingle"; }
  else if (location.hash === "#mingle") state.currentPage = "mingle";
  else if (["#intros","#nearby","#wave"].includes(location.hash)) { state.currentPage = "meet"; state.meetTab = location.hash.slice(1); }
  else if (location.hash === "#dashboard" && state.user) state.currentPage = "dashboard";
  navigateTo(state.currentPage, null, true); pushAppHistory(true); setInterval(checkIncomingCalls, 2500);
})();


