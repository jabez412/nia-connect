(function () {
  const SUPABASE_URL = "https://mbvfbcqnrodxpgadirch.supabase.co";
  const SUPABASE_KEY = "sb_publishable_FDt4swskW9gi4WJkqHFaiw_C5LeXOwh";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const G = window.NiaGeo;
  const $ = id => document.getElementById(id);
  const escapeHtml = s => String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const localNowIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const buildThreadId = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join("__");
  const COLORS = ["#d83b72","#8e24aa","#ef6c00","#6d1d4b","#00897b","#3949ab"];
  const avatarBg = n => { let h = 0; for (let i = 0; i < (n||"N").length; i++) h = (h * 31 + n.charCodeAt(i)) % COLORS.length; return COLORS[Math.abs(h)]; };

  let toastT = null;
  function showToast(m) { $("toast").textContent = m; $("toast").classList.add("is-visible"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("is-visible"), 3600); }
  function formatRelativeTime(ts) { if (!ts) return "Recently"; const ms = typeof ts === "number" ? ts : new Date(ts).getTime(), m = Math.floor(Math.max(0, Date.now() - ms) / 6e4); if (m < 2) return "Just now"; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : (Math.floor(h / 24) === 1 ? "Yesterday" : `${Math.floor(h / 24)}d ago`); }
  function shareSiteOrLink(title, text, url) { if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; } navigator.clipboard?.writeText(url).catch(() => {}); showToast("Copied!"); }
  function playRingBeep() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = new AC(), o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(520, c.currentTime); o.frequency.setValueAtTime(660, c.currentTime + .14); g.gain.setValueAtTime(.06, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .35); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .36); } catch {} }

  const DRAFT_KEY = "nia_msg_drafts_v2";
  const getDraft = k => { try { return (JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"))[k] || ""; } catch { return ""; } };
  const setDraft = (k, val) => { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"); if (val && val.trim()) d[k] = val; else delete d[k]; localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch {} };

  /* STORAGE & COMPRESSION */
  const signedCache = new Map();
  const getPublicMediaUrl = p => (!p || p.startsWith("http") || p.startsWith("data:")) ? (p || "") : (sb.storage.from("nia-public").getPublicUrl(p).data?.publicUrl || "");
  async function getSignedPrivateUrl(p) {
    if (!p) return ""; if (p.startsWith("http") || p.startsWith("data:")) return p;
    const c = signedCache.get(p); if (c && c.exp > Date.now()) return c.url;
    const { data, error } = await sb.storage.from("nia-private").createSignedUrl(p, 3600);
    if (error || !data) return "";
    signedCache.set(p, { url:data.signedUrl, exp:Date.now() + 3000000 }); return data.signedUrl;
  }
  function compressImageBlob(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const max = 800; let { width:w, height:h } = img; if (w > max || h > max) { if (w > h) { h = Math.round((h*max)/w); w = max; } else { w = Math.round((w*max)/h); h = max; } } const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img,0,0,w,h); c.toBlob(b => res(b), "image/jpeg", 0.8); }; img.onerror = rej; img.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); });
  }
  async function uploadToBucket(bucket, path, blob, ct = "image/jpeg") { const { error } = await sb.storage.from(bucket).upload(path, blob, { upsert:true, contentType:ct }); if (error) throw error; return path; }

  /* PWA INSTALL */
  let deferredInstallPrompt = null, lastScrollY = window.scrollY;
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("./sw.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstallPrompt = e; });
  async function handleInstallAppClick() {
    closeAllMenus();
    if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); const r = await deferredInstallPrompt.userChoice.catch(() => ({ outcome:"dismissed" })); if (r.outcome === "accepted") showToast("Nia Connect installed!"); deferredInstallPrompt = null; return; }
    showToast(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "iPhone: Tap Share in Safari → 'Add to Home Screen'." : "Android Chrome: Tap ⋮ → 'Install app'.");
  }
  $("dashInstallAppBtn").addEventListener("click", handleInstallAppClick);
  $("closeInstallBannerBtn").addEventListener("click", () => { $("dashInstallBanner").hidden = true; });
  window.addEventListener("scroll", () => { const y = window.scrollY, nav = $("mobileBottomNav"); if (!nav || nav.hidden) return; if (y > lastScrollY + 18 && y > 80) nav.classList.add("is-hidden-scroll"); else if (y < lastScrollY - 12 || y < 50) nav.classList.remove("is-hidden-scroll"); lastScrollY = y; }, { passive:true });

  const OFFLINE_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#6d1d4b"/><text x="400" y="300" font-family="Georgia,serif" font-size="44" fill="#fff" text-anchor="middle">Nia Connect</text></svg>`);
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
    composerOpen:false, activeDashTab:"inbox", dashMobileMenu:true, inboxFilter:"active", lfSubTab:"likes", adminTab:"verif",
    activeThreadId:null, mobileChatOpen:false, replyingToMessage:null, isSendingMessage:false, isEditingMyIntro:false, showDashPic:false, justMessagedTid:null, justMessagedCardId:null,
    user:null, profilesMap:new Map(), introductions:[], nearbyMembers:[], myLikesSent:[], likesReceived:[], myFavourites:new Set(), myBlocks:new Set(),
    photoRequests:[], verifRequests:[], conversations:[], messagesByThread:{}, tokenHistory:[], notifications:[], waves:[], mingleTopics:[], techIssues:[],
    mingleFilterMode:"all", mingleSearch:"", activeMingleId:null, editingMingleCommentId:null, editingMingleTopicId:null, waveHistoryTab:"received", expandedTextIds:new Set(), activeReplyId:null, highlightedId:null,
    limits:{male:PAGE_SIZE, female:PAGE_SIZE, nearby:PAGE_SIZE, nearPhotos:PHOTO_PAGE_SIZE}, introFilter:{kw:"", age:"any", county:"Nairobi", area:""},
    nearDiscovery:{mode:"none",coords:null,label:"",manualCounty:"Nairobi",manualArea:""}, nearFilters:{dist:"25",age:"any",onlineOnly:false},
    pendingAction:null, pendingAdultAction:null, reportTarget:null, voiceRecorder:null, voiceChunks:[], pendingVoiceBlob:null, pendingVoiceUrl:null, voiceTimerInt:null, voiceSecs:0,
    mingleNewPicFile:null, mingleReplyPicFile:null, selfieStream:null, selfiePrompt:{ type:"blink", text:"Look at camera and blink twice" }, selfieLivenessPassed:false,
    mpesaBundle:{ kes:5, tokens:10 }, regOpenedAt:0, regMathAns:8, introOpenedAt:0, introMathAns:7,
    activeCall:null, peerConn:null, callStream:null, callTimerInt:null, callSeconds:0, micMuted:false, camOff:false,
    selectedTemplateId:null, customMessage:"", meetingLocation:"", meetingDateTime:"", duration:"72h", isPublishing:false, rtChannel:null
  };

  const mapProfile = p => !p ? null : ({ ...p, verified: p.verification_status === "verified", isOnline: Boolean(!p.on_break && p.is_online && (Date.now() - new Date(p.last_seen_at).getTime() <= ONLINE_TTL_MS)) });
  const getMember = id => state.profilesMap.get(id) || null;
  const isMemberVerified = id => Boolean(getMember(id)?.verification_status === "verified");
  const getVerificationBadgeHtml = id => isMemberVerified(id) ? `<span class="verified-pill">Verified</span>` : `<span class="unverified-pill">Unverified</span>`;
  const isUserGenuinelyOnline = rec => Boolean(rec && !rec.on_break && rec.is_online && (Date.now() - new Date(rec.last_seen_at || 0).getTime() <= ONLINE_TTL_MS));
  const getMyExistingIntro = () => state.user ? state.introductions.find(i => i.user_id === state.user.id) : null;
  const isHiddenFromViewer = prof => { if (!prof || !state.user) return false; const hidden = (prof.hidden_areas || []).map(x => x.toLowerCase()), myA = (state.user.area || "").toLowerCase(), searchA = (state.introFilter.area || state.nearDiscovery.manualArea || "").toLowerCase(); return hidden.some(h => (myA && myA.includes(h)) || (searchA && searchA.includes(h))); };

  /* LOADERS & REALTIME */
  async function loadPublicData() {
    const { data: profs } = await sb.from("profiles").select("id,name,age,gender,county,area,hidden_areas,verification_status,profile_photo_path,profile_pic_visibility,allow_waves,paused_all,on_break,hide_from_nearby,allow_nearby_discovery,show_online_status,show_last_seen,who_can_initiate,is_online,last_seen_at,boosted_until");
    state.profilesMap.clear(); (profs || []).forEach(p => state.profilesMap.set(p.id, mapProfile(p)));
    const { data: intros } = await sb.from("introductions").select("*").order("published_at", { ascending:false });
    state.introductions = (intros || []).map(i => { const p = state.profilesMap.get(i.user_id) || {}; return { ...i, ...p, id:i.id, user_id:i.user_id, text:i.text }; }).sort((a,b) => ((b.boosted_until&&new Date(b.boosted_until)>new Date())?1:0) - ((a.boosted_until&&new Date(a.boosted_until)>new Date())?1:0) || new Date(b.published_at) - new Date(a.published_at));
    const { data: mTopics } = await sb.from("mingle_topics").select("*, mingle_comments(*)").order("created_at", { ascending:false });
    state.mingleTopics = (mTopics || []).map(t => ({ ...t, comments:(t.mingle_comments || []).sort((a,b) => new Date(a.created_at) - new Date(b.created_at)) }));
    await loadNearbyMembersRpc();
  }
  async function loadNearbyMembersRpc() {
    const coords = state.nearDiscovery.coords, vArea = state.nearDiscovery.manualArea || state.user?.area || "";
    const { data, error } = await sb.rpc("get_nearby_members", { p_lat:coords?coords.lat:null, p_lng:coords?coords.lng:null, p_max_km:state.nearFilters.dist==="any"?null:Number(state.nearFilters.dist), p_viewer_area:vArea });
    if (!error && data) state.nearbyMembers = data;
  }
  async function loadPrivateUserData() {
    if (!state.user) return; const uid = state.user.id;
    const [prMe, lkS, lkR, fv, bl, pr, vr, cv, ms, nt, wv, ti, th] = await Promise.all([
      sb.from("profiles").select("*").eq("id", uid).single(), sb.from("likes").select("liked_id").eq("liker_id", uid), sb.from("likes").select("*").eq("liked_id", uid).order("created_at", { ascending:false }),
      sb.from("favourites").select("target_id").eq("user_id", uid), sb.from("blocks").select("blocked_id").eq("blocker_id", uid),
      sb.from("photo_requests").select("*").or(`owner_id.eq.${uid},requester_id.eq.${uid}`).order("created_at", { ascending:false }),
      sb.from("verification_requests").select("*").eq("target_id", uid),
      sb.from("conversations").select("*").or(`user_a.eq.${uid},user_b.eq.${uid}`).order("last_message_at", { ascending:false }),
      sb.from("messages").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:true }),
      sb.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending:false }),
      sb.from("waves").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:false }),
      sb.from("tech_issues").select("*").eq("reporter_id", uid).order("created_at", { ascending:false }),
      sb.from("token_transactions").select("*").eq("user_id", uid).order("created_at", { ascending:false })
    ]);
    if (prMe.data) state.user = prMe.data;
    state.myLikesSent = (lkS.data || []).map(x => x.liked_id); state.likesReceived = lkR.data || [];
    state.myFavourites = new Set((fv.data || []).map(x => x.target_id)); state.myBlocks = new Set((bl.data || []).map(x => x.blocked_id));
    state.photoRequests = pr.data || []; state.verifRequests = vr.data || []; state.conversations = cv.data || [];
    state.messagesByThread = {}; (ms.data || []).forEach(m => { (state.messagesByThread[m.conversation_id] = state.messagesByThread[m.conversation_id] || []).push(m); });
    state.notifications = nt.data || []; state.waves = wv.data || []; state.techIssues = ti.data || []; state.tokenHistory = th.data || [];
  }
  function setupRealtime() {
    if (state.rtChannel) sb.removeChannel(state.rtChannel); if (!state.user) return; const uid = state.user.id;
    state.rtChannel = sb.channel("nia-live-" + uid)
      .on("postgres_changes", { event:"*", schema:"public", table:"messages" }, async p => { const m = p.new || p.old; if (!m || (m.sender_id !== uid && m.recipient_id !== uid)) return; await loadPrivateUserData(); renderHeaderAuth(); updateBottomNavBadges(); if (state.currentPage === "dashboard" && (!state.voiceRecorder || state.voiceRecorder.state !== "recording") && (!document.activeElement || document.activeElement.id !== "chatTextInput")) renderDashboard(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"notifications", filter:`user_id=eq.${uid}` }, async () => { await loadPrivateUserData(); renderHeaderAuth(); updateBottomNavBadges(); if (state.currentPage === "dashboard") renderDashboard(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"waves" }, async p => { if (!p.new || (p.new.sender_id !== uid && p.new.recipient_id !== uid)) return; await loadPrivateUserData(); if (state.currentPage === "meet") renderWaveSection(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"call_signals" }, p => { if (p.new) handleIncomingCallSignal(p.new); })
      .on("postgres_changes", { event:"*", schema:"public", table:"mingle_comments" }, async () => { await loadPublicData(); if (state.currentPage === "mingle") renderMingle(); })
      .subscribe();
  }

  /* MODALS & NAVIGATION */
  document.querySelectorAll("[data-pw-for]").forEach(b => b.addEventListener("click", () => { const i = $(b.getAttribute("data-pw-for")), p = i.type === "password"; i.type = p ? "text" : "password"; b.textContent = p ? "Hide" : "Show"; }));
  let confirmCallback = null;
  function openConfirmModal(t, m, fn, ok = "Confirm") { $("confirmModalTitle").textContent = t; $("confirmModalMsg").textContent = m; $("okConfirmBtn").textContent = ok; confirmCallback = fn; $("confirmModal").classList.add("is-open"); }
  const closeConfirm = () => { $("confirmModal").classList.remove("is-open"); confirmCallback = null; };
  $("closeConfirmModal").addEventListener("click", closeConfirm); $("cancelConfirmBtn").addEventListener("click", closeConfirm); $("confirmModal").addEventListener("click", e => { if (e.target === $("confirmModal")) closeConfirm(); });
  $("okConfirmBtn").addEventListener("click", () => { const fn = confirmCallback; closeConfirm(); if (fn) fn(); });

  function openLightbox(src, cap = "", isVid = false) { $("lightboxMediaBox").innerHTML = isVid ? `<video src="${src}" controls autoplay style="width:100%;max-height:70vh;border-radius:14px;background:#000;"></video>` : `<img src="${src}" style="width:100%;max-height:70vh;object-fit:contain;border-radius:14px;background:#1c0e16;"/>`; $("lightboxCaption").textContent = cap; $("photoLightboxModal").classList.add("is-open"); }
  const closeLightbox = () => { $("photoLightboxModal").classList.remove("is-open"); $("lightboxMediaBox").innerHTML = ""; };
  $("closeLightboxModal").addEventListener("click", closeLightbox); $("photoLightboxModal").addEventListener("click", e => { if (e.target === $("photoLightboxModal")) closeLightbox(); });

  function requireAdultConsent(fn) { if (state.user && state.user.adult_media_confirmed) { fn(); return; } state.pendingAdultAction = fn; $("adultConsentModal").classList.add("is-open"); }
  const closeAdultConsent = () => { $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; };
  $("closeAdultConsentModal").addEventListener("click", closeAdultConsent); $("declineAdultConsentBtn").addEventListener("click", closeAdultConsent); $("adultConsentModal").addEventListener("click", e => { if (e.target === $("adultConsentModal")) closeAdultConsent(); });
  $("acceptAdultConsentBtn").addEventListener("click", async () => { if (state.user) { state.user.adult_media_confirmed = true; await sb.from("profiles").update({ adult_media_confirmed:true }).eq("id", state.user.id); } const fn = state.pendingAdultAction; $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; if ($("toggleAdultMedia")) $("toggleAdultMedia").checked = true; showToast("18+ confirmed."); if (fn) fn(); });

  function renderInfoPage(slug) {
    const b = $("infoPageContent");
    if (slug === "about") b.innerHTML = `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across Nairobi hook up, hang out, or fall in love privately.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "how") b.innerHTML = `<span class="section-tag">How It Works</span><h1>Token &amp; Safety Rules</h1><p class="info-lead">Verified Women chat &amp; share 100% free (+5 Paid Tokens bonus). Men start with 4 Free Text Tokens (2 free chats), unlock additional chats for 2 tokens, and unlock photos (5) / videos (10) with Paid Tokens.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "terms") b.innerHTML = `<span class="section-tag">Terms &amp; Conditions</span><h1>Terms of Use</h1><p class="info-lead">Strictly 18+. Commercial solicitation, harassment, scams, and illegal activity are prohibited. Tokens are non-refundable once spent.</p><button type="button" class="btn-primary" id="infoGoMeet">Agree &amp; Continue</button>`;
    else if (slug === "safety") b.innerHTML = `<span class="section-tag">Privacy Policy</span><h1>Privacy &amp; Safety</h1><p class="info-lead">Exact coordinates stay private on our server. Public walls block phone numbers, links, and solicitation keywords. Live verification selfies are deleted after approval.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`;
    else { b.innerHTML = `<span class="section-tag">Contact Us</span><h1>Reach Nia Connect</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`; $("contactUsForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("contact_messages").insert({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim() }); e.target.reset(); showToast("Message sent."); }); }
    if ($("infoGoMeet")) $("infoGoMeet").addEventListener("click", () => navigateTo("meet"));
  }

  function syncDefaultCounties() { ["mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty","introCountyFilter","mingleFilterCounty"].forEach(id => { if ($(id)) $(id).value = "Nairobi"; }); }
  function pushAppHistory(replace = false) { let hash = `#${state.currentPage}`; if (state.currentPage === "meet") hash = `#${state.meetTab}`; else if (state.currentPage === "mingle") hash = state.activeMingleId ? `#mingle=${state.activeMingleId}` : "#mingle"; try { if (replace) history.replaceState({ page:state.currentPage }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage }, "", hash); } catch {} }
  window.addEventListener("popstate", () => { if (document.querySelector(".modal-backdrop.is-open")) { closeAllModals(); return; } const h = location.hash || "#home"; if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); navigateTo("mingle", null, true); } else if (h === "#mingle") { state.activeMingleId = null; navigateTo("mingle", null, true); } else if (["#intros","#nearby","#wave"].includes(h)) { state.meetTab = h.slice(1); navigateTo("meet", null, true); } else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); } else if (h === "#admin" && state.user?.is_admin) navigateTo("admin", null, true); else navigateTo("home", null, true); });

  function updateBottomNavBadges() {
    const showNav = ["meet","mingle","dashboard"].includes(state.currentPage); $("mobileBottomNav").hidden = !showNav; $("mobileBottomNav").classList.remove("is-hidden-scroll");
    const uid = state.user?.id, unreadMsgs = uid ? state.conversations.filter(c => (state.messagesByThread[c.id]||[]).some(m => m.recipient_id === uid && !m.read_at)).length : 0, likesUnseen = uid ? state.notifications.filter(n => n.unread && n.n_type === "like").length : 0;
    $("bottomInboxBadge").hidden = unreadMsgs === 0; $("bottomInboxBadge").textContent = unreadMsgs; $("bottomLikesBadge").hidden = likesUnseen === 0; $("bottomLikesBadge").textContent = likesUnseen;
    document.querySelectorAll("[data-bottom-nav]").forEach(b => { const k = b.getAttribute("data-bottom-nav"); b.classList.toggle("is-active", (k==="discover"&&state.currentPage==="meet")||(k==="inbox"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="inbox")||(k==="likes"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="likesfavs")||(k==="profile"&&state.currentPage==="dashboard"&&state.dashMobileMenu)); });
  }
  document.querySelectorAll("[data-bottom-nav]").forEach(b => b.addEventListener("click", async () => {
    const k = b.getAttribute("data-bottom-nav"); if (k === "discover") { navigateTo("meet"); return; }
    if (!state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to continue."); return; }
    if (k === "inbox") { state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = false; navigateTo("dashboard"); }
    else if (k === "likes") { state.activeDashTab = "likesfavs"; state.dashMobileMenu = false; await sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id).eq("n_type", "like"); await loadPrivateUserData(); navigateTo("dashboard"); }
    else { state.dashMobileMenu = true; navigateTo("dashboard"); }
  }));

  function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to open Profile."); return; }
    if (page === "admin" && (!state.user || !state.user.is_admin)) { showToast("Admin only."); return; }
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page; $("viewHome").hidden = page !== "home"; $("viewInfo").hidden = page !== "info"; $("viewMeet").hidden = page !== "meet"; $("viewMingle").hidden = page !== "mingle"; $("viewDashboard").hidden = page !== "dashboard"; $("viewAdmin").hidden = page !== "admin";
    closeAllMenus(); if (page === "info" && slug) renderInfoPage(slug); renderHeaderAuth(); updateBottomNavBadges();
    if (page === "meet") { syncDefaultCounties(); switchMeetTab(state.meetTab, true); renderMoodArea(); renderSections(); renderNearbyResults(); renderWaveSection(); }
    if (page === "mingle") { syncDefaultCounties(); renderMingle(); }
    if (page === "dashboard") renderDashboard();
    if (page === "admin") loadAndRenderAdmin();
    if (!fromHistory) pushAppHistory(); window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo(el.getAttribute("data-nav")); }));
  document.querySelectorAll("[data-info-page]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo("info", el.getAttribute("data-info-page")); }));
  $("infoBackBtn").addEventListener("click", () => navigateTo(state.lastPageBeforeInfo || "home"));
  function closeAllMenus() { document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); }
  document.addEventListener("click", e => { if (!e.target.closest(".app-menu-wrap")) closeAllMenus(); });
  $("heroVibeJumpBtn").addEventListener("click", () => navigateTo("meet"));
  $("homeShareBtn").addEventListener("click", () => shareSiteOrLink("Nia Connect", "Today Could Be Anything. Join Nia Connect (18+).", window.location.href.split("#")[0]));

  /* HEADER WITH 2-PART TOKEN WALLET + TOP UP */
  function renderAppHeaderNav(el, mode) {
    if (!el) return; const u = state.notifications.filter(n => n.unread).length, loggedIn = Boolean(state.user);
    const walletBtn = loggedIn ? `<button type="button" class="token-wallet-pill" data-wt title="Token Wallet & Top Up">&#128172;${state.user.free_text_tokens||0} &middot; &#129689;${state.user.paid_tokens||0} <span class="topup-plus">+</span></button>` : "";
    el.innerHTML = `${mode!=="home"?`<button type="button" class="nav-chip-btn" data-gh>Home</button>`:""}<button type="button" class="header-mingle-pill${mode==="mingle"?" is-active":""}" data-gmg>Mingle</button>${walletBtn}${loggedIn?`<button type="button" class="header-bell-btn" data-gn>&#128276;${u>0?`<span class="header-bell-badge">${u}</span>`:""}</button><button type="button" class="header-user-chip" data-gd>${escapeHtml(state.user.name)}</button>`:`<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}<div class="app-menu-wrap" style="position:relative;"><button type="button" class="menu-toggle" data-mt>&#9776;</button><nav class="nav-drawer app-drawer" data-dr><ul class="nav-list"><li><a href="#home" class="nav-link" data-gh2>Home</a></li><li><a href="#meet" class="nav-link" data-gmeet>Meet &amp; Date</a></li><li><a href="#mingle" class="nav-link" data-gmg2>Mingle &amp; Discuss</a></li><li class="nav-divider"></li><li><a href="#about" class="nav-link" data-ip="about">About Us</a></li><li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li><li><a href="#terms" class="nav-link" data-ip="terms">Terms</a></li><li><a href="#safety" class="nav-link" data-ip="safety">Privacy Policy</a></li><li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li><li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>${loggedIn&&state.user.is_admin?`<li><button type="button" class="nav-link" data-adm style="color:#8c5a00;">&#128737; Admin Queue</button></li>`:""}${loggedIn?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}</ul></nav></div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const was = dr.classList.contains("is-open"); closeAllMenus(); if (!was) dr.classList.add("is-open"); });
    el.querySelectorAll("[data-gh],[data-gh2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); navigateTo("home"); }));
    el.querySelectorAll("[data-gmg],[data-gmg2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); state.activeMingleId = null; navigateTo("mingle"); }));
    if (el.querySelector("[data-gmeet]")) el.querySelector("[data-gmeet]").addEventListener("click", e => { e.preventDefault(); navigateTo("meet"); });
    el.querySelectorAll("[data-ip]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); navigateTo("info", a.getAttribute("data-ip")); }));
    el.querySelector("[data-inst]").addEventListener("click", handleInstallAppClick);
    if (el.querySelector("[data-adm]")) el.querySelector("[data-adm]").addEventListener("click", () => navigateTo("admin"));
    if (loggedIn) { el.querySelector("[data-wt]").addEventListener("click", openMpesaTopUpModal); el.querySelector("[data-gn]").addEventListener("click", () => { state.activeDashTab = "notifications"; state.dashMobileMenu = false; navigateTo("dashboard"); }); el.querySelector("[data-gd]").addEventListener("click", () => { state.dashMobileMenu = true; state.mobileChatOpen = false; navigateTo("dashboard"); }); el.querySelector("[data-so]").addEventListener("click", performSignOut); }
    else { el.querySelector("[data-si]").addEventListener("click", () => { state.pendingAction = null; openSignInModal("Sign in to Nia Connect."); }); el.querySelector("[data-jn]").addEventListener("click", () => { state.pendingAction = null; openRegisterModal("Create an account (18+ only)."); }); }
  }
  function renderHeaderAuth() { renderAppHeaderNav($("authNavHome"), "home"); renderAppHeaderNav($("authNavMeet"), "meet"); renderAppHeaderNav($("authNavMingle"), "mingle"); renderAppHeaderNav($("authNavDash"), "dash"); }

  /* NAIROBI POPULATE */
  function populateLocationsUI() {
    ["introCountyFilter","mingleFilterCounty","mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty"].forEach(id => { if ($(id)) $(id).innerHTML = `<option value="Nairobi" selected>Nairobi County</option>`; });
    const areasHtml = G.getAreasForCounty("Nairobi").map(a => `<option value="${escapeHtml(a)}"></option>`).join("");
    ["introAreaSuggestions","nearManualAreaSuggestions","waveAreaSuggestions","regAreaSuggestions","profAreaSuggestions"].forEach(id => { if ($(id)) $(id).innerHTML = areasHtml; });
    if ($("meetingDateTimeInput")) $("meetingDateTimeInput").min = localNowIso();
    syncDefaultCounties();
  }

  /* M-PESA TOP-UP MODAL & DARAJA HOOK */
  function openMpesaTopUpModal() {
    if (!state.user) { openSignInModal("Sign in to top up tokens."); return; }
    if (state.user.verif_phone) $("mpesaPhoneInput").value = state.user.verif_phone;
    $("mpesaTopUpModal").classList.add("is-open");
  }
  $("closeMpesaModal").addEventListener("click", () => $("mpesaTopUpModal").classList.remove("is-open"));
  $("mpesaBundlesGrid").querySelectorAll(".mpesa-bundle-btn").forEach(b => b.addEventListener("click", () => {
    $("mpesaBundlesGrid").querySelectorAll(".mpesa-bundle-btn").forEach(x => x.classList.remove("is-selected"));
    b.classList.add("is-selected"); state.mpesaBundle = { kes:Number(b.getAttribute("data-kes")), tokens:Number(b.getAttribute("data-tok")) };
  }));
  $("mpesaStkBtn").addEventListener("click", async () => {
    const ph = $("mpesaPhoneInput").value.trim(); if (!ph) { showToast("Enter Safaricom M-Pesa number."); return; }
    try {
      const res = await fetch("/api/mpesa/stkpush", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ userId:state.user.id, phone:ph, kes:state.mpesaBundle.kes, tokens:state.mpesaBundle.tokens }) });
      if (!res.ok) throw new Error();
      showToast("STK Push sent to your phone — enter M-Pesa PIN.");
    } catch { showToast("Live Daraja STK endpoint not deployed yet — use Simulate M-Pesa Payment below to test!"); }
  });
  $("mpesaSimulateBtn").addEventListener("click", async () => {
    const ph = $("mpesaPhoneInput").value.trim() || "0700000000";
    const { data, error } = await sb.rpc("simulate_mpesa_topup", { p_kes:state.mpesaBundle.kes, p_tokens:state.mpesaBundle.tokens, p_phone:ph });
    if (error || !data?.ok) { showToast(error?.message || "Top-up failed."); return; }
    await loadPrivateUserData(); renderHeaderAuth(); if (state.currentPage === "dashboard") renderDashboard();
    $("mpesaTopUpModal").classList.remove("is-open"); showToast(`+${state.mpesaBundle.tokens} Paid Tokens credited (Test Mode)!`);
  });

  /* LIVE FRONT CAMERA + MEDIAPIPE VERIFICATION */
  function openLiveSelfieModal() {
    if (!state.user) return;
    const prompts = [{ type:"blink", text:"Look at camera and blink twice" }, { type:"turn", text:"Turn your head slightly left" }];
    state.selfiePrompt = prompts[Math.floor(Math.random() * prompts.length)]; state.selfieLivenessPassed = false;
    $("selfiePromptText").textContent = state.selfiePrompt.text; $("selfieStatusText").textContent = "Tap Start Front Camera to begin.";
    $("submitLiveSelfieBtn").hidden = true; $("startSelfieCamBtn").hidden = false;
    if (state.user.verif_phone) $("selfiePhoneInput").value = state.user.verif_phone;
    $("liveSelfieModal").classList.add("is-open");
  }
  function closeLiveSelfieModal() { if (state.selfieStream) { state.selfieStream.getTracks().forEach(t => t.stop()); state.selfieStream = null; } $("selfieVideo").srcObject = null; $("liveSelfieModal").classList.remove("is-open"); }
  $("closeLiveSelfieModal").addEventListener("click", closeLiveSelfieModal); $("openLiveSelfieBtn").addEventListener("click", openLiveSelfieModal); $("dashVerifySelfieBtn").addEventListener("click", openLiveSelfieModal);

  $("startSelfieCamBtn").addEventListener("click", async () => {
    try {
      state.selfieStream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:"user" }, audio:false });
      $("selfieVideo").srcObject = state.selfieStream; $("startSelfieCamBtn").hidden = true; $("selfieStatusText").textContent = "Loading live face liveness check...";
      try {
        const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
        const fs = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
        const fl = await vision.FaceLandmarker.createFromOptions(fs, { baseOptions:{ modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" }, runningMode:"VIDEO", outputFaceBlendshapes:true, numFaces:1 });
        let blinks = 0, wasClosed = false;
        const loop = () => {
          if (!state.selfieStream || state.selfieLivenessPassed) return;
          const res = fl.detectForVideo($("selfieVideo"), performance.now());
          if (res.faceLandmarks && res.faceLandmarks[0]) {
            const bs = res.faceBlendshapes?.[0]?.categories || [], blinkL = bs.find(c => c.categoryName === "eyeBlinkLeft")?.score || 0, noseX = res.faceLandmarks[0][1].x;
            if (state.selfiePrompt.type === "blink") { if (blinkL > 0.45 && !wasClosed) { wasClosed = true; blinks++; } else if (blinkL < 0.25) wasClosed = false; if (blinks >= 2) { state.selfieLivenessPassed = true; $("selfieStatusText").textContent = "✓ Liveness confirmed! Tap Capture & Verify."; $("submitLiveSelfieBtn").hidden = false; return; } }
            else if (noseX > 0.56 || noseX < 0.44) { state.selfieLivenessPassed = true; $("selfieStatusText").textContent = "✓ Head turn confirmed! Tap Capture & Verify."; $("submitLiveSelfieBtn").hidden = false; return; }
          }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      } catch {
        $("selfieStatusText").textContent = "Camera ready — perform the prompt, then tap Capture & Verify."; $("submitLiveSelfieBtn").hidden = false; state.selfieLivenessPassed = true;
      }
    } catch { $("selfieStatusText").textContent = "Front camera access denied."; }
  });

  async function computeQuickFaceSimilarity(canvasEl, refImgUrl) {
    return new Promise(resolve => {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => {
        const s = 16, c1 = document.createElement("canvas"), c2 = document.createElement("canvas"); c1.width = c2.width = s; c1.height = c2.height = s;
        c1.getContext("2d").drawImage(canvasEl,0,0,s,s); c2.getContext("2d").drawImage(img,0,0,s,s);
        const d1 = c1.getContext("2d").getImageData(0,0,s,s).data, d2 = c2.getContext("2d").getImageData(0,0,s,s).data;
        let dot = 0, m1 = 0, m2 = 0; for (let i = 0; i < d1.length; i += 4) { const v1 = (d1[i]+d1[i+1]+d1[i+2])/3, v2 = (d2[i]+d2[i+1]+d2[i+2])/3; dot += v1*v2; m1 += v1*v1; m2 += v2*v2; }
        resolve(dot / (Math.sqrt(m1)*Math.sqrt(m2) || 1));
      };
      img.onerror = () => resolve(0); img.src = refImgUrl;
    });
  }

  $("submitLiveSelfieBtn").addEventListener("click", async () => {
    const ph = $("selfiePhoneInput").value.trim(); if (!ph) { showToast("Enter your Kenya phone number."); return; }
    const v = $("selfieVideo"), c = $("selfieCanvas"); c.width = v.videoWidth || 480; c.height = v.videoHeight || 480; c.getContext("2d").drawImage(v,0,0,c.width,c.height);
    let autoVerify = false;
    if (state.user.profile_photo_path && state.selfieLivenessPassed) {
      const refUrl = state.user.profile_pic_visibility === "nearby" ? getPublicMediaUrl(state.user.profile_photo_path) : await getSignedPrivateUrl(state.user.profile_photo_path);
      if (refUrl && (await computeQuickFaceSimilarity(c, refUrl)) >= 0.80) autoVerify = true;
    }
    let docPath = ""; if (!autoVerify) { const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.78)); docPath = await uploadToBucket("nia-private", `${state.user.id}/verif_${Date.now()}.jpg`, blob); }
    const { data, error } = await sb.rpc("complete_selfie_verification", { p_phone:ph, p_auto_verified:autoVerify, p_doc_path:docPath });
    if (error || !data?.ok) { showToast(error?.message || "Verification error."); return; }
    closeLiveSelfieModal(); await loadPrivateUserData(); await loadPublicData(); renderHeaderAuth(); renderDashboard();
    showToast(data.status === "verified" ? "Verified ✓! (+5 Paid Tokens awarded for women!)" : "Live selfie submitted for Admin 1-click approval.");
  });

  /* AUTH + ANTI-BOT (MATH + HONEYPOT + 3s TIMER + REMEMBER ME + TERMS) */
  const closeSignInModal = () => $("signInModal").classList.remove("is-open"), closeRegisterModal = () => $("registerModal").classList.remove("is-open"), closeResetPwModal = () => $("resetPwModal").classList.remove("is-open");
  function openSignInModal(ctx = "") { closeRegisterModal(); closeResetPwModal(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; $("signInContextNote").textContent = ctx || "Sign in with your existing account."; $("signInModal").classList.add("is-open"); }
  function openRegisterModal(ctx = "") { closeSignInModal(); closeResetPwModal(); $("regStep1").hidden = false; $("regStep2").hidden = true; $("regStep1Error").classList.remove("is-visible"); $("registerError").classList.remove("is-visible"); state.regOpenedAt = Date.now(); const a = Math.floor(Math.random()*6)+2, b = Math.floor(Math.random()*6)+2; state.regMathAns = a + b; $("regMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; $("regMathAnswer").value = ""; $("registerContextNote").textContent = ctx || "Nairobi · No photo required · 18+ only."; $("registerModal").classList.add("is-open"); }
  function openResetPwModal() { closeSignInModal(); closeRegisterModal(); $("resetPwError").classList.remove("is-visible"); $("resetPwModal").classList.add("is-open"); }
  function closeAllModals() { closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeMemberProfile(); closeLightbox(); closeReport(); closeConfirm(); $("mpesaTopUpModal").classList.remove("is-open"); closeLiveSelfieModal(); }
  $("closeSignInModal").addEventListener("click", closeSignInModal); $("closeRegisterModal").addEventListener("click", closeRegisterModal); $("closeResetPwModal").addEventListener("click", closeResetPwModal); $("closeRecoveryModal").addEventListener("click", () => $("recoverySetPwModal").classList.remove("is-open"));
  $("openRegisterFromSignIn").addEventListener("click", () => openRegisterModal("Create a new Nia Connect account (18+ only).")); $("goToCreateFromNotFound").addEventListener("click", () => { openRegisterModal(); $("regEmail").value = $("loginEmail").value.trim(); }); $("openSignInFromRegister").addEventListener("click", () => openSignInModal());
  $("forgotPwLink").addEventListener("click", openResetPwModal); $("backToSignInFromReset").addEventListener("click", () => openSignInModal());
  $("loginTermsLink").addEventListener("click", () => { closeSignInModal(); navigateTo("info","terms"); }); $("loginPrivacyLink").addEventListener("click", () => { closeSignInModal(); navigateTo("info","safety"); });
  $("regTermsLink").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","terms"); }); $("regPrivacyLink").addEventListener("click", () => { closeRegisterModal(); navigateTo("info","safety"); });
  $("regNextStepBtn").addEventListener("click", () => { const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value; if (!n || isNaN(a) || a < 18 || !g) { $("regStep1Error").textContent = "Enter nickname, age 18+, and gender."; $("regStep1Error").classList.add("is-visible"); return; } $("regStep1Error").classList.remove("is-visible"); $("regStep1").hidden = true; $("regStep2").hidden = false; });
  $("regBackStepBtn").addEventListener("click", () => { $("regStep2").hidden = true; $("regStep1").hidden = false; });

  async function hydrateSignedInUser(authUser) {
    const { data: prof } = await sb.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
    if (!prof) return;
    if (prof.is_suspended) { await sb.auth.signOut(); state.user = null; showToast("Account suspended."); return; }
    state.user = prof;
    if (prof.on_break) { $("breakResumeModal").classList.add("is-open"); return; }
    await sb.from("profiles").update({ is_online:true, last_seen_at:new Date().toISOString() }).eq("id", prof.id);
    await loadPublicData(); await loadPrivateUserData(); setupRealtime(); renderHeaderAuth(); renderMoodArea(); syncDefaultCounties(); updateBottomNavBadges();
  }
  $("stayOnBreakBtn").addEventListener("click", () => { $("breakResumeModal").classList.remove("is-open"); performSignOut(); });
  $("resumeFromBreakBtn").addEventListener("click", async () => { await sb.from("profiles").update({ on_break:false, paused_all:false, is_online:true }).eq("id", state.user.id); $("breakResumeModal").classList.remove("is-open"); await hydrateSignedInUser({ id:state.user.id }); navigateTo("meet"); showToast("Welcome back!"); });

  $("signInForm").addEventListener("submit", async e => {
    e.preventDefault(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true;
    if (!$("loginTermsCheck").checked) { $("loginError").textContent = "Agree to Terms & Privacy Policy."; $("loginError").classList.add("is-visible"); return; }
    localStorage.setItem("nia_remember_me", $("loginRememberCheck").checked ? "1" : "0"); sessionStorage.setItem("nia_tab_active", "1");
    const { data, error } = await sb.auth.signInWithPassword({ email:$("loginEmail").value.trim().toLowerCase(), password:$("loginPassword").value });
    if (error) { $("loginError").textContent = error.message; $("loginError").classList.add("is-visible"); $("signInNotFoundBox").hidden = false; return; }
    closeSignInModal(); await hydrateSignedInUser(data.user);
    if (state.user && !state.user.on_break) { const p = state.pendingAction; state.pendingAction = null; if (!p || p.type === "open_dashboard") { state.dashMobileMenu = true; navigateTo("dashboard"); } else navigateTo("meet"); }
  });

  $("registerForm").addEventListener("submit", async e => {
    e.preventDefault(); $("registerError").classList.remove("is-visible");
    if ($("regWebsiteUrl").value.trim()) return;
    if (Date.now() - state.regOpenedAt < 3000) { $("registerError").textContent = "Please wait a moment before submitting."; $("registerError").classList.add("is-visible"); return; }
    if (parseInt($("regMathAnswer").value, 10) !== state.regMathAns) { $("registerError").textContent = "Arithmetic check incorrect."; $("registerError").classList.add("is-visible"); return; }
    const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = G.normalizeGender($("regGender").value), ar = $("regArea").value.trim(), em = $("regEmail").value.trim().toLowerCase(), pw = $("regPassword").value;
    if (!em || pw.length < 6 || !$("regAgree18Check").checked) { $("registerError").textContent = "Enter valid email, 6+ char password, and confirm 18+."; $("registerError").classList.add("is-visible"); return; }
    localStorage.setItem("nia_remember_me", $("regRememberCheck").checked ? "1" : "0"); sessionStorage.setItem("nia_tab_active", "1");
    const { data, error } = await sb.auth.signUp({ email:em, password:pw });
    if (error) { $("registerError").textContent = error.message; $("registerError").classList.add("is-visible"); return; }
    if (!data.session) { closeRegisterModal(); showToast("Check your email to confirm before signing in."); return; }
    const { error: pe } = await sb.from("profiles").insert({ id:data.user.id, email:em, name:n, age:a, gender:g, county:"Nairobi", area:ar });
    if (pe) { $("registerError").textContent = pe.message; $("registerError").classList.add("is-visible"); return; }
    closeRegisterModal(); await hydrateSignedInUser(data.user);
    if (state.user) { state.dashMobileMenu = true; navigateTo("dashboard"); showToast(g === "male" ? "Welcome! You received 4 Free Text Tokens (2 free chats)." : "Welcome! Verify your live selfie to unlock free unlimited messaging + 5 Paid Tokens."); }
  });

  $("resetPwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.resetPasswordForEmail($("resetEmail").value.trim().toLowerCase(), { redirectTo:location.href.split("#")[0] }); if (error) { $("resetPwError").textContent = error.message; $("resetPwError").classList.add("is-visible"); return; } closeResetPwModal(); showToast("Reset link sent to your email!"); });
  $("recoverySetPwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("recNewPwInput").value }); if (error) { showToast(error.message); return; } $("recoverySetPwModal").classList.remove("is-open"); showToast("Password updated!"); });
  async function performSignOut() { if (state.user) await sb.from("profiles").update({ is_online:false, last_seen_at:new Date().toISOString() }).eq("id", state.user.id); await sb.auth.signOut(); if (state.rtChannel) sb.removeChannel(state.rtChannel); state.user = null; navigateTo("home"); showToast("Signed out."); }

  /* TOKENS, MESSAGING & MEDIA LOCKING */
  async function addNotification(uid, { type, category, text, targetTab = "inbox", refId = "" }) { if (!uid) return; const rec = getMember(uid), p = (rec && rec.notif_prefs) || { msg:true, likes:true, reqs:true, calls:true, waves:true }; if (category && p[category] === false) return; await sb.from("notifications").insert({ user_id:uid, n_type:type, text, target_tab:targetTab, ref_id:String(refId||"") }); }
  async function sendPrivateMessage({ recipientId, text = "", mediaBlob = null, mediaType = "", voiceBlob = null, replyTo = "", bypassCheck = false }) {
    if (!state.user) return { ok:false, error:"Sign in first." };
    const clean = String(text || "").trim(); if (!clean && !mediaBlob && !voiceBlob) return { ok:false, error:"Write a message or attach media." };
    const tid = buildThreadId(state.user.id, recipientId), [ua, ub] = [state.user.id, recipientId].sort(), ex = state.conversations.find(c => c.id === tid);
    if (ex && ex.ended_by) return { ok:false, error:"Conversation ended." };
    if ((!ex || !ex.unlocked_by_male) && G.containsBlockedContactInfo(clean)) return { ok:false, error:"Phone numbers, handles, URLs, and solicitation keywords are blocked in initial messages." };
    if (!bypassCheck) {
      const { data: uRes, error: uErr } = await sb.rpc("unlock_chat_with_tokens", { p_conv_id:tid, p_recipient_id:recipientId });
      if (uErr) return { ok:false, error:uErr.message };
      if (!uRes?.ok) { if (uRes?.need_topup) openMpesaTopUpModal(); return { ok:false, error:uRes?.error || "Cannot start chat." }; }
    }
    let voicePath = "", mediaPath = "", isLocked = false, unlockCost = 0;
    if (voiceBlob) voicePath = await uploadToBucket("nia-private", `${state.user.id}/voice_${Date.now()}.webm`, voiceBlob, voiceBlob.type || "audio/webm");
    if (mediaBlob) { mediaPath = await uploadToBucket("nia-private", `${state.user.id}/chat_${Date.now()}.${mediaType==="video"?"mp4":"jpg"}`, mediaBlob, mediaBlob.type || "image/jpeg"); isLocked = true; unlockCost = mediaType === "video" ? 10 : 5; }
    if (!ex) await sb.from("conversations").insert({ id:tid, user_a:ua, user_b:ub, unlocked_by_male:(state.user.gender==="male"||bypassCheck), last_message_at:new Date().toISOString() });
    else await sb.from("conversations").update({ archived_by:(ex.archived_by||[]).filter(x=>x!==state.user.id&&x!==recipientId), last_message_at:new Date().toISOString() }).eq("id", tid);
    const { error } = await sb.from("messages").insert({ conversation_id:tid, sender_id:state.user.id, recipient_id:recipientId, text:clean, media_path:mediaPath, media_type:mediaType, voice_path:voicePath, is_locked:isLocked, unlock_cost:unlockCost, reply_to:replyTo||"" });
    if (error) return { ok:false, error:error.message };
    await addNotification(recipientId, { type:mediaPath?"media":voicePath?"voice":"message", category:"msg", refId:tid, text:mediaPath?`${state.user.name} sent a private ${mediaType}.`:`New message from ${state.user.name}.`, targetTab:"inbox" });
    await loadPrivateUserData(); renderHeaderAuth(); state.activeThreadId = tid; return { ok:true, threadId:tid };
  }

  /* INTRODUCTIONS, NEARBY, WAVE, MINGLE, PROFILE MODAL, DASHBOARD, ADMIN */
  function switchMeetTab(t, f = false) { state.meetTab = t; document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t)); $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabWave").hidden = t !== "wave"; if (t === "nearby") renderNearbyResults(); if (t === "wave") renderWaveSection(); if (!f && state.currentPage === "meet") pushAppHistory(); }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));

  $("toggleMoodComposerBtn").addEventListener("click", () => { state.composerOpen = !state.composerOpen; if (state.composerOpen) { state.introOpenedAt = Date.now(); const a = Math.floor(Math.random()*5)+2, b = Math.floor(Math.random()*5)+2; state.introMathAns = a + b; $("introMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; } renderMoodArea(); });
  $("boostMyIntroBtn").addEventListener("click", async () => { const { data, error } = await sb.rpc("boost_my_profile"); if (error || !data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || error?.message); return; } await loadPrivateUserData(); await loadPublicData(); renderHeaderAuth(); renderSections(); showToast("Boosted to the top for 24 hours!"); });
  function renderMoodArea() {
    const ex = getMyExistingIntro();
    if (state.user && ex && !state.isEditingMyIntro) { $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true; $("myStoryPreviewText").textContent = ex.text; const isExp = ex.expires_at && Date.now() > new Date(ex.expires_at).getTime(); $("myStoryStatusPill").textContent = isExp ? "Expired" : (ex.paused ? "Paused" : "Live"); return; }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro; $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Vibe"; $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro; $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen);
    if (!$("moodComposerBody").hidden) { $("moodGrid").innerHTML = ""; MOOD_TEMPLATES.forEach(tpl => { const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button"; b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`; b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}</div>`; b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; renderMoodArea(); }); $("moodGrid").appendChild(b); }); $("moodFollowup").hidden = !state.selectedTemplateId; if (state.selectedTemplateId) { const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); $("customMessagePanel").hidden = !sel.isCustom; $("previewPublicCard").innerHTML = `<p class="intro-text">${escapeHtml(sel.isCustom?(state.customMessage||"..."):sel.text)}</p>`; } }
  }
  $("editExistingStoryBtn").addEventListener("click", () => { state.isEditingMyIntro = true; state.composerOpen = true; state.introOpenedAt = Date.now(); const ex = getMyExistingIntro(); state.selectedTemplateId = ex.template_id || "custom"; if (state.selectedTemplateId==="custom") state.customMessage = ex.text; renderMoodArea(); });
  $("manageStoryInDashBtn").addEventListener("click", () => { state.activeDashTab = "myintros"; state.dashMobileMenu = false; navigateTo("dashboard"); });
  $("cancelEditIntroBtn").addEventListener("click", () => { state.isEditingMyIntro = false; state.composerOpen = false; renderMoodArea(); });
  $("customMessageInput").addEventListener("input", () => { state.customMessage = $("customMessageInput").value; $("customCharCount").textContent = `${state.customMessage.length} / 600`; });
  $("publishIntroBtn").addEventListener("click", async () => {
    if ($("introWebsiteUrl").value.trim()) return;
    if (Date.now() - state.introOpenedAt < 3000) { showToast("Please wait 3 seconds before publishing."); return; }
    if (parseInt($("introMathAnswer").value, 10) !== state.introMathAns) { showToast("Solve the quick math check first."); return; }
    const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) return;
    const msg = sel.isCustom ? $("customMessageInput").value.trim() : sel.text;
    if (sel.isCustom && (msg.length < 15 || G.containsBlockedContactInfo(msg))) { showToast("Write 15+ chars with no phone numbers, handles, URLs, or solicitation keywords."); return; }
    if (!state.user) { openSignInModal("Sign in to publish."); return; }
    const dur = $("introDurationSelect").value, exp = new Date(Date.now() + (dur==="24h"?864e5:2592e5)).toISOString();
    await sb.from("introductions").upsert({ user_id:state.user.id, text:msg, template_id:sel.id, meeting_location:$("meetingLocationInput").value.trim(), meeting_datetime:$("meetingDateTimeInput").value, duration:dur, expires_at:exp, published_at:new Date().toISOString() }, { onConflict:"user_id" });
    state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; await loadPublicData(); renderMoodArea(); renderSections(); showToast("Published!");
  });

  function renderIntroCard(item, distBadge = "") {
    const uid = item.user_id || item.id, acc = getMember(uid) || item, cid = uid, text = item.text || item.intro_text || "Available nearby.";
    const exp = state.expandedTextIds.has(cid), trunc = text.length > 140, disp = (exp || !trunc) ? text : text.slice(0,136) + "...";
    const liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), replyOpen = state.user && state.activeReplyId === uid, online = isUserGenuinelyOnline(acc), boosted = acc.boosted_until && new Date(acc.boosted_until) > new Date();
    const card = document.createElement("article"); card.className = `intro-card${boosted?" is-boosted":""}`;
    card.innerHTML = `<div class="intro-row-top"><div class="intro-profile-zone" data-act="prof"><div class="intro-avatar-circle" style="background:${avatarBg(acc.name)};">${escapeHtml(String(acc.name||"NC").slice(0,2).toUpperCase())}${online?`<span class="avatar-online-dot"></span>`:""}</div><div style="min-width:0;flex:1;"><div class="intro-title-line"><button type="button" class="intro-author-btn">${escapeHtml(acc.name)}, ${acc.age}</button>${getVerificationBadgeHtml(uid)}${boosted?`<span class="boost-pill">&#9889; Boosted</span>`:""}</div><div class="intro-time-line${online?"":" is-offline"}">${online?"🟢 Online now":formatLastSeen(acc.last_seen_at)}</div><div class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} ${distBadge}</div></div></div><button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button></div><p class="intro-text">${escapeHtml(disp)}</p>${trunc?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less":"View More"}</button>`:""}${item.published_at?`<div class="intro-posted-foot">Posted ${formatRelativeTime(item.published_at)}</div>`:""}<div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Saved":"&#9734; Save"}</button></div><button type="button" class="report-btn" data-act="rep">Report</button></div>${replyOpen?`<form class="reply-box" data-act="srep"><textarea class="textarea-input" rows="2" placeholder="Reply (2 Tokens for men, free for verified women)..." required></textarea><div class="reply-box-actions"><button type="submit" class="btn-primary">Send (Unlock Chat)</button><button type="button" class="btn-ghost" data-act="crep">Cancel</button></div></form>`:""}`;
    card.querySelector('[data-act="prof"]').addEventListener("click", () => openMemberProfileModal(acc));
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal(acc));
    if (card.querySelector('[data-act="rm"]')) card.querySelector('[data-act="rm"]').addEventListener("click", () => { exp?state.expandedTextIds.delete(cid):state.expandedTextIds.add(cid); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="like"]').addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } state.myLikesSent.includes(uid) ? await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", uid) : await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:uid }); await loadPrivateUserData(); renderSections(); });
    card.querySelector('[data-act="fav"]').addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } state.myFavourites.has(uid) ? await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", uid) : await sb.from("favourites").upsert({ user_id:state.user.id, target_id:uid }); await loadPrivateUserData(); renderSections(); });
    card.querySelector('[data-act="reply"]').addEventListener("click", async () => { if (!state.user) { openSignInModal("Sign in to reply."); return; } const { count } = await sb.from("conversations").select("id", { count:"exact", head:true }).or(`user_a.eq.${uid},user_b.eq.${uid}`).eq("unlocked_by_male", false); if ((count || 0) >= 15) { showToast("This post has reached the 15-reply pending cap."); return; } state.activeReplyId = state.activeReplyId === uid ? null : uid; renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="rep"]').addEventListener("click", () => openReportModal("introduction", uid, acc.name));
    const rf = card.querySelector('[data-act="srep"]'); if (rf) { rf.querySelector('[data-act="crep"]').addEventListener("click", () => { state.activeReplyId = null; renderSections(); }); rf.addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:rf.querySelector("textarea").value.trim() }); if (!res.ok) { showToast(res.error); return; } state.activeReplyId = null; renderSections(); showToast("Message sent!"); }); }
    return card;
  }

  function renderSections() {
    const active = state.introductions.filter(i => !i.paused && !i.paused_all && !i.on_break && (!i.expires_at || Date.now() < new Date(i.expires_at).getTime()) && !state.myBlocks.has(i.user_id) && !isHiddenFromViewer(i));
    [["male",$("menSection"),$("menList"),$("menCount")],["female",$("womenSection"),$("womenList"),$("womenCount")]].forEach(([g, sec, listEl, cntEl]) => {
      if (state.user) sec.hidden = state.user.gender === g;
      const items = active.filter(i => i.gender === g); cntEl.textContent = items.length; listEl.innerHTML = !items.length ? `<div class="section-empty-box"><p>No introductions yet.</p></div>` : ""; items.forEach(i => listEl.appendChild(renderIntroCard(i)));
    });
  }

  function renderNearbyResults() {
    const listEl = $("nearResultsList"), photoGrid = $("nearPhotoGrid"), tg = state.user ? (state.user.gender==="male"?"female":"male") : state.nearGuestGender;
    const filtered = state.nearbyMembers.filter(m => tg==="all" || m.gender === tg);
    const photos = filtered.filter(m => m.profile_photo_path && m.profile_pic_visibility === "nearby");
    $("nearPhotoCount").textContent = photos.length; photoGrid.innerHTML = !photos.length ? `<div class="section-empty-box" style="grid-column:1/-1;"><p>No nearby photo cards.</p></div>` : "";
    photos.forEach(item => { const c = document.createElement("div"); c.className = "badoo-card"; c.innerHTML = `<img src="${getPublicMediaUrl(item.profile_photo_path)}" class="badoo-card-img${!state.user?" is-blurred":""}"/><div class="badoo-overlay"><div class="badoo-name">${state.user?`${escapeHtml(item.name)}, ${item.age}`:`Member, ${item.age}`}</div><div class="badoo-meta">${item.distance_km!==null?G.formatDistanceLabel(item.distance_km):G.formatAuthorLocation(item)}</div></div>`; c.addEventListener("click", () => state.user ? openMemberProfileModal(item) : openRegisterModal("Sign up free to view.")); photoGrid.appendChild(c); });
    const disc = filtered.filter(m => !m.profile_photo_path || m.profile_pic_visibility !== "nearby");
    $("nearCount").textContent = disc.length; listEl.innerHTML = !disc.length ? `<div class="section-empty-box"><p>No discreet nearby members.</p></div>` : "";
    disc.forEach(item => listEl.appendChild(renderIntroCard(item, item.distance_km!==null?`<span class="dist-pill">${G.formatDistanceLabel(item.distance_km)}</span>`:"")));
  }
  $("requestGpsBtn").addEventListener("click", () => navigator.geolocation?.getCurrentPosition(async pos => { state.nearDiscovery.coords = { lat:pos.coords.latitude, lng:pos.coords.longitude }; if (state.user) await sb.rpc("upsert_my_location", { p_lat:pos.coords.latitude, p_lng:pos.coords.longitude }); await loadNearbyMembersRpc(); renderNearbyResults(); showToast("Location updated."); }, () => showToast("Location denied.")));

  /* PROFILE MODAL & REQUESTS */
  async function openMemberProfileModal(member) {
    const uid = member.user_id || member.id, acc = getMember(uid) || member;
    const profVis = acc.profile_pic_visibility || "request", pReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="profile")?.status||"none") : "none";
    const gReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="gallery")?.status||"none") : "none";
    const vReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="video")?.status||"none") : "none";
    $("memberProfileBody").innerHTML = `<h2 class="modal-title">${escapeHtml(acc.name)}, ${acc.age}</h2><p class="field-hint" style="margin-bottom:10px;">${escapeHtml(G.formatAuthorLocation(acc))} · ${getVerificationBadgeHtml(uid)}</p>${(member.text||member.intro_text)?`<p class="intro-text">${escapeHtml(member.text||member.intro_text)}</p>`:""}<div class="settings-card"><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="reqPBtn">${pReq==="approved"?"View Profile Pic":(pReq==="pending"?"Requested":"Request Profile Pic")}</button><button type="button" class="btn-secondary" id="reqGBtn">${gReq==="approved"?"View Photos":(gReq==="pending"?"Requested":"Request Photos")}</button><button type="button" class="btn-secondary" id="reqVBtn">${vReq==="approved"?"View Video":(vReq==="pending"?"Requested":"Request Video")}</button></div></div><form class="reply-box" id="profReplyForm"><textarea class="textarea-input" rows="2" placeholder="Send private message..." required></textarea><button type="submit" class="btn-primary" style="margin-top:8px;">Send Message</button></form>`;
    const reqMedia = async type => {
      if (!state.user) { openSignInModal(); return; }
      requireAdultConsent(async () => {
        const st = type==="profile"?pReq:type==="gallery"?gReq:vReq;
        if (st === "approved") {
          const { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", uid).single();
          const path = type==="profile"?fp?.profile_photo_path:type==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean);
          if (!path) { showToast("No file uploaded yet."); return; }
          openLightbox(await getSignedPrivateUrl(path), `${acc.name}'s ${type}`, type === "video"); return;
        }
        await sb.from("photo_requests").upsert({ owner_id:uid, requester_id:state.user.id, req_type:type, status:"pending" }, { onConflict:"owner_id,requester_id,req_type" });
        await sendPrivateMessage({ recipientId:uid, text:`${type==="video"?"🎥":"📸"} ${type} requested.`, bypassCheck:true });
        await loadPrivateUserData(); showToast("Request sent!"); openMemberProfileModal(acc);
      });
    };
    $("reqPBtn").addEventListener("click", () => reqMedia("profile")); $("reqGBtn").addEventListener("click", () => reqMedia("gallery")); $("reqVBtn").addEventListener("click", () => reqMedia("video"));
    $("profReplyForm").addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:$("profReplyForm").querySelector("textarea").value.trim() }); if (!res.ok) { showToast(res.error); return; } closeMemberProfile(); state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = true; navigateTo("dashboard"); });
    $("memberProfileModal").classList.add("is-open");
  }
  const closeMemberProfile = () => $("memberProfileModal").classList.remove("is-open");
  $("closeMemberProfileModal").addEventListener("click", closeMemberProfile);

  /* DASHBOARD: INBOX (BLURRED TEASERS & LOCKED 5/10-TOKEN MEDIA) + WALLET + HIDDEN AREAS + BREAK + ADMIN */
  function switchDashTab(t) { state.activeDashTab = t; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === t)); ["inbox","notifications","myintros","likesfavs","media","wallet","settings"].forEach(k => { const map = { inbox:"dashTabInbox", notifications:"dashTabNotifications", myintros:"dashTabMyIntros", likesfavs:"dashTabLikesFavs", media:"dashTabMedia", wallet:"dashTabWallet", settings:"dashTabSettings" }; $(map[k]).hidden = k !== t; }); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { state.dashMobileMenu = false; switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  $("dashBackToMenuBtn").addEventListener("click", () => { state.dashMobileMenu = true; renderDashboard(); });
  $("dashAdminNavBtn").addEventListener("click", () => navigateTo("admin"));
  $("walletOpenTopUpBtn").addEventListener("click", openMpesaTopUpModal);

  async function renderDashboard() {
    if (!state.user) return; const uid = state.user.id;
    $("dashShell").classList.toggle("is-menu-mode", state.dashMobileMenu); $("dashShell").classList.toggle("is-panel-mode", !state.dashMobileMenu); $("dashMobileBackRow").hidden = state.dashMobileMenu;
    $("dashWelcomeTitle").textContent = state.user.name; $("dashProfileMeta").textContent = `${state.user.age} · ${state.user.gender} · ${G.formatAuthorLocation(state.user)}`;
    $("dashVerifySelfieBtn").hidden = state.user.verification_status === "verified"; $("dashVerifiedBadgeWrap").innerHTML = getVerificationBadgeHtml(uid);
    $("dashAdminNavBtn").hidden = !state.user.is_admin;
    $("walletFreeBal").textContent = state.user.free_text_tokens || 0; $("walletPaidBal").textContent = state.user.paid_tokens || 0;
    $("walletTabCount").textContent = (state.user.free_text_tokens||0) + (state.user.paid_tokens||0);
    $("tokenHistoryList").innerHTML = !state.tokenHistory.length ? `<div class="section-empty-box"><p>No token transactions yet.</p></div>` : state.tokenHistory.map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.reason)}</div><div class="dash-item-meta">${t.token_type==="free_text"?"Free Text":"Paid"} · ${formatRelativeTime(t.created_at)}</div></div><strong style="color:${t.amount>0?"#166c3c":"#a93226"};">${t.amount>0?"+":""}${t.amount}</strong></div>`).join("");

    const inboxBox = $("inboxContainer"), visTh = state.conversations.filter(c => !state.myBlocks.has(c.user_a===uid?c.user_b:c.user_a));
    $("inboxTabCount").textContent = visTh.length;
    if (!visTh.length) inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No conversations yet.</p></div>`;
    else {
      if (!state.activeThreadId || !visTh.some(t => t.id === state.activeThreadId)) state.activeThreadId = visTh[0].id;
      const act = visTh.find(t => t.id === state.activeThreadId), msgs = state.messagesByThread[act.id] || [], pid = act.user_a === uid ? act.user_b : act.user_a, partner = getMember(pid) || { id:pid, name:"Member" };
      const lockedForMe = state.user.gender === "male" && !act.unlocked_by_male && msgs.some(m => m.sender_id === pid);
      const mediaUrls = {}; for (const m of msgs) { if (m.media_path && (!m.is_locked || (m.unlocked_by||[]).includes(uid) || state.user.gender === "female")) mediaUrls[m.id] = await getSignedPrivateUrl(m.media_path); }
      inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const p=getMember(t.user_a===uid?t.user_b:t.user_a)||{name:"Member"};return`<button type="button" class="thread-card-clean${t.id===act.id?" is-active":""}" data-tid="${t.id}"><strong>${escapeHtml(p.name)}</strong></button>`}).join("")}</div><div class="inbox-chat-box"><div class="chat-header"><button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr;</button><strong>${escapeHtml(partner.name)}</strong><div class="chat-visible-actions"><button type="button" class="chat-act-pill" id="chatProfBtn">Profile</button><button type="button" class="chat-act-pill is-danger" id="chatBlkBtn">Block</button></div></div><div class="chat-messages">${lockedForMe ? `<div class="blurred-teaser-box"><span class="blurred-text">${escapeHtml(msgs[0]?.text || "Hey there...")}</span><button type="button" class="btn-coral" id="unlockChatBtn">&#128274; Unlock Reply (2 Tokens)</button></div>` : msgs.map(m => { const isMe = m.sender_id === uid, isLockedMedia = m.is_locked && !isMe && state.user.gender === "male" && !(m.unlocked_by||[]).includes(uid); return `<div class="msg-bubble ${isMe?"is-me":"is-them"}">${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${m.media_path?(isLockedMedia?`<div class="locked-media-card"><p style="font-size:.82rem;margin-bottom:6px;">Private ${m.media_type} locked</p><button type="button" class="btn-coral" data-unlock-media="${m.id}">&#128274; Unlock ${m.media_type==="video"?"Video (10 Paid Tokens)":"Photo (5 Paid Tokens)"}</button></div>`:(m.media_type==="video"?`<video controls src="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;margin-top:6px;"></video>`:`<img src="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;object-fit:cover;margin-top:6px;"/>`)):""}</div>`; }).join("")}</div>${lockedForMe ? "" : `<form class="chat-composer" id="inboxChatForm"><div style="display:flex;gap:6px;"><input id="chatTextInput" class="text-input" placeholder="Message ${escapeHtml(partner.name)}..."/><button type="submit" class="btn-primary">Send</button></div><div class="voice-row"><label class="pill-action-btn" style="cursor:pointer;">&#128247; Photo<input type="file" id="chatPhotoInput" accept="image/*" hidden/></label><label class="pill-action-btn" style="cursor:pointer;">&#127909; Video<input type="file" id="chatVideoInput" accept="video/*" hidden/></label></div></form>`}</div>`;
      inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; renderDashboard(); }));
      $("mobileChatBackBtn").addEventListener("click", () => { state.mobileChatOpen = false; renderDashboard(); });
      $("chatProfBtn").addEventListener("click", () => openMemberProfileModal(partner));
      $("chatBlkBtn").addEventListener("click", () => blockMember(pid, partner.name));
      if ($("unlockChatBtn")) $("unlockChatBtn").addEventListener("click", async () => { const { data } = await sb.rpc("unlock_chat_with_tokens", { p_conv_id:act.id, p_recipient_id:pid }); if (!data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || "Need 2 tokens."); return; } await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); showToast("Chat unlocked!"); });
      inboxBox.querySelectorAll("[data-unlock-media]").forEach(b => b.addEventListener("click", async () => { const { data } = await sb.rpc("unlock_media_message", { p_message_id:b.getAttribute("data-unlock-media") }); if (!data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || "Need Paid Tokens."); return; } await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); showToast("Unlocked!"); }));
      if ($("inboxChatForm")) {
        $("inboxChatForm").addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:pid, text:$("chatTextInput").value.trim() }); if (!res.ok) { showToast(res.error); return; } renderDashboard(); });
        $("chatPhotoInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:await compressImageBlob(f), mediaType:"photo" }); if (!res.ok) showToast(res.error); else renderDashboard(); });
        $("chatVideoInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:f, mediaType:"video" }); if (!res.ok) showToast(res.error); else renderDashboard(); });
      }
    }

    /* HIDDEN NAIROBI AREAS */
    const ha = state.user.hidden_areas || [];
    $("hiddenAreasChips").innerHTML = !ha.length ? `<span class="field-hint">Not hiding in any specific area.</span>` : ha.map(a => `<span class="area-chip">${escapeHtml(a)} <button type="button" data-rm-ha="${escapeHtml(a)}">&times;</button></span>`).join("");
    $("hiddenAreasChips").querySelectorAll("[data-rm-ha]").forEach(b => b.addEventListener("click", async () => { const next = (state.user.hidden_areas||[]).filter(x => x !== b.getAttribute("data-rm-ha")); state.user.hidden_areas = next; await sb.from("profiles").update({ hidden_areas:next }).eq("id", uid); renderDashboard(); showToast("Area removed."); }));
    $("profName").value = state.user.name; $("profAge").value = state.user.age; $("profGender").value = state.user.gender; $("profArea").value = state.user.area || "";
    $("verificationStatusBox").innerHTML = state.user.verification_status === "verified" ? `<span class="verified-pill">&#10003; Verified Member</span>` : `<span class="unverified-pill">${escapeHtml(state.user.verification_status)}</span>`;
  }

  $("addHiddenAreaBtn").addEventListener("click", async () => { const v = $("hiddenAreasInput").value.trim(); if (!v || !state.user) return; const next = [...new Set([...(state.user.hidden_areas||[]), v])]; state.user.hidden_areas = next; await sb.from("profiles").update({ hidden_areas:next }).eq("id", state.user.id); $("hiddenAreasInput").value = ""; renderDashboard(); showToast(`Profile hidden in ${v}.`); });
  $("editProfileForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("profiles").update({ name:$("profName").value.trim(), age:parseInt($("profAge").value,10), gender:$("profGender").value, area:$("profArea").value.trim() }).eq("id", state.user.id); await loadPrivateUserData(); await loadPublicData(); renderHeaderAuth(); renderDashboard(); showToast("Saved!"); });
  $("takeBreakBtn").addEventListener("click", () => openConfirmModal("Take a Break?", "Hides everything about you until you resume.", async () => { await sb.from("profiles").update({ on_break:true, is_online:false }).eq("id", state.user.id); performSignOut(); }, "Take Break"));
  $("deleteAccountBtn").addEventListener("click", () => openConfirmModal("Delete Account?", "Hides profile & submits deletion request.", async () => { await sb.from("deletion_requests").insert({ user_id:state.user.id, email:state.user.email, reason:$("deleteReasonSelect").value }); await sb.from("profiles").update({ is_suspended:true, paused_all:true }).eq("id", state.user.id); performSignOut(); }, "Delete"));

  /* ADMIN QUEUE */
  $("adminBackDashBtn").addEventListener("click", () => navigateTo("dashboard")); $("adminSignOutBtn").addEventListener("click", performSignOut);
  document.querySelectorAll("[data-adm-tab]").forEach(b => b.addEventListener("click", () => { state.adminTab = b.getAttribute("data-adm-tab"); ["verif","reports","tech","contact"].forEach(k => $(`adm${k[0].toUpperCase()+k.slice(1)}List`).hidden = k !== state.adminTab); }));
  async function loadAndRenderAdmin() {
    if (!state.user?.is_admin) return;
    const { data: verifs } = await sb.from("profiles").select("*").eq("verification_status","pending");
    $("admVerifCnt").textContent = (verifs||[]).length; $("admVerifList").innerHTML = !(verifs||[]).length ? `<div class="section-empty-box"><p>No pending verifications.</p></div>` : "";
    for (const v of (verifs||[])) {
      const url = v.verif_doc_path ? await getSignedPrivateUrl(v.verif_doc_path) : "", c = document.createElement("div"); c.className = "dash-item";
      c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(v.name)}, ${v.age} · ${escapeHtml(v.verif_phone)}</strong>${url?`<img src="${url}" style="width:110px;height:110px;object-fit:cover;border-radius:10px;margin-top:6px;display:block;"/>`:""}</div><div class="dash-item-actions"><button type="button" class="btn-primary" data-ap>Approve</button><button type="button" class="btn-danger-soft" data-rj>Reject</button></div>`;
      c.querySelector("[data-ap]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:true }); loadAndRenderAdmin(); showToast("Approved & temp selfie deleted."); });
      c.querySelector("[data-rj]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:false }); loadAndRenderAdmin(); showToast("Rejected."); });
      $("admVerifList").appendChild(c);
    }
  }

  function openReportModal(t, id, lbl) { state.reportTarget = { t, id, lbl }; $("reportTargetText").textContent = `Reporting ${lbl}`; $("reportModal").classList.add("is-open"); }
  const closeReport = () => $("reportModal").classList.remove("is-open"); $("closeReportModal").addEventListener("click", closeReport);
  $("reportForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("moderation_reports").insert({ ref:"REP-"+Date.now().toString(36).toUpperCase(), target_type:state.reportTarget.t, target_id:String(state.reportTarget.id), display_label:state.reportTarget.lbl, reason:$("reportReason").value, explanation:$("reportExplanation").value.trim(), reporter_id:state.user?.id||null }); closeReport(); showToast("Report submitted."); });

  async function initApp() {
    populateLocationsUI();
    sb.auth.onAuthStateChange(e => { if (e === "PASSWORD_RECOVERY") $("recoverySetPwModal").classList.add("is-open"); });
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) await hydrateSignedInUser(session.user); else await loadPublicData();
    navigateTo(location.hash==="#dashboard"&&state.user?"dashboard":location.hash==="#admin"&&state.user?.is_admin?"admin":["intros","nearby","wave"].includes(location.hash.slice(1))?"meet":"home", null, true);
  }
  initApp();
})();

