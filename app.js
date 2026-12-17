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
  const escapeHtml = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const localNowIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  let toastT = null;
  function showToast(m) { $("toast").textContent = m; $("toast").classList.add("is-visible"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("is-visible"), 3600); }
  function formatRelativeTime(ts) { if (!ts) return "Recently"; const m = Math.floor(Math.max(0, Date.now() - ts) / 6e4); if (m < 2) return "Just now"; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : (Math.floor(h / 24) === 1 ? "Yesterday" : `${Math.floor(h / 24)}d ago`); }
  function shareSiteOrLink(title, text, url) { if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; } navigator.clipboard?.writeText(url).catch(() => {}); showToast("Copied — ready to share!"); }
  function playRingBeep() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ctx = new AC(), osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = "sine"; osc.frequency.setValueAtTime(520, ctx.currentTime); osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14); gain.gain.setValueAtTime(0.06, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.36); } catch {} }

  /* PWA INSTALL */
  let deferredInstallPrompt = null;
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstallPrompt = e; });
  async function handleInstallAppClick() {
    closeAllMenus();
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const res = await deferredInstallPrompt.userChoice.catch(() => ({ outcome:"dismissed" }));
      if (res.outcome === "accepted") showToast("Nia Connect installed on your home screen!");
      deferredInstallPrompt = null; return;
    }
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    showToast(isIos ? "iPhone: Tap Share in Safari, then 'Add to Home Screen'." : "Android/Chrome: Host on HTTPS and tap browser menu ⋮ → 'Install app' or 'Add to Home screen'.");
  }
  $("installAppMenuBtn").addEventListener("click", handleInstallAppClick);
  $("dashInstallAppBtn").addEventListener("click", handleInstallAppClick);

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
    {id:"m1",memberId:"brian@demo.nia",authorEmail:"brian@demo.nia",gender:"male",name:"Brian",age:28,county:"Migori",area:"Awendo",verified:true,allowWaves:true,publishedAt:NOW-72e5,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Awendo Town",meetingDateTime:"Tonight at 7:30 PM",text:"Anyone for a night out"},
    {id:"w1",memberId:"sharon@demo.nia",authorEmail:"sharon@demo.nia",gender:"female",name:"Sharon",age:25,county:"Migori",area:"Rongo University",verified:true,allowWaves:true,publishedAt:NOW-36e5,isOnline:true,lastSeenAt:NOW,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Migori Town",meetingDateTime:"Tonight at 8:00 PM",text:"In the mood for some fun tonight—who's free?"},
    {id:"m2",memberId:"kevin@demo.nia",authorEmail:"kevin@demo.nia",gender:"male",name:"NightOwl",age:31,county:"Nairobi",area:"Westlands",verified:false,allowWaves:true,publishedAt:NOW-18e6,isOnline:false,lastSeenAt:NOW-6e5,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Westlands",meetingDateTime:"Tonight at 9:30 PM",text:"Looking for a hot night with no strings attached."},
    {id:"w2",memberId:"faith@demo.nia",authorEmail:"faith@demo.nia",gender:"female",name:"Faith",age:27,county:"Kisumu",area:"Milimani",verified:true,allowWaves:true,publishedAt:NOW-144e5,isOnline:false,lastSeenAt:NOW-21e5,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Milimani, Kisumu",meetingDateTime:"",text:"I'm lonely, need company"},
    {id:"m3",memberId:"dennis@demo.nia",authorEmail:"dennis@demo.nia",gender:"male",name:"Dennis",age:26,county:"Mombasa",area:"Nyali",verified:false,allowWaves:false,publishedAt:NOW-792e5,isOnline:false,lastSeenAt:NOW-936e5,privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"Nyali",meetingDateTime:"Sat at 8:00 PM",text:"Snaps, video chats, and good vibes—let\u2019s connect."},
    {id:"w3",memberId:"mercy@demo.nia",authorEmail:"mercy@demo.nia",gender:"female",name:"Mercy",age:24,county:"Nakuru",area:"Section 58",verified:true,allowWaves:true,publishedAt:NOW-72e6,isOnline:false,lastSeenAt:NOW-90e6,privacy:{showOnlineStatus:false,showLastSeen:false,allowNearbyDiscovery:true,hideFromNearby:false},meetingLocation:"",meetingDateTime:"",text:"Up late and looking for someone to come over."}
  ];

  const INITIAL_NEARBY_MEMBERS = [
    {email:"zuri@demo.nia",name:"Zuri",age:23,gender:"female",county:"Nairobi",area:"Kilimani",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}},
    {email:"asha@demo.nia",name:"Asha",age:26,gender:"female",county:"Mombasa",area:"Nyali",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}},
    {email:"malik@demo.nia",name:"Malik",age:29,gender:"male",county:"Nairobi",area:"Westlands",verified:true,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}},
    {email:"talia@demo.nia",name:"Talia",age:24,gender:"female",county:"Migori",area:"Rongo",verified:false,allowWaves:true,isOnline:true,lastSeenAt:NOW,profilePhoto:"https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}},
    {email:"jabali@demo.nia",name:"Jabali",age:30,gender:"male",county:"Kisumu",area:"Milimani",verified:true,allowWaves:true,isOnline:false,lastSeenAt:NOW-18e5,profilePhoto:"https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",profilePicVisibility:"nearby",privacy:{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}}
  ];

  const INITIAL_MINGLE = [
    {id:"mg_1",county:"Nairobi",topic:"Know My Neighbours",authorEmail:"kevin@demo.nia",authorName:"NightOwl",admins:["kevin@demo.nia"],participants:["kevin@demo.nia","mercy@demo.nia"],kicked:[],title:"Know my neighbours around Westlands & Kilimani!",body:"Say hi if you live or hang out nearby—always good to know friendly faces around the estate.",photo:"",createdAt:NOW-54e5,comments:[{id:"mc_1",authorEmail:"mercy@demo.nia",authorName:"Mercy",isGuest:false,text:"Hey neighbour! Around Kilimani here.",photo:"",createdAt:NOW-32e5}]},
    {id:"mg_2",county:"Migori",topic:"Coffee & Hangouts",authorEmail:"sharon@demo.nia",authorName:"Sharon",admins:["sharon@demo.nia"],participants:["sharon@demo.nia"],kicked:[],title:"Quiet hangout spots around Rongo / Migori Town?",body:"Looking for nice places to chill this weekend.",photo:"",createdAt:NOW-14e6,comments:[]}
  ];

  const KEYS = {user:"nia_meet_user_v1",tabPage:"nia_tab_page_v1",accounts:"nia_meet_accounts_v1",customIntros:"nia_meet_custom_intros_v1",likesByUser:"nia_meet_likes_by_user_v2",likesReceived:"nia_meet_likes_received_v1",sharedConversations:"nia_shared_conversations_v3",notifications:"nia_meet_notifications_v2",favourites:"nia_meet_favourites_v1",blocked:"nia_meet_blocked_v1",reports:"nia_moderation_reports_v1",techIssues:"nia_tech_issues_v1",contactMsgs:"nia_contact_messages_v1",moodDraft:"nia_meet_mood_draft_v5",mingle:"nia_mingle_threads_v1",mingleLikes:"nia_mingle_likes_v1",mingleFavs:"nia_mingle_favs_v1",photoRequests:"nia_photo_requests_v1",verifRequests:"nia_verif_requests_v1",calls:"nia_calls_v1",signatures:"nia_signatures_v1",deletions:"nia_deletion_requests_v1",waves:"nia_waves_v1"};
  const buildThreadId = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join("__");

  const rawTabUser = safeStorage.getSession(KEYS.user, null) || safeStorage.get(KEYS.user, null);
  let initU = null;
  if (rawTabUser) { const m = G.migrateRecord(rawTabUser); initU = m.record; initU.isOnline = true; initU.lastSeenAt = Date.now(); safeStorage.setSession(KEYS.user, initU); }
  const svD = safeStorage.get(KEYS.moodDraft, {templateId:null,customMessage:"",meetingLocation:"",meetingDateTime:"",duration:"7d"});
  const savedTabPage = safeStorage.getSession(KEYS.tabPage, "home");

  const state = {
    currentPage: (savedTabPage === "dashboard" && !initU) ? "home" : savedTabPage,
    lastPageBeforeInfo: "home",
    meetTab: "intros", guestGender: "all", nearGuestGender: "all", vibeChip: "all", introOnlineOnly: false,
    composerOpen: Boolean(svD.templateId),
    activeDashTab: "inbox", inboxFilter: "active", lfSubTab: "likes",
    activeThreadId: null, mobileChatOpen: false, replyingToMessage: null, isSendingMessage: false, isEditingMyIntro: false,
    showDashPic: false, justMessagedTid: null, justMessagedCardId: null,
    user: initU,
    accounts: migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])),
    customIntros: migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, [])),
    likesByUser: safeStorage.get(KEYS.likesByUser, {}),
    likesReceivedByUser: safeStorage.get(KEYS.likesReceived, {}),
    sharedConversations: safeStorage.get(KEYS.sharedConversations, {}),
    notificationsByUser: safeStorage.get(KEYS.notifications, {}),
    favouritesByUser: safeStorage.get(KEYS.favourites, {}),
    blockedByUser: safeStorage.get(KEYS.blocked, {}),
    moderationReports: safeStorage.get(KEYS.reports, []),
    techIssues: safeStorage.get(KEYS.techIssues, []),
    contactMessages: safeStorage.get(KEYS.contactMsgs, []),
    mingleThreads: safeStorage.get(KEYS.mingle, INITIAL_MINGLE),
    mingleLikes: safeStorage.get(KEYS.mingleLikes, { mg_1:["sharon@demo.nia","mercy@demo.nia"] }),
    mingleFavs: safeStorage.get(KEYS.mingleFavs, {}),
    mingleFilterMode: "all", mingleSearch: "", activeMingleId: null,
    waves: safeStorage.get(KEYS.waves, []), waveHistoryTab: "received",
    photoRequests: safeStorage.get(KEYS.photoRequests, []),
    verifRequests: safeStorage.get(KEYS.verifRequests, []),
    signatures: safeStorage.get(KEYS.signatures, {}),
    expandedTextIds: new Set(), activeReplyId: null, highlightedId: null,
    limits: {male:PAGE_SIZE, female:PAGE_SIZE, nearby:PAGE_SIZE, nearPhotos:PHOTO_PAGE_SIZE},
    introFilter: {kw:"", age:"any", county:"all", area:""},
    nearDiscovery: {mode:"none",coords:null,label:"",manualCountry:"Kenya",manualCounty:"",manualArea:""},
    nearFilters: {dist:"25",age:"any",onlineOnly:false},
    pendingAction: null, pendingAdultAction: null, reportTarget: null,
    voiceRecorder: null, voiceChunks: [], pendingVoiceDataUrl: null, voiceTimerInt: null, voiceSecs: 0,
    activeCall: null, callStream: null, callTimerInt: null, callSeconds: 0, micMuted: false, camOff: false,
    selectedTemplateId: svD.templateId || null, customMessage: svD.customMessage || "", meetingLocation: svD.meetingLocation || "", meetingDateTime: svD.meetingDateTime || "", duration: svD.duration || "7d", isPublishing: false
  };

  window.addEventListener("storage", e => {
    if (e.key === KEYS.calls) checkIncomingCalls();
    if (Object.values(KEYS).includes(e.key)) {
      state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {});
      state.notificationsByUser = safeStorage.get(KEYS.notifications, {});
      state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, []));
      state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, []));
      state.likesReceivedByUser = safeStorage.get(KEYS.likesReceived, {});
      state.mingleThreads = safeStorage.get(KEYS.mingle, INITIAL_MINGLE);
      state.mingleLikes = safeStorage.get(KEYS.mingleLikes, {});
      state.mingleFavs = safeStorage.get(KEYS.mingleFavs, {});
      state.waves = safeStorage.get(KEYS.waves, []);
      state.photoRequests = safeStorage.get(KEYS.photoRequests, []);
      state.verifRequests = safeStorage.get(KEYS.verifRequests, []);
      state.signatures = safeStorage.get(KEYS.signatures, {});
      state.blockedByUser = safeStorage.get(KEYS.blocked, {});
      renderHeaderAuth();
      if (state.currentPage === "meet") { renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); }
      const isRecordingVoice = state.voiceRecorder && state.voiceRecorder.state === "recording";
      if (state.currentPage === "dashboard" && !isRecordingVoice && (!document.activeElement || document.activeElement.id !== "chatTextInput")) renderDashboard();
      if ($("niaSigModal").classList.contains("is-open") && state.activeThreadId) renderNiaSigModal(state.activeThreadId);
    }
  });

  document.querySelectorAll("[data-pw-for]").forEach(b => b.addEventListener("click", () => { const inp = $(b.getAttribute("data-pw-for")); const isP = inp.type === "password"; inp.type = isP ? "text" : "password"; b.textContent = isP ? "Hide" : "Show"; }));

  let confirmCallback = null;
  function openConfirmModal(title, msg, onOk, okLabel = "Confirm") { $("confirmModalTitle").textContent = title; $("confirmModalMsg").textContent = msg; $("okConfirmBtn").textContent = okLabel; confirmCallback = onOk; $("confirmModal").classList.add("is-open"); }
  const closeConfirm = () => { $("confirmModal").classList.remove("is-open"); confirmCallback = null; };
  $("closeConfirmModal").addEventListener("click", closeConfirm); $("cancelConfirmBtn").addEventListener("click", closeConfirm);
  $("confirmModal").addEventListener("click", e => { if (e.target === $("confirmModal")) closeConfirm(); });
  $("okConfirmBtn").addEventListener("click", () => { const fn = confirmCallback; closeConfirm(); if (fn) fn(); });

  function openLightbox(src, caption = "") { $("lightboxImg").src = src; $("lightboxCaption").textContent = caption; $("photoLightboxModal").classList.add("is-open"); }
  const closeLightbox = () => { $("photoLightboxModal").classList.remove("is-open"); $("lightboxImg").src = ""; };
  $("closeLightboxModal").addEventListener("click", closeLightbox); $("photoLightboxModal").addEventListener("click", e => { if (e.target === $("photoLightboxModal")) closeLightbox(); });

  function requireAdultConsent(onAccepted) { if (state.user && state.user.adultMediaConfirmed) { onAccepted(); return; } state.pendingAdultAction = onAccepted; $("adultConsentModal").classList.add("is-open"); }
  const closeAdultConsent = () => { $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; };
  $("closeAdultConsentModal").addEventListener("click", closeAdultConsent); $("declineAdultConsentBtn").addEventListener("click", closeAdultConsent);
  $("adultConsentModal").addEventListener("click", e => { if (e.target === $("adultConsentModal")) closeAdultConsent(); });
  $("acceptAdultConsentBtn").addEventListener("click", () => { if (state.user) { state.user.adultMediaConfirmed = true; saveUserUpdate(); } const fn = state.pendingAdultAction; $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; if ($("toggleAdultMedia")) $("toggleAdultMedia").checked = true; showToast("18+ confirmation saved."); if (fn) fn(); });

  function renderInfoPage(slug) {
    const box = $("infoPageContent");
    if (slug === "about") box.innerHTML = `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across all 47 Kenyan counties hook up, hang out, or connect privately—with discreet text introductions and an opt-in People Near You photo grid.</p><div class="info-grid"><div class="info-subcard"><h3>Discreet or Visible — Your Choice</h3><p>Keep your profile picture Upon Request Only, or allow it on People Near You (opposite gender only).</p></div><div class="info-subcard"><h3>Wave &#128075;, Voice &amp; Calls</h3><p>Wave to online members nearby, send voice notes, jump on calls, or sign an optional Nia Signature.</p></div></div><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "how") box.innerHTML = `<span class="section-tag">How It Works</span><h1>Fast, discreet, and clear</h1><p class="info-lead">1. Browse text vibes or People Near You (online &amp; closest first). 2. Wave &#128075; or reply privately. 3. Approve 3-Photo Galleries only for people you trust.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "safety") box.innerHTML = `<span class="section-tag">Safety &amp; Privacy</span><h1>Your safety comes first</h1><p class="info-lead">Strictly 18+. Exact GPS coordinates never show publicly, phone numbers are blocked on public walls, and raw chat photos/videos stay on our phone app for screenshot protection.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`;
    else {
      box.innerHTML = `<span class="section-tag">Contact Us</span><h1>Reach the Nia Connect team</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`;
      $("contactUsForm").addEventListener("submit", e => { e.preventDefault(); state.contactMessages.unshift({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim(), createdAt:new Date().toISOString() }); safeStorage.set(KEYS.contactMsgs, state.contactMessages); e.target.reset(); showToast("Message sent."); });
    }
    const b = $("infoGoMeet"); if (b) b.addEventListener("click", () => navigateTo("meet"));
  }

  function syncDefaultCounties() {
    if (state.user && state.user.county) {
      const c = G.normalizeCountyName(state.user.county);
      if ($("mingleNewCounty")) $("mingleNewCounty").value = c;
      if ($("waveCountySelect") && !$("waveCountySelect").dataset.userPicked) { $("waveCountySelect").value = c; $("waveCountySelect").dispatchEvent(new Event("change")); }
    }
  }

  /* ANDROID HARDWARE BACK BUTTON & HISTORY SYNC */
  function pushAppHistory(replace = false) {
    let hash = `#${state.currentPage}`;
    if (state.currentPage === "meet") {
      hash = state.meetTab === "mingle" && state.activeMingleId ? `#mingle=${state.activeMingleId}` : `#${state.meetTab}`;
    }
    try { if (replace) history.replaceState({ page:state.currentPage, meetTab:state.meetTab, mingleId:state.activeMingleId }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage, meetTab:state.meetTab, mingleId:state.activeMingleId }, "", hash); } catch {}
  }

  window.addEventListener("popstate", () => {
    const anyModal = document.querySelector(".modal-backdrop.is-open");
    if (anyModal) { closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeNiaSigModal(); closeReport(); closeConfirm(); return; }
    const h = location.hash || "#home";
    if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); state.meetTab = "mingle"; navigateTo("meet", null, true); }
    else if (["#intros","#nearby","#mingle","#wave"].includes(h)) { state.activeMingleId = null; state.meetTab = h.slice(1); navigateTo("meet", null, true); }
    else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); }
    else navigateTo("home", null, true);
  });

  function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to open your Member Dashboard."); return; }
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page; safeStorage.setSession(KEYS.tabPage, page);
    $("viewHome").hidden = page !== "home"; $("viewInfo").hidden = page !== "info"; $("viewMeet").hidden = page !== "meet"; $("viewDashboard").hidden = page !== "dashboard";
    closeAllMenus(); if (page === "info" && slug) renderInfoPage(slug);
    renderHeaderAuth();
    if (page === "meet") { syncDefaultCounties(); switchMeetTab(state.meetTab, true); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); }
    if (page === "dashboard") renderDashboard();
    if (!fromHistory) pushAppHistory();
    window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo(el.getAttribute("data-nav")); }));
  document.querySelectorAll("[data-info-page]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo("info", el.getAttribute("data-info-page")); }));
  $("infoBackBtn").addEventListener("click", () => navigateTo(state.lastPageBeforeInfo || "home"));

  function closeAllMenus() {
    $("primaryMenu").classList.remove("is-open"); $("menuToggle").setAttribute("aria-expanded","false");
    document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open"));
    const cm = $("chatMoreMenu"); if (cm) cm.hidden = true;
  }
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
      {el:$("mingleNewCounty"),d:''},
      {el:$("waveCountySelect"),d:''},
      {el:$("nearManualCounty"),d:'<option value="" disabled selected>Select county</option>'},
      {el:$("regCounty"),d:'<option value="" disabled selected>Select county</option>'},
      {el:$("profCounty"),d:'<option value="" disabled selected>Select county</option>'}
    ].forEach(({el, d}) => { if (!el) return; el.innerHTML = d; G.COUNTIES.forEach(c => { const o = document.createElement("option"); o.value = c; o.textContent = G.formatCountyLabel(c); el.appendChild(o); }); });
    bindCountyAreas("introCountyFilter", "introAreaSuggestions", "introAreaFilter");
    bindCountyAreas("nearManualCounty", "nearManualAreaSuggestions", "nearManualArea");
    bindCountyAreas("waveCountySelect", "waveAreaSuggestions", "waveAreaInput");
    bindCountyAreas("regCounty", "regAreaSuggestions", "regArea");
    bindCountyAreas("profCounty", "profAreaSuggestions", "profArea");
    const dt = $("meetingDateTimeInput"); if (dt) dt.min = localNowIso();
    syncDefaultCounties();
  }

  function getMemberAccount(email) { if (!email) return null; const em = email.toLowerCase(); return state.accounts.find(a => a.email === em) || INITIAL_NEARBY_MEMBERS.find(m => m.email === em) || INITIAL_INTROS.find(i => i.authorEmail === em) || null; }
  const isMemberVerified = email => { const m = getMemberAccount(email); return Boolean(m && m.verified); };
  const getVerificationBadgeHtml = email => isMemberVerified(email) ? `<span class="verified-pill">&#10003; Verified</span>` : `<span class="unverified-pill">Unverified</span>`;
  function isUserGenuinelyOnline(rec) { if (!rec) return false; const em = rec.email || rec.authorEmail; const live = (em && state.accounts.find(a => a.email === em.toLowerCase())) || rec; return Boolean(live.isOnline && (Date.now() - (live.lastSeenAt || 0) <= ONLINE_TTL_MS)); }

  const getBlockedSet = () => state.user ? new Set(state.blockedByUser[state.user.email] || []) : new Set();
  function isBlockedBetween(emailA, emailB) { const a = String(emailA||"").toLowerCase(), b = String(emailB||"").toLowerCase(), bl = safeStorage.get(KEYS.blocked, {}); return (bl[a]||[]).includes(b) || (bl[b]||[]).includes(a); }
  function blockMember(email, name) {
    if (!state.user) return;
    const em = state.user.email.toLowerCase(), target = String(email).toLowerCase(), s = getBlockedSet(); s.add(target);
    state.blockedByUser[em] = [...s]; safeStorage.set(KEYS.blocked, state.blockedByUser);
    state.photoRequests = state.photoRequests.filter(r => !((r.ownerEmail===em && r.requesterEmail===target) || (r.ownerEmail===target && r.requesterEmail===em))); safeStorage.set(KEYS.photoRequests, state.photoRequests);
    state.verifRequests = state.verifRequests.filter(v => !((v.targetEmail===em && v.requesterEmail===target) || (v.targetEmail===target && v.requesterEmail===em))); safeStorage.set(KEYS.verifRequests, state.verifRequests);
    state.activeThreadId = null; state.mobileChatOpen = false;
    renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard();
    showToast(`${name} has been blocked. No further contact is allowed.`);
  }
  function unblockMember(email) { if (!state.user) return; const s = getBlockedSet(); s.delete(email); state.blockedByUser[state.user.email] = [...s]; safeStorage.set(KEYS.blocked, state.blockedByUser); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); renderDashboard(); showToast("Member unblocked."); }

  function getPhotoAccessStatus(ownerEmail, viewerEmail, type) { if (!ownerEmail || !viewerEmail) return "none"; if (ownerEmail.toLowerCase() === viewerEmail.toLowerCase()) return "approved"; const req = (safeStorage.get(KEYS.photoRequests, [])).find(r => r.ownerEmail === ownerEmail.toLowerCase() && r.requesterEmail === viewerEmail.toLowerCase() && r.type === type); return req ? req.status : "none"; }
  function requestPhotoAccess(ownerEmail, ownerName, type) {
    if (!state.user) { openSignInModal(`Sign in to request ${ownerName}'s photos.`); return; }
    if (isBlockedBetween(state.user.email, ownerEmail)) { showToast("Cannot send request — blocked."); return; }
    requireAdultConsent(() => {
      const viewer = state.user.email.toLowerCase(), owner = ownerEmail.toLowerCase(); if (viewer === owner) return;
      state.photoRequests = safeStorage.get(KEYS.photoRequests, []);
      if (state.photoRequests.some(r => r.ownerEmail === owner && r.requesterEmail === viewer && r.type === type && r.status !== "declined")) { showToast("Request already sent or approved."); return; }
      state.photoRequests = state.photoRequests.filter(r => !(r.ownerEmail === owner && r.requesterEmail === viewer && r.type === type));
      const reqId = "pr_" + Date.now();
      state.photoRequests.unshift({ id:reqId, ownerEmail:owner, requesterEmail:viewer, requesterName:state.user.name, type, status:"pending", createdAt:Date.now() });
      safeStorage.set(KEYS.photoRequests, state.photoRequests);
      addNotification(owner, { type:"photo_req", category:"reqs", reqId, text:`${state.user.name} requested access to view your ${type==="profile"?"Profile Picture":"3-Photo Gallery"}.`, targetTab:"notifications" });
      showToast(`Request sent to ${ownerName}.`);
      const m = getMemberAccount(owner) || { authorEmail:owner, name:ownerName, age:"", county:"", text:"" };
      if ($("memberProfileModal").classList.contains("is-open")) openMemberProfileModal(m);
    });
  }
  function requestUserVerification(targetEmail, targetName) {
    if (!state.user) { openSignInModal(`Sign in to request verification from ${targetName}.`); return; }
    if (isBlockedBetween(state.user.email, targetEmail)) { showToast("Blocked."); return; }
    const from = state.user.email.toLowerCase(), to = targetEmail.toLowerCase(); if (from === to) return;
    state.verifRequests = safeStorage.get(KEYS.verifRequests, []);
    if (state.verifRequests.some(v => v.targetEmail === to && v.requesterEmail === from)) { showToast(`Verification request already sent to ${targetName}.`); return; }
    state.verifRequests.unshift({ id:"vr_"+Date.now(), targetEmail:to, requesterEmail:from, requesterName:state.user.name, createdAt:Date.now() });
    safeStorage.set(KEYS.verifRequests, state.verifRequests);
    addNotification(to, { type:"verif_req", category:"reqs", text:`${state.user.name} requested you to verify your account for security before continuing.`, targetTab:"settings" });
    showToast(`Security verification request sent to ${targetName}.`);
  }

  function addNotification(em, p) {
    if (!em) return; const t = em.toLowerCase(), recAcc = state.accounts.find(a => a.email === t), prefs = (recAcc && recAcc.notifPrefs) || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    if (p.category && prefs[p.category] === false) return;
    if (p.threadId) { const th = (safeStorage.get(KEYS.sharedConversations, {}))[p.threadId]; if (th && (th.mutedBy || []).includes(t)) return; }
    state.notificationsByUser = safeStorage.get(KEYS.notifications, {}); const l = state.notificationsByUser[t] || [];
    l.unshift({ id:"nt_"+Date.now()+"_"+Math.floor(Math.random()*999), unread:true, createdAt:Date.now(), ...p });
    state.notificationsByUser[t] = l; safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth();
  }
  const unreadNotifsCount = () => state.user ? (state.notificationsByUser[state.user.email] || []).filter(n => n.unread).length : 0;

  function getAuthorizedThreads(userEmail) {
    if (!userEmail) return []; const em = userEmail.toLowerCase(), bl = getBlockedSet(); state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {});
    return Object.values(state.sharedConversations).filter(th => Array.isArray(th.participants) && th.participants.includes(em) && !(th.ignoredBy || []).includes(em)).filter(th => !bl.has(th.participants.find(p => p !== em) || em)).sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt || 0) - (a.messages[a.messages.length - 1]?.createdAt || 0));
  }
  const hasMessagedMember = recEmail => { if (!state.user || !recEmail) return null; const tid = buildThreadId(state.user.email, recEmail), th = (safeStorage.get(KEYS.sharedConversations, {}))[tid]; return (th && th.messages && th.messages.some(m => m.senderEmail === state.user.email.toLowerCase())) ? tid : null; };
  function isThreadUnread(th, myEmail) { const last = th.messages[th.messages.length - 1]; return Boolean(last && last.senderEmail !== myEmail && last.createdAt > ((th.readBy && th.readBy[myEmail]) || 0)); }

  function markThreadRead(tid, myEmail) {
    state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); const th = state.sharedConversations[tid]; if (!th || !th.participants.includes(myEmail)) return;
    th.readBy = th.readBy || {}; th.readBy[myEmail] = Date.now(); safeStorage.set(KEYS.sharedConversations, state.sharedConversations);
    state.notificationsByUser = safeStorage.get(KEYS.notifications, {});
    if (state.notificationsByUser[myEmail]) { state.notificationsByUser[myEmail] = state.notificationsByUser[myEmail].filter(n => !(n.threadId === tid && (n.type === "message" || n.type === "voice"))); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); }
  }
  const resolveIntroEmail = i => (i.email || i.authorEmail || i.memberId || `${String(i.name||"member").toLowerCase().replace(/\s+/g,"")}@demo.nia`).toLowerCase();

  function canInitiateWith(recipientEmail) {
    const rec = String(recipientEmail || "").toLowerCase(); if (!state.user) return { ok:false, reason:"Please sign in first." };
    const sender = state.user.email.toLowerCase(), tid = buildThreadId(sender, rec), existing = (safeStorage.get(KEYS.sharedConversations, {}))[tid];
    if (existing && existing.endedBy) return { ok:false, reason:`This conversation was ended by ${existing.endedBy.name}.` };
    if (existing && existing.messages && existing.messages.length) return { ok:true };
    const recAcc = getMemberAccount(rec), rule = (recAcc && recAcc.whoCanInitiate) || "anyone";
    if (rule === "paused") return { ok:false, reason:"This member is not accepting new conversations right now." };
    if (rule === "verified" && !state.user.verified) return { ok:false, reason:"This member only accepts new conversations from Verified members." };
    if (rule === "liked") { const recLikes = new Set((safeStorage.get(KEYS.likesByUser, {}))[rec] || []); if (!recLikes.has(sender)) return { ok:false, reason:"This member only accepts new conversations from people they have liked." }; }
    return { ok:true };
  }

  function sendPrivateMessage({ recipientEmail, recipientProfile, text = "", voiceDataUrl = null, replyTo = null, nonce = null }) {
    if (!state.user || !state.user.email) return { ok:false, error:"Please sign in before sending a private message." };
    const sender = state.user.email.toLowerCase(), rec = String(recipientEmail || "").trim().toLowerCase();
    if (!rec) return { ok:false, error:"Could not identify recipient." };
    if (rec === sender) return { ok:false, error:"You cannot send a private message to yourself." };
    if (isBlockedBetween(sender, rec)) return { ok:false, error:"Messaging unavailable because one of you blocked the other." };
    const clean = String(text || "").trim(); if (!clean && !voiceDataUrl) return { ok:false, error:"Please write a message or record a voice note." };
    const initCheck = canInitiateWith(rec); if (!initCheck.ok) return { ok:false, error:initCheck.reason };

    state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {});
    const tid = buildThreadId(sender, rec); let th = state.sharedConversations[tid];
    if (!th) th = { threadId:tid, participants:[sender, rec].sort(), participantProfiles:{}, archivedBy:[], ignoredBy:[], mutedBy:[], readBy:{}, messages:[] };
    th.participantProfiles[sender] = { name:state.user.name, age:state.user.age, gender:G.normalizeGender(state.user.gender), county:state.user.county, area:state.user.area||"" };
    if (recipientProfile) th.participantProfiles[rec] = { name:recipientProfile.name, age:recipientProfile.age||"", gender:G.normalizeGender(recipientProfile.gender), county:recipientProfile.county||"", area:recipientProfile.area||"" };
    if (th.messages.find(m => m.senderEmail === sender && ((nonce && m.nonce === nonce) || (!voiceDataUrl && m.text === clean && Date.now() - m.createdAt < 4000)))) return { ok:false, error:"Duplicate message prevented." };
    th.archivedBy = (th.archivedBy || []).filter(x => x !== sender && x !== rec);
    th.ignoredBy = (th.ignoredBy || []).filter(x => x !== sender);
    th.readBy = th.readBy || {}; th.readBy[sender] = Date.now();
    th.messages.push({ id:"msg_"+Date.now()+"_"+Math.floor(Math.random()*999), senderEmail:sender, recipientEmail:rec, text:clean, voiceDataUrl:voiceDataUrl||null, replyTo:replyTo||null, nonce:nonce||null, createdAt:Date.now() });
    state.sharedConversations[tid] = th;
    if (!safeStorage.set(KEYS.sharedConversations, state.sharedConversations)) return { ok:false, error:"Browser storage full — clear old voice notes or threads." };
    state.activeThreadId = tid;
    addNotification(rec, { type:voiceDataUrl?"voice":"message", category:"msg", text:voiceDataUrl ? `New voice note from ${state.user.name}.` : `New private message from ${state.user.name}.`, targetTab:"inbox", threadId:tid });
    return { ok:true, threadId:tid };
  }

  /* WAVE & WAVE BACK */
  function getEligibleWaveRecipients(county, areaQuery) {
    if (!state.user) return [];
    const senderEmail = state.user.email.toLowerCase(), targetGender = G.normalizeGender(state.user.gender) === "male" ? "female" : "male";
    const normCounty = G.normalizeCountyName(county), aq = String(areaQuery || "").trim().toLowerCase();
    const pool = new Map();
    [...state.accounts, ...INITIAL_NEARBY_MEMBERS, ...INITIAL_INTROS].forEach(r => { const em = (r.email || r.authorEmail || "").toLowerCase(); if (!em || em === senderEmail) return; if (!pool.has(em)) pool.set(em, { ...r, email:em }); });
    return [...pool.values()].filter(acc => {
      if (Number(acc.age) < 18 || acc.pausedAll || isBlockedBetween(senderEmail, acc.email)) return false;
      if (acc.allowWaves === false || !isUserGenuinelyOnline(acc)) return false;
      if (G.normalizeGender(acc.gender) !== targetGender) return false;
      if (normCounty && G.normalizeCountyName(acc.county) !== normCounty) return false;
      if (aq && !String(acc.area || "").toLowerCase().includes(aq)) return false;
      return true;
    });
  }

  function sendDirectWave(recAcc) {
    if (!state.user) { openSignInModal("Sign in to wave to this member."); return; }
    const sender = state.user.email.toLowerCase(), recEmail = (recAcc.email || recAcc.authorEmail || "").toLowerCase();
    if (!recEmail || recEmail === sender) return;
    if (isBlockedBetween(sender, recEmail)) { showToast("Blocked."); return; }
    if (recAcc.allowWaves === false || !isUserGenuinelyOnline(recAcc)) { showToast("This member is offline or not accepting waves right now."); return; }
    state.waves = safeStorage.get(KEYS.waves, []); const now = Date.now();
    if (state.waves.some(w => w.senderEmail === sender && w.recipientEmail === recEmail && (now - w.createdAt) < WAVE_COOLDOWN_MS)) { showToast("Cooldown active: you recently waved at this member."); return; }
    const wObj = { id:"wv_"+now+"_"+Math.floor(Math.random()*9999), senderEmail:sender, senderName:state.user.name, senderAge:state.user.age, senderPhoto:state.user.profilePhoto||"", senderLocation:G.formatAuthorLocation(state.user), recipientEmail:recEmail, recipientName:recAcc.name, recipientAge:recAcc.age, recipientPhoto:recAcc.profilePhoto||"", recipientLocation:G.formatAuthorLocation(recAcc), targetCounty:recAcc.county, targetArea:recAcc.area||"", status:"sent", createdAt:now, wavedBackAt:null };
    state.waves.unshift(wObj); safeStorage.set(KEYS.waves, state.waves);
    addNotification(recEmail, { type:"wave", category:"waves", waveId:wObj.id, text:`👋 ${state.user.name}, ${state.user.age} (${G.formatAuthorLocation(state.user)}) waved at you on Nia Connect!`, targetTab:"wave" });
    renderWaveSection(); showToast(`👋 Waved at ${recAcc.name}!`);
  }

  function broadcastWave() {
    if (!state.user) { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to wave to eligible members online nearby."); return; }
    const county = $("waveCountySelect").value, area = $("waveAreaInput").value.trim(), eligible = getEligibleWaveRecipients(county, area), fb = $("waveFeedbackMsg");
    if (!eligible.length) { fb.textContent = `No eligible opposite-gender online members accepting waves in ${area ? area + ", " : ""}${G.formatCountyLabel(county)} right now.`; showToast("No eligible online members found."); return; }
    state.waves = safeStorage.get(KEYS.waves, []); const sender = state.user.email.toLowerCase(), now = Date.now();
    let sentCount = 0, skippedCooldown = 0;
    eligible.forEach(rec => {
      if (state.waves.some(w => w.senderEmail === sender && w.recipientEmail === rec.email && (now - w.createdAt) < WAVE_COOLDOWN_MS)) { skippedCooldown++; return; }
      const wObj = { id:"wv_"+now+"_"+Math.floor(Math.random()*9999), senderEmail:sender, senderName:state.user.name, senderAge:state.user.age, senderPhoto:state.user.profilePhoto||"", senderLocation:G.formatAuthorLocation(state.user), recipientEmail:rec.email, recipientName:rec.name, recipientAge:rec.age, recipientPhoto:rec.profilePhoto||"", recipientLocation:G.formatAuthorLocation(rec), targetCounty:county, targetArea:area, status:"sent", createdAt:now, wavedBackAt:null };
      state.waves.unshift(wObj);
      addNotification(rec.email, { type:"wave", category:"waves", waveId:wObj.id, text:`👋 ${state.user.name}, ${state.user.age} (${G.formatAuthorLocation(state.user)}) waved at you on Nia Connect!`, targetTab:"wave" });
      sentCount++;
    });
    safeStorage.set(KEYS.waves, state.waves);
    if (sentCount === 0 && skippedCooldown > 0) { fb.textContent = "Cooldown active: you recently waved at all eligible online members here. Try again later."; showToast("Duplicate wave prevented."); }
    else { fb.textContent = `👋 Sent your wave to ${sentCount} online member(s)${skippedCooldown ? ` (${skippedCooldown} skipped due to cooldown)` : ""}.`; showToast(`Waved at ${sentCount} online member(s)!`); }
    renderWaveSection();
  }

  function waveBackTo(waveId) {
    if (!state.user) return; state.waves = safeStorage.get(KEYS.waves, []); const w = state.waves.find(x => x.id === waveId);
    if (!w || w.status === "waved_back" || w.status === "ignored") return;
    if (isBlockedBetween(state.user.email, w.senderEmail)) { showToast("Blocked."); return; }
    w.status = "waved_back"; w.wavedBackAt = Date.now(); safeStorage.set(KEYS.waves, state.waves);
    const em = state.user.email.toLowerCase();
    state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.waveId !== waveId); safeStorage.set(KEYS.notifications, state.notificationsByUser);
    addNotification(w.senderEmail, { type:"wave_back", category:"waves", waveId:w.id, text:`👋 ${state.user.name} waved back at you! Both of you expressed interest.`, targetTab:"wave" });
    renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`Waved back at ${w.senderName}!`);
  }

  function ignoreWave(waveId) {
    if (!state.user) return; state.waves = safeStorage.get(KEYS.waves, []); const w = state.waves.find(x => x.id === waveId); if (!w) return;
    w.status = "ignored"; safeStorage.set(KEYS.waves, state.waves);
    const em = state.user.email.toLowerCase();
    state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.waveId !== waveId); safeStorage.set(KEYS.notifications, state.notificationsByUser);
    renderHeaderAuth(); renderWaveSection(); if (state.currentPage === "dashboard") renderDashboard(); showToast("Wave dismissed.");
  }

  function renderWaveSection() {
    if (!$("meetTabWave")) return;
    const loggedIn = Boolean(state.user);
    $("waveAllowWrap").hidden = !loggedIn; $("waveControlsWrap").hidden = !loggedIn; $("waveHistoryTabs").hidden = !loggedIn;
    const listEl = $("waveHistoryList");
    if (!loggedIn) { listEl.innerHTML = `<div class="section-empty-box"><p>Sign in to wave to opposite-gender members online right now.</p><button type="button" class="btn-primary" id="waveLoginPromptBtn">Sign In to Wave</button></div>`; $("waveLoginPromptBtn").addEventListener("click", () => { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to use Wave & Wave Back."); }); return; }

    $("waveAllowSwitch").checked = state.user.allowWaves !== false;
    const county = $("waveCountySelect").value, area = $("waveAreaInput").value.trim();
    $("waveOnlineCountNote").textContent = `${getEligibleWaveRecipients(county, area).length} eligible opposite-gender member(s) online here`;

    const em = state.user.email.toLowerCase();
    const allWaves = safeStorage.get(KEYS.waves, []).filter(w => !isBlockedBetween(em, w.senderEmail) && !isBlockedBetween(em, w.recipientEmail));
    const recList = allWaves.filter(w => w.recipientEmail === em && w.status !== "ignored"), sentList = allWaves.filter(w => w.senderEmail === em), backList = allWaves.filter(w => w.status === "waved_back" && (w.senderEmail === em || w.recipientEmail === em));
    $("waveRecCount").textContent = recList.length; $("waveSentCount").textContent = sentList.length; $("waveBackCount").textContent = backList.length;
    $("waveTabReceived").classList.toggle("is-active", state.waveHistoryTab === "received"); $("waveTabSent").classList.toggle("is-active", state.waveHistoryTab === "sent"); $("waveTabBacks").classList.toggle("is-active", state.waveHistoryTab === "backs");

    listEl.innerHTML = "";
    const items = state.waveHistoryTab === "received" ? recList : state.waveHistoryTab === "sent" ? sentList : backList;
    if (!items.length) { listEl.innerHTML = `<div class="section-empty-box"><p>No ${state.waveHistoryTab==="received"?"received waves":state.waveHistoryTab==="sent"?"sent waves":"wave backs"} yet.</p></div>`; return; }

    items.forEach(w => {
      const iAmSender = w.senderEmail === em, peerEmail = iAmSender ? w.recipientEmail : w.senderEmail, peerAcc = getMemberAccount(peerEmail) || {};
      const peerName = peerAcc.name || (iAmSender ? w.recipientName : w.senderName), peerAge = peerAcc.age || (iAmSender ? w.recipientAge : w.senderAge);
      const peerLoc = G.formatAuthorLocation(peerAcc.county ? peerAcc : { county: iAmSender ? w.targetCounty : w.senderLocation });
      const peerPhoto = (peerAcc.profilePicVisibility === "nearby" && peerAcc.profilePhoto) ? peerAcc.profilePhoto : (iAmSender ? w.recipientPhoto : w.senderPhoto);
      const card = document.createElement("div"); card.className = "wave-card";
      card.innerHTML = `<div class="wave-sender-left"><div class="wave-avatar-sm">${peerPhoto ? `<img src="${peerPhoto}" alt="${escapeHtml(peerName)}"/>` : escapeHtml(String(peerName||"NC").slice(0,2).toUpperCase())}</div><div><strong style="font-family:Fraunces,serif;color:var(--plum-deep);font-size:1.02rem;">${escapeHtml(peerName)}${peerAge?`, ${peerAge}`:""}</strong><div style="font-size:.78rem;color:var(--plum-main);font-weight:600;">${escapeHtml(peerLoc)} · ${formatRelativeTime(w.wavedBackAt || w.createdAt)}</div><div style="font-size:.76rem;color:var(--text-muted);">${w.status==="waved_back" ? "&#128075; Mutual Wave Back (both expressed interest)" : (iAmSender ? "Wave sent" : "&#128075; Waved at you!")}</div></div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-wv-prof>View Profile</button>${(!iAmSender && w.status === "sent") ? `<button type="button" class="btn-primary" data-wv-back>Wave Back &#128075;</button>` : ""}<button type="button" class="action-btn action-btn--reply" data-wv-msg>Send Message</button>${(!iAmSender && w.status === "sent") ? `<button type="button" class="btn-ghost" data-wv-ign>Ignore</button>` : ""}</div>`;
      card.querySelector("[data-wv-prof]").addEventListener("click", () => openMemberProfileModal(getMemberAccount(peerEmail) || { authorEmail:peerEmail, name:peerName, age:peerAge, county:peerAcc.county||w.targetCounty, area:peerAcc.area||"", text:"" }));
      const wb = card.querySelector("[data-wv-back]"); if (wb) wb.addEventListener("click", () => waveBackTo(w.id));
      const wi = card.querySelector("[data-wv-ign]"); if (wi) wi.addEventListener("click", () => ignoreWave(w.id));
      card.querySelector("[data-wv-msg]").addEventListener("click", () => { const check = canInitiateWith(peerEmail); if (!check.ok) { showToast(check.reason); return; } const res = sendPrivateMessage({ recipientEmail:peerEmail, recipientProfile:peerAcc, text:`Hi ${peerName} 👋!`, nonce:"w_"+Date.now() }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
      listEl.appendChild(card);
    });
  }
  $("waveBroadcastBtn").addEventListener("click", broadcastWave);
  $("waveCountySelect").addEventListener("change", () => { $("waveCountySelect").dataset.userPicked = "1"; renderWaveSection(); });
  $("waveAreaInput").addEventListener("input", renderWaveSection);
  $("waveTabReceived").addEventListener("click", () => { state.waveHistoryTab = "received"; renderWaveSection(); });
  $("waveTabSent").addEventListener("click", () => { state.waveHistoryTab = "sent"; renderWaveSection(); });
  $("waveTabBacks").addEventListener("click", () => { state.waveHistoryTab = "backs"; renderWaveSection(); });
  $("waveAllowSwitch").addEventListener("change", () => { if (!state.user) return; state.user.allowWaves = $("waveAllowSwitch").checked; if ($("toggleAllowWaves")) $("toggleAllowWaves").checked = state.user.allowWaves; saveUserUpdate(); renderWaveSection(); showToast(state.user.allowWaves ? "Allow Waves turned ON." : "Allow Waves turned OFF."); });
  $("waveUseGpsBtn").addEventListener("click", () => { if (!navigator.geolocation) { showToast("Geolocation unavailable — choose County manually."); return; } navigator.geolocation.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("waveCountySelect").value = rev.county; $("waveCountySelect").dispatchEvent(new Event("change")); $("waveAreaInput").value = rev.area || ""; renderWaveSection(); showToast(`Wave area set to ${rev.area?rev.area+", ":""}${G.formatCountyLabel(rev.county)}.`); }, () => showToast("GPS denied or requires HTTPS — pick County manually.")); });

  /* VOICE NOTES & CALLS */
  function stopVoiceTimer() { clearInterval(state.voiceTimerInt); state.voiceTimerInt = null; }
  async function toggleVoiceRecording() {
    if (state.voiceRecorder && state.voiceRecorder.state === "recording") { stopVoiceTimer(); state.voiceRecorder.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true }), rec = new MediaRecorder(stream);
      state.voiceChunks = []; state.voiceSecs = 0;
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) state.voiceChunks.push(e.data); };
      rec.onstop = () => { stopVoiceTimer(); stream.getTracks().forEach(t => t.stop()); const blob = new Blob(state.voiceChunks, { type: rec.mimeType || "audio/webm" }), reader = new FileReader(); reader.onloadend = () => { state.pendingVoiceDataUrl = reader.result; renderDashboard(); }; reader.readAsDataURL(blob); };
      state.voiceRecorder = rec; rec.start();
      if ($("recordVoiceBtn")) $("recordVoiceBtn").textContent = "⏹ Stop Recording";
      if ($("voiceRecStatus")) $("voiceRecStatus").textContent = "Recording 00:00 / 01:00";
      state.voiceTimerInt = setInterval(() => { state.voiceSecs += 1; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = `Recording ${String(Math.floor(state.voiceSecs/60)).padStart(2,"0")}:${String(state.voiceSecs%60).padStart(2,"0")} / 01:00`; if (state.voiceSecs >= 60 && rec.state === "recording") { rec.stop(); showToast("Voice note reached 60s max limit."); } }, 1000);
    } catch { showToast("Microphone permission denied or unavailable."); }
  }

  function checkIncomingCalls() {
    if (!state.user) return; const calls = safeStorage.get(KEYS.calls, {}), em = state.user.email.toLowerCase();
    const incoming = Object.values(calls).find(c => c.calleeEmail === em && c.status === "ringing" && Date.now() - c.createdAt < 45000);
    if (incoming && (!state.activeCall || state.activeCall.callId !== incoming.callId)) { state.activeCall = incoming; playRingBeep(); showCallModal("incoming", incoming); }
    else if (state.activeCall && calls[state.activeCall.callId]) {
      const updated = calls[state.activeCall.callId];
      if (updated.status === "active" && state.activeCall.status === "ringing") { state.activeCall = updated; startCallTimer(); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; }
      else if (updated.status === "declined" || updated.status === "ended") cleanupCall(updated.status === "declined" ? "Call declined." : "Call ended.");
    }
  }
  async function initiatePrivateCall(thread, partner, callType) {
    if (!state.user) return; if (thread.endedBy) { showToast("Cannot call inside an ended conversation."); return; }
    if (isBlockedBetween(state.user.email, partner.email)) { showToast("Call unavailable."); return; }
    const callId = "call_" + Date.now(), callObj = { callId, threadId:thread.threadId, type:callType, callerEmail:state.user.email.toLowerCase(), callerName:state.user.name, calleeEmail:partner.email.toLowerCase(), calleeName:partner.name, status:"ringing", createdAt:Date.now() };
    const calls = safeStorage.get(KEYS.calls, {}); calls[callId] = callObj; safeStorage.set(KEYS.calls, calls); state.activeCall = callObj;
    addNotification(partner.email, { type:"call", category:"calls", text:`${state.user.name} started a private ${callType} call.`, targetTab:"inbox", threadId:thread.threadId });
    await attachLocalCallMedia(callType); showCallModal("outgoing", callObj);
  }
  async function attachLocalCallMedia(callType) {
    try {
      state.callStream = await navigator.mediaDevices.getUserMedia({ audio:true, video:callType === "video" });
      if (callType === "video") { $("localVideoPreview").srcObject = state.callStream; $("localVideoPreview").hidden = false; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = false; $("voiceCallAvatar").hidden = true; }
      else { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = false; }
    } catch { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = callType !== "video"; $("voiceCallAvatar").hidden = false; showToast("Mic/camera permission unavailable — showing call screen only."); }
  }
  function showCallModal(dir, callObj) {
    const peer = dir === "incoming" ? callObj.callerName : callObj.calleeName;
    $("callModalTitle").textContent = callObj.type === "video" ? "Private Video Call" : "Private Voice Call";
    $("callStatusBadge").textContent = dir === "incoming" ? "Incoming Call..." : "Calling...";
    $("callPeerName").textContent = dir === "incoming" ? `${peer} is calling you` : `Ringing ${peer}...`;
    $("voiceCallAvatar").textContent = peer.slice(0,2).toUpperCase(); $("callTimerLabel").textContent = dir === "incoming" ? "Incoming..." : "Ringing...";
    $("callRemoteHint").hidden = callObj.type !== "video"; $("incomingCallActions").hidden = dir !== "incoming"; $("activeCallControls").hidden = dir === "incoming";
    $("toggleCamBtn").hidden = callObj.type !== "video"; state.micMuted = false; state.camOff = false; $("toggleMicBtn").textContent = "Mute Mic"; $("toggleCamBtn").textContent = "Camera Off";
    $("callModal").classList.add("is-open");
  }
  function startCallTimer() { clearInterval(state.callTimerInt); state.callSeconds = 0; state.callTimerInt = setInterval(() => { state.callSeconds += 1; $("callTimerLabel").textContent = `${String(Math.floor(state.callSeconds/60)).padStart(2,"0")}:${String(state.callSeconds%60).padStart(2,"0")}`; }, 1000); }
  function cleanupCall(msg = "") { clearInterval(state.callTimerInt); state.callTimerInt = null; if (state.callStream) { state.callStream.getTracks().forEach(t => t.stop()); state.callStream = null; } $("localVideoPreview").srcObject = null; $("remoteVideoPreview").srcObject = null; $("callModal").classList.remove("is-open"); state.activeCall = null; if (msg) showToast(msg); }
  $("acceptCallBtn").addEventListener("click", async () => { if (!state.activeCall) return; const calls = safeStorage.get(KEYS.calls, {}); if (calls[state.activeCall.callId]) { calls[state.activeCall.callId].status = "active"; safeStorage.set(KEYS.calls, calls); state.activeCall = calls[state.activeCall.callId]; } await attachLocalCallMedia(state.activeCall.type); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; startCallTimer(); });
  $("declineCallBtn").addEventListener("click", () => { if (!state.activeCall) return; const calls = safeStorage.get(KEYS.calls, {}); if (calls[state.activeCall.callId]) { calls[state.activeCall.callId].status = "declined"; safeStorage.set(KEYS.calls, calls); } cleanupCall("Call declined."); });
  $("endCallBtn").addEventListener("click", () => { if (!state.activeCall) { cleanupCall(); return; } const calls = safeStorage.get(KEYS.calls, {}); if (calls[state.activeCall.callId]) { calls[state.activeCall.callId].status = "ended"; safeStorage.set(KEYS.calls, calls); } cleanupCall("Call ended."); });
  $("closeCallModal").addEventListener("click", () => $("endCallBtn").click());
  $("toggleMicBtn").addEventListener("click", () => { state.micMuted = !state.micMuted; if (state.callStream) state.callStream.getAudioTracks().forEach(t => t.enabled = !state.micMuted); $("toggleMicBtn").textContent = state.micMuted ? "Unmute Mic" : "Mute Mic"; });
  $("toggleCamBtn").addEventListener("click", () => { state.camOff = !state.camOff; if (state.callStream) state.callStream.getVideoTracks().forEach(t => t.enabled = !state.camOff); $("toggleCamBtn").textContent = state.camOff ? "Camera On" : "Camera Off"; });

  /* NIA SIGNATURE (COUNTER-PROPOSE + TRUSTED FRIEND SAFETY SHARE) */
  function openNiaSigModal(tid) { state.activeThreadId = tid; renderNiaSigModal(tid); $("niaSigModal").classList.add("is-open"); }
  const closeNiaSigModal = () => $("niaSigModal").classList.remove("is-open");
  $("closeNiaSigModal").addEventListener("click", closeNiaSigModal); $("niaSigModal").addEventListener("click", e => { if (e.target === $("niaSigModal")) closeNiaSigModal(); });
  function renderNiaSigModal(tid, editingCounter = false) {
    if (!state.user) return; const em = state.user.email.toLowerCase(), th = (safeStorage.get(KEYS.sharedConversations, {}))[tid]; if (!th) return;
    const partner = resolvePartnerInfo(th, em); state.signatures = safeStorage.get(KEYS.signatures, {}); const sig = state.signatures[tid], body = $("niaSigBody");
    if (!sig || editingCounter) {
      $("niaSigRefBadge").textContent = sig ? `Counter-Proposing ${sig.ref}` : "Reference: Generated upon mutual signing (Free & Optional)";
      body.innerHTML = `<p style="font-size:.86rem;color:var(--text-muted);margin-bottom:12px;">${sig ? `Propose updated meeting details to <strong>${escapeHtml(partner.name)}</strong>:` : `Both members must freely agree to create a Nia Signature. Propose one with <strong>${escapeHtml(partner.name)}</strong>:`}</p><form class="modal-form" id="proposeSigForm"><div class="field-group"><label class="field-label" for="sigPlace">Agreed Public Meeting Place</label><input id="sigPlace" class="text-input" value="${sig?escapeHtml(sig.place):""}" required placeholder="e.g. Java House Westlands"/></div><div class="field-group"><label class="field-label" for="sigDt">Date &amp; Time (Future Only)</label><input id="sigDt" type="datetime-local" min="${localNowIso()}" value="${sig?escapeHtml(sig.dateTime):""}" class="text-input" required/></div><div class="field-group"><label class="field-label" for="sigNotes">Safety / Mutual Expectations (optional)</label><textarea id="sigNotes" class="textarea-input" rows="2" placeholder="e.g. Public cafe meetup, respectful boundaries...">${sig?escapeHtml(sig.notes||""):""}</textarea></div><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="submit" class="btn-primary">${sig?"Send Counter-Proposal":"Propose Nia Signature"}</button>${sig?`<button type="button" class="btn-ghost" id="cancelCounterBtn">Back</button>`:""}</div></form>`;
      if ($("cancelCounterBtn")) $("cancelCounterBtn").addEventListener("click", () => renderNiaSigModal(tid, false));
      $("proposeSigForm").addEventListener("submit", e => { e.preventDefault(); const ref = sig ? sig.ref : "NIA-SIG-" + Math.random().toString(36).slice(2,8).toUpperCase(); state.signatures[tid] = { ref, threadId:tid, place:$("sigPlace").value.trim(), dateTime:$("sigDt").value, notes:$("sigNotes").value.trim(), proposedBy:em, agreedBy:[em], confirmedBy:[em], signatures:{}, status:"proposed", createdAt:Date.now() }; safeStorage.set(KEYS.signatures, state.signatures); addNotification(partner.email, { type:"sig", category:"calls", text:`${state.user.name} ${sig?"updated":"proposed"} a Nia Signature meeting agreement (${ref}).`, targetTab:"inbox", threadId:tid }); renderNiaSigModal(tid); renderDashboard(); showToast(sig?"Counter-proposal sent.":"Nia Signature proposal sent."); });
      return;
    }
    $("niaSigRefBadge").textContent = `Reference: ${sig.ref} · Status: ${sig.status.toUpperCase()}`;
    const iAgreed = (sig.agreedBy || []).includes(em), otherAgreed = (sig.agreedBy || []).includes(partner.email.toLowerCase()), iSigned = Boolean(sig.signatures && sig.signatures[em]), otherSigned = Boolean(sig.signatures && sig.signatures[partner.email.toLowerCase()]), sigRep = isItemReported("signature", sig.ref);
    if (sig.status === "completed") {
      const myCopy = `${sig.ref}\nParticipants: ${state.user.name} & ${partner.name}\nMeeting Spot: ${sig.place}\nDate/Time: ${sig.dateTime}\nNotes: ${sig.notes || "Standard public safety"}\nSignatures:\n- ${sig.signatures[em]?.name} (${new Date(sig.signatures[em]?.signedAt).toLocaleString()})\n- ${sig.signatures[partner.email.toLowerCase()]?.name} (${new Date(sig.signatures[partner.email.toLowerCase()]?.signedAt).toLocaleString()})`;
      const friendMsg = `Safety Check-In (${sig.ref}): I am meeting someone in public at ${sig.place} on ${sig.dateTime}.`;
      body.innerHTML = `<div class="settings-card" style="background:#ebf9f0;border-color:#bfe7cf;"><h3 style="color:#166c3c;">&#10003; Agreement Completed</h3><p style="font-size:.84rem;white-space:pre-line;color:#111b21;">${escapeHtml(myCopy)}</p></div><div style="display:flex;flex-direction:column;gap:8px;"><button type="button" class="btn-primary" id="shareFriendSafetyBtn">&#128242; Share Safe Meetup Spot with a Trusted Friend</button><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="copySigBtn" style="flex:1;">Copy My Agreement</button><button type="button" class="report-btn${sigRep?" is-reported":""}" id="reportSigBtn" ${sigRep?"disabled":""}>${sigRep?"Reported &#10003;":"Report"}</button></div></div>`;
      $("shareFriendSafetyBtn").addEventListener("click", () => shareSiteOrLink("Meetup Safety Check-In", friendMsg, friendMsg));
      $("copySigBtn").addEventListener("click", () => { navigator.clipboard?.writeText(myCopy).catch(()=>{}); showToast(`Copied ${sig.ref} to clipboard.`); });
      if (!sigRep) $("reportSigBtn").addEventListener("click", () => { closeNiaSigModal(); openReportModal("signature", sig.ref, `Nia Signature ${sig.ref}`); });
      return;
    }
    body.innerHTML = `<div class="settings-card" style="margin-bottom:12px;"><div><strong>Place:</strong> ${escapeHtml(sig.place)}</div><div><strong>Date &amp; Time:</strong> ${escapeHtml(sig.dateTime)}</div>${sig.notes?`<div><strong>Notes:</strong> ${escapeHtml(sig.notes)}</div>`:""}<div style="margin-top:8px;font-size:.8rem;color:var(--text-muted);">Agreement Consent: ${iAgreed?"You agreed ✓":"Pending you"} · ${otherAgreed?`${escapeHtml(partner.name)} agreed ✓`:`Waiting for ${escapeHtml(partner.name)}`}</div><div style="font-size:.8rem;color:var(--text-muted);">Signatures: ${iSigned?"You signed ✓":"Not signed by you"} · ${otherSigned?`${escapeHtml(partner.name)} signed ✓`:`Waiting for ${escapeHtml(partner.name)}`}</div></div>${!iAgreed ? `<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn-primary" id="agreeSigBtn">Agree &amp; Confirm</button><button type="button" class="btn-secondary" id="editSigBtn">Counter-Propose</button><button type="button" class="btn-danger-soft" id="cancelSigBtn">Decline</button><button type="button" class="report-btn${sigRep?" is-reported":""}" id="reportSigBtn" ${sigRep?"disabled":""}>${sigRep?"Reported &#10003;":"Report"}</button></div>` : (!otherAgreed ? `<p class="field-hint">Waiting for ${escapeHtml(partner.name)} to review and agree.</p><div style="display:flex;gap:8px;margin-top:8px;"><button type="button" class="btn-secondary" id="editSigBtn">Edit Details</button><button type="button" class="btn-ghost" id="cancelSigBtn">Withdraw</button></div>` : (!iSigned ? `<form class="modal-form" id="signSigForm"><div class="field-group"><label class="field-label" for="mySigInput">Type your signature (${escapeHtml(state.user.name)})</label><input id="mySigInput" class="text-input" required placeholder="Type your name/nickname to sign independently"/></div><button type="submit" class="btn-primary">Sign Agreement</button></form>` : `<p class="field-hint">You signed! Waiting for ${escapeHtml(partner.name)}'s signature to complete ${escapeHtml(sig.ref)}.</p>`))}`;
    const rb = $("reportSigBtn"); if (rb && !sigRep) rb.addEventListener("click", () => { closeNiaSigModal(); openReportModal("signature", sig.ref, `Nia Signature ${sig.ref}`); });
    const eb = $("editSigBtn"); if (eb) eb.addEventListener("click", () => renderNiaSigModal(tid, true));
    const ab = $("agreeSigBtn"); if (ab) ab.addEventListener("click", () => { sig.agreedBy = [...new Set([...sig.agreedBy, em])]; sig.confirmedBy = [...new Set([...sig.confirmedBy, em])]; sig.status = "ready_to_sign"; state.signatures[tid] = sig; safeStorage.set(KEYS.signatures, state.signatures); addNotification(partner.email, { type:"sig", category:"calls", text:`${state.user.name} agreed to Nia Signature (${sig.ref}). Ready to sign!`, targetTab:"inbox", threadId:tid }); renderNiaSigModal(tid); renderDashboard(); });
    const cb = $("cancelSigBtn"); if (cb) cb.addEventListener("click", () => { delete state.signatures[tid]; safeStorage.set(KEYS.signatures, state.signatures); closeNiaSigModal(); renderDashboard(); showToast("Nia Signature cancelled."); });
    const sf = $("signSigForm"); if (sf) sf.addEventListener("submit", e => { e.preventDefault(); const sName = $("mySigInput").value.trim(); if (!sName) return; sig.signatures[em] = { name:sName, signedAt:Date.now() }; if (sig.signatures[partner.email.toLowerCase()]) sig.status = "completed"; state.signatures[tid] = sig; safeStorage.set(KEYS.signatures, state.signatures); addNotification(partner.email, { type:"sig", category:"calls", text: sig.status==="completed" ? `Nia Signature ${sig.ref} is now completed by both members!` : `${state.user.name} signed Nia Signature ${sig.ref}. Waiting for your signature.`, targetTab:"inbox", threadId:tid }); renderNiaSigModal(tid); renderDashboard(); showToast(sig.status==="completed" ? `Agreement ${sig.ref} completed!` : "Signature recorded."); });
  }

  /* PRESENCE, LIKES, FAVOURITES & CLEAN 3-ITEM HEADERS */
  let lastAct = Date.now();
  function updatePresence(on) {
    if (!state.user) return; const now = Date.now(); state.user.isOnline = on; state.user.lastSeenAt = now; safeStorage.setSession(KEYS.user, state.user);
    state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])).map(a => a.email === state.user.email ? { ...a, isOnline:on, lastSeenAt:now } : a); safeStorage.set(KEYS.accounts, state.accounts);
    state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, [])).map(i => i.authorEmail === state.user.email ? { ...i, isOnline:on, lastSeenAt:now, privacy:state.user.privacy } : i); safeStorage.set(KEYS.customIntros, state.customIntros);
  }
  ["pointerdown","keydown","scroll"].forEach(ev => window.addEventListener(ev, () => { lastAct = Date.now(); if (state.user && !state.user.isOnline && document.visibilityState === "visible") { updatePresence(true); renderSections(); renderNearbyResults(); } }, { passive:true }));
  document.addEventListener("visibilitychange", () => { if (!state.user) return; if (document.visibilityState === "hidden") updatePresence(false); else { lastAct = Date.now(); updatePresence(true); } renderSections(); renderNearbyResults(); });
  window.addEventListener("pagehide", () => { if (state.user) updatePresence(false); });
  setInterval(() => { if (!state.user) return; if (document.visibilityState === "hidden" || Date.now() - lastAct > 12e4) { if (state.user.isOnline) { updatePresence(false); renderSections(); renderNearbyResults(); } } else updatePresence(true); }, 3e4);

  function formatLastSeen(ts) { if (!ts) return "Offline"; const m = Math.floor(Math.max(0, Date.now() - ts) / 6e4); if (m < 2) return "Last seen just now"; if (m < 60) return `Last seen ${m}m ago`; const h = Math.floor(m / 60); if (h < 24) return `Last seen ${h}h ago`; const d = Math.floor(h / 24); return d === 1 ? "Last seen yesterday" : `Last seen ${d}d ago`; }
  function getPresenceHtml(rec) { const em = rec.email || rec.authorEmail; const s = (em && state.accounts.find(x => x.email === em.toLowerCase())) || rec; const p = s.privacy || { showOnlineStatus:true, showLastSeen:true }; if (isUserGenuinelyOnline(s)) return p.showOnlineStatus === false ? "" : `<span class="presence-pill is-online"><span class="presence-dot"></span>Online</span>`; return p.showLastSeen === false ? "" : `<span class="presence-pill">${escapeHtml(formatLastSeen(s.lastSeenAt))}</span>`; }

  const getUserLikedIds = () => state.user ? new Set(state.likesByUser[state.user.email] || []) : new Set();
  const getUserFavIds = () => state.user ? (state.favouritesByUser[state.user.email] || []) : [];
  const isFavourited = k => getUserFavIds().includes(String(k).toLowerCase());
  function toggleFavourite(intro) {
    const k = resolveIntroEmail(intro);
    if (!state.user) { state.pendingAction = { type:"favourite", introId:intro.id || k, memberKey:k }; openSignInModal(`Sign in to save ${intro.name} to My Favourites privately.`); return; }
    const em = state.user.email, set = new Set(state.favouritesByUser[em] || []);
    if (set.has(k)) { set.delete(k); showToast(`${intro.name} removed from My Favourites.`); } else { set.add(k); showToast(`${intro.name} added to My Favourites (private).`); }
    state.favouritesByUser[em] = [...set]; safeStorage.set(KEYS.favourites, state.favouritesByUser); renderHeaderAuth(); renderSections(); renderNearbyResults(); if (state.currentPage === "dashboard") renderDashboard();
  }

  function performSignOut() {
    updatePresence(false); state.user = null; state.activeReplyId = null; state.isEditingMyIntro = false; state.mobileChatOpen = false;
    safeStorage.removeSession(KEYS.user); safeStorage.remove(KEYS.user);
    if (state.currentPage === "dashboard") navigateTo("meet");
    renderHeaderAuth(); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); showToast("You have signed out.");
  }

  function renderAppHeaderNav(el, mode) {
    if (!el) return;
    const u = unreadNotifsCount(), loggedIn = Boolean(state.user);
    el.innerHTML = `${loggedIn ? `<button type="button" class="pill-action-btn" data-gn>&#128276; ${u>0?`<span class="notif-badge">${u}</span>`:""}</button>${mode==="meet"?`<button type="button" class="auth-join-btn" data-gd>Dashboard</button>`:`<button type="button" class="auth-join-btn" data-gm>Meet &amp; Date</button>`}` : `<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}
      <div class="app-menu-wrap" style="position:relative;">
        <button type="button" class="menu-toggle" data-mt style="width:40px;height:40px;font-size:1.15rem;">&#9776;</button>
        <nav class="nav-drawer app-drawer" data-dr>
          <ul class="nav-list">
            <li><a href="#home" class="nav-link" data-gh>Homepage</a></li>
            <li><a href="#about" class="nav-link" data-ip="about">About Us</a></li>
            <li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li>
            <li><a href="#safety" class="nav-link" data-ip="safety">Safety &amp; Privacy</a></li>
            <li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li>
            <li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>
            ${loggedIn?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}
          </ul>
        </nav>
      </div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const was = dr.classList.contains("is-open"); closeAllMenus(); if (!was) dr.classList.add("is-open"); });
    el.querySelector("[data-gh]").addEventListener("click", e => { e.preventDefault(); navigateTo("home"); });
    el.querySelectorAll("[data-ip]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); navigateTo("info", a.getAttribute("data-ip")); }));
    el.querySelector("[data-inst]").addEventListener("click", handleInstallAppClick);
    if (loggedIn) {
      el.querySelector("[data-gn]").addEventListener("click", () => { state.activeDashTab = "notifications"; navigateTo("dashboard"); });
      const gd = el.querySelector("[data-gd]"); if (gd) gd.addEventListener("click", () => { state.mobileChatOpen = false; navigateTo("dashboard"); });
      const gm = el.querySelector("[data-gm]"); if (gm) gm.addEventListener("click", () => navigateTo("meet"));
      el.querySelector("[data-so]").addEventListener("click", performSignOut);
    } else {
      el.querySelector("[data-si]").addEventListener("click", () => { state.pendingAction = null; openSignInModal("Sign in to open your Member Dashboard."); });
      el.querySelector("[data-jn]").addEventListener("click", () => { state.pendingAction = null; openRegisterModal("Create an account (18+ only) to get started."); });
    }
  }
  function renderHeaderAuth() {
    renderAppHeaderNav($("authNavMeet"), "meet"); renderAppHeaderNav($("authNavDash"), "dash");
    const loggedIn = Boolean(state.user);
    $("homeHeaderAuthBtn").textContent = loggedIn ? `Hi, ${state.user.name} · Dashboard` : "Sign In";
    $("homeMenuSignInItem").hidden = loggedIn; $("homeMenuRegItem").hidden = loggedIn; $("homeMenuDashItem").hidden = !loggedIn; $("homeMenuOutItem").hidden = !loggedIn;
  }

  function switchMeetTab(t, fromHistory = false) {
    state.meetTab = t;
    document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t));
    $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabMingle").hidden = t !== "mingle"; $("meetTabWave").hidden = t !== "wave";
    if (t === "nearby") renderNearbyResults();
    if (t === "mingle") { syncDefaultCounties(); renderMingle(); }
    if (t === "wave") { syncDefaultCounties(); renderWaveSection(); }
    if (!fromHistory && state.currentPage === "meet") pushAppHistory();
  }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));

  /* INTRODUCTIONS (UNIFIED FILTER + EXPIRY) */
  const getMyExistingIntro = () => state.user ? state.customIntros.find(i => i.authorEmail && i.authorEmail.toLowerCase() === state.user.email.toLowerCase()) : null;
  const getAllIntros = (incPaused = false) => { const bl = getBlockedSet(), now = Date.now(); return [...state.customIntros, ...INITIAL_INTROS].filter(i => { if (!incPaused && i.expiresAt && now > i.expiresAt) return false; const em = resolveIntroEmail(i), acc = getMemberAccount(em), isPausedAll = Boolean(acc && acc.pausedAll); return (incPaused || (!i.paused && !isPausedAll)) && !bl.has(em) && (!state.user || !isBlockedBetween(state.user.email, em)); }).sort((a, b) => b.publishedAt - a.publishedAt); };
  const matchesAge = (a, r) => r === "any" ? true : r === "18-24" ? (a >= 18 && a <= 24) : r === "25-29" ? (a >= 25 && a <= 29) : r === "30-35" ? (a >= 30 && a <= 35) : a >= 36;
  const matchesQuickVibe = i => { if (state.introOnlineOnly && !isUserGenuinelyOnline(i)) return false; if (state.vibeChip === "all") return true; const t = String(i.text || "").toLowerCase(); if (state.vibeChip === "no strings") return t.includes("no strings") || t.includes("hot night"); if (state.vibeChip === "tonight") return t.includes("tonight") || t.includes("late") || t.includes("come over"); return true; };
  const matchesUnifiedFilter = i => { if (!matchesQuickVibe(i)) return false; const f = state.introFilter; if (!matchesAge(i.age, f.age)) return false; if (f.kw) { const hay = [i.text||"", i.name||"", i.meetingLocation||"", i.area||"", i.county||""].join(" ").toLowerCase(); if (!hay.includes(f.kw.toLowerCase())) return false; } if (f.county !== "all" && G.normalizeCountyName(i.county) !== f.county) return false; const q = f.area.trim().toLowerCase(); return q ? [i.area || "", i.legacySubcounty || ""].join(" ").toLowerCase().includes(q) : true; };
  const getPreviewText = t => { if (t.length <= 215) return { preview:t, truncated:false }; const s = t.slice(0,215), ls = s.lastIndexOf(" "); return { preview:(ls > 120 ? s.slice(0,ls) : s).trim() + "...", truncated:true }; };
  const renderMeetingDetails = (loc, dt) => { const l = (loc||"").trim(), d = (dt||"").trim(); return (!l && !d) ? "" : `<div class="meeting-details-box">${l?`<span class="meeting-detail-item"><strong>Location:</strong> ${escapeHtml(l)}</span>`:""}${d?`<span class="meeting-detail-item"><strong>Proposed meeting time:</strong> ${escapeHtml(d)}</span>`:""}</div>`; };
  const isItemReported = (t, id) => state.moderationReports.some(r => r.targetType === t && r.targetId === id);

  function renderIntroCard(item, distanceBadgeHtml = "") {
    const recEmail = resolveIntroEmail(item), acc = getMemberAccount(recEmail) || item, cardId = item.id || recEmail, cardText = item.text || "Available nearby · Photos upon request only.";
    const exp = state.expandedTextIds.has(cardId), { preview, truncated } = getPreviewText(cardText), disp = exp || !truncated ? cardText : preview;
    const myLikes = state.user ? getUserLikedIds() : null, liked = Boolean(myLikes && (myLikes.has(recEmail) || (item.id && myLikes.has(item.id))));
    const faved = state.user && isFavourited(recEmail), replyOpen = state.user && state.activeReplyId === cardId, rep = isItemReported("introduction", cardId), messagedTid = hasMessagedMember(recEmail);
    const isFresh = item.publishedAt && (Date.now() - item.publishedAt) < 86400000, canWave = isUserGenuinelyOnline(acc) && acc.allowWaves !== false && (!state.user || state.user.email.toLowerCase() !== recEmail);

    const card = document.createElement("article"); card.className = `intro-card${state.highlightedId===cardId?" is-highlighted":""}`; card.dataset.introId = cardId;
    card.innerHTML = `<div class="intro-profile-zone" data-act="prof" title="Click to view ${escapeHtml(item.name)}'s profile">
        <div class="intro-meta">
          <div><button type="button" class="intro-author-btn">${escapeHtml(item.name)}, ${item.age}</button><span class="hover-view-hint">View Profile &rarr;</span><div class="intro-sub-row"><span class="intro-location-line">${escapeHtml(G.formatAuthorLocation(item))}</span>${getVerificationBadgeHtml(recEmail)}${isFresh?`<span class="fresh-pill">Active Today</span>`:""}${distanceBadgeHtml}${getPresenceHtml(item)}</div></div>
          <div style="display:flex;align-items:center;gap:6px;">${messagedTid?`<button type="button" class="messaged-pill" data-act="go-msg">Messaged &#10003;</button>`:""}<span class="intro-published">${item.publishedAt?escapeHtml(formatRelativeTime(item.publishedAt)):"Member"}</span></div>
        </div>
        <p class="intro-text${!item.text?" is-placeholder":""}">${escapeHtml(disp)}</p>
      </div>
      ${truncated?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less":"Read More"}</button>`:""}
      ${renderMeetingDetails(item.meetingLocation,item.meetingDateTime)}
      ${state.justMessagedCardId === cardId ? `<div style="margin:6px 0;"><button type="button" class="messaged-pill" data-act="go-msg">Message sent — Open in Inbox &rarr;</button></div>` : ""}
      <div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button>${canWave?`<button type="button" class="action-btn" data-act="wave">&#128075; Wave</button>`:""}<button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Favourited":"&#9734; Favourite"}</button></div><div class="actions-right"><button type="button" class="report-btn${rep?" is-reported":""}" data-act="rep" ${rep?"disabled":""}>${rep?"Reported &#10003;":"Report"}</button></div></div>
      ${replyOpen?`<form class="reply-box" data-act="srep"><span class="reply-box-title">Private reply to ${escapeHtml(item.name)}</span><p class="reply-privacy-note">Delivered privately to ${escapeHtml(item.name)}'s Inbox.</p><textarea class="textarea-input" rows="2" placeholder="Write a warm, respectful message..." required></textarea><p class="form-error" data-act="rerr"></p><div class="reply-box-actions"><button type="submit" class="btn-primary" data-act="rbtn">Send Private Message</button><button type="button" class="btn-ghost" data-act="crep">Cancel</button></div></form>`:""}`;
    card.querySelector('[data-act="prof"]').addEventListener("click", e => { if (e.target.closest('[data-act="go-msg"]')) return; openMemberProfileModal({ ...acc, ...item, id:cardId }); });
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal({ ...acc, ...item, id:cardId }));
    const rmb = card.querySelector('[data-act="rm"]'); if (rmb) rmb.addEventListener("click", () => { exp ? state.expandedTextIds.delete(cardId) : state.expandedTextIds.add(cardId); renderSections(); renderNearbyResults(); });
    card.querySelectorAll('[data-act="go-msg"]').forEach(gm => gm.addEventListener("click", e => { e.stopPropagation(); state.activeThreadId = messagedTid || state.justMessagedTid; state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
    card.querySelector('[data-act="like"]').addEventListener("click", () => { toggleMemberLike({ ...item, id:cardId, authorEmail:recEmail }); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="reply"]').addEventListener("click", () => handleReplyClick({ ...item, id:cardId, authorEmail:recEmail }));
    const wb = card.querySelector('[data-act="wave"]'); if (wb) wb.addEventListener("click", () => sendDirectWave(acc));
    card.querySelector('[data-act="fav"]').addEventListener("click", () => toggleFavourite({ ...item, id:cardId, authorEmail:recEmail }));
    const rb = card.querySelector('[data-act="rep"]'); if (!rep) rb.addEventListener("click", () => openReportModal("introduction", cardId, `${item.name}'s profile/intro`));
    const rf = card.querySelector('[data-act="srep"]');
    if (rf) {
      rf.querySelector('[data-act="crep"]').addEventListener("click", () => { state.activeReplyId = null; renderSections(); renderNearbyResults(); });
      rf.addEventListener("submit", e => {
        e.preventDefault(); if (state.isSendingMessage) return;
        const ta = rf.querySelector("textarea"), err = rf.querySelector('[data-act="rerr"]'), btn = rf.querySelector('[data-act="rbtn"]'), m = ta.value.trim();
        if (!m) { err.textContent = "Please write a message first."; err.classList.add("is-visible"); return; }
        state.isSendingMessage = true; btn.disabled = true; btn.textContent = "Sending...";
        const res = sendPrivateMessage({ recipientEmail:recEmail, recipientProfile:acc, text:m, nonce:"n_"+Date.now() });
        state.isSendingMessage = false; btn.disabled = false; btn.textContent = "Send Private Message";
        if (!res.ok) { err.textContent = res.error; err.classList.add("is-visible"); return; }
        state.activeReplyId = null; state.justMessagedCardId = cardId; state.justMessagedTid = res.threadId;
        renderSections(); renderNearbyResults(); showToast(`Message sent to ${item.name}'s Inbox.`);
        setTimeout(() => { if (state.justMessagedCardId === cardId) { state.justMessagedCardId = null; renderSections(); renderNearbyResults(); } }, 6000);
      });
    }
    return card;
  }

  function renderUnifiedFilterBar() {
    const f = state.introFilter, hkw = Boolean(f.kw.trim()), ha = f.age !== "any", hco = f.county !== "all", hr = Boolean(f.area.trim()), bar = $("introActiveFilterBar");
    if (!hkw && !ha && !hco && !hr) { bar.hidden = true; return; }
    const p = []; if (hkw) p.push(`"${f.kw.trim()}"`); if (ha) p.push(`Age: ${f.age}`); if (hco) p.push(`County: ${G.formatCountyLabel(f.county)}`); if (hr) p.push(`Area: "${f.area.trim()}"`);
    $("introActiveFilterSummary").textContent = `Active filters: ${p.join(" · ")}`; bar.hidden = false;
  }
  function renderSingleSection(g, listEl, cntEl, lmWrap, lmBtn) {
    const all = getAllIntros().filter(i => G.normalizeGender(i.gender) === g && matchesUnifiedFilter(i)), vis = all.slice(0, state.limits[g]);
    cntEl.textContent = all.length; listEl.innerHTML = "";
    if (!all.length) { const lbl = g === "male" ? "Men's" : "Women's"; listEl.innerHTML = `<div class="section-empty-box"><p>No ${lbl.toLowerCase()} introductions match these filters.</p><button type="button" class="clear-filters-btn" data-rst="${g}">Reset Filters</button></div>`; listEl.querySelector(`[data-rst="${g}"]`).addEventListener("click", clearIntroFilters); lmWrap.hidden = true; return; }
    vis.forEach(i => listEl.appendChild(renderIntroCard(i)));
    const rem = all.length - vis.length; lmWrap.hidden = rem <= 0; if (rem > 0) lmBtn.textContent = `Show More (${rem} remaining)`;
  }
  function renderSections() {
    const loggedIn = Boolean(state.user); $("guestGenderBar").hidden = loggedIn;
    $("introOnlineOnlyBtn").classList.toggle("is-active", state.introOnlineOnly);
    document.querySelectorAll("[data-vibe-chip]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-vibe-chip") === state.vibeChip));
    document.querySelectorAll("[data-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-guest-gender") === state.guestGender));
    renderUnifiedFilterBar();
    if (loggedIn) { const ug = G.normalizeGender(state.user.gender); $("menSection").hidden = ug === "male"; $("womenSection").hidden = ug === "female"; }
    else if (state.guestGender !== "all") { $("menSection").hidden = state.guestGender !== "male"; $("womenSection").hidden = state.guestGender !== "female"; }
    else { $("menSection").hidden = false; $("womenSection").hidden = false; }
    if (!$("menSection").hidden) renderSingleSection("male",$("menList"),$("menCount"),$("menLoadMoreWrap"),$("menLoadMoreBtn"));
    if (!$("womenSection").hidden) renderSingleSection("female",$("womenList"),$("womenCount"),$("womenLoadMoreWrap"),$("womenLoadMoreBtn"));
  }
  function clearIntroFilters() { state.limits.male = PAGE_SIZE; state.limits.female = PAGE_SIZE; state.introFilter = { kw:"", age:"any", county:"all", area:"" }; $("introKeywordFilter").value = ""; $("introAgeFilter").value = "any"; $("introCountyFilter").value = "all"; $("introAreaFilter").value = ""; $("introCountyFilter").dispatchEvent(new Event("change")); renderSections(); }
  $("toggleIntroFiltersBtn").addEventListener("click", () => { $("introFilterPanel").hidden = !$("introFilterPanel").hidden; });
  $("introFilterForm").addEventListener("submit", e => { e.preventDefault(); state.limits.male = PAGE_SIZE; state.limits.female = PAGE_SIZE; state.introFilter = { kw:$("introKeywordFilter").value.trim(), age:$("introAgeFilter").value, county:$("introCountyFilter").value, area:$("introAreaFilter").value.trim() }; renderSections(); });
  $("introClearFiltersBtn").addEventListener("click", clearIntroFilters); $("introClearBarBtn").addEventListener("click", clearIntroFilters);
  document.querySelectorAll("[data-vibe-chip]").forEach(b => b.addEventListener("click", () => { state.vibeChip = b.getAttribute("data-vibe-chip"); renderSections(); }));
  $("introOnlineOnlyBtn").addEventListener("click", () => { state.introOnlineOnly = !state.introOnlineOnly; renderSections(); });
  document.querySelectorAll("[data-guest-gender]").forEach(b => b.addEventListener("click", () => { state.guestGender = b.getAttribute("data-guest-gender"); renderSections(); }));
  $("menLoadMoreBtn").addEventListener("click", () => { state.limits.male += PAGE_SIZE; renderSections(); });
  $("womenLoadMoreBtn").addEventListener("click", () => { state.limits.female += PAGE_SIZE; renderSections(); });

  /* MOOD COMPOSER + EXPIRY */
  const formatMeetingDT = v => { if (!v) return ""; const d = new Date(v); return isNaN(d.getTime()) ? v : d.toLocaleString("en-KE", { weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", hour12:true }); };
  const saveDraft = () => safeStorage.set(KEYS.moodDraft, { templateId:state.selectedTemplateId, customMessage:state.customMessage, meetingLocation:state.meetingLocation, meetingDateTime:state.meetingDateTime, duration:state.duration });
  $("toggleMoodComposerBtn").addEventListener("click", () => { state.composerOpen = !state.composerOpen; renderMoodArea(); });

  function renderMoodArea() {
    const existing = getMyExistingIntro(); $("moodPrivacyBanner").hidden = !state.user;
    if (state.user && existing && !state.isEditingMyIntro) {
      $("moodSectionBadge").textContent = "Your Story"; $("moodSectionTitle").textContent = "You have shared your introduction";
      $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true;
      $("myStoryPreviewText").textContent = existing.text;
      const isExpired = Boolean(existing.expiresAt && Date.now() > existing.expiresAt), isPaused = existing.paused || state.user.pausedAll;
      $("myStoryStatusPill").textContent = isExpired ? "Expired (Tap Edit to Refresh)" : (isPaused ? "Paused (Hidden)" : "Live");
      $("myStoryStatusPill").classList.toggle("is-paused", isExpired || isPaused);
      $("myStoryMeetingDetails").innerHTML = renderMeetingDetails(existing.meetingLocation, existing.meetingDateTime);
      return;
    }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro;
    $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Your Vibe";
    $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro;
    $("moodSectionBadge").textContent = state.isEditingMyIntro ? "Editing Your Introduction" : "Your Vibe";
    $("moodSectionTitle").textContent = state.isEditingMyIntro ? "Edit your introduction" : "What are you in the mood for?";
    $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen);
    $("publishIntroBtn").textContent = state.isEditingMyIntro ? "Save Changes" : "Publish introduction";
    if (!$("moodComposerBody").hidden) { renderMoodGrid(); renderMoodPreview(); }
  }
  function renderMoodGrid() {
    $("moodGrid").innerHTML = "";
    MOOD_TEMPLATES.forEach(tpl => {
      const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button";
      b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`;
      b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":tpl.isCustom?"Write":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}${tpl.subtext?`<span class="mood-card-sub">${escapeHtml(tpl.subtext)}</span>`:""}</div>`;
      b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; $("customMessageError").classList.remove("is-visible"); saveDraft(); renderMoodGrid(); renderMoodPreview(); if (tpl.isCustom) setTimeout(() => $("customMessageInput").focus(), 70); else $("previewPanel").scrollIntoView({ behavior:"smooth", block:"nearest" }); });
      $("moodGrid").appendChild(b);
    });
  }
  function renderMoodPreview() {
    const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) { $("moodFollowup").hidden = true; return; }
    $("moodFollowup").hidden = false; const isC = Boolean(sel.isCustom); $("customMessagePanel").hidden = !isC; $("customMessageInput").value = state.customMessage; $("customCharCount").textContent = `${state.customMessage.length} / 600`;
    $("meetingLocationInput").value = state.meetingLocation; $("meetingDateTimeInput").value = state.meetingDateTime; $("clearMeetingDateTimeBtn").hidden = !state.meetingDateTime; $("introDurationSelect").value = state.duration || "7d";
    const t = state.user ? `${escapeHtml(state.user.name)}, ${state.user.age}` : "Your Nickname, Age", l = state.user ? escapeHtml(G.formatAuthorLocation(state.user)) : "Your County · Your Area (optional)", cTrim = state.customMessage.trim(), msg = isC ? (cTrim || "Your custom message will appear here as you type...") : sel.text;
    $("previewPublicCard").innerHTML = `<div class="intro-meta"><div><div class="intro-author-btn" style="cursor:default;text-decoration:none;">${t}</div><div class="intro-sub-row"><span class="intro-location-line">${l}</span></div></div><span class="intro-published">Just now</span></div><p class="intro-text${isC&&!cTrim?" is-placeholder":""}">${escapeHtml(msg)}</p>${renderMeetingDetails(state.meetingLocation,formatMeetingDT(state.meetingDateTime))}`;
  }
  function resetMoodBuilder() { state.selectedTemplateId = null; state.customMessage = ""; state.meetingLocation = ""; state.meetingDateTime = ""; state.duration = "7d"; state.composerOpen = false; $("customMessageInput").value = ""; $("customMessageError").classList.remove("is-visible"); $("meetingLocationInput").value = ""; $("meetingDateTimeInput").value = ""; safeStorage.remove(KEYS.moodDraft); }
  function startEditingExistingStory() { const ex = getMyExistingIntro(); if (!ex) return; state.isEditingMyIntro = true; state.composerOpen = true; state.selectedTemplateId = ex.templateId || "custom"; if (state.selectedTemplateId === "custom") state.customMessage = ex.text; state.meetingLocation = ex.meetingLocation || ""; state.meetingDateTime = ex.rawMeetingDateTime || ""; state.duration = ex.duration || "7d"; renderMoodArea(); $("moodSection").scrollIntoView({ behavior:"smooth", block:"start" }); }
  $("editExistingStoryBtn").addEventListener("click", startEditingExistingStory); $("manageStoryInDashBtn").addEventListener("click", () => { state.activeDashTab = "myintros"; navigateTo("dashboard"); });
  $("cancelEditIntroBtn").addEventListener("click", () => { state.isEditingMyIntro = false; resetMoodBuilder(); renderMoodArea(); });

  function publishSelectedIntroduction(payload) {
    if (state.isPublishing) return; let msg = "";
    if (payload.templateId === "custom") { msg = (payload.customMessage || "").trim(); if (msg.length < 15 || G.containsBlockedContactInfo(msg)) return; }
    else { const tpl = MOOD_TEMPLATES.find(t => t.id === payload.templateId); if (!tpl) return; msg = tpl.text; }
    state.isPublishing = true; $("publishIntroBtn").disabled = true; $("publishIntroBtn").textContent = "Saving...";
    const g = G.normalizeGender(state.user.gender), now = Date.now(), dur = payload.duration || "7d";
    const expiresAt = dur === "24h" ? now + 864e5 : dur === "3d" ? now + 2592e5 : dur === "7d" ? now + 6048e5 : null;
    state.customIntros = migrateArr(KEYS.customIntros, safeStorage.get(KEYS.customIntros, []));
    const exIdx = state.customIntros.findIndex(i => i.authorEmail && i.authorEmail.toLowerCase() === state.user.email.toLowerCase());
    const entry = { id:exIdx>=0?state.customIntros[exIdx].id:"custom_"+now, memberId:state.user.email, gender:g, name:state.user.name, age:Number(state.user.age), county:G.normalizeCountyName(state.user.county), area:(state.user.area||"").trim(), authorEmail:state.user.email, discoveryCoords:state.user.discoveryCoords||null, verified:Boolean(state.user.verified), allowWaves:state.user.allowWaves!==false, isOnline:true, lastSeenAt:now, privacy:state.user.privacy||{showOnlineStatus:true,showLastSeen:true,allowNearbyDiscovery:true,hideFromNearby:false}, paused:exIdx>=0?Boolean(state.customIntros[exIdx].paused):Boolean(state.user.pausedAll), publishedAt:now, duration:dur, expiresAt, templateId:payload.templateId, rawMeetingDateTime:payload.meetingDateTime||"", meetingLocation:(payload.meetingLocation||"").trim(), meetingDateTime:formatMeetingDT(payload.meetingDateTime), text:msg };
    if (exIdx >= 0) state.customIntros[exIdx] = entry; else state.customIntros.unshift(entry);
    safeStorage.set(KEYS.customIntros, state.customIntros); state.isEditingMyIntro = false; resetMoodBuilder(); renderMoodArea(); renderSections(); renderHeaderAuth();
    showToast(exIdx >= 0 ? "Your introduction has been updated!" : `Published to ${g==="male"?"Men's":"Women's"} Introductions!`);
    setTimeout(() => { state.isPublishing = false; $("publishIntroBtn").disabled = false; $("publishIntroBtn").textContent = "Publish introduction"; }, 600);
  }
  $("customMessageInput").addEventListener("input", () => { state.customMessage = $("customMessageInput").value; $("customMessageError").classList.remove("is-visible"); saveDraft(); renderMoodPreview(); });
  $("meetingLocationInput").addEventListener("input", () => { state.meetingLocation = $("meetingLocationInput").value; saveDraft(); renderMoodPreview(); });
  $("meetingDateTimeInput").addEventListener("input", () => { state.meetingDateTime = $("meetingDateTimeInput").value; saveDraft(); renderMoodPreview(); });
  $("introDurationSelect").addEventListener("change", () => { state.duration = $("introDurationSelect").value; saveDraft(); });
  $("clearMeetingDateTimeBtn").addEventListener("click", () => { state.meetingDateTime = ""; $("meetingDateTimeInput").value = ""; saveDraft(); renderMoodPreview(); });
  $("cancelMoodSelectionBtn").addEventListener("click", () => { resetMoodBuilder(); renderMoodArea(); showToast("Selection cleared."); });
  $("editSelectionBtn").addEventListener("click", () => $("moodGrid").scrollIntoView({ behavior:"smooth", block:"center" }));
  $("changeDetailsBtn").addEventListener("click", () => { $("meetingDetailsPanel").scrollIntoView({ behavior:"smooth", block:"center" }); setTimeout(() => $("meetingLocationInput").focus(), 180); });
  $("publishIntroBtn").addEventListener("click", () => {
    if (state.isPublishing) return; if (!state.selectedTemplateId) { showToast("Please select an option first."); return; }
    if (state.selectedTemplateId === "custom") { const tr = state.customMessage.trim(); if (tr.length < 15) { $("customMessageError").textContent = "Please write at least 15 characters."; $("customMessageError").classList.add("is-visible"); $("customMessageInput").focus(); return; } if (G.containsBlockedContactInfo(tr)) { $("customMessageError").textContent = "Phone numbers (including spelled words), emails, and links are blocked on public posts."; $("customMessageError").classList.add("is-visible"); $("customMessageInput").focus(); return; } }
    const pl = { templateId:state.selectedTemplateId, customMessage:state.customMessage.trim(), meetingLocation:state.meetingLocation.trim(), meetingDateTime:state.meetingDateTime, duration:state.duration };
    if (!state.user) { state.pendingAction = { type:"publish_template", payload:pl }; openSignInModal("Sign in or create an account to publish your introduction."); return; }
    publishSelectedIntroduction(pl);
  });

  /* PEOPLE NEAR YOU (FIXED LOGGED-OUT DISPLAY + COMPACT STRIP + BADOO GRID) */
  function getAllNearbyMembers() {
    const bl = getBlockedSet(), map = new Map();
    [...state.accounts, ...INITIAL_NEARBY_MEMBERS, ...INITIAL_INTROS].forEach(r => { const em = (r.email || r.authorEmail || "").toLowerCase(); if (!em) return; map.set(em, { ...(map.get(em) || {}), ...r, email:em }); });
    const activeIntros = getAllIntros();
    return [...map.values()].map(m => { const intro = activeIntros.find(i => resolveIntroEmail(i) === m.email); return intro ? { ...m, id:intro.id, text:intro.text, meetingLocation:intro.meetingLocation, meetingDateTime:intro.meetingDateTime, publishedAt:intro.publishedAt } : m; })
      .filter(m => !m.pausedAll && !bl.has(m.email) && (!state.user || (!isBlockedBetween(state.user.email, m.email) && m.email !== state.user.email.toLowerCase())));
  }

  $("toggleNearLocBtn").addEventListener("click", () => { $("nearManualForm").hidden = !$("nearManualForm").hidden; });
  $("closeNearManualBtn").addEventListener("click", () => { $("nearManualForm").hidden = true; });

  function triggerGpsLocation() {
    const err = $("nearGpsError"); err.classList.remove("is-visible");
    if (!navigator.geolocation) { err.textContent = "Geolocation not supported. Tap Explore Location instead."; err.classList.add("is-visible"); return; }
    $("requestGpsBtn").disabled = true; $("requestGpsBtn").textContent = "Locating...";
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude, rev = await G.reverseGeocode(lat, lng);
      state.nearDiscovery = { mode:"gps", coords:{ lat, lng }, label:[rev.area, G.formatCountyLabel(rev.county)].filter(Boolean).join(", "), manualCountry:"Kenya", manualCounty:"", manualArea:"" };
      if (state.user && (!state.user.privacy || state.user.privacy.allowNearbyDiscovery !== false)) { state.user.discoveryCoords = { lat, lng }; saveUserUpdate(); state.customIntros = state.customIntros.map(i => i.authorEmail === state.user.email ? { ...i, discoveryCoords:{ lat, lng } } : i); safeStorage.set(KEYS.customIntros, state.customIntros); }
      $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Use GPS";
      renderNearbyResults(); showToast("Using your current approximate location.");
    }, () => { $("requestGpsBtn").disabled = false; $("requestGpsBtn").textContent = "📍 Use GPS"; err.textContent = "GPS permission denied or requires HTTPS. Use Explore Location instead."; err.classList.add("is-visible"); renderNearbyResults(); }, { enableHighAccuracy:false, timeout:10000, maximumAge:300000 });
  }
  $("requestGpsBtn").addEventListener("click", triggerGpsLocation);
  $("nearManualForm").addEventListener("submit", async e => {
    e.preventDefault(); const err = $("nearManualError"); err.classList.remove("is-visible");
    const county = G.normalizeCountyName($("nearManualCounty").value), area = $("nearManualArea").value.trim();
    if (!county) { err.textContent = "Please select a county."; err.classList.add("is-visible"); return; }
    const geo = await G.geocodeDestination("Kenya", county, area);
    if (!geo) { err.textContent = "Could not resolve coordinates for that destination."; err.classList.add("is-visible"); return; }
    state.limits.nearby = PAGE_SIZE; state.limits.nearPhotos = PHOTO_PAGE_SIZE;
    state.nearDiscovery = { mode:"manual", coords:{ lat:geo.lat, lng:geo.lng }, label:[area, G.formatCountyLabel(county)].filter(Boolean).join(", "), manualCountry:"Kenya", manualCounty:county, manualArea:area };
    $("nearManualForm").hidden = true; renderNearbyResults(); showToast(`Exploring: ${state.nearDiscovery.label} (your profile stays unchanged).`);
  });
  function clearNearbyDestination() { state.limits.nearby = PAGE_SIZE; state.limits.nearPhotos = PHOTO_PAGE_SIZE; state.nearDiscovery = { mode:"none", coords:null, label:"", manualCountry:"Kenya", manualCounty:"", manualArea:"" }; $("nearManualArea").value = ""; renderNearbyResults(); }
  $("nearQuickClearBtn").addEventListener("click", clearNearbyDestination);
  function syncNearFilters() { state.limits.nearby = PAGE_SIZE; state.limits.nearPhotos = PHOTO_PAGE_SIZE; state.nearFilters = { dist:$("nearDistFilter").value, age:$("nearAgeFilter").value, onlineOnly:$("nearOnlineOnlyCheck").checked }; renderNearbyResults(); }
  ["nearDistFilter","nearAgeFilter","nearOnlineOnlyCheck"].forEach(id => $(id).addEventListener("change", syncNearFilters));
  document.querySelectorAll("[data-near-guest-gender]").forEach(b => b.addEventListener("click", () => { state.nearGuestGender = b.getAttribute("data-near-guest-gender"); renderNearbyResults(); }));
  $("nearResetFiltersBtn").addEventListener("click", () => { state.limits.nearby = PAGE_SIZE; state.limits.nearPhotos = PHOTO_PAGE_SIZE; state.nearFilters = { dist:"25", age:"any", onlineOnly:false }; $("nearDistFilter").value = "25"; $("nearAgeFilter").value = "any"; $("nearOnlineOnlyCheck").checked = false; renderNearbyResults(); });
  $("nearPhotoLoadMoreBtn").addEventListener("click", () => { state.limits.nearPhotos += PHOTO_PAGE_SIZE; renderNearbyResults(); });
  $("nearLoadMoreBtn").addEventListener("click", () => { state.limits.nearby += PAGE_SIZE; renderNearbyResults(); });

  function renderNearbyResults() {
    const mode = state.nearDiscovery.mode, origin = state.nearDiscovery.coords || (state.user ? G.resolveMemberCoords(state.user) : null), loggedIn = Boolean(state.user);
    $("nearGuestGenderBar").hidden = loggedIn;
    document.querySelectorAll("[data-near-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-near-guest-gender") === state.nearGuestGender));
    $("nearQuickClearBtn").hidden = mode === "none";
    if (mode === "gps") $("nearActiveModeLabel").innerHTML = `&#128205; <strong>GPS Active:</strong> ${escapeHtml(state.nearDiscovery.label)}`;
    else if (mode === "manual") $("nearActiveModeLabel").innerHTML = `&#9992;&#65039; <strong>Exploring:</strong> ${escapeHtml(state.nearDiscovery.label)} <span class="field-hint">(profile unchanged)</span>`;
    else if (state.user && origin) $("nearActiveModeLabel").innerHTML = `&#128205; <strong>Near:</strong> ${escapeHtml(G.formatCountyLabel(state.user.county))} <span class="field-hint">(tap Use GPS for exact distance)</span>`;
    else $("nearActiveModeLabel").textContent = "Showing nearby previews across Kenya — tap Use GPS or Explore Location.";

    const photoGrid = $("nearPhotoGrid"), listEl = $("nearResultsList");
    if (state.user && state.user.privacy && state.user.privacy.allowNearbyDiscovery === false) {
      $("nearPhotoCount").textContent = "0"; $("nearCount").textContent = "0"; $("nearPhotoLoadMoreWrap").hidden = true; $("nearLoadMoreWrap").hidden = true;
      photoGrid.innerHTML = ""; listEl.innerHTML = `<div class="section-empty-box"><p>Location-based discovery is disabled in Settings.</p><button type="button" class="btn-secondary" id="nearOpenSettings">Enable in Settings</button></div>`;
      $("nearOpenSettings").addEventListener("click", () => { state.activeDashTab = "settings"; navigateTo("dashboard"); }); return;
    }

    const nf = state.nearFilters, targetGender = loggedIn ? (G.normalizeGender(state.user.gender)==="male"?"female":"male") : state.nearGuestGender;
    /* CRITICAL FIX: When origin is null (logged out with no GPS/destination), show all previews instead of 0! */
    const maxKm = (!origin || nf.dist === "any") ? Infinity : Number(nf.dist);
    const activeCounty = mode === "manual" ? state.nearDiscovery.manualCounty : (state.user ? G.normalizeCountyName(state.user.county) : "");

    const allFiltered = getAllNearbyMembers().filter(item => {
      const p = item.privacy || {}; if (p.hideFromNearby || p.allowNearbyDiscovery === false) return false;
      if (nf.onlineOnly && !isUserGenuinelyOnline(item)) return false;
      if (targetGender !== "all" && G.normalizeGender(item.gender) !== targetGender) return false;
      return matchesAge(item.age, nf.age);
    }).map(item => { const mc = G.resolveMemberCoords(item), km = (origin && mc) ? G.haversineKm(origin.lat, origin.lng, mc.lat, mc.lng) : null; return { item, km, online: isUserGenuinelyOnline(item) }; })
      .filter(r => maxKm === Infinity ? true : (r.km !== null ? r.km <= maxKm : Boolean(activeCounty && G.normalizeCountyName(r.item.county) === activeCounty)))
      .sort((a, b) => { if (a.online !== b.online) return a.online ? -1 : 1; if (a.km !== null && b.km !== null) return a.km - b.km; if (a.km !== null) return -1; if (b.km !== null) return 1; return (b.item.publishedAt || 0) - (a.item.publishedAt || 0); });

    const photoMembers = allFiltered.filter(r => Boolean(r.item.profilePhoto) && (r.item.profilePicVisibility === "nearby" || r.item.profilePicVisibility === "members"));
    const visPhotos = photoMembers.slice(0, state.limits.nearPhotos), remPhotos = photoMembers.length - visPhotos.length;
    $("nearPhotoCount").textContent = photoMembers.length; photoGrid.innerHTML = "";
    if (!photoMembers.length) {
      $("nearPhotoLoadMoreWrap").hidden = true;
      photoGrid.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No public nearby photos within ${maxKm===Infinity?"this area":maxKm+" km"}.</p>${maxKm!==Infinity?`<button type="button" class="btn-secondary" id="nearShowAnywhereBtn">Show Anywhere</button>`:""}</div>`;
      if ($("nearShowAnywhereBtn")) $("nearShowAnywhereBtn").addEventListener("click", () => { $("nearDistFilter").value = "any"; syncNearFilters(); });
    } else {
      visPhotos.forEach(({ item, km, online }) => {
        const card = document.createElement("div"); card.className = "badoo-card";
        const showDot = online && (!item.privacy || item.privacy.showOnlineStatus !== false);
        const distTxt = km !== null ? G.formatDistanceLabel(km) : G.formatAuthorLocation(item);
        const canWave = loggedIn && online && item.allowWaves !== false;
        card.innerHTML = `<img src="${item.profilePhoto}" class="badoo-card-img${!loggedIn?" is-blurred":""}" alt="${escapeHtml(item.name)}" loading="lazy"/>
          ${!loggedIn ? `<span class="badoo-lock-pill">&#128274; Sign up free to view</span>` : ""}
          <div class="badoo-overlay">
            <div class="badoo-top-badges">${showDot ? `<span class="badoo-online-badge"><span class="presence-dot" style="background:#fff;"></span>Online</span>` : `<span></span>`}${item.verified ? `<span class="verified-pill">&#10003;</span>` : ""}</div>
            <div class="badoo-name">${loggedIn ? `${escapeHtml(item.name)}, ${item.age}` : `Member, ${item.age}`}</div>
            <div class="badoo-meta">${escapeHtml(distTxt)}</div>
            ${(loggedIn && item.text) ? `<div class="badoo-vibe-tag">${escapeHtml(item.text)}</div>` : ""}
            ${loggedIn ? `<div class="badoo-btn-row">${canWave?`<button type="button" class="badoo-mini-btn is-primary" data-bw>&#128075; Wave</button>`:""}<button type="button" class="badoo-mini-btn" data-bp>Profile</button></div>` : ""}
          </div>`;
        card.addEventListener("click", e => {
          if (!loggedIn) { state.pendingAction = { type:"open_nearby_profile", memberEmail:item.email }; openRegisterModal("Create a free 18+ account to view this member's profile & photo."); return; }
          if (e.target.closest("[data-bw]")) { e.stopPropagation(); sendDirectWave(item); return; }
          openMemberProfileModal(item);
        });
        photoGrid.appendChild(card);
      });
      $("nearPhotoLoadMoreWrap").hidden = remPhotos <= 0; if (remPhotos > 0) $("nearPhotoLoadMoreBtn").textContent = `Show More Photos (${remPhotos} remaining)`;
    }

    const discreetMembers = allFiltered.filter(r => !r.item.profilePhoto || (r.item.profilePicVisibility !== "nearby" && r.item.profilePicVisibility !== "members"));
    const vis = discreetMembers.slice(0, state.limits.nearby), rem = discreetMembers.length - vis.length;
    $("nearCount").textContent = discreetMembers.length; listEl.innerHTML = "";
    if (!discreetMembers.length) { $("nearLoadMoreWrap").hidden = true; listEl.innerHTML = `<div class="section-empty-box"><p>No discreet nearby members within ${maxKm===Infinity?"this area":maxKm+" km"}.</p></div>`; return; }
    vis.forEach(({ item, km }) => { const badge = km !== null ? `<span class="dist-pill">${escapeHtml(G.formatDistanceLabel(km))}</span>` : `<span class="dist-pill is-area">Area match (GPS off)</span>`; listEl.appendChild(renderIntroCard(item, badge)); });
    $("nearLoadMoreWrap").hidden = rem <= 0; if (rem > 0) $("nearLoadMoreBtn").textContent = `Show More (${rem} remaining)`;
  }

  /* MINGLE & DISCUSS (CLEAN CARDS + ALL/JOINED/SAVED + NOTIFY ON REPLY) */
  const getMingleFavIds = () => state.user ? (state.mingleFavs[state.user.email] || []) : [];
  const isMingleFav = tid => getMingleFavIds().includes(tid);
  const getMingleLikes = tid => state.mingleLikes[tid] || [];
  const getGuestSessionId = () => { let id = safeStorage.getSession("nia_guest_id", null); if (!id) { id = "guest_" + Math.random().toString(36).slice(2,8); safeStorage.setSession("nia_guest_id", id); } return id; };
  const myActorKey = () => state.user ? state.user.email.toLowerCase() : getGuestSessionId();

  $("toggleMingleNewBtn").addEventListener("click", () => { if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to start a discussion topic."); return; } $("mingleNewForm").hidden = !$("mingleNewForm").hidden; });
  $("cancelMingleNewBtn").addEventListener("click", () => { $("mingleNewForm").hidden = true; });
  $("mingleNewPicInput").addEventListener("change", () => { $("mingleNewPicCheckWrap").hidden = !$("mingleNewPicInput").files[0]; });
  $("mingleGuestSignIn").addEventListener("click", () => openSignInModal("Sign in to message members privately or attach pictures."));

  function toggleMingleLike(tid) { const key = myActorKey(); state.mingleLikes = safeStorage.get(KEYS.mingleLikes, {}); const arr = new Set(state.mingleLikes[tid] || []); arr.has(key) ? arr.delete(key) : arr.add(key); state.mingleLikes[tid] = [...arr]; safeStorage.set(KEYS.mingleLikes, state.mingleLikes); renderMingle(); }
  function toggleMingleFav(tid) { if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to bookmark discussions."); return; } state.mingleFavs = safeStorage.get(KEYS.mingleFavs, {}); const em = state.user.email.toLowerCase(), arr = new Set(state.mingleFavs[em] || []); if (arr.has(tid)) { arr.delete(tid); showToast("Removed from Saved Discussions."); } else { arr.add(tid); showToast("Discussion saved for fast access!"); } state.mingleFavs[em] = [...arr]; safeStorage.set(KEYS.mingleFavs, state.mingleFavs); renderMingle(); }
  function toggleJoinDiscussion(topic) { const key = myActorKey(); if ((topic.kicked || []).includes(key)) { showToast("You were removed from this discussion by an admin."); return; } topic.participants = topic.participants || [topic.authorEmail]; const set = new Set(topic.participants); if (set.has(key) && key !== topic.authorEmail) { set.delete(key); showToast("Left discussion."); } else { set.add(key); showToast("Joined discussion — you'll get reply alerts!"); } topic.participants = [...set]; safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); }

  $("mingleShowAllBtn").addEventListener("click", () => { state.mingleFilterMode = "all"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowJoinedBtn").addEventListener("click", () => { state.mingleFilterMode = "joined"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowFavsBtn").addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to view your saved discussions."); return; } state.mingleFilterMode = "favs"; state.activeMingleId = null; renderMingle(); });
  $("mingleBackBtn").addEventListener("click", () => { state.activeMingleId = null; pushAppHistory(); renderMingle(); });
  $("mingleSearchInput").addEventListener("input", () => { state.mingleSearch = $("mingleSearchInput").value.trim().toLowerCase(); renderMingle(); });
  $("mingleFilterCounty").addEventListener("change", renderMingle); $("mingleFilterTopic").addEventListener("change", renderMingle);

  $("mingleNewForm").addEventListener("submit", async e => {
    e.preventDefault(); const err = $("mingleNewError"); err.classList.remove("is-visible");
    if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to start a discussion topic."); return; }
    const title = $("mingleNewTitle").value.trim(), body = $("mingleNewBody").value.trim(), picFile = $("mingleNewPicInput").files[0];
    if (G.containsBlockedContactInfo(title + " " + body)) { err.textContent = "Phone numbers (including spelled words), emails, and links are blocked in public discussions."; err.classList.add("is-visible"); return; }
    let photo = "";
    if (picFile) { if (!$("mingleNewPicCheck").checked) { err.textContent = "Please confirm the picture follows safety rules (no nudity, phone numbers, or illegal content)."; err.classList.add("is-visible"); return; } photo = await compressImageFile(picFile); }
    const newId = "mg_" + Date.now();
    state.mingleThreads.unshift({ id:newId, county:G.normalizeCountyName($("mingleNewCounty").value), topic:$("mingleNewTopic").value, authorEmail:state.user.email, authorName:state.user.name, admins:[state.user.email.toLowerCase()], participants:[state.user.email.toLowerCase()], kicked:[], title, body, photo, createdAt:Date.now(), comments:[] });
    safeStorage.set(KEYS.mingle, state.mingleThreads); e.target.reset(); $("mingleNewPicCheckWrap").hidden = true; $("mingleNewForm").hidden = true; syncDefaultCounties();
    state.activeMingleId = newId; pushAppHistory(); renderMingle(); showToast("Discussion started!");
  });

  function renderMingle() {
    const fc = $("mingleFilterCounty").value, ft = $("mingleFilterTopic").value, q = state.mingleSearch, bl = getBlockedSet(), myKey = myActorKey();
    const allThreads = (safeStorage.get(KEYS.mingle, INITIAL_MINGLE)).filter(t => !bl.has(String(t.authorEmail).toLowerCase()) && (!state.user || !isBlockedBetween(state.user.email, t.authorEmail)));
    $("mingleJoinedCount").textContent = allThreads.filter(t => (t.participants || [t.authorEmail]).includes(myKey)).length;
    $("mingleFavCount").textContent = getMingleFavIds().length;
    $("mingleShowAllBtn").classList.toggle("is-active", state.mingleFilterMode === "all"); $("mingleShowJoinedBtn").classList.toggle("is-active", state.mingleFilterMode === "joined"); $("mingleShowFavsBtn").classList.toggle("is-active", state.mingleFilterMode === "favs");

    if (state.activeMingleId) {
      const topic = allThreads.find(x => x.id === state.activeMingleId);
      if (!topic) { state.activeMingleId = null; }
      else {
        $("mingleListView").hidden = true; $("mingleDetailView").hidden = false; $("mingleGuestBar").hidden = Boolean(state.user);
        topic.admins = topic.admins || [topic.authorEmail]; topic.participants = topic.participants || [topic.authorEmail]; topic.kicked = topic.kicked || [];
        const iAmAuthor = Boolean(state.user && state.user.email.toLowerCase() === topic.authorEmail.toLowerCase()), iAmAdmin = Boolean(state.user && (iAmAuthor || topic.admins.includes(state.user.email.toLowerCase())));
        const iJoined = topic.participants.includes(myKey), iKicked = topic.kicked.includes(myKey), comments = (topic.comments || []).filter(c => !bl.has(String(c.authorEmail).toLowerCase()));
        const likes = getMingleLikes(topic.id), iLiked = likes.includes(myKey), iSaved = Boolean(state.user && isMingleFav(topic.id)), tRep = isItemReported("mingle", topic.id);
        const eligibleCoAdmins = topic.participants.filter(p => p !== topic.authorEmail && !p.startsWith("guest_") && p.includes("@") && !topic.kicked.includes(p));
        const savedGuestNick = safeStorage.getSession("nia_guest_nick", ""), savedGuest18 = Boolean(safeStorage.getSession("nia_guest_18", false));

        const det = $("mingleDetailContent");
        det.innerHTML = `<article class="mingle-detail-card">
          <div class="intro-meta">
            <div><h2 style="font-family:Fraunces,serif;font-size:1.35rem;color:var(--plum-deep);">${escapeHtml(topic.title)}</h2>
              <div class="intro-sub-row"><span class="intro-location-line">By ${escapeHtml(topic.authorName)} · ${escapeHtml(G.formatCountyLabel(topic.county))}</span>${getVerificationBadgeHtml(topic.authorEmail)}<span class="cat-pill">${escapeHtml(topic.topic)}</span><span class="presence-pill">&#128101; ${topic.participants.length} participants</span><span class="intro-published">${formatRelativeTime(topic.createdAt)}</span></div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;"><button type="button" class="btn-secondary" id="detShareTopicBtn" style="padding:5px 11px;font-size:.75rem;">&#128279; Share</button><button type="button" class="report-btn${tRep?" is-reported":""}" id="detRepBtn" ${tRep?"disabled":""}>${tRep?"Reported &#10003;":"Report"}</button></div>
          </div>
          <p class="intro-text" style="font-size:.94rem;margin:10px 0 10px;">${escapeHtml(topic.body)}</p>
          ${topic.photo ? `<img src="${topic.photo}" class="mingle-pic-preview" id="detTopicPhoto" alt="Discussion picture"/>` : ""}
          <div class="actions-left" style="padding-bottom:12px;border-bottom:1px solid var(--border-warm);">
            <button type="button" class="btn-primary" id="detJoinBtn" style="padding:6px 14px;font-size:.78rem;">${iJoined?"Joined &#10003;":"Join Discussion"}</button>
            <button type="button" class="action-btn${iLiked?" is-liked":""}" id="detLikeBtn">${iLiked?"&#9829; Liked":"&#9825; Like"} (${likes.length})</button>
            <button type="button" class="action-btn${iSaved?" is-faved":""}" id="detFavBtn">${iSaved?"&#9733; Saved":"&#9734; Save Discussion"}</button>
            ${(!state.user || state.user.email !== topic.authorEmail) ? `<button type="button" class="action-btn action-btn--reply" id="detPmAuthor">Message ${escapeHtml(topic.authorName)} Privately</button>` : ""}
          </div>
          ${iAmAdmin ? `<div class="mingle-admin-bar"><div><strong style="font-size:.82rem;color:var(--plum-deep);">Admin Controls</strong> <span class="field-hint">Remove replies/users, or promote a member as Co-Admin.</span></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${iAmAuthor && eligibleCoAdmins.length ? `<select id="coAdminSelect" class="select-input" style="width:auto;padding:5px 9px;font-size:.76rem;">${eligibleCoAdmins.map(pe=>`<option value="${escapeHtml(pe)}">${escapeHtml((getMemberAccount(pe)?.name)||pe)} ${topic.admins.includes(pe)?"(Co-Admin)":""}</option>`).join("")}</select><button type="button" class="btn-secondary" id="toggleCoAdminBtn" style="padding:5px 10px;font-size:.75rem;">Toggle Co-Admin</button>` : ""}${iAmAuthor ? `<button type="button" class="btn-danger-soft" id="deleteTopicBtn">Remove Topic</button>` : ""}</div></div>` : ""}
          <h3 style="font-family:Fraunces,serif;font-size:1.05rem;color:var(--plum-deep);margin-top:14px;">Replies (${comments.length})</h3>
          <div class="mingle-comment-list">${!comments.length ? `<p class="field-hint">No replies yet — start the conversation below!</p>` : comments.map(c => { const cRep = isItemReported("mingle_comment", c.id), cIsAdmin = topic.admins.includes(String(c.authorEmail).toLowerCase()); return `<div class="mingle-comment"><div class="mingle-comment-top"><strong>${escapeHtml(c.authorName)} ${c.isGuest?`<span class="guest-pill">Guest</span>`:(isMemberVerified(c.authorEmail)?"✓":"")} ${cIsAdmin?`<span class="admin-pill">Admin</span>`:""} <span style="font-weight:400;font-size:.72rem;color:var(--text-muted);">· ${formatRelativeTime(c.createdAt)}</span></strong><div style="display:flex;gap:8px;align-items:center;">${(!c.isGuest && (!state.user || state.user.email !== c.authorEmail)) ? `<button type="button" class="text-link-btn" data-pm-mc="${c.authorEmail}" data-pm-nm="${escapeHtml(c.authorName)}">Message Privately</button>` : ""}${iAmAdmin ? `<button type="button" class="btn-danger-soft" data-rm-mc="${c.id}" data-rm-auth="${escapeHtml(c.authorEmail)}" style="padding:2px 8px;font-size:.7rem;">Remove</button>` : ""}<button type="button" class="report-btn${cRep?" is-reported":""}" data-rep-mc="${c.id}" ${cRep?"disabled":""}>${cRep?"Reported &#10003;":"Report"}</button></div></div><div>${escapeHtml(c.text)}</div>${c.photo?`<img src="${c.photo}" class="mingle-pic-preview" data-zoom-pic="${c.photo}" alt="Reply picture"/>`:""}</div>`; }).join("")}</div>
          ${iKicked ? `<div class="ended-banner">You were removed from this discussion by an admin.</div>` : `<form class="reply-box" id="mingleDetailReplyForm" style="margin-top:14px;">
            ${!state.user ? `<div class="two-col" style="margin-bottom:8px;"><input id="guestReplyName" class="text-input" value="${escapeHtml(savedGuestNick)}" placeholder="Your Guest Nickname" required/><label style="display:flex;align-items:center;gap:6px;font-size:.78rem;font-weight:600;"><input type="checkbox" id="guestAge18Check" ${savedGuest18?"checked":""} required/> I confirm I am 18+</label></div>` : ""}
            <div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="mingleDetailInput" class="text-input" style="flex:1;min-width:190px;" placeholder="Write a reply (no phone numbers, links, or illegal content)..." required/><button type="submit" class="btn-primary">Post Reply</button></div>
            ${state.user ? `<div style="margin-top:8px;"><label class="pill-action-btn" style="cursor:pointer;">&#128247; Attach Picture (No Video)<input type="file" id="mingleReplyPicInput" accept="image/*" hidden/></label> <label id="mingleReplyPicCheckWrap" hidden style="font-size:.74rem;color:var(--plum-main);margin-left:6px;"><input type="checkbox" id="mingleReplyPicCheck"/> Safe image (18+, no nudity/numbers)</label></div>` : ""}
          </form>`}
        </article>`;

        if ($("detTopicPhoto")) $("detTopicPhoto").addEventListener("click", () => openLightbox(topic.photo, topic.title));
        det.querySelectorAll("[data-zoom-pic]").forEach(im => im.addEventListener("click", () => openLightbox(im.getAttribute("data-zoom-pic"), "Discussion picture")));
        const mrp = $("mingleReplyPicInput"); if (mrp) mrp.addEventListener("change", () => { $("mingleReplyPicCheckWrap").hidden = !mrp.files[0]; });
        $("detShareTopicBtn").addEventListener("click", () => shareSiteOrLink(topic.title, `Join this Nia Connect discussion: ${topic.title}`, `${window.location.href.split("#")[0]}#mingle=${topic.id}`));
        $("detJoinBtn").addEventListener("click", () => toggleJoinDiscussion(topic));
        $("detLikeBtn").addEventListener("click", () => toggleMingleLike(topic.id));
        $("detFavBtn").addEventListener("click", () => toggleMingleFav(topic.id));
        if (!tRep) $("detRepBtn").addEventListener("click", () => openReportModal("mingle", topic.id, `Discussion: ${topic.title}`));
        const dtBtn = $("deleteTopicBtn"); if (dtBtn) dtBtn.addEventListener("click", () => openConfirmModal("Remove Discussion?", "Delete this discussion topic?", () => { state.mingleThreads = state.mingleThreads.filter(x => x.id !== topic.id); safeStorage.set(KEYS.mingle, state.mingleThreads); state.activeMingleId = null; pushAppHistory(); renderMingle(); showToast("Discussion removed."); }, "Remove"));
        const tcBtn = $("toggleCoAdminBtn"); if (tcBtn) tcBtn.addEventListener("click", () => { const pe = $("coAdminSelect").value.toLowerCase(); if (topic.admins.includes(pe)) topic.admins = topic.admins.filter(x => x !== pe); else topic.admins.push(pe); safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); showToast("Co-Admin status updated."); });
        const pma = $("detPmAuthor"); if (pma) pma.addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to message privately."); return; } const res = sendPrivateMessage({ recipientEmail:topic.authorEmail, recipientProfile:{ name:topic.authorName, county:topic.county }, text:`Hi ${topic.authorName}, saw your discussion ("${topic.title}").` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
        det.querySelectorAll("[data-pm-mc]").forEach(b => b.addEventListener("click", () => { if (!state.user) { openSignInModal("Sign in to message privately."); return; } const rec = b.getAttribute("data-pm-mc"), nm = b.getAttribute("data-pm-nm"); const res = sendPrivateMessage({ recipientEmail:rec, recipientProfile:{ name:nm, county:topic.county }, text:`Hi ${nm}, saw your reply in "${topic.title}".` }); if (!res.ok) { showToast(res.error); return; } state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); }));
        det.querySelectorAll("[data-rm-mc]").forEach(b => b.addEventListener("click", () => { const cid = b.getAttribute("data-rm-mc"), auth = b.getAttribute("data-rm-auth"); topic.comments = (topic.comments || []).filter(x => x.id !== cid); if (auth && auth !== topic.authorEmail) { topic.participants = (topic.participants || []).filter(p => p !== auth); topic.kicked = [...new Set([...(topic.kicked||[]), auth])]; } safeStorage.set(KEYS.mingle, state.mingleThreads); renderMingle(); showToast("Reply & user removed from this topic."); }));
        det.querySelectorAll("[data-rep-mc]").forEach(b => { if (!b.disabled) b.addEventListener("click", () => openReportModal("mingle_comment", b.getAttribute("data-rep-mc"), "Discussion reply")); });

        const drf = $("mingleDetailReplyForm");
        if (drf) drf.addEventListener("submit", async e => {
          e.preventDefault(); const txt = $("mingleDetailInput").value.trim();
          if (G.containsBlockedContactInfo(txt)) { showToast("Phone numbers, emails, and links are blocked in public discussions."); return; }
          const isGuest = !state.user; let aName = state.user ? state.user.name : ($("guestReplyName").value.trim() || "Guest");
          if (isGuest) { const lastPost = safeStorage.getSession("nia_guest_last_post", 0); if (Date.now() - lastPost < 15000) { showToast("Please wait a few seconds before posting another guest reply."); return; } safeStorage.setSession("nia_guest_nick", aName); safeStorage.setSession("nia_guest_18", true); safeStorage.setSession("nia_guest_last_post", Date.now()); }
          let rPhoto = "";
          if (state.user && $("mingleReplyPicInput") && $("mingleReplyPicInput").files[0]) { if (!$("mingleReplyPicCheck").checked) { showToast("Tick the safe image checkbox before posting a picture."); return; } rPhoto = await compressImageFile($("mingleReplyPicInput").files[0]); }
          const idx = state.mingleThreads.findIndex(x => x.id === topic.id);
          if (idx >= 0) {
            state.mingleThreads[idx].comments = state.mingleThreads[idx].comments || [];
            state.mingleThreads[idx].comments.push({ id:"mc_"+Date.now(), authorEmail:myKey, authorName:aName, isGuest, text:txt, photo:rPhoto, createdAt:Date.now() });
            state.mingleThreads[idx].participants = [...new Set([...(state.mingleThreads[idx].participants||[]), myKey])];
            safeStorage.set(KEYS.mingle, state.mingleThreads);
            (state.mingleThreads[idx].participants || []).forEach(pEmail => {
              if (pEmail !== myKey && pEmail.includes("@") && !isBlockedBetween(myKey, pEmail)) addNotification(pEmail, { type:"mingle_reply", category:"msg", mingleId:topic.id, text:`${aName} replied in "${topic.title}".`, targetTab:"mingle" });
            });
            renderMingle();
          }
        });
        return;
      }
    }

    $("mingleListView").hidden = false; $("mingleDetailView").hidden = true;
    const list = allThreads.filter(t => { if (state.mingleFilterMode === "favs" && !isMingleFav(t.id)) return false; if (state.mingleFilterMode === "joined" && !(t.participants || [t.authorEmail]).includes(myKey)) return false; if (fc !== "all" && G.normalizeCountyName(t.county) !== fc) return false; if (ft !== "all" && t.topic !== ft) return false; if (q) { const hay = [t.title, t.body, t.authorName, t.county, t.topic, ...(t.comments||[]).map(c => c.text)].join(" ").toLowerCase(); if (!hay.includes(q)) return false; } return true; });
    const el = $("mingleThreadsList"); el.innerHTML = "";
    if (!list.length) { el.innerHTML = `<div class="section-empty-box"><p>${state.mingleFilterMode==="favs"?"No saved discussions yet.":state.mingleFilterMode==="joined"?"You haven't joined any discussions yet.":"No discussions match your search or filters."}</p></div>`; return; }

    /* DE-CLUTTERED TOPIC CARDS */
    list.forEach(t => {
      const card = document.createElement("article"); card.className = "intro-card";
      const comments = (t.comments || []).filter(c => !bl.has(String(c.authorEmail).toLowerCase()));
      const likes = getMingleLikes(t.id), iLiked = likes.includes(myKey), iSaved = Boolean(state.user && isMingleFav(t.id));
      card.innerHTML = `<div class="intro-meta" style="margin-bottom:4px;">
        <div>
          <button type="button" class="mingle-topic-btn" data-open-mg="${t.id}">${escapeHtml(t.title)}</button>
          <div class="intro-sub-row"><span class="intro-location-line">By ${escapeHtml(t.authorName)} · ${escapeHtml(G.formatCountyLabel(t.county))} · ${escapeHtml(t.topic)} · ${comments.length} ${comments.length===1?"reply":"replies"}</span></div>
        </div>
        ${t.photo?`<span class="cat-pill">&#128247; Photo</span>`:""}
      </div>
      <p class="intro-text">${escapeHtml(t.body.length > 140 ? t.body.slice(0,140) + "..." : t.body)}</p>
      <div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn action-btn--reply" data-open-mg="${t.id}">Open Discussion &rarr;</button><button type="button" class="action-btn${iLiked?" is-liked":""}" data-like-mg="${t.id}">${iLiked?"&#9829;":"&#9825;"} ${likes.length}</button><button type="button" class="action-btn${iSaved?" is-faved":""}" data-fav-mg="${t.id}">${iSaved?"&#9733; Saved":"&#9734; Save"}</button></div></div>`;
      card.querySelectorAll("[data-open-mg]").forEach(b => b.addEventListener("click", () => { state.activeMingleId = t.id; pushAppHistory(); renderMingle(); window.scrollTo({ top:0, behavior:"smooth" }); }));
      card.querySelector("[data-like-mg]").addEventListener("click", () => toggleMingleLike(t.id));
      card.querySelector("[data-fav-mg]").addEventListener("click", () => toggleMingleFav(t.id));
      el.appendChild(card);
    });
  }

  /* LIKES, REPLY & PROFILE MODAL */
  function toggleMemberLike(member) {
    const recEmail = resolveIntroEmail(member);
    if (!state.user) { state.pendingAction = { type:"like", introId:member.id || recEmail, targetEmail:recEmail }; openSignInModal("Sign in to like this member."); return; }
    const em = state.user.email, myLikes = getUserLikedIds(), alreadyLiked = myLikes.has(recEmail) || (member.id && myLikes.has(member.id));
    state.likesReceivedByUser = safeStorage.get(KEYS.likesReceived, {});
    if (alreadyLiked) { myLikes.delete(recEmail); if (member.id) myLikes.delete(member.id); if (state.likesReceivedByUser[recEmail]) { state.likesReceivedByUser[recEmail] = state.likesReceivedByUser[recEmail].filter(x => x.memberKey !== em); safeStorage.set(KEYS.likesReceived, state.likesReceivedByUser); } showToast("Like removed."); }
    else { myLikes.add(recEmail); if (recEmail !== em) { const lr = state.likesReceivedByUser[recEmail] || []; if (!lr.some(x => x.memberKey === em)) { lr.unshift({ id:"lr_"+Date.now(), introId:member.id || recEmail, memberKey:em, name:state.user.name, age:state.user.age, gender:G.normalizeGender(state.user.gender), county:state.user.county, area:state.user.area||"", introSnippet:(member.text||"").slice(0,120), likedAt:Date.now() }); state.likesReceivedByUser[recEmail] = lr; safeStorage.set(KEYS.likesReceived, state.likesReceivedByUser); addNotification(recEmail, { type:"like", category:"likes", text:`${state.user.name}, ${state.user.age} liked your profile.`, targetTab:"likesfavs" }); } } showToast(`Liked ${member.name || "member"} (no automatic match created).`); }
    state.likesByUser[em] = [...myLikes]; safeStorage.set(KEYS.likesByUser, state.likesByUser);
  }

  function handleReplyClick(item) {
    if (!state.user) { state.pendingAction = { type:"reply", introId:item.id }; openSignInModal("Sign in to reply privately."); return; }
    const recEmail = resolveIntroEmail(item), check = canInitiateWith(recEmail);
    if (!check.ok) { showToast(check.reason); return; }
    const cid = item.id || recEmail; state.activeReplyId = state.activeReplyId === cid ? null : cid; state.highlightedId = cid;
    renderSections(); renderNearbyResults();
    if (state.activeReplyId) { const c = document.querySelector(`[data-intro-id="${cid}"]`); if (c) { c.scrollIntoView({ behavior:"smooth", block:"center" }); const ta = c.querySelector(".reply-box textarea"); if (ta) setTimeout(() => ta.focus(), 180); } }
  }

  function openMemberProfileModal(member) {
    const recEmail = resolveIntroEmail(member), acc = getMemberAccount(recEmail) || member;
    const myLikes = state.user ? getUserLikedIds() : null, liked = Boolean(myLikes && (myLikes.has(recEmail) || (member.id && myLikes.has(member.id))));
    const fav = state.user && isFavourited(recEmail), verified = isMemberVerified(recEmail), mg = G.normalizeGender(acc.gender || member.gender);
    const isSelf = state.user && state.user.email.toLowerCase() === recEmail, messagedTid = hasMessagedMember(recEmail);
    const profVis = acc.profilePicVisibility || "request", profStatus = state.user ? getPhotoAccessStatus(recEmail, state.user.email, "profile") : "none";
    const canSeeProfPic = Boolean(acc.profilePhoto) && (isSelf || (state.user && (profVis === "nearby" || profVis === "members" || profStatus === "approved")));
    const galStatus = state.user ? getPhotoAccessStatus(recEmail, state.user.email, "gallery") : "none", galList = (acc.galleryPhotos || []).filter(Boolean);
    const canWave = isUserGenuinelyOnline(acc) && acc.allowWaves !== false && !isSelf;

    let galleryHtml = "";
    if (!isSelf) {
      galleryHtml = `<div class="settings-card" style="margin-top:12px;margin-bottom:10px;padding:13px;"><strong style="display:block;font-size:.86rem;color:var(--plum-deep);margin-bottom:6px;">Private Photos</strong>
        ${!canSeeProfPic ? (profVis === "nearby" && state.user ? `<p class="field-hint" style="margin-bottom:6px;">Member hasn't uploaded a profile picture yet.</p>` : `<button type="button" class="btn-secondary" id="reqProfPicBtn" style="margin-right:6px;margin-bottom:6px;" ${profStatus==="pending"?"disabled":""}>${profStatus==="pending"?"Profile Pic Requested":"Request Profile Pic"}</button>`) : ""}
        ${galStatus === "approved" ? (galList.length ? `<div><span class="field-hint">Approved 3-Photo Gallery (tap to enlarge):</span><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px;">${galList.map((src,idx)=>`<button type="button" data-lb-idx="${idx}" style="border:none;padding:0;background:none;cursor:pointer;"><img src="${src}" style="width:100%;height:84px;object-fit:cover;border-radius:10px;"/></button>`).join("")}</div></div>` : `<p class="field-hint">Approved — member hasn't uploaded gallery photos yet.</p>`)
          : `<button type="button" class="btn-secondary" id="reqGalBtn" ${galStatus==="pending"?"disabled":""}>${galStatus==="pending"?"Gallery Requested":"Request 3-Photo Gallery"}</button>`}
      </div>`;
    }

    $("memberProfileBody").innerHTML = `<div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">
        ${canSeeProfPic ? `<button type="button" id="topProfZoomBtn" style="border:none;background:none;padding:0;cursor:pointer;"><img src="${acc.profilePhoto}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;border:2px solid var(--plum-main);"/></button>` : `<div class="wave-avatar-sm" style="width:58px;height:58px;font-size:1.2rem;">${escapeHtml(String(acc.name||member.name||"NC").slice(0,2).toUpperCase())}</div>`}
        <div><h2 class="modal-title" style="margin-bottom:2px;padding-right:0;">${escapeHtml(acc.name || member.name)}, ${acc.age || member.age}</h2><div class="intro-sub-row"><span class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} · ${mg==="male"?"Male":"Female"}</span>${getVerificationBadgeHtml(recEmail)}${getPresenceHtml(acc)}</div></div>
      </div>
      ${(!verified && !isSelf) ? `<div style="margin-bottom:10px;background:#fff4df;border:1px solid #f0cb80;padding:8px 11px;border-radius:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;"><span style="font-size:.78rem;color:#8c5a00;">This member has not verified yet.</span><button type="button" class="btn-secondary" id="reqVerifBtn" style="padding:5px 11px;font-size:.75rem;">Request Verification</button></div>` : ""}
      ${member.text ? `<p class="intro-text" style="background:var(--bg-ivory);padding:12px;border-radius:12px;border:1px solid var(--border-warm);">${escapeHtml(member.text)}</p>` : ""}
      ${renderMeetingDetails(member.meetingLocation, member.meetingDateTime)}${galleryHtml}
      <div class="actions-left" style="margin-top:10px;">
        ${!isSelf ? `<button type="button" class="action-btn action-btn--reply" id="profToggleReplyBtn">Private Reply</button>${canWave?`<button type="button" class="action-btn" id="profWaveBtn">&#128075; Wave</button>`:""}${messagedTid?`<button type="button" class="messaged-pill" id="profOpenChatBtn">Open Chat &rarr;</button>`:""}<button type="button" class="action-btn${liked?" is-liked":""}" id="profLikeBtn">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn${fav?" is-faved":""}" id="profFavBtn">${fav?"&#9733; Favourited":"&#9734; Favourite"}</button>` : ""}
        <button type="button" class="report-btn" id="profReportBtn">Report</button>
        ${(state.user && !isSelf) ? `<button type="button" class="btn-danger-soft" id="profBlockBtn">Block</button>` : ""}
      </div>
      <form class="reply-box" id="profInlineReplyForm" hidden style="margin-top:10px;"><span class="reply-box-title">Private message to ${escapeHtml(acc.name || member.name)}</span><textarea class="textarea-input" rows="2" placeholder="Write a warm, respectful message..." required style="margin-top:6px;"></textarea><div class="reply-box-actions"><button type="submit" class="btn-primary">Send Message</button><button type="button" class="btn-ghost" id="profCancelReplyBtn">Cancel</button></div></form>`;

    if ($("topProfZoomBtn")) $("topProfZoomBtn").addEventListener("click", () => openLightbox(acc.profilePhoto, `${acc.name || member.name}'s Profile Picture`));
    $("memberProfileBody").querySelectorAll("[data-lb-idx]").forEach(b => b.addEventListener("click", () => { const src = galList[Number(b.getAttribute("data-lb-idx"))]; if (src) openLightbox(src, `${acc.name || member.name}'s Gallery Photo`); }));
    const rp = $("reqProfPicBtn"); if (rp) rp.addEventListener("click", () => requestPhotoAccess(recEmail, acc.name || member.name, "profile"));
    const rg = $("reqGalBtn"); if (rg) rg.addEventListener("click", () => requestPhotoAccess(recEmail, acc.name || member.name, "gallery"));
    const rv = $("reqVerifBtn"); if (rv) rv.addEventListener("click", () => requestUserVerification(recEmail, acc.name || member.name));
    const pw = $("profWaveBtn"); if (pw) pw.addEventListener("click", () => sendDirectWave(acc));
    const oc = $("profOpenChatBtn"); if (oc) oc.addEventListener("click", () => { closeMemberProfile(); state.activeThreadId = messagedTid; state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
    const lb = $("profLikeBtn"); if (lb) lb.addEventListener("click", () => { toggleMemberLike(member); openMemberProfileModal(member); renderSections(); renderNearbyResults(); });
    const fb = $("profFavBtn"); if (fb) fb.addEventListener("click", () => { toggleFavourite(member); openMemberProfileModal(member); });
    const rpb = $("profReportBtn"); if (rpb) rpb.addEventListener("click", () => { closeMemberProfile(); openReportModal("member", recEmail, `Member: ${acc.name || member.name}`); });
    const bb = $("profBlockBtn"); if (bb) bb.addEventListener("click", () => { closeMemberProfile(); blockMember(recEmail, acc.name || member.name); });
    const trb = $("profToggleReplyBtn"), irf = $("profInlineReplyForm");
    if (trb && irf) {
      trb.addEventListener("click", () => { if (!state.user) { closeMemberProfile(); openSignInModal(`Sign in to reply to ${acc.name || member.name}.`); return; } const check = canInitiateWith(recEmail); if (!check.ok) { showToast(check.reason); return; } irf.hidden = !irf.hidden; if (!irf.hidden) irf.querySelector("textarea").focus(); });
      $("profCancelReplyBtn").addEventListener("click", () => { irf.hidden = true; });
      irf.addEventListener("submit", e => { e.preventDefault(); const msg = irf.querySelector("textarea").value.trim(), res = sendPrivateMessage({ recipientEmail:recEmail, recipientProfile:acc, text:msg, nonce:"p_"+Date.now() }); if (!res.ok) { showToast(res.error); return; } closeMemberProfile(); state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); showToast(`Message sent to ${acc.name || member.name}.`); });
    }
    $("memberProfileModal").classList.add("is-open");
  }
  const closeMemberProfile = () => $("memberProfileModal").classList.remove("is-open");
  $("closeMemberProfileModal").addEventListener("click", closeMemberProfile); $("memberProfileModal").addEventListener("click", e => { if (e.target === $("memberProfileModal")) closeMemberProfile(); });

  function compressImageFile(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const max = 720; let { width:w, height:h } = img; if (w > max || h > max) { if (w > h) { h = Math.round((h*max)/w); w = max; } else { w = Math.round((w*max)/h); h = max; } } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); res(c.toDataURL("image/jpeg",.78)); }; img.onerror = rej; img.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); }); }

  /* DASHBOARD */
  function switchDashTab(tab) { state.activeDashTab = tab; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === tab)); const map = { inbox:"dashTabInbox", notifications:"dashTabNotifications", myintros:"dashTabMyIntros", likesfavs:"dashTabLikesFavs", media:"dashTabMedia", settings:"dashTabSettings" }; Object.entries(map).forEach(([k, id]) => $(id).hidden = k !== tab); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  $("dashPostNewIntroBtn").addEventListener("click", () => { state.meetTab = "intros"; state.composerOpen = true; navigateTo("meet"); });
  $("goToMyPhotosBtn").addEventListener("click", () => { switchDashTab("media"); renderDashboard(); });
  $("inboxFilterActive").addEventListener("click", () => { state.inboxFilter = "active"; state.mobileChatOpen = false; renderDashboard(); });
  $("inboxFilterArchived").addEventListener("click", () => { state.inboxFilter = "archived"; state.mobileChatOpen = false; renderDashboard(); });
  $("inboxFilterSigs").addEventListener("click", () => { state.inboxFilter = "sigs"; state.mobileChatOpen = false; renderDashboard(); });
  $("lfSubTabLikes").addEventListener("click", () => { state.lfSubTab = "likes"; renderDashboard(); });
  $("lfSubTabLikesSent").addEventListener("click", () => { state.lfSubTab = "sent"; renderDashboard(); });
  $("lfSubTabFavs").addEventListener("click", () => { state.lfSubTab = "favs"; renderDashboard(); });
  $("dashSidebarPicToggleBtn").addEventListener("click", () => { state.showDashPic = !state.showDashPic; renderDashboard(); });

  function resolvePartnerInfo(th, myEmail) { const other = th.participants.find(p => p !== myEmail) || myEmail, acc = state.accounts.find(a => a.email === other), intro = INITIAL_INTROS.find(i => i.authorEmail === other) || state.customIntros.find(i => i.authorEmail === other), prof = (th.participantProfiles && th.participantProfiles[other]) || {}, m = acc || intro || prof; return { email:other, name:m.name || prof.name || other.split("@")[0], age:m.age || prof.age || "", county:m.county || prof.county || "", area:m.area || prof.area || "" }; }
  function toggleArchiveThread(tid) { if (!state.user) return; const em = state.user.email.toLowerCase(); state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {}); const th = state.sharedConversations[tid]; if (!th) return; const s = new Set(th.archivedBy || []), nowArch = !s.has(em); nowArch ? s.add(em) : s.delete(em); th.archivedBy = [...s]; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); if (state.activeThreadId === tid) { state.activeThreadId = null; state.mobileChatOpen = false; } renderDashboard(); showToast(nowArch ? "Conversation moved to Archived. Tap 'Archived' above to view or restore." : "Archived conversation restored to Active."); }

  function renderDashboard() {
    if (!state.user) return; const em = state.user.email.toLowerCase(), bl = getBlockedSet();
    state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); state.notificationsByUser = safeStorage.get(KEYS.notifications, {}); state.likesReceivedByUser = safeStorage.get(KEYS.likesReceived, {}); state.photoRequests = safeStorage.get(KEYS.photoRequests, []); state.verifRequests = safeStorage.get(KEYS.verifRequests, []); state.signatures = safeStorage.get(KEYS.signatures, {});
    const initials = escapeHtml(state.user.name.slice(0,2).toUpperCase());
    $("dashAvatar").innerHTML = (state.showDashPic && state.user.profilePhoto) ? `<img src="${state.user.profilePhoto}" alt="${escapeHtml(state.user.name)}"/>` : initials;
    $("dashSidebarPicToggleBtn").innerHTML = state.showDashPic ? "&#128584; Hide My Pic" : "&#128065; Show My Pic";
    $("dashWelcomeTitle").textContent = state.user.name; $("dashVerifiedBadgeWrap").innerHTML = getVerificationBadgeHtml(em);
    $("dashProfileMeta").textContent = `${state.user.age} · ${G.normalizeGender(state.user.gender)==="male"?"Male":"Female"} · ${G.formatAuthorLocation(state.user)}`;

    const allTh = getAuthorizedThreads(em), visTh = allTh.filter(t => state.inboxFilter === "archived" ? (t.archivedBy || []).includes(em) : !(t.archivedBy || []).includes(em));
    const notifs = state.notificationsByUser[em] || [], pendingReqs = state.photoRequests.filter(r => r.ownerEmail === em && r.status === "pending"), unreadN = notifs.filter(n => n.unread).length + pendingReqs.length;
    const myI = state.customIntros.filter(i => i.authorEmail === em), likesRec = (state.likesReceivedByUser[em] || []).filter(l => !bl.has(l.memberKey)), myLikesSent = [...getUserLikedIds()].filter(id => !bl.has(id)), favs = getUserFavIds().filter(id => !bl.has(id));
    const galPhotos = (state.user.galleryPhotos || []).filter(Boolean), mediaCount = (state.user.profilePhoto ? 1 : 0) + galPhotos.length, activeInboxCount = allTh.filter(t => !(t.archivedBy || []).includes(em)).length;
    $("inboxTabCount").textContent = activeInboxCount; $("notifTabCount").textContent = unreadN; $("myIntrosTabCount").textContent = myI.length; $("likesFavsTabCount").textContent = likesRec.length + favs.length; $("mediaTabCount").textContent = mediaCount;
    $("likesCountInner").textContent = likesRec.length; $("likesSentCountInner").textContent = myLikesSent.length; $("favsCountInner").textContent = favs.length;
    $("inboxFilterActive").classList.toggle("is-active", state.inboxFilter === "active"); $("inboxFilterArchived").classList.toggle("is-active", state.inboxFilter === "archived"); $("inboxFilterSigs").classList.toggle("is-active", state.inboxFilter === "sigs");
    $("lfSubTabLikes").classList.toggle("is-active", state.lfSubTab === "likes"); $("lfSubTabLikesSent").classList.toggle("is-active", state.lfSubTab === "sent"); $("lfSubTabFavs").classList.toggle("is-active", state.lfSubTab === "favs");
    $("likesReceivedList").hidden = state.lfSubTab !== "likes"; $("likesSentList").hidden = state.lfSubTab !== "sent"; $("favouritesList").hidden = state.lfSubTab !== "favs";
    switchDashTab(state.activeDashTab);

    const inboxBox = $("inboxContainer"), sigVault = $("signaturesVaultList");
    if (state.inboxFilter === "sigs") {
      inboxBox.hidden = true; sigVault.hidden = false;
      const mySigs = Object.values(state.signatures).filter(sg => { const th = (safeStorage.get(KEYS.sharedConversations, {}))[sg.threadId]; return th && th.participants.includes(em); }).sort((a,b) => b.createdAt - a.createdAt);
      sigVault.innerHTML = !mySigs.length ? `<div class="section-empty-box"><p>No Nia Signature agreements yet.</p></div>` : "";
      mySigs.forEach(sg => { const th = (safeStorage.get(KEYS.sharedConversations, {}))[sg.threadId], partner = resolvePartnerInfo(th, em), r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(sg.ref)} · With ${escapeHtml(partner.name)}</div><div class="dash-item-meta">${escapeHtml(sg.place)} · ${escapeHtml(sg.dateTime)} · Status: <strong>${escapeHtml(sg.status.toUpperCase())}</strong></div></div><button type="button" class="btn-secondary">Open Agreement</button>`; r.querySelector("button").addEventListener("click", () => openNiaSigModal(sg.threadId)); sigVault.appendChild(r); });
    } else {
      inboxBox.hidden = false; sigVault.hidden = true;
      inboxBox.classList.toggle("has-open-chat", Boolean(state.mobileChatOpen && visTh.length));
      if (!visTh.length) { inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No ${state.inboxFilter} conversations yet.</p>${state.inboxFilter==="active"?`<button type="button" class="btn-primary" id="inGoM">Explore Meet &amp; Date</button>`:""}</div>`; const b = $("inGoM"); if (b) b.addEventListener("click", () => navigateTo("meet")); }
      else {
        if (!state.activeThreadId || !visTh.some(t => t.threadId === state.activeThreadId)) state.activeThreadId = visTh[0].threadId;
        const act = visTh.find(t => t.threadId === state.activeThreadId); if (state.activeDashTab === "inbox" && (window.innerWidth > 900 || state.mobileChatOpen)) markThreadRead(act.threadId, em);
        const partner = resolvePartnerInfo(act, em), isArchived = (act.archivedBy || []).includes(em), isMuted = (act.mutedBy || []).includes(em), isEnded = Boolean(act.endedBy), pVerified = isMemberVerified(partner.email), convRep = isItemReported("conversation", act.threadId), sig = state.signatures[act.threadId];

        inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const p=resolvePartnerInfo(t,em),l=t.messages[t.messages.length-1],unr=isThreadUnread(t,em),mTag=(t.mutedBy||[]).includes(em)?"🔇 ":"",tArch=(t.archivedBy||[]).includes(em),pV=isMemberVerified(p.email),who=l?(l.senderEmail===em?"You: ":`${p.name}: `):"",lbl=l?(l.voiceDataUrl?"🎤 Voice note":l.text):"No messages";return`<div class="thread-item-wrap${t.threadId===act.threadId?" is-active":""}"><button type="button" class="thread-select-btn" data-tid="${t.threadId}"><div class="thread-name"><span>${unr?`<span class="unread-dot"></span>`:""}${mTag}${escapeHtml(p.name)}${p.age?`, ${p.age}`:""}</span><span>${t.endedBy?"Ended":t.messages.length}</span></div><div class="thread-meta-badges">${pV?`<span style="color:#166c3c;font-weight:700;">&#10003; Verified</span>`:""}<span>${escapeHtml(G.formatCountyLabel(p.county)||"Kenya")}</span></div><div class="thread-preview">${escapeHtml(who+lbl)}</div></button><div style="display:flex;justify-content:flex-end;margin-top:2px;"><button type="button" class="thread-mini-btn" data-tarch="${t.threadId}">${tArch?"&#8617; Restore":"&#128230; Archive"}</button></div></div>`}).join("")}</div>
        <div class="inbox-chat-box">
          <div class="chat-header">
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr; Chats</button>
              <div><strong style="font-family:Fraunces,serif;font-size:1.06rem;color:var(--plum-deep);">${escapeHtml(partner.name)}${partner.age?`, ${partner.age}`:""}</strong> ${getVerificationBadgeHtml(partner.email)}<div style="font-size:.75rem;color:var(--text-muted);">${escapeHtml(G.formatAuthorLocation(partner))}</div></div>
            </div>
            <div class="more-actions-wrap">
              ${isMuted?`<button type="button" class="muted-badge-pill" id="quickUnmutePill">&#128263; Muted · Unmute</button>`:""}
              ${!isEnded?`<button type="button" class="pill-action-btn" id="chatVoiceCallBtn" title="Voice Call">&#128222;</button><button type="button" class="pill-action-btn" id="chatVideoCallBtn" title="Video Call">&#127909;</button>`:""}
              <button type="button" class="btn-secondary" id="chatMoreBtn">More Actions &#9662;</button>
              <div class="more-actions-menu" id="chatMoreMenu" hidden>
                <button type="button" class="more-action-item" id="chatOpenProfBtn">&#128100; Profile &amp; Photos</button>
                ${!isEnded?`<button type="button" class="more-action-item" id="chatNiaSigBtn">&#9997; Nia Signature</button>`:""}
                ${!pVerified?`<button type="button" class="more-action-item" id="chatReqVerifBtn">&#10003; Request Verification</button>`:""}
                <button type="button" class="more-action-item" id="chatMuteBtn">${isMuted?"&#128266; Unmute Chat":"&#128263; Mute Chat"}</button>
                <button type="button" class="more-action-item" id="chatArchiveBtn">${isArchived?"&#8617; Restore Archived":"&#128230; Archive Chat"}</button>
                ${!isEnded?`<button type="button" class="more-action-item is-danger" id="chatEndBtn">&#128683; End Conversation</button>`:""}
                <button type="button" class="more-action-item" id="chatReportBtn" ${convRep?"disabled":""}>${convRep?"Reported &#10003;":"&#128681; Report"}</button>
                <button type="button" class="more-action-item is-danger" id="chatBlockBtn">&#9940; Block Member</button>
              </div>
            </div>
          </div>
          <div class="scam-safety-bar">&#128737; Safety tip: Never send fare or money to anyone before meeting in person.</div>
          ${sig ? `<div class="sig-card-inline"><span><strong>Nia Signature (${escapeHtml(sig.ref)}):</strong> ${escapeHtml(sig.place)} · <em>${escapeHtml(sig.status.toUpperCase())}</em></span><button type="button" class="btn-secondary" id="openSigInlineBtn" style="padding:4px 10px;font-size:.74rem;">Open</button></div>` : ""}
          <div class="chat-messages">${act.messages.map(m=>{const isMe=m.senderEmail===em;return`<div class="msg-bubble ${isMe?"is-me":"is-them"}"><span class="msg-dir-tag">${isMe?"You · Sent &#10003;&#10003;":`${escapeHtml(partner.name)} · Incoming`}</span>${m.replyTo?`<div class="msg-quote">Replying to: "${escapeHtml(m.replyTo.slice(0,55))}"</div>`:""}${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${m.voiceDataUrl?`<audio class="voice-player" controls src="${m.voiceDataUrl}"></audio>`:""}<div class="msg-meta"><span>${new Date(m.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</span><span style="display:flex;gap:8px;">${(isMe&&!isEnded)?`<button type="button" class="msg-reply-link" data-unsend="${m.id}" style="color:#a93226;">Unsend</button>`:""}${!isEnded?`<button type="button" class="msg-reply-link" data-qm="${m.id}">&#8617; Reply</button>`:""}</span></div></div>`}).join("")}</div>
          ${isEnded ? `<div class="ended-banner"><span>This conversation was ended by ${escapeHtml(act.endedBy.name)}.</span>${!isArchived?`<button type="button" class="btn-secondary" id="archiveEndedChatBtn" style="padding:4px 10px;font-size:.74rem;">Move to Archived</button>`:""}</div>` : `
          <form class="chat-composer" id="inboxChatForm">
            ${act.messages.length < 2 ? `<div class="icebreaker-row"><button type="button" class="icebreaker-chip" data-ice="Hey ${escapeHtml(partner.name)}! Free tonight?">Hey! Free tonight?</button><button type="button" class="icebreaker-chip" data-ice="Saw you're nearby — how's your evening?">Nearby — how's your evening?</button></div>` : ""}
            ${state.replyingToMessage?`<div class="replying-banner"><span>Replying to: "${escapeHtml(state.replyingToMessage.slice(0,45))}"</span><button type="button" class="clear-filters-btn" id="cancelQBtn">&times;</button></div>`:""}
            <div class="voice-row">
              <button type="button" class="pill-action-btn" id="recordVoiceBtn">${state.voiceRecorder&&state.voiceRecorder.state==="recording"?"&#9209; Stop Recording":"&#127908; Voice Note (60s max)"}</button>
              <span id="voiceRecStatus" style="font-size:.74rem;color:var(--text-muted);"></span>
              <div id="voiceSendControls" ${state.pendingVoiceDataUrl?"":"hidden"} style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${state.pendingVoiceDataUrl?`<audio controls src="${state.pendingVoiceDataUrl}" style="height:30px;width:170px;"></audio>`:""}
                <button type="button" class="btn-primary" id="sendVoiceBtn" style="padding:5px 12px;font-size:.76rem;">Send Voice</button>
                <button type="button" class="btn-ghost" id="cancelVoiceBtn" style="padding:4px 10px;font-size:.74rem;">Discard</button>
              </div>
            </div>
            <p class="form-error" id="inboxChatError"></p>
            <div style="display:flex;gap:8px;"><input id="chatTextInput" class="text-input" placeholder="Type a message to ${escapeHtml(partner.name)}..."/><button type="submit" class="btn-primary" id="inboxSendBtn">Send</button></div>
            <div class="app-only-media-note">&#128241; Raw in-chat photos &amp; videos stay on the Nia Connect phone app (screenshot protection). Use Voice Notes, Calls, and Profile Galleries here.</div>
          </form>`}
        </div>`;

        const msgBox = inboxBox.querySelector(".chat-messages"); if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
        $("mobileChatBackBtn").addEventListener("click", () => { state.mobileChatOpen = false; renderDashboard(); });
        $("chatMoreBtn").addEventListener("click", e => { e.stopPropagation(); $("chatMoreMenu").hidden = !$("chatMoreMenu").hidden; });
        const toggleMuteFn = () => { const s = new Set(act.mutedBy || []); s.has(em) ? s.delete(em) : s.add(em); act.mutedBy = [...s]; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast(s.has(em) ? "Conversation muted." : "Conversation unmuted."); };
        const qUnmute = $("quickUnmutePill"); if (qUnmute) qUnmute.addEventListener("click", toggleMuteFn);
        $("chatOpenProfBtn").addEventListener("click", () => openMemberProfileModal(getMemberAccount(partner.email) || { authorEmail:partner.email, ...partner, text:"" }));
        const osb = $("openSigInlineBtn"); if (osb) osb.addEventListener("click", () => openNiaSigModal(act.threadId));
        const cvc = $("chatVoiceCallBtn"); if (cvc) cvc.addEventListener("click", () => initiatePrivateCall(act, partner, "voice"));
        const cvd = $("chatVideoCallBtn"); if (cvd) cvd.addEventListener("click", () => initiatePrivateCall(act, partner, "video"));
        const cns = $("chatNiaSigBtn"); if (cns) cns.addEventListener("click", () => { $("chatMoreMenu").hidden = true; openNiaSigModal(act.threadId); });
        const crv = $("chatReqVerifBtn"); if (crv) crv.addEventListener("click", () => { $("chatMoreMenu").hidden = true; requestUserVerification(partner.email, partner.name); });
        inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; markThreadRead(state.activeThreadId, em); state.replyingToMessage = null; state.pendingVoiceDataUrl = null; stopVoiceTimer(); renderDashboard(); }));
        inboxBox.querySelectorAll("[data-tarch]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); toggleArchiveThread(b.getAttribute("data-tarch")); }));
        inboxBox.querySelectorAll("[data-qm]").forEach(b => b.addEventListener("click", () => { const m = act.messages.find(x => x.id === b.getAttribute("data-qm")); state.replyingToMessage = m ? (m.text || "[Voice note]") : null; renderDashboard(); }));
        inboxBox.querySelectorAll("[data-unsend]").forEach(b => b.addEventListener("click", () => { const mid = b.getAttribute("data-unsend"); openConfirmModal("Unsend Message?", "Remove this message from the conversation?", () => { act.messages = act.messages.filter(x => x.id !== mid); safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast("Message deleted."); }, "Unsend"); }));
        inboxBox.querySelectorAll("[data-ice]").forEach(b => b.addEventListener("click", () => { $("chatTextInput").value = b.getAttribute("data-ice"); $("chatTextInput").focus(); }));
        const cq = $("cancelQBtn"); if (cq) cq.addEventListener("click", () => { state.replyingToMessage = null; renderDashboard(); });
        $("chatMuteBtn").addEventListener("click", toggleMuteFn);
        $("chatArchiveBtn").addEventListener("click", () => toggleArchiveThread(act.threadId));
        const aeb = $("archiveEndedChatBtn"); if (aeb) aeb.addEventListener("click", () => toggleArchiveThread(act.threadId));
        const ceb = $("chatEndBtn"); if (ceb) ceb.addEventListener("click", () => { $("chatMoreMenu").hidden = true; openConfirmModal("End This Conversation?", `Ending this chat locks it so neither you nor ${partner.name} can send more messages here.`, () => { act.endedBy = { email:em, name:state.user.name, at:Date.now() }; safeStorage.set(KEYS.sharedConversations, state.sharedConversations); renderDashboard(); showToast("Conversation ended."); }, "End Conversation"); });
        if (!convRep) $("chatReportBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openReportModal("conversation", act.threadId, `Conversation with ${partner.name}`); });
        $("chatBlockBtn").addEventListener("click", () => { $("chatMoreMenu").hidden = true; openConfirmModal(`Block ${partner.name}?`, "Blocking stops all future messages, calls, waves, and requests between you.", () => blockMember(partner.email, partner.name), "Block Member"); });
        if (!isEnded) {
          $("recordVoiceBtn").addEventListener("click", toggleVoiceRecording);
          const svb = $("sendVoiceBtn"); if (svb) svb.addEventListener("click", () => { const cap = $("chatTextInput") ? $("chatTextInput").value.trim() : ""; const res = sendPrivateMessage({ recipientEmail:partner.email, recipientProfile:partner, text:cap, voiceDataUrl:state.pendingVoiceDataUrl, replyTo:state.replyingToMessage, nonce:"v_"+Date.now() }); if (!res.ok) { showToast(res.error); return; } state.pendingVoiceDataUrl = null; state.replyingToMessage = null; renderDashboard(); showToast("Voice note sent."); });
          const cvb = $("cancelVoiceBtn"); if (cvb) cvb.addEventListener("click", () => { state.pendingVoiceDataUrl = null; renderDashboard(); });
          $("inboxChatForm").addEventListener("submit", e => { e.preventDefault(); if (state.isSendingMessage) return; const t = $("chatTextInput").value.trim(), err = $("inboxChatError"), btn = $("inboxSendBtn"); if (!t) { err.textContent = "Please enter a message before sending."; err.classList.add("is-visible"); return; } state.isSendingMessage = true; btn.disabled = true; btn.textContent = "Sending..."; const res = sendPrivateMessage({ recipientEmail:partner.email, recipientProfile:partner, text:t, replyTo:state.replyingToMessage, nonce:"n_"+Date.now() }); state.isSendingMessage = false; btn.disabled = false; btn.textContent = "Send"; if (!res.ok) { err.textContent = res.error; err.classList.add("is-visible"); return; } state.replyingToMessage = null; renderDashboard(); });
        }
      }
    }

    /* PENDING PHOTO REQUESTS WITH VIEW PROFILE + TARGETED NOTIFICATION CLEANUP */
    const prBox = $("photoRequestsContainer");
    if (!pendingReqs.length) prBox.innerHTML = "";
    else {
      prBox.innerHTML = `<div class="settings-card"><h3>Pending Photo Requests (${pendingReqs.length})</h3>${pendingReqs.map(r => `<div class="dash-item" style="margin-bottom:8px;"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(r.requesterName)} wants to view your ${r.type==="profile"?"Profile Picture":"3-Photo Gallery"}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-pr-prof="${escapeHtml(r.requesterEmail)}">View Profile</button><button type="button" class="btn-primary" data-apr="${r.id}">Approve</button><button type="button" class="btn-ghost" data-dec="${r.id}">Decline</button></div></div>`).join("")}</div>`;
      prBox.querySelectorAll("[data-pr-prof]").forEach(b => b.addEventListener("click", () => { const reqEm = b.getAttribute("data-pr-prof"); const acc = getMemberAccount(reqEm) || { authorEmail:reqEm, name:reqEm.split("@")[0], age:"", county:"", text:"" }; openMemberProfileModal(acc); }));
      prBox.querySelectorAll("[data-apr]").forEach(b => b.addEventListener("click", () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-apr")); if (!req) return; req.status = "approved"; safeStorage.set(KEYS.photoRequests, state.photoRequests); state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.reqId !== req.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); addNotification(req.requesterEmail, { type:"photo_ok", category:"reqs", text:`${state.user.name} approved your request to view their ${req.type==="profile"?"Profile Picture":"3-Photo Gallery"}.`, targetTab:"inbox" }); renderDashboard(); showToast(`Approved for ${req.requesterName}.`); }));
      prBox.querySelectorAll("[data-dec]").forEach(b => b.addEventListener("click", () => { const req = state.photoRequests.find(x => x.id === b.getAttribute("data-dec")); if (!req) return; req.status = "declined"; safeStorage.set(KEYS.photoRequests, state.photoRequests); state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(n => n.reqId !== req.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderDashboard(); showToast("Request declined."); }));
    }

    $("notificationsList").innerHTML = !notifs.length ? `<div class="section-empty-box"><p>No notifications yet.</p></div>` : "";
    notifs.forEach(n => {
      const r = document.createElement("div"); r.className = `dash-item${n.unread?" is-unread":""}`; const isIncomingWave = n.type === "wave" && n.waveId;
      r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(n.text)}</div><div class="dash-item-meta">${formatRelativeTime(n.createdAt)}</div></div><div class="dash-item-actions">${isIncomingWave?`<button type="button" class="btn-primary" data-nwb>Wave Back &#128075;</button><button type="button" class="btn-ghost" data-nwi>Ignore</button>`:""}<button type="button" class="btn-secondary" data-op>Open</button><button type="button" class="btn-ghost" data-del>&times;</button></div>`;
      if (isIncomingWave) { r.querySelector("[data-nwb]").addEventListener("click", () => waveBackTo(n.waveId)); r.querySelector("[data-nwi]").addEventListener("click", () => ignoreWave(n.waveId)); }
      r.querySelector("[data-op]").addEventListener("click", () => { state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(x => x.id !== n.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); if (n.targetTab === "wave") { state.meetTab = "wave"; navigateTo("meet"); return; } if (n.targetTab === "mingle") { state.meetTab = "mingle"; state.activeMingleId = n.mingleId || null; navigateTo("meet"); return; } if (n.threadId) { state.activeThreadId = n.threadId; state.mobileChatOpen = true; } switchDashTab(n.targetTab === "likes" ? "likesfavs" : (n.targetTab || "inbox")); renderDashboard(); });
      r.querySelector("[data-del]").addEventListener("click", () => { state.notificationsByUser[em] = (state.notificationsByUser[em] || []).filter(x => x.id !== n.id); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); renderDashboard(); });
      $("notificationsList").appendChild(r);
    });

    $("myIntrosList").innerHTML = !myI.length ? `<div class="section-empty-box"><p>You haven't published your introduction yet.</p></div>` : "";
    myI.forEach(mi => { const isExp = Boolean(mi.expiresAt && Date.now() > mi.expiresAt), isPaused = mi.paused || state.user.pausedAll; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(mi.text)}</div><div class="dash-item-meta">${isExp?"Expired (Hidden)":(isPaused?"Paused (hidden)":"Live")} · ${escapeHtml(formatRelativeTime(mi.publishedAt))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-ed>${isExp?"Refresh":"Edit"}</button><button type="button" class="btn-secondary" data-p>${isPaused?"Resume":"Pause"}</button><button type="button" class="btn-danger-soft" data-d>Delete</button></div>`; r.querySelector("[data-ed]").addEventListener("click", () => { state.meetTab = "intros"; navigateTo("meet"); startEditingExistingStory(); }); r.querySelector("[data-p]").addEventListener("click", () => { mi.paused = !isPaused; state.user.pausedAll = mi.paused; saveUserUpdate(); safeStorage.set(KEYS.customIntros, state.customIntros); renderMoodArea(); renderSections(); renderDashboard(); }); r.querySelector("[data-d]").addEventListener("click", () => { state.customIntros = state.customIntros.filter(x => x.id !== mi.id); safeStorage.set(KEYS.customIntros, state.customIntros); renderMoodArea(); renderSections(); renderDashboard(); showToast("Introduction deleted."); }); $("myIntrosList").appendChild(r); });

    $("likesReceivedList").innerHTML = !likesRec.length ? `<div class="section-empty-box"><p>No likes received yet.</p></div>` : "";
    likesRec.forEach(l => { const m = getAllIntros().find(x => resolveIntroEmail(x) === l.memberKey), likerAcc = getMemberAccount(l.memberKey) || l, r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(likerAcc.name)}, ${likerAcc.age}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(likerAcc))} · Liked you</div></div><button type="button" class="btn-secondary">View Profile</button>`; r.querySelector("button").addEventListener("click", () => openMemberProfileModal(m || { id:l.memberKey, authorEmail:l.memberKey, name:likerAcc.name, age:likerAcc.age, gender:likerAcc.gender, county:likerAcc.county, area:likerAcc.area, text:l.introSnippet||"" })); $("likesReceivedList").appendChild(r); });
    const allI = getAllIntros(true);
    $("likesSentList").innerHTML = !myLikesSent.length ? `<div class="section-empty-box"><p>You haven't liked anyone yet.</p></div>` : "";
    myLikesSent.forEach(k => { const m = allI.find(x => resolveIntroEmail(x) === k || x.id === k) || getMemberAccount(k); if (!m) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.name)}, ${m.age||""}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(m))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-ul>Unlike</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(m)); r.querySelector("[data-ul]").addEventListener("click", () => { toggleMemberLike(m); renderDashboard(); renderSections(); renderNearbyResults(); }); $("likesSentList").appendChild(r); });
    $("favouritesList").innerHTML = !favs.length ? `<div class="section-empty-box"><p>No saved favourites yet.</p></div>` : "";
    favs.forEach(k => { const m = allI.find(x => resolveIntroEmail(x) === k) || getMemberAccount(k); if (!m) return; const r = document.createElement("div"); r.className = "dash-item"; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.name)}, ${m.age||""} ${getPresenceHtml(m)}</div><div class="dash-item-meta">${escapeHtml(G.formatAuthorLocation(m))}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-v>View</button><button type="button" class="clear-filters-btn" data-rm>Remove</button></div>`; r.querySelector("[data-v]").addEventListener("click", () => openMemberProfileModal(m)); r.querySelector("[data-rm]").addEventListener("click", () => toggleFavourite(m)); $("favouritesList").appendChild(r); });

    /* MY PHOTOS (SINGLE CLEAN PLACE FOR PROFILE PIC & 3-PHOTO GALLERY) */
    $("galleryProfilePreview").innerHTML = state.user.profilePhoto ? `<img src="${state.user.profilePhoto}" alt="${escapeHtml(state.user.name)}"/>` : initials;
    $("removeProfPicBtn").hidden = !state.user.profilePhoto;
    $("profPicVisibilitySelect").value = (state.user.profilePicVisibility === "nearby" || state.user.profilePicVisibility === "members") ? "nearby" : "request";
    const gSlots = $("gallerySlotsContainer"); gSlots.innerHTML = ""; const curGal = state.user.galleryPhotos || ["","",""];
    $("galleryCountLabel").textContent = `${curGal.filter(Boolean).length} / 3 uploaded`;
    [0, 1, 2].forEach(idx => {
      const src = curGal[idx] || "", card = document.createElement("div"); card.className = "vault-card";
      card.innerHTML = `<strong>Gallery Photo ${idx + 1}</strong>${src ? `<img src="${src}" class="vault-thumb"/>` : `<div class="vault-thumb" style="display:grid;place-items:center;color:var(--text-muted);font-size:.8rem;">Empty slot</div>`}<label class="btn-secondary" style="text-align:center;cursor:pointer;">${src?"Replace":"Upload Photo"}<input type="file" accept="image/*" data-gslot="${idx}" hidden/></label>${src?`<button type="button" class="btn-danger-soft" data-gdel="${idx}">Remove</button>`:""}`;
      card.querySelector(`[data-gslot="${idx}"]`).addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; requireAdultConsent(async () => { const data = await compressImageFile(f), next = [...(state.user.galleryPhotos || ["","",""])]; next[idx] = data; state.user.galleryPhotos = next; saveUserUpdate(); renderDashboard(); showToast(`Gallery Photo ${idx + 1} saved (request-only).`); }); });
      const db = card.querySelector(`[data-gdel="${idx}"]`); if (db) db.addEventListener("click", () => { const next = [...(state.user.galleryPhotos || ["","",""])]; next[idx] = ""; state.user.galleryPhotos = next; saveUserUpdate(); renderDashboard(); showToast("Gallery photo removed."); });
      gSlots.appendChild(card);
    });
    const approved = state.photoRequests.filter(r => r.ownerEmail === em && r.status === "approved");
    $("revokeAllPhotosBtn").hidden = approved.length === 0;
    $("approvedViewersList").innerHTML = !approved.length ? `<p class="field-hint">No members currently have request-only access.</p>` : approved.map(r => `<div class="dash-item" style="margin-bottom:8px;"><span><strong>${escapeHtml(r.requesterName)}</strong> · ${r.type==="profile"?"Profile Picture":"3-Photo Gallery"}</span><button type="button" class="btn-danger-soft" data-rev="${r.id}">Revoke</button></div>`).join("");
    $("approvedViewersList").querySelectorAll("[data-rev]").forEach(b => b.addEventListener("click", () => { state.photoRequests = state.photoRequests.filter(x => x.id !== b.getAttribute("data-rev")); safeStorage.set(KEYS.photoRequests, state.photoRequests); renderDashboard(); showToast("Photo access revoked."); }));

    const np = state.user.notifPrefs || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    $("prefNotifMsg").checked = np.msg !== false; $("prefNotifLikes").checked = np.likes !== false; $("prefNotifReqs").checked = np.reqs !== false; $("prefNotifCalls").checked = np.calls !== false; if ($("prefNotifWaves")) $("prefNotifWaves").checked = np.waves !== false;
    const incomingVerifReqs = state.verifRequests.filter(v => v.targetEmail === em);
    $("verificationStatusBox").innerHTML = state.user.verified ? `<span class="verified-pill">&#10003; Verified Member</span> <span class="field-hint" style="margin-left:6px;">Your verification badge is active across Nia Connect.</span>` : `<span class="unverified-pill">Unverified</span> ${incomingVerifReqs.length ? `<div style="margin-top:8px;font-size:.82rem;color:#8c5a00;"><strong>Security Notice:</strong> ${incomingVerifReqs.length} member(s) requested you verify (${escapeHtml(incomingVerifReqs.map(x=>x.requesterName).join(", "))}).</div>` : ""}`;
    $("verificationForm").hidden = Boolean(state.user.verified);

    $("profName").value = state.user.name || ""; $("profAge").value = state.user.age || 25; $("profGender").value = G.normalizeGender(state.user.gender); $("profCounty").value = G.normalizeCountyName(state.user.county) || ""; $("profCounty").dispatchEvent(new Event("change")); $("profArea").value = state.user.area || "";
    const priv = state.user.privacy || { showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false };
    $("togglePauseAllDiscovery").checked = Boolean(state.user.pausedAll);
    $("toggleShowOnline").checked = priv.showOnlineStatus !== false; $("toggleShowLastSeen").checked = priv.showLastSeen !== false;
    $("toggleAllowNearby").checked = priv.allowNearbyDiscovery !== false; $("toggleHideNearby").checked = Boolean(priv.hideFromNearby); $("toggleAdultMedia").checked = Boolean(state.user.adultMediaConfirmed);
    if ($("toggleAllowWaves")) $("toggleAllowWaves").checked = state.user.allowWaves !== false;
    $("whoCanInitiateSelect").value = state.user.whoCanInitiate || "anyone";
    const bArr = [...bl]; $("blockedMembersContainer").innerHTML = !bArr.length ? `<div style="font-size:.82rem;color:var(--text-muted);">No blocked members.</div>` : bArr.map(k => { const bAcc = getMemberAccount(k); const bName = (bAcc && bAcc.name) || "Member"; return `<div class="dash-item"><span>Blocked: <strong>${escapeHtml(bName)}</strong></span><button type="button" class="btn-secondary" data-unbl="${escapeHtml(k)}">Unblock</button></div>`; }).join("");
    $("blockedMembersContainer").querySelectorAll("[data-unbl]").forEach(b => b.addEventListener("click", () => unblockMember(b.getAttribute("data-unbl"))));
    $("techIssuesHistory").innerHTML = state.techIssues.filter(t => t.reporterEmail === em).map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.issueType)}</div><div class="dash-item-meta">${escapeHtml(t.description||"No details")}</div></div><span class="presence-pill is-online">Submitted</span></div>`).join("");
  }

  function saveUserUpdate() { safeStorage.setSession(KEYS.user, state.user); safeStorage.set(KEYS.user, state.user); state.accounts = state.accounts.map(x => x.email === state.user.email ? { ...x, ...state.user, password:x.password } : x); safeStorage.set(KEYS.accounts, state.accounts); }

  $("revokeAllPhotosBtn").addEventListener("click", () => { if (!state.user) return; const em = state.user.email.toLowerCase(); state.photoRequests = state.photoRequests.filter(r => r.ownerEmail !== em); safeStorage.set(KEYS.photoRequests, state.photoRequests); renderDashboard(); showToast("All photo access revoked."); });
  $("profPicInput").addEventListener("change", e => { const f = e.target.files[0]; if (!f || !state.user) return; requireAdultConsent(async () => { state.user.profilePhoto = await compressImageFile(f); saveUserUpdate(); renderDashboard(); renderNearbyResults(); showToast("Profile photo updated."); }); });
  $("removeProfPicBtn").addEventListener("click", () => { if (!state.user) return; state.user.profilePhoto = ""; saveUserUpdate(); renderDashboard(); renderNearbyResults(); showToast("Profile photo removed."); });
  $("profPicVisibilitySelect").addEventListener("change", () => { if (!state.user) return; state.user.profilePicVisibility = $("profPicVisibilitySelect").value; saveUserUpdate(); renderNearbyResults(); showToast(state.user.profilePicVisibility === "nearby" ? "Your profile pic will now display on People Near You (opposite gender only)." : "Profile picture is now Upon Request Only."); });

  $("verificationForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; const phone = $("verifPhone").value.trim(), file = $("verifDoc").files[0]; if (!phone || !file) return; state.user.verified = true; state.user.verifPhone = phone; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail === state.user.email ? { ...x, verified:true } : x); safeStorage.set(KEYS.customIntros, state.customIntros); state.verifRequests = state.verifRequests.filter(v => v.targetEmail !== state.user.email); safeStorage.set(KEYS.verifRequests, state.verifRequests); e.target.reset(); renderSections(); renderNearbyResults(); renderMingle(); renderDashboard(); showToast("Account verified!"); });
  $("markAllNotifsReadBtn").addEventListener("click", () => { if (!state.user) return; state.notificationsByUser[state.user.email] = (state.notificationsByUser[state.user.email] || []).map(n => ({ ...n, unread:false })); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderHeaderAuth(); renderDashboard(); });
  $("clearReadNotifsBtn").addEventListener("click", () => { if (!state.user) return; state.notificationsByUser[state.user.email] = (state.notificationsByUser[state.user.email] || []).filter(n => n.unread); safeStorage.set(KEYS.notifications, state.notificationsByUser); renderDashboard(); showToast("Cleared read alerts."); });
  ["prefNotifMsg","prefNotifLikes","prefNotifReqs","prefNotifCalls","prefNotifWaves"].forEach(id => { if ($(id)) $(id).addEventListener("change", () => { if (!state.user) return; state.user.notifPrefs = { msg:$("prefNotifMsg").checked, likes:$("prefNotifLikes").checked, reqs:$("prefNotifReqs").checked, calls:$("prefNotifCalls").checked, waves:$("prefNotifWaves")?$("prefNotifWaves").checked:true }; saveUserUpdate(); showToast("Notification preferences saved."); }); });

  $("editProfileForm").addEventListener("submit", e => {
    e.preventDefault(); if (!state.user) return;
    const n = $("profName").value.trim(), a = parseInt($("profAge").value, 10), g = G.normalizeGender($("profGender").value), c = G.normalizeCountyName($("profCounty").value), ar = $("profArea").value.trim(), em = state.user.email.toLowerCase();
    if (!n || isNaN(a) || a < 18 || !c) { showToast("Enter valid nickname/name, age (18+), and county."); return; }
    state.user = { ...state.user, name:n, age:a, gender:g, county:c, area:ar }; saveUserUpdate();
    state.customIntros = state.customIntros.map(x => x.authorEmail === em ? { ...x, name:n, age:a, gender:g, county:c, area:ar } : x); safeStorage.set(KEYS.customIntros, state.customIntros);
    state.mingleThreads = state.mingleThreads.map(t => ({ ...t, authorName: t.authorEmail===em ? n : t.authorName, comments:(t.comments||[]).map(cm => cm.authorEmail===em ? { ...cm, authorName:n } : cm) })); safeStorage.set(KEYS.mingle, state.mingleThreads);
    state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {});
    Object.values(state.sharedConversations).forEach(th => { if (th.participantProfiles && th.participantProfiles[em]) th.participantProfiles[em] = { name:n, age:a, gender:g, county:c, area:ar }; });
    safeStorage.set(KEYS.sharedConversations, state.sharedConversations);
    syncDefaultCounties(); renderHeaderAuth(); renderMoodArea(); renderSections(); renderNearbyResults(); renderMingle(); renderWaveSection(); renderDashboard(); showToast("Profile updated across all conversations.");
  });

  $("changePwForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; const cur = $("curPwInput").value, nw = $("newPwInput").value, err = $("changePwError"); state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); const acc = state.accounts.find(x => x.email === state.user.email); if (!acc || acc.password !== cur) { err.textContent = "Current password is incorrect."; err.classList.add("is-visible"); return; } if (nw.length < 4) { err.textContent = "New password must be at least 4 characters."; err.classList.add("is-visible"); return; } err.classList.remove("is-visible"); acc.password = nw; safeStorage.set(KEYS.accounts, state.accounts); e.target.reset(); showToast("Password updated."); });
  function savePrivacy() { if (!state.user) return; const pausedAll = $("togglePauseAllDiscovery").checked, p = { showOnlineStatus:$("toggleShowOnline").checked, showLastSeen:$("toggleShowLastSeen").checked, allowNearbyDiscovery:$("toggleAllowNearby").checked, hideFromNearby:$("toggleHideNearby").checked }, am = $("toggleAdultMedia").checked, wci = $("whoCanInitiateSelect").value, aw = $("toggleAllowWaves") ? $("toggleAllowWaves").checked : true; state.user = { ...state.user, pausedAll, allowWaves:aw, whoCanInitiate:wci, privacy:p, adultMediaConfirmed:am }; saveUserUpdate(); state.customIntros = state.customIntros.map(x => x.authorEmail === state.user.email ? { ...x, paused:pausedAll, allowWaves:aw, privacy:p } : x); safeStorage.set(KEYS.customIntros, state.customIntros); if ($("waveAllowSwitch")) $("waveAllowSwitch").checked = aw; renderMoodArea(); renderSections(); renderNearbyResults(); renderWaveSection(); showToast("Privacy & discovery settings saved."); }
  ["togglePauseAllDiscovery","toggleShowOnline","toggleShowLastSeen","toggleAllowNearby","toggleHideNearby","toggleAdultMedia","toggleAllowWaves","whoCanInitiateSelect"].forEach(id => { if ($(id)) $(id).addEventListener("change", savePrivacy); });
  $("techIssueForm").addEventListener("submit", e => { e.preventDefault(); if (!state.user) return; state.techIssues.unshift({ id:"tech_"+Date.now(), reporterEmail:state.user.email, issueType:$("techIssueType").value, description:$("techIssueDesc").value.trim(), createdAt:new Date().toISOString() }); safeStorage.set(KEYS.techIssues, state.techIssues); $("techIssueDesc").value = ""; renderDashboard(); showToast("Technical issue submitted."); });

  $("deleteAccountBtn").addEventListener("click", () => {
    if (!state.user) return; const reason = $("deleteReasonSelect").value;
    openConfirmModal("Confirm Account Deletion", `Reason: "${reason}". This permanently removes your profile, introduction, photos, and favourites, and anonymizes your name in existing chats.`, () => {
      const em = state.user.email.toLowerCase();
      const dels = safeStorage.get(KEYS.deletions, []); dels.unshift({ email:em, reason, deletedAt:new Date().toISOString() }); safeStorage.set(KEYS.deletions, dels);
      state.accounts = state.accounts.filter(a => a.email !== em); safeStorage.set(KEYS.accounts, state.accounts);
      state.customIntros = state.customIntros.filter(i => i.authorEmail !== em); safeStorage.set(KEYS.customIntros, state.customIntros);
      state.mingleThreads = state.mingleThreads.filter(t => t.authorEmail !== em).map(t => ({ ...t, comments:(t.comments||[]).filter(c => c.authorEmail !== em) })); safeStorage.set(KEYS.mingle, state.mingleThreads);
      state.waves = state.waves.filter(w => w.senderEmail !== em && w.recipientEmail !== em); safeStorage.set(KEYS.waves, state.waves);
      state.photoRequests = state.photoRequests.filter(r => r.ownerEmail !== em && r.requesterEmail !== em); safeStorage.set(KEYS.photoRequests, state.photoRequests);
      state.verifRequests = state.verifRequests.filter(v => v.targetEmail !== em && v.requesterEmail !== em); safeStorage.set(KEYS.verifRequests, state.verifRequests);
      state.sharedConversations = safeStorage.get(KEYS.sharedConversations, {});
      Object.values(state.sharedConversations).forEach(th => { if (th.participants.includes(em)) { if (th.participantProfiles && th.participantProfiles[em]) th.participantProfiles[em] = { name:"Deleted Account", age:"", county:"", area:"" }; th.endedBy = th.endedBy || { email:em, name:"Deleted Account", at:Date.now() }; } });
      safeStorage.set(KEYS.sharedConversations, state.sharedConversations);
      delete state.notificationsByUser[em]; safeStorage.set(KEYS.notifications, state.notificationsByUser);
      delete state.favouritesByUser[em]; safeStorage.set(KEYS.favourites, state.favouritesByUser);
      delete state.blockedByUser[em]; safeStorage.set(KEYS.blocked, state.blockedByUser);
      delete state.likesByUser[em]; safeStorage.set(KEYS.likesByUser, state.likesByUser);
      delete state.mingleFavs[em]; safeStorage.set(KEYS.mingleFavs, state.mingleFavs);
      state.user = null; safeStorage.removeSession(KEYS.user); safeStorage.remove(KEYS.user);
      navigateTo("home"); renderSections(); showToast("Account deletion completed.");
    }, "Delete Account");
  });

  /* AUTH & 2-STEP REGISTRATION */
  const closeSignInModal = () => $("signInModal").classList.remove("is-open"), closeRegisterModal = () => $("registerModal").classList.remove("is-open"), closeResetPwModal = () => $("resetPwModal").classList.remove("is-open");
  function openSignInModal(ctx = "") { closeRegisterModal(); closeResetPwModal(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; $("signInHelpBox").hidden = true; $("signInContextNote").textContent = ctx || "Sign in with your existing account to continue."; $("signInModal").classList.add("is-open"); }
  function openRegisterModal(ctx = "") { closeSignInModal(); closeResetPwModal(); $("regStep1").hidden = false; $("regStep2").hidden = true; $("regStep1Error").classList.remove("is-visible"); $("registerError").classList.remove("is-visible"); $("regHelpBox").hidden = true; $("registerContextNote").textContent = ctx || "No photo required · Email stays private · 18+ only."; $("registerModal").classList.add("is-open"); }
  function openResetPwModal() { closeSignInModal(); closeRegisterModal(); $("resetPwError").classList.remove("is-visible"); $("resetPwModal").classList.add("is-open"); }
  $("closeSignInModal").addEventListener("click", closeSignInModal); $("signInModal").addEventListener("click", e => { if (e.target === $("signInModal")) closeSignInModal(); });
  $("closeRegisterModal").addEventListener("click", closeRegisterModal); $("registerModal").addEventListener("click", e => { if (e.target === $("registerModal")) closeRegisterModal(); });
  $("closeResetPwModal").addEventListener("click", closeResetPwModal); $("resetPwModal").addEventListener("click", e => { if (e.target === $("resetPwModal")) closeResetPwModal(); });
  $("openRegisterFromSignIn").addEventListener("click", () => openRegisterModal("Create a new Nia Connect account (18+ only)."));
  $("goToCreateFromNotFound").addEventListener("click", () => { const em = $("loginEmail").value.trim(); openRegisterModal("Create a new Nia Connect account."); if (em) $("regEmail").value = em; });
  $("openSignInFromRegister").addEventListener("click", () => openSignInModal("Sign in with your existing account."));
  $("forgotPwLink").addEventListener("click", openResetPwModal); $("backToSignInFromReset").addEventListener("click", () => openSignInModal("Sign in with your password."));
  $("signInNeedHelpBtn").addEventListener("click", () => { $("signInHelpBox").hidden = !$("signInHelpBox").hidden; });
  $("regNeedHelpBtn").addEventListener("click", () => { $("regHelpBox").hidden = !$("regHelpBox").hidden; });
  $("signInContactHelpBtn").addEventListener("click", () => { closeSignInModal(); navigateTo("info","contact"); });
  $("regContactHelpBtn").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","contact"); });

  $("regNextStepBtn").addEventListener("click", () => {
    const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value, c = G.normalizeCountyName($("regCounty").value);
    if (!n || isNaN(a) || a < 18 || !g || !c) { $("regStep1Error").textContent = "Enter nickname, age 18+, gender, and county."; $("regStep1Error").classList.add("is-visible"); return; }
    $("regStep1Error").classList.remove("is-visible"); $("regStep1").hidden = true; $("regStep2").hidden = false; $("regEmail").focus();
  });
  $("regBackStepBtn").addEventListener("click", () => { $("regStep2").hidden = true; $("regStep1").hidden = false; });

  function completeAuth(u) {
    const m = G.migrateRecord(u).record; m.isOnline = true; m.lastSeenAt = Date.now(); if (typeof m.allowWaves !== "boolean") m.allowWaves = true;
    state.user = m; safeStorage.setSession(KEYS.user, m); safeStorage.set(KEYS.user, m); updatePresence(true);
    closeSignInModal(); closeRegisterModal(); closeResetPwModal(); renderHeaderAuth(); renderMoodArea(); syncDefaultCounties();
    const pending = state.pendingAction; state.pendingAction = null;
    if (!pending || pending.type === "open_dashboard") { state.activeDashTab = "inbox"; state.mobileChatOpen = false; navigateTo("dashboard"); showToast(`Welcome, ${m.name}!`); return; }
    if (state.currentPage !== "meet") navigateTo("meet");
    if (pending.type === "open_nearby_profile") { switchMeetTab("nearby"); const target = getAllNearbyMembers().find(x => x.email === pending.memberEmail); if (target) setTimeout(() => openMemberProfileModal(target), 120); showToast(`Welcome, ${m.name}!`); }
    else if (pending.type === "open_mingle") { switchMeetTab("mingle"); showToast(`Welcome, ${m.name}!`); }
    else if (pending.type === "open_wave") { switchMeetTab("wave"); showToast(`Welcome, ${m.name}!`); }
    else if (pending.type === "like") { toggleMemberLike({ id:pending.introId, authorEmail:pending.targetEmail }); renderSections(); renderNearbyResults(); showToast(`Welcome, ${m.name}!`); }
    else if (pending.type === "favourite") { const s = new Set(state.favouritesByUser[m.email] || []); s.add(pending.memberKey); state.favouritesByUser[m.email] = [...s]; safeStorage.set(KEYS.favourites, state.favouritesByUser); renderHeaderAuth(); renderSections(); renderNearbyResults(); showToast("Added to My Favourites privately."); }
    else if (pending.type === "reply") { const el = getAllIntros().find(x => x.id === pending.introId); if (el) handleReplyClick(el); }
    else if (pending.type === "publish_template") publishSelectedIntroduction(pending.payload);
  }
  $("signInForm").addEventListener("submit", e => { e.preventDefault(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); const em = $("loginEmail").value.trim().toLowerCase(), pw = $("loginPassword").value, acc = state.accounts.find(a => a.email === em); if (!acc) { $("signInNotFoundBox").hidden = false; return; } if (acc.password !== pw) { $("loginError").textContent = "Incorrect password. Please try again."; $("loginError").classList.add("is-visible"); return; } const { password:_, ...safe } = acc; completeAuth(safe); });
  $("registerForm").addEventListener("submit", e => {
    e.preventDefault();
    const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value, c = G.normalizeCountyName($("regCounty").value), ar = $("regArea").value.trim(), em = $("regEmail").value.trim().toLowerCase(), pw = $("regPassword").value;
    if (!em || pw.length < 4 || !$("regAgree18Check").checked) { $("registerError").textContent = "Enter valid email, password (4+ chars), and confirm the 18+ Safety & Privacy agreement."; $("registerError").classList.add("is-visible"); return; }
    state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, []));
    if (state.accounts.some(x => x.email === em)) { $("registerError").textContent = "An account with this email already exists. Click Sign In below."; $("registerError").classList.add("is-visible"); return; }
    const u = { name:n, age:a, gender:G.normalizeGender(g), county:c, area:ar, email:em, password:pw, verified:false, allowWaves:true, pausedAll:false, whoCanInitiate:"anyone", notifPrefs:{ msg:true, likes:true, reqs:true, calls:true, waves:true }, profilePhoto:"", profilePicVisibility:"request", galleryPhotos:["","",""], isOnline:true, lastSeenAt:Date.now(), adultMediaConfirmed:false, privacy:{ showOnlineStatus:true, showLastSeen:true, allowNearbyDiscovery:true, hideFromNearby:false } };
    state.accounts.push(u); safeStorage.set(KEYS.accounts, state.accounts); const { password:_, ...safe } = u; completeAuth(safe);
  });
  $("resetPwForm").addEventListener("submit", e => { e.preventDefault(); const em = $("resetEmail").value.trim().toLowerCase(), npw = $("resetNewPw").value, err = $("resetPwError"); state.accounts = migrateArr(KEYS.accounts, safeStorage.get(KEYS.accounts, [])); const acc = state.accounts.find(a => a.email === em); if (!acc) { err.textContent = "No account found with that email."; err.classList.add("is-visible"); return; } if (npw.length < 4) { err.textContent = "Password must be at least 4 characters."; err.classList.add("is-visible"); return; } acc.password = npw; safeStorage.set(KEYS.accounts, state.accounts); $("resetPwForm").reset(); $("loginEmail").value = em; openSignInModal("Password reset! Sign in with your new password."); });

  function openReportModal(targetType, targetId, lbl, def = "") { state.reportTarget = { targetType, targetId, displayLabel:lbl }; $("reportModalTitle").textContent = targetType==="member"?"Report Member":targetType==="conversation"?"Report Conversation":targetType==="signature"?"Report Nia Signature":"Report Content"; $("reportTargetText").textContent = `Reporting ${lbl}. Confidential review by Nia Connect.`; if (def) $("reportReason").value = def; $("reportExplanation").value = ""; $("reportModal").classList.add("is-open"); }
  const closeReport = () => { $("reportModal").classList.remove("is-open"); state.reportTarget = null; };
  $("closeReportModal").addEventListener("click", closeReport); $("reportModal").addEventListener("click", e => { if (e.target === $("reportModal")) closeReport(); });
  $("reportForm").addEventListener("submit", e => { e.preventDefault(); if (!state.reportTarget) return; const ref = "REP-" + Math.random().toString(36).slice(2,7).toUpperCase(); state.moderationReports.unshift({ id:ref, ...state.reportTarget, reason:$("reportReason").value, explanation:$("reportExplanation").value.trim(), reporterEmail:state.user?state.user.email:"visitor", createdAt:new Date().toISOString() }); safeStorage.set(KEYS.reports, state.moderationReports); closeReport(); renderSections(); renderNearbyResults(); renderMingle(); if (state.currentPage === "dashboard") renderDashboard(); showToast(`Report submitted (${ref}). Thank you for helping keep Nia Connect safe.`); });

  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeAllMenus(); closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeNiaSigModal(); closeReport(); closeConfirm(); } });

  populateLocationsUI();
  renderMoodArea();
  if (window.location.hash.startsWith("#mingle=")) { state.activeMingleId = window.location.hash.replace("#mingle=",""); state.currentPage = "meet"; state.meetTab = "mingle"; }
  else if (["#intros","#nearby","#mingle","#wave"].includes(window.location.hash)) { state.currentPage = "meet"; state.meetTab = window.location.hash.slice(1); }
  navigateTo(state.currentPage, null, true);
  pushAppHistory(true);
  setInterval(checkIncomingCalls, 2500);
})();
