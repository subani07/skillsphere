const TOKEN_KEY = "skillsphere_session_token";

const API = {
  getToken() {
    try {
      return typeof sessionStorage !== "undefined" ? sessionStorage.getItem(TOKEN_KEY) : null;
    } catch (_) {
      return null;
    }
  },

  setToken(token) {
    try {
      if (typeof sessionStorage === "undefined") return;
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) {
      /* ignore */
    }
  },

  async request(path, options = {}) {
    const token = API.getToken();
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers = isFormData
      ? { ...(options.headers || {}) }
      : { "Content-Type": "application/json", ...(options.headers || {}) };
    if (token) headers["X-Session-Token"] = token;
    const opts = {
      credentials: "same-origin",
      ...options,
      headers,
    };
    if (opts.body && !isFormData && typeof opts.body !== "string") {
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  },

  async me() {
    const data = await API.request("/api/auth/me");
    if (data.user && data.token && !API.getToken()) {
      API.setToken(data.token);
    } else if (!data.user) {
      API.setToken(null);
    }
    return data;
  },
  async login(body) {
    const data = await API.request("/api/auth/login", { method: "POST", body });
    if (data.token) API.setToken(data.token);
    return data;
  },
  async register(body) {
    const data = await API.request("/api/auth/register", { method: "POST", body });
    if (data.token) API.setToken(data.token);
    return data;
  },
  async demoLogin(body) {
    const data = await API.request("/api/auth/demo-login", { method: "POST", body });
    if (data.token) API.setToken(data.token);
    return data;
  },
  async logout() {
    try {
      return await API.request("/api/auth/logout", { method: "POST" });
    } finally {
      API.setToken(null);
    }
  },

  listSkills: () => API.request("/api/skills"),
  listStudents: (params = "") => API.request(`/api/students${params}`),
  getStudent: (id) => API.request(`/api/students/${id}`),
  updateProfile: (body) => API.request("/api/profile", { method: "PUT", body }),

  matchTeammates: (params = "") => API.request(`/api/matching/teammates${params}`),
  matchProjects: () => API.request("/api/matching/projects"),
  matchProjectCandidates: (projectId) =>
    API.request(`/api/matching/projects/${projectId}/candidates`),

  listProjects: (params = "") => API.request(`/api/projects${params}`),
  createProject: (body) => API.request("/api/projects", { method: "POST", body }),
  getProject: (id) => API.request(`/api/projects/${id}`),
  updateProject: (id, body) => API.request(`/api/projects/${id}`, { method: "PUT", body }),

  createJoinRequest: (projectId, body) =>
    API.request(`/api/projects/${projectId}/join-requests`, { method: "POST", body }),
  myJoinRequests: () => API.request("/api/join-requests/mine"),
  respondJoinRequest: (reqId, decision) =>
    API.request(`/api/join-requests/${reqId}/respond`, {
      method: "POST",
      body: { decision },
    }),
  removeMember: (projectId, userId) =>
    API.request(`/api/projects/${projectId}/members/${userId}`, { method: "DELETE" }),

  addMilestone: (projectId, body) =>
    API.request(`/api/projects/${projectId}/milestones`, { method: "POST", body }),
  toggleMilestone: (milestoneId) =>
    API.request(`/api/milestones/${milestoneId}`, { method: "PATCH", body: {} }),

  createTask: (projectId, body) =>
    API.request(`/api/projects/${projectId}/tasks`, { method: "POST", body }),
  updateTask: (taskId, body) =>
    API.request(`/api/tasks/${taskId}`, { method: "PATCH", body }),
  deleteTask: (taskId) =>
    API.request(`/api/tasks/${taskId}`, { method: "DELETE" }),

  listThreads: () => API.request("/api/chat/threads"),
  getProjectMessages: (projectId, markRead = true) =>
    API.request(`/api/chat/project/${projectId}${markRead ? "" : "?mark_read=0"}`),
  sendProjectMessage: (projectId, content, file = null) => {
    if (file) {
      const fd = new FormData();
      fd.append("content", content || "");
      fd.append("file", file);
      return API.request(`/api/chat/project/${projectId}`, { method: "POST", body: fd });
    }
    return API.request(`/api/chat/project/${projectId}`, {
      method: "POST",
      body: { content },
    });
  },
  getDmMessages: (peerId, markRead = true) =>
    API.request(`/api/chat/dm/${peerId}${markRead ? "" : "?mark_read=0"}`),
  sendDmMessage: (peerId, content, file = null) => {
    if (file) {
      const fd = new FormData();
      fd.append("content", content || "");
      fd.append("file", file);
      return API.request(`/api/chat/dm/${peerId}`, { method: "POST", body: fd });
    }
    return API.request(`/api/chat/dm/${peerId}`, { method: "POST", body: { content } });
  },
  markThreadRead: (type, id, lastMessageId = null) =>
    API.request("/api/chat/read", {
      method: "POST",
      body: { type, id, last_message_id: lastMessageId },
    }),
  sendTyping: (type, id, isTyping = true) =>
    API.request("/api/chat/typing", {
      method: "POST",
      body: { type, id, is_typing: isTyping },
    }),

  changePassword: (body) =>
    API.request("/api/auth/change-password", { method: "POST", body }),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return API.request("/api/profile/avatar", { method: "POST", body: fd });
  },
  deleteAvatar: () => API.request("/api/profile/avatar", { method: "DELETE" }),

  listSwaps: () => API.request("/api/swaps"),
  createSwap: (body) => API.request("/api/swaps", { method: "POST", body }),
  respondSwap: (swapId, decision) =>
    API.request(`/api/swaps/${swapId}/respond`, {
      method: "POST",
      body: { decision },
    }),

  listNotifications: () => API.request("/api/notifications"),
  markNotificationsRead: (body) =>
    API.request("/api/notifications/read", { method: "POST", body }),

  startCall: (body) => API.request("/api/calls/start", { method: "POST", body }),
  answerCall: (callId, answer) =>
    API.request(`/api/calls/${callId}/answer`, { method: "POST", body: { answer } }),
  sendIceCandidate: (callId, candidate) =>
    API.request(`/api/calls/${callId}/candidate`, { method: "POST", body: { candidate } }),
  endCall: (callId, reason = "hangup") =>
    API.request(`/api/calls/${callId}/end`, { method: "POST", body: { reason } }),
  listCallHistory: () => API.request("/api/calls/history"),

  submitReview: (projectId, body) =>
    API.request(`/api/projects/${projectId}/reviews`, { method: "POST", body }),
};
