window.NiaCore = (function () {
  const SUPABASE_URL = "https://ukntpynectovxjjumlqv.supabase.co";
  const SUPABASE_KEY = "sb_publishable_l_0bEhV1_JRfS6XAZXENyA_cr7F-SfD";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const G = window.NiaGeo;
  const $ = id => document.getElementById(id);
  const escapeHtml = s => String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const localNowIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const buildThreadId = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join("__");
  const COLORS = ["#d83b72","#8e24aa","#ef6c00","#7b1d5a","#00897b","#3949ab"];
  const avatarBg = n => { let h = 0; for (let i = 0; i < (n||"N").length; i++) h = (h * 31 + n.charCodeAt(i)) % COLORS.length; return COLORS[Math.abs(h)]; };

  let toastT = null;
  function showToast(m) { $("toast").textContent = m; $("toast").classList.add("is-visible"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("is-visible"), 3800); }
  function formatRelativeTime(ts) { if (!ts) return "Recently"; const ms = typeof ts === "number" ? ts : new Date(ts).getTime(), m = Math.floor(Math.max(0, Date.now() - ms) / 6e4); if (m < 2) return "Just now"; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : (Math.floor(h / 24) === 1 ? "Yesterday" : `${Math.floor(h / 24)}d ago`); }
  function formatLastSeen(ts) { if (!ts) return "Offline"; const m = Math.floor(Math.max(0, Date.now() - new Date(ts).getTime()) / 6e4); if (m < 2) return "Last seen just now"; if (m < 60) return `Last seen ${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `Last seen ${h}h ago` : `${Math.floor(h / 24)}d ago`; }
  function shareSiteOrLink(title, text, url) { if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; } navigator.clipboard?.writeText(url).catch(() => {}); showToast("Link copied — ready to share!"); }
  function playRingBeep() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = new AC(), o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(520, c.currentTime); o.frequency.setValueAtTime(660, c.currentTime + .14); g.gain.setValueAtTime(.06, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .35); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .36); } catch {} }

  const DRAFT_KEY = "nia_msg_drafts_v2";
  const getDraft = k => { try { return (JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"))[k] || ""; } catch { return ""; } };
  const setDraft = (k, val) => { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"); if (val && val.trim()) d[k] = val; else delete d[k]; localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch {} };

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

  const MOOD_TEMPLATES = [
    {id:"mood_1",tag:"Company",text:"I'm lonely, need company"},
    {id:"mood_2",tag:"Night Out",text:"Anyone for a night out"},
    {id:"mood_3",tag:"No Strings",text:"Looking for a hot night with no strings attached."},
    {id:"mood_4",tag:"Late Night",text:"Up late and looking for someone to come over."},
    {id:"mood_5",tag:"Fun Tonight",text:"In the mood for some fun tonight—who's free?"},
    {id:"mood_6",tag:"Good Vibes",text:"Snaps, video chats, and good vibes—let\u2019s connect."},
    {id:"custom",isCustom:true,tag:"Your Own",text:"Write your own message",subtext:"Prefer your own words? Write a personal introduction."}
  ];

  const ONLINE_TTL_MS = 180000;
  const state = {
    currentPage:"home", lastPageBeforeInfo:"home", meetTab:"intros", guestGender:"all", nearGuestGender:"all", vibeChip:"all", introOnlineOnly:false,
    composerOpen:false, activeDashTab:"inbox", dashMobileMenu:true, inboxFilter:"active", lfSubTab:"likes", adminTab:"verif",
    activeThreadId:null, mobileChatOpen:false, replyingToMessage:null, isSendingMessage:false, isEditingMyIntro:false, showDashPic:false, chatMediaMode:"keep",
    user:null, profilesMap:new Map(), introductions:[], nearbyMembers:[], myLikesSent:[], likesReceived:[], myFavourites:new Set(), myBlocks:new Set(),
    photoRequests:[], verifRequests:[], conversations:[], messagesByThread:{}, tokenHistory:[], notifications:[], waves:[], mingleTopics:[], techIssues:[],
    mingleFilterMode:"all", mingleSearch:"", activeMingleId:null, editingMingleCommentId:null, editingMingleTopicId:null, waveHistoryTab:"received", expandedTextIds:new Set(), quickReplyTarget:null, highlightedId:null,
    limits:{male:10, female:10, nearby:10, nearPhotos:8}, introFilter:{kw:"", age:"any", county:"Nairobi", area:""},
    nearDiscovery:{mode:"none",coords:null,label:"",manualCounty:"Nairobi",manualArea:""}, nearFilters:{dist:"any",age:"any",onlineOnly:false},
    pendingAction:null, pendingAdultAction:null, reportTarget:null, voiceRecorder:null, voiceChunks:[], pendingVoiceBlob:null, pendingVoiceUrl:null, voiceTimerInt:null, voiceSecs:0,
    mingleNewPicFile:null, selfieStream:null, selfieRecorder:null, selfieVideoChunks:[], selfieClipBlob:null, selfiePrompt:{ type:"blink", text:"Look at camera and blink twice" }, selfieLivenessPassed:false, selfieFaceSeen:false, selfieVision:null,
    mpesaBundle:{ kes:5, tokens:10 }, regOpenedAt:0, regMathAns:8, introOpenedAt:0, introMathAns:7,
    activeCall:null, peerConn:null, callStream:null, callTimerInt:null, callSeconds:0, micMuted:false, camOff:false,
    selectedTemplateId:null, customMessage:"", meetingLocation:"", meetingDateTime:"", duration:"keep", isPublishing:false, rtChannel:null,
    onRefreshUI: () => {}, onNavigate: () => {}, onPendingAction: () => {}
  };

  const mapProfile = p => !p ? null : ({ ...p, gender:G.normalizeGender(p.gender), verified: p.verification_status === "verified", isOnline: Boolean(!p.on_break && p.is_online && (Date.now() - new Date(p.last_seen_at).getTime() <= ONLINE_TTL_MS)) });
  const getMember = id => state.profilesMap.get(id) || null;
  const isMemberVerified = id => Boolean(getMember(id)?.verification_status === "verified");
  const getVerificationBadgeHtml = id => isMemberVerified(id) ? `<span class="verified-pill">Verified</span>` : `<span class="unverified-pill">Unverified</span>`;
  const isUserGenuinelyOnline = rec => Boolean(rec && !rec.on_break && rec.is_online && (Date.now() - new Date(rec.last_seen_at || 0).getTime() <= ONLINE_TTL_MS));
  const getMyExistingIntro = () => state.user ? state.introductions.find(i => i.user_id === state.user.id) : null;
  const isHiddenFromViewer = prof => {
    if (!prof || !state.user) return false;
    const hidden = (prof.hidden_areas || []).map(x => x.toLowerCase()), myA = (state.user.area || "").toLowerCase(), searchA = (state.introFilter.area || state.nearDiscovery.manualArea || state.nearDiscovery.label || "").toLowerCase();
    return hidden.some(h => (myA && myA.includes(h)) || (searchA && searchA.includes(h)));
  };

  let deferredInstallPrompt = null;
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("./sw.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstallPrompt = e; });
  async function handleInstallAppClick() {
    document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open"));
    if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); const r = await deferredInstallPrompt.userChoice.catch(() => ({ outcome:"dismissed" })); if (r.outcome === "accepted") showToast("Nia Connect installed!"); deferredInstallPrompt = null; return; }
    showToast(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "iPhone: Tap Share in Safari → 'Add to Home Screen'." : "Android Chrome: Tap ⋮ → 'Install app'.");
  }

  function checkLowTokensWarning() {
    if (!state.user) return;
    const tot = (state.user.free_text_tokens || 0) + (state.user.paid_tokens || 0);
    if ((state.user.gender === "male" && tot < 5) || (state.user.gender === "female" && (state.user.paid_tokens || 0) > 0 && (state.user.paid_tokens || 0) < 5)) {
      showToast(`⚠️ Low tokens: ${tot} left (below 5). Tap + to top up via M-Pesa.`);
    }
  }

  function hydratePublicFromCache() {
    try { const c = JSON.parse(sessionStorage.getItem("nia_pub_cache_v1") || "null"); if (!c) return; state.profilesMap.clear(); (c.profs || []).forEach(p => state.profilesMap.set(p.id, mapProfile(p))); state.introductions = c.intros || []; } catch {}
  }
  async function loadPublicData() {
    const [{ data: profs, error: pErr }, { data: intros, error: iErr }] = await Promise.all([
      sb.from("profiles").select("id,name,age,gender,county,area,hidden_areas,verification_status,profile_photo_path,profile_pic_visibility,allow_waves,paused_all,on_break,hide_from_nearby,allow_nearby_discovery,show_online_status,show_last_seen,who_can_initiate,is_online,last_seen_at,boosted_until,is_suspended,created_at"),
      sb.from("introductions").select("*").order("published_at", { ascending:false })
    ]);
    if (pErr) showToast("Profiles error: " + pErr.message);
    if (iErr) showToast("Intros error: " + iErr.message);
    state.profilesMap.clear(); (profs || []).filter(p => !p.is_suspended).forEach(p => state.profilesMap.set(p.id, mapProfile(p)));
    const introByUser = new Map();
    (intros || []).forEach(i => { const p = state.profilesMap.get(i.user_id); if (p) introByUser.set(i.user_id, { ...p, ...i, id:i.id, user_id:i.user_id, text:i.text }); });
    state.profilesMap.forEach((p, uid) => {
      if (!introByUser.has(uid) && !p.paused_all && !p.on_break) {
        introByUser.set(uid, { ...p, id:"auto_"+uid, user_id:uid, text:`Hey, I'm on Nia Connect in ${p.area || "Nairobi"} — let's connect!`, published_at:p.created_at || new Date().toISOString(), paused:false });
      }
    });
    state.introductions = [...introByUser.values()].sort((a,b) => ((b.boosted_until&&new Date(b.boosted_until)>new Date())?1:0) - ((a.boosted_until&&new Date(a.boosted_until)>new Date())?1:0) || new Date(b.published_at) - new Date(a.published_at));
    try { sessionStorage.setItem("nia_pub_cache_v1", JSON.stringify({ profs:profs||[], intros:state.introductions })); } catch {}
  }
  async function loadMingleData() {
    const { data: mTopics, error } = await sb.from("mingle_topics").select("*, mingle_comments(*)").order("created_at", { ascending:false });
    if (error) { showToast("Mingle load error: " + error.message); return; }
    state.mingleTopics = (mTopics || []).map(t => ({ ...t, comments:(t.mingle_comments || []).sort((a,b) => new Date(a.created_at) - new Date(b.created_at)) }));
  }
  async function loadNearbyMembersRpc() {
    if (!state.user) { state.nearbyMembers = []; return; }
    const coords = state.nearDiscovery.coords || (state.user?.area ? G.lookupKnownCoords("Nairobi", state.user.area) : null);
    const vArea = state.nearDiscovery.manualArea || state.user?.area || "";
    const maxKm = (state.nearFilters.dist === "any" || !coords) ? null : Number(state.nearFilters.dist);
    const { data, error } = await sb.rpc("get_nearby_members", { p_lat:coords?coords.lat:null, p_lng:coords?coords.lng:null, p_max_km:maxKm, p_viewer_area:vArea });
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
      sb.from("messages").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:true }).limit(200),
      sb.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending:false }).limit(80),
      sb.from("waves").select("*").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at", { ascending:false }),
      sb.from("tech_issues").select("*").eq("reporter_id", uid).order("created_at", { ascending:false }),
      sb.from("token_transactions").select("*").eq("user_id", uid).order("created_at", { ascending:false }).limit(50)
    ]);
    if (prMe.data) state.user = prMe.data;
    state.myLikesSent = (lkS.data || []).map(x => x.liked_id); state.likesReceived = lkR.data || [];
    state.myFavourites = new Set((fv.data || []).map(x => x.target_id)); state.myBlocks = new Set((bl.data || []).map(x => x.blocked_id));
    state.photoRequests = pr.data || []; state.verifRequests = vr.data || []; state.conversations = cv.data || [];
    state.messagesByThread = {}; (ms.data || []).filter(m => !(m.deleted_for || []).includes(uid)).forEach(m => { (state.messagesByThread[m.conversation_id] = state.messagesByThread[m.conversation_id] || []).push(m); });
    state.notifications = nt.data || []; state.waves = wv.data || []; state.techIssues = ti.data || []; state.tokenHistory = th.data || [];
  }
  function setupRealtime() {
    if (state.rtChannel) sb.removeChannel(state.rtChannel); if (!state.user) return; const uid = state.user.id;
    state.rtChannel = sb.channel("nia-live-" + uid)
      .on("postgres_changes", { event:"*", schema:"public", table:"messages" }, async p => { const m = p.new || p.old; if (!m || (m.sender_id !== uid && m.recipient_id !== uid)) return; await loadPrivateUserData(); state.onRefreshUI(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"notifications", filter:`user_id=eq.${uid}` }, async () => { await loadPrivateUserData(); state.onRefreshUI(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"waves" }, async p => { if (!p.new || (p.new.sender_id !== uid && p.new.recipient_id !== uid)) return; await loadPrivateUserData(); state.onRefreshUI(); })
      .on("postgres_changes", { event:"*", schema:"public", table:"call_signals" }, p => { if (p.new) handleIncomingCallSignal(p.new); })
      .on("postgres_changes", { event:"INSERT", schema:"public", table:"mingle_comments" }, async () => { if (state.currentPage === "mingle") { await loadMingleData(); state.onRefreshUI(); } })
      .subscribe();
  }

  document.querySelectorAll("[data-pw-for]").forEach(b => b.addEventListener("click", () => { const i = $(b.getAttribute("data-pw-for")), p = i.type === "password"; i.type = p ? "text" : "password"; b.textContent = p ? "Hide" : "Show"; }));
  let confirmCallback = null;
  function openConfirmModal(t, m, fn, ok = "Confirm") { $("confirmModalTitle").textContent = t; $("confirmModalMsg").textContent = m; $("okConfirmBtn").textContent = ok; confirmCallback = fn; $("confirmModal").classList.add("is-open"); }
  const closeConfirm = () => { $("confirmModal").classList.remove("is-open"); confirmCallback = null; };
  $("closeConfirmModal").addEventListener("click", closeConfirm); $("cancelConfirmBtn").addEventListener("click", closeConfirm); $("confirmModal").addEventListener("click", e => { if (e.target === $("confirmModal")) closeConfirm(); });
  $("okConfirmBtn").addEventListener("click", () => { const fn = confirmCallback; closeConfirm(); if (fn) fn(); });

  function openLightbox(src, cap = "", mediaKind = false, allowDownload = false) {
    const box = $("lightboxMediaBox");
    if (mediaKind === "voice") box.innerHTML = `<audio src="${src}" controls controlsList="nodownload" autoplay style="width:100%;margin-top:12px;"></audio>`;
    else if (mediaKind === true || mediaKind === "video") box.innerHTML = `<video src="${src}" controls controlsList="nodownload noplaybackrate" disablePictureInPicture oncontextmenu="return false;" autoplay style="width:100%;max-height:70vh;border-radius:14px;background:#000;"></video>`;
    else box.innerHTML = `<img src="${src}" ${allowDownload?"":'oncontextmenu="return false;"'} style="width:100%;max-height:66vh;object-fit:contain;border-radius:14px;background:#1c0e16;"/>${allowDownload ? `<div style="margin-top:10px;"><a href="${src}" download="nia-photo.jpg" target="_blank" rel="noopener" class="btn-secondary" style="display:inline-block;text-decoration:none;">&#11015; Download Photo</a></div>` : ""}`;
    $("lightboxCaption").textContent = cap; $("photoLightboxModal").classList.add("is-open");
  }
  const closeLightbox = () => { $("photoLightboxModal").classList.remove("is-open"); $("lightboxMediaBox").innerHTML = ""; };
  $("closeLightboxModal").addEventListener("click", closeLightbox); $("photoLightboxModal").addEventListener("click", e => { if (e.target === $("photoLightboxModal")) closeLightbox(); });

  function requireAdultConsent(fn) { if (state.user && state.user.adult_media_confirmed) { fn(); return; } state.pendingAdultAction = fn; $("adultConsentModal").classList.add("is-open"); }
  const closeAdultConsent = () => { $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; };
  $("closeAdultConsentModal").addEventListener("click", closeAdultConsent); $("declineAdultConsentBtn").addEventListener("click", closeAdultConsent); $("adultConsentModal").addEventListener("click", e => { if (e.target === $("adultConsentModal")) closeAdultConsent(); });
  $("acceptAdultConsentBtn").addEventListener("click", async () => { if (state.user) { state.user.adult_media_confirmed = true; await sb.from("profiles").update({ adult_media_confirmed:true }).eq("id", state.user.id); } const fn = state.pendingAdultAction; $("adultConsentModal").classList.remove("is-open"); state.pendingAdultAction = null; if ($("toggleAdultMedia")) $("toggleAdultMedia").checked = true; showToast("18+ confirmed."); if (fn) fn(); });

  function openReportModal(t, id, lbl) { state.reportTarget = { t, id, lbl }; $("reportTargetText").textContent = `Reporting ${lbl}`; $("reportModal").classList.add("is-open"); }
  const closeReport = () => $("reportModal").classList.remove("is-open"); $("closeReportModal").addEventListener("click", closeReport); $("reportModal").addEventListener("click", e => { if (e.target === $("reportModal")) closeReport(); });
  $("reportForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("moderation_reports").insert({ ref:"REP-"+Date.now().toString(36).toUpperCase(), target_type:state.reportTarget.t, target_id:String(state.reportTarget.id), display_label:state.reportTarget.lbl, reason:$("reportReason").value, explanation:$("reportExplanation").value.trim(), reporter_id:state.user?.id||null }); closeReport(); showToast("Report submitted."); });

  function openMpesaTopUpModal() { if (!state.user) { openSignInModal("Sign in to top up tokens."); return; } if (state.user.verif_phone) $("mpesaPhoneInput").value = state.user.verif_phone; $("mpesaTopUpModal").classList.add("is-open"); }
  $("closeMpesaModal").addEventListener("click", () => $("mpesaTopUpModal").classList.remove("is-open"));
  $("mpesaBundlesGrid").querySelectorAll(".mpesa-bundle-btn").forEach(b => b.addEventListener("click", () => { $("mpesaBundlesGrid").querySelectorAll(".mpesa-bundle-btn").forEach(x => x.classList.remove("is-selected")); b.classList.add("is-selected"); state.mpesaBundle = { kes:Number(b.getAttribute("data-kes")), tokens:Number(b.getAttribute("data-tok")) }; }));
  $("mpesaStkBtn").addEventListener("click", async () => { const ph = $("mpesaPhoneInput").value.trim(); if (!ph) { showToast("Enter Safaricom M-Pesa number."); return; } try { const res = await fetch("/api/mpesa/stkpush", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ userId:state.user.id, phone:ph, kes:state.mpesaBundle.kes, tokens:state.mpesaBundle.tokens }) }); if (!res.ok) throw new Error(); showToast("STK Push sent — check your phone."); } catch { showToast("Live Daraja server not deployed yet — use Simulate M-Pesa Payment below!"); } });
  $("mpesaSimulateBtn").addEventListener("click", async () => { const ph = $("mpesaPhoneInput").value.trim() || "0700000000"; const { data, error } = await sb.rpc("simulate_mpesa_topup", { p_kes:state.mpesaBundle.kes, p_tokens:state.mpesaBundle.tokens, p_phone:ph }); if (error || !data?.ok) { showToast(error?.message || "Top-up failed."); return; } await loadPrivateUserData(); state.onRefreshUI(); $("mpesaTopUpModal").classList.remove("is-open"); showToast(`+${state.mpesaBundle.tokens} Paid Tokens credited!`); });

  /* FIXED 2-BLINK LIVE CAMERA VERIFICATION */
  function stopSelfieCam() { if (state.selfieRecorder && state.selfieRecorder.state === "recording") try { state.selfieRecorder.stop(); } catch {} if (state.selfieStream) { state.selfieStream.getTracks().forEach(t => t.stop()); state.selfieStream = null; } $("selfieVideo").srcObject = null; }
  function openLiveSelfieModal() {
    if (!state.user) return;
    const prompts = [{ type:"blink", text:"Look at camera and blink twice" }, { type:"turn", text:"Turn your head slightly left" }];
    state.selfiePrompt = prompts[Math.floor(Math.random()*prompts.length)]; state.selfieLivenessPassed = false; state.selfieFaceSeen = false; state.selfieClipBlob = null;
    $("selfiePromptText").textContent = state.selfiePrompt.text; $("selfieStatusText").textContent = "Tap Start Live Camera to record a short verification video.";
    $("selfieReasonBox").hidden = true; $("selfieReasonBox").textContent = "";
    $("startSelfieCamBtn").hidden = false; $("submitLiveSelfieBtn").hidden = true; $("repeatSelfieBtn").hidden = true; $("submitAdminSelfieBtn").hidden = true;
    if (state.user.verif_phone) $("selfiePhoneInput").value = state.user.verif_phone;
    $("liveSelfieModal").classList.add("is-open");
  }
  function closeLiveSelfieModal() { stopSelfieCam(); $("liveSelfieModal").classList.remove("is-open"); }
  $("closeLiveSelfieModal").addEventListener("click", closeLiveSelfieModal);
  function showSelfieFailureReason(reasonText) {
    stopSelfieCam(); $("selfieReasonBox").innerHTML = `<strong>Why automatic verification didn't pass:</strong><br/>${escapeHtml(reasonText)}`; $("selfieReasonBox").hidden = false;
    $("selfieStatusText").textContent = "Repeat in better lighting, or submit to Admin as a last resort.";
    $("startSelfieCamBtn").hidden = true; $("submitLiveSelfieBtn").hidden = true; $("repeatSelfieBtn").hidden = false; $("submitAdminSelfieBtn").hidden = false;
  }
  async function startLiveSelfieCamera() {
    $("selfieReasonBox").hidden = true; $("repeatSelfieBtn").hidden = true; $("submitAdminSelfieBtn").hidden = true; state.selfieLivenessPassed = false; state.selfieFaceSeen = false; state.selfieClipBlob = null;
    try {
      state.selfieStream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:"user" }, audio:false }); $("selfieVideo").srcObject = state.selfieStream; $("startSelfieCamBtn").hidden = true; $("submitLiveSelfieBtn").hidden = false;
      try { const rec = new MediaRecorder(state.selfieStream); state.selfieVideoChunks = []; rec.ondataavailable = e => { if (e.data?.size > 0) state.selfieVideoChunks.push(e.data); }; rec.onstop = () => { state.selfieClipBlob = new Blob(state.selfieVideoChunks, { type:rec.mimeType||"video/webm" }); }; state.selfieRecorder = rec; rec.start(); setTimeout(() => { if (rec.state === "recording") rec.stop(); }, 4500); } catch {}
      $("selfieStatusText").textContent = "Loading live face detector...";
      const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
      const fs = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const fl = await vision.FaceLandmarker.createFromOptions(fs, { baseOptions:{ modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" }, runningMode:"VIDEO", outputFaceBlendshapes:true, numFaces:1 });
      state.selfieVision = { vision, fs }; $("selfieStatusText").textContent = `Camera active — ${state.selfiePrompt.text}`;
      let blinks = 0, wasClosed = false;
      const loop = () => {
        if (!state.selfieStream || state.selfieLivenessPassed) return;
        const res = fl.detectForVideo($("selfieVideo"), performance.now());
        if (res.faceLandmarks?.[0]) {
          state.selfieFaceSeen = true;
          const bs = res.faceBlendshapes?.[0]?.categories || [];
          const bL = bs.find(c => c.categoryName === "eyeBlinkLeft")?.score || 0, bR = bs.find(c => c.categoryName === "eyeBlinkRight")?.score || 0;
          const blinkScore = Math.max(bL, bR), noseX = res.faceLandmarks[0][1].x;
          if (state.selfiePrompt.type === "blink") {
            if (blinkScore > 0.38 && !wasClosed) { wasClosed = true; blinks++; $("selfieStatusText").textContent = `Blink ${blinks}/2 detected — open eyes...`; }
            else if (blinkScore < 0.32 && wasClosed) { wasClosed = false; }
            if (blinks >= 2) { state.selfieLivenessPassed = true; $("selfieStatusText").textContent = "✓ Both blinks confirmed! Tap Capture & Verify."; return; }
          } else if (noseX > 0.56 || noseX < 0.44) { state.selfieLivenessPassed = true; $("selfieStatusText").textContent = "✓ Head turn confirmed! Tap Capture & Verify."; return; }
        } else $("selfieStatusText").textContent = "Move into bright light & face the camera...";
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch { showSelfieFailureReason("Front camera permission was denied or the AI liveness detector couldn't load on your connection."); }
  }
  $("startSelfieCamBtn").addEventListener("click", startLiveSelfieCamera); $("repeatSelfieBtn").addEventListener("click", startLiveSelfieCamera);
  function getFaceRatios(lm) { const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y), es = d(33, 263) || 1; return [d(1,152)/es, d(168,1)/es, d(13,152)/es, d(10,152)/es]; }
  function extractFaceCrop(srcCanvas, lm, flip = false) {
    let minX=1, maxX=0, minY=1, maxY=0;
    lm.forEach(p => { if (p.x<minX) minX=p.x; if (p.x>maxX) maxX=p.x; if (p.y<minY) minY=p.y; if (p.y>maxY) maxY=p.y; });
    const sx = Math.max(0, minX * srcCanvas.width), sy = Math.max(0, minY * srcCanvas.height), sw = Math.max(10, (maxX-minX)*srcCanvas.width), sh = Math.max(10, (maxY-minY)*srcCanvas.height);
    const s = 16, c = document.createElement("canvas"); c.width = s; c.height = s; const ctx = c.getContext("2d");
    if (flip) { ctx.translate(s, 0); ctx.scale(-1, 1); }
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, s, s);
    const d = ctx.getImageData(0,0,s,s).data, g = []; for (let i=0; i<d.length; i+=4) g.push((d[i]+d[i+1]+d[i+2])/3); return g;
  }
  function nccScore(g1, g2) { const m1 = g1.reduce((a,b)=>a+b,0)/g1.length, m2 = g2.reduce((a,b)=>a+b,0)/g2.length; let num=0,s1=0,s2=0; for (let i=0;i<g1.length;i++){const x=g1[i]-m1,y=g2[i]-m2;num+=x*y;s1+=x*x;s2+=y*y;} return num / (Math.sqrt(s1)*Math.sqrt(s2) || 1); }
  async function strictFaceMatch(canvasEl, refImgUrl) {
    try {
      if (!state.selfieVision) return { matched:false, reason:"Live AI model wasn't ready." };
      const resp = await fetch(refImgUrl), blob = await resp.blob(), bmp = await createImageBitmap(blob), refCanvas = document.createElement("canvas"); refCanvas.width = bmp.width; refCanvas.height = bmp.height; refCanvas.getContext("2d").drawImage(bmp, 0, 0);
      const flImg = await state.selfieVision.vision.FaceLandmarker.createFromOptions(state.selfieVision.fs, { baseOptions:{ modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" }, runningMode:"IMAGE", numFaces:1 });
      const r1 = flImg.detect(canvasEl), r2 = flImg.detect(refCanvas);
      if (!r1.faceLandmarks?.[0]) return { matched:false, reason:"No clear face found in your live capture." };
      if (!r2.faceLandmarks?.[0]) return { matched:false, reason:"No clear face found in your uploaded profile photo." };
      const v1 = getFaceRatios(r1.faceLandmarks[0]), v2 = getFaceRatios(r2.faceLandmarks[0]);
      const avgDiff = v1.reduce((acc, val, idx) => acc + Math.abs(val - v2[idx]) / (v2[idx] || 1), 0) / v1.length;
      if (avgDiff > 0.24) return { matched:false, reason:"Your live face geometry did not match your uploaded profile photo closely enough." };
      const gRef = extractFaceCrop(refCanvas, r2.faceLandmarks[0], false);
      const bestNcc = Math.max(nccScore(extractFaceCrop(canvasEl, r1.faceLandmarks[0], false), gRef), nccScore(extractFaceCrop(canvasEl, r1.faceLandmarks[0], true), gRef));
      return bestNcc >= 0.42 ? { matched:true } : { matched:false, reason:"Lighting or shadows on your face differed too much from your profile photo." };
    } catch { return { matched:false, reason:"Could not compare your live video with your profile photo." }; }
  }
  $("submitLiveSelfieBtn").addEventListener("click", async () => {
    const ph = $("selfiePhoneInput").value.trim(); if (!ph) { showToast("Enter your Kenya phone number."); return; }
    const v = $("selfieVideo"), c = $("selfieCanvas"); c.width = v.videoWidth || 480; c.height = v.videoHeight || 480; c.getContext("2d").drawImage(v,0,0,c.width,c.height);
    if (!state.selfieFaceSeen) { showSelfieFailureReason("No face was detected — move into brighter light and face the camera."); return; }
    if (!state.selfieLivenessPassed) { showSelfieFailureReason(`Could not detect "${state.selfiePrompt.text}" clearly — please repeat.`); return; }
    if (!state.user.profile_photo_path) { showSelfieFailureReason("You haven't uploaded a Profile Picture yet for automatic matching. Upload one in My Photos or submit to Admin below."); return; }
    $("selfieStatusText").textContent = "Comparing face with your profile photo...";
    const refUrl = state.user.profile_pic_visibility === "nearby" ? getPublicMediaUrl(state.user.profile_photo_path) : await getSignedPrivateUrl(state.user.profile_photo_path);
    const matchRes = refUrl ? await strictFaceMatch(c, refUrl) : { matched:false, reason:"Could not load your profile photo." };
    if (!matchRes.matched) { showSelfieFailureReason(matchRes.reason); return; }
    const { data, error } = await sb.rpc("complete_selfie_verification", { p_phone:ph, p_auto_verified:true, p_doc_path:"" });
    if (error || !data?.ok) { showToast(error?.message || "Verification error."); return; }
    closeLiveSelfieModal(); await Promise.all([loadPrivateUserData(), loadPublicData()]); state.onRefreshUI(); showToast("Verified ✓!");
  });
  $("submitAdminSelfieBtn").addEventListener("click", async () => {
    const ph = $("selfiePhoneInput").value.trim(); if (!ph) { showToast("Enter your Kenya phone number."); return; }
    showToast("Submitting clip to Admin..."); let docPath = "";
    if (state.selfieClipBlob && state.selfieClipBlob.size > 1000) docPath = await uploadToBucket("nia-private", `${state.user.id}/verif_${Date.now()}.webm`, state.selfieClipBlob, state.selfieClipBlob.type || "video/webm");
    else { const blob = await new Promise(r => $("selfieCanvas").toBlob(r, "image/jpeg", 0.8)); if (blob) docPath = await uploadToBucket("nia-private", `${state.user.id}/verif_${Date.now()}.jpg`, blob); }
    const { data, error } = await sb.rpc("complete_selfie_verification", { p_phone:ph, p_auto_verified:false, p_doc_path:docPath });
    if (error || !data?.ok) { showToast(error?.message || "Failed."); return; }
    closeLiveSelfieModal(); await loadPrivateUserData(); state.onRefreshUI(); showToast("Submitted to Admin Queue!");
  });

  /* AUTH */
  const closeSignInModal = () => $("signInModal").classList.remove("is-open"), closeRegisterModal = () => $("registerModal").classList.remove("is-open"), closeResetPwModal = () => $("resetPwModal").classList.remove("is-open");
  function openSignInModal(ctx = "") { closeRegisterModal(); closeResetPwModal(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; $("signInContextNote").textContent = ctx || "Sign in with your existing account."; $("signInModal").classList.add("is-open"); }
  function openRegisterModal(ctx = "") { closeSignInModal(); closeResetPwModal(); $("regStep1").hidden = false; $("regStep2").hidden = true; $("regStep1Error").classList.remove("is-visible"); $("registerError").classList.remove("is-visible"); state.regOpenedAt = Date.now(); const a = Math.floor(Math.random()*6)+2, b = Math.floor(Math.random()*6)+2; state.regMathAns = a + b; $("regMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; $("regMathAnswer").value = ""; $("registerContextNote").textContent = ctx || "Nairobi · No photo required · 18+ only."; $("registerModal").classList.add("is-open"); }
  function openResetPwModal() { closeSignInModal(); closeRegisterModal(); $("resetPwError").classList.remove("is-visible"); $("resetPwModal").classList.add("is-open"); }
  function closeAllModals() { closeSignInModal(); closeRegisterModal(); closeResetPwModal(); closeAdultConsent(); closeLightbox(); closeReport(); closeConfirm(); $("mpesaTopUpModal").classList.remove("is-open"); closeLiveSelfieModal(); $("memberProfileModal").classList.remove("is-open"); if ($("quickReplyModal")) $("quickReplyModal").classList.remove("is-open"); }
  $("closeSignInModal").addEventListener("click", closeSignInModal); $("closeRegisterModal").addEventListener("click", closeRegisterModal); $("closeResetPwModal").addEventListener("click", closeResetPwModal); $("closeRecoveryModal").addEventListener("click", () => $("recoverySetPwModal").classList.remove("is-open"));
  $("openRegisterFromSignIn").addEventListener("click", () => openRegisterModal("Create a new Nia Connect account (18+ only).")); $("goToCreateFromNotFound").addEventListener("click", () => { openRegisterModal(); $("regEmail").value = $("loginEmail").value.trim(); }); $("openSignInFromRegister").addEventListener("click", () => openSignInModal());
  $("forgotPwLink").addEventListener("click", openResetPwModal); $("backToSignInFromReset").addEventListener("click", () => openSignInModal());
  $("loginTermsLink").addEventListener("click", () => { closeSignInModal(); state.onNavigate("info","terms"); }); $("loginPrivacyLink").addEventListener("click", () => { closeSignInModal(); state.onNavigate("info","safety"); });
  $("regTermsLink").addEventListener("click", () => { closeRegisterModal(); state.onNavigate("info","terms"); }); $("regPrivacyLink").addEventListener("click", () => { closeRegisterModal(); state.onNavigate("info","safety"); });
  $("regNextStepBtn").addEventListener("click", () => { const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = $("regGender").value; if (!n || isNaN(a) || a < 18 || !g) { $("regStep1Error").textContent = "Enter nickname, age 18+, and gender."; $("regStep1Error").classList.add("is-visible"); return; } $("regStep1Error").classList.remove("is-visible"); $("regStep1").hidden = true; $("regStep2").hidden = false; });
  $("regBackStepBtn").addEventListener("click", () => { $("regStep2").hidden = true; $("regStep1").hidden = false; });

  async function hydrateSignedInUser(authUser) {
    const { data: prof } = await sb.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
    if (!prof) { await loadPublicData(); state.onRefreshUI(); return; }
    if (prof.is_suspended) { await sb.auth.signOut(); state.user = null; showToast("Account suspended."); return; }
    state.user = prof; if (prof.on_break) { $("breakResumeModal").classList.add("is-open"); return; }
    await Promise.all([sb.from("profiles").update({ is_online:true, last_seen_at:new Date().toISOString() }).eq("id", prof.id), loadPublicData(), loadPrivateUserData()]);
    setupRealtime(); state.onRefreshUI(); checkLowTokensWarning();
  }
  async function finishAuthRedirect() {
    if (!state.user || state.user.on_break) return;
    const p = state.pendingAction; state.pendingAction = null;
    if (!p || p.type === "open_dashboard") { state.dashMobileMenu = true; state.onNavigate("dashboard"); return; }
    await state.onPendingAction(p);
  }
  $("stayOnBreakBtn").addEventListener("click", () => { $("breakResumeModal").classList.remove("is-open"); performSignOut(); });
  $("resumeFromBreakBtn").addEventListener("click", async () => { await sb.from("profiles").update({ on_break:false, paused_all:false, is_online:true }).eq("id", state.user.id); $("breakResumeModal").classList.remove("is-open"); await hydrateSignedInUser({ id:state.user.id }); state.onNavigate("meet"); showToast("Welcome back!"); });
  $("signInForm").addEventListener("submit", async e => { e.preventDefault(); $("loginError").classList.remove("is-visible"); $("signInNotFoundBox").hidden = true; if (!$("loginTermsCheck").checked) { $("loginError").textContent = "Agree to Terms & Privacy Policy."; $("loginError").classList.add("is-visible"); return; } localStorage.setItem("nia_remember_me", $("loginRememberCheck").checked ? "1" : "0"); sessionStorage.setItem("nia_tab_active", "1"); const { data, error } = await sb.auth.signInWithPassword({ email:$("loginEmail").value.trim().toLowerCase(), password:$("loginPassword").value }); if (error) { $("loginError").textContent = error.message; $("loginError").classList.add("is-visible"); $("signInNotFoundBox").hidden = false; return; } closeSignInModal(); await hydrateSignedInUser(data.user); await finishAuthRedirect(); });
  $("registerForm").addEventListener("submit", async e => { e.preventDefault(); $("registerError").classList.remove("is-visible"); if ($("regWebsiteUrl").value.trim()) return; if (Date.now() - state.regOpenedAt < 3000) { $("registerError").textContent = "Please wait 3 seconds."; $("registerError").classList.add("is-visible"); return; } if (parseInt($("regMathAnswer").value, 10) !== state.regMathAns) { $("registerError").textContent = "Math answer incorrect."; $("registerError").classList.add("is-visible"); return; } const n = $("regName").value.trim(), a = parseInt($("regAge").value, 10), g = G.normalizeGender($("regGender").value), ar = $("regArea").value.trim(), em = $("regEmail").value.trim().toLowerCase(), pw = $("regPassword").value; if (!em || pw.length < 6 || !$("regAgree18Check").checked) { $("registerError").textContent = "Enter valid email, 6+ char password, and confirm 18+."; $("registerError").classList.add("is-visible"); return; } localStorage.setItem("nia_remember_me", $("regRememberCheck").checked ? "1" : "0"); sessionStorage.setItem("nia_tab_active", "1"); const { data, error } = await sb.auth.signUp({ email:em, password:pw, options:{ data:{ name:n, age:a, gender:g, area:ar } } }); if (error) { $("registerError").textContent = error.message; $("registerError").classList.add("is-visible"); return; } if (!data.session) { closeRegisterModal(); showToast("Confirm your email before signing in."); return; } const { error: pe } = await sb.from("profiles").insert({ id:data.user.id, email:em, name:n, age:a, gender:g, county:"Nairobi", area:ar }); if (pe) { $("registerError").textContent = pe.message; $("registerError").classList.add("is-visible"); return; } closeRegisterModal(); await hydrateSignedInUser(data.user); showToast(g === "male" ? "Welcome! 4 Free Text Tokens credited." : "Welcome! Verify live video for free messaging + 5 Paid Tokens."); await finishAuthRedirect(); });
  $("resetPwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.resetPasswordForEmail($("resetEmail").value.trim().toLowerCase(), { redirectTo:location.href.split("#")[0] }); if (error) { $("resetPwError").textContent = error.message; $("resetPwError").classList.add("is-visible"); return; } closeResetPwModal(); showToast("Reset link sent to your email!"); });
  $("recoverySetPwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("recNewPwInput").value }); if (error) { showToast(error.message); return; } $("recoverySetPwModal").classList.remove("is-open"); showToast("Password updated!"); });
  async function performSignOut() { if (state.user) await sb.from("profiles").update({ is_online:false, last_seen_at:new Date().toISOString() }).eq("id", state.user.id); await sb.auth.signOut(); if (state.rtChannel) sb.removeChannel(state.rtChannel); state.user = null; state.onNavigate("home"); showToast("Signed out."); }

  /* NOTIFICATIONS, BLOCKS, MESSAGING, DELETE FOR ME/EVERYONE, VIEW-ONCE, VOICE & WEBRTC */
  async function addNotification(uid, { type, category, text, targetTab = "inbox", refId = "" }) { if (!uid) return; const rec = getMember(uid), p = (rec && rec.notif_prefs) || { msg:true, likes:true, reqs:true, calls:true, waves:true }; if (category && p[category] === false) return; await sb.from("notifications").insert({ user_id:uid, n_type:type, text, target_tab:targetTab, ref_id:String(refId||"") }); }
  async function isBlockedBetween(otherId) { if (!state.user || !otherId) return false; if (state.myBlocks.has(otherId)) return true; const { data } = await sb.from("blocks").select("blocker_id").eq("blocker_id", otherId).eq("blocked_id", state.user.id).maybeSingle(); return Boolean(data); }
  async function blockMember(targetId, name) { if (!state.user) return; await sb.from("blocks").upsert({ blocker_id:state.user.id, blocked_id:targetId }); await sb.from("photo_requests").delete().or(`and(owner_id.eq.${state.user.id},requester_id.eq.${targetId}),and(owner_id.eq.${targetId},requester_id.eq.${state.user.id})`); state.activeThreadId = null; state.mobileChatOpen = false; await Promise.all([loadPrivateUserData(), loadPublicData()]); state.onRefreshUI(); showToast(`${name} blocked.`); }
  async function unblockMember(targetId) { if (!state.user) return; await sb.from("blocks").delete().eq("blocker_id", state.user.id).eq("blocked_id", targetId); await Promise.all([loadPrivateUserData(), loadPublicData()]); state.onRefreshUI(); showToast("Unblocked."); }
  async function canInitiateWith(recipientId) { if (!state.user) return { ok:false, reason:"Sign in first." }; const { data, error } = await sb.rpc("can_start_conversation", { p_recipient_id: recipientId }); return (error || !data) ? { ok:true } : data; }

  async function deleteMessageForMe(msgId, tid) {
    if (!state.user) return; const uid = state.user.id, list = state.messagesByThread[tid] || [], m = list.find(x => x.id === msgId); if (!m) return;
    state.messagesByThread[tid] = list.filter(x => x.id !== msgId); state.onRefreshUI();
    await sb.from("messages").update({ deleted_for:[...(m.deleted_for||[]), uid] }).eq("id", msgId);
    showToast("Deleted for you.");
  }
  async function deleteMessageForEveryone(msgId, tid) {
    if (!state.user) return; const list = state.messagesByThread[tid] || [], m = list.find(x => x.id === msgId);
    if (m) { m.deleted_for_everyone = true; m.text = ""; m.media_path = ""; m.voice_path = ""; }
    state.onRefreshUI();
    await sb.from("messages").update({ deleted_for_everyone:true, text:"", media_path:"", voice_path:"" }).eq("id", msgId).eq("sender_id", state.user.id);
    showToast("Deleted for everyone.");
  }

  async function sendPrivateMessage({ recipientId, text = "", mediaBlob = null, mediaType = "", viewMode = "keep", voiceBlob = null, replyTo = "", isSystemRequest = false }) {
    if (!state.user) return { ok:false, error:"Sign in first." };
    const clean = String(text || "").trim(); if (!clean && !mediaBlob && !voiceBlob) return { ok:false, error:"Write a message or attach media." };
    const tid = buildThreadId(state.user.id, recipientId), [ua, ub] = [state.user.id, recipientId].sort(), ex = state.conversations.find(c => c.id === tid);
    if (ex && ex.ended_by) return { ok:false, error:"Conversation ended." };
    if (!isSystemRequest && (!ex || !ex.unlocked_by_male) && G.containsBlockedContactInfo(clean)) return { ok:false, error:"Phone numbers, handles, URLs, and solicitation keywords are blocked in initial messages." };
    if (!isSystemRequest) {
      const { data: uRes, error: uErr } = await sb.rpc("unlock_chat_with_tokens", { p_conv_id:tid, p_recipient_id:recipientId });
      if (uErr) return { ok:false, error:uErr.message };
      if (!uRes?.ok) { if (uRes?.need_topup) openMpesaTopUpModal(); return { ok:false, error:uRes?.error || "Cannot send message." }; }
    }
    let voicePath = "", mediaPath = "", isLocked = false, unlockCost = 0;
    if (voiceBlob) voicePath = await uploadToBucket("nia-private", `${state.user.id}/voice_${Date.now()}.webm`, voiceBlob, voiceBlob.type || "audio/webm");
    if (mediaBlob) { mediaPath = await uploadToBucket("nia-private", `${state.user.id}/chat_${Date.now()}.${mediaType==="video"?"mp4":"jpg"}`, mediaBlob, mediaBlob.type || "image/jpeg"); isLocked = true; unlockCost = mediaType === "video" ? 5 : 3; }
    if (!ex) await sb.from("conversations").insert({ id:tid, user_a:ua, user_b:ub, unlocked_by_male:(state.user.gender==="male" && !isSystemRequest), last_message_at:new Date().toISOString() });
    else await sb.from("conversations").update({ archived_by:(ex.archived_by||[]).filter(x=>x!==state.user.id&&x!==recipientId), last_message_at:new Date().toISOString() }).eq("id", tid);
    const { error } = await sb.from("messages").insert({ conversation_id:tid, sender_id:state.user.id, recipient_id:recipientId, text:clean, media_path:mediaPath, media_type:mediaType, view_mode:viewMode||"keep", view_expired:false, voice_path:voicePath, is_locked:isLocked, unlock_cost:unlockCost, reply_to:replyTo||"" });
    if (error) return { ok:false, error:error.message };
    if (!isSystemRequest) { setDraft("inbox:" + tid, ""); setDraft("reply:" + recipientId, ""); }
    await addNotification(recipientId, { type:isSystemRequest?"photo_req":mediaPath?"media":voicePath?"voice":"message", category:isSystemRequest?"reqs":"msg", refId:tid, text:isSystemRequest?`${state.user.name}: ${clean}`:(mediaPath?`${state.user.name} sent a ${viewMode==="once"?"View-Once ":""}${mediaType}.`:`New message from ${state.user.name}.`), targetTab:"inbox" });
    await loadPrivateUserData(); state.activeThreadId = tid; state.onRefreshUI(); checkLowTokensWarning(); return { ok:true, threadId:tid };
  }

  function stopVoiceTimer() { clearInterval(state.voiceTimerInt); state.voiceTimerInt = null; }
  async function toggleVoiceRecording() {
    if (state.voiceRecorder && state.voiceRecorder.state === "recording") { stopVoiceTimer(); state.voiceRecorder.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true }), rec = new MediaRecorder(stream); state.voiceChunks = []; state.voiceSecs = 0;
      rec.ondataavailable = e => { if (e.data?.size > 0) state.voiceChunks.push(e.data); };
      rec.onstop = () => { stopVoiceTimer(); stream.getTracks().forEach(t => t.stop()); state.pendingVoiceBlob = new Blob(state.voiceChunks, { type:rec.mimeType||"audio/webm" }); state.pendingVoiceUrl = URL.createObjectURL(state.pendingVoiceBlob); state.onRefreshUI(); };
      state.voiceRecorder = rec; rec.start();
      if ($("recordVoiceBtn")) $("recordVoiceBtn").textContent = "⏹ Stop"; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = "00:00 / 01:00";
      state.voiceTimerInt = setInterval(() => { state.voiceSecs++; if ($("voiceRecStatus")) $("voiceRecStatus").textContent = `${String(Math.floor(state.voiceSecs/60)).padStart(2,"0")}:${String(state.voiceSecs%60).padStart(2,"0")} / 01:00`; if (state.voiceSecs >= 60 && rec.state === "recording") rec.stop(); }, 1000);
    } catch { showToast("Microphone unavailable."); }
  }

  const RTC_CFG = { iceServers: [{ urls:"stun:stun.l.google.com:19302" }] };
  async function initiatePrivateCall(conv, partner, callType) {
    if (!state.user || conv.ended_by || await isBlockedBetween(partner.id)) { showToast("Call unavailable."); return; }
    await attachLocalCallMedia(callType); const pc = new RTCPeerConnection(RTC_CFG); state.peerConn = pc;
    if (state.callStream) state.callStream.getTracks().forEach(t => pc.addTrack(t, state.callStream));
    pc.ontrack = e => { $("remoteVideoPreview").srcObject = e.streams[0]; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = true; };
    const ice = []; pc.onicecandidate = e => { if (e.candidate) ice.push(e.candidate.toJSON()); };
    await pc.setLocalDescription(await pc.createOffer());
    setTimeout(async () => { const { data } = await sb.from("call_signals").insert({ conversation_id:conv.id, caller_id:state.user.id, callee_id:partner.id, call_type:callType, status:"ringing", offer:pc.localDescription.toJSON(), ice_candidates:ice }).select().single(); if (data) { state.activeCall = data; showCallModal("outgoing", data, partner.name); await addNotification(partner.id, { type:"call", category:"calls", refId:conv.id, text:`${state.user.name} is calling (${callType}).`, targetTab:"inbox" }); } }, 600);
  }
  async function handleIncomingCallSignal(sig) {
    if (!state.user) return;
    if (sig.callee_id === state.user.id && sig.status === "ringing" && (!state.activeCall || state.activeCall.id !== sig.id)) { if (Date.now() - new Date(sig.created_at).getTime() > 45000) return; state.activeCall = sig; playRingBeep(); showCallModal("incoming", sig, getMember(sig.caller_id)?.name || "Member"); }
    else if (state.activeCall && sig.id === state.activeCall.id) {
      if (sig.status === "active" && sig.answer && state.peerConn && !state.peerConn.currentRemoteDescription) { await state.peerConn.setRemoteDescription(new RTCSessionDescription(sig.answer)); for (const c of (sig.ice_candidates||[])) try { await state.peerConn.addIceCandidate(new RTCIceCandidate(c)); } catch {} $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; clearInterval(state.callTimerInt); state.callSeconds = 0; state.callTimerInt = setInterval(() => { state.callSeconds++; $("callTimerLabel").textContent = `${String(Math.floor(state.callSeconds/60)).padStart(2,"0")}:${String(state.callSeconds%60).padStart(2,"0")}`; }, 1000); }
      else if (sig.status === "declined" || sig.status === "ended") cleanupCall(sig.status === "declined" ? "Declined." : "Ended.");
    }
  }
  async function attachLocalCallMedia(callType) { try { state.callStream = await navigator.mediaDevices.getUserMedia({ audio:true, video:callType==="video" }); if (callType==="video") { $("localVideoPreview").srcObject = state.callStream; $("localVideoPreview").hidden = false; $("remoteVideoPreview").hidden = false; $("callRemoteHint").hidden = false; $("voiceCallAvatar").hidden = true; } else { $("localVideoPreview").hidden = true; $("remoteVideoPreview").hidden = true; $("callRemoteHint").hidden = true; $("voiceCallAvatar").hidden = false; } } catch { $("voiceCallAvatar").hidden = false; } }
  function showCallModal(dir, c, peerName) { $("callModalTitle").textContent = c.call_type === "video" ? "Video Call" : "Voice Call"; $("callStatusBadge").textContent = dir === "incoming" ? "Incoming..." : "Calling..."; $("callPeerName").textContent = peerName; $("voiceCallAvatar").textContent = peerName.slice(0,2).toUpperCase(); $("callTimerLabel").textContent = dir === "incoming" ? "Incoming..." : "Ringing..."; $("incomingCallActions").hidden = dir !== "incoming"; $("activeCallControls").hidden = dir === "incoming"; $("toggleCamBtn").hidden = c.call_type !== "video"; $("callModal").classList.add("is-open"); }
  function cleanupCall(msg = "") { clearInterval(state.callTimerInt); if (state.peerConn) { state.peerConn.close(); state.peerConn = null; } if (state.callStream) { state.callStream.getTracks().forEach(t => t.stop()); state.callStream = null; } $("callModal").classList.remove("is-open"); state.activeCall = null; if (msg) showToast(msg); }
  $("acceptCallBtn").addEventListener("click", async () => { if (!state.activeCall) return; await attachLocalCallMedia(state.activeCall.call_type); const pc = new RTCPeerConnection(RTC_CFG); state.peerConn = pc; if (state.callStream) state.callStream.getTracks().forEach(t => pc.addTrack(t, state.callStream)); pc.ontrack = e => { $("remoteVideoPreview").srcObject = e.streams[0]; $("remoteVideoPreview").hidden = false; $("voiceCallAvatar").hidden = true; }; const ice = []; pc.onicecandidate = e => { if (e.candidate) ice.push(e.candidate.toJSON()); }; if (state.activeCall.offer) await pc.setRemoteDescription(new RTCSessionDescription(state.activeCall.offer)); for (const c of (state.activeCall.ice_candidates||[])) try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {} await pc.setLocalDescription(await pc.createAnswer()); setTimeout(async () => { await sb.from("call_signals").update({ status:"active", answer:pc.localDescription.toJSON(), ice_candidates:ice }).eq("id", state.activeCall.id); $("callStatusBadge").textContent = "Connected"; $("incomingCallActions").hidden = true; $("activeCallControls").hidden = false; }, 500); });
  $("declineCallBtn").addEventListener("click", async () => { if (state.activeCall) await sb.from("call_signals").update({ status:"declined" }).eq("id", state.activeCall.id); cleanupCall("Declined."); });
  $("endCallBtn").addEventListener("click", async () => { if (state.activeCall) await sb.from("call_signals").update({ status:"ended" }).eq("id", state.activeCall.id); cleanupCall("Ended."); });
  $("closeCallModal").addEventListener("click", () => $("endCallBtn").click());
  $("toggleMicBtn").addEventListener("click", () => { state.micMuted = !state.micMuted; state.callStream?.getAudioTracks().forEach(t => t.enabled = !state.micMuted); $("toggleMicBtn").textContent = state.micMuted ? "Unmute" : "Mute Mic"; });
  $("toggleCamBtn").addEventListener("click", () => { state.camOff = !state.camOff; state.callStream?.getVideoTracks().forEach(t => t.enabled = !state.camOff); $("toggleCamBtn").textContent = state.camOff ? "Cam On" : "Cam Off"; });

  return { sb, G, $, escapeHtml, localNowIso, buildThreadId, avatarBg, showToast, formatRelativeTime, formatLastSeen, shareSiteOrLink, getDraft, setDraft, getPublicMediaUrl, getSignedPrivateUrl, compressImageBlob, uploadToBucket, MOOD_TEMPLATES, state, getMember, isMemberVerified, getVerificationBadgeHtml, isUserGenuinelyOnline, getMyExistingIntro, isHiddenFromViewer, handleInstallAppClick, checkLowTokensWarning, hydratePublicFromCache, loadPublicData, loadMingleData, loadNearbyMembersRpc, loadPrivateUserData, openConfirmModal, openLightbox, requireAdultConsent, openReportModal, openMpesaTopUpModal, openLiveSelfieModal, openSignInModal, openRegisterModal, closeAllModals, hydrateSignedInUser, performSignOut, addNotification, isBlockedBetween, blockMember, unblockMember, canInitiateWith, deleteMessageForMe, deleteMessageForEveryone, sendPrivateMessage, toggleVoiceRecording, stopVoiceTimer, initiatePrivateCall };
})();
