
(function () {
  const C = window.NiaCore;
  const { sb, G, $, escapeHtml, avatarBg, showToast, formatRelativeTime, formatLastSeen, shareSiteOrLink, getDraft, setDraft, getPublicMediaUrl, getSignedPrivateUrl, compressImageBlob, uploadToBucket, MOOD_TEMPLATES, state, getMember, isMemberVerified, getVerificationBadgeHtml, isUserGenuinelyOnline, getMyExistingIntro, isHiddenFromViewer, handleInstallAppClick, checkLowTokensWarning, hydratePublicFromCache, loadPublicData, loadMingleData, loadNearbyMembersRpc, loadPrivateUserData, openConfirmModal, openLightbox, requireAdultConsent, openReportModal, openMpesaTopUpModal, openLiveSelfieModal, openSignInModal, openRegisterModal, closeAllModals, hydrateSignedInUser, performSignOut, addNotification, isBlockedBetween, blockMember, unblockMember, canInitiateWith, deleteMessageForMe, deleteMessageForEveryone, sendPrivateMessage, toggleVoiceRecording, initiatePrivateCall } = C;

  const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);
  const upProf = patch => sb.from("profiles").update(patch).eq("id", state.user.id);
  const matchesAge = (a, r) => r === "any" ? true : r === "18-24" ? (a>=18&&a<=24) : r === "25-29" ? (a>=25&&a<=29) : r === "30-35" ? (a>=30&&a<=35) : a>=36;
  const renderMeetingDetails = (loc, dt) => { const l = (loc||"").trim(), d = (dt||"").trim(); return (!l && !d) ? "" : `<div class="meeting-details-box">${l?`<span><strong>Location:</strong> ${escapeHtml(l)}</span>`:""}${d?`<span><strong>Time:</strong> ${escapeHtml(d)}</span>`:""}</div>`; };
  const hasMessagedMember = pid => (!state.user || !pid) ? null : ((state.messagesByThread[C.buildThreadId(state.user.id, pid)] || []).some(m => m.sender_id === state.user.id) ? C.buildThreadId(state.user.id, pid) : null);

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
    if (p.type === "open_mingle") return navigateTo("mingle");
    if (p.type === "open_wave") { state.meetTab = "wave"; return navigateTo("meet"); }
    if (p.type === "open_nearby" || p.type === "open_nearby_profile") { state.meetTab = "nearby"; await navigateTo("meet"); if (p.memberId) { const t = getMember(p.memberId) || state.nearbyMembers.find(x => x.id === p.memberId); if (t) openMemberProfileModal(t); } return; }
    state.meetTab = "intros"; await navigateTo("meet");
    if (p.type === "like" && p.targetId) { await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:p.targetId }); await addNotification(p.targetId, { type:"like", category:"likes", refId:state.user.id, text:`❤️ ${state.user.name} liked you.`, targetTab:"likesfavs" }); await loadPrivateUserData(); state.highlightedId = p.targetId; renderSections(); showToast("Like saved!"); }
    else if (p.type === "favourite" && p.targetId) { await sb.from("favourites").upsert({ user_id:state.user.id, target_id:p.targetId }); await loadPrivateUserData(); state.highlightedId = p.targetId; renderSections(); showToast("Saved to Favourites!"); }
    else if (p.type === "reply" && p.targetId) { const m = getMember(p.targetId); if (m) openQuickReplyModal(m); }
    else if (p.type === "wave" && p.targetId) { const m = getMember(p.targetId); if (m) sendDirectWave(m); }
    else if (p.type === "publish_template") await publishIntroPayload(p.payload);
  };

  function getUnreadCounts() {
    const uid = state.user?.id; if (!uid) return { msgs:0, notifs:0, likes:0 };
    const msgs = state.conversations.reduce((a, c) => a + (state.messagesByThread[c.id]||[]).filter(m => m.recipient_id===uid && !m.read_at && !m.deleted_for_everyone).length, 0);
    return { msgs, notifs:state.notifications.filter(n => n.unread).length, likes:state.notifications.filter(n => n.unread && n.n_type==="like").length };
  }
  async function markThreadReadInMemoryAndDb(tid) {
    if (!state.user || !tid) return; const uid = state.user.id, nowIso = new Date().toISOString(); let ch = false;
    (state.messagesByThread[tid] || []).forEach(m => { if (m.recipient_id === uid && !m.read_at) { m.read_at = nowIso; ch = true; } });
    state.notifications.forEach(n => { if (n.unread && n.ref_id === tid && ["message","voice","media","photo_req","photo_ok","call"].includes(n.n_type)) { n.unread = false; ch = true; } });
    if (ch) { renderHeaderAuth(); updateBottomNavBadges(); await Promise.all([sb.from("messages").update({ read_at:nowIso }).eq("conversation_id", tid).eq("recipient_id", uid).is("read_at", null), sb.from("notifications").update({ unread:false }).eq("user_id", uid).eq("ref_id", tid).eq("unread", true)]); }
  }
  async function markNotifReadInMemoryAndDb(n) { if (!n || !n.unread) return; n.unread = false; renderHeaderAuth(); updateBottomNavBadges(); await sb.from("notifications").update({ unread:false }).eq("id", n.id); }

  /* APPROVE PHOTO/VIDEO REQUEST -> NOTIF + INBOX MESSAGE */
  async function approvePhotoRequest(reqId, requesterId, reqType) {
    await sb.from("photo_requests").update({ status:"approved" }).eq("id", reqId);
    const lbl = reqType === "profile" ? "Profile Picture" : (reqType === "video" ? "Private Video" : "Private Photos");
    await sendPrivateMessage({ recipientId:requesterId, text:`✅ Approved! You can now view my ${lbl}.`, isSystemRequest:true });
    const tid = C.buildThreadId(state.user.id, requesterId);
    await addNotification(requesterId, { type:"photo_ok", category:"reqs", refId:tid, text:`${state.user.name} approved your ${lbl} request! Open Inbox to view.`, targetTab:"inbox" });
    await loadPrivateUserData(); renderDashboard(); showToast(`Approved! Sent to ${getMember(requesterId)?.name || "member"}'s Inbox.`);
  }

  /* QUICK REPLY POPUP */
  function openQuickReplyModal(member) {
    const uid = member.user_id || member.id, acc = getMember(uid) || member;
    if (!state.user) { state.pendingAction = { type:"reply", targetId:uid }; return openSignInModal("Sign in to reply privately."); }
    state.quickReplyTarget = acc;
    $("quickReplyTitle").textContent = `Private Reply to ${acc.name}`;
    $("quickReplyHint").textContent = state.user.gender === "male" ? "Costs 2 Tokens per message sent (delivered privately to Inbox)." : (state.user.verification_status === "verified" ? "Free for verified women — delivered privately to Inbox." : "Complete Live Selfie Verification before messaging.");
    $("quickReplySubmitBtn").textContent = state.user.gender === "male" ? "Send (2 Tokens)" : "Send Private Message";
    $("quickReplyText").value = getDraft("reply:" + uid); $("quickReplyModal").classList.add("is-open"); setTimeout(() => $("quickReplyText").focus(), 80);
  }
  const closeQuickReply = () => { $("quickReplyModal").classList.remove("is-open"); state.quickReplyTarget = null; };
  on("closeQuickReplyModal", "click", closeQuickReply); on("cancelQuickReplyBtn", "click", closeQuickReply);
  on("quickReplyModal", "click", e => { if (e.target === $("quickReplyModal")) closeQuickReply(); });
  on("quickReplyText", "input", () => { if (state.quickReplyTarget) setDraft("reply:" + (state.quickReplyTarget.user_id || state.quickReplyTarget.id), $("quickReplyText").value); });
  on("quickReplyForm", "submit", async e => {
    e.preventDefault(); if (!state.quickReplyTarget) return;
    const uid = state.quickReplyTarget.user_id || state.quickReplyTarget.id, nm = state.quickReplyTarget.name;
    const res = await sendPrivateMessage({ recipientId:uid, text:$("quickReplyText").value.trim() });
    if (!res.ok) return showToast(res.error);
    closeQuickReply(); renderSections(); if (state.meetTab === "nearby") renderNearbyResults(); showToast(`Private message delivered to ${nm}'s Inbox!`);
  });

  function renderInfoPage(slug) {
    const map = {
      about: `<span class="section-tag">About Nia Connect</span><h1>Today Could Be Anything.</h1><p class="info-lead">Nia Connect lets adults 18+ across Nairobi hook up, hang out, or fall in love privately—without forced public face photos.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`,
      how: `<span class="section-tag">How It Works</span><h1>Token &amp; Safety Rules</h1><p class="info-lead">Browse Introductions &amp; Mingle freely. Log in to view People Near You, wave, or reply privately. Verified Women chat free (+5 Paid Tokens); Men use 2 Tokens/message, 3/photo, and 5/video.</p><button type="button" class="btn-primary" id="infoGoMeet">Get Started &rarr;</button>`,
      terms: `<span class="section-tag">Terms &amp; Conditions</span><h1>Terms of Use</h1><p class="info-lead">Strictly 18+. Commercial solicitation, harassment, scams, and illegal activity are strictly prohibited.</p><button type="button" class="btn-primary" id="infoGoMeet">Agree &amp; Continue</button>`,
      safety: `<span class="section-tag">Privacy Policy</span><h1>Privacy &amp; Safety</h1><p class="info-lead">Exact coordinates stay private. Public walls block phone numbers, handles, links, and solicitation keywords. View-Once photos/videos/voice notes expire after viewing; videos block downloading.</p><button type="button" class="btn-primary" id="infoGoMeet">Return to Meet &amp; Date</button>`,
      contact: `<span class="section-tag">Contact Us</span><h1>Reach Nia Connect</h1><form class="modal-form" id="contactUsForm"><div class="two-col"><div class="field-group"><label class="field-label" for="cName">Name</label><input id="cName" class="text-input" required/></div><div class="field-group"><label class="field-label" for="cEmail">Email</label><input id="cEmail" type="email" class="text-input" required/></div></div><div class="field-group"><label class="field-label" for="cMsg">Message</label><textarea id="cMsg" class="textarea-input" rows="4" required></textarea></div><div><button type="submit" class="btn-primary">Send Message</button></div></form>`
    };
    $("infoPageContent").innerHTML = map[slug] || map.about;
    on("infoGoMeet", "click", () => navigateTo("meet"));
    on("contactUsForm", "submit", async e => { e.preventDefault(); await sb.from("contact_messages").insert({ name:$("cName").value.trim(), email:$("cEmail").value.trim(), message:$("cMsg").value.trim() }); e.target.reset(); showToast("Message sent."); });
  }

  function syncDefaultCounties() { ["mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty","introCountyFilter","mingleFilterCounty"].forEach(id => { if ($(id)) $(id).value = "Nairobi"; }); }
  function pushAppHistory(replace = false) { let hash = `#${state.currentPage}`; if (state.currentPage === "meet") hash = `#${state.meetTab}`; else if (state.currentPage === "mingle") hash = state.activeMingleId ? `#mingle=${state.activeMingleId}` : "#mingle"; try { if (replace) history.replaceState({ page:state.currentPage }, "", hash); else if (location.hash !== hash) history.pushState({ page:state.currentPage }, "", hash); } catch {} }
  window.addEventListener("popstate", () => { if (document.querySelector(".modal-backdrop.is-open")) return closeAllModals(); const h = location.hash || "#home"; if (h.startsWith("#mingle=")) { state.activeMingleId = h.replace("#mingle=",""); navigateTo("mingle", null, true); } else if (h === "#mingle") { state.activeMingleId = null; navigateTo("mingle", null, true); } else if (["#intros","#nearby","#wave"].includes(h)) { state.meetTab = h.slice(1); navigateTo("meet", null, true); } else if (h === "#dashboard" && state.user) { state.mobileChatOpen = false; navigateTo("dashboard", null, true); } else if (h === "#admin" && state.user?.is_admin) navigateTo("admin", null, true); else navigateTo("home", null, true); });

  function updateBottomNavBadges() {
    $("mobileBottomNav").hidden = !["meet","mingle","dashboard"].includes(state.currentPage);
    const { msgs, likes } = getUnreadCounts();
    $("bottomInboxBadge").hidden = !msgs; $("bottomInboxBadge").textContent = msgs; $("bottomLikesBadge").hidden = !likes; $("bottomLikesBadge").textContent = likes;
    document.querySelectorAll("[data-bottom-nav]").forEach(b => { const k = b.getAttribute("data-bottom-nav"); b.classList.toggle("is-active", (k==="discover"&&state.currentPage==="meet")||(k==="inbox"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="inbox")||(k==="likes"&&state.currentPage==="dashboard"&&!state.dashMobileMenu&&state.activeDashTab==="likesfavs")||(k==="profile"&&state.currentPage==="dashboard"&&state.dashMobileMenu)); });
  }
  document.querySelectorAll("[data-bottom-nav]").forEach(b => b.addEventListener("click", async () => {
    const k = b.getAttribute("data-bottom-nav"); if (k === "discover") return navigateTo("meet");
    if (!state.user) { state.pendingAction = { type:"open_dashboard" }; return openSignInModal("Sign in to continue."); }
    if (k === "inbox") { state.activeDashTab = "inbox"; state.dashMobileMenu = false; state.mobileChatOpen = false; navigateTo("dashboard"); }
    else if (k === "likes") { state.activeDashTab = "likesfavs"; state.dashMobileMenu = false; state.notifications.forEach(n => { if (n.n_type==="like") n.unread=false; }); await sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id).eq("n_type", "like"); navigateTo("dashboard"); }
    else { state.dashMobileMenu = true; navigateTo("dashboard"); }
  }));

  async function navigateTo(page, slug = null, fromHistory = false) {
    if (page === "dashboard" && !state.user) { state.pendingAction = { type:"open_dashboard" }; return openSignInModal("Sign in to open Profile."); }
    if (page === "admin" && !state.user?.is_admin) return showToast("Admin only.");
    if (page === "info" && state.currentPage !== "info") state.lastPageBeforeInfo = state.currentPage || "home";
    state.currentPage = page;
    ["Home","Info","Meet","Mingle","Dashboard","Admin"].forEach(v => $(`view${v}`).hidden = page !== v.toLowerCase());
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
  on("infoBackBtn", "click", () => navigateTo(state.lastPageBeforeInfo || "home"));
  document.addEventListener("click", e => { if (!e.target.closest(".app-menu-wrap")) document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); });
  on("heroVibeJumpBtn", "click", () => navigateTo("meet"));
  on("homeShareBtn", "click", () => shareSiteOrLink("Nia Connect", "Today Could Be Anything. Join Nia Connect (18+).", location.href.split("#")[0]));
  on("homeHeroImg", "error", function () { this.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400'%3E%3Crect width='600' height='400' fill='%237b1d5a'/%3E%3C/svg%3E"; });
  on("closeInstallBannerBtn", "click", () => { $("dashInstallBanner").hidden = true; });
  on("dashInstallAppBtn", "click", handleInstallAppClick);

  function renderAppHeaderNav(el, mode) {
    if (!el) return; const { notifs } = getUnreadCounts(), li = Boolean(state.user);
    el.innerHTML = `${mode!=="home"?`<button type="button" class="nav-chip-btn" data-gh>Home</button>`:""}<button type="button" class="header-mingle-pill${mode==="mingle"?" is-active":""}" data-gmg>Mingle</button>${li?`<button type="button" class="token-wallet-pill" data-wt>&#128172;${state.user.free_text_tokens||0}&middot;&#129689;${state.user.paid_tokens||0} <span class="topup-plus">+</span></button><button type="button" class="header-bell-btn" data-gn>&#128276;${notifs>0?`<span class="header-bell-badge">${notifs}</span>`:""}</button><button type="button" class="header-user-chip" data-gd>${escapeHtml(state.user.name)}</button>`:`<button type="button" class="auth-link-btn" data-si>Sign In</button><button type="button" class="auth-join-btn" data-jn>Join</button>`}<div class="app-menu-wrap" style="position:relative;"><button type="button" class="menu-toggle" data-mt>&#9776;</button><nav class="nav-drawer app-drawer" data-dr><ul class="nav-list"><li><a href="#home" class="nav-link" data-gh2>Home</a></li><li><a href="#meet" class="nav-link" data-gmeet>Meet &amp; Date</a></li><li><a href="#mingle" class="nav-link" data-gmg2>Mingle &amp; Discuss</a></li><li class="nav-divider"></li><li><a href="#about" class="nav-link" data-ip="about">About Us</a></li><li><a href="#how" class="nav-link" data-ip="how">How It Works</a></li><li><a href="#terms" class="nav-link" data-ip="terms">Terms</a></li><li><a href="#safety" class="nav-link" data-ip="safety">Privacy Policy</a></li><li><a href="#contact" class="nav-link" data-ip="contact">Contact Us</a></li><li><button type="button" class="nav-link" data-inst style="color:var(--plum-main);">&#128242; Install App</button></li>${li&&state.user.is_admin?`<li><button type="button" class="nav-link" data-adm style="color:#8c5a00;">&#128737; Admin Queue</button></li>`:""}${li?`<li class="nav-divider"></li><li><button type="button" class="nav-link" data-so style="color:#a93226;">Sign Out</button></li>`:""}</ul></nav></div>`;
    const mt = el.querySelector("[data-mt]"), dr = el.querySelector("[data-dr]");
    mt.addEventListener("click", e => { e.stopPropagation(); const w = dr.classList.contains("is-open"); document.querySelectorAll(".app-drawer").forEach(d => d.classList.remove("is-open")); if (!w) dr.classList.add("is-open"); });
    el.querySelectorAll("[data-gh],[data-gh2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); navigateTo("home"); }));
    el.querySelectorAll("[data-gmg],[data-gmg2]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); state.activeMingleId = null; navigateTo("mingle"); }));
    el.querySelector("[data-gmeet]")?.addEventListener("click", e => { e.preventDefault(); navigateTo("meet"); });
    el.querySelectorAll("[data-ip]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); navigateTo("info", a.getAttribute("data-ip")); }));
    el.querySelector("[data-inst]").addEventListener("click", handleInstallAppClick);
    el.querySelector("[data-adm]")?.addEventListener("click", () => navigateTo("admin"));
    if (li) { el.querySelector("[data-wt]").addEventListener("click", openMpesaTopUpModal); el.querySelector("[data-gn]").addEventListener("click", () => { state.activeDashTab="notifications"; state.dashMobileMenu=false; navigateTo("dashboard"); }); el.querySelector("[data-gd]").addEventListener("click", () => { state.dashMobileMenu=true; state.mobileChatOpen=false; navigateTo("dashboard"); }); el.querySelector("[data-so]").addEventListener("click", performSignOut); }
    else { el.querySelector("[data-si]").addEventListener("click", () => { state.pendingAction=null; openSignInModal("Sign in to Nia Connect."); }); el.querySelector("[data-jn]").addEventListener("click", () => { state.pendingAction=null; openRegisterModal("Create an account (18+ only)."); }); }
  }
  const renderHeaderAuth = () => ["Home","Meet","Mingle","Dash"].forEach(k => renderAppHeaderNav($(`authNav${k}`), k.toLowerCase()));

  function populateLocationsUI() {
    ["introCountyFilter","mingleFilterCounty","mingleNewCounty","waveCountySelect","nearManualCounty","regCounty","profCounty"].forEach(id => { if ($(id)) $(id).innerHTML = `<option value="Nairobi" selected>Nairobi County</option>`; });
    const html = G.getAreasForCounty("Nairobi").map(a => `<option value="${escapeHtml(a)}"></option>`).join("");
    ["introAreaSuggestions","nearManualAreaSuggestions","waveAreaSuggestions","regAreaSuggestions","profAreaSuggestions"].forEach(id => { if ($(id)) $(id).innerHTML = html; });
    if ($("meetingDateTimeInput")) $("meetingDateTimeInput").min = C.localNowIso();
    syncDefaultCounties();
  }

  /* MEET TABS + COMPOSER */
  async function switchMeetTab(t, f = false) {
    state.meetTab = t; document.querySelectorAll("[data-meet-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-meet-tab") === t));
    $("meetTabIntros").hidden = t !== "intros"; $("meetTabNearby").hidden = t !== "nearby"; $("meetTabWave").hidden = t !== "wave";
    if (t === "nearby") { renderNearbyResults(); if (state.user) { await loadNearbyMembersRpc(); if (state.meetTab==="nearby") renderNearbyResults(); } }
    if (t === "wave") renderWaveSection();
    if (!f && state.currentPage === "meet") pushAppHistory();
  }
  document.querySelectorAll("[data-meet-tab]").forEach(b => b.addEventListener("click", () => switchMeetTab(b.getAttribute("data-meet-tab"))));
  on("nearGateSignInBtn", "click", () => { state.pendingAction = { type:"open_nearby" }; openSignInModal("Sign in to unlock People Near You."); });
  on("nearGateJoinBtn", "click", () => { state.pendingAction = { type:"open_nearby" }; openRegisterModal("Create a free account to see People Near You."); });

  on("toggleMoodComposerBtn", "click", () => { state.composerOpen = !state.composerOpen; if (state.composerOpen) { state.introOpenedAt = Date.now(); const a = Math.floor(Math.random()*5)+2, b = Math.floor(Math.random()*5)+2; state.introMathAns = a+b; $("introMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; } renderMoodArea(); });
  on("boostMyIntroBtn", "click", async () => { const { data, error } = await sb.rpc("boost_my_profile"); if (error || !data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); return showToast(data?.error || error?.message); } await Promise.all([loadPrivateUserData(), loadPublicData()]); renderHeaderAuth(); renderSections(); checkLowTokensWarning(); showToast("Boosted for 24h!"); });
  on("cancelMoodSelectionBtn", "click", () => { state.selectedTemplateId = null; state.composerOpen = false; renderMoodArea(); });
  on("editSelectionBtn", "click", () => $("moodGrid").scrollIntoView({ behavior:"smooth" }));
  on("clearMeetingDateTimeBtn", "click", () => { $("meetingDateTimeInput").value = ""; $("clearMeetingDateTimeBtn").hidden = true; renderMoodArea(); });
  on("meetingLocationInput", "input", () => { state.meetingLocation = $("meetingLocationInput").value; if (state.selectedTemplateId) renderMoodArea(); });
  on("meetingDateTimeInput", "input", () => { state.meetingDateTime = $("meetingDateTimeInput").value; $("clearMeetingDateTimeBtn").hidden = !state.meetingDateTime; if (state.selectedTemplateId) renderMoodArea(); });
  on("editExistingStoryBtn", "click", () => { state.isEditingMyIntro = true; state.composerOpen = true; state.introOpenedAt = Date.now(); const a = Math.floor(Math.random()*5)+2, b = Math.floor(Math.random()*5)+2; state.introMathAns = a+b; $("introMathPrompt").textContent = `Quick check: ${a} + ${b} = ?`; const ex = getMyExistingIntro(); state.selectedTemplateId = ex.template_id || "custom"; if (state.selectedTemplateId==="custom") state.customMessage = ex.text; $("meetingLocationInput").value = ex.meeting_location||""; $("meetingDateTimeInput").value = ex.meeting_datetime||""; renderMoodArea(); });
  on("manageStoryInDashBtn", "click", () => { state.activeDashTab = "myintros"; state.dashMobileMenu = false; navigateTo("dashboard"); });
  on("cancelEditIntroBtn", "click", () => { state.isEditingMyIntro = false; state.composerOpen = false; renderMoodArea(); });
  on("customMessageInput", "input", () => { state.customMessage = $("customMessageInput").value; $("customCharCount").textContent = `${state.customMessage.length} / 600`; if (state.selectedTemplateId==="custom") $("previewPublicCard").innerHTML = `<p class="intro-text">${escapeHtml(state.customMessage||"...")}</p>${renderMeetingDetails($("meetingLocationInput").value, $("meetingDateTimeInput").value)}`; });

  function renderMoodArea() {
    const ex = getMyExistingIntro();
    if (state.user && ex && !state.isEditingMyIntro) { $("toggleMoodComposerBtn").hidden = true; $("cancelEditIntroBtn").hidden = true; $("myExistingStoryCard").hidden = false; $("moodComposerBody").hidden = true; $("myStoryPreviewText").textContent = ex.text; $("myStoryMeetingDetails").innerHTML = renderMeetingDetails(ex.meeting_location, ex.meeting_datetime); $("myStoryStatusPill").textContent = (ex.expires_at && Date.now() > new Date(ex.expires_at).getTime()) ? "Expired" : (ex.paused ? "Paused" : "Live"); return; }
    $("myExistingStoryCard").hidden = true; $("toggleMoodComposerBtn").hidden = state.isEditingMyIntro; $("toggleMoodComposerBtn").textContent = state.composerOpen ? "Close" : "+ Post Vibe"; $("cancelEditIntroBtn").hidden = !state.isEditingMyIntro; $("moodComposerBody").hidden = !(state.isEditingMyIntro || state.composerOpen);
    if (!$("moodComposerBody").hidden) { $("moodGrid").innerHTML = ""; MOOD_TEMPLATES.forEach(tpl => { const sel = state.selectedTemplateId === tpl.id, b = document.createElement("button"); b.type = "button"; b.className = `mood-card${tpl.isCustom?" mood-card--custom":""}${sel?" is-selected":""}`; b.innerHTML = `<div class="mood-card-top"><span class="mood-tag">${escapeHtml(tpl.tag)}</span><span class="mood-badge">${sel?"Selected":"Choose"}</span></div><div class="mood-card-text">${escapeHtml(tpl.text)}</div>`; b.addEventListener("click", () => { state.selectedTemplateId = tpl.id; renderMoodArea(); }); $("moodGrid").appendChild(b); }); $("moodFollowup").hidden = !state.selectedTemplateId; if (state.selectedTemplateId) { const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); $("customMessagePanel").hidden = !sel.isCustom; $("previewPublicCard").innerHTML = `<p class="intro-text">${escapeHtml(sel.isCustom?(state.customMessage||"..."):sel.text)}</p>${renderMeetingDetails($("meetingLocationInput").value, $("meetingDateTimeInput").value)}`; } }
  }
  async function publishIntroPayload(pl) {
    const dur = pl.duration || "keep", exp = dur==="keep"?null:new Date(Date.now() + (dur==="24h"?864e5:2592e5)).toISOString();
    const { error } = await sb.from("introductions").upsert({ user_id:state.user.id, text:pl.msg, template_id:pl.tplId, meeting_location:pl.loc, meeting_datetime:pl.dt, duration:dur, expires_at:exp, published_at:new Date().toISOString(), paused:false }, { onConflict:"user_id" });
    if (error) return showToast("Could not publish: " + error.message);
    state.isEditingMyIntro = false; state.composerOpen = false; state.selectedTemplateId = null; await loadPublicData(); renderMoodArea(); renderSections(); showToast("Published!");
  }
  on("publishIntroBtn", "click", async () => {
    if ($("introWebsiteUrl").value.trim() || Date.now() - state.introOpenedAt < 3000) return showToast("Please wait 3 seconds.");
    if (parseInt($("introMathAnswer").value, 10) !== state.introMathAns) return showToast("Solve the quick check.");
    const sel = MOOD_TEMPLATES.find(t => t.id === state.selectedTemplateId); if (!sel) return;
    const msg = sel.isCustom ? $("customMessageInput").value.trim() : sel.text;
    if (sel.isCustom && (msg.length < 15 || G.containsBlockedContactInfo(msg))) return showToast("Write 15+ chars with no phone numbers, handles, URLs, or solicitation keywords.");
    const pl = { tplId:sel.id, msg, loc:$("meetingLocationInput").value.trim(), dt:$("meetingDateTimeInput").value, duration:$("introDurationSelect").value };
    if (!state.user) { state.pendingAction = { type:"publish_template", payload:pl }; return openSignInModal("Sign in to publish."); }
    await publishIntroPayload(pl);
  });

  /* INTRODUCTIONS (OWN INTRO HIDDEN + POPUP REPLY) */
  const matchesUnified = i => { if (state.introOnlineOnly && !isUserGenuinelyOnline(i)) return false; const t = String(i.text||"").toLowerCase(); if (state.vibeChip==="no strings"&&!t.includes("no strings")&&!t.includes("hot night")) return false; if (state.vibeChip==="tonight"&&!t.includes("tonight")&&!t.includes("late")&&!t.includes("come over")) return false; const f = state.introFilter; if (!matchesAge(i.age, f.age)) return false; if (f.kw && ![i.text, i.name, i.area].join(" ").toLowerCase().includes(f.kw.toLowerCase())) return false; const q = f.area.trim().toLowerCase(); return q ? String(i.area||"").toLowerCase().includes(q) : true; };
  function renderIntroCard(item, distBadge = "") {
    const uid = item.user_id || item.id, acc = getMember(uid) || item, text = item.text || item.intro_text || "Available nearby.";
    const exp = state.expandedTextIds.has(uid), trunc = text.length > 140, disp = (exp || !trunc) ? text : text.slice(0,136) + "...";
    const liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), online = isUserGenuinelyOnline(acc), boosted = acc.boosted_until && new Date(acc.boosted_until) > new Date();
    const canWave = online && acc.allow_waves !== false && (!state.user || state.user.id !== uid), mTid = hasMessagedMember(uid);
    const card = document.createElement("article"); card.className = `intro-card${boosted?" is-boosted":""}${state.highlightedId===uid?" is-highlighted":""}`;
    card.innerHTML = `<div class="intro-row-top"><div class="intro-profile-zone" data-act="prof"><div class="intro-avatar-circle" style="background:${avatarBg(acc.name)};">${escapeHtml(String(acc.name||"NC").slice(0,2).toUpperCase())}${online?`<span class="avatar-online-dot"></span>`:""}</div><div style="min-width:0;flex:1;"><div class="intro-title-line"><button type="button" class="intro-author-btn">${escapeHtml(acc.name)}, ${acc.age}</button>${getVerificationBadgeHtml(uid)}${boosted?`<span class="boost-pill">&#9889; Boosted</span>`:""}</div><div class="intro-time-line${online?"":" is-offline"}">${online?"🟢 Online now":formatLastSeen(acc.last_seen_at)}</div><div class="intro-location-line">${escapeHtml(G.formatAuthorLocation(acc))} ${distBadge}</div>${mTid?`<button type="button" class="messaged-pill" data-act="go-msg">Messaged &#10003;</button>`:""}</div></div><button type="button" class="action-btn action-btn--reply" data-act="reply">Reply</button></div><p class="intro-text">${escapeHtml(disp)}</p>${trunc?`<button type="button" class="read-more-btn" data-act="rm">${exp?"Show Less":"View More"}</button>`:""}${renderMeetingDetails(item.meeting_location, item.meeting_datetime)}${item.published_at?`<div class="intro-posted-foot">Posted ${formatRelativeTime(item.published_at)}</div>`:""}<div class="intro-actions"><div class="actions-left"><button type="button" class="action-btn${liked?" is-liked":""}" data-act="like">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn" data-act="prof2">Profile &amp; Photos</button><button type="button" class="action-btn${faved?" is-faved":""}" data-act="fav">${faved?"&#9733; Saved":"&#9734; Save"}</button>${canWave?`<button type="button" class="action-btn" data-act="wave">&#128075; Wave</button>`:""}</div><button type="button" class="report-btn" data-act="rep">Report</button></div>`;
    card.querySelector('[data-act="prof"]').addEventListener("click", e => { if (!e.target.closest('[data-act="go-msg"]')) openMemberProfileModal(acc); });
    card.querySelector('[data-act="prof2"]').addEventListener("click", () => openMemberProfileModal(acc));
    card.querySelector('[data-act="go-msg"]')?.addEventListener("click", e => { e.stopPropagation(); state.activeThreadId=mTid; state.dashMobileMenu=false; state.mobileChatOpen=true; state.activeDashTab="inbox"; navigateTo("dashboard"); });
    card.querySelector('[data-act="rm"]')?.addEventListener("click", () => { exp?state.expandedTextIds.delete(uid):state.expandedTextIds.add(uid); renderSections(); renderNearbyResults(); });
    card.querySelector('[data-act="like"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"like", targetId:uid }; return openSignInModal("Sign in to like."); } if (state.myLikesSent.includes(uid)) await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", uid); else { await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:uid }); await addNotification(uid, { type:"like", category:"likes", refId:state.user.id, text:`❤️ ${state.user.name} liked you.`, targetTab:"likesfavs" }); } await loadPrivateUserData(); renderSections(); });
    card.querySelector('[data-act="fav"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"favourite", targetId:uid }; return openSignInModal("Sign in to save."); } state.myFavourites.has(uid) ? await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", uid) : await sb.from("favourites").upsert({ user_id:state.user.id, target_id:uid }); await loadPrivateUserData(); renderSections(); });
    card.querySelector('[data-act="wave"]')?.addEventListener("click", () => sendDirectWave(acc));
    card.querySelector('[data-act="reply"]').addEventListener("click", async () => { if (!state.user) { state.pendingAction = { type:"reply", targetId:uid }; return openSignInModal("Sign in to reply privately."); } const chk = await canInitiateWith(uid); if (!chk.ok) return showToast(chk.reason); const { count } = await sb.from("conversations").select("id", { count:"exact", head:true }).or(`user_a.eq.${uid},user_b.eq.${uid}`).eq("unlocked_by_male", false); if ((count || 0) >= 15) return showToast("Reached 15-reply pending cap."); openQuickReplyModal(acc); });
    card.querySelector('[data-act="rep"]').addEventListener("click", () => openReportModal("introduction", uid, acc.name));
    return card;
  }
  function renderSections() {
    const active = state.introductions.filter(i => (!state.user || i.user_id !== state.user.id) && !i.paused && !i.paused_all && !i.on_break && (!i.expires_at || Date.now() < new Date(i.expires_at).getTime()) && !state.myBlocks.has(i.user_id) && !isHiddenFromViewer(i));
    $("introOnlineOnlyBtn").classList.toggle("is-active", state.introOnlineOnly);
    document.querySelectorAll("[data-vibe-chip]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-vibe-chip") === state.vibeChip));
    document.querySelectorAll("[data-guest-gender]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-guest-gender") === state.guestGender));
    const hasFilter = Boolean(state.introFilter.kw || state.introFilter.age !== "any" || state.introFilter.area);
    $("introActiveFilterBar").hidden = !hasFilter; $("introActiveFilterSummary").textContent = hasFilter ? `Filtering: ${[state.introFilter.kw, state.introFilter.age!=="any"?state.introFilter.age:"", state.introFilter.area].filter(Boolean).join(" · ")}` : "";
    [["female","women"],["male","men"]].forEach(([g, p]) => {
      const sec = $(`${p}Section`), listEl = $(`${p}List`), cntEl = $(`${p}Count`), lmW = $(`${p}LoadMoreWrap`), lmB = $(`${p}LoadMoreBtn`);
      sec.hidden = state.guestGender !== "all" && state.guestGender !== g; if (sec.hidden) return;
      const items = active.filter(i => i.gender === g && matchesUnified(i)), vis = items.slice(0, state.limits[g]);
      cntEl.textContent = items.length; listEl.innerHTML = !items.length ? `<div class="section-empty-box"><p>No ${p} introductions match.</p></div>` : "";
      vis.forEach(i => listEl.appendChild(renderIntroCard(i))); const rem = items.length - vis.length; lmW.hidden = rem <= 0; if (rem > 0) lmB.textContent = `Show More (${rem})`;
    });
  }
  const resetIntroF = () => { state.introFilter = { kw:"", age:"any", county:"Nairobi", area:"" }; $("introKeywordFilter").value = ""; $("introAgeFilter").value = "any"; $("introAreaFilter").value = ""; renderSections(); };
  on("toggleIntroFiltersBtn", "click", () => { $("introFilterPanel").hidden = !$("introFilterPanel").hidden; });
  on("introFilterForm", "submit", e => { e.preventDefault(); state.introFilter = { kw:$("introKeywordFilter").value.trim(), age:$("introAgeFilter").value, county:"Nairobi", area:$("introAreaFilter").value.trim() }; renderSections(); });
  on("introClearFiltersBtn", "click", resetIntroF); on("introClearBarBtn", "click", resetIntroF);
  document.querySelectorAll("[data-vibe-chip]").forEach(b => b.addEventListener("click", () => { state.vibeChip = b.getAttribute("data-vibe-chip"); renderSections(); }));
  on("introOnlineOnlyBtn", "click", () => { state.introOnlineOnly = !state.introOnlineOnly; renderSections(); });
  document.querySelectorAll("[data-guest-gender]").forEach(b => b.addEventListener("click", () => { state.guestGender = b.getAttribute("data-guest-gender"); renderSections(); }));
  on("menLoadMoreBtn", "click", () => { state.limits.male += 10; renderSections(); }); on("womenLoadMoreBtn", "click", () => { state.limits.female += 10; renderSections(); });

  /* PEOPLE NEAR YOU */
  function renderNearbyResults() {
    $("nearAuthGateBox").hidden = Boolean(state.user); $("nearUnlockedWrap").hidden = !state.user; if (!state.user) return;
    const listEl = $("nearResultsList"), photoGrid = $("nearPhotoGrid"), tg = state.user.gender==="male"?"female":"male", aq = state.nearDiscovery.manualArea.trim().toLowerCase();
    $("nearGuestGenderBar").hidden = true; $("nearQuickClearBtn").hidden = !aq && state.nearDiscovery.mode === "none";
    const pool = state.nearbyMembers.length ? state.nearbyMembers : [...state.profilesMap.values()].filter(p => p.id !== state.user.id).map(p => ({ ...p, distance_km:null }));
    const filtered = pool.filter(m => m.gender === tg && matchesAge(m.age, state.nearFilters.age) && (!state.nearFilters.onlineOnly || isUserGenuinelyOnline(m)) && (!aq || String(m.area||"").toLowerCase().includes(aq))).sort((a,b) => (isUserGenuinelyOnline(b)?1:0)-(isUserGenuinelyOnline(a)?1:0) || (a.distance_km??9999)-(b.distance_km??9999));
    const photos = filtered.filter(m => m.profile_photo_path && m.profile_pic_visibility === "nearby"), visP = photos.slice(0, state.limits.nearPhotos);
    $("nearPhotoCount").textContent = photos.length; photoGrid.innerHTML = !photos.length ? `<div class="section-empty-box" style="grid-column:1/-1;"><p>No nearby photo cards yet.</p></div>` : "";
    visP.forEach(item => { const c = document.createElement("div"); c.className = "badoo-card"; c.innerHTML = `<img src="${getPublicMediaUrl(item.profile_photo_path)}" class="badoo-card-img"/><div class="badoo-overlay"><div class="badoo-name">${escapeHtml(item.name)}, ${item.age}</div><div class="badoo-meta">${item.distance_km!==null?G.formatDistanceLabel(item.distance_km):G.formatAuthorLocation(item)}</div>${item.intro_text?`<div class="badoo-vibe-tag">${escapeHtml(item.intro_text)}</div>`:""}</div>`; c.addEventListener("click", () => openMemberProfileModal(item)); photoGrid.appendChild(c); });
    $("nearPhotoLoadMoreWrap").hidden = (photos.length - visP.length) <= 0;
    const disc = filtered.filter(m => !m.profile_photo_path || m.profile_pic_visibility !== "nearby"), visD = disc.slice(0, state.limits.nearby);
    $("nearCount").textContent = disc.length; listEl.innerHTML = !disc.length ? `<div class="section-empty-box"><p>No discreet members match.</p></div>` : "";
    visD.forEach(item => listEl.appendChild(renderIntroCard(item, item.distance_km!==null?`<span class="dist-pill">${G.formatDistanceLabel(item.distance_km)}</span>`:"")));
    $("nearLoadMoreWrap").hidden = (disc.length - visD.length) <= 0;
  }
  on("nearPhotoLoadMoreBtn", "click", () => { state.limits.nearPhotos += 8; renderNearbyResults(); }); on("nearLoadMoreBtn", "click", () => { state.limits.nearby += 10; renderNearbyResults(); });
  on("requestGpsBtn", "click", () => navigator.geolocation?.getCurrentPosition(async pos => { state.nearDiscovery = { mode:"gps", coords:{ lat:pos.coords.latitude, lng:pos.coords.longitude }, label:"Current Location", manualArea:"" }; $("nearManualArea").value = ""; if (state.user) await sb.rpc("upsert_my_location", { p_lat:pos.coords.latitude, p_lng:pos.coords.longitude }); $("nearActiveModeLabel").textContent = "📍 Location ON — online & closest first."; await loadNearbyMembersRpc(); renderNearbyResults(); }, () => showToast("Location denied.")));
  on("toggleNearLocBtn", "click", () => { $("nearManualForm").hidden = !$("nearManualForm").hidden; }); on("closeNearManualBtn", "click", () => { $("nearManualForm").hidden = true; });
  on("nearManualForm", "submit", async e => { e.preventDefault(); const area = $("nearManualArea").value.trim(), geo = area ? await G.geocodeDestination("Kenya","Nairobi",area) : null; state.nearDiscovery = { mode:area?"manual":"none", coords:geo, label:area||"Nairobi", manualArea:area }; $("nearManualForm").hidden = true; $("nearDistFilter").value = "any"; state.nearFilters.dist = "any"; $("nearActiveModeLabel").textContent = `Showing: ${area || "Anywhere in Nairobi"}`; await loadNearbyMembersRpc(); renderNearbyResults(); });
  on("nearQuickClearBtn", "click", async () => { state.nearDiscovery = { mode:"none", coords:null, label:"", manualArea:"" }; $("nearManualArea").value = ""; $("nearActiveModeLabel").textContent = "Turn on your location or search any Nairobi area below."; await loadNearbyMembersRpc(); renderNearbyResults(); });
  ["nearDistFilter","nearAgeFilter","nearOnlineOnlyCheck"].forEach(id => on(id, "change", async () => { state.nearFilters = { dist:$("nearDistFilter").value, age:$("nearAgeFilter").value, onlineOnly:$("nearOnlineOnlyCheck").checked }; await loadNearbyMembersRpc(); renderNearbyResults(); }));
  on("nearResetFiltersBtn", "click", async () => { $("nearDistFilter").value = "any"; $("nearAgeFilter").value = "any"; $("nearOnlineOnlyCheck").checked = false; $("nearManualArea").value = ""; state.nearDiscovery = { mode:"none", coords:null, label:"", manualArea:"" }; state.nearFilters = { dist:"any", age:"any", onlineOnly:false }; await loadNearbyMembersRpc(); renderNearbyResults(); });

  /* WAVE */
  async function sendDirectWave(recAcc) {
    if (!state.user) { state.pendingAction = { type:"wave", targetId:recAcc.id||recAcc.user_id }; return openSignInModal("Sign in to wave."); }
    const rid = recAcc.id || recAcc.user_id; if (!rid || rid === state.user.id || await isBlockedBetween(rid)) return;
    if (state.waves.some(w => w.sender_id === state.user.id && w.recipient_id === rid && (Date.now() - new Date(w.created_at).getTime()) < 900000)) return showToast("Cooldown active.");
    const { data, error } = await sb.from("waves").insert({ sender_id:state.user.id, recipient_id:rid, target_area:recAcc.area||"" }).select().single();
    if (error) return showToast(error.message);
    await addNotification(rid, { type:"wave", category:"waves", refId:data.id, text:`👋 ${state.user.name} waved at you!`, targetTab:"wave" });
    await loadPrivateUserData(); renderWaveSection(); showToast(`👋 Waved at ${recAcc.name}!`);
  }
  async function acceptWaveBack(w) {
    await Promise.all([sb.from("waves").update({ status:"waved_back", waved_back_at:new Date().toISOString() }).eq("id", w.id), sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id).eq("ref_id", w.id)]);
    await addNotification(w.sender_id, { type:"wave_back", category:"waves", refId:w.id, text:`👋 ${state.user.name} waved back!`, targetTab:"wave" });
    await loadPrivateUserData(); state.onRefreshUI(); showToast("Waved back!");
  }
  on("waveBroadcastBtn", "click", async () => { if (!state.user) { state.pendingAction = { type:"open_wave" }; return openSignInModal("Sign in to wave."); } const aq = $("waveAreaInput").value.trim().toLowerCase(), tg = state.user.gender === "male" ? "female" : "male", eligible = [...state.profilesMap.values()].filter(a => a.id !== state.user.id && a.gender === tg && isUserGenuinelyOnline(a) && a.allow_waves !== false && (!aq || String(a.area||"").toLowerCase().includes(aq))); if (!eligible.length) return showToast("No eligible online members here."); for (const r of eligible) await sendDirectWave(r); });
  on("waveUseGpsBtn", "click", () => navigator.geolocation?.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("waveAreaInput").value = rev.area || ""; renderWaveSection(); }));
  on("waveAllowSwitch", "change", () => { if (state.user) { state.user.allow_waves = $("waveAllowSwitch").checked; upProf({ allow_waves:state.user.allow_waves }); } });
  ["Received","Sent","Backs"].forEach(k => on(`waveTab${k}`, "click", () => { state.waveHistoryTab = k.toLowerCase(); renderWaveSection(); }));
  function renderWaveSection() {
    const li = Boolean(state.user); $("waveAllowWrap").hidden = !li; $("waveControlsWrap").hidden = !li; $("waveHistoryTabs").hidden = !li;
    if (!li) { $("waveHistoryList").innerHTML = `<div class="section-empty-box"><p>Sign in to wave to members around you.</p></div>`; return; }
    const uid = state.user.id, rec = state.waves.filter(w => w.recipient_id===uid && w.status!=="ignored"), sent = state.waves.filter(w => w.sender_id===uid), backs = state.waves.filter(w => w.status==="waved_back");
    $("waveRecCount").textContent = rec.length; $("waveSentCount").textContent = sent.length; $("waveBackCount").textContent = backs.length;
    const list = state.waveHistoryTab==="received"?rec:state.waveHistoryTab==="sent"?sent:backs;
    $("waveHistoryList").innerHTML = !list.length ? `<div class="section-empty-box"><p>No waves yet.</p></div>` : "";
    list.forEach(w => {
      const iSent = w.sender_id===uid, pid = iSent?w.recipient_id:w.sender_id, p = getMember(pid)||{ id:pid, name:"Member" }, c = document.createElement("div"); c.className = "wave-card";
      c.innerHTML = `<div class="wave-sender-left"><div class="wave-avatar-sm" style="background:${avatarBg(p.name)};">${escapeHtml(String(p.name).slice(0,2).toUpperCase())}</div><div><strong>${escapeHtml(p.name)}</strong><div class="field-hint">${w.status==="waved_back"?"👋 Mutual Wave Back":(iSent?"Wave sent":"👋 Waved at you!")}</div></div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-wp>Profile</button>${(!iSent&&w.status==="sent")?`<button type="button" class="btn-primary" data-wb>Wave Back 👋</button><button type="button" class="btn-ghost" data-wi>Ignore</button>`:""}<button type="button" class="action-btn action-btn--reply" data-wt>Text</button></div>`;
      c.querySelector("[data-wp]").addEventListener("click", () => openMemberProfileModal(p));
      c.querySelector("[data-wb]")?.addEventListener("click", () => acceptWaveBack(w));
      c.querySelector("[data-wi]")?.addEventListener("click", async () => { await Promise.all([sb.from("waves").update({ status:"ignored" }).eq("id", w.id), sb.from("notifications").update({ unread:false }).eq("user_id", uid).eq("ref_id", w.id)]); await loadPrivateUserData(); state.onRefreshUI(); });
      c.querySelector("[data-wt]").addEventListener("click", async () => { const res = await sendPrivateMessage({ recipientId:pid, text:`Hi ${p.name} 👋!` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); });
      $("waveHistoryList").appendChild(c);
    });
  }

  /* MINGLE & DISCUSS */
  on("toggleMingleNewBtn", "click", () => { if (!state.user) { state.pendingAction = { type:"open_mingle" }; return openSignInModal("Sign in to start a discussion."); } $("mingleNewForm").hidden = !$("mingleNewForm").hidden; });
  on("cancelMingleNewBtn", "click", () => { $("mingleNewForm").hidden = true; });
  on("mingleGuestSignIn", "click", () => { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to reply or attach pictures."); });
  on("mingleNewPicInput", "change", () => { const f = $("mingleNewPicInput").files[0]; state.mingleNewPicFile = f || null; $("mingleNewPicCheckWrap").hidden = !f; $("mingleNewPicRemoveBtn").hidden = !f; if (f) { $("mingleNewPicPreview").src = URL.createObjectURL(f); $("mingleNewPicPreview").hidden = false; } else $("mingleNewPicPreview").hidden = true; });
  on("mingleNewPicRemoveBtn", "click", () => { $("mingleNewPicInput").value = ""; state.mingleNewPicFile = null; $("mingleNewPicPreview").hidden = true; $("mingleNewPicCheckWrap").hidden = true; $("mingleNewPicRemoveBtn").hidden = true; });
  on("mingleNewForm", "submit", async e => {
    e.preventDefault(); if (!state.user) return;
    const title = $("mingleNewTitle").value.trim(), body = $("mingleNewBody").value.trim();
    if (G.containsBlockedContactInfo(title + " " + body)) return showToast("Blocked info detected.");
    let photoPath = ""; if (state.mingleNewPicFile) { if (!$("mingleNewPicCheck").checked) return showToast("Confirm safe image check."); photoPath = await uploadToBucket("nia-public", `${state.user.id}/mingle_${Date.now()}.jpg`, await compressImageBlob(state.mingleNewPicFile)); }
    const { data, error } = await sb.from("mingle_topics").insert({ author_id:state.user.id, author_name:state.user.name, county:"Nairobi", topic:$("mingleNewTopic").value, title, body, photo_path:photoPath, admins:[state.user.id], participants:[state.user.id] }).select().single();
    if (error) return showToast(error.message);
    e.target.reset(); $("mingleNewPicRemoveBtn").click(); $("mingleNewForm").hidden = true; await loadMingleData(); state.activeMingleId = data.id; renderMingle(); showToast("Discussion started!");
  });
  on("mingleShowAllBtn", "click", () => { state.mingleFilterMode = "all"; state.activeMingleId = null; renderMingle(); });
  on("mingleShowJoinedBtn", "click", () => { if (!state.user) return openSignInModal(); state.mingleFilterMode = "joined"; state.activeMingleId = null; renderMingle(); });
  on("mingleShowFavsBtn", "click", () => { if (!state.user) return openSignInModal(); state.mingleFilterMode = "favs"; state.activeMingleId = null; renderMingle(); });
  on("mingleBackBtn", "click", () => { state.activeMingleId = null; pushAppHistory(); renderMingle(); });
  on("mingleSearchInput", "input", () => { state.mingleSearch = $("mingleSearchInput").value.trim().toLowerCase(); renderMingle(); });
  on("mingleFilterTopic", "change", renderMingle);

  function renderMingle() {
    const uid = state.user?.id, isAdm = Boolean(state.user?.is_admin), ft = $("mingleFilterTopic").value, q = state.mingleSearch, all = state.mingleTopics.filter(t => !state.myBlocks.has(t.author_id));
    $("mingleJoinedCount").textContent = uid ? all.filter(t => (t.participants||[]).includes(uid)).length : 0; $("mingleFavCount").textContent = uid ? all.filter(t => state.myFavourites.has(t.id)).length : 0;
    ["All","Joined","Favs"].forEach(k => $(`mingleShow${k}Btn`).classList.toggle("is-active", state.mingleFilterMode===k.toLowerCase()));
    if (state.activeMingleId) {
      const topic = all.find(x => x.id === state.activeMingleId); if (!topic) { state.activeMingleId = null; return renderMingle(); }
      $("mingleListView").hidden = true; $("mingleDetailView").hidden = false; $("mingleGuestBar").hidden = Boolean(state.user);
      const isCreator = Boolean(uid && uid === topic.author_id), canManage = isCreator || isAdm, isJoined = uid && (topic.participants||[]).includes(uid), isKicked = uid && (topic.kicked||[]).includes(uid), comments = (topic.comments||[]).filter(c => !state.myBlocks.has(c.author_id)), det = $("mingleDetailContent");
      det.innerHTML = `<article class="mingle-detail-card"><div class="intro-meta"><div>${state.editingMingleTopicId===topic.id?`<form id="editTopicForm" class="modal-form"><input id="edTopTitle" class="text-input" value="${escapeHtml(topic.title)}" required/><textarea id="edTopBody" class="textarea-input" rows="2" required>${escapeHtml(topic.body)}</textarea><div style="display:flex;gap:6px;"><button type="submit" class="btn-primary">Save</button><button type="button" class="btn-ghost" id="cancelEdTop">Cancel</button></div></form>`:`<h2 style="color:var(--plum-deep);">${escapeHtml(topic.title)}</h2>`}<p class="field-hint">By ${escapeHtml(topic.author_name)} · ${escapeHtml(topic.topic)} · &#128101; ${(topic.participants||[]).length} · ${formatRelativeTime(topic.created_at)}</p></div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="detShareBtn">&#128279; Share</button><button type="button" class="btn-primary" id="detJoinBtn">${isJoined?"Joined &#10003;":"Join"}</button>${canManage?`<button type="button" class="btn-secondary" id="editTopicBtn">Edit</button><button type="button" class="btn-danger-soft" id="delTopicBtn">Delete</button>`:""}</div></div>${state.editingMingleTopicId===topic.id?"":`<p class="intro-text">${escapeHtml(topic.body)}</p>`}${topic.photo_path?`<img src="${getPublicMediaUrl(topic.photo_path)}" class="mingle-pic-preview" id="detPic"/>`:""}${(!state.user||state.user.id!==topic.author_id)?`<button type="button" class="btn-secondary" id="detPmAuthor" style="margin-bottom:10px;">Message ${escapeHtml(topic.author_name)} Privately</button>`:""}<div class="mingle-comment-list">${comments.map(c => { const isMine = Boolean(uid && c.author_id === uid), canED = isMine || canManage; return `<div class="mingle-comment"><div class="mingle-comment-top"><strong>${escapeHtml(c.author_name)} ${c.edited?`<span class="edited-tag">(Edited)</span>`:""} ${c.edited_by_creator?`<span class="edited-tag">(Edited by ${escapeHtml(c.edited_by_creator)})</span>`:""}</strong><div style="display:flex;gap:6px;">${(c.author_id&&(!uid||uid!==c.author_id))?`<button type="button" class="text-link-btn" data-pm-c="${c.author_id}">Message</button>`:""}${canED?`<button type="button" class="text-link-btn" data-ed-c="${c.id}">Edit</button><button type="button" class="text-link-btn" data-dl-c="${c.id}" style="color:#a93226;">Delete</button>`:""}${(canManage && c.author_id && c.author_id !== topic.author_id && c.author_id !== uid)?`<button type="button" class="btn-danger-soft" data-kk="${c.author_id}" style="padding:2px 7px;font-size:.68rem;">Remove</button>`:""}</div></div>${state.editingMingleCommentId===c.id?`<form data-save-c="${c.id}" style="display:flex;gap:6px;margin-top:6px;"><input class="text-input" value="${escapeHtml(c.text)}" required/><button type="submit" class="btn-primary">Save</button></form>`:`<div>${escapeHtml(c.text)}</div>`}${c.photo_path?`<img src="${getPublicMediaUrl(c.photo_path)}" class="mingle-pic-preview" data-zm="${getPublicMediaUrl(c.photo_path)}"/>`:""}</div>`; }).join("")}</div>${!state.user?`<div class="section-empty-box" style="margin-top:12px;"><p>Sign in to post a message or attach a picture.</p><button type="button" class="btn-primary" id="detSignInReplyBtn">Sign In</button></div>`:(isKicked?`<div class="ended-banner">You were removed from this discussion.</div>`:`<form class="reply-box" id="mingleDetailReplyForm" style="margin-top:12px;"><div style="display:flex;gap:6px;"><input id="mingleDetailInput" class="text-input" placeholder="Write a message..." required/><button type="submit" class="btn-primary">Post</button></div><div style="margin-top:8px;"><label class="pill-action-btn" style="cursor:pointer;">&#128247; Attach Picture<input type="file" id="mingleReplyPicInput" accept="image/*" hidden/></label></div></form>`)}</article>`;
      on("detSignInReplyBtn", "click", () => { state.pendingAction = { type:"open_mingle" }; openSignInModal("Sign in to post."); });
      on("detShareBtn", "click", () => shareSiteOrLink(topic.title, topic.title, `${location.href.split("#")[0]}#mingle=${topic.id}`));
      on("detJoinBtn", "click", async () => { if (!state.user) return openSignInModal(); const { data } = await sb.rpc("toggle_join_mingle", { p_topic_id:topic.id }); if (data?.error) showToast(data.error); await loadMingleData(); renderMingle(); });
      on("editTopicBtn", "click", () => { state.editingMingleTopicId = topic.id; renderMingle(); }); on("cancelEdTop", "click", () => { state.editingMingleTopicId = null; renderMingle(); });
      on("editTopicForm", "submit", async e => { e.preventDefault(); const nt = $("edTopTitle").value.trim(), nb = $("edTopBody").value.trim(); if (G.containsBlockedContactInfo(nt+" "+nb)) return showToast("Blocked info."); await sb.from("mingle_topics").update({ title:nt, body:nb }).eq("id", topic.id); state.editingMingleTopicId = null; await loadMingleData(); renderMingle(); showToast("Updated."); });
      on("detPmAuthor", "click", async () => { if (!state.user) return openSignInModal(); const res = await sendPrivateMessage({ recipientId:topic.author_id, text:`Hi ${topic.author_name}, saw "${topic.title}".` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); });
      on("detPic", "click", () => openLightbox(getPublicMediaUrl(topic.photo_path), topic.title, false, true));
      det.querySelectorAll("[data-zm]").forEach(i => i.addEventListener("click", () => openLightbox(i.getAttribute("data-zm"), "", false, true)));
      on("delTopicBtn", "click", () => openConfirmModal("Delete Topic?", "Remove this discussion?", async () => { await sb.from("mingle_topics").delete().eq("id", topic.id); state.activeMingleId = null; await loadMingleData(); renderMingle(); }, "Delete"));
      det.querySelectorAll("[data-pm-c]").forEach(b => b.addEventListener("click", async () => { if (!state.user) return openSignInModal(); const res = await sendPrivateMessage({ recipientId:b.getAttribute("data-pm-c"), text:`Hi! Saw your message in "${topic.title}".` }); if (res.ok) { state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); } else showToast(res.error); }));
      det.querySelectorAll("[data-ed-c]").forEach(b => b.addEventListener("click", () => { state.editingMingleCommentId = b.getAttribute("data-ed-c"); renderMingle(); }));
      det.querySelectorAll("[data-save-c]").forEach(f => f.addEventListener("submit", async e => { e.preventDefault(); const txt = f.querySelector("input").value.trim(), cid = f.getAttribute("data-save-c"), com = comments.find(x => x.id === cid); if (G.containsBlockedContactInfo(txt)) return showToast("Blocked info."); await sb.from("mingle_comments").update({ text:txt, edited:com.author_id===uid, edited_by_creator:(canManage&&com.author_id!==uid)?state.user.name:(com.edited_by_creator||"") }).eq("id", cid); state.editingMingleCommentId = null; await loadMingleData(); renderMingle(); }));
      det.querySelectorAll("[data-dl-c]").forEach(b => b.addEventListener("click", async () => { await sb.from("mingle_comments").delete().eq("id", b.getAttribute("data-dl-c")); await loadMingleData(); renderMingle(); showToast("Deleted."); }));
      det.querySelectorAll("[data-kk]").forEach(b => b.addEventListener("click", async () => { const kid = b.getAttribute("data-kk"); await sb.from("mingle_topics").update({ kicked:[...new Set([...(topic.kicked||[]), kid])], participants:(topic.participants||[]).filter(x => x !== kid) }).eq("id", topic.id); await loadMingleData(); renderMingle(); showToast("Removed."); }));
      on("mingleDetailReplyForm", "submit", async e => { e.preventDefault(); const txt = $("mingleDetailInput").value.trim(); if (G.containsBlockedContactInfo(txt)) return showToast("Blocked info."); let rPath = ""; const pf = $("mingleReplyPicInput")?.files[0]; if (pf) rPath = await uploadToBucket("nia-public", `${state.user.id}/mrep_${Date.now()}.jpg`, await compressImageBlob(pf)); await sb.from("mingle_comments").insert({ topic_id:topic.id, author_id:uid, author_key:uid, author_name:state.user.name, is_guest:false, text:txt, photo_path:rPath }); await sb.rpc("toggle_join_mingle", { p_topic_id:topic.id }); await loadMingleData(); renderMingle(); });
      return;
    }
    $("mingleListView").hidden = false; $("mingleDetailView").hidden = true;
    const list = all.filter(t => (state.mingleFilterMode!=="joined"||(t.participants||[]).includes(uid)) && (state.mingleFilterMode!=="favs"||state.myFavourites.has(t.id)) && (ft==="all"||t.topic===ft) && (!q||[t.title,t.body,t.author_name].join(" ").toLowerCase().includes(q)));
    $("mingleThreadsList").innerHTML = !list.length ? `<div class="section-empty-box"><p>No discussions match.</p></div>` : "";
    list.forEach(t => { const faved = uid && state.myFavourites.has(t.id), card = document.createElement("article"); card.className = "mingle-card-clean"; card.innerHTML = `<div class="mingle-card-top-row"><button type="button" class="mingle-topic-btn" data-op>${escapeHtml(t.title)}</button><button type="button" class="mingle-bookmark-btn${faved?" is-faved":""}" data-fv>${faved?"&#9733;":"&#9734;"}</button></div><p class="field-hint">By ${escapeHtml(t.author_name)} · ${escapeHtml(t.topic)} · &#128101; ${(t.participants||[]).length} · ${(t.comments||[]).length} messages</p><p class="intro-text" style="margin:8px 0;">${escapeHtml(t.body.slice(0,120))}</p><button type="button" class="btn-primary" data-op>Open Discussion &rarr;</button>`; card.querySelectorAll("[data-op]").forEach(b => b.addEventListener("click", () => { state.activeMingleId = t.id; pushAppHistory(); renderMingle(); })); card.querySelector("[data-fv]").addEventListener("click", async () => { if (!state.user) return openSignInModal(); state.myFavourites.has(t.id)?await sb.from("favourites").delete().eq("user_id", uid).eq("target_id", t.id):await sb.from("favourites").upsert({ user_id:uid, target_id:t.id }); await loadPrivateUserData(); renderMingle(); }); $("mingleThreadsList").appendChild(card); });
  }

  /* MEMBER PROFILE MODAL */
  async function openMemberProfileModal(member) {
    const uid = member.user_id || member.id, acc = getMember(uid) || member, isSelf = state.user && state.user.id === uid;
    const verified = isMemberVerified(uid), online = isUserGenuinelyOnline(acc), canWave = online && acc.allow_waves !== false && !isSelf, liked = state.user && state.myLikesSent.includes(uid), faved = state.user && state.myFavourites.has(uid), mTid = hasMessagedMember(uid);
    const inW = state.user && state.waves.find(w => w.sender_id===uid && w.recipient_id===state.user.id && w.status==="sent");
    const muW = state.user && state.waves.find(w => w.status==="waved_back" && ((w.sender_id===uid&&w.recipient_id===state.user.id)||(w.recipient_id===uid&&w.sender_id===state.user.id)));
    const seW = state.user && state.waves.find(w => w.sender_id===state.user.id && w.recipient_id===uid && w.status==="sent");
    const wBan = inW ? `<div class="not-found-prompt" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;"><strong>👋 ${escapeHtml(acc.name)} waved at you!</strong><button type="button" class="btn-primary" id="mWaveBackBtn" style="padding:5px 12px;font-size:.74rem;">Wave Back 👋</button></div>` : (muW ? `<div class="cat-pill" style="margin-bottom:8px;display:inline-block;">👋 Mutual Wave!</div>` : (seW ? `<div class="cat-pill" style="margin-bottom:8px;display:inline-block;">👋 You waved at ${escapeHtml(acc.name)}</div>` : ""));
    const reqStatus = t => state.user ? (state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===state.user.id&&r.req_type===t)?.status||"none") : "none";
    const pReq = reqStatus("profile"), gReq = reqStatus("gallery"), vReq = reqStatus("video"), pFee = state.user?.gender==="male"?" (3 Tokens)":"", vFee = state.user?.gender==="male"?" (5 Tokens)":"";

    $("memberProfileBody").innerHTML = `<h2 class="modal-title">${escapeHtml(acc.name)}, ${acc.age}</h2><p class="field-hint" style="margin-bottom:8px;">${escapeHtml(G.formatAuthorLocation(acc))} · ${getVerificationBadgeHtml(uid)} · ${online?"🟢 Online":formatLastSeen(acc.last_seen_at)}</p>${wBan}${(!verified&&!isSelf)?`<div style="margin-bottom:10px;background:#fef3c7;padding:8px 10px;border-radius:10px;display:flex;justify-content:space-between;align-items:center;"><span style="font-size:.76rem;color:#92400e;">Not verified yet.</span><button type="button" class="btn-secondary" id="mReqVerifBtn" style="padding:4px 10px;font-size:.72rem;">Request Verification</button></div>`:""}${(member.text||member.intro_text)?`<p class="intro-text">${escapeHtml(member.text||member.intro_text)}</p>`:""}${renderMeetingDetails(member.meeting_location, member.meeting_datetime)}<div class="settings-card" style="margin-bottom:10px;"><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-secondary" id="reqPBtn">${pReq==="approved"?`View Profile Pic${pFee}`:(pReq==="pending"?"Requested":"Request Profile Pic")}</button><button type="button" class="btn-secondary" id="reqGBtn">${gReq==="approved"?`View Photos${pFee}`:(gReq==="pending"?"Requested":"Request Photos")}</button><button type="button" class="btn-secondary" id="reqVBtn">${vReq==="approved"?`View Video${vFee}`:(vReq==="pending"?"Requested":"Request Video")}</button></div></div>${!isSelf?`<div class="actions-left" style="margin-bottom:10px;">${mTid?`<button type="button" class="messaged-pill" id="mOpenChatBtn">Open Chat &rarr;</button>`:""}${canWave&&!seW&&!inW&&!muW?`<button type="button" class="action-btn" id="mWaveBtn">&#128075; Wave</button>`:""}<button type="button" class="action-btn${liked?" is-liked":""}" id="mLikeBtn">${liked?"&#9829; Liked":"&#9825; Like"}</button><button type="button" class="action-btn${faved?" is-faved":""}" id="mFavBtn">${faved?"&#9733; Saved":"&#9734; Save"}</button><button type="button" class="report-btn" id="mRepBtn">Report</button><button type="button" class="btn-danger-soft" id="mBlkBtn">Block</button></div>`:""}<form class="reply-box" id="profReplyForm"><textarea class="textarea-input" rows="2" placeholder="Send private message${state.user?.gender==="male"?" (2 Tokens)":""}..." required></textarea><button type="submit" class="btn-primary" style="margin-top:8px;">Send Message</button></form>`;

    const reqMedia = type => { if (!state.user) return openSignInModal(); requireAdultConsent(async () => { const st = reqStatus(type); if (st === "approved") { const { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", uid).single(); const p = type==="profile"?fp?.profile_photo_path:type==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!p) return showToast("No file uploaded yet."); const { data: chg } = await sb.rpc("charge_profile_media_view", { p_owner_id:uid, p_media_type:type==="video"?"video":"photo" }); if (!chg?.ok) { if (chg?.need_topup) openMpesaTopUpModal(); return showToast(chg?.error || "Need Paid Tokens."); } await loadPrivateUserData(); renderHeaderAuth(); return openLightbox(await getSignedPrivateUrl(p), `${acc.name}'s ${type}`, type==="video"?"video":"photo", type!=="video"); } await sb.from("photo_requests").upsert({ owner_id:uid, requester_id:state.user.id, req_type:type, status:"pending" }, { onConflict:"owner_id,requester_id,req_type" }); await sendPrivateMessage({ recipientId:uid, text:`${type==="video"?"🎥":"📸"} ${type} requested.`, isSystemRequest:true }); showToast("Request sent to Inbox!"); openMemberProfileModal(acc); }); };
    on("reqPBtn", "click", () => reqMedia("profile")); on("reqGBtn", "click", () => reqMedia("gallery")); on("reqVBtn", "click", () => reqMedia("video"));
    on("mWaveBackBtn", "click", () => { acceptWaveBack(inW); openMemberProfileModal(acc); });
    on("mReqVerifBtn", "click", async () => { if (!state.user) return openSignInModal(); await sb.from("verification_requests").upsert({ target_id:uid, requester_id:state.user.id, requester_name:state.user.name }); await addNotification(uid, { type:"verif_req", category:"reqs", text:`${state.user.name} requested you verify.`, targetTab:"settings" }); showToast("Requested."); });
    on("mOpenChatBtn", "click", () => { $("memberProfileModal").classList.remove("is-open"); state.activeThreadId=mTid; state.dashMobileMenu=false; state.mobileChatOpen=true; state.activeDashTab="inbox"; navigateTo("dashboard"); });
    on("mWaveBtn", "click", async () => { await sendDirectWave(acc); openMemberProfileModal(acc); });
    on("mLikeBtn", "click", async () => { if (!state.user) return openSignInModal(); state.myLikesSent.includes(uid)?await sb.from("likes").delete().eq("liker_id", state.user.id).eq("liked_id", uid):await sb.from("likes").upsert({ liker_id:state.user.id, liked_id:uid }); await loadPrivateUserData(); openMemberProfileModal(acc); });
    on("mFavBtn", "click", async () => { if (!state.user) return openSignInModal(); state.myFavourites.has(uid)?await sb.from("favourites").delete().eq("user_id", state.user.id).eq("target_id", uid):await sb.from("favourites").upsert({ user_id:state.user.id, target_id:uid }); await loadPrivateUserData(); openMemberProfileModal(acc); });
    on("mRepBtn", "click", () => { $("memberProfileModal").classList.remove("is-open"); openReportModal("member", uid, acc.name); });
    on("mBlkBtn", "click", () => { $("memberProfileModal").classList.remove("is-open"); blockMember(uid, acc.name); });
    on("profReplyForm", "submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:uid, text:$("profReplyForm").querySelector("textarea").value.trim() }); if (!res.ok) return showToast(res.error); $("memberProfileModal").classList.remove("is-open"); state.activeDashTab="inbox"; state.dashMobileMenu=false; state.mobileChatOpen=true; navigateTo("dashboard"); });
    $("memberProfileModal").classList.add("is-open");
  }
  on("closeMemberProfileModal", "click", () => $("memberProfileModal").classList.remove("is-open"));

  /* DASHBOARD */
  function switchDashTab(t) { state.activeDashTab = t; document.querySelectorAll("[data-dash-tab]").forEach(b => b.classList.toggle("is-active", b.getAttribute("data-dash-tab") === t)); ["inbox","notifications","myintros","likesfavs","media","wallet","settings"].forEach(k => $(`dashTab${k==="likesfavs"?"LikesFavs":k==="myintros"?"MyIntros":k[0].toUpperCase()+k.slice(1)}`).hidden = k !== t); }
  document.querySelectorAll("[data-dash-tab]").forEach(b => b.addEventListener("click", () => { state.dashMobileMenu = false; switchDashTab(b.getAttribute("data-dash-tab")); renderDashboard(); }));
  on("dashBackToMenuBtn", "click", () => { state.dashMobileMenu = true; renderDashboard(); }); on("dashAdminNavBtn", "click", () => navigateTo("admin"));
  on("dashVerifySelfieBtn", "click", openLiveSelfieModal); on("openLiveSelfieBtn", "click", openLiveSelfieModal);
  on("walletOpenTopUpBtn", "click", openMpesaTopUpModal); on("goToMyPhotosBtn", () => { switchDashTab("media"); renderDashboard(); });
  on("dashPostNewIntroBtn", "click", () => { state.meetTab = "intros"; state.composerOpen = true; navigateTo("meet"); });
  on("dashSidebarPicToggleSwitch", "change", () => { state.showDashPic = $("dashSidebarPicToggleSwitch").checked; renderDashboard(); });
  on("inboxFilterActive", "click", () => { state.inboxFilter = "active"; renderDashboard(); }); on("inboxFilterArchived", "click", () => { state.inboxFilter = "archived"; renderDashboard(); });
  on("lfSubTabLikes", "click", () => { state.lfSubTab = "likes"; renderDashboard(); }); on("lfSubTabLikesSent", "click", () => { state.lfSubTab = "sent"; renderDashboard(); }); on("lfSubTabFavs", "click", () => { state.lfSubTab = "favs"; renderDashboard(); });

  async function renderDashboard() {
    if (!state.user) return; const uid = state.user.id;
    $("dashShell").classList.toggle("is-menu-mode", state.dashMobileMenu); $("dashShell").classList.toggle("is-panel-mode", !state.dashMobileMenu); $("dashMobileBackRow").hidden = state.dashMobileMenu;
    $("dashWelcomeTitle").textContent = state.user.name; $("dashProfileMeta").textContent = `${state.user.age} · ${state.user.gender} · ${G.formatAuthorLocation(state.user)}`;
    $("dashVerifySelfieBtn").hidden = state.user.verification_status === "verified"; $("dashVerifiedBadgeWrap").innerHTML = getVerificationBadgeHtml(uid); $("dashAdminNavBtn").hidden = !state.user.is_admin;
    let ownAv = ""; if ((state.showDashPic || state.activeDashTab === "media") && state.user.profile_photo_path) ownAv = state.user.profile_pic_visibility === "nearby" ? getPublicMediaUrl(state.user.profile_photo_path) : await getSignedPrivateUrl(state.user.profile_photo_path);
    $("dashAvatar").innerHTML = (state.showDashPic && ownAv) ? `<img src="${ownAv}"/>` : escapeHtml(state.user.name.slice(0,2).toUpperCase());

    const totTok = (state.user.free_text_tokens||0) + (state.user.paid_tokens||0);
    $("walletFreeBal").textContent = state.user.free_text_tokens || 0; $("walletPaidBal").textContent = state.user.paid_tokens || 0; $("walletTabCount").textContent = totTok;
    $("inboxTabCount").textContent = state.conversations.filter(c => !(c.archived_by||[]).includes(uid)).length;
    $("myIntrosTabCount").textContent = state.introductions.filter(i => i.user_id === uid).length;
    $("likesFavsTabCount").textContent = state.likesReceived.length + state.myFavourites.size;
    $("mediaTabCount").textContent = (state.user.profile_photo_path?1:0) + (state.user.gallery_paths||[]).filter(Boolean).length;

    if (state.activeDashTab === "wallet") {
      $("tokenHistoryList").innerHTML = `${(state.user.gender==="male" && totTok < 5)?`<div class="not-found-prompt" style="margin-bottom:8px;">⚠️ <strong>Low Tokens (${totTok} left):</strong> Below 5 remaining — top up via M-Pesa anytime.</div>`:""}${!state.tokenHistory.length ? `<div class="section-empty-box"><p>No transactions yet.</p></div>` : state.tokenHistory.map(t => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(t.reason)}</div><div class="dash-item-meta">${t.token_type==="free_text"?"Free Text":"Paid"} · ${formatRelativeTime(t.created_at)}</div></div><strong style="color:${t.amount>0?"#16a34a":"#a93226"};">${t.amount>0?"+":""}${t.amount}</strong></div>`).join("")}`;
    }

    if (state.activeDashTab === "inbox") {
      const visTh = state.conversations.filter(c => !state.myBlocks.has(c.user_a===uid?c.user_b:c.user_a) && (state.inboxFilter==="archived"?(c.archived_by||[]).includes(uid):!(c.archived_by||[]).includes(uid)));
      $("inboxActiveCntInner").textContent = state.conversations.filter(c => !(c.archived_by||[]).includes(uid)).length; $("inboxArchCntInner").textContent = state.conversations.filter(c => (c.archived_by||[]).includes(uid)).length;
      const inboxBox = $("inboxContainer"); inboxBox.classList.toggle("has-open-chat", Boolean(state.mobileChatOpen && visTh.length));
      if (!visTh.length) inboxBox.innerHTML = `<div class="section-empty-box" style="grid-column:1/-1;"><p>No ${state.inboxFilter} conversations.</p></div>`;
      else {
        if (!state.activeThreadId || !visTh.some(t => t.id === state.activeThreadId)) state.activeThreadId = visTh[0].id;
        const act = visTh.find(t => t.id === state.activeThreadId); if (window.innerWidth > 900 || state.mobileChatOpen) markThreadReadInMemoryAndDb(act.id);
        const msgs = state.messagesByThread[act.id] || [], pid = act.user_a===uid?act.user_b:act.user_a, partner = getMember(pid)||{ id:pid, name:"Member" }, isMuted = (act.muted_by||[]).includes(uid), isArch = (act.archived_by||[]).includes(uid), mediaUrls = {};
        await Promise.all(msgs.map(async m => { if (!m.deleted_for_everyone && m.media_path && m.view_mode!=="once" && !m.view_expired && (!m.is_locked || (m.unlocked_by||[]).includes(uid) || state.user.gender==="female")) mediaUrls[m.id] = await getSignedPrivateUrl(m.media_path); if (!m.deleted_for_everyone && m.voice_path && m.view_mode!=="once" && !m.view_expired) mediaUrls[m.id] = await getSignedPrivateUrl(m.voice_path); }));
        inboxBox.innerHTML = `<div class="inbox-threads">${visTh.map(t=>{const p=getMember(t.user_a===uid?t.user_b:t.user_a)||{name:"Member"},tM=state.messagesByThread[t.id]||[],unr=tM.filter(x=>x.recipient_id===uid&&!x.read_at&&!x.deleted_for_everyone).length,l=tM[tM.length-1];return`<button type="button" class="thread-card-clean${t.id===act.id?" is-active":""}" data-tid="${t.id}"><div style="flex:1;min-width:0;"><strong>${(t.muted_by||[]).includes(uid)?"🔇 ":""}${escapeHtml(p.name)}</strong><div class="thread-preview">${escapeHtml(l?(l.deleted_for_everyone?"Deleted message":l.voice_path?"🎤 Voice note":l.text):"New chat")}</div></div>${unr?`<span class="thread-unread-pill">${unr}</span>`:""}</button>`}).join("")}</div><div class="inbox-chat-box"><div class="chat-header"><button type="button" class="btn-ghost mobile-chat-back" id="mobileChatBackBtn">&larr; Chats</button><strong>${escapeHtml(partner.name)}</strong><div class="chat-visible-actions"><button type="button" class="chat-act-pill" id="chatProfBtn">Profile</button><button type="button" class="chat-act-pill" id="chatVCall">&#128222;</button><button type="button" class="chat-act-pill" id="chatVidCall">&#127909;</button><button type="button" class="chat-act-pill" id="chatMuteBtn">${isMuted?"Unmute":"Mute"}</button><button type="button" class="chat-act-pill" id="chatArchBtn">${isArch?"Restore":"Archive"}</button><button type="button" class="chat-act-pill" id="chatRepBtn">Report</button><button type="button" class="chat-act-pill is-danger" id="chatEndBtn">End</button><button type="button" class="chat-act-pill is-danger" id="chatBlkBtn">Block</button></div></div><div class="chat-messages">${msgs.map(m=>{
          const isMe=m.sender_id===uid, isLM=m.is_locked&&!isMe&&state.user.gender==="male"&&!(m.unlocked_by||[]).includes(uid);
          if(m.deleted_for_everyone) return `<div class="msg-bubble ${isMe?"is-me":"is-them"}"><em class="field-hint">&#128683; Message deleted for everyone</em><div class="msg-meta"><span></span><button type="button" class="msg-reply-link" data-del-me="${m.id}" style="color:#a93226;">Del for me</button></div></div>`;
          let reqBtns="", rm=(m.text||"").match(/^(?:📸|🎥)\s*(profile|gallery|video)\s+requested\./i), apm=(m.text||"").match(/^✅\s*Approved!.*?(Profile Picture|Private Photos|Private Video)/i);
          if(!isMe&&rm){const rt=rm[1].toLowerCase(),ro=state.photoRequests.find(r=>r.owner_id===uid&&r.requester_id===pid&&r.req_type===rt);if(ro?.status==="pending")reqBtns=`<div style="display:flex;gap:6px;margin-top:6px;"><button type="button" class="btn-primary" data-in-apr="${ro.id}" data-in-rt="${rt}" style="padding:4px 10px;font-size:.72rem;">Approve</button><button type="button" class="btn-ghost" data-in-dec="${ro.id}" style="padding:4px 10px;font-size:.72rem;">Decline</button></div>`;}
          if(!isMe&&apm){const rt=apm[1]==="Profile Picture"?"profile":apm[1]==="Private Video"?"video":"gallery";reqBtns=`<div style="margin-top:6px;"><button type="button" class="btn-primary" data-in-view="${rt}" style="padding:5px 12px;font-size:.74rem;">&#128065; Open ${apm[1]}${state.user.gender==="male"?(rt==="video"?" (5 Tokens)":" (3 Tokens)"):""}</button></div>`;}
          let mh="";
          if(m.media_path||m.voice_path){if(m.view_expired)mh=`<div class="locked-media-card"><em>&#128274; View-Once ${m.media_type||"voice"} expired</em></div>`;else if(isLM)mh=`<div class="locked-media-card"><p style="font-size:.82rem;margin-bottom:6px;">Private ${m.media_type} locked</p><button type="button" class="btn-coral" data-unlock-media="${m.id}">&#128274; Unlock ${m.media_type==="video"?"Video (5 Paid Tokens)":"Photo (3 Paid Tokens)"}</button></div>`;else if(m.view_mode==="once")mh=`<div class="locked-media-card"><p style="font-size:.8rem;margin-bottom:6px;">&#128065; View-Once ${m.media_type||"voice"} ${isMe?"(Sent)":""}</p><button type="button" class="btn-primary" data-open-once="${m.id}">${isMe?"Preview":"Open View-Once"}</button></div>`;else if(m.voice_path)mh=`<audio class="voice-player" controls controlsList="nodownload" src="${mediaUrls[m.id]||""}"></audio>`;else if(m.media_type==="video")mh=`<video controls controlsList="nodownload noplaybackrate" disablePictureInPicture oncontextmenu="return false;" src="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;margin-top:6px;"></video>`;else mh=`<img src="${mediaUrls[m.id]||""}" data-zoom-chat="${mediaUrls[m.id]||""}" style="width:100%;max-height:200px;border-radius:10px;object-fit:cover;margin-top:6px;cursor:pointer;"/><div style="margin-top:4px;"><a href="${mediaUrls[m.id]||""}" download="nia-photo.jpg" target="_blank" rel="noopener" class="text-link-btn" style="font-size:.7rem;">&#11015; Download Photo</a></div>`;}
          return`<div class="msg-bubble ${isMe?"is-me":"is-them"}"><span class="msg-dir-tag">${isMe?"You · Sent":"Incoming"}</span>${m.reply_to?`<div class="msg-quote">${escapeHtml(m.reply_to.slice(0,55))}</div>`:""}${m.text?`<div>${escapeHtml(m.text)}</div>`:""}${reqBtns}${mh}<div class="msg-meta"><span>${new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</span><span style="display:flex;gap:6px;"><button type="button" class="msg-reply-link" data-del-me="${m.id}" style="color:#a93226;">Del for me</button>${isMe?`<button type="button" class="msg-reply-link" data-del-all="${m.id}" style="color:#a93226;">Del for all</button>`:""}<button type="button" class="msg-reply-link" data-qm="${escapeHtml(m.text||"[media]")}">&#8617; Reply</button></span></div></div>`;
        }).join("")}</div>${act.ended_by?`<div class="ended-banner"><span>Conversation ended.</span>${!isArch?`<button type="button" class="btn-secondary" id="archEndedBtn">Move to Archived</button>`:""}</div>`:`<form class="chat-composer" id="inboxChatForm">${msgs.length<2?`<div class="icebreaker-row"><button type="button" class="icebreaker-chip" data-ice="Hey ${escapeHtml(partner.name)}! Free tonight?">Hey! Free tonight?</button><button type="button" class="icebreaker-chip" data-ice="How is your evening going?">How is your evening?</button></div>`:""}${state.replyingToMessage?`<div class="replying-banner"><span>Replying: "${escapeHtml(state.replyingToMessage.slice(0,40))}"</span><button type="button" class="clear-filters-btn" id="cancelQBtn">&times;</button></div>`:""}<div style="display:flex;gap:6px;"><input id="chatTextInput" class="text-input" value="${escapeHtml(getDraft("inbox:"+act.id))}" placeholder="Message ${escapeHtml(partner.name)}${state.user.gender==="male"?" (2 Tokens)":""}..."/><button type="submit" class="btn-primary">Send</button></div><div class="voice-row"><select id="chatMediaModeSelect" class="select-input" style="width:auto;padding:4px 8px;font-size:.72rem;"><option value="keep" ${state.chatMediaMode==="keep"?"selected":""}>Keep in chat</option><option value="once" ${state.chatMediaMode==="once"?"selected":""}>&#128065; View once</option></select><label class="pill-action-btn" style="cursor:pointer;">&#128247; Photo<input type="file" id="chatPhotoInput" accept="image/*" hidden/></label><label class="pill-action-btn" style="cursor:pointer;">&#127909; Video<input type="file" id="chatVideoInput" accept="video/*" hidden/></label><button type="button" class="pill-action-btn" id="recordVoiceBtn">${state.voiceRecorder&&state.voiceRecorder.state==="recording"?"⏹ Stop":"🎤 Voice"}</button><span id="voiceRecStatus" class="field-hint"></span>${state.pendingVoiceUrl?`<audio controls src="${state.pendingVoiceUrl}" style="height:28px;width:140px;"></audio><button type="button" class="btn-primary" id="sendVoiceBtn" style="padding:4px 10px;font-size:.72rem;">Send Voice</button>`:""}</div></form>`}</div>`;
        inboxBox.querySelectorAll("[data-tid]").forEach(b => b.addEventListener("click", () => { state.activeThreadId = b.getAttribute("data-tid"); state.mobileChatOpen = true; markThreadReadInMemoryAndDb(state.activeThreadId); renderDashboard(); }));
        on("mobileChatBackBtn", "click", () => { state.mobileChatOpen = false; renderDashboard(); });
        on("chatProfBtn", "click", () => openMemberProfileModal(partner));
        on("chatVCall", "click", () => initiatePrivateCall(act, partner, "voice")); on("chatVidCall", "click", () => initiatePrivateCall(act, partner, "video"));
        on("chatMuteBtn", "click", async () => { const s = new Set(act.muted_by||[]); s.has(uid)?s.delete(uid):s.add(uid); await sb.from("conversations").update({ muted_by:[...s] }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); });
        const toggleArch = async () => { const s = new Set(act.archived_by||[]); s.has(uid)?s.delete(uid):s.add(uid); await sb.from("conversations").update({ archived_by:[...s] }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); };
        on("chatArchBtn", "click", toggleArch); on("archEndedBtn", "click", toggleArch);
        on("chatRepBtn", "click", () => openReportModal("conversation", act.id, partner.name));
        on("chatEndBtn", "click", () => openConfirmModal("End Chat?", "Lock this conversation?", async () => { await sb.from("conversations").update({ ended_by:uid, ended_by_name:state.user.name }).eq("id", act.id); await loadPrivateUserData(); renderDashboard(); }));
        on("chatBlkBtn", "click", () => blockMember(pid, partner.name));
        inboxBox.querySelectorAll("[data-in-apr]").forEach(b => b.addEventListener("click", () => approvePhotoRequest(b.getAttribute("data-in-apr"), pid, b.getAttribute("data-in-rt"))));
        inboxBox.querySelectorAll("[data-in-dec]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"declined" }).eq("id", b.getAttribute("data-in-dec")); await loadPrivateUserData(); renderDashboard(); }));
        inboxBox.querySelectorAll("[data-in-view]").forEach(b => b.addEventListener("click", async () => { const rt = b.getAttribute("data-in-view"), { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", pid).single(); const p = rt==="profile"?fp?.profile_photo_path:rt==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!p) return showToast("Not uploaded yet."); const { data: chg } = await sb.rpc("charge_profile_media_view", { p_owner_id:pid, p_media_type:rt==="video"?"video":"photo" }); if (!chg?.ok) { if (chg?.need_topup) openMpesaTopUpModal(); return showToast(chg?.error || "Need tokens."); } await loadPrivateUserData(); renderHeaderAuth(); openLightbox(await getSignedPrivateUrl(p), `${partner.name}'s ${rt}`, rt==="video"?"video":"photo", rt!=="video"); }));
        inboxBox.querySelectorAll("[data-zoom-chat]").forEach(i => i.addEventListener("click", () => openLightbox(i.getAttribute("data-zoom-chat"), "Private Photo", "photo", true)));
        inboxBox.querySelectorAll("[data-open-once]").forEach(b => b.addEventListener("click", async () => { const { data, error } = await sb.rpc("open_view_once_media", { p_message_id:b.getAttribute("data-open-once") }); if (error || !data?.ok) return showToast(data?.error || error?.message); openLightbox(await getSignedPrivateUrl(data.media_path), data.is_recipient?"View-Once (Expired)":"Sender Preview", data.media_type, false); await loadPrivateUserData(); renderDashboard(); }));
        inboxBox.querySelectorAll("[data-del-me]").forEach(b => b.addEventListener("click", () => deleteMessageForMe(b.getAttribute("data-del-me"), act.id)));
        inboxBox.querySelectorAll("[data-del-all]").forEach(b => b.addEventListener("click", () => openConfirmModal("Delete for Everyone?", "Remove for both of you?", () => deleteMessageForEveryone(b.getAttribute("data-del-all"), act.id))));
        inboxBox.querySelectorAll("[data-qm]").forEach(b => b.addEventListener("click", () => { state.replyingToMessage = b.getAttribute("data-qm"); renderDashboard(); }));
        on("cancelQBtn", "click", () => { state.replyingToMessage = null; renderDashboard(); });
        inboxBox.querySelectorAll("[data-ice]").forEach(b => b.addEventListener("click", () => { $("chatTextInput").value = b.getAttribute("data-ice"); $("chatTextInput").focus(); }));
        inboxBox.querySelectorAll("[data-unlock-media]").forEach(b => b.addEventListener("click", async () => { const { data } = await sb.rpc("unlock_media_message", { p_message_id:b.getAttribute("data-unlock-media") }); if (!data?.ok) { if (data?.need_topup) openMpesaTopUpModal(); return showToast(data?.error || "Need Paid Tokens."); } await loadPrivateUserData(); renderHeaderAuth(); renderDashboard(); checkLowTokensWarning(); }));
        if ($("inboxChatForm")) {
          on("chatMediaModeSelect", "change", () => { state.chatMediaMode = $("chatMediaModeSelect").value; });
          on("chatTextInput", "input", () => setDraft("inbox:"+act.id, $("chatTextInput").value));
          on("recordVoiceBtn", "click", toggleVoiceRecording);
          on("sendVoiceBtn", "click", async () => { const res = await sendPrivateMessage({ recipientId:pid, text:$("chatTextInput").value.trim(), viewMode:state.chatMediaMode, voiceBlob:state.pendingVoiceBlob, replyTo:state.replyingToMessage||"" }); if (res.ok) { state.pendingVoiceBlob=null; state.pendingVoiceUrl=null; state.replyingToMessage=null; renderDashboard(); } else showToast(res.error); });
          on("inboxChatForm", "submit", async e => { e.preventDefault(); const res = await sendPrivateMessage({ recipientId:pid, text:$("chatTextInput").value.trim(), replyTo:state.replyingToMessage||"" }); if (!res.ok) showToast(res.error); else { state.replyingToMessage=null; renderDashboard(); } });
          on("chatPhotoInput", "change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading photo..."); const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:await compressImageBlob(f), mediaType:"photo", viewMode:state.chatMediaMode }); if (!res.ok) showToast(res.error); else renderDashboard(); });
          on("chatVideoInput", "change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading video..."); const res = await sendPrivateMessage({ recipientId:pid, mediaBlob:f, mediaType:"video", viewMode:state.chatMediaMode }); if (!res.ok) showToast(res.error); else renderDashboard(); });
        }
      }
    }

    if (state.activeDashTab === "notifications") {
      const pend = state.photoRequests.filter(r => r.owner_id===uid && r.status==="pending");
      $("photoRequestsContainer").innerHTML = !pend.length ? "" : `<div class="settings-card"><h3>Pending Requests (${pend.length})</h3>${pend.map(r => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(r.requester_id)?.name||"Member")}</strong> requested ${r.req_type}</div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-vp="${r.requester_id}">View Profile</button><button type="button" class="btn-primary" data-ap="${r.id}" data-rq="${r.requester_id}" data-rt="${r.req_type}">Approve</button><button type="button" class="btn-ghost" data-dc="${r.id}">Decline</button></div></div>`).join("")}</div>`;
      $("photoRequestsContainer").querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp"))||{id:b.getAttribute("data-vp"),name:"Member"})));
      $("photoRequestsContainer").querySelectorAll("[data-ap]").forEach(b => b.addEventListener("click", () => approvePhotoRequest(b.getAttribute("data-ap"), b.getAttribute("data-rq"), b.getAttribute("data-rt"))));
      $("photoRequestsContainer").querySelectorAll("[data-dc]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").update({ status:"declined" }).eq("id", b.getAttribute("data-dc")); await loadPrivateUserData(); renderDashboard(); }));
      $("notificationsList").innerHTML = !state.notifications.length ? `<div class="section-empty-box"><p>No alerts.</p></div>` : "";
      state.notifications.forEach(n => { const r = document.createElement("div"); r.className = `dash-item${n.unread?" is-unread":""}`; r.innerHTML = `<div class="dash-item-main"><div class="dash-item-title">${escapeHtml(n.text)}</div><div class="dash-item-meta">${formatRelativeTime(n.created_at)}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-op>Open</button><button type="button" class="btn-ghost" data-dn>&times;</button></div>`; r.querySelector("[data-op]").addEventListener("click", async () => { await markNotifReadInMemoryAndDb(n); if (n.target_tab==="wave") { state.meetTab="wave"; return navigateTo("meet"); } if (n.ref_id && n.target_tab==="inbox") { state.activeThreadId=n.ref_id; state.mobileChatOpen=true; } switchDashTab(n.target_tab||"inbox"); renderDashboard(); }); r.querySelector("[data-dn]").addEventListener("click", async () => { state.notifications = state.notifications.filter(x => x.id!==n.id); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); await sb.from("notifications").delete().eq("id", n.id); }); $("notificationsList").appendChild(r); });
    }

    if (state.activeDashTab === "myintros") {
      const myI = state.introductions.filter(i => i.user_id === uid);
      $("myIntrosList").innerHTML = !myI.length ? `<div class="section-empty-box"><p>No intro yet.</p></div>` : myI.map(m => `<div class="dash-item"><div class="dash-item-main"><div class="dash-item-title">${escapeHtml(m.text)}</div><div class="dash-item-meta">${m.paused?"Paused":"Live"}</div></div><div class="dash-item-actions"><button type="button" class="btn-secondary" data-ed>Edit</button><button type="button" class="btn-secondary" data-ps="${m.id}" data-cur="${m.paused}">${m.paused?"Resume":"Pause"}</button><button type="button" class="btn-danger-soft" data-dl="${m.id}">Delete</button></div></div>`).join("");
      $("myIntrosList").querySelectorAll("[data-ed]").forEach(b => b.addEventListener("click", () => { state.meetTab="intros"; navigateTo("meet"); $("editExistingStoryBtn").click(); }));
      $("myIntrosList").querySelectorAll("[data-ps]").forEach(b => b.addEventListener("click", async () => { await sb.from("introductions").update({ paused:b.getAttribute("data-cur")!=="true" }).eq("id", b.getAttribute("data-ps")); await loadPublicData(); renderDashboard(); }));
      $("myIntrosList").querySelectorAll("[data-dl]").forEach(b => b.addEventListener("click", async () => { await sb.from("introductions").delete().eq("id", b.getAttribute("data-dl")); await loadPublicData(); renderDashboard(); }));
    }

    if (state.activeDashTab === "likesfavs") {
      $("likesCountInner").textContent = state.likesReceived.length; $("likesSentCountInner").textContent = state.myLikesSent.length; $("favsCountInner").textContent = state.myFavourites.size;
      const fill = (el, arr, empty) => { el.innerHTML = !arr.length ? `<div class="section-empty-box"><p>${empty}</p></div>` : arr.map(id => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(getMember(id)?.name||"Member")}</strong></div><button type="button" class="btn-secondary" data-vp="${id}">View</button></div>`).join(""); el.querySelectorAll("[data-vp]").forEach(b => b.addEventListener("click", () => openMemberProfileModal(getMember(b.getAttribute("data-vp"))||{id:b.getAttribute("data-vp"),name:"Member"}))); };
      fill($("likesReceivedList"), state.likesReceived.map(l=>l.liker_id), "No likes received."); fill($("likesSentList"), state.myLikesSent, "None yet."); fill($("favouritesList"), [...state.myFavourites], "None saved.");
      $("likesReceivedList").hidden = state.lfSubTab !== "likes"; $("likesSentList").hidden = state.lfSubTab !== "sent"; $("favouritesList").hidden = state.lfSubTab !== "favs";
    }

    if (state.activeDashTab === "media") {
      const gal = state.user.gallery_paths || ["","",""];
      $("galleryProfilePreview").innerHTML = ownAv ? `<img src="${ownAv}"/>` : escapeHtml(state.user.name.slice(0,2).toUpperCase());
      $("removeProfPicBtn").hidden = !state.user.profile_photo_path; $("profPicVisibilitySelect").value = state.user.profile_pic_visibility || "request";
      $("galleryCountLabel").textContent = `${gal.filter(Boolean).length} / 3 uploaded`;
      const galUrls = await Promise.all([0,1,2].map(i => gal[i] ? getSignedPrivateUrl(gal[i]) : Promise.resolve("")));
      $("gallerySlotsContainer").innerHTML = "";
      [0,1,2].forEach(i => {
        const s = galUrls[i], c = document.createElement("div"); c.className = "vault-card";
        c.innerHTML = `<strong>Photo ${i+1}</strong>${s?`<img src="${s}" class="vault-thumb"/>`:`<div class="vault-thumb" style="display:grid;place-items:center;font-size:.76rem;">Empty</div>`}<label class="btn-secondary" style="text-align:center;cursor:pointer;">Upload<input type="file" accept="image/*" data-gs="${i}" hidden/></label>${s?`<button type="button" class="btn-danger-soft" data-gd="${i}">Remove</button>`:""}`;
        c.querySelector(`[data-gs="${i}"]`).addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading..."); const nx = [...gal]; nx[i] = await uploadToBucket("nia-private", `${uid}/gal_${i}_${Date.now()}.jpg`, await compressImageBlob(f)); await upProf({ gallery_paths:nx }); await loadPrivateUserData(); renderDashboard(); showToast("Photo uploaded!"); });
        c.querySelector(`[data-gd="${i}"]`)?.addEventListener("click", async () => { const nx = [...gal]; nx[i] = ""; await upProf({ gallery_paths:nx }); await loadPrivateUserData(); renderDashboard(); });
        $("gallerySlotsContainer").appendChild(c);
      });
      $("myPrivateVideoBox").innerHTML = state.user.private_video_path ? `<button type="button" class="btn-secondary" id="playMyVidBtn">Preview My Video</button> <button type="button" class="btn-danger-soft" id="rmMyVidBtn">Remove</button>` : `<label class="btn-secondary" style="display:inline-block;cursor:pointer;">Upload Private Video<input type="file" id="myVidInput" accept="video/*" hidden/></label>`;
      on("myVidInput", "change", async e => { const f = e.target.files[0]; if (!f) return; showToast("Uploading video..."); await upProf({ private_video_path: await uploadToBucket("nia-private", `${uid}/vid_${Date.now()}.mp4`, f, f.type||"video/mp4") }); await loadPrivateUserData(); renderDashboard(); showToast("Uploaded!"); });
      on("playMyVidBtn", "click", async () => openLightbox(await getSignedPrivateUrl(state.user.private_video_path), "My Private Video", "video", false));
      on("rmMyVidBtn", "click", async () => { await upProf({ private_video_path:"" }); await loadPrivateUserData(); renderDashboard(); });
      const ap = state.photoRequests.filter(r => r.owner_id===uid && r.status==="approved"), swm = state.photoRequests.filter(r => r.requester_id===uid && r.status==="approved");
      $("revokeAllPhotosBtn").hidden = !ap.length; $("approvedViewersList").innerHTML = !ap.length ? `<p class="field-hint">None approved.</p>` : ap.map(r => `<div class="dash-item"><span>${escapeHtml(getMember(r.requester_id)?.name||"Member")} · ${r.req_type}</span><button type="button" class="btn-danger-soft" data-rv="${r.id}">Revoke</button></div>`).join("");
      $("approvedViewersList").querySelectorAll("[data-rv]").forEach(b => b.addEventListener("click", async () => { await sb.from("photo_requests").delete().eq("id", b.getAttribute("data-rv")); await loadPrivateUserData(); renderDashboard(); }));
      $("sharedWithMeList").innerHTML = !swm.length ? `<p class="field-hint">No approved media shared with you yet.</p>` : swm.map(r => `<div class="dash-item"><span><strong>${escapeHtml(getMember(r.owner_id)?.name||"Member")}</strong> · ${r.req_type}</span><button type="button" class="btn-primary" data-sw="${r.owner_id}" data-st="${r.req_type}">Open${state.user.gender==="male"?(r.req_type==="video"?" (5 Tokens)":" (3 Tokens)"):""}</button></div>`).join("");
      $("sharedWithMeList").querySelectorAll("[data-sw]").forEach(b => b.addEventListener("click", async () => { const oid = b.getAttribute("data-sw"), rt = b.getAttribute("data-st"), { data: fp } = await sb.from("profiles").select("profile_photo_path,gallery_paths,private_video_path").eq("id", oid).single(); const p = rt==="profile"?fp?.profile_photo_path:rt==="video"?fp?.private_video_path:(fp?.gallery_paths||[]).find(Boolean); if (!p) return showToast("Not uploaded yet."); const { data: chg } = await sb.rpc("charge_profile_media_view", { p_owner_id:oid, p_media_type:rt==="video"?"video":"photo" }); if (!chg?.ok) { if (chg?.need_topup) openMpesaTopUpModal(); return showToast(chg?.error || "Need Paid Tokens."); } await loadPrivateUserData(); renderHeaderAuth(); openLightbox(await getSignedPrivateUrl(p), rt, rt==="video"?"video":"photo", rt!=="video"); }));
    }

    if (state.activeDashTab === "settings") {
      const ha = state.user.hidden_areas || []; $("hiddenAreasChips").innerHTML = !ha.length ? `<span class="field-hint">Not hiding in any area.</span>` : ha.map(a => `<span class="area-chip">${escapeHtml(a)} <button type="button" data-rh="${escapeHtml(a)}">&times;</button></span>`).join("");
      $("hiddenAreasChips").querySelectorAll("[data-rh]").forEach(b => b.addEventListener("click", async () => { await upProf({ hidden_areas:ha.filter(x => x !== b.getAttribute("data-rh")) }); await loadPrivateUserData(); renderDashboard(); }));
      $("profName").value = state.user.name; $("profAge").value = state.user.age; $("profGender").value = state.user.gender; $("profArea").value = state.user.area || "";
      $("verificationStatusBox").innerHTML = state.user.verification_status === "verified" ? `<span class="verified-pill">&#10003; Verified Member</span>` : `<span class="unverified-pill">${escapeHtml(state.user.verification_status)}</span>`;
      $("toggleAllowWaves").checked = state.user.allow_waves !== false; $("togglePauseAllDiscovery").checked = Boolean(state.user.paused_all); $("toggleHideNearby").checked = Boolean(state.user.hide_from_nearby); $("toggleAllowNearby").checked = state.user.allow_nearby_discovery !== false; $("toggleShowOnline").checked = state.user.show_online_status !== false; $("toggleShowLastSeen").checked = state.user.show_last_seen !== false; $("toggleAdultMedia").checked = Boolean(state.user.adult_media_confirmed); $("whoCanInitiateSelect").value = state.user.who_can_initiate || "anyone";
      const np = state.user.notif_prefs || { msg:true, likes:true, reqs:true, calls:true, waves:true };
      [["Msg","msg"],["Likes","likes"],["Reqs","reqs"],["Calls","calls"],["Waves","waves"]].forEach(([e, k]) => { $(`prefNotif${e}`).checked = np[k] !== false; });
      $("blockedMembersContainer").innerHTML = !state.myBlocks.size ? `<div class="field-hint">No blocked members.</div>` : [...state.myBlocks].map(b => `<div class="dash-item"><span>Blocked: ${escapeHtml(getMember(b)?.name||"Member")}</span><button type="button" class="btn-secondary" data-ub="${b}">Unblock</button></div>`).join("");
      $("blockedMembersContainer").querySelectorAll("[data-ub]").forEach(b => b.addEventListener("click", () => unblockMember(b.getAttribute("data-ub"))));
      $("techIssuesHistory").innerHTML = state.techIssues.map(t => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(t.issue_type)}</strong> · ${escapeHtml(t.status)}</div></div>`).join("");
    }
  }

  on("profPicInput", "change", async e => { const f = e.target.files[0]; if (!f || !state.user) return; showToast("Uploading photo..."); await upProf({ profile_photo_path: await uploadToBucket(state.user.profile_pic_visibility==="nearby"?"nia-public":"nia-private", `${state.user.id}/avatar_${Date.now()}.jpg`, await compressImageBlob(f)) }); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); showToast("Saved!"); });
  on("removeProfPicBtn", "click", async () => { await upProf({ profile_photo_path:"" }); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); });
  on("profPicVisibilitySelect", "change", async () => {
    if (!state.user) return; const nv = $("profPicVisibilitySelect").value, ov = state.user.profile_pic_visibility || "request"; let np = state.user.profile_photo_path || "";
    if (np && nv !== ov) { try { showToast("Moving photo..."); const url = ov==="nearby"?getPublicMediaUrl(np):await getSignedPrivateUrl(np), blob = await (await fetch(url)).blob(); np = await uploadToBucket(nv==="nearby"?"nia-public":"nia-private", `${state.user.id}/avatar_${Date.now()}.jpg`, blob, blob.type||"image/jpeg"); } catch {} }
    await upProf({ profile_pic_visibility:nv, profile_photo_path:np }); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderDashboard(); showToast(nv==="nearby"?"Visible on People Near You!":"Upon Request Only!");
  });
  on("revokeAllPhotosBtn", "click", async () => { await sb.from("photo_requests").delete().eq("owner_id", state.user.id); await loadPrivateUserData(); renderDashboard(); });
  on("addHiddenAreaBtn", "click", async () => { const v = $("hiddenAreasInput").value.trim(); if (!v || !state.user) return; await upProf({ hidden_areas:[...new Set([...(state.user.hidden_areas||[]), v])] }); $("hiddenAreasInput").value = ""; await loadPrivateUserData(); renderDashboard(); showToast(`Hidden in ${v}.`); });
  on("detectProfileAreaBtn", "click", () => navigator.geolocation?.getCurrentPosition(async pos => { const rev = await G.reverseGeocode(pos.coords.latitude, pos.coords.longitude); $("profArea").value = rev.area || ""; await sb.rpc("upsert_my_location", { p_lat:pos.coords.latitude, p_lng:pos.coords.longitude }); showToast(`Detected: ${rev.area||"Nairobi"}. Tap Save.`); }));
  on("editProfileForm", "submit", async e => { e.preventDefault(); await upProf({ name:$("profName").value.trim(), age:parseInt($("profAge").value,10), gender:$("profGender").value, area:$("profArea").value.trim() }); await Promise.all([loadPrivateUserData(), loadPublicData()]); renderHeaderAuth(); renderDashboard(); showToast("Saved!"); });
  ["toggleAllowWaves","togglePauseAllDiscovery","toggleHideNearby","toggleAllowNearby","toggleShowOnline","toggleShowLastSeen","toggleAdultMedia","whoCanInitiateSelect"].forEach(id => on(id, "change", async () => { await upProf({ allow_waves:$("toggleAllowWaves").checked, paused_all:$("togglePauseAllDiscovery").checked, hide_from_nearby:$("toggleHideNearby").checked, allow_nearby_discovery:$("toggleAllowNearby").checked, show_online_status:$("toggleShowOnline").checked, show_last_seen:$("toggleShowLastSeen").checked, adult_media_confirmed:$("toggleAdultMedia").checked, who_can_initiate:$("whoCanInitiateSelect").value }); await Promise.all([loadPrivateUserData(), loadPublicData()]); showToast("Saved."); }));
  ["prefNotifMsg","prefNotifLikes","prefNotifReqs","prefNotifCalls","prefNotifWaves"].forEach(id => on(id, "change", async () => { if (!state.user) return; const np = { msg:$("prefNotifMsg").checked, likes:$("prefNotifLikes").checked, reqs:$("prefNotifReqs").checked, calls:$("prefNotifCalls").checked, waves:$("prefNotifWaves").checked }; await upProf({ notif_prefs:np }); state.user.notif_prefs = np; showToast("Alert preferences saved."); }));
  on("changePwForm", "submit", async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password:$("newPwInput").value }); if (error) showToast(error.message); else { e.target.reset(); showToast("Password updated!"); } });
  on("techIssueForm", "submit", async e => { e.preventDefault(); await sb.from("tech_issues").insert({ reporter_id:state.user.id, issue_type:$("techIssueType").value, description:$("techIssueDesc").value.trim() }); $("techIssueDesc").value = ""; await loadPrivateUserData(); renderDashboard(); showToast("Submitted."); });
  on("takeBreakBtn", "click", () => openConfirmModal("Take a Break?", "Hides you until you resume.", async () => { await Promise.all([upProf({ on_break:true, is_online:false }), sb.from("introductions").update({ paused:true }).eq("user_id", state.user.id)]); performSignOut(); }));
  on("deleteAccountBtn", "click", () => openConfirmModal("Delete Account?", "Hides profile & submits deletion request.", async () => { await Promise.all([sb.from("deletion_requests").insert({ user_id:state.user.id, email:state.user.email, reason:$("deleteReasonSelect").value }), upProf({ is_suspended:true, paused_all:true })]); performSignOut(); }));
  on("markAllNotifsReadBtn", "click", async () => { state.notifications.forEach(n => { n.unread = false; }); renderHeaderAuth(); updateBottomNavBadges(); renderDashboard(); await sb.from("notifications").update({ unread:false }).eq("user_id", state.user.id); });
  on("clearReadNotifsBtn", "click", async () => { state.notifications = state.notifications.filter(n => n.unread); renderDashboard(); await sb.from("notifications").delete().eq("user_id", state.user.id).eq("unread", false); });

  /* ADMIN QUEUE */
  on("adminBackDashBtn", "click", () => navigateTo("dashboard")); on("adminSignOutBtn", "click", performSignOut);
  document.querySelectorAll("[data-adm-tab]").forEach(b => b.addEventListener("click", () => { state.adminTab = b.getAttribute("data-adm-tab"); document.querySelectorAll("[data-adm-tab]").forEach(x => x.classList.toggle("is-active", x === b)); ["verif","reports","tech","contact"].forEach(k => $(`adm${k[0].toUpperCase()+k.slice(1)}List`).hidden = k !== state.adminTab); }));
  async function loadAndRenderAdmin() {
    if (!state.user?.is_admin) return;
    const [{ data: verifs }, { data: reps }, { data: techs }, { data: contacts }] = await Promise.all([sb.from("profiles").select("*").eq("verification_status","pending"), sb.from("moderation_reports").select("*").order("created_at",{ ascending:false }), sb.from("tech_issues").select("*").order("created_at",{ ascending:false }), sb.from("contact_messages").select("*").order("created_at",{ ascending:false })]);
    $("admVerifCnt").textContent = (verifs||[]).length; $("admRepCnt").textContent = (reps||[]).length; $("admTechCnt").textContent = (techs||[]).length; $("admContactCnt").textContent = (contacts||[]).length;
    const urls = await Promise.all((verifs||[]).map(v => v.verif_doc_path ? getSignedPrivateUrl(v.verif_doc_path) : Promise.resolve("")));
    $("admVerifList").innerHTML = !(verifs||[]).length ? `<div class="section-empty-box"><p>No pending verifications.</p></div>` : "";
    (verifs||[]).forEach((v, idx) => { const isVid = String(v.verif_doc_path||"").endsWith(".webm"), c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(v.name)}, ${v.age} · ${escapeHtml(v.verif_phone)}</strong>${urls[idx]?(isVid?`<video src="${urls[idx]}" controls style="width:160px;height:140px;border-radius:10px;margin-top:6px;display:block;background:#000;"></video>`:`<img src="${urls[idx]}" style="width:110px;height:110px;object-fit:cover;border-radius:10px;margin-top:6px;display:block;"/>`):""}</div><div class="dash-item-actions"><button type="button" class="btn-primary" data-ap>Approve</button><button type="button" class="btn-danger-soft" data-rj>Reject</button></div>`; c.querySelector("[data-ap]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:true }); loadAndRenderAdmin(); showToast("Approved!"); }); c.querySelector("[data-rj]").addEventListener("click", async () => { await sb.rpc("admin_review_verification", { p_target_id:v.id, p_approve:false }); loadAndRenderAdmin(); showToast("Rejected."); }); $("admVerifList").appendChild(c); });
    $("admReportsList").innerHTML = !(reps||[]).length ? `<div class="section-empty-box"><p>No reports.</p></div>` : "";
    (reps||[]).forEach(r => { const c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(r.ref)} · ${escapeHtml(r.reason)}</strong><div class="dash-item-meta">${escapeHtml(r.display_label)} (${escapeHtml(r.target_type)}) — ${escapeHtml(r.explanation||"")}</div></div><div class="dash-item-actions"><span class="cat-pill">${escapeHtml(r.status)}</span><button type="button" class="btn-secondary" data-ds>Dismiss</button><button type="button" class="btn-danger-soft" data-dc>Delete Post</button><button type="button" class="btn-danger-soft" data-sp>Suspend</button></div>`; c.querySelector("[data-ds]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"dismiss" }); loadAndRenderAdmin(); }); c.querySelector("[data-dc]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"delete_content" }); loadAndRenderAdmin(); showToast("Deleted."); }); c.querySelector("[data-sp]").addEventListener("click", async () => { await sb.rpc("admin_moderate_report", { p_report_id:r.id, p_action:"suspend" }); loadAndRenderAdmin(); showToast("Suspended."); }); $("admReportsList").appendChild(c); });
    $("admTechList").innerHTML = !(techs||[]).length ? `<div class="section-empty-box"><p>No tech issues.</p></div>` : "";
    (techs||[]).forEach(t => { const c = document.createElement("div"); c.className = "dash-item"; c.innerHTML = `<div class="dash-item-main"><strong>${escapeHtml(t.issue_type)}</strong><div class="dash-item-meta">${escapeHtml(t.description||"")}</div></div><div class="dash-item-actions"><span class="cat-pill">${escapeHtml(t.status)}</span><button type="button" class="btn-primary" data-rs>Resolve</button></div>`; c.querySelector("[data-rs]").addEventListener("click", async () => { await sb.from("tech_issues").update({ status:"resolved" }).eq("id", t.id); loadAndRenderAdmin(); }); $("admTechList").appendChild(c); });
    $("admContactList").innerHTML = !(contacts||[]).length ? `<div class="section-empty-box"><p>No contact messages.</p></div>` : (contacts||[]).map(c => `<div class="dash-item"><div class="dash-item-main"><strong>${escapeHtml(c.name)} (${escapeHtml(c.email)})</strong><div class="dash-item-meta">${escapeHtml(c.message)}</div></div></div>`).join("");
  }

  async function initApp() {
    populateLocationsUI(); hydratePublicFromCache();
    const initial = location.hash==="#mingle"?"mingle":["intros","nearby","wave"].includes(location.hash.slice(1))?"meet":"home";
    if (location.hash.startsWith("#mingle=")) { state.activeMingleId = location.hash.replace("#mingle=",""); navigateTo("mingle", null, true); }
    else navigateTo(initial, null, true);
    sb.auth.onAuthStateChange(e => { if (e === "PASSWORD_RECOVERY") $("recoverySetPwModal").classList.add("is-open"); });
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) { await hydrateSignedInUser(session.user); if (location.hash==="#dashboard") { state.dashMobileMenu=true; navigateTo("dashboard",null,true); } else if (location.hash==="#admin"&&state.user?.is_admin) navigateTo("admin",null,true); }
    else { await loadPublicData(); state.onRefreshUI(); }
  }
  initApp();
})();

