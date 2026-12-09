function esc(val) {
  const s = val == null ? "" : String(val);
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function starsStr(rating) {
  if (!rating) return "No reviews yet";
  const full = Math.round(rating);
  return `${"★".repeat(full)}${"☆".repeat(Math.max(0, 5 - full))} (${rating})`;
}

function safeUrl(raw) {
  const s = (raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(s)) return `https://${s}`;
  return "";
}

const App = {
  user: null,
  skills: [],
  students: [],
  view: "matchmaker",
  activeProjectId: null,
  activeProjectTab: "overview",
  activeChat: null, // { type: 'project'|'dm', id: number, title: string }
  chatPollTimer: null,
  bgPollTimer: null,
  chatStream: null,
  chatChannel: null,
  chatThreads: { projectThreads: [], dmThreads: [] },
  unreadBySender: {},
  unreadByProject: {},
  _lastFeedKey: null,
  _lastWsFeedKey: null,
  _notifiedMessageIds: new Set(),
  _knownMaxMsgId: 0,
  pendingInvitesCount: 0,
  unreadChatCount: 0,

  _isTabFocused() {
    return typeof document !== "undefined" && !document.hidden && document.hasFocus();
  },

  async init() {
    try {
      const path = window.location.pathname;
      if (path === "/my-projects") this.view = "my-projects";
      else if (path === "/profile") this.view = "profile";

      const [meRes, skillsRes, studentsRes] = await Promise.all([
        API.me(),
        API.listSkills(),
        API.listStudents(),
      ]);
      this.user = meRes.user;
      this.skills = skillsRes.skills || [];
      this.students = studentsRes.students || [];
      this._initBroadcastChannel();
      await Promise.all([this.refreshInviteCount(), this.refreshChatBadge(true)]);
      this.startBgPolling();
      this.startChatStream();
      this.renderAuthControls();
      this.syncNavHighlight();
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async refreshUser() {
    const [meRes, studentsRes] = await Promise.all([
      API.me(),
      API.listStudents(),
    ]);
    this.user = meRes.user;
    this.students = studentsRes.students || this.students;
    this._notifiedMessageIds.clear();
    this._knownMaxMsgId = 0;
    await Promise.all([this.refreshInviteCount(), this.refreshChatBadge(true)]);
    this.startBgPolling();
    this.startChatStream();
    this.renderAuthControls();
  },

  _initBroadcastChannel() {
    if (this.chatChannel || typeof BroadcastChannel === "undefined") return;
    try {
      this.chatChannel = new BroadcastChannel("skillsphere_chat");
      this.chatChannel.onmessage = (event) => {
        const data = event.data;
        if (!this.user || !data || data.sender_id === this.user.id) return;
        const isForMe =
          (data.thread_type === "dm" && data.recipient_id === this.user.id) ||
          data.thread_type === "project";
        if (isForMe) {
          this.handleIncomingMessageEvent(data);
        }
      };
    } catch (_) {
      /* ignore if BroadcastChannel unavailable */
    }
  },

  _broadcastChatMessage(payload) {
    if (!this.chatChannel) return;
    try {
      this.chatChannel.postMessage(payload);
    } catch (_) {
      /* ignore */
    }
  },

  startChatStream() {
    this.stopChatStream();
    if (!this.user || typeof EventSource === "undefined") return;
    const token = API.getToken();
    const url = token
      ? `/api/chat/stream?token=${encodeURIComponent(token)}`
      : "/api/chat/stream";
    const es = new EventSource(url);
    es.onmessage = (e) => {
      if (!e.data || !this.user) return;
      try {
        const data = JSON.parse(e.data);
        if (data.event === "new_message" && data.message?.sender_id !== this.user.id) {
          this.handleIncomingMessageEvent(data);
        } else if (data.event === "join_request" && data.sender_id !== this.user.id) {
          this.handleIncomingJoinRequestEvent(data);
        }
      } catch (_) {
        /* ignore */
      }
    };
    this.chatStream = es;
  },

  stopChatStream() {
    if (this.chatStream) {
      this.chatStream.close();
      this.chatStream = null;
    }
  },

  async handleIncomingMessageEvent(ev) {
    if (!this.user || !ev?.message) return;
    const msg = ev.message;
    const isViewingActive =
      this._isTabFocused() &&
      ((this.view === "messages" &&
        this.activeChat?.type === ev.thread_type &&
        this.activeChat?.id === ev.thread_id) ||
        (this.view === "workspace" &&
          this.activeProjectTab === "chat" &&
          ev.thread_type === "project" &&
          this.activeProjectId === ev.thread_id));

    if (!isViewingActive) {
      this.showMessageNotification(ev);
    }

    if (this.view === "messages") {
      await this.refreshHubChat(true);
    } else if (
      this.view === "workspace" &&
      this.activeProjectTab === "chat" &&
      ev.thread_type === "project" &&
      this.activeProjectId === ev.thread_id
    ) {
      await this.pollWsChat(ev.thread_id);
    } else {
      await this.refreshChatBadge(false);
    }
  },

  async handleIncomingJoinRequestEvent(ev) {
    if (!this.user || !ev?.join_request) return;
    await this.refreshInviteCount();
    this.playNotificationTone();
    const jr = ev.join_request;
    const box = document.getElementById("toast-container");
    if (box) {
      const el = document.createElement("div");
      el.className = "msg-toast";
      const title =
        ev.kind === "invite"
          ? `${jr.project_lead_name || ev.sender_name} invited you to ${jr.project_title}`
          : `${jr.user_name} requested to join ${jr.project_title}`;
      el.innerHTML = `
        <div class="avatar avatar-sm" style="background:${esc(jr.user_avatar_color || "#b94262")}">${esc(jr.user_initials || "PR")}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;font-size:0.83rem">${esc(title)}</div>
          <div class="muted" style="font-size:0.78rem;margin-bottom:0.4rem">Role: ${esc(jr.proposed_role || "Contributor")}</div>
          <div class="row-gap">
            <button class="btn btn-primary btn-sm" style="padding:0.2rem 0.65rem;font-size:0.74rem" data-open-req>View in My Profile</button>
            <button class="btn btn-sm" style="padding:0.2rem 0.55rem;font-size:0.74rem" data-dismiss>Dismiss</button>
          </div>
        </div>
      `;
      el.querySelector("[data-open-req]").onclick = () => {
        el.remove();
        this.navigate("profile");
      };
      el.querySelector("[data-dismiss]").onclick = () => el.remove();
      box.appendChild(el);
      setTimeout(() => el.remove(), 8000);
    }
    if (this.view === "profile") {
      this.renderProfile(document.getElementById("main-content"));
    }
  },

  onTabBecameActive() {
    if (!this.user) return;
    if (this.view === "messages") {
      this.refreshHubChat(true).then(() => {
        if (this.activeChat && this._isTabFocused()) {
          API.markThreadRead(this.activeChat.type, this.activeChat.id)
            .then(() => this._clearLocalThreadUnread(this.activeChat.type, this.activeChat.id))
            .catch(() => {});
        }
      });
    } else if (this.view === "workspace" && this.activeProjectTab === "chat" && this.activeProjectId) {
      this.pollWsChat(this.activeProjectId);
    } else {
      this.refreshChatBadge(false);
    }
  },

  startBgPolling() {
    if (this.bgPollTimer) {
      clearInterval(this.bgPollTimer);
      this.bgPollTimer = null;
    }
    if (!this.user) return;
    this.bgPollTimer = setInterval(() => {
      if (!this.user) return;
      this.refreshInviteCount();
      if (this.view !== "messages") {
        this.refreshChatBadge(false);
      }
    }, 5000);
  },

  clearChatSession() {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
    this.stopChatStream();
    this.activeChat = null;
    this.chatThreads = { projectThreads: [], dmThreads: [] };
    this.unreadBySender = {};
    this.unreadByProject = {};
    this._lastFeedKey = null;
    this._lastWsFeedKey = null;
  },

  _syncUnreadMaps(projectThreads = [], dmThreads = []) {
    const bySender = {};
    for (const t of dmThreads) {
      if (t.unread_count > 0) bySender[t.id] = t.unread_count;
    }
    const byProject = {};
    for (const t of projectThreads) {
      if (t.unread_count > 0) byProject[t.id] = t.unread_count;
    }
    this.unreadBySender = bySender;
    this.unreadByProject = byProject;
    this.syncProfileUnreadBadges();
  },

  syncProfileUnreadBadges() {
    document.querySelectorAll("[data-wa-avatar-uid]").forEach((wrap) => {
      const uid = Number(wrap.getAttribute("data-wa-avatar-uid"));
      const count = this.unreadBySender[uid] || 0;
      const existing = wrap.querySelector(".wa-badge");
      if (count > 0) {
        if (existing) {
          existing.textContent = `💬 ${count}`;
          existing.title = `${count} unread message(s) — click to open`;
        } else {
          const badge = document.createElement("span");
          badge.className = "wa-badge";
          badge.title = `${count} unread message(s) — click to open`;
          badge.textContent = `💬 ${count}`;
          badge.onclick = (e) => {
            e.stopPropagation();
            this.openDm(uid);
          };
          wrap.appendChild(badge);
        }
      } else if (existing) {
        existing.remove();
      }
    });

    document.querySelectorAll("[data-wa-btn-uid]").forEach((btn) => {
      const uid = Number(btn.getAttribute("data-wa-btn-uid"));
      const count = this.unreadBySender[uid] || 0;
      const existing = btn.querySelector(".wa-btn-pill");
      if (count > 0) {
        if (existing) existing.textContent = count;
        else {
          const pill = document.createElement("span");
          pill.className = "wa-btn-pill";
          pill.textContent = count;
          btn.appendChild(pill);
        }
      } else if (existing) {
        existing.remove();
      }
    });
  },

  renderAvatarWithBadge(u, sizeClass = "") {
    if (!u) return "";
    const count = this.unreadBySender[u.id] || 0;
    const cls = sizeClass ? `avatar ${sizeClass}` : "avatar";
    return `
      <div class="avatar-wrap" data-wa-avatar-uid="${u.id}">
        <div class="${cls}" style="background:${esc(u.avatar_color || "#4f46e5")}">${esc(u.initials || "SS")}</div>
        ${
          count > 0
            ? `<span class="wa-badge" title="${count} unread message(s) — click to open" onclick="event.stopPropagation(); App.openDm(${u.id})">💬 ${count}</span>`
            : ""
        }
      </div>
    `;
  },

  setChatBadge(count) {
    this.unreadChatCount = Number(count) || 0;
    const badge = document.getElementById("nav-chat-badge");
    if (badge) {
      badge.textContent = this.unreadChatCount;
      badge.classList.toggle("hidden", this.unreadChatCount === 0);
    }
    const base = "SkillSphere — Student Collaboration & Project Marketplace";
    document.title = this.unreadChatCount > 0 ? `(${this.unreadChatCount}) ${base}` : base;
  },

  _checkThreadsForNewNotifications(projectThreads, dmThreads, suppressToast = false) {
    const all = [
      ...dmThreads.map((t) => ({ thread_type: "dm", thread_id: t.id, thread_title: t.name, ...t })),
      ...projectThreads.map((t) => ({ thread_type: "project", thread_id: t.id, thread_title: t.name, ...t })),
    ];
    let maxId = this._knownMaxMsgId;
    for (const t of all) {
      const m = t.last_message;
      if (!m) continue;
      if (m.id > maxId) maxId = m.id;
      if (suppressToast) {
        this._notifiedMessageIds.add(m.id);
        continue;
      }
      if (
        t.unread_count > 0 &&
        m.sender_id !== this.user.id &&
        m.id > this._knownMaxMsgId &&
        !this._notifiedMessageIds.has(m.id)
      ) {
        const isViewing =
          this._isTabFocused() &&
          this.view === "messages" &&
          this.activeChat?.type === t.thread_type &&
          this.activeChat?.id === t.thread_id;
        if (!isViewing) {
          this.showMessageNotification({
            thread_type: t.thread_type,
            thread_id: t.thread_id,
            thread_title: t.thread_title,
            message: m,
          });
        }
      }
    }
    this._knownMaxMsgId = maxId;
  },

  async refreshChatBadge(isInitial = false) {
    if (!this.user) {
      this.setChatBadge(0);
      this._syncUnreadMaps([], []);
      return;
    }
    try {
      const data = await API.listThreads();
      const projectThreads = data.project_threads || [];
      const dmThreads = data.dm_threads || [];
      this._syncUnreadMaps(projectThreads, dmThreads);
      this.setChatBadge(data.total_unread || 0);
      this._checkThreadsForNewNotifications(projectThreads, dmThreads, isInitial);
    } catch (_) {
      /* ignore */
    }
  },

  async refreshInviteCount() {
    if (!this.user) {
      this.pendingInvitesCount = 0;
      const badge = document.getElementById("nav-invite-badge");
      if (badge) badge.classList.add("hidden");
      return;
    }
    try {
      const data = await API.myJoinRequests();
      const pendingInvites = (data.my_requests || []).filter(
        (r) => r.kind === "invite" && r.status === "pending"
      ).length;
      const incoming = (data.incoming_requests || []).length;
      this.pendingInvitesCount = pendingInvites + incoming;
      const badge = document.getElementById("nav-invite-badge");
      if (badge) {
        badge.textContent = this.pendingInvitesCount;
        badge.classList.toggle("hidden", this.pendingInvitesCount === 0);
      }
    } catch (_) {
      /* ignore */
    }
  },

  toast(msg, isError = false) {
    const box = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = `toast ${isError ? "toast-error" : ""}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  },

  playNotificationTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.06, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.17);
      });
    } catch (_) {
      /* ignore audio autoplay blocks */
    }
  },

  showMessageNotification(ev) {
    const msg = ev?.message;
    if (!msg || this._notifiedMessageIds.has(msg.id)) return;
    this._notifiedMessageIds.add(msg.id);
    if (msg.id > this._knownMaxMsgId) this._knownMaxMsgId = msg.id;

    this.playNotificationTone();

    const box = document.getElementById("toast-container");
    if (box) {
      const el = document.createElement("div");
      el.className = "msg-toast";
      const headerText =
        ev.thread_type === "project"
          ? `${msg.sender_name} in #${ev.thread_title || "Team Chat"}`
          : `New message from ${msg.sender_name}`;
      el.innerHTML = `
        <div class="avatar avatar-sm" style="background:${esc(msg.sender_color || "#4f46e5")}">${esc(msg.sender_initials || "SS")}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;font-size:0.83rem">${esc(headerText)}</div>
          <div class="muted" style="font-size:0.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:0.4rem">${esc(msg.content)}</div>
          <div class="row-gap">
            <button class="btn btn-primary btn-sm" style="padding:0.2rem 0.65rem;font-size:0.74rem" data-open-chat>Open Chat</button>
            <button class="btn btn-sm" style="padding:0.2rem 0.55rem;font-size:0.74rem" data-dismiss>Dismiss</button>
          </div>
        </div>
      `;
      el.querySelector("[data-open-chat]").onclick = () => {
        el.remove();
        this.openNotificationChat(ev.thread_type, ev.thread_id, ev.thread_title || msg.sender_name);
      };
      el.querySelector("[data-dismiss]").onclick = () => el.remove();
      box.appendChild(el);
      setTimeout(() => el.remove(), 7500);
    }

    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      document.hidden
    ) {
      try {
        const title =
          ev.thread_type === "project"
            ? `${msg.sender_name} (#${ev.thread_title || "Team Chat"})`
            : `Message from ${msg.sender_name}`;
        const n = new Notification(title, { body: msg.content });
        n.onclick = () => {
          window.focus();
          this.openNotificationChat(ev.thread_type, ev.thread_id, ev.thread_title || msg.sender_name);
          n.close();
        };
      } catch (_) {
        /* ignore */
      }
    }
  },

  openNotificationChat(type, id, title) {
    this.navigate("messages", {
      chat: { type, id: Number(id), title: title || (type === "project" ? "Team Channel" : "Student") },
    });
  },

  async requestDesktopNotifications() {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        this.toast("Desktop message alerts enabled!");
      }
      if (this.view === "messages") {
        this.renderMessages(document.getElementById("main-content"));
      }
    } catch (_) {
      /* ignore */
    }
  },

  openModal(html) {
    document.getElementById("modal-body").innerHTML = html;
    document.getElementById("modal-root").classList.remove("hidden");
  },

  closeModal() {
    document.getElementById("modal-root").classList.add("hidden");
    document.getElementById("modal-body").innerHTML = "";
  },

  syncNavHighlight() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const target = btn.dataset.view;
      const isMatch =
        target === this.view ||
        (this.view === "workspace" && target === "marketplace") ||
        (this.view === "my-projects" && target === "profile");
      btn.classList.toggle("active", isMatch);
    });
  },

  navigate(view, opts = {}) {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
    this.view = view;
    if (opts.projectId) this.activeProjectId = opts.projectId;
    if (opts.projectTab) this.activeProjectTab = opts.projectTab;
    if (opts.chat) {
      this.activeChat = opts.chat;
      this._explicitChatNav = true;
    } else if (view === "messages") {
      this._explicitChatNav = false;
    }

    if (!opts.skipHistory) {
      const targetPath =
        view === "my-projects" ? "/my-projects" : view === "profile" ? "/profile" : "/";
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ view }, "", targetPath);
      }
    }

    this.syncNavHighlight();
    this.render();
  },

  renderAuthControls() {
    const el = document.getElementById("auth-controls");
    if (!this.user) {
      el.innerHTML = `
        <button class="btn btn-sm" onclick="App.showAuthModal('login')">Sign In</button>
        <button class="btn btn-primary btn-sm" onclick="App.showAuthModal('register')">Join SkillSphere</button>
      `;
      return;
    }
    const demoStudents = this.students.filter((s) => s.is_demo);
    el.innerHTML = `
      <select class="select" style="padding:0.35rem 0.6rem;font-size:0.8rem" onchange="App.switchPersona(this.value)" title="Switch Account">
        ${
          !this.user.is_demo
            ? `<option value="" selected>${esc(this.user.name)} (Signed In)</option>`
            : ""
        }
        <optgroup label="Demo Accounts">
          ${demoStudents
            .map(
              (s) =>
                `<option value="${s.id}" ${s.id === this.user.id ? "selected" : ""}>${esc(s.name)} (${esc(s.major.split(" ")[0])})</option>`
            )
            .join("")}
        </optgroup>
        <option value="__login__">Sign In with Email &amp; Password...</option>
      </select>
      <div class="avatar avatar-sm" style="background:${esc(this.user.avatar_color)}" onclick="App.navigate('profile')" title="${esc(this.user.name)}">${esc(this.user.initials)}</div>
      <button class="btn btn-sm" onclick="App.logout()">Logout</button>
    `;
  },

  async switchPersona(val) {
    if (!val) return;
    if (val === "__login__") {
      this.renderAuthControls();
      this.showAuthModal("login");
      return;
    }
    try {
      await API.demoLogin({ user_id: Number(val) });
      this.clearChatSession();
      await this.refreshUser();
      this.toast(`Signed in as ${this.user.name}`);
      this.render();
    } catch (err) {
      this.renderAuthControls();
      this.toast(err.message, true);
    }
  },

  async logout() {
    this.clearChatSession();
    if (this.bgPollTimer) {
      clearInterval(this.bgPollTimer);
      this.bgPollTimer = null;
    }
    await API.logout();
    this.user = null;
    this.setChatBadge(0);
    await this.refreshInviteCount();
    this.renderAuthControls();
    this.render();
  },

  async render() {
    const main = document.getElementById("main-content");
    if (this.view === "matchmaker") return this.renderMatchmaker(main);
    if (this.view === "marketplace") return this.renderMarketplace(main);
    if (this.view === "workspace") return this.renderWorkspace(main);
    if (this.view === "students") return this.renderStudents(main);
    if (this.view === "messages") return this.renderMessages(main);
    if (this.view === "profile") return this.renderProfile(main);
    if (this.view === "my-projects") return this.renderMyProjects(main);
  },

  /* ---------------- SMART MATCHMAKER ---------------- */
  async renderMatchmaker(main) {
    if (!this.user) {
      const demoStudents = this.students.filter((s) => s.is_demo);
      const maya = demoStudents.find((s) => s.email === "maya@skillsphere.edu") || demoStudents[0];
      main.innerHTML = `
        <div class="hero-banner">
          <div style="max-width:640px">
            <h1 style="margin:0 0 0.5rem;font-size:2rem;color:var(--text)">Build Student Projects With Complementary Teammates</h1>
            <p style="margin:0;color:var(--text-muted)">
              SkillSphere pairs students based on <strong style="color:var(--text)">complementary technical skills</strong> and <strong style="color:var(--text)">mutual skill exchange</strong> — find teammates who know what you want to learn, and teach what you know best.
            </p>
          </div>
          <div class="row-gap" style="flex-wrap:wrap">
            ${
              maya
                ? `<button class="btn btn-primary" onclick="App.switchPersona(${maya.id})">Try Demo as ${esc(maya.name)}</button>`
                : ""
            }
            <button class="btn" onclick="App.showAuthModal('register')">Create Student Account</button>
          </div>
        </div>
        <div class="card">
          <h3 style="margin-top:0">Instant Demo Personas</h3>
          <p class="muted">Click any demo profile below to explore complementary matches, project workspace, Kanban board, chat, and peer reviews. Registered personal accounts require email and password.</p>
          <div class="grid-3">
            ${demoStudents
              .slice(0, 6)
              .map(
                (s) => `
              <div class="card card-hover" style="padding:1rem">
                <div class="row-gap" style="margin-bottom:0.6rem">
                  <div class="avatar" style="background:${esc(s.avatar_color)}">${esc(s.initials)}</div>
                  <div>
                    <div style="font-weight:700">${esc(s.name)}</div>
                    <div class="muted">${esc(s.major)}</div>
                  </div>
                </div>
                <div class="chip-list" style="margin-bottom:0.75rem">
                  ${s.offered_skills.slice(0, 3).map((sk) => `<span class="chip chip-offered">${esc(sk.name)}</span>`).join("")}
                </div>
                <button class="btn btn-primary btn-sm w-full" onclick="App.switchPersona(${s.id})">Enter as ${esc(s.name.split(" ")[0])}</button>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `;
      return;
    }

    main.innerHTML = `<div class="card">Computing complementary skill matches...</div>`;
    try {
      const [tmRes, prRes] = await Promise.all([
        API.matchTeammates(),
        API.matchProjects(),
      ]);
      const teammates = tmRes.matches || [];
      const projects = prRes.matches || [];

      main.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Smart Complementary Matchmaker</h1>
            <p class="page-subtitle">
              Tailored for <strong>${esc(this.user.name)}</strong> — pairing your offered skills
              (${this.user.offered_skills.map((s) => esc(s.name)).join(", ") || "none yet"})
              with skills you want to exchange (${this.user.wanted_skills.map((s) => esc(s.name)).join(", ") || "none yet"}).
            </p>
          </div>
          <div class="row-gap">
            <button class="btn" onclick="App.navigate('profile')">Edit My Skills</button>
            <button class="btn btn-primary" onclick="App.showCreateProjectModal()">+ Launch Project</button>
          </div>
        </div>

        <div class="row-between" style="margin:0 0 0.8rem;flex-wrap:wrap;gap:0.6rem">
          <h2 style="font-size:1.12rem;margin:0">Top Complementary Teammates (${teammates.length})</h2>
          <input class="input" style="min-width:220px" placeholder="Filter matches by name or skill..."
            oninput="App.filterMatchCards(this.value)" />
        </div>
        <div class="grid-2" id="matchmaker-teammates-grid" style="margin-bottom:1.8rem">
          ${teammates
            .map((m) => this.renderTeammateMatchCard(m))
            .join("")}
        </div>

        <h2 style="font-size:1.12rem;margin:0 0 0.8rem">Projects Where Your Skills Fill Team Gaps</h2>
        <div class="grid-2">
          ${
            projects.length
              ? projects.map((p) => this.renderProjectMatchCard(p)).join("")
              : `<div class="card muted">You are already a member of all active projects, or no open projects match right now.</div>`
          }
        </div>
      `;
    } catch (err) {
      main.innerHTML = `<div class="card">Failed to load matches: ${esc(err.message)}</div>`;
    }
  },

  filterMatchCards(query) {
    const q = (query || "").trim().toLowerCase();
    const grid = document.getElementById("matchmaker-teammates-grid");
    if (!grid) return;
    Array.from(grid.children).forEach((card) => {
      const text = card.textContent.toLowerCase();
      card.style.display = !q || text.includes(q) ? "" : "none";
    });
  },

  renderTeammateMatchCard(m) {
    const u = m.user;
    const b = m.breakdown;
    return `
      <div class="card card-hover">
        <div class="row-between" style="align-items:flex-start">
          <div class="row-gap">
            ${this.renderAvatarWithBadge(u)}
            <div>
              <div style="font-weight:700;font-size:1rem;cursor:pointer" onclick="App.showStudentModal(${u.id})">${esc(u.name)}</div>
              <div class="muted">${esc(u.major)} · ${esc(u.year)} · ${u.availability_hours}h/wk</div>
              <div class="muted"><span class="stars">${starsStr(u.average_rating)}</span></div>
            </div>
          </div>
          <div class="score-ring">
            <div class="score-num">${m.score}%</div>
            <div class="score-lbl">Match</div>
          </div>
        </div>

        <div class="breakdown-grid">
          <div class="breakdown-item"><div class="muted">Gap Fill</div><div class="breakdown-val">${b.gap_coverage}/40</div></div>
          <div class="breakdown-item"><div class="muted">Skill Swap</div><div class="breakdown-val">${b.mutual_exchange}/25</div></div>
          <div class="breakdown-item"><div class="muted">Synergy</div><div class="breakdown-val">${b.domain_synergy}/15</div></div>
          <div class="breakdown-item"><div class="muted">Readiness</div><div class="breakdown-val">${b.readiness}/20</div></div>
        </div>

        ${
          m.skills_they_offer_you_want.length
            ? `<div style="margin-bottom:0.45rem"><span class="muted" style="font-weight:600">They teach you: </span>
                <span class="chip-list" style="display:inline-flex">${m.skills_they_offer_you_want
                  .map((s) => `<span class="chip chip-covered">${esc(s.name)} L${s.proficiency}</span>`)
                  .join("")}</span></div>`
            : ""
        }
        ${
          m.skills_you_offer_they_want.length
            ? `<div style="margin-bottom:0.45rem"><span class="muted" style="font-weight:600">You teach them: </span>
                <span class="chip-list" style="display:inline-flex">${m.skills_you_offer_they_want
                  .map((s) => `<span class="chip chip-wanted">${esc(s.name)}</span>`)
                  .join("")}</span></div>`
            : ""
        }
        ${
          m.complementary_skills.length
            ? `<div style="margin-bottom:0.45rem"><span class="muted" style="font-weight:600">Complementary skills: </span>
                <span class="chip-list" style="display:inline-flex">${m.complementary_skills
                  .slice(0, 4)
                  .map((s) => `<span class="chip chip-offered">${esc(s.name)}</span>`)
                  .join("")}</span></div>`
            : ""
        }

        <ul class="reason-list">
          ${m.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}
        </ul>

        <div class="row-gap" style="margin-top:0.9rem;justify-content:flex-end">
          <button class="btn btn-sm" onclick="App.showStudentModal(${u.id})">Profile</button>
          <button class="btn btn-sm" data-wa-btn-uid="${u.id}" onclick="App.openDm(${u.id})">Message${this.unreadBySender[u.id] ? `<span class="wa-btn-pill">${this.unreadBySender[u.id]}</span>` : ""}</button>
          <button class="btn btn-primary btn-sm" onclick="App.showInviteModal(${u.id}, '${esc(u.name)}')">Invite to Project</button>
        </div>
      </div>
    `;
  },

  renderProjectMatchCard(pm) {
    const p = pm.project;
    return `
      <div class="card card-hover">
        <div class="row-between" style="align-items:flex-start">
          <div>
            <span class="status-badge status-${esc(p.status)}">${esc(p.status.replace("_", " "))}</span>
            <h3 style="margin:0.4rem 0 0.2rem;font-size:1.05rem">${esc(p.title)}</h3>
            <div class="muted">${esc(p.category)} · Led by ${esc(p.owner_name)} · ${p.current_team_size}/${p.max_team_size} members</div>
          </div>
          <div class="score-ring">
            <div class="score-num">${pm.score}%</div>
            <div class="score-lbl">Fit</div>
          </div>
        </div>
        <p style="font-size:0.86rem;color:#334155;margin:0.65rem 0">${esc(p.summary)}</p>
        ${
          pm.gaps_filled.length
            ? `<div style="margin-bottom:0.5rem"><span class="muted" style="font-weight:600">Gaps you fill: </span>
                ${pm.gaps_filled.map((g) => `<span class="chip chip-covered">${esc(g.name)}</span>`).join(" ")}</div>`
            : ""
        }
        <ul class="reason-list">
          ${pm.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}
        </ul>
        <div class="row-gap" style="margin-top:0.9rem;justify-content:flex-end">
          <button class="btn btn-sm" onclick="App.openWorkspace(${p.id})">View Project</button>
          <button class="btn btn-primary btn-sm" onclick="App.showJoinRequestModal(${p.id}, '${esc(p.title)}')">Request to Join</button>
        </div>
      </div>
    `;
  },

  /* ---------------- PROJECT MARKETPLACE ---------------- */
  async renderMarketplace(main, filters = {}) {
    const q = filters.q ?? "";
    const status = filters.status ?? "";
    const mine = filters.mine ?? false;

    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (mine) params.set("mine", "true");

    const res = await API.listProjects(params.toString() ? `?${params.toString()}` : "");
    const projects = res.projects || [];

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Project Marketplace</h1>
          <p class="page-subtitle">Discover student-led builds, inspect team skill coverage, and join or launch a project.</p>
        </div>
        ${this.user ? `<button class="btn btn-primary" onclick="App.showCreateProjectModal()">+ Create Project</button>` : ""}
      </div>

      <div class="filter-bar">
        <input class="input" style="flex:1;min-width:210px" id="proj-search" placeholder="Search projects, tech stack, or category..." value="${esc(q)}"
          onkeydown="if(event.key==='Enter') App.applyMarketplaceFilters()" />
        <select class="select" id="proj-status" onchange="App.applyMarketplaceFilters()">
          <option value="">All Statuses</option>
          <option value="recruiting" ${status === "recruiting" ? "selected" : ""}>Recruiting</option>
          <option value="in_progress" ${status === "in_progress" ? "selected" : ""}>In Progress</option>
          <option value="completed" ${status === "completed" ? "selected" : ""}>Completed</option>
        </select>
        ${
          this.user
            ? `<label class="row-gap" style="font-size:0.85rem;font-weight:600;cursor:pointer">
                <input type="checkbox" id="proj-mine" ${mine ? "checked" : ""} onchange="App.applyMarketplaceFilters()" /> My Projects
              </label>`
            : ""
        }
        <button class="btn" onclick="App.applyMarketplaceFilters()">Search</button>
      </div>

      <div class="grid-3">
        ${
          projects.length
            ? projects.map((p) => this.renderProjectCard(p)).join("")
            : `<div class="card muted">No projects match those filters.</div>`
        }
      </div>
    `;
  },

  applyMarketplaceFilters() {
    const q = document.getElementById("proj-search")?.value || "";
    const status = document.getElementById("proj-status")?.value || "";
    const mine = document.getElementById("proj-mine")?.checked || false;
    this.renderMarketplace(document.getElementById("main-content"), { q, status, mine });
  },

  renderProjectCard(p) {
    const isMember = this.user && p.members.some((m) => m.user_id === this.user.id);
    return `
      <div class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between">
        <div>
          <div class="row-between" style="margin-bottom:0.45rem">
            <span class="status-badge status-${esc(p.status)}">${esc(p.status.replace("_", " "))}</span>
            <span class="muted">${esc(p.category)}</span>
          </div>
          <h3 style="margin:0.2rem 0 0.35rem;font-size:1.05rem;cursor:pointer" onclick="App.openWorkspace(${p.id})">${esc(p.title)}</h3>
          <p class="muted" style="margin:0 0 0.8rem">${esc(p.summary)}</p>

          <div style="margin-bottom:0.75rem">
            <div class="row-between" style="font-size:0.78rem;font-weight:600;margin-bottom:0.25rem">
              <span>Project Progress</span><span>${p.progress}% (${p.task_counts.done}/${p.total_tasks} tasks)</span>
            </div>
            <div class="progress-wrap"><div class="progress-fill" style="width:${p.progress}%"></div></div>
          </div>

          <div style="margin-bottom:0.85rem">
            <div class="muted" style="font-size:0.76rem;font-weight:600;margin-bottom:0.3rem">
              Required Skills (Team Coverage ${p.skill_coverage.coverage_pct}%):
            </div>
            <div class="chip-list">
              ${p.skill_coverage.items
                .map(
                  (s) =>
                    `<span class="chip ${s.covered ? "chip-covered" : "chip-gap"}" title="${s.covered ? "Covered by team" : "Skill gap needed"}">${s.covered ? "✓" : "○"} ${esc(s.name)}</span>`
                )
                .join("")}
            </div>
          </div>
        </div>

        <div class="row-between" style="border-top:1px solid var(--border);padding-top:0.75rem">
          <div class="row-gap">
            ${p.members
              .slice(0, 4)
              .map(
                (m) =>
                  `<div class="avatar avatar-sm" style="background:${esc(m.avatar_color)}" title="${esc(m.name)} (${esc(m.role)})">${esc(m.initials)}</div>`
              )
              .join("")}
            <span class="muted">${p.current_team_size}/${p.max_team_size}</span>
          </div>
          <div class="row-gap">
            <button class="btn btn-sm" onclick="App.openWorkspace(${p.id})">Workspace</button>
            ${
              this.user && !isMember && p.open_slots > 0 && p.status !== "completed"
                ? `<button class="btn btn-primary btn-sm" onclick="App.showJoinRequestModal(${p.id}, '${esc(p.title)}')">Join</button>`
                : ""
            }
          </div>
        </div>
      </div>
    `;
  },

  openWorkspace(projectId, tab = "overview") {
    this.navigate("workspace", { projectId, projectTab: tab });
  },

  /* ---------------- PROJECT WORKSPACE ---------------- */
  async renderWorkspace(main) {
    if (!this.activeProjectId) return this.navigate("marketplace");
    try {
      const res = await API.getProject(this.activeProjectId);
      const p = res.project;
      const isMember = this.user && p.members.some((m) => m.user_id === this.user.id);
      const isLead =
        this.user &&
        (p.owner_id === this.user.id ||
          p.members.some((m) => m.user_id === this.user.id && m.is_lead));

      main.innerHTML = `
        <div style="margin-bottom:0.8rem">
          <button class="btn btn-sm" onclick="App.navigate('marketplace')">← Back to Projects</button>
        </div>
        <div class="card" style="margin-bottom:1rem">
          <div class="row-between" style="flex-wrap:wrap;align-items:flex-start">
            <div style="max-width:720px">
              <div class="row-gap" style="margin-bottom:0.4rem">
                <span class="status-badge status-${esc(p.status)}">${esc(p.status.replace("_", " "))}</span>
                <span class="muted">${esc(p.category)} · ${p.weekly_commitment}h/wk ${p.deadline ? `· Due ${esc(p.deadline)}` : ""}</span>
              </div>
              <h1 style="margin:0 0 0.35rem;font-size:1.5rem">${esc(p.title)}</h1>
              <p style="margin:0;color:#334155;font-size:0.92rem">${esc(p.description)}</p>
            </div>
            <div style="min-width:230px">
              <div class="row-between" style="font-size:0.82rem;font-weight:700;margin-bottom:0.3rem">
                <span>Overall Progress</span><span id="ws-progress-label">${p.progress}%</span>
              </div>
              <div class="progress-wrap" style="margin-bottom:0.75rem"><div class="progress-fill" id="ws-progress-bar" style="width:${p.progress}%"></div></div>
              <div class="row-gap" style="justify-content:flex-end;flex-wrap:wrap">
                ${
                  isLead
                    ? `<select class="select" style="padding:0.35rem 0.6rem;font-size:0.8rem" onchange="App.changeProjectStatus(${p.id}, this.value)">
                        <option value="recruiting" ${p.status === "recruiting" ? "selected" : ""}>Recruiting</option>
                        <option value="in_progress" ${p.status === "in_progress" ? "selected" : ""}>In Progress</option>
                        <option value="completed" ${p.status === "completed" ? "selected" : ""}>Completed</option>
                      </select>`
                    : ""
                }
                ${
                  this.user && !isMember && p.open_slots > 0 && p.status !== "completed"
                    ? `<button class="btn btn-primary btn-sm" onclick="App.showJoinRequestModal(${p.id}, '${esc(p.title)}')">Request to Join</button>`
                    : ""
                }
              </div>
            </div>
          </div>
        </div>

        <div class="tabs">
          ${[
            ["overview", "Overview & Progress"],
            ["tasks", `Task Board (${p.total_tasks})`],
            ["team", `Team & Skill Builder (${p.current_team_size}/${p.max_team_size})`],
            ["chat", "Team Chat"],
            ["reviews", "Peer Reviews"],
          ]
            .map(
              ([id, label]) =>
                `<button class="tab-btn ${this.activeProjectTab === id ? "active" : ""}" onclick="App.switchWorkspaceTab('${id}')">${label}</button>`
            )
            .join("")}
        </div>

        <div id="workspace-tab-body"></div>
      `;

      const body = document.getElementById("workspace-tab-body");
      if (this.activeProjectTab === "overview") this.renderWsOverview(body, p, isMember);
      if (this.activeProjectTab === "tasks") this.renderWsTasks(body, p, isMember);
      if (this.activeProjectTab === "team") await this.renderWsTeam(body, p, isLead, isMember);
      if (this.activeProjectTab === "chat") await this.renderWsChat(body, p, isMember);
      if (this.activeProjectTab === "reviews") this.renderWsReviews(body, p, isMember);
    } catch (err) {
      main.innerHTML = `<div class="card">Error loading workspace: ${esc(err.message)}</div>`;
    }
  },

  switchWorkspaceTab(tab) {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
    this.activeProjectTab = tab;
    this.renderWorkspace(document.getElementById("main-content"));
  },

  async changeProjectStatus(projectId, status) {
    try {
      await API.updateProject(projectId, { status });
      this.toast(`Project marked as ${status.replace("_", " ")}`);
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  renderWsOverview(body, p, isMember) {
    body.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="row-between" style="margin-bottom:0.7rem">
            <h3 style="margin:0">Team Skill Coverage (${p.skill_coverage.coverage_pct}%)</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.55rem">
            ${p.skill_coverage.items
              .map(
                (s) => `
              <div style="padding:0.55rem 0.7rem;border:1px solid var(--border);border-radius:10px;display:flex;justify-content:space-between;align-items:center">
                <div>
                  <span style="font-weight:600">${esc(s.name)}</span>
                  <span class="muted"> · ${esc(s.category)}</span>
                </div>
                <div>
                  ${
                    s.covered
                      ? `<span class="chip chip-covered">Team L${s.team_proficiency} / Req L${s.min_proficiency}</span>`
                      : `<span class="chip chip-gap">Gap · Need L${s.min_proficiency}</span>`
                  }
                </div>
              </div>`
              )
              .join("")}
          </div>

          <h3 style="margin:1.3rem 0 0.6rem">Milestones</h3>
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            ${
              p.milestones.length
                ? p.milestones
                    .map(
                      (ms) => `
                  <label style="display:flex;align-items:center;justify-content:space-between;padding:0.5rem 0.65rem;background:var(--surface-alt);border-radius:9px;cursor:${isMember ? "pointer" : "default"}">
                    <span class="row-gap">
                      <input type="checkbox" ${ms.completed ? "checked" : ""} ${!isMember ? "disabled" : ""} onchange="App.toggleMilestone(${ms.id})" />
                      <span style="${ms.completed ? "text-decoration:line-through;color:var(--text-muted)" : "font-weight:500"}">${esc(ms.title)}</span>
                    </span>
                    <span class="muted">${esc(ms.target_date)}</span>
                  </label>`
                    )
                    .join("")
                : `<div class="muted">No milestones yet.</div>`
            }
          </div>
          ${
            isMember
              ? `<form style="display:flex;gap:0.45rem;margin-top:0.7rem" onsubmit="event.preventDefault(); App.addMilestone(${p.id}, this)">
                  <input class="input" name="title" placeholder="New milestone..." required style="flex:1" />
                  <input class="input" name="target_date" type="date" style="width:140px" />
                  <button class="btn btn-primary btn-sm" type="submit">Add</button>
                </form>`
              : ""
          }
        </div>

        <div class="card">
          <h3 style="margin-top:0">Task Breakdown &amp; Activity</h3>
          <div class="breakdown-grid" style="margin-bottom:1rem">
            <div class="breakdown-item"><div class="muted">To Do</div><div class="breakdown-val">${p.task_counts.todo}</div></div>
            <div class="breakdown-item"><div class="muted">In Progress</div><div class="breakdown-val">${p.task_counts.in_progress}</div></div>
            <div class="breakdown-item"><div class="muted">In Review</div><div class="breakdown-val">${p.task_counts.in_review}</div></div>
            <div class="breakdown-item"><div class="muted">Done</div><div class="breakdown-val">${p.task_counts.done}</div></div>
          </div>
          <h4 style="margin:0.5rem 0">Recent Project Activity</h4>
          <div style="display:flex;flex-direction:column;gap:0.5rem;max-height:300px;overflow-y:auto">
            ${
              p.activities.length
                ? p.activities
                    .map(
                      (a) => `
                  <div style="font-size:0.83rem;padding:0.45rem 0.65rem;background:var(--surface-alt);border-radius:8px">
                    <strong>${esc(a.actor_name)}</strong> — ${esc(a.action)}
                  </div>`
                    )
                    .join("")
                : `<div class="muted">No activity recorded yet.</div>`
            }
          </div>
        </div>
      </div>
    `;
  },

  async toggleMilestone(id) {
    try {
      await API.toggleMilestone(id);
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async addMilestone(projectId, form) {
    try {
      await API.addMilestone(projectId, {
        title: form.title.value,
        target_date: form.target_date.value,
      });
      this.toast("Milestone added");
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- KANBAN TASKS ---------------- */
  renderWsTasks(body, p, isMember) {
    const cols = [
      ["todo", "To Do"],
      ["in_progress", "In Progress"],
      ["in_review", "In Review"],
      ["done", "Done"],
    ];

    body.innerHTML = `
      <div class="row-between" style="margin-bottom:0.9rem">
        <div class="muted">Move tasks across stages to automatically recalculate project progress.</div>
        ${isMember ? `<button class="btn btn-primary btn-sm" onclick="App.showCreateTaskModal(${p.id})">+ New Task</button>` : ""}
      </div>
      <div class="kanban-board">
        ${cols
          .map(([statusKey, label]) => {
            const list = p.tasks.filter((t) => t.status === statusKey);
            return `
              <div class="kanban-col">
                <div class="kanban-col-header">
                  <span>${label}</span>
                  <span class="chip">${list.length}</span>
                </div>
                ${list
                  .map(
                    (t) => `
                  <div class="task-card">
                    <div class="row-between" style="margin-bottom:0.35rem">
                      <span class="status-badge prio-${esc(t.priority)}">${esc(t.priority)}</span>
                      ${t.skill_tag ? `<span class="chip">${esc(t.skill_tag)}</span>` : ""}
                    </div>
                    <div style="font-weight:600;font-size:0.88rem;margin-bottom:0.25rem">${esc(t.title)}</div>
                    ${t.description ? `<div class="muted" style="font-size:0.78rem;margin-bottom:0.5rem">${esc(t.description)}</div>` : ""}
                    <div class="row-between" style="margin-top:0.5rem;padding-top:0.45rem;border-top:1px solid var(--border)">
                      <span class="muted" style="font-size:0.76rem">
                        ${t.assignee_name ? `👤 ${esc(t.assignee_name.split(" ")[0])}` : "Unassigned"}
                      </span>
                      ${
                        isMember
                          ? `<select class="select" style="padding:0.2rem 0.35rem;font-size:0.74rem" onchange="App.moveTask(${t.id}, this.value)">
                              ${cols
                                .map(
                                  ([sk, sl]) =>
                                    `<option value="${sk}" ${t.status === sk ? "selected" : ""}>${sl}</option>`
                                )
                                .join("")}
                            </select>`
                          : ""
                      }
                    </div>
                    ${
                      isMember
                        ? `<div class="row-between" style="margin-top:0.4rem">
                            <select class="select" style="padding:0.18rem 0.3rem;font-size:0.73rem;max-width:140px" onchange="App.assignTask(${t.id}, this.value)">
                              <option value="">Assign...</option>
                              ${p.members
                                .map(
                                  (m) =>
                                    `<option value="${m.user_id}" ${t.assignee_id === m.user_id ? "selected" : ""}>${esc(m.name)}</option>`
                                )
                                .join("")}
                            </select>
                            <button class="btn btn-danger btn-sm" style="padding:0.15rem 0.45rem;font-size:0.72rem" onclick="App.deleteTask(${t.id})">✕</button>
                          </div>`
                        : ""
                    }
                  </div>`
                  )
                  .join("")}
              </div>`;
          })
          .join("")}
      </div>
    `;
  },

  async moveTask(taskId, status) {
    try {
      await API.updateTask(taskId, { status });
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async assignTask(taskId, assigneeId) {
    try {
      await API.updateTask(taskId, { assignee_id: assigneeId || null });
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async deleteTask(taskId) {
    try {
      await API.deleteTask(taskId);
      this.toast("Task removed");
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- TEAM & OPTIMAL GAP-FILLER BUILDER ---------------- */
  async renderWsTeam(body, p, isLead, isMember) {
    let candidates = [];
    if (this.user && p.open_slots > 0) {
      try {
        const res = await API.matchProjectCandidates(p.id);
        candidates = res.candidates || [];
      } catch (_) {}
    }

    const pendingRequests = (p.join_requests || []).filter((r) => r.status === "pending");

    body.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0">Current Team (${p.current_team_size}/${p.max_team_size})</h3>
          <div style="display:flex;flex-direction:column;gap:0.65rem">
            ${p.members
              .map(
                (m) => `
              <div style="border:1px solid var(--border);border-radius:10px;padding:0.75rem">
                <div class="row-between">
                  <div class="row-gap">
                    <div class="avatar avatar-sm" style="background:${esc(m.avatar_color)}">${esc(m.initials)}</div>
                    <div>
                      <div style="font-weight:700;cursor:pointer" onclick="App.showStudentModal(${m.user_id})">${esc(m.name)} ${m.is_lead ? '<span class="chip chip-offered">Lead</span>' : ""}</div>
                      <div class="muted">${esc(m.role)} · ${esc(m.major)}</div>
                    </div>
                  </div>
                  ${
                    this.user && m.user_id !== p.owner_id && (isLead || m.user_id === this.user.id)
                      ? `<button class="btn btn-danger btn-sm" onclick="App.removeMember(${p.id}, ${m.user_id})">${m.user_id === this.user.id ? "Leave" : "Remove"}</button>`
                      : ""
                  }
                </div>
                <div class="chip-list" style="margin-top:0.5rem">
                  ${m.offered_skills.map((s) => `<span class="chip">${esc(s.name)} L${s.proficiency}</span>`).join("")}
                </div>
              </div>`
              )
              .join("")}
          </div>

          ${
            pendingRequests.length
              ? `<h3 style="margin:1.25rem 0 0.6rem">Pending Requests &amp; Invites</h3>
                 <div style="display:flex;flex-direction:column;gap:0.6rem">
                   ${pendingRequests
                     .map(
                       (r) => `
                     <div style="border:1px solid var(--border);border-radius:10px;padding:0.7rem;background:var(--surface-alt)">
                       <div class="row-between">
                         <div>
                           <strong>${esc(r.user_name)}</strong>
                           <span class="chip">${esc(r.kind)}</span>
                           <span class="muted"> · ${esc(r.proposed_role)}</span>
                         </div>
                         ${
                           isLead && r.kind === "request"
                             ? `<div class="row-gap">
                                 <button class="btn btn-success btn-sm" onclick="App.respondJoin(${r.id}, 'accept')">Accept</button>
                                 <button class="btn btn-danger btn-sm" onclick="App.respondJoin(${r.id}, 'decline')">Decline</button>
                               </div>`
                             : `<span class="muted">Pending</span>`
                         }
                       </div>
                       ${r.message ? `<div class="muted" style="margin-top:0.35rem">"${esc(r.message)}"</div>` : ""}
                     </div>`
                     )
                     .join("")}
                 </div>`
              : ""
          }
        </div>

        <div class="card">
          <h3 style="margin-top:0">Optimal Complementary Candidates</h3>
          <p class="muted" style="margin-top:-0.3rem">Ranked by how much each student increases your team's skill coverage (${p.skill_coverage.coverage_pct}% currently covered).</p>
          ${
            p.open_slots === 0
              ? `<div class="muted">Team is at maximum capacity (${p.max_team_size} members).</div>`
              : !this.user
                ? `<div class="muted">Sign in to view AI-matched candidates.</div>`
                : candidates
                    .slice(0, 5)
                    .map(
                      (c) => `
                  <div style="border:1px solid var(--border);border-radius:10px;padding:0.75rem;margin-bottom:0.65rem">
                    <div class="row-between">
                      <div class="row-gap">
                        <div class="avatar avatar-sm" style="background:${esc(c.user.avatar_color)}">${esc(c.user.initials)}</div>
                        <div>
                          <div style="font-weight:700;cursor:pointer" onclick="App.showStudentModal(${c.user.id})">${esc(c.user.name)}</div>
                          <div class="muted">${esc(c.user.major)} · Coverage: ${c.current_coverage_pct}% → <strong>${c.projected_coverage_pct}%</strong></div>
                        </div>
                      </div>
                      <div class="score-ring" style="padding:0.25rem 0.5rem">
                        <div class="score-num" style="font-size:1rem">${c.score}%</div>
                      </div>
                    </div>
                    <ul class="reason-list">${c.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
                    ${
                      isLead
                        ? `<div style="margin-top:0.55rem;text-align:right">
                            <button class="btn btn-primary btn-sm" onclick="App.inviteToProject(${p.id}, ${c.user.id}, '${esc(c.user.name)}')">Invite to Team</button>
                          </div>`
                        : ""
                    }
                  </div>`
                    )
                    .join("")
          }
        </div>
      </div>
    `;
  },

  async inviteToProject(projectId, userId, name) {
    try {
      await API.createJoinRequest(projectId, {
        kind: "invite",
        user_id: userId,
        proposed_role: "Complementary Specialist",
        message: "Your skills fill key gaps on our project team!",
      });
      this.toast(`Invited ${name} to the project`);
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async respondJoin(reqId, decision) {
    try {
      const res = await API.respondJoinRequest(reqId, decision);
      await this.refreshInviteCount();
      if (res.join_request?.kind === "invite" && (decision === "accept" || decision === "accepted")) {
        this.toast(`Joined '${res.join_request.project_title}'! Opening your current projects.`);
        this.navigate("my-projects");
        return;
      }
      this.toast(`Request ${decision}ed`);
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async removeMember(projectId, userId) {
    try {
      await API.removeMember(projectId, userId);
      this.toast("Team updated");
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- WORKSPACE CHAT ---------------- */
  async renderWsChat(body, p, isMember) {
    if (!this.user || !isMember) {
      body.innerHTML = `<div class="card muted">Join this project team to participate in the project team chat.</div>`;
      return;
    }
    const res = await API.getProjectMessages(p.id);
    const msgs = res.messages || [];
    this._lastWsFeedKey = `${p.id}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;

    body.innerHTML = `
      <div class="chat-panel">
        <div style="padding:0.8rem 1rem;border-bottom:1px solid var(--border);font-weight:700">
          # ${esc(p.title)} — Team Channel
        </div>
        <div class="chat-messages" id="ws-chat-feed">
          ${this.renderMessageList(msgs)}
        </div>
        <form class="chat-input-bar" onsubmit="event.preventDefault(); App.sendWsMessage(${p.id}, this)">
          <input class="input" name="content" placeholder="Message your project teammates..." style="flex:1" required />
          <button class="btn btn-primary" type="submit">Send</button>
        </form>
      </div>
    `;
    const feed = document.getElementById("ws-chat-feed");
    feed.scrollTop = feed.scrollHeight;
    this.refreshChatBadge();

    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
    }
    this.chatPollTimer = setInterval(() => this.pollWsChat(p.id), 2500);
  },

  async pollWsChat(projectId) {
    if (!this.user || this.view !== "workspace" || this.activeProjectTab !== "chat" || this.activeProjectId !== projectId) {
      return;
    }
    const feed = document.getElementById("ws-chat-feed");
    if (!feed) return;
    try {
      const markRead = this._isTabFocused();
      const res = await API.getProjectMessages(projectId, markRead);
      if (this.view !== "workspace" || this.activeProjectTab !== "chat" || this.activeProjectId !== projectId) {
        return;
      }
      const msgs = res.messages || [];
      const key = `${projectId}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      if (key !== this._lastWsFeedKey) {
        const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
        this._lastWsFeedKey = key;
        feed.innerHTML = this.renderMessageList(msgs);
        if (nearBottom) feed.scrollTop = feed.scrollHeight;
        this.refreshChatBadge(false);
      }
    } catch (_) {
      /* ignore transient poll failures */
    }
  },

  renderMessageList(msgs) {
    if (!msgs.length) return `<div class="muted">No messages yet. Say hello to start collaborating!</div>`;
    return msgs
      .map((m) => {
        const mine = this.user && m.sender_id === this.user.id;
        const timeStr = m.created_at
          ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "";
        return `
          <div class="msg-bubble ${mine ? "msg-mine" : ""}">
            <div class="msg-meta">${esc(m.sender_name)}${timeStr ? ` · ${esc(timeStr)}` : ""}</div>
            <div>${esc(m.content)}</div>
          </div>
        `;
      })
      .join("");
  },

  async sendWsMessage(projectId, form) {
    const content = form.content.value.trim();
    if (!content) return;
    try {
      const sent = await API.sendProjectMessage(projectId, content);
      this._broadcastChatMessage({
        event: "new_message",
        thread_type: "project",
        thread_id: projectId,
        sender_id: this.user.id,
        message: sent.message,
      });
      form.content.value = "";
      const res = await API.getProjectMessages(projectId);
      const msgs = res.messages || [];
      this._lastWsFeedKey = `${projectId}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      const feed = document.getElementById("ws-chat-feed");
      feed.innerHTML = this.renderMessageList(msgs);
      feed.scrollTop = feed.scrollHeight;
      this.refreshChatBadge(false);
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- PEER REVIEWS ---------------- */
  renderWsReviews(body, p, isMember) {
    const teammates = this.user ? p.members.filter((m) => m.user_id !== this.user.id) : [];
    body.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0">Submit Teammate Peer Review</h3>
          ${
            !this.user || !isMember
              ? `<div class="muted">Only team members on this project can submit peer reviews.</div>`
              : teammates.length === 0
                ? `<div class="muted">Invite or accept teammates first before submitting peer reviews.</div>`
                : `
                <form onsubmit="event.preventDefault(); App.submitProjectReview(${p.id}, this)">
                  <div class="form-group">
                    <label class="form-label">Teammate</label>
                    <select class="select w-full" name="reviewee_id" required>
                      ${teammates.map((t) => `<option value="${t.user_id}">${esc(t.name)} (${esc(t.role)})</option>`).join("")}
                    </select>
                  </div>
                  <div class="grid-3" style="gap:0.6rem">
                    <div class="form-group">
                      <label class="form-label">Technical (1-5)</label>
                      <input class="input w-full" type="number" name="technical_score" min="1" max="5" value="5" />
                    </div>
                    <div class="form-group">
                      <label class="form-label">Communication</label>
                      <input class="input w-full" type="number" name="communication_score" min="1" max="5" value="5" />
                    </div>
                    <div class="form-group">
                      <label class="form-label">Reliability</label>
                      <input class="input w-full" type="number" name="reliability_score" min="1" max="5" value="5" />
                    </div>
                  </div>
                  <div class="form-group">
                    <label class="form-label">Endorse Demonstrated Skills (comma-separated)</label>
                    <input class="input w-full" name="endorsed_skills" placeholder="e.g. React, PyTorch, Docker" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Written Feedback</label>
                    <textarea class="textarea w-full" name="comment" rows="3" placeholder="Share specific collaboration & technical strengths..." required></textarea>
                  </div>
                  <button class="btn btn-primary" type="submit">Submit Peer Review</button>
                </form>
              `
          }
        </div>
        <div class="card">
          <h3 style="margin-top:0">Team Member Ratings</h3>
          <div style="display:flex;flex-direction:column;gap:0.65rem">
            ${p.members
              .map(
                (m) => `
              <div style="padding:0.75rem;border:1px solid var(--border);border-radius:10px;display:flex;justify-content:space-between;align-items:center">
                <div class="row-gap">
                  <div class="avatar avatar-sm" style="background:${esc(m.avatar_color)}">${esc(m.initials)}</div>
                  <div>
                    <div style="font-weight:700;cursor:pointer" onclick="App.showStudentModal(${m.user_id})">${esc(m.name)}</div>
                    <div class="muted">${esc(m.role)}</div>
                  </div>
                </div>
                <div class="stars" style="font-size:0.85rem">${starsStr(m.average_rating)}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  },

  async submitProjectReview(projectId, form) {
    try {
      const endorsed = form.endorsed_skills.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await API.submitReview(projectId, {
        reviewee_id: Number(form.reviewee_id.value),
        technical_score: Number(form.technical_score.value),
        communication_score: Number(form.communication_score.value),
        reliability_score: Number(form.reliability_score.value),
        endorsed_skills: endorsed,
        comment: form.comment.value,
      });
      this.toast("Peer review submitted and profile reputation updated!");
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- STUDENT DIRECTORY ---------------- */
  async renderStudents(main, filters = {}) {
    const q = filters.q ?? "";
    const category = filters.category ?? "";
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);

    const res = await API.listStudents(params.toString() ? `?${params.toString()}` : "");
    const list = res.students || [];

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Student Directory &amp; Skill Exchange</h1>
          <p class="page-subtitle">Explore student profiles, skills offered vs wanted, and verified peer endorsements.</p>
        </div>
      </div>
      <div class="filter-bar">
        <input class="input" style="flex:1;min-width:220px" id="stu-search" placeholder="Search by name, major, university, or skill..." value="${esc(q)}"
          onkeydown="if(event.key==='Enter') App.applyStudentFilters()" />
        <select class="select" id="stu-cat" onchange="App.applyStudentFilters()">
          <option value="">All Skill Domains</option>
          ${["Frontend", "Backend", "AI/ML", "Data", "UI/UX", "Mobile", "DevOps", "Security", "Hardware/IoT"]
            .map((c) => `<option value="${c}" ${category === c ? "selected" : ""}>${c}</option>`)
            .join("")}
        </select>
        <button class="btn" onclick="App.applyStudentFilters()">Filter</button>
      </div>
      <div class="grid-3">
        ${list
          .map(
            (s) => `
          <div class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between">
            <div>
              <div class="row-gap" style="margin-bottom:0.65rem">
                ${this.renderAvatarWithBadge(s)}
                <div>
                  <div style="font-weight:700;cursor:pointer" onclick="App.showStudentModal(${s.id})">${esc(s.name)}</div>
                  <div class="muted">${esc(s.major)} · ${esc(s.year)}</div>
                  <div class="stars" style="font-size:0.78rem">${starsStr(s.average_rating)}</div>
                </div>
              </div>
              <p class="muted" style="margin:0 0 0.7rem">${esc(s.bio)}</p>
              <div style="margin-bottom:0.55rem">
                <div class="muted" style="font-size:0.75rem;font-weight:600;margin-bottom:0.25rem">Offers:</div>
                <div class="chip-list">${s.offered_skills.map((sk) => `<span class="chip chip-offered">${esc(sk.name)} L${sk.proficiency}</span>`).join("")}</div>
              </div>
              <div style="margin-bottom:0.8rem">
                <div class="muted" style="font-size:0.75rem;font-weight:600;margin-bottom:0.25rem">Wants to Learn:</div>
                <div class="chip-list">${s.wanted_skills.map((sk) => `<span class="chip chip-wanted">${esc(sk.name)}</span>`).join("")}</div>
              </div>
              <div class="muted" style="font-size:0.77rem;margin-bottom:0.65rem;word-break:break-word">
                <div>✉ <a href="mailto:${esc(s.email)}">${esc(s.email)}</a></div>
                ${s.phone ? `<div>📞 ${esc(s.phone)}</div>` : ""}
                ${s.discord_handle ? `<div>💬 ${esc(s.discord_handle)}</div>` : ""}
              </div>
            </div>
            <div class="row-between" style="border-top:1px solid var(--border);padding-top:0.7rem">
              <span class="muted">${s.availability_hours}h/wk · ${s.project_count} projects</span>
              <div class="row-gap">
                <button class="btn btn-sm" onclick="App.showStudentModal(${s.id})">View</button>
                ${
                  this.user && this.user.id !== s.id
                    ? `<button class="btn btn-primary btn-sm" data-wa-btn-uid="${s.id}" onclick="App.openDm(${s.id})">Chat${this.unreadBySender[s.id] ? `<span class="wa-btn-pill">${this.unreadBySender[s.id]}</span>` : ""}</button>`
                    : ""
                }
              </div>
            </div>
          </div>`
          )
          .join("")}
      </div>
    `;
  },

  applyStudentFilters() {
    const q = document.getElementById("stu-search")?.value || "";
    const category = document.getElementById("stu-cat")?.value || "";
    this.renderStudents(document.getElementById("main-content"), { q, category });
  },

  /* ---------------- UNIFIED CHAT HUB ---------------- */
  openDm(peerId, name) {
    const resolvedName =
      name || this.students.find((s) => s.id === Number(peerId))?.name || "Student";
    this.navigate("messages", {
      chat: { type: "dm", id: Number(peerId), title: resolvedName },
    });
  },

  _pickDefaultChat(projectThreads, dmThreads) {
    const latestDm = dmThreads.find((d) => d.last_message);
    const latestProj = [...projectThreads]
      .filter((p) => p.last_message)
      .sort((a, b) => b.last_message.id - a.last_message.id)[0];
    if (latestDm && (!latestProj || latestDm.last_message.id >= latestProj.last_message.id)) {
      return { type: "dm", id: latestDm.id, title: latestDm.name };
    }
    if (projectThreads.length) {
      return { type: "project", id: projectThreads[0].id, title: projectThreads[0].name };
    }
    if (dmThreads.length) {
      return { type: "dm", id: dmThreads[0].id, title: dmThreads[0].name };
    }
    return null;
  },

  _renderChatSidebarContent(projectThreads, dmThreads) {
    const dmIds = new Set(dmThreads.map((d) => d.id));
    const pendingDmPeer =
      this.activeChat?.type === "dm" && !dmIds.has(this.activeChat.id)
        ? this.students.find((s) => s.id === this.activeChat.id) || {
            id: this.activeChat.id,
            name: this.activeChat.title,
            avatar_color: "#4f46e5",
            initials: (this.activeChat.title || "S").slice(0, 2).toUpperCase(),
          }
        : null;
    const otherPeers = this.students.filter(
      (s) => s.id !== this.user.id && !dmIds.has(s.id) && s.id !== pendingDmPeer?.id
    );

    return `
      <div class="muted" style="font-weight:700;font-size:0.74rem;text-transform:uppercase;margin-bottom:0.4rem">Project Channels</div>
      ${
        projectThreads.length
          ? projectThreads
              .map(
                (t) => `
            <div class="chat-thread-item ${this.activeChat?.type === "project" && this.activeChat.id === t.id ? "active" : ""} ${t.unread_count ? "unread" : ""}"
              onclick="App.selectChat('project', ${t.id})">
              <div class="avatar avatar-sm" style="background:var(--primary)">#</div>
              <div style="overflow:hidden;flex:1">
                <div class="chat-thread-name" style="font-weight:600;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</div>
                <div class="muted chat-thread-preview" style="font-size:0.74rem">${t.member_count} members</div>
              </div>
              ${t.unread_count ? `<span class="unread-pill">${t.unread_count}</span>` : ""}
            </div>`
              )
              .join("")
          : `<div class="muted" style="font-size:0.8rem;margin-bottom:0.5rem">Join a project to unlock its team channel.</div>`
      }

      <div class="muted" style="font-weight:700;font-size:0.74rem;text-transform:uppercase;margin:1rem 0 0.4rem">Direct Messages</div>
      ${
        pendingDmPeer
          ? `<div class="chat-thread-item active" onclick="App.selectChat('dm', ${pendingDmPeer.id})">
              <div class="avatar avatar-sm" style="background:${esc(pendingDmPeer.avatar_color)}">${esc(pendingDmPeer.initials)}</div>
              <div style="overflow:hidden;flex:1">
                <div style="font-weight:600;font-size:0.86rem">${esc(pendingDmPeer.name)}</div>
                <div class="muted" style="font-size:0.73rem">New conversation</div>
              </div>
            </div>`
          : ""
      }
      ${
        dmThreads.length || pendingDmPeer
          ? dmThreads
              .map(
                (t) => `
            <div class="chat-thread-item ${this.activeChat?.type === "dm" && this.activeChat.id === t.id ? "active" : ""} ${t.unread_count ? "unread" : ""}"
              onclick="App.selectChat('dm', ${t.id})">
              <div class="avatar avatar-sm" style="background:${esc(t.avatar_color)}">${esc(t.initials)}</div>
              <div style="overflow:hidden;flex:1">
                <div class="chat-thread-name" style="font-weight:600;font-size:0.86rem">${esc(t.name)}</div>
                <div class="muted chat-thread-preview" style="font-size:0.73rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.last_message?.content || "")}</div>
              </div>
              ${t.unread_count ? `<span class="unread-pill">${t.unread_count}</span>` : ""}
            </div>`
              )
              .join("")
          : `<div class="muted" style="font-size:0.8rem;margin-bottom:0.5rem">No direct messages yet.</div>`
      }

      ${
        otherPeers.length
          ? `<div class="muted" style="font-weight:700;font-size:0.74rem;text-transform:uppercase;margin:1rem 0 0.4rem">Start New DM</div>
             <select class="select w-full" onchange="if(this.value) App.openDm(Number(this.value))">
               <option value="">Message a student...</option>
               ${otherPeers.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}
             </select>`
          : ""
      }
    `;
  },

  async renderMessages(main) {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
    if (!this.user) {
      main.innerHTML = `<div class="card">Please sign in to access project team channels and direct messages.</div>`;
      return;
    }
    const [res, studentsRes] = await Promise.all([
      API.listThreads(),
      API.listStudents(),
    ]);
    this.students = studentsRes.students || this.students;
    const projectThreads = res.project_threads || [];
    const dmThreads = res.dm_threads || [];
    this.chatThreads = { projectThreads, dmThreads };
    this._syncUnreadMaps(projectThreads, dmThreads);
    this.setChatBadge(res.total_unread || 0);

    // Validate activeChat for the currently signed-in user
    if (this.activeChat) {
      if (this.activeChat.type === "dm" && this.activeChat.id === this.user.id) {
        this.activeChat = null;
      } else if (
        this.activeChat.type === "project" &&
        !projectThreads.some((t) => t.id === this.activeChat.id)
      ) {
        this.activeChat = null;
      }
    }

    // If user clicked Chat nav directly while having unread messages, keep unread threads
    // unopened in the sidebar (WhatsApp-style) so badges stay visible until clicked.
    if (!this._explicitChatNav && (res.total_unread || 0) > 0) {
      this.activeChat = null;
    } else if (!this.activeChat) {
      this.activeChat = this._pickDefaultChat(projectThreads, dmThreads);
    }

    this._lastFeedKey = null;

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Collaboration Chat</h1>
          <p class="page-subtitle">Real-time team channels &amp; 1-on-1 skill exchange direct messages.</p>
        </div>
        ${
          typeof Notification !== "undefined" && Notification.permission === "default"
            ? `<button class="btn btn-sm" onclick="App.requestDesktopNotifications()">🔔 Enable Desktop Alerts</button>`
            : ""
        }
      </div>
      <div class="chat-shell">
        <div class="chat-sidebar" id="hub-chat-sidebar">
          ${this._renderChatSidebarContent(projectThreads, dmThreads)}
        </div>

        <div class="chat-panel" id="hub-chat-panel">
          <div style="padding:1.4rem" class="muted">
            ${
              (res.total_unread || 0) > 0
                ? `<strong style="color:var(--text)">You have ${res.total_unread} unread message(s).</strong> Click a conversation on the left to open and read.`
                : "Select a channel or student to begin chatting."
            }
          </div>
        </div>
      </div>
    `;

    if (this.activeChat) {
      await this.loadHubChatMessages(false);
    }
    this.chatPollTimer = setInterval(() => this.refreshHubChat(true), 2500);
  },

  async refreshHubChat(silent = true) {
    if (!this.user || this.view !== "messages") return;
    const sidebar = document.getElementById("hub-chat-sidebar");
    if (!sidebar) return;
    try {
      const res = await API.listThreads();
      if (this.view !== "messages" || !this.user) return;
      const projectThreads = res.project_threads || [];
      const dmThreads = res.dm_threads || [];
      this.chatThreads = { projectThreads, dmThreads };
      this._syncUnreadMaps(projectThreads, dmThreads);
      this.setChatBadge(res.total_unread || 0);
      this._checkThreadsForNewNotifications(projectThreads, dmThreads, false);

      // Refresh students list if a brand-new DM peer registered after initial load
      const unknownPeer = dmThreads.some((d) => !this.students.some((s) => s.id === d.id));
      if (unknownPeer) {
        const stuRes = await API.listStudents();
        this.students = stuRes.students || this.students;
      }

      if (!this.activeChat && this._explicitChatNav) {
        this.activeChat = this._pickDefaultChat(projectThreads, dmThreads);
      }

      sidebar.innerHTML = this._renderChatSidebarContent(projectThreads, dmThreads);

      if (this.activeChat) {
        await this.loadHubChatMessages(silent);
      }
    } catch (_) {
      /* ignore transient poll errors */
    }
  },

  selectChat(type, id) {
    const list = type === "project" ? this.chatThreads.projectThreads : this.chatThreads.dmThreads;
    const match = (list || []).find((t) => t.id === Number(id));
    const stu = type === "dm" ? this.students.find((s) => s.id === Number(id)) : null;
    const title = match?.name || stu?.name || (type === "project" ? "Team Channel" : "Student");
    this.activeChat = { type, id: Number(id), title };
    this._explicitChatNav = true;
    this._lastFeedKey = null;
    this.renderMessages(document.getElementById("main-content"));
  },

  async loadHubChatMessages(silent = false) {
    const chat = this.activeChat;
    if (!chat || !this.user) return;
    const panel = document.getElementById("hub-chat-panel");
    if (!panel) return;
    try {
      const markRead = !silent || this._isTabFocused();
      const data =
        chat.type === "project"
          ? await API.getProjectMessages(chat.id, markRead)
          : await API.getDmMessages(chat.id, markRead);
      // Guard against account/thread switch while request was in flight
      if (!this.activeChat || this.activeChat.type !== chat.type || this.activeChat.id !== chat.id) {
        return;
      }
      if (chat.type === "dm" && data.peer?.name) {
        this.activeChat.title = data.peer.name;
      }
      const msgs = data.messages || [];
      const feedKey = `${chat.type}:${chat.id}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      const existingFeed = document.getElementById("hub-chat-feed");

      if (!silent || !existingFeed) {
        this._lastFeedKey = feedKey;
        panel.innerHTML = `
          <div style="padding:0.8rem 1rem;border-bottom:1px solid var(--border);font-weight:700">
            ${chat.type === "project" ? "# " : "💬 "}${esc(this.activeChat.title)}
          </div>
          <div class="chat-messages" id="hub-chat-feed">${this.renderMessageList(msgs)}</div>
          <form class="chat-input-bar" onsubmit="event.preventDefault(); App.sendHubMessage(this)">
            <input class="input" name="content" placeholder="Type a message..." style="flex:1" required />
            <button class="btn btn-primary" type="submit">Send</button>
          </form>
        `;
        const feed = document.getElementById("hub-chat-feed");
        if (feed) feed.scrollTop = feed.scrollHeight;
        if (markRead) this._clearLocalThreadUnread(chat.type, chat.id);
      } else if (feedKey !== this._lastFeedKey) {
        const nearBottom =
          existingFeed.scrollHeight - existingFeed.scrollTop - existingFeed.clientHeight < 80;
        this._lastFeedKey = feedKey;
        existingFeed.innerHTML = this.renderMessageList(msgs);
        if (nearBottom) existingFeed.scrollTop = existingFeed.scrollHeight;
        if (markRead) this._clearLocalThreadUnread(chat.type, chat.id);
      }
    } catch (err) {
      if (!silent) {
        panel.innerHTML = `<div style="padding:1.2rem" class="muted">${esc(err.message)}</div>`;
      }
    }
  },

  _clearLocalThreadUnread(type, id) {
    const list = type === "project" ? this.chatThreads.projectThreads : this.chatThreads.dmThreads;
    const item = (list || []).find((t) => t.id === id);
    if (item && item.unread_count) {
      item.unread_count = 0;
      this._syncUnreadMaps(this.chatThreads.projectThreads, this.chatThreads.dmThreads);
      const total =
        this.chatThreads.projectThreads.reduce((a, t) => a + (t.unread_count || 0), 0) +
        this.chatThreads.dmThreads.reduce((a, t) => a + (t.unread_count || 0), 0);
      this.setChatBadge(total);
      const sidebar = document.getElementById("hub-chat-sidebar");
      if (sidebar) {
        sidebar.innerHTML = this._renderChatSidebarContent(
          this.chatThreads.projectThreads,
          this.chatThreads.dmThreads
        );
      }
    }
  },

  async sendHubMessage(form) {
    const content = form.content.value.trim();
    if (!content || !this.activeChat) return;
    try {
      let sent;
      if (this.activeChat.type === "project") {
        sent = await API.sendProjectMessage(this.activeChat.id, content);
        this._broadcastChatMessage({
          event: "new_message",
          thread_type: "project",
          thread_id: this.activeChat.id,
          thread_title: this.activeChat.title,
          sender_id: this.user.id,
          message: sent.message,
        });
      } else {
        sent = await API.sendDmMessage(this.activeChat.id, content);
        this._broadcastChatMessage({
          event: "new_message",
          thread_type: "dm",
          thread_id: this.user.id,
          thread_title: this.user.name,
          recipient_id: this.activeChat.id,
          sender_id: this.user.id,
          message: sent.message,
        });
      }
      form.content.value = "";
      await this.refreshHubChat(false);
      const input = document.querySelector("#hub-chat-panel input[name='content']");
      if (input) input.focus();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- MY PROFILE & INVITES ---------------- */
  async renderProfile(main) {
    if (!this.user) {
      main.innerHTML = `<div class="card">Sign in to edit your profile, skills, and view invitations.</div>`;
      return;
    }
    const [reqData, studentData, myProjRes] = await Promise.all([
      API.myJoinRequests(),
      API.getStudent(this.user.id),
      API.listProjects("?mine=true"),
    ]);
    const u = studentData.student;
    const invites = (reqData.my_requests || []).filter((r) => r.kind === "invite");
    const myApps = (reqData.my_requests || []).filter((r) => r.kind === "request");
    const incoming = reqData.incoming_requests || [];
    const myProjects = myProjRes.projects || [];
    const activeProjects = myProjects.filter((p) => p.status !== "completed");

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">My Student Profile &amp; Skill Exchange</h1>
          <p class="page-subtitle">Keep your offered &amp; wanted skills updated to sharpen Smart Match recommendations.</p>
        </div>
        <a href="/my-projects" class="btn btn-primary" onclick="event.preventDefault(); App.navigate('my-projects')">
          My Current Projects (${activeProjects.length}) →
        </a>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0">Edit Profile &amp; Skills</h3>
          <form onsubmit="event.preventDefault(); App.saveProfile(this)">
            <div class="grid-2" style="gap:0.7rem">
              <div class="form-group">
                <label class="form-label">Full Name</label>
                <input class="input w-full" name="name" value="${esc(u.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Availability (hrs/week)</label>
                <input class="input w-full" type="number" name="availability_hours" min="1" max="60" value="${u.availability_hours}" />
              </div>
            </div>
            <div class="grid-2" style="gap:0.7rem">
              <div class="form-group">
                <label class="form-label">University</label>
                <input class="input w-full" name="university" value="${esc(u.university)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Major &amp; Year</label>
                <input class="input w-full" name="major" value="${esc(u.major)}" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Bio</label>
              <textarea class="textarea w-full" name="bio" rows="3">${esc(u.bio)}</textarea>
            </div>
            <div style="border-top:1px solid var(--border);padding-top:0.8rem;margin:0.8rem 0 0.4rem">
              <div class="form-label" style="font-size:0.85rem;margin-bottom:0.5rem">Contact Details</div>
              <div class="grid-2" style="gap:0.7rem">
                <div class="form-group">
                  <label class="form-label">Email</label>
                  <input class="input w-full" value="${esc(u.email)}" disabled />
                </div>
                <div class="form-group">
                  <label class="form-label">Phone Number</label>
                  <input class="input w-full" name="phone" value="${esc(u.phone || "")}" placeholder="+1 (555) 234-5678" />
                </div>
              </div>
              <div class="grid-2" style="gap:0.7rem">
                <div class="form-group">
                  <label class="form-label">Discord / Handle</label>
                  <input class="input w-full" name="discord_handle" value="${esc(u.discord_handle || "")}" placeholder="@username" />
                </div>
                <div class="form-group">
                  <label class="form-label">GitHub URL</label>
                  <input class="input w-full" name="github_url" value="${esc(u.github_url || "")}" placeholder="https://github.com/username" />
                </div>
              </div>
              <div class="grid-2" style="gap:0.7rem">
                <div class="form-group">
                  <label class="form-label">LinkedIn URL</label>
                  <input class="input w-full" name="linkedin_url" value="${esc(u.linkedin_url || "")}" placeholder="https://linkedin.com/in/username" />
                </div>
                <div class="form-group">
                  <label class="form-label">Portfolio / Website</label>
                  <input class="input w-full" name="portfolio_url" value="${esc(u.portfolio_url || "")}" placeholder="https://yoursite.dev" />
                </div>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Skills I Offer (comma-separated, optional :level 1-5, e.g. React:5, Python:4)</label>
              <input class="input w-full" name="offered_skills" value="${u.offered_skills.map((s) => `${s.name}:${s.proficiency}`).join(", ")}" />
            </div>
            <div class="form-group">
              <label class="form-label">Skills I Want to Learn (comma-separated, e.g. PyTorch:4, Docker:3)</label>
              <input class="input w-full" name="wanted_skills" value="${u.wanted_skills.map((s) => `${s.name}:${s.proficiency}`).join(", ")}" />
            </div>
            <button class="btn btn-primary" type="submit">Save Profile &amp; Recalculate Matches</button>
          </form>
        </div>

        <div style="display:flex;flex-direction:column;gap:1rem">
          ${(() => {
            const pendingInvites = invites.filter((i) => i.status === "pending");
            const totalPending = pendingInvites.length + incoming.length;
            const requestsCardHtml = `
              <div class="card ${totalPending ? "req-card-highlight" : ""}" id="profile-requests-card">
                <div class="row-between" style="margin-bottom:0.65rem">
                  <h3 style="margin:0">Invitations &amp; Requests ${totalPending ? `(${totalPending} pending)` : ""}</h3>
                  ${totalPending ? `<span class="status-badge status-recruiting">Action Needed</span>` : ""}
                </div>
                ${
                  pendingInvites.length
                    ? `<h4 style="margin:0.4rem 0 0.5rem">Project Invitations Sent to You</h4>` +
                      pendingInvites
                        .map(
                          (i) => `
                      <div class="req-item-card invite">
                        <div class="row-between" style="align-items:flex-start;margin-bottom:0.45rem;flex-wrap:wrap">
                          <div class="row-gap">
                            ${this.renderAvatarWithBadge({
                              id: i.project_lead_id,
                              name: i.project_lead_name,
                              avatar_color: i.project_lead_avatar_color,
                              initials: i.project_lead_initials,
                            })}
                            <div>
                              <div><strong>${esc(i.project_title)}</strong></div>
                              <div class="muted" style="font-size:0.8rem">
                                Invited by
                                ${
                                  i.project_lead_id
                                    ? `<a href="#" onclick="event.preventDefault(); App.showStudentModal(${i.project_lead_id})">${esc(i.project_lead_name)}</a>`
                                    : esc(i.project_lead_name || "Project Lead")
                                }
                                ${i.project_lead_major ? ` · ${esc(i.project_lead_major)}` : ""}
                              </div>
                            </div>
                          </div>
                          <div class="row-gap">
                            <button class="btn btn-success btn-sm" onclick="App.respondJoin(${i.id}, 'accept')">Accept</button>
                            <button class="btn btn-danger btn-sm" onclick="App.respondJoin(${i.id}, 'decline')">Decline</button>
                          </div>
                        </div>
                        <div style="font-size:0.84rem;margin-bottom:0.4rem"><strong>Role:</strong> ${esc(i.proposed_role)}</div>
                        ${i.message ? `<div class="muted" style="margin-bottom:0.5rem">"${esc(i.message)}"</div>` : ""}
                        <div class="row-gap" style="flex-wrap:wrap">
                          ${
                            i.project_lead_id
                              ? `<button class="btn btn-sm" onclick="App.showStudentModal(${i.project_lead_id})">View Sender Profile</button>
                                 <button class="btn btn-sm" onclick="App.openDm(${i.project_lead_id})">Message Sender</button>`
                              : ""
                          }
                          <button class="btn btn-sm" onclick="App.openWorkspace(${i.project_id})">View Project</button>
                        </div>
                      </div>`
                        )
                        .join("")
                    : `<div class="muted" style="margin-bottom:0.7rem">No pending project invitations.</div>`
                }

                ${
                  incoming.length
                    ? `<h4 style="margin:0.8rem 0 0.5rem">Incoming Requests to Your Projects (${incoming.length})</h4>` +
                      incoming
                        .map(
                          (r) => `
                        <div class="req-item-card">
                          <div class="row-between" style="align-items:flex-start;margin-bottom:0.5rem;flex-wrap:wrap">
                            <div class="row-gap">
                              ${this.renderAvatarWithBadge({
                                id: r.user_id,
                                name: r.user_name,
                                avatar_color: r.user_avatar_color,
                                initials: r.user_initials,
                              })}
                              <div>
                                <div>
                                  <a href="#" style="font-weight:700" onclick="event.preventDefault(); App.showStudentModal(${r.user_id})">${esc(r.user_name)}</a>
                                  <span class="muted">requested to join</span>
                                  <a href="#" onclick="event.preventDefault(); App.openWorkspace(${r.project_id})">${esc(r.project_title)}</a>
                                </div>
                                <div class="muted" style="font-size:0.8rem">
                                  ${esc(r.user_major || "Student")}${r.user_university ? ` · ${esc(r.user_university)}` : ""}
                                </div>
                              </div>
                            </div>
                            <div class="row-gap">
                              <button class="btn btn-success btn-sm" onclick="App.respondJoin(${r.id}, 'accept')">Accept</button>
                              <button class="btn btn-danger btn-sm" onclick="App.respondJoin(${r.id}, 'decline')">Decline</button>
                            </div>
                          </div>
                          <div style="font-size:0.84rem;margin-bottom:0.35rem"><strong>Proposed Role:</strong> ${esc(r.proposed_role || "Contributor")}</div>
                          ${r.message ? `<div class="muted" style="margin-bottom:0.45rem">"${esc(r.message)}"</div>` : ""}
                          ${
                            (r.user_skills || []).length
                              ? `<div class="chip-list" style="margin-bottom:0.55rem">${r.user_skills
                                  .slice(0, 5)
                                  .map((sk) => `<span class="chip chip-offered">${esc(sk.name)} L${sk.proficiency}</span>`)
                                  .join("")}</div>`
                              : ""
                          }
                          <div class="row-gap" style="flex-wrap:wrap">
                            <button class="btn btn-sm" onclick="App.showStudentModal(${r.user_id})">View Sender Profile</button>
                            <button class="btn btn-sm" onclick="App.openDm(${r.user_id})">Message ${esc(r.user_name.split(" ")[0])}</button>
                            <button class="btn btn-sm" onclick="App.openWorkspace(${r.project_id})">Open Project</button>
                          </div>
                        </div>`
                        )
                        .join("")
                    : ""
                }

                ${
                  myApps.length
                    ? `<h4 style="margin:0.8rem 0 0.4rem">My Applications</h4>` +
                      myApps
                        .map(
                          (a) => `
                            <div class="row-between" style="margin-bottom:0.35rem">
                              <span class="muted">• ${esc(a.project_title)} (${esc(a.proposed_role)}) — <strong>${esc(a.status)}</strong></span>
                              ${a.status === "accepted" ? `<button class="btn btn-sm" onclick="App.openWorkspace(${a.project_id})">Open →</button>` : ""}
                            </div>`
                        )
                        .join("")
                    : ""
                }
                ${
                  invites.filter((i) => i.status === "accepted").length
                    ? `<h4 style="margin:0.8rem 0 0.4rem">Accepted Invitations</h4>` +
                      invites
                        .filter((i) => i.status === "accepted")
                        .map(
                          (i) => `
                            <div class="row-between" style="margin-bottom:0.35rem">
                              <span class="muted">• ${esc(i.project_title)} (${esc(i.proposed_role)})</span>
                              <button class="btn btn-sm" onclick="App.openWorkspace(${i.project_id})">Open →</button>
                            </div>`
                        )
                        .join("")
                    : ""
                }
              </div>
            `;

            const acceptedProjectsCardHtml = `
              <div class="card">
                <div class="row-between" style="margin-bottom:0.6rem">
                  <h3 style="margin:0">Current Accepted Projects (${activeProjects.length})</h3>
                  <a href="/my-projects" class="btn btn-sm" onclick="event.preventDefault(); App.navigate('my-projects')">Open Page →</a>
                </div>
                ${
                  activeProjects.length
                    ? activeProjects
                        .map((p) => {
                          const me = p.members.find((m) => m.user_id === this.user.id);
                          return `
                            <div style="padding:0.7rem;border:1px solid var(--border);border-radius:10px;margin-bottom:0.55rem;background:var(--surface-alt)">
                              <div class="row-between">
                                <div>
                                  <strong>${esc(p.title)}</strong>
                                  <div class="muted">${esc(me?.role || "Member")} · ${p.progress}% done</div>
                                </div>
                                <button class="btn btn-primary btn-sm" onclick="App.openWorkspace(${p.id})">Open →</button>
                              </div>
                            </div>`;
                        })
                        .join("")
                    : `<div class="muted">No active accepted projects yet. Accept an invite or join a project from the marketplace!</div>`
                }
              </div>
            `;

            return totalPending
              ? requestsCardHtml + acceptedProjectsCardHtml
              : acceptedProjectsCardHtml + requestsCardHtml;
          })()}

          <div class="card">
            <h3 style="margin-top:0">Reputation &amp; Peer Reviews (${starsStr(u.average_rating)})</h3>
            <div class="chip-list" style="margin-bottom:0.8rem">
              ${Object.entries(u.endorsements || {})
                .map(([skill, count]) => `<span class="chip chip-covered">★ ${esc(skill)} ×${count}</span>`)
                .join("") || `<span class="muted">No skill endorsements yet.</span>`}
            </div>
            ${
              (u.reviews_received || []).length
                ? u.reviews_received
                    .map(
                      (r) => `
                  <div style="padding:0.65rem;border:1px solid var(--border);border-radius:10px;margin-bottom:0.5rem">
                    <div class="row-between">
                      <strong>${esc(r.reviewer_name)}</strong>
                      <span class="stars">${"★".repeat(r.rating)}</span>
                    </div>
                    <div class="muted" style="font-size:0.76rem">Project: ${esc(r.project_title)}</div>
                    <p style="margin:0.35rem 0 0;font-size:0.84rem">${esc(r.comment)}</p>
                  </div>`
                    )
                    .join("")
                : `<div class="muted">Complete project collaborations to receive peer reviews.</div>`
            }
          </div>
        </div>
      </div>
    `;
  },

  /* ---------------- SEPARATE PAGE: MY CURRENT / ACCEPTED PROJECTS ---------------- */
  async renderMyProjects(main) {
    if (!this.user) {
      main.innerHTML = `
        <div class="card">
          <h2 style="margin-top:0">My Current Projects</h2>
          <p class="muted">Please sign in to view your accepted and active projects.</p>
          <button class="btn btn-primary" onclick="App.showAuthModal('login')">Sign In</button>
        </div>`;
      return;
    }

    const res = await API.listProjects("?mine=true");
    const myProjects = res.projects || [];
    const active = myProjects.filter((p) => p.status !== "completed");
    const completed = myProjects.filter((p) => p.status === "completed");

    const renderCard = (p) => {
      const me = p.members.find((m) => m.user_id === this.user.id);
      return `
        <div class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div class="row-between" style="margin-bottom:0.45rem">
              <span class="status-badge status-${esc(p.status)}">${esc(p.status.replace("_", " "))}</span>
              <span class="chip chip-offered">${esc(me?.role || "Contributor")}${me?.is_lead ? " (Lead)" : ""}</span>
            </div>
            <h3 style="margin:0.25rem 0 0.35rem;font-size:1.1rem;cursor:pointer" onclick="App.openWorkspace(${p.id})">${esc(p.title)}</h3>
            <p class="muted" style="margin:0 0 0.8rem">${esc(p.summary)}</p>

            <div style="margin-bottom:0.75rem">
              <div class="row-between" style="font-size:0.78rem;font-weight:600;margin-bottom:0.25rem">
                <span>Project Progress</span><span>${p.progress}% (${p.task_counts.done}/${p.total_tasks} tasks)</span>
              </div>
              <div class="progress-wrap"><div class="progress-fill" style="width:${p.progress}%"></div></div>
            </div>

            <div class="muted" style="font-size:0.78rem;margin-bottom:0.75rem">
              Team: ${p.current_team_size}/${p.max_team_size} members · Skill Coverage: <strong>${p.skill_coverage.coverage_pct}%</strong>
            </div>
          </div>

          <div class="row-gap" style="border-top:1px solid var(--border);padding-top:0.75rem;flex-wrap:wrap;justify-content:flex-end">
            <button class="btn btn-sm" onclick="App.openWorkspace(${p.id}, 'tasks')">Task Board</button>
            <button class="btn btn-sm" onclick="App.openWorkspace(${p.id}, 'chat')">Team Chat</button>
            <button class="btn btn-primary btn-sm" onclick="App.openWorkspace(${p.id}, 'overview')">Open Workspace →</button>
          </div>
        </div>
      `;
    };

    main.innerHTML = `
      <div style="margin-bottom:0.8rem">
        <a href="/profile" class="btn btn-sm" onclick="event.preventDefault(); App.navigate('profile')">← Back to My Profile</a>
      </div>
      <div class="page-header">
        <div>
          <h1 class="page-title">My Current &amp; Accepted Projects</h1>
          <p class="page-subtitle">Direct access to every project you lead, joined, or accepted an invitation for.</p>
        </div>
        <div class="row-gap">
          <button class="btn" onclick="App.navigate('marketplace')">Browse More Projects</button>
          <button class="btn btn-primary" onclick="App.showCreateProjectModal()">+ Launch Project</button>
        </div>
      </div>

      <h2 style="font-size:1.1rem;margin:0 0 0.75rem">Active Projects (${active.length})</h2>
      ${
        active.length
          ? `<div class="grid-2" style="margin-bottom:1.6rem">${active.map(renderCard).join("")}</div>`
          : `<div class="card muted" style="margin-bottom:1.6rem">You don't have any active accepted projects yet. Accept an invitation on <a href="/profile" onclick="event.preventDefault(); App.navigate('profile')">My Profile</a> or join one from the Projects marketplace.</div>`
      }

      ${
        completed.length
          ? `<h2 style="font-size:1.1rem;margin:0 0 0.75rem">Completed Projects (${completed.length})</h2>
             <div class="grid-2">${completed.map(renderCard).join("")}</div>`
          : ""
      }
    `;
  },

  parseSkillInput(str) {
    return str
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const [name, lvl] = item.split(":");
        return {
          name: name.trim(),
          proficiency: Math.max(1, Math.min(5, Number(lvl) || 3)),
        };
      });
  },

  async saveProfile(form) {
    try {
      await API.updateProfile({
        name: form.name.value,
        university: form.university.value,
        major: form.major.value,
        availability_hours: Number(form.availability_hours.value),
        bio: form.bio.value,
        phone: form.phone.value,
        discord_handle: form.discord_handle.value,
        github_url: form.github_url.value,
        linkedin_url: form.linkedin_url.value,
        portfolio_url: form.portfolio_url.value,
        offered_skills: this.parseSkillInput(form.offered_skills.value),
        wanted_skills: this.parseSkillInput(form.wanted_skills.value),
      });
      await this.refreshUser();
      this.students = (await API.listStudents()).students || [];
      this.toast("Profile saved! Smart Matchmaker updated.");
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  renderContactDetails(u) {
    const gh = safeUrl(u.github_url);
    const li = safeUrl(u.linkedin_url);
    const pf = safeUrl(u.portfolio_url);
    return `
      <div class="contact-box">
        <div class="form-label" style="margin-bottom:0.5rem">Contact Details</div>
        <div class="contact-grid">
          <div class="contact-item">
            <span class="contact-label">Email</span>
            <span class="contact-val">${u.email ? `<a href="mailto:${esc(u.email)}">${esc(u.email)}</a>` : "—"}</span>
          </div>
          <div class="contact-item">
            <span class="contact-label">Phone</span>
            <span class="contact-val">${u.phone ? `<a href="tel:${esc(u.phone)}">${esc(u.phone)}</a>` : "Not provided"}</span>
          </div>
          <div class="contact-item">
            <span class="contact-label">Discord / Handle</span>
            <span class="contact-val">${u.discord_handle ? esc(u.discord_handle) : "Not provided"}</span>
          </div>
          <div class="contact-item">
            <span class="contact-label">GitHub</span>
            <span class="contact-val">${gh ? `<a href="${esc(gh)}" target="_blank" rel="noopener noreferrer">${esc(u.github_url)}</a>` : "Not provided"}</span>
          </div>
          <div class="contact-item">
            <span class="contact-label">LinkedIn</span>
            <span class="contact-val">${li ? `<a href="${esc(li)}" target="_blank" rel="noopener noreferrer">${esc(u.linkedin_url)}</a>` : "Not provided"}</span>
          </div>
          <div class="contact-item">
            <span class="contact-label">Portfolio</span>
            <span class="contact-val">${pf ? `<a href="${esc(pf)}" target="_blank" rel="noopener noreferrer">${esc(u.portfolio_url)}</a>` : "Not provided"}</span>
          </div>
        </div>
      </div>
    `;
  },

  /* ---------------- MODALS ---------------- */
  async showStudentModal(studentId) {
    try {
      const res = await API.getStudent(studentId);
      const s = res.student;
      const unreadFromPeer = this.user && this.user.id !== s.id ? this.unreadBySender[s.id] || 0 : 0;
      this.openModal(`
        <div class="row-between" style="align-items:flex-start;margin-bottom:1rem">
          <div class="row-gap">
            ${this.renderAvatarWithBadge(s, "avatar-lg")}
            <div>
              <h2 style="margin:0">${esc(s.name)}</h2>
              <div class="muted">${esc(s.major)} · ${esc(s.year)} · ${esc(s.university)}</div>
              <div class="stars" style="font-size:0.86rem">${starsStr(s.average_rating)}</div>
            </div>
          </div>
          <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
        </div>
        ${
          unreadFromPeer > 0
            ? `<div class="wa-profile-banner">
                 <span><strong>💬 ${unreadFromPeer} unread message${unreadFromPeer > 1 ? "s" : ""}</strong> from ${esc(s.name)}</span>
                 <button class="btn btn-success btn-sm" onclick="App.closeModal(); App.openDm(${s.id})">Open Chat</button>
               </div>`
            : ""
        }
        <p style="font-size:0.9rem;color:#334155">${esc(s.bio)}</p>
        <div class="muted" style="margin-bottom:0.8rem">Availability: <strong>${s.availability_hours} hrs/week</strong></div>
        ${this.renderContactDetails(s)}
        <div style="margin-bottom:0.7rem">
          <div class="form-label">Skills Offered</div>
          <div class="chip-list">${s.offered_skills.map((sk) => `<span class="chip chip-offered">${esc(sk.name)} (L${sk.proficiency})</span>`).join("")}</div>
        </div>
        <div style="margin-bottom:0.9rem">
          <div class="form-label">Skills Wanted (Skill Exchange)</div>
          <div class="chip-list">${s.wanted_skills.map((sk) => `<span class="chip chip-wanted">${esc(sk.name)}</span>`).join("")}</div>
        </div>
        ${
          Object.keys(s.endorsements || {}).length
            ? `<div style="margin-bottom:0.9rem">
                <div class="form-label">Peer Endorsements</div>
                <div class="chip-list">${Object.entries(s.endorsements)
                  .map(([k, v]) => `<span class="chip chip-covered">★ ${esc(k)} ×${v}</span>`)
                  .join("")}</div>
              </div>`
            : ""
        }
        ${
          (s.reviews_received || []).length
            ? `<div class="form-label">Recent Peer Reviews</div>
               ${s.reviews_received
                 .slice(0, 3)
                 .map(
                   (r) => `
                 <div style="padding:0.6rem;background:var(--surface-alt);border-radius:9px;margin-bottom:0.45rem;font-size:0.83rem">
                   <strong>${esc(r.reviewer_name)}</strong> (${r.rating}/5 on ${esc(r.project_title)}): ${esc(r.comment)}
                 </div>`
                 )
                 .join("")}`
            : ""
        }
        <div class="row-gap" style="justify-content:flex-end;margin-top:1rem">
          ${
            this.user && this.user.id !== s.id
              ? `<button class="btn btn-primary" onclick="App.closeModal(); App.openDm(${s.id})">Send Message</button>`
              : ""
          }
        </div>
      `);
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  showCreateProjectModal() {
    this.openModal(`
      <div class="row-between" style="margin-bottom:1rem">
        <h2 style="margin:0">Create New Project</h2>
        <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
      </div>
      <form onsubmit="event.preventDefault(); App.submitCreateProject(this)">
        <div class="form-group">
          <label class="form-label">Project Title</label>
          <input class="input w-full" name="title" placeholder="e.g. AI Campus Accessibility Map" required />
        </div>
        <div class="grid-2" style="gap:0.7rem">
          <div class="form-group">
            <label class="form-label">Category</label>
            <input class="input w-full" name="category" value="Web & AI" />
          </div>
          <div class="form-group">
            <label class="form-label">Max Team Size</label>
            <input class="input w-full" type="number" name="max_team_size" min="2" max="10" value="4" />
          </div>
        </div>
        <div class="grid-2" style="gap:0.7rem">
          <div class="form-group">
            <label class="form-label">Weekly Hours / Member</label>
            <input class="input w-full" type="number" name="weekly_commitment" min="2" max="40" value="10" />
          </div>
          <div class="form-group">
            <label class="form-label">Target Deadline</label>
            <input class="input w-full" type="date" name="deadline" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Required Skills (comma-separated, e.g. React:4, FastAPI:4, Docker:3)</label>
          <input class="input w-full" name="required_skills" placeholder="React:4, Python:4, Figma:3" required />
        </div>
        <div class="form-group">
          <label class="form-label">Description &amp; Goals</label>
          <textarea class="textarea w-full" name="description" rows="3" placeholder="Describe what you're building and which complementary skills you need..." required></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Initial Milestones (comma-separated, optional)</label>
          <input class="input w-full" name="milestones" placeholder="Design Prototype, MVP API, Demo Launch" />
        </div>
        <button class="btn btn-primary w-full" type="submit">Launch Project in Marketplace</button>
      </form>
    `);
  },

  async submitCreateProject(form) {
    try {
      const reqSkills = this.parseSkillInput(form.required_skills.value).map((s) => ({
        name: s.name,
        min_proficiency: s.proficiency,
      }));
      const milestones = form.milestones.value
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
        .map((title) => ({ title }));
      const res = await API.createProject({
        title: form.title.value,
        category: form.category.value,
        max_team_size: Number(form.max_team_size.value),
        weekly_commitment: Number(form.weekly_commitment.value),
        deadline: form.deadline.value,
        description: form.description.value,
        required_skills: reqSkills,
        milestones,
      });
      this.closeModal();
      this.toast("Project launched!");
      this.openWorkspace(res.project.id);
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  showJoinRequestModal(projectId, title) {
    this.openModal(`
      <div class="row-between" style="margin-bottom:0.8rem">
        <h3 style="margin:0">Request to Join ${esc(title)}</h3>
        <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
      </div>
      <form onsubmit="event.preventDefault(); App.submitJoinRequest(${projectId}, this)">
        <div class="form-group">
          <label class="form-label">Proposed Role</label>
          <input class="input w-full" name="proposed_role" value="Complementary Contributor" required />
        </div>
        <div class="form-group">
          <label class="form-label">Pitch Message</label>
          <textarea class="textarea w-full" name="message" rows="3" placeholder="Share which skill gaps you can cover and what you'd love to learn..."></textarea>
        </div>
        <button class="btn btn-primary w-full" type="submit">Send Join Request</button>
      </form>
    `);
  },

  async submitJoinRequest(projectId, form) {
    try {
      await API.createJoinRequest(projectId, {
        kind: "request",
        proposed_role: form.proposed_role.value,
        message: form.message.value,
      });
      this.closeModal();
      this.toast("Join request sent to the project lead!");
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async showInviteModal(userId, userName) {
    const res = await API.listProjects("?mine=true");
    const ledProjects = (res.projects || []).filter(
      (p) => p.owner_id === this.user.id || p.members.some((m) => m.user_id === this.user.id && m.is_lead)
    );
    if (!ledProjects.length) {
      return this.toast("Create a project first to invite teammates!", true);
    }
    this.openModal(`
      <div class="row-between" style="margin-bottom:0.8rem">
        <h3 style="margin:0">Invite ${esc(userName)} to Project</h3>
        <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
      </div>
      <form onsubmit="event.preventDefault(); App.submitInvite(${userId}, this)">
        <div class="form-group">
          <label class="form-label">Select Project</label>
          <select class="select w-full" name="project_id">
            ${ledProjects.map((p) => `<option value="${p.id}">${esc(p.title)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Proposed Role</label>
          <input class="input w-full" name="proposed_role" value="Complementary Teammate" required />
        </div>
        <div class="form-group">
          <label class="form-label">Message</label>
          <textarea class="textarea w-full" name="message" rows="2">Your skills complement our team — let's collaborate!</textarea>
        </div>
        <button class="btn btn-primary w-full" type="submit">Send Invitation</button>
      </form>
    `);
  },

  async submitInvite(userId, form) {
    try {
      await API.createJoinRequest(Number(form.project_id.value), {
        kind: "invite",
        user_id: userId,
        proposed_role: form.proposed_role.value,
        message: form.message.value,
      });
      this.closeModal();
      this.toast("Invitation sent!");
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  showCreateTaskModal(projectId) {
    this.openModal(`
      <div class="row-between" style="margin-bottom:0.8rem">
        <h3 style="margin:0">New Project Task</h3>
        <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
      </div>
      <form onsubmit="event.preventDefault(); App.submitCreateTask(${projectId}, this)">
        <div class="form-group">
          <label class="form-label">Task Title</label>
          <input class="input w-full" name="title" required placeholder="e.g. Integrate authentication endpoint" />
        </div>
        <div class="grid-2" style="gap:0.7rem">
          <div class="form-group">
            <label class="form-label">Priority</label>
            <select class="select w-full" name="priority">
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Skill Tag</label>
            <input class="input w-full" name="skill_tag" placeholder="e.g. FastAPI" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Description</label>
          <textarea class="textarea w-full" name="description" rows="2"></textarea>
        </div>
        <button class="btn btn-primary w-full" type="submit">Create Task</button>
      </form>
    `);
  },

  async submitCreateTask(projectId, form) {
    try {
      await API.createTask(projectId, {
        title: form.title.value,
        priority: form.priority.value,
        skill_tag: form.skill_tag.value,
        description: form.description.value,
      });
      this.closeModal();
      this.toast("Task added to board");
      this.renderWorkspace(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  showAuthModal(mode = "login") {
    if (mode === "login") {
      this.openModal(`
        <div class="row-between" style="margin-bottom:0.8rem">
          <h2 style="margin:0">Sign In to SkillSphere</h2>
          <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); App.submitLogin(this)">
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="input w-full" type="email" name="email" placeholder="maya@skillsphere.edu" required />
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="input w-full" type="password" name="password" placeholder="demo1234" required />
          </div>
          <button class="btn btn-primary w-full" type="submit">Sign In</button>
        </form>
        <p class="muted" style="margin-top:0.8rem">Demo password for seeded accounts: <code>demo1234</code></p>
      `);
    } else {
      this.openModal(`
        <div class="row-between" style="margin-bottom:0.8rem">
          <h2 style="margin:0">Create Student Profile</h2>
          <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
        </div>
        <form onsubmit="event.preventDefault(); App.submitRegister(this)">
          <div class="grid-2" style="gap:0.7rem">
            <div class="form-group"><label class="form-label">Full Name</label><input class="input w-full" name="name" required /></div>
            <div class="form-group"><label class="form-label">University Email</label><input class="input w-full" type="email" name="email" required /></div>
          </div>
          <div class="grid-2" style="gap:0.7rem">
            <div class="form-group"><label class="form-label">Password</label><input class="input w-full" type="password" name="password" minlength="4" required /></div>
            <div class="form-group"><label class="form-label">Major</label><input class="input w-full" name="major" value="Computer Science" /></div>
          </div>
          <div class="grid-2" style="gap:0.7rem">
            <div class="form-group"><label class="form-label">Phone Number</label><input class="input w-full" name="phone" placeholder="+1 (555) 234-5678" /></div>
            <div class="form-group"><label class="form-label">Discord / Handle</label><input class="input w-full" name="discord_handle" placeholder="@username" /></div>
          </div>
          <div class="grid-2" style="gap:0.7rem">
            <div class="form-group"><label class="form-label">GitHub URL</label><input class="input w-full" name="github_url" placeholder="https://github.com/username" /></div>
            <div class="form-group"><label class="form-label">LinkedIn URL</label><input class="input w-full" name="linkedin_url" placeholder="https://linkedin.com/in/username" /></div>
          </div>
          <div class="form-group">
            <label class="form-label">Portfolio / Website</label>
            <input class="input w-full" name="portfolio_url" placeholder="https://yoursite.dev" />
          </div>
          <div class="form-group">
            <label class="form-label">Skills You Offer (comma-separated)</label>
            <input class="input w-full" name="offered_skills" placeholder="Python:4, React:3" />
          </div>
          <div class="form-group">
            <label class="form-label">Skills You Want to Learn (comma-separated)</label>
            <input class="input w-full" name="wanted_skills" placeholder="PyTorch:4, Docker:3" />
          </div>
          <button class="btn btn-primary w-full" type="submit">Create Account</button>
        </form>
      `);
    }
  },

  async submitLogin(form) {
    try {
      this.clearChatSession();
      await API.login({ email: form.email.value, password: form.password.value });
      await this.refreshUser();
      this.closeModal();
      this.toast(`Welcome back, ${this.user.name}!`);
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async submitRegister(form) {
    try {
      this.clearChatSession();
      await API.register({
        name: form.name.value,
        email: form.email.value,
        password: form.password.value,
        major: form.major.value,
        phone: form.phone.value,
        discord_handle: form.discord_handle.value,
        github_url: form.github_url.value,
        linkedin_url: form.linkedin_url.value,
        portfolio_url: form.portfolio_url.value,
        offered_skills: this.parseSkillInput(form.offered_skills.value),
        wanted_skills: this.parseSkillInput(form.wanted_skills.value),
      });
      await this.refreshUser();
      this.closeModal();
      this.toast(`Welcome to SkillSphere, ${this.user.name}!`);
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },
};

window.addEventListener("popstate", () => {
  const path = window.location.pathname;
  const view = path === "/my-projects" ? "my-projects" : path === "/profile" ? "profile" : "matchmaker";
  App.navigate(view, { skipHistory: true });
});

window.addEventListener("focus", () => App.onTabBecameActive());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) App.onTabBecameActive();
});
window.addEventListener("beforeunload", () => App.stopChatStream());

window.addEventListener("DOMContentLoaded", () => App.init());
