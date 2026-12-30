
(function () {
  const C = window.NiaCore;
  const { sb, G, $, escapeHtml, avatarBg, showToast, formatRelativeTime, formatLastSeen, shareSiteOrLink, getDraft, setDraft, getPublicMediaUrl, getSignedPrivateUrl, compressImageBlob, uploadToBucket, MOOD_TEMPLATES, state, getMember, isMemberVerified, getVerificationBadgeHtml, isUserGenuinelyOnline, getMyExistingIntro, isHiddenFromViewer, handleInstallAppClick, checkLowTokensWarning, hydratePublicFromCache, loadPublicData, loadMingleData, loadNearbyMembersRpc, loadPrivateUserData, openConfirmModal, openLightbox, requireAdultConsent, openReportModal, openMpesaTopUpModal, openLiveSelfieModal, openSignInModal, openRegisterModal, closeAllModals, hydrateSignedInUser, performSignOut, addNotification, isBlockedBetween, blockMember, unblockMember, canInitiateWith, sendPrivateMessage, toggleVoiceRecording, initiatePrivateCall } = C;

  state.onNavigate = navigateTo;
  state.onRefreshUI = () => {
    renderHeaderAuth(); updateBottomNavBadges();
    if (state.currentPage === "meet") { renderMoodArea(); renderSections(); if (state.meetTab === "nearby") renderNearbyResults(); if (state.meetTab === "wave") renderWaveSection(); }
    if (state.currentPage === "mingle") renderMingle();
    if (state.currentPage === "dashboard") renderDashboard();
    if (state.currentPage === "admin") loadAndRenderAdmin();
  };

  state.onPendingAction = async p => {
    if (!p) return;
    if (p.type === "open_mingle") { navigateTo("mingle"); return; }
    if (p.type === "open_wave") { state.meetTab = "wave"; navigateTo("meet"); return; }
    if (p.type === "open_nearby" || p.type === "open_nearby_profile") {
      state.meetTab = "nearby"; await navigateTo("meet");
      if (p.memberId) { const t = getMember(p.memberId) || state.nearbyMembers.find(x => x.id === p.memberId); if (t) openMemberProfileModal(t); }
      return;
    }
    state.meetTab = "intros"; await navigateTo("meet");
    if (p.type === "like" && p.targetId) {
      await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:p.targetId });
      await addNotification(p.targetId, { type:"like", category:"likes", refId:state.user.id, text:`❤️ ${state.user.name} liked you.`, targetTab:"likesfavs" });
      await loadPrivateUserData(); state.highlightedId = p.targetId; renderSections(); showToast("Like saved!");
    } else if (p.type === "favourite" && p.targetId) {
      await sb.from("favourites").upsert({ user_id:state.user.id, target_id:p.targetId });
      await loadPrivateUserData(); state.highlightedId = p.targetId; renderSections(); showToast("Saved to Favourites!");
    } else if (p.type === "reply" && p.targetId) {
      state.activeReplyId = p.targetId; state.highlightedId = p.targetId; renderSections();
    } else if (p.type === "wave" && p.targetId) {
      const m = getMember(p.targetId); if (m) sendDirectWave(m);
    } else if (p.type === "publish_template") {
      await publishIntroPayload(p.payload);
    }
  };

  function getUnreadCounts() {
    const uid = state.user?.id; if (!uid) return { msgs:0, notifs:0, likes:0 };
    const msgs = state.conversations.reduce((a, c) => a + (state.messagesByThread[c.id]||[]).filter(m => m.recipient_id===uid && !m.read_at).length, 0);
    return { msgs, notifs:state.notifications.filter(n => n.unread).length, likes:state.notifications.filter(n => n.unread && n.n_type==="like").length };
  }
  function markThreadReadInMemoryAndDb(tid) {
    if (!state.user || !tid) return; const uid = state.user.id, nowIso = new Date().toISOString(); let changed = false;
    (state.messagesByThread[tid] || []).forEach(m => { if (m.recipient_id === uid && !m.read_at) { m.read_at = nowIso; changed = true; } });
    state.notifications.forEach(n => { if (n.unread && n.ref_id === tid && ["message","voice","media","photo_req"].includes(n.n_type)) { n.unread = false; changed = true; } });
    if (changed) { renderHeaderAuth(); updateBottomNavBadges(); sb.from("messages").update({ read_at:nowIso }).eq("conversation_id", tid).eq("recipient_id", uid).is("read_at", null).then(()=>{}); sb.from("notifications").update({ unread:false }).eq("user_id", uid).eq("ref_id", tid).eq("unread", true).then(()=>{}); }
  }
  function markNotifReadInMemoryAndDb(n) { if (!n || !n.unread) return; n.unread = false; renderHeaderAuth(); updateBottomNavBadges(); sb.from("notifications").update({ unread:false }).eq("id", n.id).then(()=>{}); }
  const hasMessagedMember = pid => { if (!state.user || !pid) return null; const tid = C.buildThreadId(state.user.id, pid), msgs = state.messagesByThread[tid] || []; return msgs.some(m => m.sender_id === state.user.id) ? tid : null; };
  const renderMeetingDetails = (loc, dt) => { const l = (loc||"").trim(), d = (dt||"").trim(); return (!l && !d) ? "" : `<div class="meeting-details-box">${l?`<span><strong>Location:</strong> ${escapeHtml(l)}</span>`:""}${d?`<span><strong>Time:</strong> ${escapeHtml(d)}</span>`:""}</div>`; };

  function renderInfoPage(slug) {
    const b = $("infoPageContent");
    if (slug === "about") b.innerHTML = `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across Nairobi hook up, hang out, or fall in love privately—without forced public face photos.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "how") b.innerHTML = `<span class="section-tag">How It Works</span><h1>Token &amp; Safety Rules</h1><p class="info-lead">Browse all Introductions &amp; Mingle freely. Log in to access People Near You, react, or chat privately. Verified Women chat free (+5 Paid Tokens bonus); Men start with 4 Free Text Tokens.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`;
    else if (slug === "terms") b.innerHTML = `<span class="section-tag">Terms &amp; Conditions</span><h1>Terms of Use</h1><p class="info-lead">Strictly 18+. Commercial solicitation, harassment, scams, and illegal activity are strictly prohibited.</p><button type="button" class="btn-primary" id="infoGoMeet">Agree &amp; Continue</button>`;
    else if (slug === "safety") b.innerHTML = `<span class="section-tag">Privacy Policy</span><h1>Privacy &amp; Safety</h1><p class="info-lead">Exact coordinates stay private. Public walls block phone numbers, handles, links, and solicitation keywords. View-Once photos/videos expire after viewing; videos block downloading.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`;
    else { b.innerHTML = `<span class="section-tag">Contact Us</span><h1>Reach Nia Connect</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`; $("contactUsForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("contact_messages").insert({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim() }); e.target.reset(); showToast("Message sent."); }); }
    if ($("infoGoMeet")) $("infoGoMeet").addEventListener("click", () => navigateTo("meet"));
  }

  function syncDefaultCounties() { ["mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty","introCountyFilter","mingleFilterCounty"].forEach(id => { if ($(id)) $(id).value = "Nairobi"; }); }
  function pushAppHistory(replace = false) { let hash = `#${state.currentPage}`; if (state.currentPage === "meet") hash = `#${state.meetTab}`; else if (state.currentPage === "mingle") hash = state.activeMingleId ? `#mingle=${state.activeMingleId}` : "#mingle"; try { if (replace) history.replaceState({ page:state.currentPage }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage }, "", hash); } catch {} }
  window.addEventListener("popstate", () => { if (document.querySelector(".modal-backdrop.is-open")) { closeAllModals(); return; } const h = location.hash || "#home"; if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); navigateTo("mingle", null, true); } else if (h === "#mingle") { state.activeMingleId = null; navigateTo("mingle", null, true); } else if (["#intros","#nearby","#wave"].includes(h)) { state.meetTab = h.slice(1); navigateTo("meet", null, true); } else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); } else if (h === "#admin" && state.user?.is_admin) navigateTo("admin", null, true); else navigateTo("home", null, true); });

  function updateBottomNavBadges() {
    const showNav = ["meet","mingle","dashboard"].includes(state.currentPage); $("mobileBottomNav").hidden = !showNav; $("mobileBottomNav").classList.remove("is-hidden-scroll");
    const { msgs, likes } = getUnreadCounts();
    $("bottomInboxBadge").hidden = msgs === 0; $("bottomInboxBadge").textContent = msgs; $("bottomLikesBadge").hidden = likes === 0; $("bottomLikesBadge").textContent = likes;
    document.querySelectorAll("[data-bottom-nav]").forEach(b => { const k = b.getAttribute("data-bottom-nav"); b.classList.toggle("is-active", (k==="discover"&&state.currentPage==="meet")||(k==="inbox"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="inbox")||(k==="likes"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="likesfavs")||(k==="profile"&&state.currentPage==="dashboard"&&state.dashMobileMenu)); });
  }
  document.querySelectorAll("[data-bottom-nav]").forEach(b => b.addEventListener("click", () => {
    const k = b.getAttribute("data-bottom-nav"); if (k === "discover") { navigateTo("meet"); return; }
    if (!state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to continue."); return; }
    if (k === "inbox") { state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = false; navigateTo("dashboard"); }
    else if (k === "likes") { state.activeDashTab = "likesfavs"; state.dashMobileMenu = false; state.notifications.forEach(n => { if (n.n_type==="like") n.unread=false; }); sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id).eq("n_type", "like").then(()=>{}); navigateTo("dashboard"); }
    else { state.dashMobileMenu = true; navigateTo("dashboard"); }
  }));

  async function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; openSignInModal("Sign in to open Profile."); return; }
    if (page === "admin" && (!state.user || !state.user.is_admin)) { showToast("Admin only."); return; }
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page; $("viewHome").hidden = page !== "home"; $("viewInfo").hidden = page !== "info"; $("viewMeet").hidden = page !== "meet"; $("viewMingle").hidden = page !== "mingle"; $("viewDashboard").hidden = page !== "dashboard"; $("viewAdmin").hidden = page !== "admin";
    document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open"));
    if (page === "info" && slug) renderInfoPage(slug);
    renderHeaderAuth(); updateBottomNavBadges();
    if (page === "meet") { syncDefaultCounties(); switchMeetTab(state.meetTab, true); renderMoodArea(); renderSections(); }
    if (page === "mingle") { syncDefaultCounties(); renderMingle(); await loadMingleData(); if (state.currentPage==="mingle") renderMingle(); }
    if (page === "dashboard") renderDashboard();
    if (page === "admin") loadAndRenderAdmin();
    if (!fromHistory) pushAppHistory(); window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo(el.getAttribute("data-nav")); }));
  document.querySelectorAll("[data-info-page]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); navigateTo("info", el.getAttribute("data-info-page")); }));
  $("infoBackBtn").addEventListener("click", () => navigateTo(state.lastPageBeforeInfo || "home"));
  document.addEventListener("click", e => { if (!e.target.closest(".app-menu-wrap")) document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); });
  $("heroVibeJumpBtn").addEventListener("click", () => navigateTo("meet"));
  $("homeShareBtn").addEventListener("click", () => shareSiteOrLink("Nia Connect", "Today Could Be Anything. Join Nia Connect (18+).", location.href.split("#")[0]));
  $("homeHeroImg").addEventListener("error", function () { this.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400'%3E%3Crect width='600' height='400' fill='%237b1d5a'/%3E%3C/svg%3E"; });
  $("closeInstallBannerBtn").addEventListener("click", () => { $("dashInstallBanner").hidden = true; });
  $("dashInstallAppBtn").addEventListener("click", handleInstallAppClick);

  function renderAppHeaderNav(el, mode) {
    if (!el) return; const { notifs } = getUnreadCounts(), loggedIn = Boolean(state.user);
    const walletBtn = loggedIn ? `<button type="button" class="token-wallet-pill" data-wt>&#128172;${state.user.free_text_tokens||0}&middot;&#129689;${state.user.paid_tokens||0} <span class="topup-plus">+</span></button>` : "";
    el.innerHTML = `${mode!=="home"?`<button type="button" class="nav-chip-btn" data-gh>Home</button>`:""}<button type="button" class="header-mingle-pill${mode==="mingle"?" is-active":""}" data-gmg>Mingle</button>${walletBtn}${loggedIn?`<button type="button" class="header-bell-btn" data-gn>&#128276;${notifs>0?`<span class="header-bell-badge">${notifs}</span>`:""}</button><button type="button" class="header-user-chip" data-gd>${escapeHtml(state.user.name)}</button>`:`<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}<div class="app-menu-wrap" style="position:relative;"><button type="button" class="menu-toggle" data-mt>&#9776;</button><nav class="nav-drawer app-drawer" data-dr><ul class="nav-list"><li><a href="#home" class="nav-link" data-gh2>Home</a></li><li><a href="#meet" class="nav-link" data-gmeet>Meet &amp; Date</a></li><li><a href="#mingle" class="nav-link" data-gmg2>Mingle &amp; Discuss</a></li><li class="nav-divider"></li><li><a href="#about" class="nav-link" data-ip="about">About Us</a></li><li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li><li><a href="#terms" class="nav-link" data-ip="terms">Terms</a></li><li><a href="#safety" class="nav-link" data-ip="safety">Privacy Policy</a></li><li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li><li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>${loggedIn&&state.user.is_admin?`<li><button type="button" class="nav-link" data-adm style="color:#8c5a00;">&#128737; Admin Queue</button></li>`:""}${loggedIn?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}</ul></nav></div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const was = dr.classList.contains("is-open"); document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); if (!was) dr.classList.add("is-open"); });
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

  function populateLocationsUI() {
    ["introCountyFilter","mingleFilterCounty","mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty"].forEach(id => { if ($(id)) $(id).innerHTML = `<option value="Nairobi" selected>Nairobi County</option>`; });
    const html = G.getAreasForCounty("Nairobi").map(a => `<option value="${escapeHtml(a)}"></option>`).join("");
    ["introAreaSuggestions","nearManualAreaSuggestions","waveAreaSuggestions","regAreaSuggestions","profAreaSuggestions"].forEach(id => { if ($(id)) $(id).innerHTML = html; });
    if ($("meetingDateTimeInput")) $("meetingDateTimeInput").min = C.localNowIso();
    syncDefaultCounties();
  }

  /* MEET TABS + PEOPLE NEAR YOU LOGIN GATE */
  async function switchMeetTab(t, f = false) {
    state.meetTab = t; document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t));
    $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabWave").hidden = t !== "wave";
    if (t === "nearby") {
      renderNearbyResults();
      if (state.user) { await loadNearbyMembersRpc(); if (state.meetTab==="nearby") renderNearbyResults(); }
    }
    if (t === "wave") renderWaveSection();
    if (!f && state.currentPage === "meet") pushAppHistory();
  }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));
  $("nearGateSignInBtn").addEventListener("click", () => { state.pendingAction = { type:"open_nearby" }; openSignInModal("Sign in to unlock People Near You."); });
  $("nearGateJoinBtn").addEventListener("click", () => { state.pendingAction = { type:"open_nearby" }; openRegisterModal("Create a free account to see People Near You."); });

  $("toggleMoodComposerBtn").addEventListener("click", () => { state.composerOpen = !state.composerOpen; if (state.composerOpen) { state.introOpenedAt = Date.now(); const a = Math.floor(Math.random()*5)+2, b = Math.floor(Math.random()*5)+2; state.introMathAns = a + b; $("introMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; } renderMoodArea(); });
  $("boostMyIntroBtn").addEventListener("click", async () => { const { data, error } = await sb.rpc("boost_my_profile"); if (error || !data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || error?.message); return; } await Promise.all([loadPrivateUserData(), loadPublicData()]); renderHeaderAuth(); renderSections(); checkLowTokensWarning(); showToast("Boosted for 24h!"); });
  $("cancelMoodSelectionBtn").addEventListener("click", () => { state.selectedTemplateId = null; state.composerOpen = false; renderMoodArea(); });
  $("editSelectionBtn").addEventListener("click", () => $("moodGrid").scrollIntoView({ behavior:"smooth" }));
  $("clearMeetingDateTimeBtn").addEventListener("click", () => { $("meetingDateTimeInput").value = ""; $("clearMeetingDateTimeBtn").hidden = true; renderMoodArea(); });
  $("meetingLocationInput").addEventListener("input", () => { state.meetingLocation = $("meetingLocationInput").value; if (state.selectedTemplateId) renderMoodArea(); });
  $("meetingDateTimeInput").addEventListener("input", () => { state.meetingDateTime = $("meetingDateTimeInput").value; $("clearMeetingDateTimeBtn").hidden = !state.meetingDateTime; if (state.selectedTemplateId) renderMoodArea(); });

  function renderMoodArea() {
    const ex = getMyExistingIntro();
    if (state.user && ex && !state.isEditingMyIntro) { $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true; $("myStoryPreviewText").textContent = ex.text; $("myStoryMeetingDetails").innerHTML = renderMeetingDetails(ex.meeting_location, ex.meeting_datetime); const isExp = ex.expires_at && Date.now() > new Date(ex.expires_at).getTime(); $("myStoryStatusPill").textContent = isExp ? "Expired" : (ex.paused ? "Paused" : "Live"); return; }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro; $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Vibe"; $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro; $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen);
    if (!$("moodComposerBody").hidden) { $("moodGrid").innerHTML = ""; MOOD_TEMPLATES.forEach(tpl => { const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button"; b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`; b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}</div>`; b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; renderMoodArea(); }); $("moodGrid").appendChild(b); }); $("moodFollowup").hidden = !state.selectedTemplateId; if (state.selectedTemplateId) { const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); $("customMessagePanel").hidden = !sel.isCustom; $("previewPublicCard").innerHTML = `<p class="intro-text">${escapeHtml(sel.isCustom?(state.customMessage||"..."):sel.text)}</p>${renderMeetingDetails($("meetingLocationInput").value, $("meetingDateTimeInput").value)}`; } }
  }
  $("editExistingStoryBtn").addEventListener("click", () => { state.isEditingMyIntro = true; state.composerOpen = true; state.introOpenedAt = Date.now(); const a = Math.floor(Math.random()*5)+2, b = Math.floor(Math.random()*5)+2; state.introMathAns = a + b; $("introMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; const ex = getMyExistingIntro(); state.selectedTemplateId = ex.template_id || "custom"; if (state.selectedTemplateId==="custom") state.customMessage = ex.text; $("meetingLocationInput").value = ex.meeting_location||""; $("meetingDateTimeInput").value = ex.meeting_datetime||""; renderMoodArea(); });
  $("manageStoryInDashBtn").addEventListener("click", () => { state.activeDashTab = "myintros"; state.dashMobileMenu = false; navigateTo("dashboard"); });
  $("cancelEditIntroBtn").addEventListener("click", () => { state.isEditingMyIntro = false; state.composerOpen = false; renderMoodArea(); });
  $("customMessageInput").addEventListener("input", () => { state.customMessage = $("customMessageInput").value; $("customCharCount").textContent = `${state.customMessage.length} / 600`; if (state.selectedTemplateId==="custom") $("previewPublicCard").innerHTML = `<p class="intro-text">${escapeHtml(state.customMessage||"...")}</p>${renderMeetingDetails($("meetingLocationInput").value, $("meetingDateTimeInput").value)}`; });

  async function publishIntroPayload(pl) {
    const dur = pl.duration || "keep", exp = dur==="keep"?null:new Date(Date.now() + (dur==="24h"?864e5:2592e5)).toISOString();
    const { error } = await sb.from("introductions").upsert({ user_id:state.user.id, text:pl.msg, template_id:pl.tplId, meeting_location:pl.loc, meeting_datetime:pl.dt, duration:dur, expires_at:exp, published_at:new Date().toISOString(), paused:false }, { onConflict:"user_id" });
    if (error) { showToast("Could not publish: " + error.message); return; }
    state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; await loadPublicData(); renderMoodArea(); renderSections(); showToast("Published!");
  }
  $("publishIntroBtn").addEventListener("click", async () => {
    if ($("introWebsiteUrl").value.trim()) return;
    if (Date.now() - state.introOpenedAt < 3000) { showToast("Please wait 3 seconds."); return; }
    if (parseInt($("introMathAnswer").value, 10) !== state.introMathAns) { showToast("Solve the quick check."); return; }
    const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) return;
    const msg = sel.isCustom ? $("customMessageInput").value.trim() : sel.text;
    if (sel.isCustom && (msg.length < 15 || G.containsBlockedContactInfo(msg))) { showToast("Write 15+ chars with no phone numbers, handles, URLs, or solicitation keywords."); return; }
    const pl = { tplId:sel.id, msg, loc:$("meetingLocationInput").value.trim(), dt:$("meetingDateTimeInput").value, duration:$("introDurationSelect").value };
    if (!state.user) { state.pendingAction = { type:"publish_template", payload:pl }; openSignInModal("Sign in to publish your introduction."); return; }
    await publishIntroPayload(pl);
  });

  /* INTRODUCTIONS (ALWAYS SHOW ALL INTRODUCTIONS TO VISITORS & MEMBERS — NO PUBLIC COMMENTS!) */
  const matchesAge = (a, r) => r === "any" ? true : r === "18-24" ? (a>=18&&a<=24) : r === "25-29" ? (a>=25&&a<=29) : r === "30-35" ? (a>=30&&a<=35) : a>=36;
  const matchesUnified = i => { if (state.introOnlineOnly && !isUserGenuinelyOnline(i)) return false; const t = String(i.text||"").toLowerCase(); if (state.vibeChip==="no strings"&&!t.includes("no strings")&&!t.includes("hot night")) return false; if (state.vibeChip==="tonight"&&!t.includes("tonight")&&!t.includes("late")&&!t.includes("come over")) return false; const f = state.introFilter; if (!matchesAge(i.age, f.age)) return false; if (f.kw && ![i.text, i.name, i.area].join(" ").toLowerCase().includes(f.kw.toLowerCase())) return false; const q = f.area.trim().toLowerCase(); return q ? String(i.area||"").toLowerCase().includes(q) : true; };

  function renderIntroCard(item, distBadge = "") {
    const uid = item.user_id || item.id, acc = getMember(uid) || item, text = item.text || item.intro_text || "Available nearby.";
    const exp = state.expandedTextIds.has(uid), trunc = text.length > 140, disp = (exp || !trunc) ? text : text.slice(0,136) + "...";
    const liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), replyOpen = state.user && state.activeReplyId === uid, online = isUserGenuinelyOnline(acc), boosted = acc.boosted_until && new Date(acc.boosted_until) > new Date();
    const canWave = online && acc.allow_waves !== false && (!state.user || state.user.id !== uid), mTid = hasMessagedMember(uid);
    const tid = state.user ? C.buildThreadId(state.user.id, uid) : "", exConv = tid ? state.conversations.find(c => c.id === tid) : null;
    const isFreeReply = !state.user || state.user.gender === "female" || Boolean(exConv && exConv.unlocked_by_male);

    const card = document.createElement("article"); card.className = `intro-card${boosted?" is-boosted":""}${state.highlightedId===uid?" is-highlighted":""}`;
    card.innerHTML = `<div class="intro-row-top"><div class="intro-profile-zone" data-act="prof"><div class="intro-avatar-circle" style="background:${avatarBg(acc.name)};">${escapeHtml(String(acc.name||"NC").slice(0,2).toUpperCase())}${online?`<span class="avatar-online-dot"></span>`:""}</div><div style="min-width:0;flex:1;"><div class="intro-title-line"><button type="button" class="intro-author-btn">${escapeHtml(acc.name)}, ${acc.age}</button>${getVerificationBadgeHtml(uid)}${boosted?`<span class="boost-pill">&#9889; Boosted</span>`:""}</div><div class="intro-time-line${online?"":" is-offline"}">${online?"🟢 Online now":formatLastSeen(acc.last_seen_at)}</div><div class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} ${distBadge}</div>${mTid?`<button type="button" class="messaged-pill" data-act="go-msg">Messaged &#10003;</button>`:""}</div></div><button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button></div><p class="intro-text">${escapeHtml(disp)}</p>${trunc?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less":"View More"}</button>`:""}${renderMeetingDetails(item.meeting_location, item.meeting_datetime)}${item.published_at?`<div class="intro-posted-foot">Posted ${formatRelativeTime(item.published_at)}</div>`:""}<div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Saved":"&#9734; Save"}</button>${canWave?`<button type="button" class="action-btn" data-act="wave">&#128075; Wave</button>`:""}</div><button type="button" class="report-btn" data-act="rep">Report</button></div>${replyOpen?`<form class="reply-box" data-act="srep"><p class="field-hint" style="margin-bottom:4px;">${isFreeReply?"Private message to Inbox (0 tokens).":"Private message to Inbox: 2 Tokens to unlock."}</p><textarea class="textarea-input" rows="2" placeholder="Write a private message..." required>${escapeHtml(getDraft("reply:"+uid))}</textarea><div class="reply-box-actions"><button type="submit" class="btn-primary">${isFreeReply?"Send Private Message":"Unlock & Send (2 Tokens)"}</button><button type="button" class="btn-ghost" data-act="crep">Cancel</button></div></form>`:""}`;
    card.querySelector('[data-act="prof"]').addEventListener("click", e => { if (!e.target.closest('[data-act="go-msg"]')) openMemberProfileModal(acc); });
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal(acc));
    if (card.querySelector('[data-act="go-msg"]')) card.querySelector('[data-act="go-msg"]').addEventListener("click", e => { e.stopPropagation(); state.activeThreadId = mTid; state.dashMobileMenu = false; state.mobileChatOpen = true; state.activeDashTab = "inbox"; navigateTo("dashboard"); });
    if (card.querySelector('[data-act="rm"]')) card.querySelector('[data-act="rm"]').addEventListener("click", () => { exp?state.expandedTextIds.delete(uid):state.expandedTextIds.add(uid); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="like"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"like", targetId:uid }; openSignInModal("Sign in to like this introduction."); return; } if (state.myLikesSent.includes(uid)) await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", uid); else { await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:uid }); await addNotification(uid, { type:"like", category:"likes", refId:state.user.id, text:`❤️ ${state.user.name} liked you.`, targetTab:"likesfavs" }); } await loadPrivateUserData(); renderSections(); });
    card.querySelector('[data-act="fav"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"favourite", targetId:uid }; openSignInModal("Sign in to save."); return; } state.myFavourites.has(uid) ? await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", uid) : await sb.from("favourites").upsert({ user_id:state.user.id, target_id:uid }); await loadPrivateUserData(); renderSections(); });
    if (card.querySelector('[data-act="wave"]')) card.querySelector('[data-act="wave"]').addEventListener("click", () => sendDirectWave(acc));
    card.querySelector('[data-act="reply"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"reply", targetId:uid }; openSignInModal("Sign in to reply privately."); return; } const chk = await canInitiateWith(uid); if (!chk.ok) { showToast(chk.reason); return; } const { count } = await sb.from("conversations").select("id", { count:"exact", head:true }).or(`user_a.eq.${uid},user_b.eq.${uid}`).eq("unlocked_by_male", false); if ((count || 0) >= 15) { showToast("Reached 15-reply pending cap."); return; } state.activeReplyId = state.activeReplyId === uid ? null : uid; renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="rep"]').addEventListener("click", () => openReportModal("introduction", uid, acc.name));
    const rf = card.querySelector('[data-act="srep"]'); if (rf) { const ta = rf.querySelector("textarea"); ta.addEventListener("input", () => setDraft("reply:"+uid, ta.value)); rf.querySelector('[data-act="crep"]').addEventListener("click", () => { state.activeReplyId = null; renderSections(); }); rf.addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:ta.value.trim() }); if (!res.ok) { showToast(res.error); return; } state.activeReplyId = null; renderSections(); showToast("Private message delivered to Inbox!"); }); }
    return card;
  }

  function renderSections() {
    const active = state.introductions.filter(i => !i.paused && !i.paused_all && !i.on_break && (!i.expires_at || Date.now() < new Date(i.expires_at).getTime()) && !state.myBlocks.has(i.user_id) && !isHiddenFromViewer(i));
    $("guestGenderBar").hidden = false; $("introOnlineOnlyBtn").classList.toggle("is-active", state.introOnlineOnly);
    document.querySelectorAll("[data-vibe-chip]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-vibe-chip") === state.vibeChip));
    document.querySelectorAll("[data-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-guest-gender") === state.guestGender));
    const hasFilter = Boolean(state.introFilter.kw || state.introFilter.age !== "any" || state.introFilter.area);
    $("introActiveFilterBar").hidden = !hasFilter; $("introActiveFilterSummary").textContent = hasFilter ? `Filtering: ${[state.introFilter.kw, state.introFilter.age!=="any"?state.introFilter.age:"", state.introFilter.area].filter(Boolean).join(" · ")}` : "";
    [["female",$("womenSection"),$("womenList"),$("womenCount"),$("womenLoadMoreWrap"),$("womenLoadMoreBtn")],["male",$("menSection"),$("menList"),$("menCount"),$("menLoadMoreWrap"),$("menLoadMoreBtn")]].forEach(([g, sec, listEl, cntEl, lmW, lmB]) => {
      sec.hidden = state.guestGender !== "all" && state.guestGender !== g;
      if (sec.hidden) return;
      const items = active.filter(i => i.gender === g && matchesUnified(i)), vis = items.slice(0, state.limits[g]);
      cntEl.textContent = items.length; listEl.innerHTML = !items.length ? `<div class="section-empty-box"><p>No ${g==="male"?"men's":"women's"} introductions match.</p></div>` : "";
      vis.forEach(i => listEl.appendChild(renderIntroCard(i))); const rem = items.length - vis.length; lmW.hidden = rem <= 0; if (rem > 0) lmB.textContent = `Show More (${rem})`;
    });
  }
  const resetIntroF = () => { state.introFilter = { kw:"", age:"any", county:"Nairobi", area:"" }; $("introKeywordFilter").value = ""; $("introAgeFilter").value = "any"; $("introAreaFilter").value = ""; renderSections(); };
  $("toggleIntroFiltersBtn").addEventListener("click", () => { $("introFilterPanel").hidden = !$("introFilterPanel").hidden; });
  $("introFilterForm").addEventListener("submit", e => { e.preventDefault(); state.introFilter = { kw:$("introKeywordFilter").value.trim(), age:$("introAgeFilter").value, county:"Nairobi", area:$("introAreaFilter").value.trim() }; renderSections(); });
  $("introClearFiltersBtn").addEventListener("click", resetIntroF); $("introClearBarBtn").addEventListener("click", resetIntroF);
  document.querySelectorAll("[data-vibe-chip]").forEach(b => b.addEventListener("click", () => { state.vibeChip = b.getAttribute("data-vibe-chip"); renderSections(); }));
  $("introOnlineOnlyBtn").addEventListener("click", () => { state.introOnlineOnly = !state.introOnlineOnly; renderSections(); });
  document.querySelectorAll("[data-guest-gender]").forEach(b => b.addEventListener("click", () => { state.guestGender = b.getAttribute("data-guest-gender"); renderSections(); }));
  $("menLoadMoreBtn").addEventListener("click", () => { state.limits.male += 10; renderSections(); }); $("womenLoadMoreBtn").addEventListener("click", () => { state.limits.female += 10; renderSections(); });

  /* PEOPLE NEAR YOU (LOGIN REQUIRED FIRST!) */
  function renderNearbyResults() {
    $("nearAuthGateBox").hidden = Boolean(state.user); $("nearUnlockedWrap").hidden = !state.user;
    if (!state.user) return;
    const listEl = $("nearResultsList"), photoGrid = $("nearPhotoGrid"), tg = state.user.gender==="male"?"female":"male";
    $("nearGuestGenderBar").hidden = true; $("nearQuickClearBtn").hidden = !state.nearDiscovery.manualArea && state.nearDiscovery.mode === "none";
    const aq = state.nearDiscovery.manualArea.trim().toLowerCase();
    const sourcePool = state.nearbyMembers.length ? state.nearbyMembers : [...state.profilesMap.values()].filter(p => p.id !== state.user.id).map(p => ({ ...p, distance_km:null }));
    const filtered = sourcePool.filter(m => m.gender === tg && matchesAge(m.age, state.nearFilters.age) && (!state.nearFilters.onlineOnly || isUserGenuinelyOnline(m)) && (!aq || String(m.area||"").toLowerCase().includes(aq)))
      .sort((a,b) => (isUserGenuinelyOnline(b)?1:0) - (isUserGenuinelyOnline(a)?1:0) || (a.distance_km??9999) - (b.distance_km??9999));

    const photos = filtered.filter(m => m.profile_photo_path && m.profile_pic_visibility === "nearby"), visP = photos.slice(0, state.limits.nearPhotos);
    $("nearPhotoCount").textContent = photos.length; photoGrid.innerHTML = !photos.length ? `<div class="section-empty-box" style="grid-column:1/-1;"><p>No nearby photo cards yet.</p></div>` : "";
    visP.forEach(item => { const c = document.createElement("div"); c.className = "badoo-card"; c.innerHTML = `<img src="${getPublicMediaUrl(item.profile_photo_path)}" class="badoo-card-img"/><div class="badoo-overlay"><div class="badoo-name">${escapeHtml(item.name)}, ${item.age}</div><div class="badoo-meta">${item.distance_km!==null?G.formatDistanceLabel(item.distance_km):G.formatAuthorLocation(item)}</div>${item.intro_text?`<div class="badoo-vibe-tag">${escapeHtml(item.intro_text)}</div>`:""}</div>`; c.addEventListener("click", () => openMemberProfileModal(item)); photoGrid.appendChild(c); });
    $("nearPhotoLoadMoreWrap").hidden = (photos.length - visP.length) <= 0;

    const disc = filtered.filter(m => !m.profile_photo_path || m.profile_pic_visibility !== "nearby"), visD = disc.slice(0, state.limits.nearby);
    $("nearCount").textContent = disc.length; listEl.innerHTML = !disc.length ? `<div class="section-empty-box"><p>No discreet members match.</p></div>` : "";
    visD.forEach(item => listEl.appendChild(renderIntroCard(item, item.distance_km!==null?`<span class="dist-pill">${G.formatDistanceLabel(item.distance_km)}</span>`:"")));
    $("nearLoadMoreWrap").hidden = (disc.length - visD.length) <= 0;
  }
  $("nearPhotoLoadMoreBtn").addEventListener("click", () => { state.limits.nearPhotos += 8; renderNearbyResults(); });
  $("nearLoadMoreBtn").addEventListener("click", () => { state.limits.nearby += 10; renderNearbyResults(); });
  $("requestGpsBtn").addEventListener("click", () => navigator.geolocation?.getCurrentPosition(async pos => { state.nearDiscovery = { mode:"gps", coords:{ lat:pos.coords.latitude, lng:pos.coords.longitude }, label:"Current Location", manualArea:"" }; $("nearManualArea").value = ""; if (state.user) await sb.rpc("upsert_my_location", { p_lat:pos.coords.latitude, p_lng:pos.coords.longitude }); $("nearActiveModeLabel").textContent = "📍 Location ON — showing online & closest first."; await loadNearbyMembersRpc(); renderNearbyResults(); }, () => showToast("Location denied.")));
  $("toggleNearLocBtn").addEventListener("click", () => { $("nearManualForm").hidden = !$("nearManualForm").hidden; }); $("closeNearManualBtn").addEventListener("click", () => { $("nearManualForm").hidden = true; });
  $("nearManualForm").addEventListener("submit", async e => { e.preventDefault(); const area = $("nearManualArea").value.trim(), geo = area ? await G.geocodeDestination("Kenya","Nairobi",area) : null; state.nearDiscovery = { mode:area?"manual":"none", coords:geo, label:area||"Nairobi", manualArea:area }; $("nearManualForm").hidden = true; $("nearDistFilter").value = "any"; state.nearFilters.dist = "any"; $("nearActiveModeLabel").textContent = `Showing: ${area || "Anywhere in Nairobi"}`; await loadNearbyMembersRpc(); renderNearbyResults(); });
  $("nearQuickClearBtn").addEventListener("click", async () => { state.nearDiscovery = { mode:"none", coords:null, label:"", manualArea:"" }; $("nearManualArea").value = ""; $("nearActiveModeLabel").textContent = "Turn on your location or search any Nairobi area below."; await loadNearbyMembersRpc(); renderNearbyResults(); });
  ["nearDistFilter","nearAgeFilter","nearOnlineOnlyCheck"].forEach(id => $(id).addEventListener("change", async () => { state.nearFilters = { dist:$("nearDistFilter").value, age:$("nearAgeFilter").value, onlineOnly:$("nearOnlineOnlyCheck").checked }; await loadNearbyMembersRpc(); renderNearbyResults(); }));
  $("nearResetFiltersBtn").addEventListener("click", async () => { $("nearDistFilter").value = "any"; $("nearAgeFilter").value = "any"; $("nearOnlineOnlyCheck").checked = false; $("nearManualArea").value = ""; state.nearDiscovery = { mode:"none", coords:null, label:"", manualArea:"" }; state.nearFilters = { dist:"any", age:"any", onlineOnly:false }; await loadNearbyMembersRpc(); renderNearbyResults(); });

  /* WAVE */
  async function sendDirectWave(recAcc) {
    if (!state.user) { state.pendingAction = { type:"wave", targetId:recAcc.id||recAcc.user_id }; openSignInModal("Sign in to wave."); return; }
    const rid = recAcc.id || recAcc.user_id; if (!rid || rid === state.user.id || await isBlockedBetween(rid)) return;
    if (state.waves.some(w => w.sender_id === state.user.id && w.recipient_id === rid && (Date.now() - new Date(w.created_at).getTime()) < 900000)) { showToast("Cooldown active."); return; }
    const { data } = await sb.from("waves").insert({ sender_id:state.user.id, recipient_id:rid, target_area:recAcc.area||"" }).select().single();
    if (data) { await addNotification(rid, { type:"wave", category:"waves", refId:data.id, text:`👋 ${state.user.name} waved at you!`, targetTab:"wave" }); await loadPrivateUserData(); renderWaveSection(); showToast(`👋 Waved at ${recAcc.name}!`); }
  }
  $("waveBroadcastBtn").addEventListener("click", async () => {
    if (!state.user) { state.pendingAction = { type:"open_wave" }; openSignInModal("Sign in to wave."); return; }
    const aq = $("waveAreaInput").value.trim().toLowerCase(), tg = state.user.gender === "male" ? "female" : "male";
    const eligible = [...state.profilesMap.values()].filter(a => a.id !== state.user.id && a.gender === tg && isUserGenuinelyOnline(a) && a.allow_waves !== false && (!aq || String(a.area||"").toLowerCase().includes(aq)));
    if (!eligible.length) { showToast("No eligible online members here right now."); return; }
    for (const r of eligible) await sendDirectWave(r);
  });
  $("waveUseGpsBtn").addEventListener("click", () => navigator.geolocation?.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("waveAreaInput").value = rev.area || ""; renderWaveSection(); }));
  $("waveAllowSwitch").addEventListener("change", async () => { if (!state.user) return; state.user.allow_waves = $("waveAllowSwitch").checked; await sb.from("profiles").update({ allow_waves:state.user.allow_waves }).eq("id", state.user.id); });
  $("waveTabReceived").addEventListener("click", () => { state.waveHistoryTab = "received"; renderWaveSection(); }); $("waveTabSent").addEventListener("click", () => { state.waveHistoryTab = "sent"; renderWaveSection(); }); $("waveTabBacks").addEventListener("click", () => { state.waveHistoryTab = "backs"; renderWaveSection(); });
  function renderWaveSection() {
    const loggedIn = Boolean(state.user); $("waveAllowWrap").hidden = !loggedIn; $("waveControlsWrap").hidden = !loggedIn; $("waveHistoryTabs").hidden = !loggedIn;
    if (!loggedIn) { $("waveHistoryList").innerHTML = `<div class="section-empty-box"><p>Sign in to wave to members around you.</p></div>`; return; }
    const uid = state.user.id, rec = state.waves.filter(w => w.recipient_id === uid && w.status !== "ignored"), sent = state.waves.filter(w => w.sender_id === uid), backs = state.waves.filter(w => w.status === "waved_back");
    $("waveRecCount").textContent = rec.length; $("waveSentCount").textContent = sent.length; $("waveBackCount").textContent = backs.length;
    const list = state.waveHistoryTab==="received"?rec:state.waveHistoryTab==="sent"?sent:backs;
    $("waveHistoryList").innerHTML = !list.length ? `<div class="section-empty-box"><p>No waves yet.</p></div>` : "";
    list.forEach(w => {
      const iSent = w.sender_id === uid, pid = iSent ? w.recipient_id : w.sender_id, p = getMember(pid) || { id:pid, name:"Member" }, c = document.createElement("div"); c.className = "wave-card";
      c.innerHTML = `<div class="wave-sender-left"><div class="wave-avatar-sm" style="background:${avatarBg(p.name)};">${escapeHtml(String(p.name).slice(0,2).toUpperCase())}</div><div><strong>${escapeHtml(p.name)}</strong><div class="field-hint">${w.status==="waved_back"?"👋 Mutual Wave Back":(iSent?"Wave sent":"👋 Waved at you!")}</div></div></div><div class="dash-item-actions">${(!iSent&&w.status==="sent")?`<button type="button" class="btn-primary" data-wb>Wave Back 👋</button><button type="button" class="btn-ghost" data-wi>Ignore</button>`:""}<button type="button" class="action-btn action-btn--reply" data-wt>Text</button></div>`;
      if (c.querySelector("[data-wb]")) c.querySelector("[data-wb]").addEventListener("click", async () => { await sb.from("waves").update({ status:"waved_back", waved_back_at:new Date().toISOString() }).eq("id", w.id); await addNotification(w.sender_id, { type:"wave_back", category:"waves", refId:w.id, text:`👋 ${state.user.name} waved back!`, targetTab:"wave" }); await loadPrivateUserData(); renderWaveSection(); });
      if (c.querySelector("[data-wi]")) c.querySelector("[data-wi]").addEventListener("click", async () => { await sb.from("waves").update({ status:"ignored" }).eq("id", w.id); await loadPrivateUserData(); renderWaveSection(); });
      c.querySelector("[data-wt]").addEventListener("click", async () => { const res = await sendPrivateMessage({ recipientId:pid, text:`Hi ${p.name} 👋!` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); });
      $("waveHistoryList").appendChild(c);
    });
  }

  /* MINGLE & DISCUSS (VISITORS VIEW ALL MESSAGES; LOGIN TO REPLY/POST) */
  $("toggleMingleNewBtn").addEventListener("click", () => { if (!state.user) { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to start a discussion."); return; } $("mingleNewForm").hidden = !$("mingleNewForm").hidden; });
  $("cancelMingleNewBtn").addEventListener("click", () => { $("mingleNewForm").hidden = true; });
  $("mingleGuestSignIn").addEventListener("click", () => { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to reply or attach pictures."); });
  $("mingleNewPicInput").addEventListener("change", () => { const f = $("mingleNewPicInput").files[0]; state.mingleNewPicFile = f || null; $("mingleNewPicCheckWrap").hidden = !f; $("mingleNewPicRemoveBtn").hidden = !f; if (f) { $("mingleNewPicPreview").src = URL.createObjectURL(f); $("mingleNewPicPreview").hidden = false; } else $("mingleNewPicPreview").hidden = true; });
  $("mingleNewPicRemoveBtn").addEventListener("click", () => { $("mingleNewPicInput").value = ""; state.mingleNewPicFile = null; $("mingleNewPicPreview").hidden = true; $("mingleNewPicCheckWrap").hidden = true; $("mingleNewPicRemoveBtn").hidden = true; });
  $("mingleNewForm").addEventListener("submit", async e => {
    e.preventDefault(); if (!state.user) return;
    const title = $("mingleNewTitle").value.trim(), body = $("mingleNewBody").value.trim();
    if (G.containsBlockedContactInfo(title + " " + body)) { showToast("Phone numbers, handles, URLs, and solicitation keywords are blocked."); return; }
    let photoPath = ""; if (state.mingleNewPicFile) { if (!$("mingleNewPicCheck").checked) { showToast("Confirm safe image check."); return; } photoPath = await uploadToBucket("nia-public", `${state.user.id}/mingle_${Date.now()}.jpg`, await compressImageBlob(state.mingleNewPicFile)); }
    const { data, error } = await sb.from("mingle_topics").insert({ author_id:state.user.id, author_name:state.user.name, county:"Nairobi", topic:$("mingleNewTopic").value, title, body, photo_path:photoPath, admins:[state.user.id], participants:[state.user.id] }).select().single();
    if (error) { showToast(error.message); return; }
    e.target.reset(); $("mingleNewPicRemoveBtn").click(); $("mingleNewForm").hidden = true; await loadMingleData(); state.activeMingleId = data.id; renderMingle(); showToast("Discussion started!");
  });
  $("mingleShowAllBtn").addEventListener("click", () => { state.mingleFilterMode = "all"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowJoinedBtn").addEventListener("click", () => { if (!state.user) { openSignInModal(); return; } state.mingleFilterMode = "joined"; state.activeMingleId = null; renderMingle(); });
  $("mingleShowFavsBtn").addEventListener("click", () => { if (!state.user) { openSignInModal(); return; } state.mingleFilterMode = "favs"; state.activeMingleId = null; renderMingle(); });
  $("mingleBackBtn").addEventListener("click", () => { state.activeMingleId = null; pushAppHistory(); renderMingle(); });
  $("mingleSearchInput").addEventListener("input", () => { state.mingleSearch = $("mingleSearchInput").value.trim().toLowerCase(); renderMingle(); });
  $("mingleFilterTopic").addEventListener("change", renderMingle);

  function renderMingle() {
    const uid = state.user?.id, ft = $("mingleFilterTopic").value, q = state.mingleSearch, all = state.mingleTopics.filter(t => !state.myBlocks.has(t.author_id));
    $("mingleJoinedCount").textContent = uid ? all.filter(t => (t.participants||[]).includes(uid)).length : 0; $("mingleFavCount").textContent = uid ? all.filter(t => state.myFavourites.has(t.id)).length : 0;
    $("mingleShowAllBtn").classList.toggle("is-active", state.mingleFilterMode==="all"); $("mingleShowJoinedBtn").classList.toggle("is-active", state.mingleFilterMode==="joined"); $("mingleShowFavsBtn").classList.toggle("is-active", state.mingleFilterMode==="favs");
    if (state.activeMingleId) {
      const topic = all.find(x => x.id === state.activeMingleId); if (!topic) { state.activeMingleId = null; renderMingle(); return; }
      $("mingleListView").hidden = true; $("mingleDetailView").hidden = false; $("mingleGuestBar").hidden = Boolean(state.user);
      const isCreator = uid === topic.author_id, isAdmin = uid && (isCreator || (topic.admins||[]).includes(uid)), isJoined = uid && (topic.participants||[]).includes(uid), isKicked = uid && (topic.kicked||[]).includes(uid), comments = (topic.comments||[]).filter(c => !state.myBlocks.has(c.author_id)), det = $("mingleDetailContent");
      const coAdminCands = (topic.participants||[]).filter(p => p !== topic.author_id && !(topic.kicked||[]).includes(p));
      det.innerHTML = `<article class="mingle-detail-card"><div class="intro-meta"><div>${state.editingMingleTopicId===topic.id?`<form id="editTopicForm" style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;"><input id="edTopTitle" class="text-input" value="${escapeHtml(topic.title)}" required/><textarea id="edTopBody" class="textarea-input" rows="2" required>${escapeHtml(topic.body)}</textarea><div style="display:flex;gap:6px;"><button type="submit" class="btn-primary">Save</button><button type="button" class="btn-ghost" id="cancelEdTop">Cancel</button></div></form>`:`<h2 style="color:var(--plum-deep);">${escapeHtml(topic.title)}</h2>`}<p class="field-hint">By ${escapeHtml(topic.author_name)} · ${escapeHtml(topic.topic)} · &#128101; ${(topic.participants||[]).length} · ${formatRelativeTime(topic.created_at)}</p></div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="detShareBtn">&#128279; Share</button><button type="button" class="btn-primary" id="detJoinBtn">${isJoined?"Joined &#10003;":"Join"}</button>${isCreator?`<button type="button" class="btn-secondary" id="editTopicBtn">Edit</button><button type="button" class="btn-danger-soft" id="delTopicBtn">Delete</button>`:""}</div></div>${state.editingMingleTopicId===topic.id?"":`<p class="intro-text">${escapeHtml(topic.body)}</p>`}${topic.photo_path?`<img src="${getPublicMediaUrl(topic.photo_path)}" class="mingle-pic-preview" id="detPic"/>`:""}${(!state.user||state.user.id!==topic.author_id)?`<button type="button" class="btn-secondary" id="detPmAuthor" style="margin-bottom:10px;">Message ${escapeHtml(topic.author_name)} Privately</button>`:""}${isAdmin&&coAdminCands.length?`<div class="mingle-admin-bar"><strong style="font-size:.8rem;">Co-Admin:</strong><div style="display:flex;gap:6px;"><select id="coAdmSel" class="select-input" style="width:auto;padding:4px 8px;">${coAdminCands.map(p=>`<option value="${p}">${escapeHtml(getMember(p)?.name||"Member")} ${(topic.admins||[]).includes(p)?"(Admin)":""}</option>`).join("")}</select><button type="button" class="btn-secondary" id="toggleCoAdmBtn">Toggle Co-Admin</button></div></div>`:""}<div class="mingle-comment-list">${comments.map(c => { const isMine = uid && c.author_id === uid; return `<div class="mingle-comment"><div class="mingle-comment-top"><strong>${escapeHtml(c.author_name)} ${c.edited?`<span class="edited-tag">(Edited)</span>`:""} ${c.edited_by_creator?`<span class="edited-tag">(Edited by ${escapeHtml(c.edited_by_creator)})</span>`:""}</strong><div style="display:flex;gap:6px;">${(c.author_id&&(!uid||uid!==c.author_id))?`<button type="button" class="text-link-btn" data-pm-c="${c.author_id}">Message</button>`:""}${(isMine||isAdmin)?`<button type="button" class="text-link-btn" data-ed-c="${c.id}">Edit</button><button type="button" class="text-link-btn" data-dl-c="${c.id}" style="color:#a93226;">Delete</button>`:""}${(isAdmin && c.author_id && c.author_id !== topic.author_id && c.author_id !== uid)?`<button type="button" class="btn-danger-soft" data-kk="${c.author_id}" style="padding:2px 7px;font-size:.68rem;">Remove</button>`:""}</div></div>${state.editingMingleCommentId===c.id?`<form data-save-c="${c.id}" style="display:flex;gap:6px;margin-top:6px;"><input class="text-input" value="${escapeHtml(c.text)}" required/><button type="submit" class="btn-primary">Save</button></form>`:`<div>${escapeHtml(c.text)}</div>`}${c.photo_path?`<img src="${getPublicMediaUrl(c.photo_path)}" class="mingle-pic-preview" data-zm="${getPublicMediaUrl(c.photo_path)}"/>`:""}</div>`; }).join("")}</div>${!state.user?`<div class="section-empty-box" style="margin-top:12px;"><p>Sign in to post a reply or attach a picture in this discussion.</p><button type="button" class="btn-primary" id="detSignInReplyBtn">Sign In to Reply</button></div>`:(isKicked?`<div class="ended-banner">You were removed from this discussion.</div>`:`<form class="reply-box" id="mingleDetailReplyForm" style="margin-top:12px;"><div style="display:flex;gap:6px;"><input id="mingleDetailInput" class="text-input" placeholder="Write a reply..." required/><button type="submit" class="btn-primary">Post</button></div><div style="margin-top:8px;"><label class="pill-action-btn" style="cursor:pointer;">&#128247; Attach Picture<input type="file" id="mingleReplyPicInput" accept="image/*" hidden/></label></div></form>`)}</article>`;

      if ($("detSignInReplyBtn")) $("detSignInReplyBtn").addEventListener("click", () => { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to reply in Mingle."); });
      $("detShareBtn").addEventListener("click", () => shareSiteOrLink(topic.title, topic.title, `${location.href.split("#")[0]}#mingle=${topic.id}`));
      $("detJoinBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } const s = new Set(topic.participants||[]); if (s.has(uid) && uid!==topic.author_id) s.delete(uid); else s.add(uid); await sb.from("mingle_topics").update({ participants:[...s] }).eq("id", topic.id); await loadMingleData(); renderMingle(); });
      if ($("editTopicBtn")) $("editTopicBtn").addEventListener("click", () => { state.editingMingleTopicId = topic.id; renderMingle(); });
      if ($("cancelEdTop")) $("cancelEdTop").addEventListener("click", () => { state.editingMingleTopicId = null; renderMingle(); });
      if ($("editTopicForm")) $("editTopicForm").addEventListener("submit", async e => { e.preventDefault(); const nt = $("edTopTitle").value.trim(), nb = $("edTopBody").value.trim(); if (G.containsBlockedContactInfo(nt+" "+nb)) { showToast("Blocked info."); return; } await sb.from("mingle_topics").update({ title:nt, body:nb }).eq("id", topic.id); state.editingMingleTopicId = null; await loadMingleData(); renderMingle(); showToast("Topic updated."); });
      if ($("detPmAuthor")) $("detPmAuthor").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } const res = await sendPrivateMessage({ recipientId:topic.author_id, text:`Hi ${topic.author_name}, saw your discussion "${topic.title}".` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); });
      if ($("toggleCoAdmBtn")) $("toggleCoAdmBtn").addEventListener("click", async () => { const p = $("coAdmSel").value, ad = new Set(topic.admins||[]); ad.has(p)?ad.delete(p):ad.add(p); await sb.from("mingle_topics").update({ admins:[...ad] }).eq("id", topic.id); await loadMingleData(); renderMingle(); showToast("Updated Co-Admin."); });
      if ($("detPic")) $("detPic").addEventListener("click", () => openLightbox(getPublicMediaUrl(topic.photo_path), topic.title, false, true));
      det.querySelectorAll("[data-zm]").forEach(i => i.addEventListener("click", () => openLightbox(i.getAttribute("data-zm"), "", false, true)));
      if ($("delTopicBtn")) $("delTopicBtn").addEventListener("click", () => openConfirmModal("Delete Topic?", "Remove this discussion?", async () => { await sb.from("mingle_topics").delete().eq("id", topic.id); state.activeMingleId = null; await loadMingleData(); renderMingle(); }, "Delete"));
      det.querySelectorAll("[data-pm-c]").forEach(b => b.addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } const pid = b.getAttribute("data-pm-c"), res = await sendPrivateMessage({ recipientId:pid, text:`Hi! Saw your reply in "${topic.title}".` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); }));
      det.querySelectorAll("[data-ed-c]").forEach(b => b.addEventListener("click", () => { state.editingMingleCommentId = b.getAttribute("data-ed-c"); renderMingle(); }));
      det.querySelectorAll("[data-save-c]").forEach(f => f.addEventListener("submit", async e => { e.preventDefault(); const txt = f.querySelector("input").value.trim(), cid = f.getAttribute("data-save-c"), com = comments.find(x => x.id === cid); if (G.containsBlockedContactInfo(txt)) { showToast("Blocked info."); return; } await sb.from("mingle_comments").update({ text:txt, edited:com.author_id===uid, edited_by_creator:(isAdmin&&com.author_id!==uid)?state.user.name:(com.edited_by_creator||"") }).eq("id", cid); state.editingMingleCommentId = null; await loadMingleData(); renderMingle(); }));
      det.querySelectorAll("[data-dl-c]").forEach(b => b.addEventListener("click", async () => { await sb.from("mingle_comments").delete().eq("id", b.getAttribute("data-dl-c")); await loadMingleData(); renderMingle(); showToast("Deleted."); }));
      det.querySelectorAll("[data-kk]").forEach(b => b.addEventListener("click", async () => { const kid = b.getAttribute("data-kk"); await sb.from("mingle_topics").update({ kicked:[...new Set([...(topic.kicked||[]), kid])], participants:(topic.participants||[]).filter(x => x !== kid) }).eq("id", topic.id); await loadMingleData(); renderMingle(); showToast("User removed."); }));
      if ($("mingleDetailReplyForm")) $("mingleDetailReplyForm").addEventListener("submit", async e => { e.preventDefault(); const txt = $("mingleDetailInput").value.trim(); if (G.containsBlockedContactInfo(txt)) { showToast("Blocked info."); return; } let rPath = ""; const pf = $("mingleReplyPicInput")?.files[0]; if (pf) rPath = await uploadToBucket("nia-public", `${state.user.id}/mrep_${Date.now()}.jpg`, await compressImageBlob(pf)); await sb.from("mingle_comments").insert({ topic_id:topic.id, author_id:uid, author_key:uid, author_name:state.user.name, is_guest:false, text:txt, photo_path:rPath }); await sb.from("mingle_topics").update({ participants:[...new Set([...(topic.participants||[]), uid])] }).eq("id", topic.id); await loadMingleData(); renderMingle(); });
      return;
    }
    $("mingleListView").hidden = false; $("mingleDetailView").hidden = true;
    const list = all.filter(t => (state.mingleFilterMode!=="joined"||(t.participants||[]).includes(uid)) && (state.mingleFilterMode!=="favs"||state.myFavourites.has(t.id)) && (ft==="all"||t.topic===ft) && (!q||[t.title,t.body,t.author_name].join(" ").toLowerCase().includes(q)));
    $("mingleThreadsList").innerHTML = !list.length ? `<div class="section-empty-box"><p>No discussions match.</p></div>` : "";
    list.forEach(t => { const faved = uid && state.myFavourites.has(t.id), card = document.createElement("article"); card.className = "mingle-card-clean"; card.innerHTML = `<div class="mingle-card-top-row"><button type="button" class="mingle-topic-btn" data-op>${escapeHtml(t.title)}</button><button type="button" class="mingle-bookmark-btn${faved?" is-faved":""}" data-fv>${faved?"&#9733;":"&#9734;"}</button></div><p class="field-hint">By ${escapeHtml(t.author_name)} · ${escapeHtml(t.topic)} · &#128101; ${(t.participants||[]).length} · ${(t.comments||[]).length} messages</p><p class="intro-text" style="margin:8px 0;">${escapeHtml(t.body.slice(0,120))}</p><button type="button" class="btn-primary" data-op>Open Discussion &rarr;</button>`; card.querySelectorAll("[data-op]").forEach(b => b.addEventListener("click", () => { state.activeMingleId = t.id; pushAppHistory(); renderMingle(); })); card.querySelector("[data-fv]").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } state.myFavourites.has(t.id)?await sb.from("favourites").delete().eq("user_id", uid).eq("target_id", t.id):await sb.from("favourites").upsert({ user_id:uid, target_id:t.id }); await loadPrivateUserData(); renderMingle(); }); $("mingleThreadsList").appendChild(card); });
  }

  /* MEMBER PROFILE MODAL */
  async function openMemberProfileModal(member) {
    const uid = member.user_id || member.id, acc = getMember(uid) || member, isSelf = state.user && state.user.id === uid;
    const verified = isMemberVerified(uid), online = isUserGenuinelyOnline(acc), canWave = online && acc.allow_waves !== false && !isSelf;
    const liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), mTid = hasMessagedMember(uid);
    const pReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="profile")?.status||"none") : "none";
    const gReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="gallery")?.status||"none") : "none";
    const vReq = state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type==="video")?.status||"none") : "none";
    $("memberProfileBody").innerHTML = `<h2 class="modal-title">${escapeHtml(acc.name)}, ${acc.age}</h2><p class="field-hint" style="margin-bottom:8px;">${escapeHtml(G.formatAuthorLocation(acc))} · ${getVerificationBadgeHtml(uid)} · ${online?"🟢 Online":formatLastSeen(acc.last_seen_at)}</p>${(!verified&&!isSelf)?`<div style="margin-bottom:10px;background:#fef3c7;padding:8px 10px;border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;"><span style="font-size:.76rem;color:#92400e;">Not verified yet.</span><button type="button" class="btn-secondary" id="mReqVerifBtn" style="padding:4px 10px;font-size:.72rem;">Request Verification</button></div>`:""}${(member.text||member.intro_text)?`<p class="intro-text">${escapeHtml(member.text||member.intro_text)}</p>`:""}${renderMeetingDetails(member.meeting_location, member.meeting_datetime)}<div class="settings-card" style="margin-bottom:10px;"><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="reqPBtn">${pReq==="approved"?"View Profile Pic":(pReq==="pending"?"Requested":"Request Profile Pic")}</button><button type="button" class="btn-secondary" id="reqGBtn">${gReq==="approved"?"View Photos":(gReq==="pending"?"Requested":"Request Photos")}</button><button type="button" class="btn-secondary" id="reqVBtn">${vReq==="approved"?"View Video":(vReq==="pending"?"Requested":"Request Video")}</button></div></div>${!isSelf?`<div class="actions-left" style="margin-bottom:10px;">${mTid?`<button type="button" class="messaged-pill" id="mOpenChatBtn">Open Chat &rarr;</button>`:""}${canWave?`<button type="button" class="action-btn" id="mWaveBtn">&#128075; Wave</button>`:""}<button type="button" class="action-btn${liked?" is-liked":""}" id="mLikeBtn">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn${faved?" is-faved":""}" id="mFavBtn">${faved?"&#9733; Saved":"&#9734; Save"}</button><button type="button" class="report-btn" id="mRepBtn">Report</button><button type="button" class="btn-danger-soft" id="mBlkBtn">Block</button></div>`:""}<form class="reply-box" id="profReplyForm"><textarea class="textarea-input" rows="2" placeholder="Send private message..." required></textarea><button type="submit" class="btn-primary" style="margin-top:8px;">Send Message</button></form>`;

    const reqMedia = async type => {
      if (!state.user) { openSignInModal(); return; }
      requireAdultConsent(async () => {
        const st = type==="profile"?pReq:type==="gallery"?gReq:vReq;
        if (st === "approved") { const { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", uid).single(); const path = type==="profile"?fp?.profile_photo_path:type==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!path) showToast("No file uploaded yet."); else openLightbox(await getSignedPrivateUrl(path), `${acc.name}'s ${type}`, type === "video", type !== "video"); return; }
        await sb.from("photo_requests").upsert({ owner_id:uid, requester_id:state.user.id, req_type:type, status:"pending" }, { onConflict:"owner_id,requester_id,req_type" });
        await sendPrivateMessage({ recipientId:uid, text:`${type==="video"?"🎥":"📸"} ${type} requested.`, isSystemRequest:true });
        showToast("Request sent to Inbox!"); openMemberProfileModal(acc);
      });
    };
    $("reqPBtn").addEventListener("click", () => reqMedia("profile")); $("reqGBtn").addEventListener("click", () => reqMedia("gallery")); $("reqVBtn").addEventListener("click", () => reqMedia("video"));
    if ($("mReqVerifBtn")) $("mReqVerifBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } await sb.from("verification_requests").upsert({ target_id:uid, requester_id:state.user.id, requester_name:state.user.name }); await addNotification(uid, { type:"verif_req", category:"reqs", text:`${state.user.name} requested you verify your account.`, targetTab:"settings" }); showToast("Verification requested."); });
    if ($("mOpenChatBtn")) $("mOpenChatBtn").addEventListener("click", () => { $("memberProfileModal").classList.remove("is-open"); state.activeThreadId=mTid; state.dashMobileMenu=false; state.mobileChatOpen=true; state.activeDashTab="inbox"; navigateTo("dashboard"); });
    if ($("mWaveBtn")) $("mWaveBtn").addEventListener("click", () => sendDirectWave(acc));
    if ($("mLikeBtn")) $("mLikeBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } state.myLikesSent.includes(uid)?await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", uid):await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:uid }); await loadPrivateUserData(); openMemberProfileModal(acc); });
    if ($("mFavBtn")) $("mFavBtn").addEventListener("click", async () => { if (!state.user) { openSignInModal(); return; } state.myFavourites.has(uid)?await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", uid):await sb.from("favourites").upsert({ user_id:state.user.id, target_id:uid }); await loadPrivateUserData(); openMemberProfileModal(acc); });
    if ($("mRepBtn")) $("mRepBtn").addEventListener("click", () => { $("memberProfileModal").classList.remove("is-open"); openReportModal("member", uid, acc.name); });
    if ($("mBlkBtn")) $("mBlkBtn").addEventListener("click", () => { $("memberProfileModal").classList.remove("is-open"); blockMember(uid, acc.name); });
    $("profReplyForm").addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:$("profReplyForm").querySelector("textarea").value.trim() }); if (!res.ok) { showToast(res.error); return; } $("memberProfileModal").classList.remove("is-open"); state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = true; navigateTo("dashboard"); });
    $("memberProfileModal").classList.add("is-open");
  }
  $("closeMemberProfileModal").addEventListener("click", () => $("memberProfileModal").classList.remove("is-open"));

  /* DASHBOARD (VIEW-ONCE + TOKEN NOTIFICATIONS + PHOTO DOWNLOAD ONLY) */
  function switchDashTab(t) { state.activeDashTab = t; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === t)); const map = { inbox:"dashTabInbox", notifications:"dashTabNotifications", myintros:"dashTabMyIntros", likesfavs:"dashTabLikesFavs", media:"dashTabMedia", wallet:"dashTabWallet", settings:"dashTabSettings" }; Object.entries(map).forEach(([k, id]) => $(id).hidden = k !== t); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { state.dashMobileMenu = false; switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  $("dashBackToMenuBtn").addEventListener("click", () => { state.dashMobileMenu = true; renderDashboard(); });
  $("dashAdminNavBtn").addEventListener("click", () => navigateTo("admin"));
  $("dashVerifySelfieBtn").addEventListener("click", openLiveSelfieModal); $("openLiveSelfieBtn").addEventListener("click", openLiveSelfieModal);
  $("walletOpenTopUpBtn").addEventListener("click", openMpesaTopUpModal); $("goToMyPhotosBtn").addEventListener("click", () => { switchDashTab("media"); renderDashboard(); });
  $("dashPostNewIntroBtn").addEventListener("click", () => { state.meetTab = "intros"; state.composerOpen = true; navigateTo("meet"); });
  $("dashSidebarPicToggleSwitch").addEventListener("change", () => { state.showDashPic = $("dashSidebarPicToggleSwitch").checked; renderDashboard(); });
  $("inboxFilterActive").addEventListener("click", () => { state.inboxFilter = "active"; renderDashboard(); }); $("inboxFilterArchived").addEventListener("click", () => { state.inboxFilter = "archived"; renderDashboard(); });
  $("lfSubTabLikes").addEventListener("click", () => { state.lfSubTab = "likes"; renderDashboard(); }); $("lfSubTabLikesSent").addEventListener("click", () => { state.lfSubTab = "sent"; renderDashboard(); }); $("lfSubTabFavs").addEventListener("click", () => { state.lfSubTab = "favs"; renderDashboard(); });

  async function renderDashboard() {
    if (!state.user) return; const uid = state.user.id;
    $("dashShell").classList.toggle("is-menu-mode", state.dashMobileMenu); $("dashShell").classList.toggle("is-panel-mode", !state.dashMobileMenu); $("dashMobileBackRow").hidden = state.dashMobileMenu;
    $("dashWelcomeTitle").textContent = state.user.name; $("dashProfileMeta").textContent = `${state.user.age} · ${state.user.gender} · ${G.formatAuthorLocation(state.user)}`;
    $("dashVerifySelfieBtn").hidden = state.user.verification_status === "verified"; $("dashVerifiedBadgeWrap").innerHTML = getVerificationBadgeHtml(uid); $("dashAdminNavBtn").hidden = !state.user.is_admin;
    let ownAv = ""; if (state.user.profile_photo_path) ownAv = state.user.profile_pic_visibility === "nearby" ? getPublicMediaUrl(state.user.profile_photo_path) : await getSignedPrivateUrl(state.user.profile_photo_path);
    $("dashAvatar").innerHTML = (state.showDashPic && ownAv) ? `<img src="${ownAv}"/>` : escapeHtml(state.user.name.slice(0,2).toUpperCase());

    const totTok = (state.user.free_text_tokens||0) + (state.user.paid_tokens||0);
    $("walletFreeBal").textContent = state.user.free_text_tokens || 0; $("walletPaidBal").textContent = state.user.paid_tokens || 0;
    $("walletTabCount").textContent = totTok;
    $("tokenHistoryList").innerHTML = `${(state.user.gender==="male" && totTok < 5)?`<div class="not-found-prompt" style="margin-bottom:8px;">⚠️ <strong>Low Tokens (${totTok} left):</strong> Below 5 remaining — top up via M-Pesa anytime.</div>`:""}${!state.tokenHistory.length ? `<div class="section-empty-box"><p>No transactions yet.</p></div>` : state.tokenHistory.map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.reason)}</div><div class="dash-item-meta">${t.token_type==="free_text"?"Free Text":"Paid"} · ${formatRelativeTime(t.created_at)}</div></div><strong style="color:${t.amount>0?"#16a34a":"#a93226"};">${t.amount>0?"+":""}${t.amount}</strong></div>`).join("")}`;

    const visTh = state.conversations.filter(c => !state.myBlocks.has(c.user_a===uid?c.user_b:c.user_a) && (state.inboxFilter==="archived"?(c.archived_by||[]).includes(uid):!(c.archived_by||[]).includes(uid)));
    $("inboxTabCount").textContent = state.conversations.filter(c => !(c.archived_by||[]).includes(uid)).length;
    $("inboxActiveCntInner").textContent = state.conversations.filter(c => !(c.archived_by||[]).includes(uid)).length;
    $("inboxArchCntInner").textContent = state.conversations.filter(c => (c.archived_by||[]).includes(uid)).length;
    const inboxBox = $("inboxContainer"); inboxBox.classList.toggle("has-open-chat", Boolean(state.mobileChatOpen && visTh.length));

    if (!visTh.length) inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No ${state.inboxFilter} conversations.</p></div>`;
    else {
      if (!state.activeThreadId || !visTh.some(t => t.id === state.activeThreadId)) state.activeThreadId = visTh[0].id;
      const act = visTh.find(t => t.id === state.activeThreadId);
      if (state.activeDashTab === "inbox" && (window.innerWidth > 900 || state.mobileChatOpen)) markThreadReadInMemoryAndDb(act.id);
      const msgs = state.messagesByThread[act.id] || [], pid = act.user_a === uid ? act.user_b : act.user_a, partner = getMember(pid) || { id:pid, name:"Member" };
      const lockedForMe = state.user.gender === "male" && !act.unlocked_by_male && msgs.some(m => m.sender_id === pid && !/^(?:📸|🎥)\s*(profile|gallery|video)\s+requested\./i.test(m.text||"")), isMuted = (act.muted_by||[]).includes(uid), isArch = (act.archived_by||[]).includes(uid);
      const mediaUrls = {};
      await Promise.all(msgs.map(async m => { if (m.media_path && m.view_mode !== "once" && !m.view_expired && (!m.is_locked || (m.unlocked_by||[]).includes(uid) || state.user.gender === "female")) mediaUrls[m.id] = await getSignedPrivateUrl(m.media_path); if (m.voice_path) mediaUrls[m.id] = await getSignedPrivateUrl(m.voice_path); }));

      inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const p=getMember(t.user_a===uid?t.user_b:t.user_a)||{name:"Member"},tMsgs=state.messagesByThread[t.id]||[],unr=tMsgs.filter(x=>x.recipient_id===uid&&!x.read_at).length,l=tMsgs[tMsgs.length-1];return`<button type="button" class="thread-card-clean${t.id===act.id?" is-active":""}" data-tid="${t.id}"><div style="flex:1;min-width:0;"><strong>${(t.muted_by||[]).includes(uid)?"🔇 ":""}${escapeHtml(p.name)}</strong><div class="thread-preview">${escapeHtml(l?(l.voice_path?"🎤 Voice note":l.text):"New chat")}</div></div>${unr?`<span class="thread-unread-pill">${unr}</span>`:""}</button>`}).join("")}</div>
      <div class="inbox-chat-box"><div class="chat-header"><button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr; Chats</button><strong>${escapeHtml(partner.name)}</strong><div class="chat-visible-actions"><button type="button" class="chat-act-pill" id="chatProfBtn">Profile</button><button type="button" class="chat-act-pill" id="chatVCall">&#128222;</button><button type="button" class="chat-act-pill" id="chatVidCall">&#127909;</button><button type="button" class="chat-act-pill" id="chatMuteBtn">${isMuted?"Unmute":"Mute"}</button><button type="button" class="chat-act-pill" id="chatArchBtn">${isArch?"Restore":"Archive"}</button><button type="button" class="chat-act-pill" id="chatRepBtn">Report</button><button type="button" class="chat-act-pill is-danger" id="chatEndBtn">End</button><button type="button" class="chat-act-pill is-danger" id="chatBlkBtn">Block</button></div></div>
      <div class="chat-messages">${lockedForMe ? `<div class="blurred-teaser-box"><span class="blurred-text">${escapeHtml(msgs[0]?.text || "Hey...")}</span><button type="button" class="btn-coral" id="unlockChatBtn">&#128274; Unlock Reply (2 Tokens)</button></div>` : msgs.map(m => {
        const isMe = m.sender_id === uid, isLockedMedia = m.is_locked && !isMe && state.user.gender === "male" && !(m.unlocked_by||[]).includes(uid);
        let reqBtns = ""; const rMatch = !isMe && (m.text||"").match(/^(?:📸|🎥)\s*(profile|gallery|video)\s+requested\./i);
        if (rMatch) { const rt = rMatch[1].toLowerCase(), reqObj = state.photoRequests.find(r => r.owner_id===uid && r.requester_id===pid && r.req_type===rt); if (reqObj && reqObj.status==="pending") reqBtns = `<div style="display:flex;gap:6px;margin-top:6px;"><button type="button" class="btn-primary" data-in-apr="${reqObj.id}" data-in-rt="${rt}" style="padding:4px 10px;font-size:.72rem;">Approve</button><button type="button" class="btn-ghost" data-in-dec="${reqObj.id}" style="padding:4px 10px;font-size:.72rem;">Decline</button></div>`; }
        const myReqMatch = isMe && (m.text||"").match(/^(?:📸|🎥)\s*(profile|gallery|video)\s+requested\./i);
        if (myReqMatch) { const rt = myReqMatch[1].toLowerCase(), reqObj = state.photoRequests.find(r => r.owner_id===pid && r.requester_id===uid && r.req_type===rt); if (reqObj && reqObj.status==="approved") reqBtns = `<div style="margin-top:6px;"><button type="button" class="btn-secondary" data-in-view="${rt}" style="padding:4px 10px;font-size:.72rem;">Open Approved ${rt}</button></div>`; }

        let mediaHtml = "";
        if (m.media_path) {
          if (m.view_expired) mediaHtml = `<div class="locked-media-card"><em>&#128274; View-Once ${m.media_type} expired</em></div>`;
          else if (isLockedMedia) mediaHtml = `<div class="locked-media-card"><p style="font-size:.82rem;margin-bottom:6px;">Private ${m.media_type} locked</p><button type="button" class="btn-coral" data-unlock-media="${m.id}">&#128274; Unlock ${m.media_type==="video"?"Video (10 Paid Tokens)":"Photo (5 Paid Tokens)"}</button></div>`;
          else if (m.view_mode === "once") mediaHtml = `<div class="locked-media-card"><p style="font-size:.8rem;margin-bottom:6px;">&#128065; View-Once ${m.media_type} ${isMe?"(Sent)":""}</p><button type="button" class="btn-primary" data-open-once="${m.id}">${isMe?"Preview (Won't expire recipient view)":"Open View-Once"}</button></div>`;
          else if (m.media_type === "video") mediaHtml = `<video controls controlsList="nodownload noplaybackrate" disablePictureInPicture oncontextmenu="return false;" src="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;margin-top:6px;"></video>`;
          else mediaHtml = `<img src="${mediaUrls[m.id]||""}" data-zoom-chat="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;object-fit:cover;margin-top:6px;cursor:pointer;"/><div style="margin-top:4px;"><a href="${mediaUrls[m.id]||""}" download="nia-photo.jpg" target="_blank" rel="noopener" class="text-link-btn" style="font-size:.7rem;">&#11015; Download Photo</a></div>`;
        }
        return `<div class="msg-bubble ${isMe?"is-me":"is-them"}"><span class="msg-dir-tag">${isMe?"You · Sent":"Incoming"}</span>${m.reply_to?`<div class="msg-quote">${escapeHtml(m.reply_to.slice(0,55))}</div>`:""}${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${reqBtns}${m.voice_path?`<audio class="voice-player" controls controlsList="nodownload" src="${mediaUrls[m.id]||""}"></audio>`:""}${mediaHtml}<div class="msg-meta"><span>${new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</span><span style="display:flex;gap:6px;">${isMe?`<button type="button" class="msg-reply-link" data-unsend="${m.id}" style="color:#a93226;">Unsend</button>`:""}<button type="button" class="msg-reply-link" data-qm="${escapeHtml(m.text||"[media]")}">&#8617; Reply</button></span></div></div>`;
      }).join("")}</div>
      ${(lockedForMe || act.ended_by) ? (act.ended_by ? `<div class="ended-banner"><span>Conversation ended.</span>${!isArch?`<button type="button" class="btn-secondary" id="archEndedBtn">Move to Archived</button>`:""}</div>` : "") : `<form class="chat-composer" id="inboxChatForm">${msgs.length<2?`<div class="icebreaker-row"><button type="button" class="icebreaker-chip" data-ice="Hey ${escapeHtml(partner.name)}! Free tonight?">Hey! Free tonight?</button><button type="button" class="icebreaker-chip" data-ice="How is your evening going?">How is your evening?</button></div>`:""}${state.replyingToMessage?`<div class="replying-banner"><span>Replying to: "${escapeHtml(state.replyingToMessage.slice(0,40))}"</span><button type="button" class="clear-filters-btn" id="cancelQBtn">&times;</button></div>`:""}<div style="display:flex;gap:6px;"><input id="chatTextInput" class="text-input" value="${escapeHtml(getDraft("inbox:"+act.id))}" placeholder="Message ${escapeHtml(partner.name)}..."/><button type="submit" class="btn-primary">Send</button></div><div class="voice-row"><select id="chatMediaModeSelect" class="select-input" style="width:auto;padding:4px 8px;font-size:.72rem;"><option value="keep" ${state.chatMediaMode==="keep"?"selected":""}>Keep in chat</option><option value="once" ${state.chatMediaMode==="once"?"selected":""}>View once</option></select><label class="pill-action-btn" style="cursor:pointer;">&#128247; Photo<input type="file" id="chatPhotoInput" accept="image/*" hidden/></label><label class="pill-action-btn" style="cursor:pointer;">&#127909; Video<input type="file" id="chatVideoInput" accept="video/*" hidden/></label><button type="button" class="pill-action-btn" id="recordVoiceBtn">${state.voiceRecorder&&state.voiceRecorder.state==="recording"?"⏹ Stop":"🎤 Voice"}</button><span id="voiceRecStatus" class="field-hint"></span>${state.pendingVoiceUrl?`<audio controls src="${state.pendingVoiceUrl}" style="height:28px;width:140px;"></audio><button type="button" class="btn-primary" id="sendVoiceBtn" style="padding:4px 10px;font-size:.72rem;">Send Voice</button>`:""}</div></form>`}</div>`;

      inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; markThreadReadInMemoryAndDb(state.activeThreadId); renderDashboard(); }));
      $("mobileChatBackBtn").addEventListener("click", () => { state.mobileChatOpen = false; renderDashboard(); });
      $("chatProfBtn").addEventListener("click", () => openMemberProfileModal(partner));
      $("chatVCall").addEventListener("click", () => initiatePrivateCall(act, partner, "voice")); $("chatVidCall").addEventListener("click", () => initiatePrivateCall(act, partner, "video"));
      $("chatMuteBtn").addEventListener("click", async () => { const s = new Set(act.muted_by||[]); s.has(uid)?s.delete(uid):s.add(uid); await sb.from("conversations").update({ muted_by:[...s] }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); showToast(s.has(uid)?"Muted.":"Unmuted."); });
      const toggleArch = async () => { const s = new Set(act.archived_by||[]); s.has(uid)?s.delete(uid):s.add(uid); await sb.from("conversations").update({ archived_by:[...s] }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); };
      $("chatArchBtn").addEventListener("click", toggleArch); if ($("archEndedBtn")) $("archEndedBtn").addEventListener("click", toggleArch);
      $("chatRepBtn").addEventListener("click", () => openReportModal("conversation", act.id, partner.name));
      $("chatEndBtn").addEventListener("click", () => openConfirmModal("End Chat?", "Lock this conversation?", async () => { await sb.from("conversations").update({ ended_by:uid, ended_by_name:state.user.name }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); }));
      $("chatBlkBtn").addEventListener("click", () => blockMember(pid, partner.name));
      inboxBox.querySelectorAll("[data-in-apr]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"approved" }).eq("id", b.getAttribute("data-in-apr")); await addNotification(pid, { type:"photo_ok", category:"reqs", refId:act.id, text:`${state.user.name} approved your ${b.getAttribute("data-in-rt")} request!`, targetTab:"inbox" }); await loadPrivateUserData(); renderDashboard(); showToast("Approved!"); }));
      inboxBox.querySelectorAll("[data-in-dec]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"declined" }).eq("id", b.getAttribute("data-in-dec")); await loadPrivateUserData(); renderDashboard(); showToast("Declined."); }));
      inboxBox.querySelectorAll("[data-in-view]").forEach(b => b.addEventListener("click", async () => { const rt = b.getAttribute("data-in-view"), { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", pid).single(); const p = rt==="profile"?fp?.profile_photo_path:rt==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!p) showToast("No file uploaded yet."); else openLightbox(await getSignedPrivateUrl(p), `${partner.name}'s ${rt}`, rt === "video", rt !== "video"); }));
      inboxBox.querySelectorAll("[data-zoom-chat]").forEach(i => i.addEventListener("click", () => openLightbox(i.getAttribute("data-zoom-chat"), "Private Photo", false, true)));
      inboxBox.querySelectorAll("[data-open-once]").forEach(b => b.addEventListener("click", async () => { const { data, error } = await sb.rpc("open_view_once_media", { p_message_id:b.getAttribute("data-open-once") }); if (error || !data?.ok) { showToast(data?.error || error?.message); return; } const url = await getSignedPrivateUrl(data.media_path); openLightbox(url, data.is_recipient ? "View-Once (Locks after viewing)" : "Sender Preview", data.media_type === "video", false); await loadPrivateUserData(); renderDashboard(); }));
      inboxBox.querySelectorAll("[data-unsend]").forEach(b => b.addEventListener("click", () => openConfirmModal("Unsend?", "Delete this message?", async () => { await sb.from("messages").delete().eq("id", b.getAttribute("data-unsend")); await loadPrivateUserData(); renderDashboard(); })));
      inboxBox.querySelectorAll("[data-qm]").forEach(b => b.addEventListener("click", () => { state.replyingToMessage = b.getAttribute("data-qm"); renderDashboard(); }));
      if ($("cancelQBtn")) $("cancelQBtn").addEventListener("click", () => { state.replyingToMessage = null; renderDashboard(); });
      inboxBox.querySelectorAll("[data-ice]").forEach(b => b.addEventListener("click", () => { $("chatTextInput").value = b.getAttribute("data-ice"); $("chatTextInput").focus(); }));
      if ($("unlockChatBtn")) $("unlockChatBtn").addEventListener("click", async () => { const { data } = await sb.rpc("unlock_chat_with_tokens", { p_conv_id:act.id, p_recipient_id:pid }); if (!data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || "Need 2 tokens."); return; } await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); checkLowTokensWarning(); });
      inboxBox.querySelectorAll("[data-unlock-media]").forEach(b => b.addEventListener("click", async () => { const { data } = await sb.rpc("unlock_media_message", { p_message_id:b.getAttribute("data-unlock-media") }); if (!data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); showToast(data?.error || "Need Paid Tokens."); return; } await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); checkLowTokensWarning(); }));
      if ($("inboxChatForm")) {
        $("chatMediaModeSelect").addEventListener("change", () => { state.chatMediaMode = $("chatMediaModeSelect").value; });
        $("chatTextInput").addEventListener("input", () => setDraft("inbox:"+act.id, $("chatTextInput").value));
        $("recordVoiceBtn").addEventListener("click", toggleVoiceRecording);
        if ($("sendVoiceBtn")) $("sendVoiceBtn").addEventListener("click", async () => { const res = await sendPrivateMessage({ recipientId:pid, text:$("chatTextInput").value.trim(), voiceBlob:state.pendingVoiceBlob, replyTo:state.replyingToMessage||"" }); if (res.ok) { state.pendingVoiceBlob = null; state.pendingVoiceUrl = null; state.replyingToMessage = null; renderDashboard(); } else showToast(res.error); });
        $("inboxChatForm").addEventListener("submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:pid, text:$("chatTextInput").value.trim(), replyTo:state.replyingToMessage||"" }); if (!res.ok) showToast(res.error); else { state.replyingToMessage = null; renderDashboard(); } });
        $("chatPhotoInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading photo..."); const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:await compressImageBlob(f), mediaType:"photo", viewMode:state.chatMediaMode }); if (!res.ok) showToast(res.error); else renderDashboard(); });
        $("chatVideoInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading video..."); const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:f, mediaType:"video", viewMode:state.chatMediaMode }); if (!res.ok) showToast(res.error); else renderDashboard(); });
      }
    }

    const pend = state.photoRequests.filter(r => r.owner_id === uid && r.status === "pending");
    $("photoRequestsContainer").innerHTML = !pend.length ? "" : `<div class="settings-card"><h3>Pending Requests (${pend.length})</h3>${pend.map(r => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(r.requester_id)?.name||"Member")}</strong> requested ${r.req_type}</div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-vp="${r.requester_id}">View Profile</button><button type="button" class="btn-primary" data-ap="${r.id}" data-rq="${r.requester_id}" data-rt="${r.req_type}">Approve</button><button type="button" class="btn-ghost" data-dc="${r.id}">Decline</button></div></div>`).join("")}</div>`;
    $("photoRequestsContainer").querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp")) || { id:b.getAttribute("data-vp"), name:"Member" })));
    $("photoRequestsContainer").querySelectorAll("[data-ap]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"approved" }).eq("id", b.getAttribute("data-ap")); await addNotification(b.getAttribute("data-rq"), { type:"photo_ok", category:"reqs", text:`${state.user.name} approved your ${b.getAttribute("data-rt")} request!`, targetTab:"media" }); await loadPrivateUserData(); renderDashboard(); showToast("Approved."); }));
    $("photoRequestsContainer").querySelectorAll("[data-dc]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"declined" }).eq("id", b.getAttribute("data-dc")); await loadPrivateUserData(); renderDashboard(); showToast("Declined."); }));
    $("notificationsList").innerHTML = !state.notifications.length ? `<div class="section-empty-box"><p>No alerts.</p></div>` : "";
    state.notifications.forEach(n => { const r = document.createElement("div"); r.className = `dash-item${n.unread?" is-unread":""}`; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(n.text)}</div><div class="dash-item-meta">${formatRelativeTime(n.created_at)}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-op>Open</button><button type="button" class="btn-ghost" data-dn>&times;</button></div>`; r.querySelector("[data-op]").addEventListener("click", () => { markNotifReadInMemoryAndDb(n); if (n.target_tab==="wave") { state.meetTab="wave"; navigateTo("meet"); return; } if (n.ref_id && n.target_tab==="inbox") { state.activeThreadId = n.ref_id; state.mobileChatOpen = true; } switchDashTab(n.target_tab||"inbox"); renderDashboard(); }); r.querySelector("[data-dn]").addEventListener("click", async () => { state.notifications = state.notifications.filter(x => x.id !== n.id); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); await sb.from("notifications").delete().eq("id", n.id); }); $("notificationsList").appendChild(r); });

    const myI = state.introductions.filter(i => i.user_id === uid); $("myIntrosTabCount").textContent = myI.length;
    $("myIntrosList").innerHTML = !myI.length ? `<div class="section-empty-box"><p>No intro yet.</p></div>` : myI.map(m => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.text)}</div><div class="dash-item-meta">${m.paused?"Paused":"Live"}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-ed>Edit</button><button type="button" class="btn-secondary" data-ps="${m.id}" data-cur="${m.paused}">${m.paused?"Resume":"Pause"}</button><button type="button" class="btn-danger-soft" data-dl="${m.id}">Delete</button></div></div>`).join("");
    $("myIntrosList").querySelectorAll("[data-ed]").forEach(b => b.addEventListener("click", () => { state.meetTab="intros"; navigateTo("meet"); $("editExistingStoryBtn").click(); }));
    $("myIntrosList").querySelectorAll("[data-ps]").forEach(b => b.addEventListener("click", async () => { await sb.from("introductions").update({ paused:b.getAttribute("data-cur")!=="true" }).eq("id", b.getAttribute("data-ps")); await loadPublicData(); renderDashboard(); }));
    $("myIntrosList").querySelectorAll("[data-dl]").forEach(b => b.addEventListener("click", async () => { await sb.from("introductions").delete().eq("id", b.getAttribute("data-dl")); await loadPublicData(); renderDashboard(); }));

    $("likesFavsTabCount").textContent = state.likesReceived.length + state.myFavourites.size; $("likesCountInner").textContent = state.likesReceived.length; $("likesSentCountInner").textContent = state.myLikesSent.length; $("favsCountInner").textContent = state.myFavourites.size;
    $("likesReceivedList").innerHTML = !state.likesReceived.length ? `<div class="section-empty-box"><p>No likes received.</p></div>` : state.likesReceived.map(l => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(l.liker_id)?.name||"Member")}</strong></div><button type="button" class="btn-secondary" data-vp="${l.liker_id}">View</button></div>`).join("");
    $("likesReceivedList").querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp"))||{id:b.getAttribute("data-vp"),name:"Member"})));
    $("likesSentList").innerHTML = !state.myLikesSent.length ? `<div class="section-empty-box"><p>None yet.</p></div>` : state.myLikesSent.map(id => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(id)?.name||"Member")}</strong></div><button type="button" class="btn-secondary" data-vp="${id}">View</button></div>`).join("");
    $("likesSentList").querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp"))||{id:b.getAttribute("data-vp"),name:"Member"})));
    $("favouritesList").innerHTML = !state.myFavourites.size ? `<div class="section-empty-box"><p>None saved.</p></div>` : [...state.myFavourites].map(id => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(id)?.name||"Member")}</strong></div><button type="button" class="btn-secondary" data-vp="${id}">View</button></div>`).join("");
    $("favouritesList").querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp"))||{id:b.getAttribute("data-vp"),name:"Member"})));
    $("likesReceivedList").hidden = state.lfSubTab !== "likes"; $("likesSentList").hidden = state.lfSubTab !== "sent"; $("favouritesList").hidden = state.lfSubTab !== "favs";

    const gal = state.user.gallery_paths || ["","",""]; $("mediaTabCount").textContent = (state.user.profile_photo_path?1:0) + gal.filter(Boolean).length;
    $("galleryProfilePreview").innerHTML = ownAv ? `<img src="${ownAv}"/>` : escapeHtml(state.user.name.slice(0,2).toUpperCase());
    $("removeProfPicBtn").hidden = !state.user.profile_photo_path; $("profPicVisibilitySelect").value = state.user.profile_pic_visibility || "request";
    $("galleryCountLabel").textContent = `${gal.filter(Boolean).length} / 3 uploaded`;
    const galUrls = await Promise.all([0,1,2].map(i => gal[i] ? getSignedPrivateUrl(gal[i]) : Promise.resolve("")));
    $("gallerySlotsContainer").innerHTML = "";
    [0,1,2].forEach(i => {
      const s = galUrls[i], c = document.createElement("div"); c.className = "vault-card";
      c.innerHTML = `<strong>Photo ${i+1}</strong>${s?`<img src="${s}" class="vault-thumb"/>`:`<div class="vault-thumb" style="display:grid;place-items:center;font-size:.76rem;">Empty</div>`}<label class="btn-secondary" style="text-align:center;cursor:pointer;">Upload<input type="file" accept="image/*" data-gs="${i}" hidden/></label>${s?`<button type="button" class="btn-danger-soft" data-gd="${i}">Remove</button>`:""}`;
      c.querySelector(`[data-gs="${i}"]`).addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading..."); const path = await uploadToBucket("nia-private", `${uid}/gal_${i}_${Date.now()}.jpg`, await compressImageBlob(f)); const nx = [...gal]; nx[i] = path; await sb.from("profiles").update({ gallery_paths:nx }).eq("id", uid); await loadPrivateUserData(); renderDashboard(); showToast("Photo uploaded!"); });
      if (c.querySelector(`[data-gd="${i}"]`)) c.querySelector(`[data-gd="${i}"]`).addEventListener("click", async () => { const nx = [...gal]; nx[i] = ""; await sb.from("profiles").update({ gallery_paths:nx }).eq("id", uid); await loadPrivateUserData(); renderDashboard(); });
      $("gallerySlotsContainer").appendChild(c);
    });
    $("myPrivateVideoBox").innerHTML = state.user.private_video_path ? `<button type="button" class="btn-secondary" id="playMyVidBtn">Preview My Video</button> <button type="button" class="btn-danger-soft" id="rmMyVidBtn">Remove</button>` : `<label class="btn-secondary" style="display:inline-block;cursor:pointer;">Upload Private Video<input type="file" id="myVidInput" accept="video/*" hidden/></label>`;
    if ($("myVidInput")) $("myVidInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading video..."); const p = await uploadToBucket("nia-private", `${uid}/vid_${Date.now()}.mp4`, f, f.type||"video/mp4"); await sb.from("profiles").update({ private_video_path:p }).eq("id", uid); await loadPrivateUserData(); renderDashboard(); showToast("Private video uploaded!"); });
    if ($("playMyVidBtn")) $("playMyVidBtn").addEventListener("click", async () => openLightbox(await getSignedPrivateUrl(state.user.private_video_path), "My Private Video", true, false));
    if ($("rmMyVidBtn")) $("rmMyVidBtn").addEventListener("click", async () => { await sb.from("profiles").update({ private_video_path:"" }).eq("id", uid); await loadPrivateUserData(); renderDashboard(); });

    const ap = state.photoRequests.filter(r => r.owner_id===uid && r.status==="approved"), swm = state.photoRequests.filter(r => r.requester_id===uid && r.status==="approved");
    $("revokeAllPhotosBtn").hidden = !ap.length; $("approvedViewersList").innerHTML = !ap.length ? `<p class="field-hint">None approved.</p>` : ap.map(r => `<div class="dash-item"><span>${escapeHtml(getMember(r.requester_id)?.name||"Member")} · ${r.req_type}</span><button type="button" class="btn-danger-soft" data-rv="${r.id}">Revoke</button></div>`).join("");
    $("approvedViewersList").querySelectorAll("[data-rv]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").delete().eq("id", b.getAttribute("data-rv")); await loadPrivateUserData(); renderDashboard(); }));
    $("sharedWithMeList").innerHTML = !swm.length ? `<p class="field-hint">No approved media shared with you yet.</p>` : swm.map(r => `<div class="dash-item"><span><strong>${escapeHtml(getMember(r.owner_id)?.name||"Member")}</strong> · ${r.req_type}</span><button type="button" class="btn-primary" data-sw="${r.owner_id}" data-st="${r.req_type}">Open</button></div>`).join("");
    $("sharedWithMeList").querySelectorAll("[data-sw]").forEach(b => b.addEventListener("click", async () => { const oid = b.getAttribute("data-sw"), rt = b.getAttribute("data-st"), { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", oid).single(); const p = rt==="profile"?fp?.profile_photo_path:rt==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!p) showToast("Not uploaded yet."); else openLightbox(await getSignedPrivateUrl(p), rt, rt==="video", rt!=="video"); }));

    const ha = state.user.hidden_areas || []; $("hiddenAreasChips").innerHTML = !ha.length ? `<span class="field-hint">Not hiding in any area.</span>` : ha.map(a => `<span class="area-chip">${escapeHtml(a)} <button type="button" data-rh="${escapeHtml(a)}">&times;</button></span>`).join("");
    $("hiddenAreasChips").querySelectorAll("[data-rh]").forEach(b => b.addEventListener("click", async () => { const nx = ha.filter(x => x !== b.getAttribute("data-rh")); await sb.from("profiles").update({ hidden_areas:nx }).eq("id", uid); await loadPrivateUserData(); renderDashboard(); }));
    $("profName").value = state.user.name; $("profAge").value = state.user.age; $("profGender").value = state.user.gender; $("profArea").value = state.user.area || "";
    $("verificationStatusBox").innerHTML = state.user.verification_status === "verified" ? `<span class="verified-pill">&#10003; Verified Member</span>` : `<span class="unverified-pill">${escapeHtml(state.user.verification_status)}</span>`;
    $("toggleAllowWaves").checked = state.user.allow_waves !== false; $("togglePauseAllDiscovery").checked = Boolean(state.user.paused_all); $("toggleHideNearby").checked = Boolean(state.user.hide_from_nearby); $("toggleAllowNearby").checked = state.user.allow_nearby_discovery !== false;
    $("toggleShowOnline").checked = state.user.show_online_status !== false; $("toggleShowLastSeen").checked = state.user.show_last_seen !== false; $("toggleAdultMedia").checked = Boolean(state.user.adult_media_confirmed); $("whoCanInitiateSelect").value = state.user.who_can_initiate || "anyone";
    const np = state.user.notif_prefs || { msg:true, likes:true, reqs:true, calls:true, waves:true };
    $("prefNotifMsg").checked = np.msg !== false; $("prefNotifLikes").checked = np.likes !== false; $("prefNotifReqs").checked = np.reqs !== false; $("prefNotifCalls").checked = np.calls !== false; $("prefNotifWaves").checked = np.waves !== false;
    $("blockedMembersContainer").innerHTML = !state.myBlocks.size ? `<div class="field-hint">No blocked members.</div>` : [...state.myBlocks].map(b => `<div class="dash-item"><span>Blocked: ${escapeHtml(getMember(b)?.name||"Member")}</span><button type="button" class="btn-secondary" data-ub="${b}">Unblock</button></div>`).join("");
    $("blockedMembersContainer").querySelectorAll("[data-ub]").forEach(b => b.addEventListener("click", () => unblockMember(b.getAttribute("data-ub"))));
    $("techIssuesHistory").innerHTML = state.techIssues.map(t => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(t.issue_type)}</strong> · ${escapeHtml(t.status)}</div></div>`).join("");
  }

  $("profPicInput").addEventListener("change", async e => { const f = e.target.files[0]; if (!f || !state.user) return; showToast("Uploading photo..."); const bkt = state.user.profile_pic_visibility==="nearby"?"nia-public":"nia-private", p = await uploadToBucket(bkt, `${state.user.id}/avatar_${Date.now()}.jpg`, await compressImageBlob(f)); await sb.from("profiles").update({ profile_photo_path:p }).eq("id", state.user.id); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); showToast("Profile picture saved!"); });
  $("removeProfPicBtn").addEventListener("click", async () => { await sb.from("profiles").update({ profile_photo_path:"" }).eq("id", state.user.id); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); });
  $("profPicVisibilitySelect").addEventListener("change", async () => {
    if (!state.user) return; const newVis = $("profPicVisibilitySelect").value, oldVis = state.user.profile_pic_visibility || "request";
    let newPath = state.user.profile_photo_path || "";
    if (newPath && newVis !== oldVis) {
      try { showToast("Moving profile photo..."); const oldUrl = oldVis === "nearby" ? getPublicMediaUrl(newPath) : await getSignedPrivateUrl(newPath); const blob = await (await fetch(oldUrl)).blob(), targetBkt = newVis === "nearby" ? "nia-public" : "nia-private"; newPath = await uploadToBucket(targetBkt, `${state.user.id}/avatar_${Date.now()}.jpg`, blob, blob.type || "image/jpeg"); } catch {}
    }
    await sb.from("profiles").update({ profile_pic_visibility:newVis, profile_photo_path:newPath }).eq("id", state.user.id);
    await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); showToast(newVis==="nearby"?"Visible on People Near You!":"Set to Upon Request Only!");
  });
  $("revokeAllPhotosBtn").addEventListener("click", async () => { await sb.from("photo_requests").delete().eq("owner_id", state.user.id); await loadPrivateUserData(); renderDashboard(); });
  $("addHiddenAreaBtn").addEventListener("click", async () => { const v = $("hiddenAreasInput").value.trim(); if (!v || !state.user) return; const nx = [...new Set([...(state.user.hidden_areas||[]), v])]; await sb.from("profiles").update({ hidden_areas:nx }).eq("id", state.user.id); $("hiddenAreasInput").value = ""; await loadPrivateUserData(); renderDashboard(); showToast(`Hidden in ${v}.`); });
  $("detectProfileAreaBtn").addEventListener("click", () => navigator.geolocation?.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("profArea").value = rev.area || ""; await sb.rpc("upsert_my_location", { p_lat:pos.coords.latitude, p_lng:pos.coords.longitude }); showToast(`Detected: ${rev.area||"Nairobi"}. Tap Save.`); }));
  $("editProfileForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("profiles").update({ name:$("profName").value.trim(), age:parseInt($("profAge").value,10), gender:$("profGender").value, area:$("profArea").value.trim() }).eq("id", state.user.id); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderHeaderAuth(); renderDashboard(); showToast("Saved!"); });
  ["toggleAllowWaves","togglePauseAllDiscovery","toggleHideNearby","toggleAllowNearby","toggleShowOnline","toggleShowLastSeen","toggleAdultMedia","whoCanInitiateSelect"].forEach(id => $(id).addEventListener("change", async () => { await sb.from("profiles").update({ allow_waves:$("toggleAllowWaves").checked, paused_all:$("togglePauseAllDiscovery").checked, hide_from_nearby:$("toggleHideNearby").checked, allow_nearby_discovery:$("toggleAllowNearby").checked, show_online_status:$("toggleShowOnline").checked, show_last_seen:$("toggleShowLastSeen").checked, adult_media_confirmed:$("toggleAdultMedia").checked, who_can_initiate:$("whoCanInitiateSelect").value }).eq("id", state.user.id); await Promise.all([loadPrivateUserData(), loadPublicData()]); showToast("Saved."); }));
  ["prefNotifMsg","prefNotifLikes","prefNotifReqs","prefNotifCalls","prefNotifWaves"].forEach(id => $(id).addEventListener("change", async () => { if (!state.user) return; const np = { msg:$("prefNotifMsg").checked, likes:$("prefNotifLikes").checked, reqs:$("prefNotifReqs").checked, calls:$("prefNotifCalls").checked, waves:$("prefNotifWaves").checked }; await sb.from("profiles").update({ notif_prefs:np }).eq("id", state.user.id); state.user.notif_prefs = np; showToast("Alert preferences saved."); }));
  $("changePwForm").addEventListener("submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("newPwInput").value }); if (error) showToast(error.message); else { e.target.reset(); showToast("Password updated!"); } });
  $("techIssueForm").addEventListener("submit", async e => { e.preventDefault(); await sb.from("tech_issues").insert({ reporter_id:state.user.id, issue_type:$("techIssueType").value, description:$("techIssueDesc").value.trim() }); $("techIssueDesc").value = ""; await loadPrivateUserData(); renderDashboard(); showToast("Submitted."); });
  $("takeBreakBtn").addEventListener("click", () => openConfirmModal("Take a Break?", "Hides you until you resume.", async () => { await sb.from("profiles").update({ on_break:true, is_online:false }).eq("id", state.user.id); await sb.from("introductions").update({ paused:true }).eq("user_id", state.user.id); performSignOut(); }));
  $("deleteAccountBtn").addEventListener("click", () => openConfirmModal("Delete Account?", "Hides profile & submits deletion request.", async () => { await sb.from("deletion_requests").insert({ user_id:state.user.id, email:state.user.email, reason:$("deleteReasonSelect").value }); await sb.from("profiles").update({ is_suspended:true, paused_all:true }).eq("id", state.user.id); performSignOut(); }));
  $("markAllNotifsReadBtn").addEventListener("click", async () => { state.notifications.forEach(n => { n.unread = false; }); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); await sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id); });
  $("clearReadNotifsBtn").addEventListener("click", async () => { state.notifications = state.notifications.filter(n => n.unread); renderDashboard(); await sb.from("notifications").delete().eq("user_id", state.user.id).eq("unread", false); });

  /* ADMIN QUEUE */
  $("adminBackDashBtn").addEventListener("click", () => navigateTo("dashboard")); $("adminSignOutBtn").addEventListener("click", performSignOut);
  document.querySelectorAll("[data-adm-tab]").forEach(b => b.addEventListener("click", () => { state.adminTab = b.getAttribute("data-adm-tab"); document.querySelectorAll("[data-adm-tab]").forEach(x => x.classList.toggle("is-active", x === b)); ["verif","reports","tech","contact"].forEach(k => $(`adm${k[0].toUpperCase()+k.slice(1)}List`).hidden = k !== state.adminTab); }));
  async function loadAndRenderAdmin() {
    if (!state.user?.is_admin) return;
    const [{ data: verifs }, { data: reps }, { data: techs }, { data: contacts }] = await Promise.all([
      sb.from("profiles").select("*").eq("verification_status","pending"), sb.from("moderation_reports").select("*").order("created_at",{ ascending:false }),
      sb.from("tech_issues").select("*").order("created_at",{ ascending:false }), sb.from("contact_messages").select("*").order("created_at",{ ascending:false })
    ]);
    $("admVerifCnt").textContent = (verifs||[]).length; $("admRepCnt").textContent = (reps||[]).length; $("admTechCnt").textContent = (techs||[]).length; $("admContactCnt").textContent = (contacts||[]).length;
    const urls = await Promise.all((verifs||[]).map(v => v.verif_doc_path ? getSignedPrivateUrl(v.verif_doc_path) : Promise.resolve("")));
    $("admVerifList").innerHTML = !(verifs||[]).length ? `<div class="section-empty-box"><p>No pending verifications.</p></div>` : "";
    (verifs||[]).forEach((v, idx) => { const isVid = String(v.verif_doc_path||"").endsWith(".webm"), c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(v.name)}, ${v.age} · ${escapeHtml(v.verif_phone)}</strong>${urls[idx]?(isVid?`<video src="${urls[idx]}" controls style="width:160px;height:140px;border-radius:10px;margin-top:6px;display:block;background:#000;"></video>`:`<img src="${urls[idx]}" style="width:110px;height:110px;object-fit:cover;border-radius:10px;margin-top:6px;display:block;"/>`):""}</div><div class="dash-item-actions"><button type="button" class="btn-primary" data-ap>Approve</button><button type="button" class="btn-danger-soft" data-rj>Reject</button></div>`; c.querySelector("[data-ap]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:true }); loadAndRenderAdmin(); showToast("Approved!"); }); c.querySelector("[data-rj]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:false }); loadAndRenderAdmin(); showToast("Rejected."); }); $("admVerifList").appendChild(c); });

    $("admReportsList").innerHTML = !(reps||[]).length ? `<div class="section-empty-box"><p>No reports.</p></div>` : "";
    (reps||[]).forEach(r => { const c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(r.ref)} · ${escapeHtml(r.reason)}</strong><div class="dash-item-meta">${escapeHtml(r.display_label)} (${escapeHtml(r.target_type)}) — ${escapeHtml(r.explanation||"")}</div></div><div class="dash-item-actions"><span class="cat-pill">${escapeHtml(r.status)}</span><button type="button" class="btn-secondary" data-ds>Dismiss</button><button type="button" class="btn-danger-soft" data-dc>Delete Post</button><button type="button" class="btn-danger-soft" data-sp>Suspend User</button></div>`; c.querySelector("[data-ds]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"dismiss" }); loadAndRenderAdmin(); }); c.querySelector("[data-dc]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"delete_content" }); loadAndRenderAdmin(); showToast("Content deleted."); }); c.querySelector("[data-sp]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"suspend" }); loadAndRenderAdmin(); showToast("Member suspended."); }); $("admReportsList").appendChild(c); });

    $("admTechList").innerHTML = !(techs||[]).length ? `<div class="section-empty-box"><p>No tech issues.</p></div>` : "";
    (techs||[]).forEach(t => { const c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(t.issue_type)}</strong><div class="dash-item-meta">${escapeHtml(t.description||"")}</div></div><div class="dash-item-actions"><span class="cat-pill">${escapeHtml(t.status)}</span><button type="button" class="btn-primary" data-rs>Resolve</button></div>`; c.querySelector("[data-rs]").addEventListener("click", async () => { await sb.from("tech_issues").update({ status:"resolved" }).eq("id", t.id); loadAndRenderAdmin(); }); $("admTechList").appendChild(c); });

    $("admContactList").innerHTML = !(contacts||[]).length ? `<div class="section-empty-box"><p>No contact messages.</p></div>` : (contacts||[]).map(c => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(c.name)} (${escapeHtml(c.email)})</strong><div class="dash-item-meta">${escapeHtml(c.message)}</div></div></div>`).join("");
  }

  async function initApp() {
    populateLocationsUI();
    hydratePublicFromCache();
    const initial = location.hash==="#mingle"?"mingle":["intros","nearby","wave"].includes(location.hash.slice(1))?"meet":"home";
    if (location.hash.startsWith("#mingle=")) { state.activeMingleId = location.hash.replace("#mingle=",""); navigateTo("mingle", null, true); }
    else navigateTo(initial, null, true);

    sb.auth.onAuthStateChange(e => { if (e === "PASSWORD_RECOVERY") $("recoverySetPwModal").classList.add("is-open"); });
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      await hydrateSignedInUser(session.user);
      if (location.hash === "#dashboard") { state.dashMobileMenu = true; navigateTo("dashboard", null, true); }
      else if (location.hash === "#admin" && state.user?.is_admin) navigateTo("admin", null, true);
    } else {
      await loadPublicData();
      state.onRefreshUI();
    }
  }
  initApp();
})();

 
