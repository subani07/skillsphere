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
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (token) headers["X-Session-Token"] = token;
    const opts = {
      credentials: "same-origin",
      ...options,
      headers,
    };
    if (opts.body && typeof opts.body !== "string") {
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
  sendProjectMessage: (projectId, content) =>
    API.request(`/api/chat/project/${projectId}`, {
      method: "POST",
      body: { content },
    }),
  getDmMessages: (peerId, markRead = true) =>
    API.request(`/api/chat/dm/${peerId}${markRead ? "" : "?mark_read=0"}`),
  sendDmMessage: (peerId, content) =>
    API.request(`/api/chat/dm/${peerId}`, { method: "POST", body: { content } }),
  markThreadRead: (type, id, lastMessageId = null) =>
    API.request("/api/chat/read", {
      method: "POST",
      body: { type, id, last_message_id: lastMessageId },
    }),

  submitReview: (projectId, body) =>
    API.request(`/api/projects/${projectId}/reviews`, { method: "POST", body }),
};
