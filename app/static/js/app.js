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

function svgIcon(name, cls = "ui-ico") {
  const paths = {
    phone: `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>`,
    phoneOff: `<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/>`,
    video: `<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>`,
    camOff: `<path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/><line x1="1" y1="1" x2="23" y2="23"/>`,
    mic: `<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>`,
    micOff: `<line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>`,
    paperclip: `<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>`,
    stop: `<rect x="6" y="6" width="12" height="12" rx="2"/>`,
    doc: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>`,
    file: `<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>`,
    chat: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
    mail: `<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>`,
    send: `<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>`,
  };
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.file}</svg>`;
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
  notifications: [],
  unreadNotifCount: 0,
  notifDropdownOpen: false,
  typingUsers: {}, // { 'dm:7': { name, expiresAt }, ... }
  _typingLastSentAt: 0,
  _typingClearTimer: null,
  chatSearchQuery: "",
  chatSidebarFilter: "",
  wsChatSearchQuery: "",
  _activeHubMessages: [],
  _activeWsMessages: [],
  _pendingHubFile: null,
  _pendingWsFile: null,
  _mediaRecorder: null,
  _recChunks: [],
  _recTarget: null,
  _recTimer: null,
  _recSeconds: 0,
  activeCall: null, // { id, callType, peer, direction, status, muted, camOff, startedAt }
  _pc: null,
  _localStream: null,
  _remoteStream: null,
  _pendingOffer: null,
  _pendingIce: [],
  _callTimerInterval: null,
  _ringInterval: null,
  _lastFeedKey: null,
  _lastWsFeedKey: null,
  _notifiedMessageIds: new Set(),
  _knownMaxMsgId: 0,
  pendingInvitesCount: 0,
  pendingSwapsCount: 0,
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
      await Promise.all([
        this.refreshInviteCount(),
        this.refreshChatBadge(true),
        this.refreshNotifications(),
        this.refreshSwapCount(),
      ]);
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
    await Promise.all([
      this.refreshInviteCount(),
      this.refreshChatBadge(true),
      this.refreshNotifications(),
      this.refreshSwapCount(),
    ]);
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
        } else if (data.event === "notification" && data.notification) {
          this.handleIncomingNotificationEvent(data.notification);
        } else if (data.event === "typing" && data.sender_id !== this.user.id) {
          this.handleTypingEvent(data);
        } else if (data.event === "call_offer") {
          this.handleIncomingCallOffer(data);
        } else if (data.event === "call_answer") {
          this.handleCallAnswer(data);
        } else if (data.event === "call_candidate") {
          this.handleCallCandidate(data);
        } else if (data.event === "call_ended") {
          this.handleCallEnded(data);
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

  async handleIncomingNotificationEvent(notif) {
    if (!this.user || !notif) return;
    await this.refreshNotifications();
    if (notif.kind === "swap") {
      await this.refreshSwapCount();
      if (this.view === "swaps") {
        this.renderSwaps(document.getElementById("main-content"));
      }
    }
    // Join requests already trigger their own rich toast
    if (notif.kind !== "join_request" && notif.kind !== "invite") {
      this.playNotificationTone();
      this.toast(`${notif.title}${notif.body ? `: ${notif.body}` : ""}`);
    }
  },

  handleTypingEvent(ev) {
    if (!this.user || !ev) return;
    const key = `${ev.thread_type}:${ev.thread_id}`;
    if (ev.is_typing) {
      this.typingUsers[key] = { name: ev.sender_name, expiresAt: Date.now() + 3600 };
    } else {
      delete this.typingUsers[key];
    }
    this.renderTypingIndicator();
  },

  renderTypingIndicator() {
    const now = Date.now();
    // Prune expired
    Object.keys(this.typingUsers).forEach((k) => {
      if (this.typingUsers[k].expiresAt <= now) delete this.typingUsers[k];
    });
    const hubEl = document.getElementById("hub-typing-indicator");
    if (hubEl && this.activeChat) {
      const entry = this.typingUsers[`${this.activeChat.type}:${this.activeChat.id}`];
      if (entry) {
        hubEl.textContent = `${entry.name} is typing...`;
        hubEl.classList.remove("hidden");
      } else {
        hubEl.classList.add("hidden");
      }
    }
    const wsEl = document.getElementById("ws-typing-indicator");
    if (wsEl && this.view === "workspace" && this.activeProjectId) {
      const entry = this.typingUsers[`project:${this.activeProjectId}`];
      if (entry) {
        wsEl.textContent = `${entry.name} is typing...`;
        wsEl.classList.remove("hidden");
      } else {
        wsEl.classList.add("hidden");
      }
    }
  },

  notifyTyping(type, id, isTyping = true) {
    if (!this.user || !id) return;
    const now = Date.now();
    if (isTyping && now - this._typingLastSentAt < 1800) return;
    this._typingLastSentAt = isTyping ? now : 0;
    API.sendTyping(type, id, isTyping).catch(() => {});
    if (this._typingClearTimer) clearTimeout(this._typingClearTimer);
    if (isTyping) {
      this._typingClearTimer = setTimeout(() => {
        API.sendTyping(type, id, false).catch(() => {});
      }, 2800);
    }
  },

  /* ---------------- WEBRTC AUDIO & VIDEO CALLING ---------------- */
  _createPeerConnection(callId) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    pc.onicecandidate = (e) => {
      if (e.candidate && this.activeCall?.id === callId) {
        API.sendIceCandidate(callId, e.candidate.toJSON()).catch(() => {});
      }
    };
    pc.ontrack = (e) => {
      if (!this._remoteStream) this._remoteStream = new MediaStream();
      e.streams[0]?.getTracks().forEach((tr) => {
        if (!this._remoteStream.getTracks().some((x) => x.id === tr.id)) {
          this._remoteStream.addTrack(tr);
        }
      });
      if (!e.streams.length && e.track) {
        this._remoteStream.addTrack(e.track);
      }
      this._attachCallMediaElements();
    };
    pc.onconnectionstatechange = () => {
      if (["failed", "disconnected", "closed"].includes(pc.connectionState) && this.activeCall) {
        this.hangupCall();
      }
    };
    return pc;
  },

  _startRingtone() {
    this._stopRingtone();
    this.playNotificationTone();
    this._ringInterval = setInterval(() => this.playNotificationTone(), 2200);
  },

  _stopRingtone() {
    if (this._ringInterval) {
      clearInterval(this._ringInterval);
      this._ringInterval = null;
    }
  },

  async startCall(peerId, callType = "audio") {
    if (!this.user) {
      this.showAuthModal("login");
      return;
    }
    if (this.activeCall) {
      this.toast("You are already in a call", true);
      return;
    }
    if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      this.toast("Audio/Video calling requires a WebRTC-capable browser.", true);
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === "video",
      });
    } catch (_) {
      this.toast("Microphone/camera permission denied or unavailable.", true);
      return;
    }

    const peer =
      this.students.find((s) => s.id === Number(peerId)) || {
        id: Number(peerId),
        name: "Student",
        initials: "SS",
        avatar_color: "#4f46e5",
        avatar_url: "",
      };

    this._localStream = stream;
    this._remoteStream = new MediaStream();
    this._pendingIce = [];
    this._pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    stream.getTracks().forEach((tr) => this._pc.addTrack(tr, stream));
    this._pc.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((tr) => this._remoteStream.addTrack(tr));
      this._attachCallMediaElements();
    };

    try {
      const offer = await this._pc.createOffer();
      await this._pc.setLocalDescription(offer);
      const res = await API.startCall({
        callee_id: Number(peerId),
        call_type: callType,
        offer: this._pc.localDescription.toJSON(),
      });
      const call = res.call;
      this.activeCall = {
        id: call.id,
        callType,
        peer,
        direction: "outgoing",
        status: "ringing",
        muted: false,
        camOff: false,
        startedAt: null,
      };
      this._pc.onicecandidate = (e) => {
        if (e.candidate && this.activeCall?.id === call.id) {
          API.sendIceCandidate(call.id, e.candidate.toJSON()).catch(() => {});
        }
      };
      this._renderCallOverlay();
    } catch (err) {
      this._cleanupCallState();
      this.toast(err.message, true);
    }
  },

  handleIncomingCallOffer(data) {
    const call = data?.call;
    if (!call || !this.user || call.callee_id !== this.user.id) return;
    if (this.activeCall) {
      API.endCall(call.id, "decline").catch(() => {});
      return;
    }
    this._pendingOffer = data.offer;
    this._pendingIce = [];
    this.activeCall = {
      id: call.id,
      callType: call.call_type || "audio",
      peer: call.caller,
      direction: "incoming",
      status: "ringing",
      muted: false,
      camOff: false,
      startedAt: null,
    };
    this._startRingtone();
    this._renderCallOverlay();
  },

  async acceptIncomingCall() {
    if (!this.activeCall || !this._pendingOffer) return;
    const call = this.activeCall;
    this._stopRingtone();

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.callType === "video",
      });
    } catch (_) {
      this.toast("Microphone/camera permission denied.", true);
      await this.declineIncomingCall();
      return;
    }

    try {
      this._localStream = stream;
      this._remoteStream = new MediaStream();
      this._pc = this._createPeerConnection(call.id);
      stream.getTracks().forEach((tr) => this._pc.addTrack(tr, stream));

      await this._pc.setRemoteDescription(new RTCSessionDescription(this._pendingOffer));
      this._pendingOffer = null;
      for (const cand of this._pendingIce) {
        await this._pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      this._pendingIce = [];

      const answer = await this._pc.createAnswer();
      await this._pc.setLocalDescription(answer);
      await API.answerCall(call.id, this._pc.localDescription.toJSON());

      this.activeCall.status = "active";
      this.activeCall.startedAt = Date.now();
      this._startCallTimer();
      this._renderCallOverlay();
    } catch (err) {
      this._cleanupCallState();
      this.toast(err.message || "Failed to connect call", true);
    }
  },

  async declineIncomingCall() {
    if (!this.activeCall) return;
    const callId = this.activeCall.id;
    this._cleanupCallState();
    await API.endCall(callId, "decline").catch(() => {});
  },

  async handleCallAnswer(data) {
    if (!this.activeCall || data?.call?.id !== this.activeCall.id || !this._pc) return;
    try {
      await this._pc.setRemoteDescription(new RTCSessionDescription(data.answer));
      for (const cand of this._pendingIce) {
        await this._pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      this._pendingIce = [];
      this.activeCall.status = "active";
      this.activeCall.startedAt = Date.now();
      this._startCallTimer();
      this._renderCallOverlay();
    } catch (_) {
      /* ignore */
    }
  },

  async handleCallCandidate(data) {
    if (!this.activeCall || data?.call_id !== this.activeCall.id || !data.candidate) return;
    if (this._pc && this._pc.remoteDescription) {
      await this._pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
    } else {
      this._pendingIce.push(data.candidate);
    }
  },

  handleCallEnded(data) {
    if (!this.activeCall || data?.call?.id !== this.activeCall.id) return;
    const reason = data.reason === "decline" ? "Call declined" : "Call ended";
    this._cleanupCallState();
    this.toast(reason);
  },

  async hangupCall() {
    if (!this.activeCall) return;
    const callId = this.activeCall.id;
    this._cleanupCallState();
    await API.endCall(callId, "hangup").catch(() => {});
  },

  toggleCallMute() {
    if (!this.activeCall || !this._localStream) return;
    this.activeCall.muted = !this.activeCall.muted;
    this._localStream.getAudioTracks().forEach((tr) => {
      tr.enabled = !this.activeCall.muted;
    });
    this._renderCallOverlay();
  },

  toggleCallCamera() {
    if (!this.activeCall || !this._localStream) return;
    this.activeCall.camOff = !this.activeCall.camOff;
    this._localStream.getVideoTracks().forEach((tr) => {
      tr.enabled = !this.activeCall.camOff;
    });
    this._renderCallOverlay();
  },

  _startCallTimer() {
    if (this._callTimerInterval) clearInterval(this._callTimerInterval);
    this._callTimerInterval = setInterval(() => {
      const el = document.getElementById("call-duration-label");
      if (!el || !this.activeCall?.startedAt) return;
      const secs = Math.floor((Date.now() - this.activeCall.startedAt) / 1000);
      const m = String(Math.floor(secs / 60)).padStart(2, "0");
      const s = String(secs % 60).padStart(2, "0");
      el.textContent = `${m}:${s}`;
    }, 1000);
  },

  _attachCallMediaElements() {
    const remoteVideo = document.getElementById("call-remote-video");
    const remoteAudio = document.getElementById("call-remote-audio");
    const localVideo = document.getElementById("call-local-video");
    if (remoteVideo && this._remoteStream) {
      remoteVideo.srcObject = this._remoteStream;
    }
    if (remoteAudio && this._remoteStream) {
      remoteAudio.srcObject = this._remoteStream;
    }
    if (localVideo && this._localStream) {
      localVideo.srcObject = this._localStream;
    }
  },

  _renderCallOverlay() {
    const root = document.getElementById("call-root");
    if (!root) return;
    const c = this.activeCall;
    if (!c) {
      root.classList.add("hidden");
      root.innerHTML = "";
      return;
    }
    root.classList.remove("hidden");
    const peer = c.peer || {};
    const statusText =
      c.status === "ringing"
        ? c.direction === "incoming"
          ? `Incoming ${c.callType === "video" ? "Video" : "Audio"} Call...`
          : "Ringing..."
        : "Connected";
    const avatarInner = peer.avatar_url
      ? `<img class="avatar-img" src="${esc(peer.avatar_url)}" alt="" />`
      : esc(peer.initials || "SS");

    root.innerHTML = `
      <div class="call-card">
        <div class="row-between">
          <div class="row-gap">
            <div class="avatar avatar-sm" style="background:${esc(peer.avatar_color || "#4f46e5")}">${avatarInner}</div>
            <div>
              <div style="font-weight:700">${esc(peer.name || "Student")}</div>
              <div style="font-size:0.78rem;color:#cbd5e1">
                ${statusText} ${c.status === "active" ? `· <span id="call-duration-label">00:00</span>` : ""}
              </div>
            </div>
          </div>
          <span class="chip" style="background:rgba(255,255,255,0.12);color:#fff;border-color:transparent">
            ${c.callType === "video" ? `${svgIcon("video")} Video` : `${svgIcon("phone")} Audio`}
          </span>
        </div>

        <div class="call-stage">
          ${
            c.callType === "video" && c.status === "active"
              ? `<video id="call-remote-video" class="call-remote-video" autoplay playsinline></video>
                 <video id="call-local-video" class="call-local-video" autoplay muted playsinline></video>`
              : `<div class="avatar avatar-lg" style="width:86px;height:86px;font-size:1.7rem;background:${esc(peer.avatar_color || "#4f46e5")}">${avatarInner}</div>
                 <div style="margin-top:0.8rem;font-weight:700;font-size:1.1rem">${esc(peer.name || "Student")}</div>
                 <div style="font-size:0.85rem;color:#94a3b8;margin-top:0.2rem">${statusText}</div>
                 <audio id="call-remote-audio" autoplay></audio>`
          }
        </div>

        <div class="call-controls">
          ${
            c.status === "ringing" && c.direction === "incoming"
              ? `<button class="call-btn-circle call-btn-accept" onclick="App.acceptIncomingCall()">${svgIcon("phone")} Accept</button>
                 <button class="call-btn-circle call-btn-end" onclick="App.declineIncomingCall()">✕ Decline</button>`
              : `${
                   c.status === "active"
                     ? `<button class="call-btn-circle call-btn-neutral ${c.muted ? "active" : ""}" onclick="App.toggleCallMute()">
                          ${c.muted ? `${svgIcon("micOff")} Unmute` : `${svgIcon("mic")} Mute`}
                        </button>`
                     : ""
                 }
                 ${
                   c.status === "active" && c.callType === "video"
                     ? `<button class="call-btn-circle call-btn-neutral ${c.camOff ? "active" : ""}" onclick="App.toggleCallCamera()">
                          ${c.camOff ? `${svgIcon("video")} Camera On` : `${svgIcon("camOff")} Camera Off`}
                        </button>`
                     : ""
                 }
                 <button class="call-btn-circle call-btn-end" onclick="App.hangupCall()">${svgIcon("phoneOff")} End Call</button>`
          }
        </div>
      </div>
    `;
    this._attachCallMediaElements();
  },

  _cleanupCallState() {
    this._stopRingtone();
    if (this._callTimerInterval) {
      clearInterval(this._callTimerInterval);
      this._callTimerInterval = null;
    }
    if (this._localStream) {
      this._localStream.getTracks().forEach((tr) => tr.stop());
      this._localStream = null;
    }
    if (this._pc) {
      try {
        this._pc.close();
      } catch (_) {
        /* ignore */
      }
      this._pc = null;
    }
    this._remoteStream = null;
    this._pendingOffer = null;
    this._pendingIce = [];
    this.activeCall = null;
    this._renderCallOverlay();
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
      this.refreshNotifications();
      this.refreshSwapCount();
      this.renderTypingIndicator();
      if (this.view !== "messages") {
        this.refreshChatBadge(false);
      }
    }, 5000);
  },

  async refreshSwapCount() {
    if (!this.user) {
      this.pendingSwapsCount = 0;
      const badge = document.getElementById("nav-swap-badge");
      if (badge) badge.classList.add("hidden");
      return;
    }
    try {
      const data = await API.listSwaps();
      this.pendingSwapsCount = data.counts?.pending_incoming || 0;
      const badge = document.getElementById("nav-swap-badge");
      if (badge) {
        badge.textContent = this.pendingSwapsCount;
        badge.classList.toggle("hidden", this.pendingSwapsCount === 0);
      }
    } catch (_) {
      /* ignore */
    }
  },

  async refreshNotifications() {
    if (!this.user) {
      this.notifications = [];
      this.unreadNotifCount = 0;
      this._syncBellBadge();
      return;
    }
    try {
      const data = await API.listNotifications();
      this.notifications = data.notifications || [];
      this.unreadNotifCount = data.unread_count || 0;
      this._syncBellBadge();
      if (this.notifDropdownOpen) this._renderNotifDropdown();
    } catch (_) {
      /* ignore */
    }
  },

  _syncBellBadge() {
    const wrap = document.getElementById("notif-bell-wrap");
    const badge = document.getElementById("notif-bell-badge");
    if (wrap) wrap.classList.toggle("hidden", !this.user);
    const total = (this.unreadNotifCount || 0) + (this.unreadChatCount || 0);
    if (badge) {
      badge.textContent = total;
      badge.classList.toggle("hidden", total === 0);
    }
  },

  toggleNotifDropdown(event) {
    if (event) event.stopPropagation();
    const dd = document.getElementById("notif-dropdown");
    if (!dd) return;
    this.notifDropdownOpen = !this.notifDropdownOpen;
    dd.classList.toggle("hidden", !this.notifDropdownOpen);
    if (this.notifDropdownOpen) {
      this._renderNotifDropdown();
      this.refreshNotifications();
    }
  },

  closeNotifDropdown() {
    this.notifDropdownOpen = false;
    const dd = document.getElementById("notif-dropdown");
    if (dd) dd.classList.add("hidden");
  },

  _renderNotifDropdown() {
    const dd = document.getElementById("notif-dropdown");
    if (!dd) return;
    const unreadDmThreads = (this.chatThreads.dmThreads || []).filter((t) => t.unread_count > 0);
    const unreadProjThreads = (this.chatThreads.projectThreads || []).filter((t) => t.unread_count > 0);
    const hasUnreadMsgs = unreadDmThreads.length > 0 || unreadProjThreads.length > 0 || this.unreadChatCount > 0;

    dd.innerHTML = `
      <div class="row-between" style="padding:0.2rem 0.3rem 0.55rem;border-bottom:1px solid var(--border);margin-bottom:0.5rem">
        <strong style="font-size:0.9rem">Notifications</strong>
        ${
          this.unreadNotifCount > 0
            ? `<button class="btn btn-sm" style="padding:0.18rem 0.55rem;font-size:0.74rem" onclick="App.markAllNotificationsRead(event)">Mark All Read</button>`
            : `<span class="muted" style="font-size:0.74rem">Up to date</span>`
        }
      </div>
      ${
        hasUnreadMsgs
          ? `<div style="margin-bottom:0.5rem">
               <div class="muted" style="font-size:0.7rem;font-weight:700;text-transform:uppercase;margin-bottom:0.25rem">Unread Messages</div>
               ${unreadDmThreads
                 .map(
                   (t) => `
                   <div class="notif-item unread" onclick="App.closeNotifDropdown(); App.openDm(${t.id})">
                     <div class="avatar avatar-sm" style="background:${esc(t.avatar_color)}">${esc(t.initials)}</div>
                     <div style="flex:1;min-width:0">
                       <div style="font-size:0.82rem;font-weight:700">${esc(t.name)} (${t.unread_count} unread)</div>
                       <div class="muted" style="font-size:0.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.last_message?.content || "")}</div>
                     </div>
                   </div>`
                 )
                 .join("")}
               ${unreadProjThreads
                 .map(
                   (t) => `
                   <div class="notif-item unread" onclick="App.closeNotifDropdown(); App.openNotificationChat('project', ${t.id}, '${esc(t.name)}')">
                     <div class="avatar avatar-sm" style="background:var(--primary)">#</div>
                     <div style="flex:1;min-width:0">
                       <div style="font-size:0.82rem;font-weight:700">#${esc(t.name)} (${t.unread_count} unread)</div>
                       <div class="muted" style="font-size:0.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.last_message?.content || "")}</div>
                     </div>
                   </div>`
                 )
                 .join("")}
             </div>`
          : ""
      }
      <div class="muted" style="font-size:0.7rem;font-weight:700;text-transform:uppercase;margin-bottom:0.25rem">Activity &amp; Requests</div>
      ${
        this.notifications.length
          ? this.notifications
              .slice(0, 15)
              .map(
                (n) => `
              <div class="notif-item ${n.is_read ? "" : "unread"}" onclick="App.openNotificationItem(${n.id})">
                <div class="avatar avatar-sm" style="background:${esc(n.actor_avatar_color || "#4f46e5")}">
                  ${n.actor_avatar_url ? `<img class="avatar-img" src="${esc(n.actor_avatar_url)}" alt="" />` : esc(n.actor_initials || "SS")}
                </div>
                <div style="flex:1;min-width:0">
                  <div style="font-size:0.81rem;font-weight:${n.is_read ? "600" : "700"}">${esc(n.title)}</div>
                  ${n.body ? `<div class="muted" style="font-size:0.75rem">${esc(n.body)}</div>` : ""}
                </div>
              </div>`
              )
              .join("")
          : `<div class="muted" style="padding:0.6rem 0.3rem;font-size:0.81rem">No activity notifications yet.</div>`
      }
    `;
  },

  async markAllNotificationsRead(event) {
    if (event) event.stopPropagation();
    try {
      const data = await API.markNotificationsRead({ all: true });
      this.unreadNotifCount = data.unread_count || 0;
      this.notifications = this.notifications.map((n) => ({ ...n, is_read: true }));
      this._syncBellBadge();
      this._renderNotifDropdown();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async openNotificationItem(notifId) {
    const n = this.notifications.find((item) => item.id === notifId);
    this.closeNotifDropdown();
    if (!n) return;
    if (!n.is_read) {
      API.markNotificationsRead({ notification_id: notifId })
        .then((d) => {
          n.is_read = true;
          this.unreadNotifCount = d.unread_count || 0;
          this._syncBellBadge();
        })
        .catch(() => {});
    }
    const ld = n.link_data || {};
    if (n.link_view === "workspace" && ld.projectId) {
      this.openWorkspace(ld.projectId, ld.projectTab || "overview");
    } else if (n.link_view === "swaps") {
      this.navigate("swaps");
    } else if (n.link_view === "profile") {
      this.navigate("profile");
    } else if (n.link_view === "messages" && ld.type && ld.id) {
      this.openNotificationChat(ld.type, ld.id, ld.title);
    } else {
      this.navigate(n.link_view || "matchmaker");
    }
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
          existing.textContent = String(count);
          existing.title = `${count} unread message(s) — click to open`;
        } else {
          const badge = document.createElement("span");
          badge.className = "wa-badge";
          badge.title = `${count} unread message(s) — click to open`;
          badge.textContent = String(count);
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
    const inner = u.avatar_url
      ? `<img class="avatar-img" src="${esc(u.avatar_url)}" alt="${esc(u.name || "Avatar")}" />`
      : esc(u.initials || "SS");
    return `
      <div class="avatar-wrap" data-wa-avatar-uid="${u.id}">
        <div class="${cls}" style="background:${esc(u.avatar_color || "#4f46e5")}">${inner}</div>
        ${
          count > 0
            ? `<span class="wa-badge" title="${count} unread message(s) — click to open" onclick="event.stopPropagation(); App.openDm(${u.id})">${count}</span>`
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
    this._syncBellBadge();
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
          <div class="muted" style="font-size:0.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:0.4rem">${esc(this.formatMessagePreview(msg))}</div>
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
        const n = new Notification(title, { body: this.formatMessagePreview(msg) });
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
      <div class="avatar avatar-sm" style="background:${esc(this.user.avatar_color)}" onclick="App.navigate('profile')" title="${esc(this.user.name)}">
        ${this.user.avatar_url ? `<img class="avatar-img" src="${esc(this.user.avatar_url)}" alt="${esc(this.user.name)}" />` : esc(this.user.initials)}
      </div>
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
    await Promise.all([
      this.refreshInviteCount(),
      this.refreshNotifications(),
      this.refreshSwapCount(),
    ]);
    this.closeNotifDropdown();
    this.renderAuthControls();
    this.render();
  },

  async render() {
    const main = document.getElementById("main-content");
    if (this.view === "matchmaker") return this.renderMatchmaker(main);
    if (this.view === "marketplace") return this.renderMarketplace(main);
    if (this.view === "workspace") return this.renderWorkspace(main);
    if (this.view === "students") return this.renderStudents(main);
    if (this.view === "swaps") return this.renderSwaps(main);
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
          <input class="input" style="min-width:min(220px, 100%);flex:1 1 200px" placeholder="Filter matches by name or skill..."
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

        <div class="row-gap" style="margin-top:0.9rem;justify-content:flex-end;flex-wrap:wrap">
          <button class="btn btn-sm" onclick="App.showStudentModal(${u.id})">Profile</button>
          <button class="btn btn-sm" data-wa-btn-uid="${u.id}" onclick="App.openDm(${u.id})">Message${this.unreadBySender[u.id] ? `<span class="wa-btn-pill">${this.unreadBySender[u.id]}</span>` : ""}</button>
          <button class="btn btn-sm" onclick="App.showProposeSwapModal(${u.id}, '${esc(m.skills_you_offer_they_want[0]?.name || "")}', '${esc(m.skills_they_offer_you_want[0]?.name || "")}')">Schedule Swap</button>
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
        <input class="input" style="flex:1 1 200px;min-width:min(210px, 100%)" id="proj-search" placeholder="Search projects, tech stack, or category..." value="${esc(q)}"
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
            <div style="min-width:min(230px, 100%);flex:1 1 220px">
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
              ? `<form style="display:flex;gap:0.45rem;margin-top:0.7rem;flex-wrap:wrap" onsubmit="event.preventDefault(); App.addMilestone(${p.id}, this)">
                  <input class="input" name="title" placeholder="New milestone..." required style="flex:1 1 160px;min-width:0" />
                  <input class="input" name="target_date" type="date" style="width:140px;max-width:100%" />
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
    this._activeWsMessages = msgs;
    this.wsChatSearchQuery = "";
    this._lastWsFeedKey = `${p.id}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;

    body.innerHTML = `
      <div class="chat-panel">
        <div class="chat-panel-header">
          <span style="font-weight:700"># ${esc(p.title)} — Team Channel</span>
          <input class="input chat-search-input" type="search" placeholder="Search messages..." value=""
            oninput="App.setWsChatSearch(this.value)" />
        </div>
        <div class="chat-messages" id="ws-chat-feed">
          ${this.renderMessageList(msgs, this.wsChatSearchQuery)}
        </div>
        <div class="typing-indicator hidden" id="ws-typing-indicator"></div>
        <div class="chat-attach-preview hidden" id="ws-attach-preview"></div>
        <form class="chat-input-bar" onsubmit="event.preventDefault(); App.sendWsMessage(${p.id}, this)">
          <input type="file" id="ws-file-input" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx,.zip,.json"
            onchange="App.stageChatFile('ws', this.files[0]); this.value='';" />
          <button class="chat-icon-btn" type="button" title="Attach image, video, document, or file"
            onclick="document.getElementById('ws-file-input').click()">${svgIcon("paperclip")}</button>
          <button class="chat-icon-btn" type="button" id="ws-mic-btn" title="Record voice / audio message"
            onclick="App.toggleVoiceRecording('ws')">${svgIcon("mic")}</button>
          <input class="input" name="content" placeholder="Message or add caption..." style="flex:1"
            oninput="App.notifyTyping('project', ${p.id}, this.value.trim().length > 0)" />
          <button class="btn btn-primary" type="submit">Send</button>
        </form>
      </div>
    `;
    this._renderAttachmentPreview("ws");
    const feed = document.getElementById("ws-chat-feed");
    feed.scrollTop = feed.scrollHeight;
    this.renderTypingIndicator();
    this.refreshChatBadge();

    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
    }
    this.chatPollTimer = setInterval(() => this.pollWsChat(p.id), 2500);
  },

  setWsChatSearch(q) {
    this.wsChatSearchQuery = q || "";
    const feed = document.getElementById("ws-chat-feed");
    if (feed) {
      feed.innerHTML = this.renderMessageList(this._activeWsMessages || [], this.wsChatSearchQuery);
    }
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
      this._activeWsMessages = msgs;
      const key = `${projectId}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      if (key !== this._lastWsFeedKey) {
        const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
        this._lastWsFeedKey = key;
        feed.innerHTML = this.renderMessageList(msgs, this.wsChatSearchQuery);
        if (nearBottom && !this.wsChatSearchQuery) feed.scrollTop = feed.scrollHeight;
        this.refreshChatBadge(false);
      }
    } catch (_) {
      /* ignore transient poll failures */
    }
  },

  _highlightText(text, query) {
    const raw = text == null ? "" : String(text);
    const q = (query || "").trim();
    if (!q) return esc(raw);
    const escapedRaw = esc(raw);
    const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return escapedRaw.replace(new RegExp(`(${safeQ})`, "gi"), `<mark class="msg-highlight">$1</mark>`);
  },

  formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  },

  formatMessagePreview(m) {
    if (!m) return "";
    if (m.content) return m.content;
    if (!m.attachment_url) return "";
    const labels = { image: "[Image]", video: "[Video]", audio: "[Audio]", document: "[Doc]", file: "[File]" };
    return `${labels[m.attachment_type] || "[File]"} ${m.attachment_name || "Attachment"}`;
  },

  renderAttachment(m) {
    if (!m.attachment_url) return "";
    const url = esc(m.attachment_url);
    const name = esc(m.attachment_name || "Attachment");
    const size = this.formatFileSize(m.attachment_size);
    if (m.attachment_type === "image") {
      return `
        <div class="msg-attachment">
          <a href="${url}" target="_blank" rel="noopener noreferrer">
            <img class="msg-att-img" src="${url}" alt="${name}" />
          </a>
        </div>`;
    }
    if (m.attachment_type === "video") {
      return `
        <div class="msg-attachment">
          <video class="msg-att-video" controls preload="metadata" src="${url}"></video>
        </div>`;
    }
    if (m.attachment_type === "audio") {
      return `
        <div class="msg-attachment">
          <audio class="msg-att-audio" controls preload="metadata" src="${url}"></audio>
        </div>`;
    }
    const icon = m.attachment_type === "document" ? svgIcon("doc") : svgIcon("file");
    return `
      <div class="msg-attachment">
        <a class="msg-att-doc" href="${url}" download="${name}" target="_blank" rel="noopener noreferrer">
          <span style="display:inline-flex;align-items:center">${icon}</span>
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
            <strong style="display:block;overflow:hidden;text-overflow:ellipsis">${name}</strong>
            ${size ? `<span class="muted" style="font-size:0.72rem">${size} · Download</span>` : `<span class="muted" style="font-size:0.72rem">Download</span>`}
          </span>
        </a>
      </div>`;
  },

  stageChatFile(target, file) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      this.toast("Attachment must be 15 MB or smaller", true);
      return;
    }
    if (target === "ws") this._pendingWsFile = file;
    else this._pendingHubFile = file;
    this._renderAttachmentPreview(target);
  },

  clearStagedChatFile(target) {
    if (target === "ws") this._pendingWsFile = null;
    else this._pendingHubFile = null;
    this._renderAttachmentPreview(target);
  },

  _renderAttachmentPreview(target) {
    const file = target === "ws" ? this._pendingWsFile : this._pendingHubFile;
    const box = document.getElementById(target === "ws" ? "ws-attach-preview" : "hub-attach-preview");
    if (!box) return;
    if (!file) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }
    const sizeStr = this.formatFileSize(file.size);
    box.classList.remove("hidden");
    box.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:0.35rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        ${svgIcon("paperclip")} <strong>${esc(file.name)}</strong>${sizeStr ? ` <span class="muted">(${sizeStr})</span>` : ""}
      </span>
      <button type="button" class="btn btn-sm" style="padding:0.15rem 0.5rem" onclick="App.clearStagedChatFile('${target}')">✕</button>
    `;
  },

  async toggleVoiceRecording(target) {
    if (this._mediaRecorder && this._mediaRecorder.state === "recording") {
      this._mediaRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      this.toast("Voice recording is not supported in this browser — attach an audio file instead.", true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      this._recChunks = [];
      this._recTarget = target;
      this._recSeconds = 0;
      this._mediaRecorder = recorder;

      const micBtn = document.getElementById(target === "ws" ? "ws-mic-btn" : "hub-mic-btn");
      const updateBtn = () => {
        if (micBtn) {
          micBtn.classList.add("recording");
          micBtn.innerHTML = `${svgIcon("stop")} <span>${this._recSeconds}s</span>`;
        }
      };
      updateBtn();
      this._recTimer = setInterval(() => {
        this._recSeconds += 1;
        updateBtn();
      }, 1000);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this._recChunks.push(e.data);
      };
      recorder.onstop = () => {
        clearInterval(this._recTimer);
        this._recTimer = null;
        stream.getTracks().forEach((tr) => tr.stop());
        if (micBtn) {
          micBtn.classList.remove("recording");
          micBtn.innerHTML = svgIcon("mic");
        }
        const blobType = recorder.mimeType || "audio/webm";
        const ext = blobType.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(this._recChunks, { type: blobType });
        if (blob.size > 0) {
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: blobType });
          this.stageChatFile(this._recTarget, file);
        }
        this._mediaRecorder = null;
      };
      recorder.start();
    } catch (_) {
      this.toast("Microphone permission denied or unavailable.", true);
    }
  },

  renderMessageList(msgs, searchQuery = "") {
    if (!msgs.length) return `<div class="muted">No messages yet. Say hello to start collaborating!</div>`;
    const q = (searchQuery || "").trim().toLowerCase();
    const filtered = q
      ? msgs.filter(
          (m) =>
            (m.content || "").toLowerCase().includes(q) ||
            (m.sender_name || "").toLowerCase().includes(q) ||
            (m.attachment_name || "").toLowerCase().includes(q)
        )
      : msgs;
    if (!filtered.length) {
      return `<div class="muted">No messages matching "${esc(searchQuery)}".</div>`;
    }
    return filtered
      .map((m) => {
        const mine = this.user && m.sender_id === this.user.id;
        const timeStr = m.created_at
          ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "";
        return `
          <div class="msg-bubble ${mine ? "msg-mine" : ""}">
            <div class="msg-meta">${esc(m.sender_name)}${timeStr ? ` · ${esc(timeStr)}` : ""}</div>
            ${m.content ? `<div>${this._highlightText(m.content, q)}</div>` : ""}
            ${this.renderAttachment(m)}
          </div>
        `;
      })
      .join("");
  },

  async sendWsMessage(projectId, form) {
    const content = form.content.value.trim();
    const file = this._pendingWsFile;
    if (!content && !file) return;
    try {
      this.notifyTyping("project", projectId, false);
      const sent = await API.sendProjectMessage(projectId, content, file);
      this._pendingWsFile = null;
      this._renderAttachmentPreview("ws");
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
      this._activeWsMessages = msgs;
      this._lastWsFeedKey = `${projectId}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      const feed = document.getElementById("ws-chat-feed");
      feed.innerHTML = this.renderMessageList(msgs, this.wsChatSearchQuery);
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
        <input class="input" style="flex:1 1 200px;min-width:min(220px, 100%)" id="stu-search" placeholder="Search by name, major, university, or skill..." value="${esc(q)}"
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
              <div class="muted" style="font-size:0.77rem;margin-bottom:0.65rem;word-break:break-word;display:grid;gap:0.2rem">
                <div class="row-gap" style="gap:0.35rem">${svgIcon("mail")} <a href="mailto:${esc(s.email)}">${esc(s.email)}</a></div>
                ${s.phone ? `<div class="row-gap" style="gap:0.35rem">${svgIcon("phone")} ${esc(s.phone)}</div>` : ""}
                ${s.discord_handle ? `<div class="row-gap" style="gap:0.35rem">${svgIcon("chat")} ${esc(s.discord_handle)}</div>` : ""}
              </div>
            </div>
            <div class="row-between" style="border-top:1px solid var(--border);padding-top:0.7rem;flex-wrap:wrap;gap:0.4rem">
              <span class="muted">${s.availability_hours}h/wk · ${s.project_count} projects${s.completed_swaps ? ` · ${s.completed_swaps} swaps` : ""}</span>
              <div class="row-gap">
                <button class="btn btn-sm" onclick="App.showStudentModal(${s.id})">View</button>
                ${
                  this.user && this.user.id !== s.id
                    ? `<button class="btn btn-sm" onclick="App.showProposeSwapModal(${s.id})">Swap</button>
                       <button class="btn btn-primary btn-sm" data-wa-btn-uid="${s.id}" onclick="App.openDm(${s.id})">Chat${this.unreadBySender[s.id] ? `<span class="wa-btn-pill">${this.unreadBySender[s.id]}</span>` : ""}</button>`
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

    const f = (this.chatSidebarFilter || "").trim().toLowerCase();
    const filteredProjects = f
      ? projectThreads.filter((t) => (t.name || "").toLowerCase().includes(f))
      : projectThreads;
    const filteredDms = f
      ? dmThreads.filter((t) => (t.name || "").toLowerCase().includes(f))
      : dmThreads;

    return `
      <div style="margin-bottom:0.7rem">
        <input class="input w-full" type="search" placeholder="Filter conversations..." value="${esc(this.chatSidebarFilter || "")}"
          oninput="App.setChatSidebarFilter(this.value)" style="padding:0.38rem 0.65rem;font-size:0.8rem" />
      </div>
      <div class="muted" style="font-weight:700;font-size:0.74rem;text-transform:uppercase;margin-bottom:0.4rem">Project Channels</div>
      ${
        filteredProjects.length
          ? filteredProjects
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
              <div class="avatar avatar-sm" style="background:${esc(pendingDmPeer.avatar_color)}">
                ${pendingDmPeer.avatar_url ? `<img class="avatar-img" src="${esc(pendingDmPeer.avatar_url)}" alt="" />` : esc(pendingDmPeer.initials)}
              </div>
              <div style="overflow:hidden;flex:1">
                <div style="font-weight:600;font-size:0.86rem">${esc(pendingDmPeer.name)}</div>
                <div class="muted" style="font-size:0.73rem">New conversation</div>
              </div>
            </div>`
          : ""
      }
      ${
        filteredDms.length || pendingDmPeer
          ? filteredDms
              .map(
                (t) => `
            <div class="chat-thread-item ${this.activeChat?.type === "dm" && this.activeChat.id === t.id ? "active" : ""} ${t.unread_count ? "unread" : ""}"
              onclick="App.selectChat('dm', ${t.id})">
              <div class="avatar avatar-sm" style="background:${esc(t.avatar_color)}">
                ${t.avatar_url ? `<img class="avatar-img" src="${esc(t.avatar_url)}" alt="" />` : esc(t.initials)}
              </div>
              <div style="overflow:hidden;flex:1">
                <div class="chat-thread-name" style="font-weight:600;font-size:0.86rem">${esc(t.name)}</div>
                <div class="muted chat-thread-preview" style="font-size:0.73rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(this.formatMessagePreview(t.last_message))}</div>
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
      this._activeHubMessages = msgs;
      const feedKey = `${chat.type}:${chat.id}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
      const existingFeed = document.getElementById("hub-chat-feed");

      if (!silent || !existingFeed) {
        this.chatSearchQuery = "";
        this._lastFeedKey = feedKey;
        panel.innerHTML = `
          <div class="chat-panel-header">
            <span class="row-gap" style="font-weight:700;gap:0.4rem">${chat.type === "project" ? "#" : svgIcon("chat")} ${esc(this.activeChat.title)}</span>
            <div class="row-gap chat-header-actions" style="flex-wrap:wrap">
              ${
                chat.type === "dm"
                  ? `<button class="btn btn-sm" title="Audio Call" onclick="App.startCall(${chat.id}, 'audio')">${svgIcon("phone")} Call</button>
                     <button class="btn btn-sm" title="Video Call" onclick="App.startCall(${chat.id}, 'video')">${svgIcon("video")} Video</button>`
                  : ""
              }
              <input class="input chat-search-input" type="search" placeholder="Search in chat..." value=""
                oninput="App.setHubChatSearch(this.value)" />
            </div>
          </div>
          <div class="chat-messages" id="hub-chat-feed">${this.renderMessageList(msgs, this.chatSearchQuery)}</div>
          <div class="typing-indicator hidden" id="hub-typing-indicator"></div>
          <div class="chat-attach-preview hidden" id="hub-attach-preview"></div>
          <form class="chat-input-bar" onsubmit="event.preventDefault(); App.sendHubMessage(this)">
            <input type="file" id="hub-file-input" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx,.zip,.json"
              onchange="App.stageChatFile('hub', this.files[0]); this.value='';" />
            <button class="chat-icon-btn" type="button" title="Attach image, video, document, or file"
              onclick="document.getElementById('hub-file-input').click()">${svgIcon("paperclip")}</button>
            <button class="chat-icon-btn" type="button" id="hub-mic-btn" title="Record voice / audio message"
              onclick="App.toggleVoiceRecording('hub')">${svgIcon("mic")}</button>
            <input class="input" name="content" placeholder="Type a message or add caption..." style="flex:1"
              oninput="App.notifyTyping('${chat.type}', ${chat.id}, this.value.trim().length > 0)" />
            <button class="btn btn-primary" type="submit">Send</button>
          </form>
        `;
        const feed = document.getElementById("hub-chat-feed");
        if (feed) feed.scrollTop = feed.scrollHeight;
        this._renderAttachmentPreview("hub");
        this.renderTypingIndicator();
        if (markRead) this._clearLocalThreadUnread(chat.type, chat.id);
      } else if (feedKey !== this._lastFeedKey) {
        const nearBottom =
          existingFeed.scrollHeight - existingFeed.scrollTop - existingFeed.clientHeight < 80;
        this._lastFeedKey = feedKey;
        existingFeed.innerHTML = this.renderMessageList(msgs, this.chatSearchQuery);
        if (nearBottom && !this.chatSearchQuery) existingFeed.scrollTop = existingFeed.scrollHeight;
        if (markRead) this._clearLocalThreadUnread(chat.type, chat.id);
      }
    } catch (err) {
      if (!silent) {
        panel.innerHTML = `<div style="padding:1.2rem" class="muted">${esc(err.message)}</div>`;
      }
    }
  },

  setChatSidebarFilter(q) {
    this.chatSidebarFilter = q || "";
    const sidebar = document.getElementById("hub-chat-sidebar");
    if (sidebar) {
      sidebar.innerHTML = this._renderChatSidebarContent(
        this.chatThreads.projectThreads,
        this.chatThreads.dmThreads
      );
      const filterEl = sidebar.querySelector("input[type='search']");
      if (filterEl) {
        filterEl.focus();
        filterEl.setSelectionRange(filterEl.value.length, filterEl.value.length);
      }
    }
  },

  setHubChatSearch(q) {
    this.chatSearchQuery = q || "";
    const feed = document.getElementById("hub-chat-feed");
    if (feed) {
      feed.innerHTML = this.renderMessageList(this._activeHubMessages || [], this.chatSearchQuery);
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
    const file = this._pendingHubFile;
    if ((!content && !file) || !this.activeChat) return;
    try {
      this.notifyTyping(this.activeChat.type, this.activeChat.id, false);
      let sent;
      if (this.activeChat.type === "project") {
        sent = await API.sendProjectMessage(this.activeChat.id, content, file);
        this._broadcastChatMessage({
          event: "new_message",
          thread_type: "project",
          thread_id: this.activeChat.id,
          thread_title: this.activeChat.title,
          sender_id: this.user.id,
          message: sent.message,
        });
      } else {
        sent = await API.sendDmMessage(this.activeChat.id, content, file);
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
      this._pendingHubFile = null;
      this._renderAttachmentPreview("hub");
      await this.refreshHubChat(false);
      const input = document.querySelector("#hub-chat-panel input[name='content']");
      if (input) input.focus();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  /* ---------------- SKILL-SWAP SCHEDULER ---------------- */
  async renderSwaps(main) {
    if (!this.user) {
      main.innerHTML = `<div class="card">Sign in to propose and manage 1-on-1 Skill-Swap sessions.</div>`;
      return;
    }
    let res;
    try {
      res = await API.listSwaps();
    } catch (err) {
      main.innerHTML = `<div class="card">Failed to load Skill Swaps: ${esc(err.message)}</div>`;
      return;
    }
    const swaps = res.swaps || [];
    const counts = res.counts || {};
    this.pendingSwapsCount = counts.pending_incoming || 0;
    const swapBadge = document.getElementById("nav-swap-badge");
    if (swapBadge) {
      swapBadge.textContent = this.pendingSwapsCount;
      swapBadge.classList.toggle("hidden", this.pendingSwapsCount === 0);
    }

    const incoming = swaps.filter((s) => s.recipient_id === this.user.id && s.status === "proposed");
    const upcoming = swaps.filter((s) => s.status === "accepted");
    const sent = swaps.filter((s) => s.proposer_id === this.user.id && s.status === "proposed");
    const history = swaps.filter((s) => ["completed", "declined", "cancelled"].includes(s.status));

    const renderSwapCard = (s) => {
      const iAmProposer = s.proposer_id === this.user.id;
      const peer = iAmProposer ? s.recipient : s.proposer;
      const iTeach = iAmProposer ? s.teach_skill : s.learn_skill;
      const iLearn = iAmProposer ? s.learn_skill : s.teach_skill;
      const meeting = safeUrl(s.meeting_link);
      return `
        <div class="card card-hover" style="margin-bottom:0.8rem">
          <div class="row-between" style="align-items:flex-start;flex-wrap:wrap;gap:0.6rem;margin-bottom:0.55rem">
            <div class="row-gap">
              ${this.renderAvatarWithBadge(peer)}
              <div>
                <div style="font-weight:700;cursor:pointer" onclick="App.showStudentModal(${peer.id})">${esc(peer.name)}</div>
                <div class="muted">${esc(peer.major || "Student")}</div>
              </div>
            </div>
            <span class="swap-status-pill swap-${esc(s.status)}">${esc(s.status)}</span>
          </div>
          <div style="margin-bottom:0.5rem;font-size:0.87rem">
            <span class="chip chip-offered">You teach: ${esc(iTeach)}</span>
            <span style="margin:0 0.3rem">↔</span>
            <span class="chip chip-wanted">You learn: ${esc(iLearn)}</span>
          </div>
          <div class="muted" style="margin-bottom:0.45rem">
            🗓 <strong>${esc(s.scheduled_at)}</strong> · ⏱ ${s.duration_minutes} mins
            ${meeting ? ` · 🔗 <a href="${esc(meeting)}" target="_blank" rel="noopener noreferrer">Join Link</a>` : ""}
          </div>
          ${s.notes ? `<div class="muted" style="margin-bottom:0.55rem">"${esc(s.notes)}"</div>` : ""}
          <div class="row-gap" style="justify-content:flex-end;flex-wrap:wrap">
            <button class="btn btn-sm" onclick="App.openDm(${peer.id})">Message</button>
            ${
              s.status === "proposed" && !iAmProposer
                ? `<button class="btn btn-success btn-sm" onclick="App.respondSwap(${s.id}, 'accept')">Accept</button>
                   <button class="btn btn-danger btn-sm" onclick="App.respondSwap(${s.id}, 'decline')">Decline</button>`
                : ""
            }
            ${
              s.status === "accepted"
                ? `<button class="btn btn-success btn-sm" onclick="App.respondSwap(${s.id}, 'complete')">Mark Completed</button>
                   <button class="btn btn-danger btn-sm" onclick="App.respondSwap(${s.id}, 'cancel')">Cancel</button>`
                : ""
            }
            ${
              s.status === "proposed" && iAmProposer
                ? `<button class="btn btn-danger btn-sm" onclick="App.respondSwap(${s.id}, 'cancel')">Withdraw</button>`
                : ""
            }
          </div>
        </div>
      `;
    };

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">1-on-1 Skill-Swap Scheduler</h1>
          <p class="page-subtitle">Schedule focused teaching &amp; learning sessions with complementary peers (${counts.completed || 0} completed).</p>
        </div>
        <button class="btn btn-primary" onclick="App.showProposeSwapModal()">+ Propose Skill Swap</button>
      </div>

      <div class="grid-2">
        <div>
          <h3 style="margin-top:0">Incoming Swap Proposals (${incoming.length})</h3>
          ${incoming.length ? incoming.map(renderSwapCard).join("") : `<div class="card muted" style="margin-bottom:1rem">No incoming swap proposals right now.</div>`}

          <h3 style="margin-top:1.2rem">Sent Proposals (${sent.length})</h3>
          ${sent.length ? sent.map(renderSwapCard).join("") : `<div class="card muted">No outgoing proposals pending.</div>`}
        </div>
        <div>
          <h3 style="margin-top:0">Upcoming Accepted Swaps (${upcoming.length})</h3>
          ${upcoming.length ? upcoming.map(renderSwapCard).join("") : `<div class="card muted" style="margin-bottom:1rem">No upcoming scheduled sessions yet.</div>`}

          <h3 style="margin-top:1.2rem">Completed &amp; Past Swaps (${history.length})</h3>
          ${history.length ? history.map(renderSwapCard).join("") : `<div class="card muted">Completed swaps will appear here.</div>`}
        </div>
      </div>
    `;
  },

  showProposeSwapModal(recipientId = "", teachDefault = "", learnDefault = "") {
    if (!this.user) {
      this.showAuthModal("login");
      return;
    }
    const peers = this.students.filter((s) => s.id !== this.user.id);
    const defaultTeach = teachDefault || this.user.offered_skills?.[0]?.name || "";
    const defaultLearn = learnDefault || this.user.wanted_skills?.[0]?.name || "";
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pad2 = (n) => String(n).padStart(2, "0");
    const defaultDateTime = `${tomorrow.getFullYear()}-${pad2(tomorrow.getMonth() + 1)}-${pad2(tomorrow.getDate())}T14:00`;
    this.openModal(`
      <div class="row-between" style="margin-bottom:0.8rem">
        <h2 style="margin:0">Propose a 1-on-1 Skill Swap</h2>
        <button class="btn btn-sm" onclick="App.closeModal()">✕</button>
      </div>
      <form onsubmit="event.preventDefault(); App.submitProposeSwap(this)">
        <div class="form-group">
          <label class="form-label">Swap Partner</label>
          <select class="select w-full" name="recipient_id" required>
            <option value="">Select a student...</option>
            ${peers
              .map(
                (p) =>
                  `<option value="${p.id}" ${Number(recipientId) === p.id ? "selected" : ""}>${esc(p.name)} (${esc(p.major)})</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="grid-2" style="gap:0.7rem">
          <div class="form-group">
            <label class="form-label">Skill You Will Teach</label>
            <input class="input w-full" name="teach_skill" value="${esc(defaultTeach)}" placeholder="e.g. React" required />
          </div>
          <div class="form-group">
            <label class="form-label">Skill You Want to Learn</label>
            <input class="input w-full" name="learn_skill" value="${esc(defaultLearn)}" placeholder="e.g. PyTorch" required />
          </div>
        </div>
        <div class="grid-2" style="gap:0.7rem">
          <div class="form-group">
            <label class="form-label">Date &amp; Time</label>
            <input class="input w-full" name="scheduled_at" type="datetime-local" value="${defaultDateTime}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Duration (minutes)</label>
            <input class="input w-full" name="duration_minutes" type="number" min="15" max="180" value="45" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Meeting Link (optional)</label>
          <input class="input w-full" name="meeting_link" placeholder="https://meet.google.com/..." />
        </div>
        <div class="form-group">
          <label class="form-label">Session Notes / Agenda</label>
          <textarea class="textarea w-full" name="notes" rows="2" placeholder="What would you like to cover?"></textarea>
        </div>
        <button class="btn btn-primary w-full" type="submit">Send Swap Proposal</button>
      </form>
    `);
  },

  async submitProposeSwap(form) {
    try {
      await API.createSwap({
        recipient_id: Number(form.recipient_id.value),
        teach_skill: form.teach_skill.value,
        learn_skill: form.learn_skill.value,
        scheduled_at: form.scheduled_at.value.replace("T", " "),
        duration_minutes: Number(form.duration_minutes.value || 45),
        meeting_link: form.meeting_link.value,
        notes: form.notes.value,
      });
      this.closeModal();
      this.toast("Skill-Swap proposal sent!");
      this.refreshSwapCount();
      this.refreshNotifications();
      if (this.view === "swaps") this.renderSwaps(document.getElementById("main-content"));
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async respondSwap(swapId, decision) {
    try {
      await API.respondSwap(swapId, decision);
      this.toast(`Skill Swap updated (${decision})`);
      await Promise.all([
        this.refreshSwapCount(),
        this.refreshNotifications(),
        this.refreshUser(),
      ]);
      this.renderSwaps(document.getElementById("main-content"));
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
        <div style="display:flex;flex-direction:column;gap:1rem">
          <div class="card">
            <h3 style="margin-top:0">Profile Photo</h3>
            <div class="row-gap" style="flex-wrap:wrap">
              ${this.renderAvatarWithBadge(u, "avatar-lg")}
              <div style="flex:1;min-width:180px">
                <div class="muted" style="margin-bottom:0.5rem">Upload a JPG, PNG, GIF, or WEBP photo (max 2 MB). ${u.completed_swaps ? `· <strong>${u.completed_swaps} Skill Swaps completed</strong>` : ""}</div>
                <div class="row-gap" style="flex-wrap:wrap">
                  <label class="btn btn-sm" style="cursor:pointer">
                    Upload Photo
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onchange="App.uploadAvatarFile(this)" />
                  </label>
                  ${u.avatar_url ? `<button class="btn btn-danger btn-sm" type="button" onclick="App.removeAvatar()">Remove</button>` : ""}
                </div>
              </div>
            </div>
          </div>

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

          <div class="card">
            <h3 style="margin-top:0">Account Security &amp; Password</h3>
            <form onsubmit="event.preventDefault(); App.submitChangePassword(this)">
              <div class="form-group">
                <label class="form-label">Current Password</label>
                <input class="input w-full" type="password" name="current_password" required />
              </div>
              <div class="grid-2" style="gap:0.7rem">
                <div class="form-group">
                  <label class="form-label">New Password (8+ chars)</label>
                  <input class="input w-full" type="password" name="new_password" minlength="8" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Confirm New Password</label>
                  <input class="input w-full" type="password" name="confirm_password" minlength="8" required />
                </div>
              </div>
              <button class="btn btn-primary btn-sm" type="submit">Update Password</button>
            </form>
          </div>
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

  async uploadAvatarFile(input) {
    const file = input?.files?.[0];
    if (!file) return;
    try {
      await API.uploadAvatar(file);
      await this.refreshUser();
      this.toast("Profile photo updated!");
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async removeAvatar() {
    try {
      await API.deleteAvatar();
      await this.refreshUser();
      this.toast("Profile photo removed");
      this.render();
    } catch (err) {
      this.toast(err.message, true);
    }
  },

  async submitChangePassword(form) {
    const current_password = form.current_password.value;
    const new_password = form.new_password.value;
    const confirm_password = form.confirm_password.value;
    if (new_password !== confirm_password) {
      this.toast("New passwords do not match", true);
      return;
    }
    try {
      await API.changePassword({ current_password, new_password });
      form.reset();
      this.toast("Password updated successfully!");
    } catch (err) {
      this.toast(err.message, true);
    }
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
                 <span class="row-gap" style="gap:0.4rem">${svgIcon("chat")} <strong>${unreadFromPeer} unread message${unreadFromPeer > 1 ? "s" : ""}</strong> from ${esc(s.name)}</span>
                 <button class="btn btn-success btn-sm" onclick="App.closeModal(); App.openDm(${s.id})">Open Chat</button>
               </div>`
            : ""
        }
        <p style="font-size:0.9rem;color:#334155">${esc(s.bio)}</p>
        <div class="muted" style="margin-bottom:0.8rem">Availability: <strong>${s.availability_hours} hrs/week</strong> · Skill Swaps Completed: <strong>${s.completed_swaps || 0}</strong></div>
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
        <div class="row-gap" style="justify-content:flex-end;margin-top:1rem;flex-wrap:wrap">
          ${
            this.user && this.user.id !== s.id
              ? `<button class="btn" onclick="App.closeModal(); App.startCall(${s.id}, 'audio')">${svgIcon("phone")} Call</button>
                 <button class="btn" onclick="App.closeModal(); App.startCall(${s.id}, 'video')">${svgIcon("video")} Video</button>
                 <button class="btn" onclick="App.closeModal(); App.showProposeSwapModal(${s.id})">Schedule Skill Swap</button>
                 <button class="btn btn-primary" onclick="App.closeModal(); App.openDm(${s.id})">Send Message</button>`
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
            <div class="form-group"><label class="form-label">Password (8+ chars)</label><input class="input w-full" type="password" name="password" minlength="8" required /></div>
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
window.addEventListener("beforeunload", () => {
  if (App.activeCall) App.hangupCall();
  App.stopChatStream();
});
document.addEventListener("click", (e) => {
  const wrap = document.getElementById("notif-bell-wrap");
  if (App.notifDropdownOpen && wrap && !wrap.contains(e.target)) {
    App.closeNotifDropdown();
  }
});

window.addEventListener("DOMContentLoaded", () => App.init());
